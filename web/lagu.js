// =============================================================
//  DeutschTok – generator musik latar (bebas hak cipta)
//  Semua lagu dibuat langsung oleh browser dengan Web Audio,
//  jadi aman dipakai & tidak perlu file MP3.
// =============================================================
(function () {
  'use strict';
  const SR = 44100;
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  const GAYA = [
    { id: 'lofi',    nama: 'Chill',        sub: 'Lo-Fi',      em: '☕', bpm: 80 },
    { id: 'pop',     nama: 'Sonnig',       sub: 'Pop',        em: '☀️', bpm: 110 },
    { id: 'edm',     nama: 'Party',        sub: 'EDM',        em: '🎉', bpm: 126 },
    { id: 'hiphop',  nama: 'Straße',       sub: 'Hip-Hop',    em: '🧢', bpm: 90 },
    { id: 'techno',  nama: 'Berlin',       sub: 'Techno',     em: '🖤', bpm: 128 },
    { id: 'polka',   nama: 'Oktoberfest',  sub: 'Polka',      em: '🥨', bpm: 120 },
    { id: 'akustik', nama: 'Lagerfeuer',   sub: 'Akustik',    em: '🔥', bpm: 100 },
    { id: 'retro',   nama: 'Retro 80er',   sub: 'Synthwave',  em: '🌆', bpm: 100 },
  ];

  function buat(gayaId, detik) {
    const g = GAYA.find((x) => x.id === gayaId) || GAYA[0];
    const dur = Math.max(2, Math.min(70, detik)) + 0.5;
    const ctx = new OfflineAudioContext(2, Math.ceil(SR * dur), SR);
    const master = ctx.createGain(); master.gain.value = 0.8;
    const komp = ctx.createDynamicsCompressor();
    komp.threshold.value = -14; komp.ratio.value = 4;
    master.connect(komp); komp.connect(ctx.destination);
    // fade in/out
    master.gain.setValueAtTime(0, 0);
    master.gain.linearRampToValueAtTime(0.8, 0.4);
    master.gain.setValueAtTime(0.8, Math.max(0.5, dur - 1.8));
    master.gain.linearRampToValueAtTime(0, dur - 0.1);

    // noise
    const nb = ctx.createBuffer(1, SR, SR); const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    const out = (node, vol, pan = 0) => {
      const gn = ctx.createGain(); gn.gain.value = vol;
      const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      node.connect(gn);
      if (p) { p.pan.value = pan; gn.connect(p); p.connect(master); } else gn.connect(master);
      return gn;
    };
    const env = (gn, t, a, d, puncak = 1, akhir = 0.0001) => {
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.exponentialRampToValueAtTime(puncak, t + a);
      gn.gain.exponentialRampToValueAtTime(akhir, t + a + d);
    };
    // ---- instrumen ----
    const kick = (t, v = 1) => {
      const o = ctx.createOscillator(); const gn = ctx.createGain();
      o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      o.connect(gn); env(gn, t, 0.003, 0.4, 1); out(gn, 0.9 * v); o.start(t); o.stop(t + 0.45);
    };
    const noiseHit = (t, f, tipe, d, v, pan = 0) => {
      const s = ctx.createBufferSource(); s.buffer = nb;
      const fl = ctx.createBiquadFilter(); fl.type = tipe; fl.frequency.value = f;
      const gn = ctx.createGain(); s.connect(fl); fl.connect(gn); env(gn, t, 0.002, d, 1);
      out(gn, v, pan); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.05);
    };
    const snare = (t, v = 1) => { noiseHit(t, 1800, 'highpass', 0.18, 0.45 * v); tone(t, 190, 0.08, 0.25 * v, 'triangle'); };
    const clap = (t, v = 1) => { [0, 0.012, 0.024].forEach((d) => noiseHit(t + d, 1300, 'bandpass', 0.14, 0.5 * v)); };
    const hat = (t, open = false, v = 1) => noiseHit(t, 8000, 'highpass', open ? 0.22 : 0.045, 0.22 * v, 0.2);
    const shaker = (t, v = 1) => noiseHit(t, 6000, 'bandpass', 0.06, 0.18 * v, -0.2);
    function tone(t, f, d, v, tipe = 'sine', a = 0.005, pan = 0) {
      const o = ctx.createOscillator(); o.type = tipe; o.frequency.value = f;
      const gn = ctx.createGain(); o.connect(gn); env(gn, t, a, d, 1); out(gn, v, pan);
      o.start(t); o.stop(t + a + d + 0.05); return o;
    }
    const bass = (t, m, d, v = 0.5, tipe = 'sawtooth', cut = 600) => {
      const o = ctx.createOscillator(); o.type = tipe; o.frequency.value = hz(m);
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cut; fl.Q.value = 2;
      const gn = ctx.createGain(); o.connect(fl); fl.connect(gn); env(gn, t, 0.01, d, 1, 0.01);
      out(gn, v); o.start(t); o.stop(t + d + 0.1);
    };
    const pad = (t, notes, d, v = 0.12, cut = 1400) => {
      notes.forEach((m, i) => [0, 7].forEach((det) => {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det - 3;
        const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = cut;
        const gn = ctx.createGain(); o.connect(fl); fl.connect(gn);
        gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(1, t + Math.min(0.5, d / 3));
        gn.gain.setValueAtTime(1, t + d * 0.8); gn.gain.linearRampToValueAtTime(0.0001, t + d);
        out(gn, v / notes.length, (i - 1) * 0.3); o.start(t); o.stop(t + d + 0.05);
      }));
    };
    const pluck = (t, m, d = 0.35, v = 0.18, tipe = 'triangle', pan = 0) => tone(t, hz(m), d, v, tipe, 0.003, pan);
    const lead = (t, m, d, v = 0.12) => {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = hz(m);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5.5; const lg = ctx.createGain(); lg.gain.value = 6;
      lfo.connect(lg); lg.connect(o.detune);
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 2200;
      const gn = ctx.createGain(); o.connect(fl); fl.connect(gn); env(gn, t, 0.02, d, 1, 0.01);
      out(gn, v, 0.1); o.start(t); lfo.start(t); o.stop(t + d + 0.1); lfo.stop(t + d + 0.1);
    };
    const akordeon = (t, notes, d, v = 0.1) => notes.forEach((m) => [1, 2, 3].forEach((h, k) => {
      const o = ctx.createOscillator(); o.type = k ? 'sine' : 'square'; o.frequency.value = hz(m) * h;
      const gn = ctx.createGain(); o.connect(gn); env(gn, t, 0.01, d, 1, 0.01);
      out(gn, v / notes.length / (h * 1.5)); o.start(t); o.stop(t + d + 0.05);
    }));

    const B = 60 / g.bpm; // satu ketukan
    const tr = (m, arr) => arr.map((x) => x + m);
    const bar = (fn) => { for (let b = 0, t = 0; t < dur; b++, t = b * 4 * B) fn(b, t); };

    if (g.id === 'lofi') {
      const P = [[57, 60, 64, 67], [50, 53, 57, 60], [55, 59, 62, 65], [48, 52, 55, 59]];
      bar((b, t) => {
        const ak = P[b % 4];
        pad(t, ak, 4 * B, 0.1, 900); bass(t, ak[0] - 12, 2 * B, 0.35, 'triangle', 400); bass(t + 2.5 * B, ak[0] - 12, 1.2 * B, 0.3, 'triangle', 400);
        if (b > 0) { kick(t, 0.7); kick(t + 2.5 * B, 0.6); snare(t + B, 0.5); snare(t + 3 * B, 0.5); }
        for (let i = 0; i < 8; i++) hat(t + i * B / 2 + (i % 2 ? B * 0.08 : 0), false, 0.5);
        [0, 2, 1, 3, 2, 1].forEach((k, i) => { if (Math.random() < 0.75) pluck(t + i * B * 0.66, ak[k] + 12, 0.6, 0.12, 'sine', 0.3); });
      });
    } else if (g.id === 'pop') {
      const P = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]];
      const mel = [0, 2, 4, 2, 7, 4, 2, 0];
      bar((b, t) => {
        const ak = P[b % 4]; pad(t, ak, 4 * B, 0.08, 1800);
        for (let i = 0; i < 8; i++) bass(t + i * B / 2, ak[0] - 24 + (i === 7 ? 2 : 0), B / 2.2, 0.35, 'square', 700);
        if (b > 0) { kick(t); kick(t + 2 * B); clap(t + B); clap(t + 3 * B); }
        for (let i = 0; i < 8; i++) hat(t + i * B / 2, i % 2 === 1, 0.6);
        if (b > 1) mel.forEach((s, i) => pluck(t + i * B / 2, ak[0] + 12 + [0, 2, 4, 5, 7, 9, 11, 12][s % 8] - (s > 6 ? 0 : 0), 0.3, 0.12, 'triangle', -0.2));
      });
    } else if (g.id === 'edm') {
      const P = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
      bar((b, t) => {
        const ak = P[b % 4]; const masuk = b >= 2;
        for (let i = 0; i < 4; i++) { if (masuk || i % 2 === 0) kick(t + i * B); hat(t + i * B + B / 2, true, 0.7); bass(t + i * B + B / 2, ak[0] - 24, B / 2.5, 0.45, 'sawtooth', 900); }
        if (masuk) { clap(t + B); clap(t + 3 * B); }
        [0, 1.5, 3].forEach((s) => pad(t + s * B, tr(12, ak), B * 0.45, 0.16, 3500));
        if (masuk) for (let i = 0; i < 16; i++) pluck(t + i * B / 4, ak[i % 3] + 24, 0.12, 0.07, 'sawtooth', i % 2 ? 0.4 : -0.4);
      });
    } else if (g.id === 'hiphop') {
      const P = [[48, 51, 55], [44, 48, 51], [46, 50, 53], [43, 47, 50]];
      bar((b, t) => {
        const ak = P[b % 4];
        kick(t); kick(t + 1.75 * B, 0.8); kick(t + 2.5 * B);
        snare(t + B, 0.9); snare(t + 3 * B, 0.9);
        for (let i = 0; i < 16; i++) if (i % 2 === 0 || Math.random() < 0.35) hat(t + i * B / 4, false, 0.55);
        bass(t, ak[0] - 12, 1.6 * B, 0.6, 'sine', 300); bass(t + 2.5 * B, ak[0] - 12, 1.3 * B, 0.55, 'sine', 300);
        [0, 0.75, 1.5, 2.5, 3.25].forEach((s, i) => pluck(t + s * B, ak[i % 3] + 12, 0.5, 0.13, 'triangle', 0.25));
      });
    } else if (g.id === 'techno') {
      bar((b, t) => {
        for (let i = 0; i < 4; i++) { kick(t + i * B); hat(t + i * B + B / 2, true, 0.6); }
        if (b >= 1) { clap(t + B, 0.8); clap(t + 3 * B, 0.8); }
        const seq = [45, 45, 57, 45, 48, 45, 57, 50, 45, 45, 55, 45, 48, 57, 45, 52];
        seq.forEach((m, i) => bass(t + i * B / 4, m - 12, B / 4.5, 0.32, 'sawtooth', 300 + 1800 * (0.5 + 0.5 * Math.sin((b * 16 + i) / 10))));
        if (b % 2 === 1) pad(t + 3.5 * B, [57, 60, 64], B * 0.4, 0.12, 2500);
      });
    } else if (g.id === 'polka') {
      const P = [[53, 57, 60], [48, 52, 55, 58], [48, 52, 55, 58], [53, 57, 60]];
      const mel = [[72, 69, 72, 77], [76, 72, 70, 67], [70, 72, 76, 79], [77, 72, 69, 65]];
      bar((b, t) => {
        const ak = P[b % 4];
        for (let i = 0; i < 4; i++) {
          bass(t + i * B, (i % 2 ? ak[2] : ak[0]) - 24, B * 0.45, 0.5, 'triangle', 500);   // tuba
          akordeon(t + i * B + B / 2, ak, B * 0.35, 0.22);                                   // "pah"
          snare(t + i * B + B / 2, 0.25);
        }
        if (b >= 1) mel[b % 4].forEach((m, i) => lead(t + i * B, m - 12, B * 0.8, 0.1));
      });
    } else if (g.id === 'akustik') {
      const P = [[55, 59, 62, 67], [50, 54, 57, 62], [52, 55, 59, 64], [48, 52, 55, 60]];
      bar((b, t) => {
        const ak = P[b % 4];
        [0, 1, 1.5, 2.5, 3, 3.5].forEach((s, k) => ak.forEach((m, i) => pluck(t + s * B + i * 0.012 * (k % 2 ? -1 : 1), m + 12, 0.45, 0.07, 'triangle', (i - 1.5) * 0.2)));
        bass(t, ak[0] - 12, 1.8 * B, 0.3, 'triangle', 500); bass(t + 2 * B, ak[0] - 12, 1.8 * B, 0.28, 'triangle', 500);
        for (let i = 0; i < 8; i++) shaker(t + i * B / 2, i % 2 ? 0.6 : 1);
        if (b > 0) { clap(t + B, 0.5); clap(t + 3 * B, 0.5); kick(t, 0.5); }
      });
    } else { // retro
      const P = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
      bar((b, t) => {
        const ak = P[b % 4]; pad(t, ak, 4 * B, 0.14, 2000);
        for (let i = 0; i < 8; i++) bass(t + i * B / 2, ak[0] - 24, B / 2.3, 0.4, 'sawtooth', 800);
        kick(t); kick(t + 2 * B); snare(t + B, 1.1); snare(t + 3 * B, 1.1);
        for (let i = 0; i < 8; i++) hat(t + i * B / 2, false, 0.5);
        for (let i = 0; i < 16; i++) pluck(t + i * B / 4, ak[i % 3] + 24, 0.15, 0.06, 'square', i % 2 ? 0.3 : -0.3);
      });
    }
    return ctx.startRendering();
  }

  const cache = new Map();
  window.Lagu = {
    GAYA,
    async ambil(gayaId, detik) {
      const k = gayaId + ':' + Math.ceil(detik);
      if (!cache.has(k)) cache.set(k, buat(gayaId, detik));
      return cache.get(k);
    },
  };
})();
