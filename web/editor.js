// =============================================================
//  DeutschTok – Editor video (mirip TikTok)
//  Potong · Kecepatan · Filter · Efek · Latar · Musik · Stiker · Teks
//  Hasil dibuat ulang di HP (canvas + MediaRecorder), lalu diunggah.
// =============================================================
(function () {
  'use strict';
  const W = 720, H = 1280;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (d) => Math.floor(d / 60) + ':' + String(Math.floor(d % 60)).padStart(2, '0') + '.' + Math.floor((d % 1) * 10);

  // ---------- katalog ----------
  const FILTER = [
    { id: 'normal', nama: 'Normal', css: 'none' },
    { id: 'warm', nama: 'Warm', css: 'sepia(.3) saturate(1.35) brightness(1.05)' },
    { id: 'kuehl', nama: 'Kühl', css: 'saturate(1.1) hue-rotate(-12deg) brightness(1.03) contrast(1.05)' },
    { id: 'sw', nama: 'Schwarzweiß', css: 'grayscale(1) contrast(1.15)' },
    { id: 'vintage', nama: 'Vintage', css: 'sepia(.55) contrast(.9) brightness(1.05) saturate(.8)' },
    { id: 'lebendig', nama: 'Lebendig', css: 'saturate(1.7) contrast(1.08)' },
    { id: 'drama', nama: 'Drama', css: 'contrast(1.45) saturate(1.15) brightness(.92)' },
    { id: 'pastell', nama: 'Pastell', css: 'saturate(.65) brightness(1.15) contrast(.88)' },
    { id: 'neon', nama: 'Neon', css: 'saturate(2) hue-rotate(25deg) contrast(1.2)' },
    { id: 'sommer', nama: 'Sommer', css: 'saturate(1.4) sepia(.15) hue-rotate(-8deg) brightness(1.08)' },
  ];
  const EFEK = [
    { id: 'kein', nama: 'Kein', em: '⭕' },
    { id: 'konfetti', nama: 'Konfetti', em: '🎊' },
    { id: 'herzen', nama: 'Herzen', em: '💖' },
    { id: 'schnee', nama: 'Schnee', em: '❄️' },
    { id: 'sterne', nama: 'Sterne', em: '✨' },
    { id: 'blasen', nama: 'Blasen', em: '🫧' },
    { id: 'flagge', nama: 'Flagge', em: '🇩🇪' },
    { id: 'vhs', nama: 'VHS', em: '📼' },
    { id: 'puls', nama: 'Puls', em: '💓' },
    { id: 'regenbogen', nama: 'Regenbogen', em: '🌈' },
    { id: 'vignette', nama: 'Kino', em: '🎞️' },
  ];
  const LATAR = [
    { id: 'voll', nama: 'Vollbild', sw: '#333' },
    { id: 'blur', nama: 'Unscharf', sw: 'linear-gradient(135deg,#555,#999)' },
    { id: 'berlin', nama: 'Berlin', grad: ['#111111', '#e2252b', '#ffce00'] },
    { id: 'sonne', nama: 'Sonnenuntergang', grad: ['#ff5f6d', '#ffc371'] },
    { id: 'ozean', nama: 'Ozean', grad: ['#1c92d2', '#6dd5ed'] },
    { id: 'lila', nama: 'Lila', grad: ['#41295a', '#8e44ad'] },
    { id: 'minze', nama: 'Minze', grad: ['#11998e', '#38ef7d'] },
    { id: 'nacht', nama: 'Nacht', grad: ['#0f2027', '#2c5364'] },
    { id: 'heft', nama: 'Schulheft', sw: 'repeating-linear-gradient(#fff 0 9px,#9ec5ff 9px 10px)' },
    { id: 'punkte', nama: 'Punkte', sw: 'radial-gradient(#ffce00 30%,#e2252b 32%)' },
  ];
  LATAR.forEach((l) => { if (l.grad) l.sw = 'linear-gradient(160deg,' + l.grad.join(',') + ')'; });
  const STIKER_EMOJI = ['🇩🇪', '🇦🇹', '🇨🇭', '🥨', '🏰', '⚽', '📚', '✏️', '🎒', '🍦', '🍕', '🎸', '🏀', '❤️', '😂', '😎', '🤩', '👍', '🙏', '🔥', '⭐', '🎉', '🌸', '🐶', '🐱', '🌍', '🎤', '💯'];
  const STIKER_KATA = ['Hallo!', 'Tschüss!', 'Danke!', 'Super!', 'Wunderbar!', 'Genau!', 'Na klar!', 'Lecker!', 'Toll!', "Wie geht's?", 'Guten Morgen!', 'Ich liebe Deutsch', 'Viel Spaß!', "Los geht's!", 'Sehr gut!', 'Oh nein!', 'Hilfe!', 'Ich bin dabei!', 'Prima!', 'Bis bald!'];
  const WARNA_KATA = [['#ffce00', '#111'], ['#e2252b', '#fff'], ['#111', '#fff'], ['#fff', '#111'], ['#2ecc71', '#063'], ['#8e44ad', '#fff'], ['#1c92d2', '#fff']];
  const GAYA_TEKS = [
    { id: 'klassik', nama: 'Klassisch' }, { id: 'kotak', nama: 'Box' }, { id: 'gelb', nama: 'Gelb' }, { id: 'neon', nama: 'Neon' },
  ];
  const KECEPATAN = [0.5, 1, 1.5, 2];

  // ---------- partikel (acak tapi tetap) ----------
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const P = Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd(), v: 0.5 + rnd(), s: 0.5 + rnd(), f: 0.5 + rnd() * 2, ph: rnd() * 6.28, r: rnd() * 4 - 2, c: ['#e2252b', '#ffce00', '#2ecc71', '#1c92d2', '#ff7ab6', '#fff'][Math.floor(rnd() * 6)] }));

  // ---------- state ----------
  let opsi = {};           // dari app: cekTeks, daftarMusikGuru, toast, maksDetik
  let el = null, kanvas, cx, video, srcUrl, durasiSumber = 0, tipeAsli = '';
  let st = null, dipilih = -1, tabAktif = 'potong', rafId = 0, selesaiCb = null, merender = false;
  let ac = null, gV, gM, bus, srcNode = null, bufferMusik = null, nodeMusik = null, bpmMusik = 120, wajibRender = false;

  function stateAwal() {
    return { mulai: 0, akhir: Math.min(durasiSumber, opsi.maksDetik || 60), laju: 1, filter: 'normal', efek: 'kein', latar: 'voll',
      musik: 'kein', volAsli: 1, volMusik: 0.35, item: [] };
  }
  const berubah = () => wajibRender || JSON.stringify({ ...st, item: st.item.map(({ _box, ...r }) => r) }) !== JSON.stringify({ ...stateAwal(), item: [] });

  // ---------- DOM ----------
  function bangunDOM() {
    el = document.createElement('div');
    el.className = 'editor'; el.hidden = true;
    el.innerHTML = `
      <div class="ed-atas">
        <button class="btn-ikon" data-aksi="batal" aria-label="Batal">✕</button>
        <b>Bearbeiten ✨</b>
        <button class="btn btn-utama btn-kecil" data-aksi="lanjut">Weiter ➜</button>
      </div>
      <div class="ed-panggung">
        <canvas width="${W}" height="${H}" aria-label="Pratinjau video"></canvas>
        <button class="ed-play btn-ikon" data-aksi="play" aria-label="Putar/jeda">⏯</button>
        <div class="ed-pilih" hidden>
          <span>Größe</span><input type="range" min="0.4" max="3" step="0.05" data-ubah="ukuran" aria-label="Ukuran stiker">
          <button class="btn-ikon" data-aksi="hapus-item" aria-label="Hapus stiker">🗑️</button>
        </div>
      </div>
      <div class="ed-panel"></div>
      <nav class="ed-tab">
        <button data-tab="potong">✂️<span>Kürzen</span></button>
        <button data-tab="filter">🎨<span>Filter</span></button>
        <button data-tab="efek">✨<span>Effekte</span></button>
        <button data-tab="latar">🖼️<span>Hintergrund</span></button>
        <button data-tab="musik">🎵<span>Musik</span></button>
        <button data-tab="stiker">😀<span>Sticker</span></button>
        <button data-tab="teks">🔤<span>Text</span></button>
      </nav>
      <div class="ed-proses" hidden>
        <div class="ed-proses-isi">
          <div class="ed-spin"></div>
          <b>Video wird erstellt…</b>
          <div class="progres"><div></div></div>
          <small>Jangan tutup aplikasi atau mengunci layar sampai selesai.</small>
        </div>
      </div>`;
    document.body.appendChild(el);
    kanvas = $('canvas', el); cx = kanvas.getContext('2d');
    video = document.createElement('video');
    video.playsInline = true; video.preload = 'auto'; video.crossOrigin = 'anonymous';
    video.setAttribute('playsinline', '');

    el.addEventListener('click', onKlik);
    el.addEventListener('input', onInput);
    kanvas.addEventListener('pointerdown', onPointerDown);
    kanvas.addEventListener('pointermove', onPointerMove);
    kanvas.addEventListener('pointerup', () => (drag = null));
    kanvas.addEventListener('pointercancel', () => (drag = null));
  }

  // ---------- audio ----------
  function siapkanAudio() {
    if (ac) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    ac = new AC();
    bus = ac.createGain(); bus.connect(ac.destination);
    gV = ac.createGain(); gM = ac.createGain();
    gV.connect(bus); gM.connect(bus);
    srcNode = ac.createMediaElementSource(video); srcNode.connect(gV);
  }
  function aturVolume() { if (!ac) return; gV.gain.value = st.volAsli; gM.gain.value = st.musik === 'kein' ? 0 : st.volMusik; }
  function stopMusik() { if (nodeMusik) { try { nodeMusik.stop(); } catch (_) {} nodeMusik.disconnect(); nodeMusik = null; } }
  function mulaiMusik(offset) {
    stopMusik();
    if (!bufferMusik || st.musik === 'kein' || !ac) return;
    nodeMusik = ac.createBufferSource(); nodeMusik.buffer = bufferMusik; nodeMusik.loop = true;
    nodeMusik.connect(gM); nodeMusik.start(0, Math.max(0, offset) % bufferMusik.duration);
  }
  async function pilihMusik(id) {
    st.musik = id; bufferMusik = null; stopMusik(); aturVolume();
    if (id === 'kein') return renderPanel();
    renderPanel(true);
    try {
      const len = (st.akhir - st.mulai) / st.laju + 1;
      if (id.startsWith('guru:')) {
        const daftar = await opsi.daftarMusikGuru();
        const m = daftar.find((x) => 'guru:' + x.id === id);
        const ab = await (await fetch(m.url)).arrayBuffer();
        bufferMusik = await ac.decodeAudioData(ab); bpmMusik = 120;
      } else {
        bufferMusik = await window.Lagu.ambil(id, Math.max(len, 10));
        bpmMusik = (window.Lagu.GAYA.find((g) => g.id === id) || {}).bpm || 120;
      }
      if (st.musik === id) { aturVolume(); if (!video.paused) mulaiMusik((video.currentTime - st.mulai) / st.laju); }
    } catch (e) {
      opsi.toast && opsi.toast('Musik tidak bisa dimuat.', true); st.musik = 'kein';
    }
    renderPanel();
  }

  // ---------- menggambar ----------
  function rRect(x, y, w, h, r) {
    cx.beginPath();
    if (cx.roundRect) cx.roundRect(x, y, w, h, r);
    else { cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }
  }
  function gambarVideo(mode, kotak, filterCss, skala = 1, geser = 0) {
    const vw = video.videoWidth || 720, vh = video.videoHeight || 1280;
    let { x, y, w, h } = kotak;
    const k = mode === 'cover' ? Math.max(w / vw, h / vh) : Math.min(w / vw, h / vh);
    const dw = vw * k * skala, dh = vh * k * skala;
    cx.filter = filterCss || 'none';
    cx.drawImage(video, x + (w - dw) / 2 + geser, y + (h - dh) / 2, dw, dh);
    cx.filter = 'none';
    return { x: x + (w - dw) / 2, y: y + (h - dh) / 2, w: dw, h: dh };
  }
  function gambarLatar(t) {
    const l = LATAR.find((x) => x.id === st.latar);
    if (l.grad) {
      const g = cx.createLinearGradient(0, 0, W * 0.6, H);
      l.grad.forEach((c, i) => g.addColorStop(i / (l.grad.length - 1), c));
      cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    } else if (l.id === 'heft') {
      cx.fillStyle = '#fdfdf8'; cx.fillRect(0, 0, W, H);
      cx.strokeStyle = '#a9c8ff'; cx.lineWidth = 2;
      for (let y = 40; y < H; y += 44) { cx.beginPath(); cx.moveTo(0, y); cx.lineTo(W, y); cx.stroke(); }
      cx.strokeStyle = '#ff8a8a'; cx.beginPath(); cx.moveTo(70, 0); cx.lineTo(70, H); cx.stroke();
    } else if (l.id === 'punkte') {
      cx.fillStyle = '#e2252b'; cx.fillRect(0, 0, W, H); cx.fillStyle = '#ffce00';
      for (let y = 0; y < H + 60; y += 60) for (let x = (y / 60) % 2 ? 30 : 0; x < W + 60; x += 60) { cx.beginPath(); cx.arc(x, y + (t * 30) % 60, 12, 0, 7); cx.fill(); }
    }
  }
  function filterSekarang(t) {
    let f = (FILTER.find((x) => x.id === st.filter) || FILTER[0]).css;
    if (st.efek === 'regenbogen') f = (f === 'none' ? '' : f + ' ') + 'hue-rotate(' + Math.round(t * 120) + 'deg) saturate(1.4)';
    return f;
  }
  function gambarEfek(t) {
    const e = st.efek;
    if (e === 'konfetti') P.forEach((p) => {
      const y = ((p.y * H + t * p.v * 260) % (H + 60)) - 30, x = p.x * W + Math.sin(t * p.f + p.ph) * 30;
      cx.save(); cx.translate(x, y); cx.rotate(t * p.r); cx.fillStyle = p.c; cx.fillRect(-7 * p.s, -4 * p.s, 14 * p.s, 8 * p.s); cx.restore();
    });
    if (e === 'herzen') P.slice(0, 22).forEach((p) => {
      const y = H - ((p.y * H + t * p.v * 160) % (H + 120)) + 60, x = p.x * W + Math.sin(t * p.f + p.ph) * 40;
      cx.globalAlpha = Math.min(1, y / H + 0.2); cx.font = 40 * p.s + 30 + 'px "Noto Color Emoji",sans-serif'; cx.textAlign = 'center';
      cx.fillText(['💖', '❤️', '💕'][Math.floor(p.ph) % 3], x, y); cx.globalAlpha = 1;
    });
    if (e === 'schnee') { cx.fillStyle = 'rgba(255,255,255,.9)'; P.forEach((p) => {
      const y = ((p.y * H + t * p.v * 90) % (H + 20)) - 10, x = p.x * W + Math.sin(t * p.f + p.ph) * 25;
      cx.beginPath(); cx.arc(x, y, 3 + p.s * 4, 0, 7); cx.fill(); }); }
    if (e === 'sterne') P.slice(0, 26).forEach((p) => {
      cx.globalAlpha = (Math.sin(t * p.f * 3 + p.ph) + 1) / 2; cx.font = 26 + p.s * 26 + 'px "Noto Color Emoji",sans-serif'; cx.textAlign = 'center';
      cx.fillText('✨', p.x * W, p.y * H); cx.globalAlpha = 1;
    });
    if (e === 'blasen') { cx.strokeStyle = 'rgba(255,255,255,.75)'; cx.lineWidth = 3; P.slice(0, 30).forEach((p) => {
      const y = H - ((p.y * H + t * p.v * 120) % (H + 80)) + 40, x = p.x * W + Math.sin(t * p.f + p.ph) * 20;
      cx.beginPath(); cx.arc(x, y, 10 + p.s * 18, 0, 7); cx.stroke(); }); }
    if (e === 'flagge') {
      ['#111', '#e2252b', '#ffce00'].forEach((c, i) => {
        cx.fillStyle = c; cx.beginPath(); cx.moveTo(0, H);
        for (let x = 0; x <= W; x += 12) cx.lineTo(x, H - 150 + i * 34 + Math.sin(x / 70 + t * 4) * 14);
        for (let x = W; x >= 0; x -= 12) cx.lineTo(x, H - 150 + (i + 1) * 34 + Math.sin(x / 70 + t * 4) * 14);
        cx.closePath(); cx.fill();
      });
    }
    if (e === 'vhs') {
      cx.fillStyle = 'rgba(0,0,0,.18)'; for (let y = 0; y < H; y += 4) cx.fillRect(0, y, W, 1);
      cx.fillStyle = 'rgba(255,255,255,.08)'; cx.fillRect(0, (t * 300) % H, W, 30);
      cx.font = 'bold 34px monospace'; cx.textAlign = 'left';
      if (Math.floor(t * 2) % 2 === 0) { cx.fillStyle = '#ff3b3b'; cx.fillText('● REC', 40, 90); }
      cx.fillStyle = '#fff'; cx.textAlign = 'right'; cx.fillText('PLAY ▶  ' + fmt(t).slice(0, -2), W - 40, H - 60);
    }
    if (e === 'vignette') {
      const g = cx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.7)'); cx.fillStyle = g; cx.fillRect(0, 0, W, H);
      cx.fillStyle = '#000'; cx.fillRect(0, 0, W, 90); cx.fillRect(0, H - 90, W, 90);
    }
  }
  function gambarItem(it, pratinjau, idx) {
    cx.save(); cx.translate(it.x * W, it.y * H); cx.rotate(it.rot || 0);
    let w, h;
    if (it.jenis === 'emoji') {
      const fs = 110 * it.s; cx.font = fs + 'px "Noto Color Emoji",sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      cx.fillText(it.isi, 0, 0); w = fs * 1.1; h = fs * 1.1;
    } else if (it.jenis === 'kata') {
      const fs = 46 * it.s; cx.font = '900 ' + fs + 'px Inter, system-ui, sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      const [bg, fg] = WARNA_KATA[it.warna % WARNA_KATA.length];
      w = cx.measureText(it.isi).width + fs * 1.2; h = fs * 1.7;
      cx.rotate(-0.05); cx.shadowColor = 'rgba(0,0,0,.35)'; cx.shadowBlur = 16;
      cx.fillStyle = bg; rRect(-w / 2, -h / 2, w, h, h / 2.2); cx.fill(); cx.shadowBlur = 0;
      cx.fillStyle = fg; cx.fillText(it.isi, 0, 2);
    } else {
      const fs = 50 * it.s; cx.font = '800 ' + fs + 'px Inter, system-ui, sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      const baris = bungkus(it.isi, 560 / Math.max(0.6, it.s) * it.s, fs);
      const lh = fs * 1.25; w = Math.max(...baris.map((b) => cx.measureText(b).width)) + fs; h = baris.length * lh + fs * 0.5;
      if (it.gaya === 'kotak' || it.gaya === 'gelb') { cx.fillStyle = it.gaya === 'kotak' ? 'rgba(0,0,0,.75)' : '#ffce00'; rRect(-w / 2, -h / 2, w, h, 18); cx.fill(); }
      baris.forEach((b, i) => {
        const y = -((baris.length - 1) * lh) / 2 + i * lh;
        if (it.gaya === 'klassik') { cx.lineWidth = fs / 7; cx.strokeStyle = '#000'; cx.strokeText(b, 0, y); cx.fillStyle = '#fff'; }
        else if (it.gaya === 'neon') { cx.shadowColor = '#ff2bd6'; cx.shadowBlur = 24; cx.fillStyle = '#ffe9fb'; }
        else cx.fillStyle = it.gaya === 'gelb' ? '#111' : '#fff';
        cx.fillText(b, 0, y); cx.shadowBlur = 0;
      });
    }
    if (pratinjau && idx === dipilih) { cx.setLineDash([10, 8]); cx.strokeStyle = '#ffce00'; cx.lineWidth = 4; cx.strokeRect(-w / 2 - 10, -h / 2 - 10, w + 20, h + 20); cx.setLineDash([]); }
    cx.restore();
    it._box = { x: it.x * W - w / 2 - 10, y: it.y * H - h / 2 - 10, w: w + 20, h: h + 20 };
  }
  function bungkus(teks, maks, fs) {
    const kata = teks.split(/\s+/), baris = []; let skrg = '';
    kata.forEach((k) => { const coba = skrg ? skrg + ' ' + k : k; if (cx.measureText(coba).width > maks && skrg) { baris.push(skrg); skrg = k; } else skrg = coba; });
    if (skrg) baris.push(skrg); return baris;
  }
  function gambar(pratinjau) {
    const t = Math.max(0, (video.currentTime - st.mulai) / st.laju);
    cx.clearRect(0, 0, W, H); cx.fillStyle = '#000'; cx.fillRect(0, 0, W, H);
    const fcss = filterSekarang(t);
    const puls = st.efek === 'puls' ? 1 + 0.04 * Math.pow(Math.max(0, Math.sin(t * Math.PI * bpmMusik / 60)), 8) : 1;
    const geser = st.efek === 'vhs' ? Math.round(Math.sin(t * 37) * 2) : 0;
    if (st.latar === 'voll') gambarVideo('cover', { x: 0, y: 0, w: W, h: H }, fcss, puls, geser);
    else if (st.latar === 'blur') {
      cx.save(); gambarVideo('cover', { x: -40, y: -40, w: W + 80, h: H + 80 }, 'blur(30px) brightness(.65) saturate(1.3)'); cx.restore();
      cx.save(); cx.shadowColor = 'rgba(0,0,0,.5)'; cx.shadowBlur = 40;
      const k = { x: 40, y: 150, w: W - 80, h: H - 300 }; rRect(k.x, k.y, k.w, k.h, 34); cx.clip();
      gambarVideo('contain', k, fcss, puls, geser); cx.restore();
    } else {
      gambarLatar(t);
      const k = { x: 56, y: 150, w: W - 112, h: H - 300 };
      cx.save(); cx.shadowColor = 'rgba(0,0,0,.45)'; cx.shadowBlur = 50;
      const vw = video.videoWidth || 720, vh = video.videoHeight || 1280; const s = Math.min(k.w / vw, k.h / vh) * puls;
      const r = { x: k.x + (k.w - vw * s) / 2, y: k.y + (k.h - vh * s) / 2, w: vw * s, h: vh * s };
      cx.fillStyle = '#000'; rRect(r.x, r.y, r.w, r.h, 30); cx.fill(); cx.shadowBlur = 0; cx.clip();
      gambarVideo('contain', k, fcss, puls, geser); cx.restore();
    }
    gambarEfek(t);
    st.item.forEach((it, i) => gambarItem(it, pratinjau, i));
  }

  // ---------- loop pratinjau ----------
  function loop() {
    if (!merender) {
      if (video.currentTime >= st.akhir - 0.02 || video.ended) {
        video.currentTime = st.mulai; if (!video.paused) mulaiMusik(0);
      }
      gambar(true);
    }
    rafId = requestAnimationFrame(loop);
  }
  async function putar() {
    try { await ac.resume(); } catch (_) {}
    video.playbackRate = st.laju; video.preservesPitch = true;
    if (video.currentTime < st.mulai || video.currentTime >= st.akhir) video.currentTime = st.mulai;
    await video.play().catch(() => {});
    mulaiMusik((video.currentTime - st.mulai) / st.laju);
  }
  function jeda() { video.pause(); stopMusik(); }

  // ---------- panel ----------
  function chip(aktif, attr, isi) { return `<button class="ed-chip${aktif ? ' aktif' : ''}" ${attr}>${isi}</button>`; }
  function renderPanel(memuat) {
    const p = $('.ed-panel', el);
    $$('.ed-tab button').forEach((b) => b.classList.toggle('aktif', b.dataset.tab === tabAktif));
    const dur = durasiSumber;
    if (tabAktif === 'potong') {
      p.innerHTML = `
        <div class="ed-baris"><label>Start <b>${fmt(st.mulai)}</b></label><input type="range" min="0" max="${dur.toFixed(2)}" step="0.1" value="${st.mulai}" data-ubah="mulai"></div>
        <div class="ed-baris"><label>Ende <b>${fmt(st.akhir)}</b></label><input type="range" min="0" max="${dur.toFixed(2)}" step="0.1" value="${st.akhir}" data-ubah="akhir"></div>
        <div class="ed-info">Durasi hasil: <b>${((st.akhir - st.mulai) / st.laju).toFixed(1)} detik</b> (maks. ${opsi.maksDetik || 60})</div>
        <div class="ed-chips"><span class="ed-label">Tempo</span>${KECEPATAN.map((k) => chip(st.laju === k, `data-laju="${k}"`, k + '×')).join('')}</div>
        <div class="ed-baris"><label>🎙️ Suara asli <b>${Math.round(st.volAsli * 100)}%</b></label><input type="range" min="0" max="1.5" step="0.05" value="${st.volAsli}" data-ubah="volAsli"></div>`;
    } else if (tabAktif === 'filter') {
      p.innerHTML = `<div class="ed-chips ed-gulir">${FILTER.map((f) => chip(st.filter === f.id, `data-filter="${f.id}"`, `<i class="ed-sw" style="background:#888;filter:${f.css}"></i>${f.nama}`)).join('')}</div>
        <p class="ed-info">Filter warna untuk videomu.</p>`;
      gambarSwatchFilter();
    } else if (tabAktif === 'efek') {
      p.innerHTML = `<div class="ed-chips ed-gulir">${EFEK.map((f) => chip(st.efek === f.id, `data-efek="${f.id}"`, `<i class="ed-em">${f.em}</i>${f.nama}`)).join('')}</div>
        <p class="ed-info">Efek animasi di atas video.</p>`;
    } else if (tabAktif === 'latar') {
      p.innerHTML = `<div class="ed-chips ed-gulir">${LATAR.map((f) => chip(st.latar === f.id, `data-latar="${f.id}"`, `<i class="ed-sw" style="background:${f.sw}"></i>${f.nama}`)).join('')}</div>
        <p class="ed-info">Bingkai & latar di sekeliling videomu.</p>`;
    } else if (tabAktif === 'musik') {
      const gaya = window.Lagu ? window.Lagu.GAYA : [];
      p.innerHTML = `
        <div class="ed-chips ed-gulir">
          ${chip(st.musik === 'kein', 'data-musik="kein"', '<i class="ed-em">🔇</i>Ohne Musik')}
          ${gaya.map((g) => chip(st.musik === g.id, `data-musik="${g.id}"`, `<i class="ed-em">${g.em}</i>${g.nama}<small>${g.sub}</small>`)).join('')}
        </div>
        <div class="ed-chips ed-gulir" id="ed-musik-guru"><span class="ed-label">🎓 Dari guru</span><small class="ed-info">memuat…</small></div>
        <div class="ed-baris"><label>🎵 Volume musik <b>${Math.round(st.volMusik * 100)}%</b></label><input type="range" min="0" max="1" step="0.05" value="${st.volMusik}" data-ubah="volMusik"></div>
        <p class="ed-info">${memuat ? '⏳ Musik sedang dibuat…' : 'Musik dibuat pelan supaya bahasa Jerman-mu tetap jelas.'}</p>`;
      isiMusikGuru();
    } else if (tabAktif === 'stiker') {
      p.innerHTML = `<div class="ed-grid">${STIKER_EMOJI.map((e) => `<button class="ed-stk" data-emoji="${e}">${e}</button>`).join('')}</div>
        <div class="ed-chips ed-gulir">${STIKER_KATA.map((k, i) => `<button class="ed-kata" data-kata="${esc(k)}" style="background:${WARNA_KATA[i % WARNA_KATA.length][0]};color:${WARNA_KATA[i % WARNA_KATA.length][1]}">${esc(k)}</button>`).join('')}</div>
        <p class="ed-info">Ketuk stiker untuk menambah, geser di video untuk memindah.</p>`;
    } else if (tabAktif === 'teks') {
      p.innerHTML = `<div class="ed-teks">
          <input type="text" maxlength="80" placeholder="Schreib etwas auf Deutsch…" aria-label="Teks dalam bahasa Jerman">
          <button class="btn btn-utama btn-kecil" data-aksi="tambah-teks">＋</button></div>
        <div class="ed-chips">${GAYA_TEKS.map((g, i) => chip(i === (el._gayaTeks || 0), `data-gayateks="${i}"`, g.nama)).join('')}</div>
        <p class="ed-info" data-info-teks>Teks juga wajib bahasa Jerman 🇩🇪</p>`;
    }
  }
  const $$ = (s) => [...el.querySelectorAll(s)];
  async function isiMusikGuru() {
    const wadah = $('#ed-musik-guru', el); if (!wadah) return;
    try {
      const daftar = opsi.daftarMusikGuru ? await opsi.daftarMusikGuru() : [];
      if (!wadah.isConnected) return;
      wadah.innerHTML = '<span class="ed-label">🎓 Dari guru</span>' + (daftar.length
        ? daftar.map((m) => chip(st.musik === 'guru:' + m.id, `data-musik="guru:${m.id}"`, '<i class="ed-em">🎶</i>' + esc(m.judul))).join('')
        : '<small class="ed-info">Belum ada.</small>');
    } catch (_) { wadah.innerHTML = '<span class="ed-label">🎓 Dari guru</span><small class="ed-info">Tidak bisa dimuat.</small>'; }
  }
  function gambarSwatchFilter() {
    // pratinjau kecil memakai frame video saat ini
    try {
      const c = document.createElement('canvas'); c.width = 54; c.height = 54; const g = c.getContext('2d');
      const vw = video.videoWidth, vh = video.videoHeight; const s = Math.min(vw, vh);
      g.drawImage(video, (vw - s) / 2, (vh - s) / 2, s, s, 0, 0, 54, 54);
      const url = c.toDataURL('image/jpeg', 0.7);
      $$('.ed-panel .ed-sw').forEach((i) => { i.style.backgroundImage = `url(${url})`; i.style.backgroundSize = 'cover'; });
    } catch (_) {}
  }

  // ---------- interaksi ----------
  async function onKlik(e) {
    const b = e.target.closest('button'); if (!b) return;
    try { ac && ac.state === 'suspended' && (await ac.resume()); } catch (_) {}
    if (b.dataset.tab) { tabAktif = b.dataset.tab; return renderPanel(); }
    if (b.dataset.filter) { st.filter = b.dataset.filter; return renderPanel(); }
    if (b.dataset.efek) { st.efek = b.dataset.efek; return renderPanel(); }
    if (b.dataset.latar) { st.latar = b.dataset.latar; return renderPanel(); }
    if (b.dataset.musik) { if (video.paused) putar(); return pilihMusik(b.dataset.musik); }
    if (b.dataset.laju) { st.laju = +b.dataset.laju; video.playbackRate = st.laju; batasiDurasi(); mulaiMusik((video.currentTime - st.mulai) / st.laju); return renderPanel(); }
    if (b.dataset.emoji) return tambahItem({ jenis: 'emoji', isi: b.dataset.emoji, s: 1 });
    if (b.dataset.kata) return tambahItem({ jenis: 'kata', isi: b.dataset.kata, s: 1, warna: STIKER_KATA.indexOf(b.dataset.kata) });
    if (b.dataset.gayateks) { el._gayaTeks = +b.dataset.gayateks; return renderPanel(); }
    const a = b.dataset.aksi;
    if (a === 'play') return video.paused ? putar() : jeda();
    if (a === 'hapus-item') { st.item.splice(dipilih, 1); dipilih = -1; return tampilPilih(); }
    if (a === 'tambah-teks') return tambahTeks();
    if (a === 'batal') return tutup(null);
    if (a === 'lanjut') return lanjut();
  }
  function onInput(e) {
    const k = e.target.dataset.ubah; if (!k) return;
    const v = +e.target.value;
    if (k === 'ukuran') { if (st.item[dipilih]) st.item[dipilih].s = v; return; }
    if (k === 'mulai') { st.mulai = Math.min(v, st.akhir - 1); video.currentTime = st.mulai; batasiDurasi('mulai'); }
    if (k === 'akhir') { st.akhir = Math.max(v, st.mulai + 1); video.currentTime = Math.max(st.mulai, st.akhir - 1.5); batasiDurasi('akhir'); }
    if (k === 'volAsli') st.volAsli = v;
    if (k === 'volMusik') st.volMusik = v;
    aturVolume();
    const lbl = e.target.parentElement.querySelector('b');
    if (lbl) lbl.textContent = k.startsWith('vol') ? Math.round(v * 100) + '%' : fmt(k === 'mulai' ? st.mulai : st.akhir);
    const info = $('.ed-info b', el); if (info && tabAktif === 'potong') info.textContent = ((st.akhir - st.mulai) / st.laju).toFixed(1) + ' detik';
  }
  function batasiDurasi(dari) {
    const maks = (opsi.maksDetik || 60) * st.laju;
    if (st.akhir - st.mulai > maks) { if (dari === 'mulai') st.akhir = st.mulai + maks; else st.mulai = Math.max(0, st.akhir - maks); }
    if (st.akhir - st.mulai > maks) st.akhir = st.mulai + maks;
  }
  function tambahItem(it) {
    st.item.push({ x: 0.5, y: 0.4 + (st.item.length % 4) * 0.08, rot: 0, ...it });
    dipilih = st.item.length - 1; tampilPilih();
  }
  async function tambahTeks() {
    const inp = $('.ed-teks input', el), info = $('[data-info-teks]', el);
    const teks = inp.value.trim(); if (!teks) return;
    info.textContent = '⏳ Memeriksa…';
    const h = opsi.cekTeks ? await opsi.cekTeks(teks) : { ok: true };
    if (!h || !h.ok) { info.textContent = '⛔ ' + ((h && h.pesan) || 'Tidak bisa memeriksa.'); info.className = 'ed-info salah'; return; }
    info.textContent = '✅ ' + h.pesan; info.className = 'ed-info ok'; inp.value = '';
    tambahItem({ jenis: 'teks', isi: teks, s: 1, gaya: GAYA_TEKS[el._gayaTeks || 0].id });
  }
  function tampilPilih() {
    const box = $('.ed-pilih', el); const it = st.item[dipilih];
    box.hidden = !it; if (it) $('input', box).value = it.s;
  }
  let drag = null;
  function posKanvas(e) { const r = kanvas.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H }; }
  function onPointerDown(e) {
    const p = posKanvas(e);
    for (let i = st.item.length - 1; i >= 0; i--) {
      const b = st.item[i]._box;
      if (b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
        dipilih = i; drag = { dx: st.item[i].x * W - p.x, dy: st.item[i].y * H - p.y }; kanvas.setPointerCapture(e.pointerId); tampilPilih(); return;
      }
    }
    dipilih = -1; tampilPilih();
  }
  function onPointerMove(e) {
    if (!drag || !st.item[dipilih]) return;
    const p = posKanvas(e);
    st.item[dipilih].x = Math.min(1, Math.max(0, (p.x + drag.dx) / W));
    st.item[dipilih].y = Math.min(1, Math.max(0, (p.y + drag.dy) / H));
  }

  // ---------- membuat video akhir ----------
  const mimeRekam = () => ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
  async function render() {
    merender = true; dipilih = -1; tampilPilih();
    const proses = $('.ed-proses', el), bar = $('.ed-proses .progres div', el);
    proses.hidden = false; bar.style.width = '0%';
    jeda();
    try { await ac.resume(); } catch (_) {}
    const dest = ac.createMediaStreamDestination(); bus.connect(dest);
    const stream = kanvas.captureStream(30);
    dest.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    const mime = mimeRekam();
    const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 2500000, audioBitsPerSecond: 128000 });
    const potong = []; rec.ondataavailable = (e) => e.data && e.data.size && potong.push(e.data);
    video.currentTime = st.mulai;
    await new Promise((r) => { video.onseeked = () => { video.onseeked = null; r(); }; setTimeout(r, 1500); });
    video.playbackRate = st.laju; video.preservesPitch = true;
    const durHasil = (st.akhir - st.mulai) / st.laju;
    gambar(false);
    rec.start(500); mulaiMusik(0);
    await video.play();
    await new Promise((selesai) => {
      const langkah = () => {
        gambar(false);
        const t = (video.currentTime - st.mulai) / st.laju;
        bar.style.width = Math.min(100, (t / durHasil) * 100) + '%';
        if (video.currentTime >= st.akhir - 0.03 || video.ended) return selesai();
        requestAnimationFrame(langkah);
      };
      requestAnimationFrame(langkah);
    });
    video.pause(); stopMusik();
    await new Promise((r) => { rec.onstop = r; rec.stop(); });
    try { bus.disconnect(dest); } catch (_) {}
    proses.hidden = true; merender = false;
    const tipe = (rec.mimeType || mime || 'video/webm').split(';')[0];
    return { blob: new Blob(potong, { type: tipe }), tipe, durasi: durHasil };
  }
  async function lanjut() {
    if (!berubah()) return tutup({ asli: true, durasi: (st.akhir - st.mulai) });
    try { tutup(await render()); }
    catch (e) { merender = false; $('.ed-proses', el).hidden = true; opsi.toast && opsi.toast('Gagal membuat video: ' + (e.message || e), true); }
  }

  // ---------- buka / tutup ----------
  function tutup(hasil) {
    jeda(); cancelAnimationFrame(rafId); el.hidden = true;
    const cb = selesaiCb; selesaiCb = null; cb && cb(hasil);
  }
  async function getDurasi(v, dikenal) {
    if (dikenal && isFinite(dikenal)) return dikenal;
    if (isFinite(v.duration) && v.duration > 0) return v.duration;
    // video hasil MediaRecorder kadang tidak menyimpan durasi
    await new Promise((r) => { v.ontimeupdate = () => { v.ontimeupdate = null; r(); }; v.currentTime = 1e9; setTimeout(r, 2000); });
    const d = v.duration; v.currentTime = 0; return isFinite(d) ? d : 10;
  }

  window.Editor = {
    init(o) { opsi = o || {}; },
    buka(url, tipe, durasiDikenal, paksa) {
      if (!el) bangunDOM();
      return new Promise(async (selesai) => {
        selesaiCb = selesai; srcUrl = url; tipeAsli = tipe; wajibRender = !!paksa;
        video.src = url; video.muted = false;
        await new Promise((r, j) => { video.onloadedmetadata = r; video.onerror = j; }).catch(() => {});
        durasiSumber = await getDurasi(video, durasiDikenal);
        siapkanAudio();
        st = stateAwal(); dipilih = -1; tabAktif = 'potong'; bufferMusik = null; aturVolume();
        el.hidden = false; tampilPilih(); renderPanel();
        cancelAnimationFrame(rafId); loop(); putar();
        if (paksa && opsi.toast) opsi.toast('Video terlalu panjang/besar — potong dulu, lalu ketuk Weiter.', false);
      });
    },
  };
})();
