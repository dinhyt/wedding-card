/**
 * Thiệp cưới tương tác — server Node.js
 * Chạy:  npm install  &&  npm start
 * Biến môi trường:
 *   PORT            cổng chạy (mặc định 3000)
 *   ADMIN_PASSWORD  mật khẩu trang /admin (mặc định "admin123" — HÃY ĐỔI)
 *   DATA_DIR        thư mục lưu db.json (mặc định ./data)
 *   UPLOAD_DIR      thư mục lưu ảnh/nhạc (mặc định ./public/uploads)
 */
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, 'public', 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* ------------------------------------------------------------------ */
/*  Lưu trữ dữ liệu (file JSON, ghi nguyên tử)                          */
/* ------------------------------------------------------------------ */
const uid = () => crypto.randomBytes(6).toString('hex');

function defaultDb() {
  return {
    settings: {
      title: 'Thiệp Mời Cưới',
      groomName: 'Minh Anh',
      brideName: 'Thu Trang',
      coverPhoto: '',
      weddingDate: '2026-12-20T11:00',
      heroDateFrom: '',   // ngày đầu thiệp "từ ngày" (YYYY-MM-DD) — để trống: tự lấy ngày tiệc sớm nhất
      heroDateTo: '',     // "đến ngày" — để trống: tự lấy ngày tiệc muộn nhất
      lunarDateGroom: '',  // ngày âm lịch chỉ hiện trên thiệp nhà trai (để trống = không hiện)
      lunarDateBride: '',  // ngày âm lịch chỉ hiện trên thiệp nhà gái (để trống = không hiện)
      introQuote: 'Hôn nhân là chuyện cả đời — yêu người vừa ý, cưới người mình thương.',
      groomFamily: {
        label: 'Nhà Trai',
        father: 'Ông Nguyễn Văn A',
        mother: 'Bà Trần Thị B',
        address: 'Số 1 Đường ABC, Quận 1, TP. Hồ Chí Minh'
      },
      brideFamily: {
        label: 'Nhà Gái',
        father: 'Ông Lê Văn C',
        mother: 'Bà Phạm Thị D',
        address: 'Số 2 Đường XYZ, TP. Thủ Đức, TP. Hồ Chí Minh'
      },
      groomVenue: {
        ceremonyName: 'Lễ Thành Hôn',
        place: 'Trung tâm tiệc cưới White Palace',
        address: '194 Hoàng Văn Thụ, Phú Nhuận, TP. Hồ Chí Minh',
        mapLink: '',
        time: '2026-12-20T11:00'
      },
      brideVenue: {
        ceremonyName: 'Lễ Vu Quy',
        place: 'Tư gia nhà gái',
        address: 'Số 2 Đường XYZ, TP. Thủ Đức, TP. Hồ Chí Minh',
        mapLink: '',
        time: '2026-12-19T17:00'
      },
      messagesTitle: 'Chuyện Chúng Mình',
      music: '',          // để trống = dùng nhạc mặc định /music/nhac-nen-mac-dinh.mp3
      musicOff: false,    // true = tắt hẳn nhạc nền
      musicTitle: '',
      qrGroom: { image: '', bank: 'Vietcombank', accountName: 'NGUYEN MINH ANH', accountNumber: '0123456789' },
      qrBride: { image: '', bank: 'Techcombank', accountName: 'LE THU TRANG', accountNumber: '9876543210' },
      thankYou: 'Sự hiện diện của bạn là niềm vinh hạnh cho gia đình chúng tôi!'
    },
    stories: [
      { id: uid(), image: '', message: 'Cảm ơn bạn đã luôn ở bên và chứng kiến hành trình của chúng mình.', author: 'Minh Anh & Thu Trang' }
    ],
    timeline: [
      { id: uid(), time: '10:30', title: 'Đón khách', desc: 'Chụp ảnh lưu niệm cùng cô dâu chú rể', side: 'all' },
      { id: uid(), time: '11:00', title: 'Làm lễ', desc: 'Nghi thức thành hôn', side: 'all' },
      { id: uid(), time: '11:30', title: 'Khai tiệc', desc: 'Cùng nâng ly chúc mừng', side: 'all' }
    ],
    guests: [
      { id: uid(), slug: 'khach-mau', name: 'Anh Chị Khách Mẫu', side: 'groom', note: '' }
    ],
    rsvps: {},       // guestId -> { attending, count, note, updatedAt }
    wishes: [],      // { id, guestId, name, message, createdAt, hidden }
    hearts: { total: 0, byGuest: {} }
  };
}

let db;
function loadDb() {
  try {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    // chuyển ô âm lịch cũ (một ô chung) sang ô của nhà trai, để không mất dữ liệu đã nhập
    if (db.settings && 'lunarDate' in db.settings) {
      if (db.settings.lunarDateGroom === undefined) db.settings.lunarDateGroom = db.settings.lunarDate;
      delete db.settings.lunarDate;
    }
    // bổ sung trường mới nếu file cũ thiếu
    const d = defaultDb();
    db.settings = deepMerge(d.settings, db.settings || {});
    for (const k of ['stories', 'timeline', 'guests', 'wishes']) if (!Array.isArray(db[k])) db[k] = [];
    if (!db.rsvps) db.rsvps = {};
    if (!db.hearts) db.hearts = { total: 0, byGuest: {} };
  } catch {
    db = defaultDb();
    saveDb();
  }
}
let saveTimer = null;
function saveDb() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, DB_FILE);
  }, 150);
}
function deepMerge(base, over) {
  const out = { ...base };
  for (const [k, v] of Object.entries(over || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object'
      ? deepMerge(base[k], v) : v;
  }
  return out;
}
loadDb();

/* ------------------------------------------------------------------ */
/*  Tiện ích                                                            */
/* ------------------------------------------------------------------ */
const str = (v, max = 2000) => String(v ?? '').trim().slice(0, max);

function slugify(s) {
  const base = String(s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'khach';
  let slug = base, i = 2;
  while (db.guests.some(g => g.slug === slug)) slug = `${base}-${i++}`;
  return slug;
}

/* ------------------------------------------------------------------ */
/*  App                                                                 */
/* ------------------------------------------------------------------ */
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1); // lấy đúng IP khách khi chạy sau proxy (Railway, Render, Nginx...)
app.use(express.json({ limit: '2mb' }));

// Upload
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '') || '';
    cb(null, `${Date.now()}-${uid()}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /^(image|audio)\//.test(file.mimetype);
    cb(ok ? null : new Error('Chỉ chấp nhận file ảnh hoặc nhạc'), ok);
  }
});

/* ---------------- Auth admin (token đơn giản trong bộ nhớ) --------- */
const tokens = new Map(); // token -> expires
function requireAdmin(req, res, next) {
  const t = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const exp = tokens.get(t);
  if (!exp || exp < Date.now()) return res.status(401).json({ error: 'Chưa đăng nhập' });
  next();
}
app.post('/api/admin/login', (req, res) => {
  const pw = str(req.body.password, 200);
  const a = Buffer.from(pw), b = Buffer.from(ADMIN_PASSWORD);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'Sai mật khẩu' });
  }
  const token = crypto.randomBytes(24).toString('hex');
  tokens.set(token, Date.now() + 7 * 24 * 3600 * 1000);
  res.json({ token, weakPassword: ADMIN_PASSWORD === 'admin123' });
});

/* ---------------- Public API (khách mời) --------------------------- */
function publicWishes() {
  return db.wishes.filter(w => !w.hidden)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 200)
    .map(({ id, name, message, createdAt }) => ({ id, name, message, createdAt }));
}

app.get('/api/invite/:slug?', (req, res) => {
  const slug = req.params.slug;
  let guest = null;
  if (slug) {
    guest = db.guests.find(g => g.slug === slug);
    if (!guest) return res.status(404).json({ error: 'Không tìm thấy thiệp mời' });
  }
  const side = guest ? guest.side : (req.query.side === 'bride' ? 'bride' : 'groom');
  const s = db.settings;
  res.json({
    settings: s,
    guest: guest ? { slug: guest.slug, name: guest.name, side: guest.side } : null,
    side,
    venue: side === 'bride' ? s.brideVenue : s.groomVenue,
    stories: db.stories,
    timeline: db.timeline.filter(t => !t.side || t.side === 'all' || t.side === side),
    rsvp: guest ? db.rsvps[guest.id] || null : null,
    wishes: publicWishes(),
    hearts: db.hearts.total
  });
});

app.post('/api/rsvp/:slug', (req, res) => {
  const guest = db.guests.find(g => g.slug === req.params.slug);
  if (!guest) return res.status(404).json({ error: 'Không tìm thấy khách mời' });
  const attending = !!req.body.attending;
  const count = attending ? Math.max(1, Math.min(20, parseInt(req.body.count, 10) || 1)) : 0;
  db.rsvps[guest.id] = { attending, count, note: str(req.body.note, 500), updatedAt: Date.now() };
  saveDb();
  res.json({ ok: true, rsvp: db.rsvps[guest.id] });
});

// chống spam đơn giản theo IP
const lastWish = new Map();
app.post('/api/wishes', (req, res) => {
  const ip = req.ip;
  if (Date.now() - (lastWish.get(ip) || 0) < 10000) {
    return res.status(429).json({ error: 'Bạn gửi hơi nhanh, đợi vài giây nhé!' });
  }
  const message = str(req.body.message, 1000);
  if (!message) return res.status(400).json({ error: 'Lời chúc không được để trống' });
  const guest = req.body.slug ? db.guests.find(g => g.slug === req.body.slug) : null;
  const name = str(req.body.name, 80) || (guest && guest.name) || 'Khách mời';
  const wish = { id: uid(), guestId: guest ? guest.id : null, name, message, createdAt: Date.now(), hidden: false };
  db.wishes.push(wish);
  lastWish.set(ip, Date.now());
  saveDb();
  res.json({ ok: true, wishes: publicWishes() });
});

app.get('/api/wishes', (_req, res) => res.json({ wishes: publicWishes(), hearts: db.hearts.total }));

app.post('/api/hearts', (req, res) => {
  const n = Math.max(1, Math.min(50, parseInt(req.body.count, 10) || 1));
  db.hearts.total += n;
  const guest = req.body.slug ? db.guests.find(g => g.slug === req.body.slug) : null;
  if (guest) db.hearts.byGuest[guest.id] = (db.hearts.byGuest[guest.id] || 0) + n;
  saveDb();
  res.json({ hearts: db.hearts.total });
});

/* ---------------- Admin API --------------------------------------- */
const admin = express.Router();
admin.use(requireAdmin);

admin.get('/all', (_req, res) => res.json(db));

admin.put('/settings', (req, res) => {
  db.settings = deepMerge(db.settings, req.body || {});
  saveDb();
  res.json(db.settings);
});

admin.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Không có file' });
  res.json({ url: '/uploads/' + req.file.filename });
});

// Danh sách có thứ tự: stories, timeline
for (const key of ['stories', 'timeline']) {
  admin.put(`/${key}`, (req, res) => {
    if (!Array.isArray(req.body)) return res.status(400).json({ error: 'Dữ liệu không hợp lệ' });
    db[key] = req.body.map(item => ({ ...item, id: item.id || uid() }));
    saveDb();
    res.json(db[key]);
  });
}

// Khách mời
admin.post('/guests', (req, res) => {
  const list = Array.isArray(req.body) ? req.body : [req.body];
  const created = [];
  for (const g of list) {
    const name = str(g.name, 120);
    if (!name) continue;
    const guest = { id: uid(), slug: slugify(g.slug || name), name, side: g.side === 'bride' ? 'bride' : 'groom', note: str(g.note, 300) };
    db.guests.push(guest);
    created.push(guest);
  }
  saveDb();
  res.json({ created, guests: db.guests });
});
admin.put('/guests/:id', (req, res) => {
  const g = db.guests.find(x => x.id === req.params.id);
  if (!g) return res.status(404).json({ error: 'Không tìm thấy' });
  if (req.body.name !== undefined) g.name = str(req.body.name, 120);
  if (req.body.side) g.side = req.body.side === 'bride' ? 'bride' : 'groom';
  if (req.body.note !== undefined) g.note = str(req.body.note, 300);
  saveDb();
  res.json(g);
});
admin.delete('/guests/:id', (req, res) => {
  db.guests = db.guests.filter(x => x.id !== req.params.id);
  delete db.rsvps[req.params.id];
  saveDb();
  res.json({ ok: true });
});

// Lời chúc
admin.put('/wishes/:id', (req, res) => {
  const w = db.wishes.find(x => x.id === req.params.id);
  if (!w) return res.status(404).json({ error: 'Không tìm thấy' });
  w.hidden = !!req.body.hidden;
  saveDb();
  res.json(w);
});
admin.delete('/wishes/:id', (req, res) => {
  db.wishes = db.wishes.filter(x => x.id !== req.params.id);
  saveDb();
  res.json({ ok: true });
});

admin.post('/hearts/reset', (_req, res) => {
  db.hearts = { total: 0, byGuest: {} };
  saveDb();
  res.json(db.hearts);
});

// Xuất RSVP ra CSV (mở bằng Excel)
admin.get('/export.csv', (_req, res) => {
  const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Tên khách', 'Bên', 'Link', 'Xác nhận', 'Số người', 'Ghi chú', 'Tim']];
  for (const g of db.guests) {
    const r = db.rsvps[g.id];
    rows.push([g.name, g.side === 'bride' ? 'Nhà gái' : 'Nhà trai', `/thiep/${g.slug}`,
      r ? (r.attending ? 'Có' : 'Không') : 'Chưa trả lời', r ? r.count : '', r ? r.note : '', db.hearts.byGuest[g.id] || 0]);
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="danh-sach-khach.csv"');
  res.send('﻿' + rows.map(r => r.map(esc).join(',')).join('\r\n'));
});

app.use('/api/admin', admin);

/* ---------------- Trang tĩnh -------------------------------------- */
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));
app.use(express.static(path.join(__dirname, 'public'), { index: false }));
app.get('/admin', (_req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get(['/', '/thiep/:slug'], (_req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.use((err, _req, res, _next) => {
  res.status(400).json({ error: err.message || 'Lỗi' });
});

app.listen(PORT, () => {
  console.log(`💍 Thiệp cưới đang chạy tại http://localhost:${PORT}`);
  console.log(`🔐 Trang quản trị: http://localhost:${PORT}/admin`);
  if (ADMIN_PASSWORD === 'admin123') console.log('⚠️  Đang dùng mật khẩu mặc định "admin123" — đặt biến ADMIN_PASSWORD để đổi.');
});
