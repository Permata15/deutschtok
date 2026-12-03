// =============================================================
//  Musik latar lembut, dibuat langsung oleh browser (Web Audio)
//  -> tanpa file MP3, tanpa masalah hak cipta.
//  Volume kecil, dan otomatis DIAM saat video bersuara, supaya
//  bahasa Jerman di video tetap terdengar jelas.
// =============================================================
(function () {
  const VOLUME = 0.045;           // pelan sekali, hanya pemanis
  let ctx = null, master = null, filter = null, timer = null;
  let nyala = false, diredam = false, langkah = 0, waktuBerikut = 0;

  // Progresi akor santai: Cmaj7 – Am7 – Fmaj7 – G6 (frekuensi MIDI)
  const AKOR = [
    [48, 55, 59, 64], [45, 52, 55, 60], [41, 48, 52, 57], [43, 50, 55, 59],
  ];
  const ARPEGIO = [0, 2, 3, 1, 2, 3, 2, 1];
  const TEMPO = 0.42;             // detik per langkah (8 langkah = 1 akor)
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function siapkan() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1400;
    filter.connect(master);
    master.connect(ctx.destination);
  }

  function nada(freq, mulai, durasi, vol, tipe) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tipe;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, mulai);
    g.gain.linearRampToValueAtTime(vol, mulai + Math.min(0.6, durasi / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, mulai + durasi);
    o.connect(g);
    g.connect(filter);
    o.start(mulai);
    o.stop(mulai + durasi + 0.05);
  }

  function jadwalkan() {
    while (waktuBerikut < ctx.currentTime + 0.6) {
      const akor = AKOR[Math.floor(langkah / 8) % AKOR.length];
      const t = waktuBerikut;
      if (langkah % 8 === 0) {
        // pad akor (dua osilator sedikit berbeda supaya hangat)
        akor.forEach((m) => {
          nada(hz(m), t, TEMPO * 8.5, 0.10, 'triangle');
          nada(hz(m) * 1.003, t, TEMPO * 8.5, 0.05, 'sine');
        });
        nada(hz(akor[0] - 12), t, TEMPO * 8, 0.16, 'sine'); // bas
      }
      // arpeggio lembut satu oktaf di atas
      const m = akor[ARPEGIO[langkah % 8]] + 12;
      if (langkah % 2 === 0 || Math.random() < 0.35) nada(hz(m), t, 0.9, 0.06, 'sine');
      waktuBerikut += TEMPO;
      langkah++;
    }
  }

  function aturVolume() {
    if (!ctx) return;
    const target = nyala && !diredam && !document.hidden ? VOLUME : 0;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(target, ctx.currentTime, target ? 0.8 : 0.15);
  }

  window.Musik = {
    mulai() {
      siapkan();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      nyala = true;
      if (!timer) {
        waktuBerikut = ctx.currentTime + 0.1;
        timer = setInterval(jadwalkan, 200);
      }
      aturVolume();
    },
    henti() {
      nyala = false;
      aturVolume();
      if (timer) setTimeout(() => { if (!nyala && timer) { clearInterval(timer); timer = null; } }, 800);
    },
    redam(ya) { diredam = !!ya; aturVolume(); },
    get nyala() { return nyala; },
  };
  document.addEventListener('visibilitychange', aturVolume);
})();
