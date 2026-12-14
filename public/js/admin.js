(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const setPath = (o, p, v) => { const ks = p.split('.'); let c = o; ks.slice(0, -1).forEach(k => { c = c[k] = c[k] || {}; }); c[ks.at(-1)] = v; };

  let token = '';
  try { token = localStorage.getItem('wc_token') || ''; } catch { }
  let db = null;
  let stories = [], timeline = [];

  function toast(msg, isErr) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'toast show' + (isErr ? ' error' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.className = 'toast', 2600);
  }

  async function api(path, opts = {}) {
    const headers = { Authorization: 'Bearer ' + token, ...(opts.headers || {}) };
    let body = opts.body;
    if (body && !(body instanceof FormData)) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
    const r = await fetch('/api/admin' + path, { ...opts, headers, body });
    if (r.status === 401) { showLogin(); throw new Error('Phiên đăng nhập hết hạn'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Lỗi máy chủ');
    return j;
  }
  async function uploadFile(file) {
    const fd = new FormData();
    fd.append('file', file);
    return (await api('/upload', { method: 'POST', body: fd })).url;
  }

  /* ---------------- Đăng nhập ---------------- */
  function showLogin() { $('#login').hidden = false; $('#admin').hidden = true; }
  $('#loginForm').addEventListener('submit', async e => {
    e.preventDefault();
    $('#loginErr').textContent = '';
    try {
      const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: e.target.password.value }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      token = j.token;
      try { localStorage.setItem('wc_token', token); localStorage.setItem('wc_weak', j.weakPassword ? '1' : ''); } catch { }
      $('#weakPw').hidden = !j.weakPassword;
      await boot();
    } catch (err) { $('#loginErr').textContent = err.message; }
  });
  $('#logout').addEventListener('click', () => { token = ''; try { localStorage.removeItem('wc_token'); } catch { } showLogin(); });

  async function boot() {
    db = await api('/all');
    $('#login').hidden = true;
    $('#admin').hidden = false;
    try { $('#weakPw').hidden = !localStorage.getItem('wc_weak'); } catch { }
    fillSettings();
    stories = structuredClone(db.stories); renderStories();
    timeline = structuredClone(db.timeline).map(t => ({ ...t, time: to24(t.time) || t.time })); renderTimeline();
    renderGuests(); renderWishes();
  }

  /* ---------------- Tabs ---------------- */
  $('#tabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    $$('#tabs button').forEach(x => x.classList.toggle('active', x === b));
    $$('.tab').forEach(p => p.hidden = p.dataset.panel !== b.dataset.tab);
    if (b.dataset.tab === 'guests' || b.dataset.tab === 'wishes') refresh();
  });
  async function refresh() { db = await api('/all'); renderGuests(); renderWishes(); }

  /* ---------------- Giờ 24h ---------------- */
  const pad2 = n => String(n).padStart(2, '0');
  // Đọc giờ ở mọi dạng ("10:30", "10h30", "2:00 PM", "2 giờ chiều") → "HH:MM" (24 giờ)
  function to24(str) {
    const s = String(str || '').trim().toLowerCase();
    const m = s.match(/(\d{1,2})\s*(?:(?::|h|\.|giờ)\s*(\d{1,2})?)?/);
    if (!m) return '';
    let h = +m[1]; const mi = +(m[2] || 0);
    if (/(pm|p\.m|chiều|tối|\bch\b)/.test(s) && h < 12) h += 12;
    else if (/(am|a\.m|sáng|\bsa\b)/.test(s) && h === 12) h = 0;
    else if (/trưa/.test(s) && h < 11) h += 12;
    return h <= 23 && mi <= 59 ? `${pad2(h)}:${pad2(mi)}` : '';
  }
  const hourOpts = sel => '<option value="">--</option>' + Array.from({ length: 24 }, (_, h) => `<option ${pad2(h) === sel ? 'selected' : ''}>${pad2(h)}</option>`).join('');
  const minuteOpts = sel => {
    const list = Array.from({ length: 12 }, (_, i) => pad2(i * 5));
    if (sel && !list.includes(sel)) list.push(sel), list.sort();
    return '<option value="">--</option>' + list.map(m => `<option ${m === sel ? 'selected' : ''}>${m}</option>`).join('');
  };
  const timePicker = (hhmm, attrs = '') => {
    const [h, m] = (hhmm || '').split(':');
    return `<span class="t24"><select data-part="h" ${attrs} aria-label="Giờ">${hourOpts(h)}</select><span class="colon">:</span><select data-part="m" ${attrs} aria-label="Phút">${minuteOpts(m)}</select></span>`;
  };
  const readPicker = wrap => {
    const h = $('[data-part=h]', wrap).value, m = $('[data-part=m]', wrap).value;
    return h ? `${h}:${m || '00'}` : '';
  };

  // Ô "Ngày giờ": ô ngày + chọn giờ/phút 24h, ghi vào input ẩn data-path
  function renderDateTimes() {
    $$('.dt24').forEach(box => {
      const hidden = $(`[data-path="${box.dataset.for}"]`);
      const v = (hidden.value || '').slice(0, 16);
      const [date, time] = v.split('T');
      box.innerHTML = `<input type="date" value="${esc(date || '')}">${timePicker(time ? time.slice(0, 5) : '')}`;
      const sync = () => {
        const d = $('input[type=date]', box).value, t = readPicker(box);
        hidden.value = d ? `${d}T${t || '00:00'}` : '';
      };
      box.addEventListener('change', sync);
    });
  }

  /* ---------------- Thông tin chung + Nhạc & QR ---------------- */
  function fillSettings() {
    $$('[data-path]').forEach(inp => {
      const v = getPath(db.settings, inp.dataset.path) ?? '';
      inp.value = v;
    });
    renderDateTimes();
    $$('[data-preview]').forEach(updatePreview);
    renderMusic();
  }
  const DEFAULT_MUSIC = '/music/nhac-nen-mac-dinh.mp3';
  function renderMusic() {
    const s = db.settings;
    const url = s.musicOff ? '' : (s.music || DEFAULT_MUSIC);
    $('#musicStatus').textContent = s.musicOff ? 'Đang tắt nhạc nền.' : s.music ? 'Đang dùng file nhạc bạn tải lên.' : 'Đang dùng nhạc mặc định (bản piano nhẹ nhàng có sẵn).';
    if (url) $('#musicPreview').src = url; else $('#musicPreview').removeAttribute('src');
  }
  async function setMusic(patch, msg) {
    try { db.settings = await api('/settings', { method: 'PUT', body: patch }); $('[data-path="music"]').value = db.settings.music; renderMusic(); toast(msg); }
    catch (err) { toast(err.message, true); }
  }
  $('#musicDefault').addEventListener('click', () => setMusic({ music: '', musicOff: false }, 'Đã chuyển về nhạc mặc định ✓'));
  $('#musicOff').addEventListener('click', () => setMusic({ musicOff: true }, 'Đã tắt nhạc nền'));
  function updatePreview(el) {
    const v = $(`[data-path="${el.dataset.preview}"]`).value;
    el.style.backgroundImage = v ? `url("${v}")` : '';
    el.textContent = v ? '' : 'Chưa có ảnh';
  }
  function collect(form) {
    const out = {};
    $$('[data-path]', form).forEach(inp => setPath(out, inp.dataset.path, inp.value.trim()));
    return out;
  }
  for (const form of [$('#settingsForm'), $('#mediaForm')]) {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      try { db.settings = await api('/settings', { method: 'PUT', body: collect(form) }); toast('Đã lưu ✓'); }
      catch (err) { toast(err.message, true); }
      finally { btn.disabled = false; }
    });
  }
  // Tải file cho ảnh bìa / QR / nhạc → lưu ngay
  $$('[data-upload]').forEach(inp => inp.addEventListener('change', async () => {
    const file = inp.files[0];
    if (!file) return;
    const path = inp.dataset.upload;
    const form = inp.closest('form');
    toast('Đang tải lên...');
    try {
      const url = await uploadFile(file);
      $(`[data-path="${path}"]`, form).value = url;
      const patch = {}; setPath(patch, path, url);
      if (path === 'music') patch.musicOff = false;
      db.settings = await api('/settings', { method: 'PUT', body: patch });
      const pv = $(`[data-preview="${path}"]`); if (pv) updatePreview(pv);
      if (path === 'music') renderMusic();
      toast('Đã tải lên & lưu ✓');
    } catch (err) { toast(err.message, true); }
    inp.value = '';
  }));
  $$('[data-clear]').forEach(b => b.addEventListener('click', async () => {
    const path = b.dataset.clear;
    $(`[data-path="${path}"]`, b.closest('form')).value = '';
    const patch = {}; setPath(patch, path, '');
    db.settings = await api('/settings', { method: 'PUT', body: patch });
    const pv = $(`[data-preview="${path}"]`); if (pv) updatePreview(pv);
    toast('Đã xoá');
  }));

  /* ---------------- Ảnh & thông điệp ---------------- */
  function renderStories() {
    const box = $('#storyEditor');
    if (!stories.length) { box.innerHTML = '<div class="card hint">Chưa có ảnh nào. Bấm "+ Thêm ảnh" để bắt đầu.</div>'; return; }
    box.innerHTML = stories.map((s, i) => `
      <div class="story-item" data-i="${i}">
        <div class="s-img" style="${s.image ? `background-image:url('${esc(s.image)}')` : ''}">
          <span class="s-num">#${i + 1}</span>${s.image ? '' : 'Không có ảnh'}
        </div>
        <div class="s-body">
          <label>Thông điệp gửi khách mời<textarea rows="3" data-k="message">${esc(s.message)}</textarea></label>
          <label>Người gửi<input data-k="author" value="${esc(s.author)}" placeholder="Ví dụ: Chú rể"></label>
          <div class="s-actions">
            <label class="btn ghost sm file-btn">${s.image ? 'Đổi ảnh' : 'Thêm ảnh'}<input type="file" accept="image/*" data-act="img"></label>
            <button class="btn ghost sm" data-act="up" ${i === 0 ? 'disabled' : ''}>↑</button>
            <button class="btn ghost sm" data-act="down" ${i === stories.length - 1 ? 'disabled' : ''}>↓</button>
            <button class="btn danger sm" data-act="del">Xoá</button>
          </div>
        </div>
      </div>`).join('');
  }
  $('#storyEditor').addEventListener('input', e => {
    const item = e.target.closest('.story-item'); const k = e.target.dataset.k;
    if (item && k) stories[item.dataset.i][k] = e.target.value;
  });
  $('#storyEditor').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const i = +b.closest('.story-item').dataset.i;
    if (b.dataset.act === 'up') [stories[i - 1], stories[i]] = [stories[i], stories[i - 1]];
    if (b.dataset.act === 'down') [stories[i + 1], stories[i]] = [stories[i], stories[i + 1]];
    if (b.dataset.act === 'del' && confirm('Xoá mục này?')) stories.splice(i, 1);
    renderStories();
  });
  $('#storyEditor').addEventListener('change', async e => {
    if (e.target.dataset.act !== 'img') return;
    const i = +e.target.closest('.story-item').dataset.i;
    toast('Đang tải ảnh...');
    try { stories[i].image = await uploadFile(e.target.files[0]); renderStories(); toast('Đã tải ảnh — nhớ bấm Lưu'); }
    catch (err) { toast(err.message, true); }
  });
  $('#addStoryFiles').addEventListener('change', async e => {
    const files = [...e.target.files];
    for (let k = 0; k < files.length; k++) {
      toast(`Đang tải ảnh ${k + 1}/${files.length}...`);
      try { stories.push({ image: await uploadFile(files[k]), message: '', author: '' }); }
      catch (err) { toast(err.message, true); }
    }
    e.target.value = '';
    renderStories();
    toast('Đã thêm ảnh — viết thông điệp rồi bấm Lưu');
  });
  $('#addStoryText').addEventListener('click', () => { stories.push({ image: '', message: '', author: '' }); renderStories(); });
  $('#saveStories').addEventListener('click', async () => {
    try { stories = await api('/stories', { method: 'PUT', body: stories }); renderStories(); toast('Đã lưu ✓'); }
    catch (err) { toast(err.message, true); }
  });

  /* ---------------- Lịch trình ---------------- */
  function renderTimeline() {
    $('#timelineEditor').innerHTML = timeline.map((t, i) => `
      <div class="tl-row" data-i="${i}">
        ${timePicker(to24(t.time))}
        <input data-k="title" value="${esc(t.title)}" placeholder="Tên hoạt động">
        <input class="tl-desc" data-k="desc" value="${esc(t.desc)}" placeholder="Mô tả">
        <select data-k="side">
          <option value="all" ${t.side === 'all' || !t.side ? 'selected' : ''}>Tất cả khách</option>
          <option value="groom" ${t.side === 'groom' ? 'selected' : ''}>Khách nhà trai</option>
          <option value="bride" ${t.side === 'bride' ? 'selected' : ''}>Khách nhà gái</option>
        </select>
        <div class="tl-act">
          <button class="btn ghost sm" data-act="up" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button class="btn ghost sm" data-act="down" ${i === timeline.length - 1 ? 'disabled' : ''}>↓</button>
          <button class="btn danger sm" data-act="del">✕</button>
        </div>
      </div>`).join('') || '<p class="hint">Chưa có mục nào.</p>';
  }
  $('#timelineEditor').addEventListener('input', e => {
    const row = e.target.closest('.tl-row'); const k = e.target.dataset.k;
    if (row && k) timeline[row.dataset.i][k] = e.target.value;
  });
  $('#timelineEditor').addEventListener('change', e => {
    if (!e.target.dataset.part) return;
    const row = e.target.closest('.tl-row');
    timeline[row.dataset.i].time = readPicker(row);
  });
  $('#timelineEditor').addEventListener('click', e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const i = +b.closest('.tl-row').dataset.i;
    if (b.dataset.act === 'up') [timeline[i - 1], timeline[i]] = [timeline[i], timeline[i - 1]];
    if (b.dataset.act === 'down') [timeline[i + 1], timeline[i]] = [timeline[i], timeline[i + 1]];
    if (b.dataset.act === 'del') timeline.splice(i, 1);
    renderTimeline();
  });
  $('#addTimeline').addEventListener('click', () => { timeline.push({ time: '', title: '', desc: '', side: 'all' }); renderTimeline(); });
  $('#saveTimeline').addEventListener('click', async () => {
    try { timeline = await api('/timeline', { method: 'PUT', body: timeline }); renderTimeline(); toast('Đã lưu ✓'); }
    catch (err) { toast(err.message, true); }
  });

  /* ---------------- Khách mời ---------------- */
  const guestLink = g => `${location.origin}/thiep/${encodeURIComponent(g.slug)}`;
  function renderGuests() {
    const q = $('#guestSearch').value.trim().toLowerCase();
    const rs = db.rsvps;
    const yes = db.guests.filter(g => rs[g.id]?.attending);
    const people = yes.reduce((a, g) => a + (rs[g.id].count || 0), 0);
    const no = db.guests.filter(g => rs[g.id] && !rs[g.id].attending).length;
    const side = s => db.guests.filter(g => g.side === s).length;
    $('#guestStats').innerHTML = [
      [db.guests.length, 'Khách mời'], [side('groom'), 'Nhà trai'], [side('bride'), 'Nhà gái'],
      [yes.length, 'Xác nhận đến'], [people, 'Tổng số người đến'], [no, 'Không đến'],
      [db.guests.length - yes.length - no, 'Chưa trả lời']
    ].map(([n, l]) => `<div class="stat"><b>${n}</b><span>${l}</span></div>`).join('');

    const list = db.guests.filter(g => !q || g.name.toLowerCase().includes(q));
    $('#guestTable').innerHTML = `<thead><tr><th>Tên khách</th><th>Bên</th><th>Xác nhận</th><th>Số người</th><th>Ghi chú khách</th><th>Link thiệp</th><th></th></tr></thead><tbody>` +
      (list.map(g => {
        const r = rs[g.id];
        const st = !r ? '<span class="pill wait">Chưa trả lời</span>' : r.attending ? '<span class="pill yes">Có đến</span>' : '<span class="pill no">Không đến</span>';
        return `<tr data-id="${g.id}">
          <td><input data-k="name" value="${esc(g.name)}"></td>
          <td><select data-k="side"><option value="groom" ${g.side === 'groom' ? 'selected' : ''}>Nhà trai</option><option value="bride" ${g.side === 'bride' ? 'selected' : ''}>Nhà gái</option></select></td>
          <td>${st}</td><td>${r?.attending ? r.count : '—'}</td>
          <td><small>${esc(r?.note || '')}</small></td>
          <td><div class="link-cell"><code title="${esc(guestLink(g))}">/thiep/${esc(g.slug)}</code>
            <button class="btn ghost sm" data-act="copy">Sao chép</button>
            <a class="btn ghost sm" href="${esc(guestLink(g))}" target="_blank">Mở</a></div></td>
          <td><button class="btn danger sm" data-act="del">Xoá</button></td></tr>`;
      }).join('') || '<tr><td colspan="7" class="hint">Chưa có khách mời.</td></tr>') + '</tbody>';
  }
  $('#guestSearch').addEventListener('input', renderGuests);
  $('#guestForm').addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target;
    try {
      const j = await api('/guests', { method: 'POST', body: { name: f.name.value, side: f.side.value, note: f.note.value } });
      db.guests = j.guests; f.reset(); renderGuests();
      const link = guestLink(j.created[0]);
      try { await navigator.clipboard.writeText(link); toast('Đã thêm & sao chép link ✓'); } catch { toast('Đã thêm ✓'); }
    } catch (err) { toast(err.message, true); }
  });
  $('#bulkForm').addEventListener('submit', async e => {
    e.preventDefault();
    const rows = e.target.list.value.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
      const [name, side] = l.split('|').map(x => x.trim());
      return { name, side: /^(gai|gái|nha gai|nhà gái|bride)$/i.test(side || '') ? 'bride' : 'groom' };
    });
    if (!rows.length) return;
    try { const j = await api('/guests', { method: 'POST', body: rows }); db.guests = j.guests; e.target.reset(); renderGuests(); toast(`Đã thêm ${j.created.length} khách ✓`); }
    catch (err) { toast(err.message, true); }
  });
  $('#guestTable').addEventListener('change', async e => {
    const tr = e.target.closest('tr[data-id]'); const k = e.target.dataset.k;
    if (!tr || !k) return;
    try { const g = await api('/guests/' + tr.dataset.id, { method: 'PUT', body: { [k]: e.target.value } }); Object.assign(db.guests.find(x => x.id === g.id), g); toast('Đã cập nhật ✓'); }
    catch (err) { toast(err.message, true); }
  });
  $('#guestTable').addEventListener('click', async e => {
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const id = b.closest('tr').dataset.id; const g = db.guests.find(x => x.id === id);
    if (b.dataset.act === 'copy') {
      try { await navigator.clipboard.writeText(guestLink(g)); toast('Đã sao chép link'); } catch { prompt('Sao chép link:', guestLink(g)); }
    }
    if (b.dataset.act === 'del' && confirm(`Xoá khách "${g.name}"?`)) {
      await api('/guests/' + id, { method: 'DELETE' });
      db.guests = db.guests.filter(x => x.id !== id); renderGuests();
    }
  });
  $('#exportCsv').addEventListener('click', async () => {
    const r = await fetch('/api/admin/export.csv', { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) return toast('Không xuất được', true);
    const url = URL.createObjectURL(await r.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: 'danh-sach-khach.csv' });
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  });

  /* ---------------- Lời chúc & tim ---------------- */
  function renderWishes() {
    const shown = db.wishes.filter(w => !w.hidden).length;
    $('#wishStats').innerHTML = `
      <div class="stat"><b>${db.hearts.total}</b><span>Lượt thả tim ❤</span></div>
      <div class="stat"><b>${db.wishes.length}</b><span>Lời chúc</span></div>
      <div class="stat"><b>${shown}</b><span>Đang hiển thị</span></div>
      <div class="stat"><button class="btn link" id="resetHearts">Đặt lại số tim</button></div>`;
    const list = [...db.wishes].sort((a, b) => b.createdAt - a.createdAt);
    $('#wishAdmin').innerHTML = list.map(w => `
      <div class="wish-row ${w.hidden ? 'hidden-wish' : ''}" data-id="${w.id}">
        <div class="w-main"><b>${esc(w.name)}</b> <small>${new Date(w.createdAt).toLocaleString('vi-VN', { hour12: false })}${w.hidden ? ' · đã ẩn' : ''}</small><p>${esc(w.message)}</p></div>
        <button class="btn ghost sm" data-act="toggle">${w.hidden ? 'Hiện' : 'Ẩn'}</button>
        <button class="btn danger sm" data-act="del">Xoá</button>
      </div>`).join('') || '<p class="hint">Chưa có lời chúc nào.</p>';
  }
  $('[data-panel="wishes"]').addEventListener('click', async e => {
    if (e.target.id === 'resetHearts') {
      if (!confirm('Đặt lại số tim về 0?')) return;
      db.hearts = await api('/hearts/reset', { method: 'POST' }); renderWishes(); return;
    }
    const b = e.target.closest('button[data-act]'); if (!b) return;
    const id = b.closest('.wish-row').dataset.id; const w = db.wishes.find(x => x.id === id);
    if (b.dataset.act === 'toggle') Object.assign(w, await api('/wishes/' + id, { method: 'PUT', body: { hidden: !w.hidden } }));
    if (b.dataset.act === 'del' && confirm('Xoá vĩnh viễn lời chúc này?')) { await api('/wishes/' + id, { method: 'DELETE' }); db.wishes = db.wishes.filter(x => x.id !== id); }
    renderWishes();
  });

  if (token) boot().catch(showLogin); else showLogin();
})();
