// =============================================================
//  DeutschTok — logika aplikasi
// =============================================================
(function () {
  'use strict';
  const C = window.DT_CONFIG || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inisial = (n) => (n || '?').trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
  const jeda = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const waktuLalu = (iso) => {
    const d = (Date.now() - new Date(iso)) / 1000;
    if (d < 60) return 'baru saja';
    if (d < 3600) return Math.floor(d / 60) + ' mnt';
    if (d < 86400) return Math.floor(d / 3600) + ' jam';
    return Math.floor(d / 86400) + ' hr';
  };

  // ---------- toast ----------
  let toastT;
  function toast(pesan, salah = false) {
    const el = $('#toast');
    el.textContent = pesan;
    el.className = 'toast' + (salah ? ' salah' : '');
    el.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => (el.hidden = true), salah ? 4200 : 2600);
  }
  const pesanError = (e) => (e && (e.message || e.error_description || e.msg)) || 'Terjadi kesalahan. Coba lagi.';

  // ---------- belum dikonfigurasi ----------
  if (!C.SUPABASE_URL || !C.SUPABASE_KEY || !window.supabase) {
    $('#layar-setup').hidden = false;
    return;
  }

  const sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_KEY, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });

  let saya = null;        // profil pengguna

  // ---------- musik dari guru (dipakai editor) ----------
  let cacheMusikGuru = null, waktuCacheMusik = 0;
  async function daftarMusikGuru(segar) {
    if (!segar && cacheMusikGuru && Date.now() - waktuCacheMusik < 40 * 60 * 1000) return cacheMusikGuru;
    const { data, error } = await sb.from('musik').select('id, judul, path, dibuat').order('dibuat', { ascending: false });
    if (error) throw error;
    const paths = data.map((m) => m.path);
    const urls = {};
    if (paths.length) {
      const r = await sb.storage.from('musik').createSignedUrls(paths, 3600);
      (r.data || []).forEach((d) => { if (d.signedUrl) urls[d.path] = d.signedUrl; });
    }
    cacheMusikGuru = data.map((m) => ({ ...m, url: urls[m.path] })).filter((m) => m.url);
    waktuCacheMusik = Date.now();
    return cacheMusikGuru;
  }
  window.Editor && window.Editor.init({
    maksDetik: C.MAKS_DURASI_DETIK,
    toast: (m, e) => toast(m, e),
    cekTeks: async (teks) => { const { data, error } = await sb.rpc('cek_teks', { teks, catat: true }); return error ? null : data; },
    daftarMusikGuru: () => daftarMusikGuru(false),
  });
  let sesi = null;
  let viewAktif = 'beranda';

  // =============================================================
  //  MASUK / KELUAR
  // =============================================================
  function tampilMasuk(pesan) {
    $('#aplikasi').hidden = true;
    $('#layar-masuk').hidden = false;
    const p = $('#pesan-masuk');
    p.hidden = !pesan;
    p.textContent = pesan || '';
  }

  // Error dari Google/Supabase setelah kembali ke aplikasi
  (function bacaErrorUrl() {
    const q = new URLSearchParams(location.search);
    const h = new URLSearchParams(location.hash.replace(/^#/, ''));
    const err = q.get('error_description') || h.get('error_description') || q.get('error') || h.get('error');
    if (err) {
      sessionStorage.setItem('dt_err', err);
      history.replaceState(null, '', location.pathname);
    }
  })();

  // ---------- aplikasi Android (Capacitor) ----------
  const CAP = window.Capacitor;
  const NATIVE = !!(CAP && CAP.isNativePlatform && CAP.isNativePlatform());
  const PLUGIN = (n) => (CAP && CAP.Plugins && CAP.Plugins[n]) || null;
  const REDIRECT_APP = 'deutschtok://login';
  document.documentElement.classList.toggle('native', NATIVE);

  if (NATIVE && PLUGIN('App')) {
    // Google mengembalikan pengguna ke deutschtok://login?code=...
    PLUGIN('App').addListener('appUrlOpen', async ({ url }) => {
      if (!url || !url.startsWith(REDIRECT_APP)) return;
      try { PLUGIN('Browser') && (await PLUGIN('Browser').close()); } catch (_) {}
      const u = new URL(url.replace('deutschtok://', 'https://x/'));
      const q = new URLSearchParams(u.search + '&' + u.hash.replace(/^#/, ''));
      const kode = q.get('code');
      if (kode) {
        const { error } = await sb.auth.exchangeCodeForSession(kode);
        if (error) tampilMasuk(pesanError(error));
      } else if (q.get('error') || q.get('error_description')) {
        tampilMasuk('Tidak bisa masuk: akun ini bukan akun @' + C.DOMAIN_SEKOLAH + ' atau belum diundang guru.');
      }
      $('#btn-google').disabled = false;
    });
  }

  $('#btn-google').addEventListener('click', async () => {
    $('#btn-google').disabled = true;
    const { data, error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: NATIVE ? REDIRECT_APP : location.origin + location.pathname,
        skipBrowserRedirect: NATIVE,
        queryParams: { hd: C.DOMAIN_SEKOLAH, prompt: 'select_account' },
      },
    });
    if (error) { $('#btn-google').disabled = false; return tampilMasuk(pesanError(error)); }
    // Google tidak mengizinkan login di dalam WebView -> buka di Chrome (Custom Tab)
    if (NATIVE && data && data.url) {
      if (PLUGIN('Browser')) await PLUGIN('Browser').open({ url: data.url, presentationStyle: 'popover' });
      else location.href = data.url;
      setTimeout(() => ($('#btn-google').disabled = false), 4000);
    }
  });

  $('#btn-keluar').addEventListener('click', async () => {
    Musik.henti();
    await sb.auth.signOut();
    location.reload();
  });

  async function mulaiSesi(s) {
    sesi = s;
    const email = (s.user.email || '').toLowerCase();
    if (!email.endsWith('@' + C.DOMAIN_SEKOLAH)) {
      await sb.auth.signOut();
      return tampilMasuk('Gunakan akun sekolah @' + C.DOMAIN_SEKOLAH + '.');
    }
    const { data, error } = await sb.from('profil').select('*').eq('id', s.user.id).maybeSingle();
    if (error) {
      // gangguan koneksi/sesi: jangan langsung keluar, cukup minta coba lagi
      return tampilMasuk('Koneksi bermasalah. Tutup lalu buka lagi aplikasinya, atau masuk ulang.');
    }
    if (!data) {
      await sb.auth.signOut();
      return tampilMasuk('Akunmu belum diundang guru. Minta gurumu menambahkan email ' + email + '.');
    }
    if (!data.aktif) {
      await sb.auth.signOut();
      return tampilMasuk('Akunmu sedang dinonaktifkan. Hubungi gurumu.');
    }
    saya = data;
    $('#layar-masuk').hidden = true;
    $('#aplikasi').hidden = false;
    $('#nav-guru').hidden = saya.peran !== 'guru';
    pasangPerlindungan();
    pasangMusik();
    keView('beranda');
    if (saya.peran === 'guru') hitungModerasi();
  }

  // Perbarui sesi saat aplikasi dibuka lagi (HP sering menghentikan timer di latar belakang)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { sb.auth.startAutoRefresh(); sb.auth.getSession(); }
    else sb.auth.stopAutoRefresh();
  });

  sb.auth.onAuthStateChange((event, s) => {
    if (event === 'SIGNED_OUT') { saya = null; return; }
    if (s && !saya && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) {
      // jalankan di luar callback supaya tidak macet (anjuran supabase-js)
      setTimeout(() => mulaiSesi(s), 0);
    }
  });

  (async () => {
    const { data } = await sb.auth.getSession();
    if (!data.session) {
      const err = sessionStorage.getItem('dt_err');
      sessionStorage.removeItem('dt_err');
      tampilMasuk(err ? 'Tidak bisa masuk: akun ini bukan akun @' + C.DOMAIN_SEKOLAH + ' atau belum diundang guru.' : '');
    }
  })();

  // =============================================================
  //  NAVIGASI
  // =============================================================
  function keView(nama) {
    viewAktif = nama;
    $$('.view').forEach((v) => (v.hidden = v.id !== 'view-' + nama));
    $$('.nav-btn').forEach((b) => b.classList.toggle('aktif', b.dataset.ke === nama));
    const judul = { beranda: 'DeutschTok', peringkat: 'Bestenliste', unggah: 'Hochladen', profil: 'Mein Profil', guru: 'Lehrer' };
    $('#judul-atas').textContent = judul[nama] || 'DeutschTok';
    if (nama !== 'beranda') jedaSemuaVideo();
    if (nama !== 'unggah' && aliranKamera) tutupKamera();
    if (nama === 'beranda') { if (!feedSudahDimuat) muatFeed(true); else putarYangTerlihat(); }
    if (nama === 'peringkat') muatPeringkat();
    if (nama === 'profil') muatProfil();
    if (nama === 'guru') bukaTabGuru(tabGuru);
    aturRedamMusik();
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ke]');
    if (b) keView(b.dataset.ke);
  });

  // =============================================================
  //  PERLINDUNGAN KONTEN (mempersulit screenshot & unduh)
  //  Catatan jujur: browser tidak mengizinkan web memblokir
  //  screenshot 100%. Yang kita lakukan: watermark nama penonton,
  //  layar diburamkan saat aplikasi ditinggal/PrintScreen ditekan,
  //  dan menu simpan/unduh video dimatikan.
  // =============================================================
  let sudahLindungi = false;
  function pasangPerlindungan() {
    if (sudahLindungi) return;
    sudahLindungi = true;
    const tirai = $('#tirai');
    const tutup = (ms) => {
      document.body.classList.add('lindungi');
      tirai.hidden = false;
      if (ms) setTimeout(buka, ms);
    };
    const buka = () => { document.body.classList.remove('lindungi'); tirai.hidden = true; };
    document.addEventListener('visibilitychange', () => (document.hidden ? tutup() : buka()));
    window.addEventListener('blur', () => tutup());
    window.addEventListener('focus', buka);
    document.addEventListener('contextmenu', (e) => { if (!e.target.closest('input, textarea')) e.preventDefault(); });
    document.addEventListener('dragstart', (e) => e.preventDefault());
    document.addEventListener('keydown', (e) => {
      const k = (e.key || '').toLowerCase();
      if (k === 'printscreen' || ((e.metaKey || e.ctrlKey) && e.shiftKey && ['s', '3', '4', '5'].includes(k)) || ((e.ctrlKey || e.metaKey) && ['s', 'p'].includes(k))) {
        e.preventDefault();
        tutup(1500);
      }
    });
    document.addEventListener('keyup', (e) => {
      if ((e.key || '').toLowerCase() === 'printscreen') {
        tutup(1500);
        try { navigator.clipboard.writeText(''); } catch (_) {}
      }
    });
  }
  function watermarkHTML() {
    const teks = esc(saya.nama + ' · ' + saya.email);
    return '<div class="watermark" aria-hidden="true">' + Array(14).fill('<span>' + teks + '</span>').join('') + '</div>';
  }
  function kunciVideo(v) {
    v.setAttribute('controlslist', 'nodownload noremoteplayback noplaybackrate');
    v.setAttribute('disablepictureinpicture', '');
    v.setAttribute('playsinline', '');
    v.disableRemotePlayback = true;
  }

  // =============================================================
  //  MUSIK LATAR
  // =============================================================
  const musikDiizinkan = () => localStorage.getItem('dt_musik') !== '0';
  function pasangMusik() {
    $('#set-musik').checked = musikDiizinkan();
    $('#btn-musik').style.opacity = musikDiizinkan() ? '1' : '.45';
    // browser hanya mengizinkan audio setelah sentuhan pertama
    const sekali = () => { if (musikDiizinkan()) Musik.mulai(); aturRedamMusik(); };
    document.addEventListener('pointerdown', sekali, { once: true });
  }
  function setMusik(ya) {
    localStorage.setItem('dt_musik', ya ? '1' : '0');
    $('#set-musik').checked = ya;
    $('#btn-musik').style.opacity = ya ? '1' : '.45';
    if (ya) Musik.mulai(); else Musik.henti();
    aturRedamMusik();
    toast(ya ? '🎵 Musik latar nyala' : '🔇 Musik latar mati');
  }
  $('#btn-musik').addEventListener('click', () => setMusik(!musikDiizinkan()));
  $('#set-musik').addEventListener('change', (e) => setMusik(e.target.checked));
  // musik diam jika ada video yang sedang berbunyi
  function aturRedamMusik() {
    const adaSuara = $$('video').some((v) => !v.paused && !v.muted && v.offsetParent !== null);
    Musik.redam(adaSuara);
  }
  document.addEventListener('play', aturRedamMusik, true);
  document.addEventListener('pause', aturRedamMusik, true);
  document.addEventListener('volumechange', aturRedamMusik, true);

  // =============================================================
  //  URL VIDEO (file privat -> link sementara 1 jam)
  // =============================================================
  async function urlTertanda(paths) {
    const unik = [...new Set(paths.filter(Boolean))];
    if (!unik.length) return {};
    const { data, error } = await sb.storage.from('video').createSignedUrls(unik, 3600);
    if (error) throw error;
    const peta = {};
    (data || []).forEach((d) => { if (d.signedUrl) peta[d.path] = d.signedUrl; });
    return peta;
  }

  // =============================================================
  //  BERANDA / FEED
  // =============================================================
  const PER_HAL = 8;
  let feedSudahDimuat = false, feedHabis = false, feedMemuat = false, feedOffset = 0;
  let suaraNyala = false;
  const sudahDitonton = new Set();
  const feedEl = $('#feed');

  const pengamat = new IntersectionObserver((entri) => {
    entri.forEach((en) => {
      const v = $('video', en.target);
      if (!v) return;
      if (en.isIntersecting && en.intersectionRatio > 0.65 && viewAktif === 'beranda') {
        v.muted = !suaraNyala;
        v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
        // muat video berikutnya lebih awal
        const nx = en.target.nextElementSibling;
        if (nx) { const vn = $('video', nx); if (vn && vn.preload !== 'auto') vn.preload = 'auto'; }
        if (!nx || !nx.nextElementSibling) muatFeed(false);
      } else {
        v.pause();
      }
    });
  }, { root: feedEl, threshold: [0, 0.65, 1] });

  function jedaSemuaVideo() { $$('#feed video').forEach((v) => v.pause()); }
  function putarYangTerlihat() {
    const t = feedEl.scrollTop, h = feedEl.clientHeight;
    $$('.item', feedEl).forEach((it) => {
      const v = $('video', it);
      if (Math.abs(it.offsetTop - t) < h / 2) { v.muted = !suaraNyala; v.play().catch(() => {}); }
    });
  }

  async function muatFeed(awal) {
    if (feedMemuat || (!awal && feedHabis)) return;
    feedMemuat = true;
    if (awal) {
      feedEl.innerHTML = '<div class="memuat">Memuat video…</div>';
      feedOffset = 0; feedHabis = false;
    }
    try {
      const { data, error } = await sb.from('video')
        .select('id, caption, path_video, path_poster, jumlah_suka, jumlah_komentar, dibuat, user_id, profil!video_user_id_fkey(nama, kelas)')
        .eq('status', 'disetujui')
        .order('dibuat', { ascending: false })
        .range(feedOffset, feedOffset + PER_HAL - 1);
      if (error) throw error;
      if (awal) feedEl.innerHTML = '';
      feedSudahDimuat = true;
      feedOffset += data.length;
      if (data.length < PER_HAL) feedHabis = true;
      $('#feed-kosong').hidden = !(awal && data.length === 0);
      if (!data.length) return;

      const ids = data.map((v) => v.id);
      const [urls, sukaku] = await Promise.all([
        urlTertanda(data.flatMap((v) => [v.path_video, v.path_poster])),
        sb.from('suka').select('video_id').eq('user_id', saya.id).in('video_id', ids),
      ]);
      const disukai = new Set((sukaku.data || []).map((s) => s.video_id));
      data.forEach((v) => feedEl.appendChild(buatItem(v, urls, disukai.has(v.id))));
      if (awal) $('#petunjuk-suara').hidden = suaraNyala;
    } catch (e) {
      if (awal) feedEl.innerHTML = '<div class="memuat">Gagal memuat. Tarik ulang / buka lagi.</div>';
      toast(pesanError(e), true);
    } finally {
      feedMemuat = false;
    }
  }

  function buatItem(v, urls, disukai) {
    const it = document.createElement('article');
    it.className = 'item';
    it.dataset.id = v.id;
    const p = v.profil || {};
    const bolehHapus = saya.peran === 'guru' || v.user_id === saya.id;
    it.innerHTML =
      '<video loop preload="metadata" playsinline muted></video>' +
      watermarkHTML() +
      '<div class="overlay-info"><span class="nama">' + esc(p.nama) + '</span><span class="kelas">' + esc(p.kelas) + ' · ' + waktuLalu(v.dibuat) + '</span>' +
      '<p class="caption">' + esc(v.caption) + '</p></div>' +
      '<div class="rel">' +
      '<button type="button" class="b-suka' + (disukai ? ' disukai' : '') + '" aria-pressed="' + disukai + '" aria-label="Like"><span class="ikon">❤️</span><span class="n">' + v.jumlah_suka + '</span></button>' +
      '<button type="button" class="b-komentar" aria-label="Komentar"><span class="ikon">💬</span><span class="n">' + v.jumlah_komentar + '</span></button>' +
      '<button type="button" class="b-suara" aria-label="Suara"><span class="ikon">' + (suaraNyala ? '🔊' : '🔇') + '</span></button>' +
      (bolehHapus ? '<button type="button" class="b-hapus" aria-label="Hapus video"><span class="ikon">🗑️</span></button>' : '') +
      '</div>';
    const vid = $('video', it);
    kunciVideo(vid);
    if (urls[v.path_poster]) vid.poster = urls[v.path_poster];
    vid.src = urls[v.path_video] || '';
    let coba = 0;
    vid.addEventListener('error', async () => {
      if (coba++ > 0) return;
      try { const u = await urlTertanda([v.path_video]); vid.src = u[v.path_video]; vid.load(); } catch (_) {}
    });
    // catat "sudah ditonton" setelah 3 detik diputar
    vid.addEventListener('timeupdate', () => {
      if (vid.currentTime > 3 && !sudahDitonton.has(v.id)) {
        sudahDitonton.add(v.id);
        sb.from('tontonan').insert({ video_id: v.id }).then(() => {});
      }
    });

    // ketuk = jeda/putar (+ nyalakan suara pertama kali); ketuk dua kali = like
    let ketukTerakhir = 0, ketukT;
    vid.addEventListener('click', () => {
      const kini = Date.now();
      if (kini - ketukTerakhir < 300) {
        clearTimeout(ketukT);
        ketukTerakhir = 0;
        if (!$('.b-suka', it).classList.contains('disukai')) toggleSuka(v, it);
        const h = document.createElement('div'); h.className = 'hati-besar'; h.textContent = '❤️';
        it.appendChild(h); setTimeout(() => h.remove(), 900);
        return;
      }
      ketukTerakhir = kini;
      ketukT = setTimeout(() => {
        if (!suaraNyala) { setSuara(true); return; }
        if (vid.paused) vid.play().catch(() => {}); else vid.pause();
      }, 280);
    });
    $('.b-suka', it).addEventListener('click', () => toggleSuka(v, it));
    $('.b-komentar', it).addEventListener('click', () => bukaKomentar(v, it));
    $('.b-suara', it).addEventListener('click', () => setSuara(!suaraNyala));
    const bh = $('.b-hapus', it);
    if (bh) bh.addEventListener('click', () => hapusVideo(v, it));
    pengamat.observe(it);
    return it;
  }

  function setSuara(ya) {
    suaraNyala = ya;
    $('#petunjuk-suara').hidden = true;
    $$('#feed .b-suara .ikon').forEach((i) => (i.textContent = ya ? '🔊' : '🔇'));
    $$('#feed video').forEach((v) => (v.muted = !ya));
    aturRedamMusik();
  }

  const sukaSibuk = new Set();
  async function toggleSuka(v, it) {
    if (sukaSibuk.has(v.id)) return;
    sukaSibuk.add(v.id);
    const b = $('.b-suka', it), n = $('.n', b);
    const sudah = b.classList.contains('disukai');
    b.classList.toggle('disukai', !sudah);
    b.setAttribute('aria-pressed', String(!sudah));
    n.textContent = Math.max(0, +n.textContent + (sudah ? -1 : 1));
    const { error } = sudah
      ? await sb.from('suka').delete().eq('video_id', v.id).eq('user_id', saya.id)
      : await sb.from('suka').insert({ video_id: v.id });
    if (error && error.code !== '23505') {
      b.classList.toggle('disukai', sudah);
      n.textContent = Math.max(0, +n.textContent + (sudah ? 1 : -1));
      toast(pesanError(error), true);
    }
    sukaSibuk.delete(v.id);
  }

  async function hapusVideo(v, it) {
    if (it.dataset.yakin !== '1') {
      it.dataset.yakin = '1';
      toast('Ketuk 🗑️ sekali lagi untuk menghapus video ini.');
      setTimeout(() => (it.dataset.yakin = ''), 3500);
      return;
    }
    const { error } = await sb.from('video').delete().eq('id', v.id);
    if (error) return toast(pesanError(error), true);
    await sb.storage.from('video').remove([v.path_video, v.path_poster].filter(Boolean));
    pengamat.unobserve(it);
    it.remove();
    toast('Video dihapus.');
  }

  // =============================================================
  //  KOMENTAR (wajib bahasa Jerman)
  // =============================================================
  let videoKomentar = null, itemKomentar = null;
  const lembar = $('#lembar-komentar');

  async function bukaKomentar(v, it) {
    videoKomentar = v; itemKomentar = it;
    lembar.hidden = false;
    $('#cek-komentar').textContent = '';
    $('#daftar-komentar').innerHTML = '<li class="redup">Memuat…</li>';
    const { data, error } = await sb.from('komentar')
      .select('id, isi, dibuat, user_id, profil(nama, kelas)')
      .eq('video_id', v.id).order('dibuat', { ascending: true }).limit(200);
    if (error) { $('#daftar-komentar').innerHTML = ''; return toast(pesanError(error), true); }
    $('#daftar-komentar').innerHTML = data.length ? '' : '<li class="redup">Noch keine Kommentare. Schreib den ersten! ✍️</li>';
    data.forEach(tambahKomentarKeDaftar);
  }
  function tambahKomentarKeDaftar(k) {
    const ul = $('#daftar-komentar');
    if (ul.firstElementChild && ul.firstElementChild.classList.contains('redup')) ul.innerHTML = '';
    const li = document.createElement('li');
    const bolehHapus = k.user_id === saya.id || saya.peran === 'guru';
    li.innerHTML = '<div class="av">' + esc(inisial(k.profil && k.profil.nama)) + '</div>' +
      '<div class="isi"><b>' + esc(k.profil && k.profil.nama) + '</b><small>' + waktuLalu(k.dibuat) + '</small><p>' + esc(k.isi) + '</p></div>' +
      (bolehHapus ? '<button class="hps" type="button" aria-label="Hapus komentar">Hapus</button>' : '');
    if (bolehHapus) $('.hps', li).addEventListener('click', async () => {
      const { error } = await sb.from('komentar').delete().eq('id', k.id);
      if (error) return toast(pesanError(error), true);
      li.remove();
      ubahAngkaKomentar(-1);
    });
    ul.appendChild(li);
    ul.scrollTop = ul.scrollHeight;
  }
  function ubahAngkaKomentar(d) {
    if (!itemKomentar) return;
    const n = $('.b-komentar .n', itemKomentar);
    n.textContent = Math.max(0, +n.textContent + d);
  }
  lembar.addEventListener('click', (e) => { if (e.target.closest('[data-tutup]')) lembar.hidden = true; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') lembar.hidden = true; });

  // pemeriksa bahasa Jerman langsung saat mengetik
  function pasangCekLangsung(input, out, tombol) {
    const cek = jeda(async () => {
      const t = input.value.trim();
      if (!t) { out.textContent = ''; out.className = 'cek'; return; }
      const { data, error } = await sb.rpc('cek_teks', { teks: t, catat: false });
      if (error || !data) { out.textContent = '⚠️ Tidak bisa memeriksa sekarang. Periksa internet, lalu coba lagi.'; out.className = 'cek salah'; return; }
      out.textContent = data.ok ? '✅ ' + data.pesan : '⛔ ' + data.pesan;
      out.className = 'cek ' + (data.ok ? 'ok' : 'salah');
      if (tombol) tombol.disabled = !data.ok;
    }, 500);
    input.addEventListener('input', () => { if (tombol) tombol.disabled = true; cek(); });
  }
  pasangCekLangsung($('#input-komentar'), $('#cek-komentar'), $('#btn-kirim-komentar'));

  $('#form-komentar').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#input-komentar');
    const isi = input.value.trim();
    if (!isi || !videoKomentar) return;
    const btn = $('#btn-kirim-komentar');
    btn.disabled = true;
    const cek = await sb.rpc('cek_teks', { teks: isi, catat: true });
    if (cek.data && !cek.data.ok) {
      $('#cek-komentar').textContent = '⛔ ' + cek.data.pesan;
      $('#cek-komentar').className = 'cek salah';
      return;
    }
    const { data, error } = await sb.from('komentar').insert({ video_id: videoKomentar.id, isi })
      .select('id, isi, dibuat, user_id').single();
    if (error) {
      $('#cek-komentar').textContent = '⛔ ' + pesanError(error);
      $('#cek-komentar').className = 'cek salah';
      btn.disabled = false;
      return;
    }
    input.value = '';
    $('#cek-komentar').textContent = '✅ Danke! +3 poin';
    $('#cek-komentar').className = 'cek ok';
    tambahKomentarKeDaftar({ ...data, profil: { nama: saya.nama } });
    ubahAngkaKomentar(1);
  });

  // =============================================================
  //  UNGGAH VIDEO
  // =============================================================
  $('#aturan-durasi').textContent = C.MAKS_DURASI_DETIK;
  $('#aturan-ukuran').textContent = C.MAKS_UKURAN_MB;
  let fileDipilih = null, posterBlob = null, durasiVideo = 0, urlPratinjau = null;
  const TIPE = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };

  function resetUnggah() {
    fileDipilih = null; posterBlob = null; durasiVideo = 0;
    if (urlPratinjau) URL.revokeObjectURL(urlPratinjau);
    urlPratinjau = null;
    $('#pratinjau').removeAttribute('src');
    $('#form-unggah').reset();
    $('#form-unggah').hidden = true;
    $('#unggah-pilih').hidden = false;
    $('#cek-caption').textContent = '';
    $('#pesan-unggah').hidden = true;
    $('#progres').hidden = true;
    $('#btn-kirim').disabled = false;
  }
  $('#btn-batal-unggah').addEventListener('click', resetUnggah);

  async function pilihFile(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    const tipe = f.type && f.type.startsWith('video/') ? f.type.split(';')[0] : TIPE[ext];
    if (!tipe || !Object.values(TIPE).includes(tipe)) return toast('Format video harus MP4, MOV, atau WEBM.', true);
    siapkanVideo(f, tipe, null);
  }

  async function siapkanVideo(f, tipe, durasiDiketahui) {
    if (f.size > 400 * 1024 * 1024) return toast('Video terlalu besar (maks. 400 MB untuk diedit).', true);
    // 1) baca durasi
    const urlSumber = URL.createObjectURL(f);
    const probe = document.createElement('video'); probe.preload = 'metadata'; probe.muted = true; probe.src = urlSumber;
    const bisaDibaca = await new Promise((ok) => { probe.onloadedmetadata = () => ok(true); probe.onerror = () => ok(false); setTimeout(() => ok(true), 4000); });
    if (!bisaDibaca) { URL.revokeObjectURL(urlSumber); return toast('Video tidak bisa dibaca. Coba file lain.', true); }
    const durProbe = isFinite(probe.duration) ? probe.duration : null;
    const durAwal = durasiDiketahui || durProbe;
    const paksa = f.size > C.MAKS_UKURAN_MB * 1024 * 1024 || (durAwal && durAwal > C.MAKS_DURASI_DETIK + 1);
    // 2) editor (filter, efek, musik, stiker, teks, potong)
    Musik.redam(true);
    const hasil = window.Editor ? await window.Editor.buka(urlSumber, tipe, durAwal, paksa) : { asli: true, durasi: durAwal || 0 };
    aturRedamMusik();
    if (!hasil) { URL.revokeObjectURL(urlSumber); return; }
    let blob = f, tipeAkhir = tipe, durAkhir = hasil.durasi || durAwal || 0;
    if (!hasil.asli) { blob = hasil.blob; tipeAkhir = hasil.tipe; durAkhir = hasil.durasi; }
    URL.revokeObjectURL(urlSumber);
    if (blob.size > C.MAKS_UKURAN_MB * 1024 * 1024) return toast('Hasil video masih terlalu besar. Potong lebih pendek.', true);
    if (durAkhir > C.MAKS_DURASI_DETIK + 1) return toast('Video masih terlalu panjang. Maksimal ' + C.MAKS_DURASI_DETIK + ' detik.', true);
    // 3) siapkan formulir unggah
    const ext = Object.keys(TIPE).find((k) => TIPE[k] === tipeAkhir) || 'mp4';
    fileDipilih = new File([blob], 'video.' + (tipeAkhir === 'video/quicktime' ? 'mov' : ext), { type: tipeAkhir });
    urlPratinjau = URL.createObjectURL(fileDipilih);
    const v = $('#pratinjau');
    kunciVideo(v);
    v.src = urlPratinjau;
    await new Promise((ok) => { v.onloadedmetadata = ok; v.onerror = ok; setTimeout(ok, 4000); });
    durasiVideo = Math.round(durAkhir);
    posterBlob = await buatPoster(v).catch(() => null);
    $('#unggah-pilih').hidden = true;
    $('#form-unggah').hidden = false;
    $('#btn-kirim').disabled = true;
    v.currentTime = 0;
    v.play().catch(() => {});
  }

  // ---------- perekam di dalam aplikasi (720p, bitrate hemat) ----------
  document.body.appendChild($('#perekam')); // di atas navigasi
  let aliranKamera = null, perekam = null, potongan = [], arahKamera = 'user', mulaiRekam = 0, timerRekam = null;
  const mimeRekam = () => ['video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';

  async function bukaKamera() {
    if (!navigator.mediaDevices || !window.MediaRecorder) {
      return toast('HP/browser ini belum mendukung rekam di aplikasi. Pakai "Rekam dengan kamera HP".', true);
    }
    try {
      tutupAliran();
      aliranKamera = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: arahKamera, width: { ideal: 720 }, height: { ideal: 1280 }, frameRate: { ideal: 30, max: 30 } },
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (e) {
      return toast('Kamera/mikrofon tidak diizinkan. Izinkan akses kamera di pengaturan browser.', true);
    }
    const k = $('#kamera');
    k.srcObject = aliranKamera;
    k.classList.toggle('cermin', arahKamera === 'user');
    $('#perekam').hidden = false;
    $('#timer-rekam').textContent = '0:00 / ' + fmtDetik(C.MAKS_DURASI_DETIK);
    Musik.redam(true);
  }
  function tutupAliran() { if (aliranKamera) aliranKamera.getTracks().forEach((t) => t.stop()); aliranKamera = null; }
  function tutupKamera() {
    if (perekam && perekam.state === 'recording') { perekam.onstop = null; perekam.stop(); }
    clearInterval(timerRekam);
    tutupAliran();
    $('#perekam').hidden = true;
    $('#btn-rekam').classList.remove('merekam');
    $('#timer-rekam').classList.remove('merekam');
    aturRedamMusik();
  }
  const fmtDetik = (d) => Math.floor(d / 60) + ':' + String(Math.floor(d % 60)).padStart(2, '0');

  function mulaiAtauHenti() {
    if (perekam && perekam.state === 'recording') { perekam.stop(); return; }
    if (!aliranKamera) return;
    const mime = mimeRekam();
    potongan = [];
    perekam = new MediaRecorder(aliranKamera, { mimeType: mime || undefined, videoBitsPerSecond: 1200000, audioBitsPerSecond: 96000 });
    perekam.ondataavailable = (e) => e.data && e.data.size && potongan.push(e.data);
    perekam.onstop = () => {
      const durasi = (Date.now() - mulaiRekam) / 1000;
      clearInterval(timerRekam);
      const tipe = (perekam.mimeType || mime || 'video/webm').split(';')[0];
      const blob = new Blob(potongan, { type: tipe });
      tutupKamera();
      if (durasi < 2) return toast('Videonya terlalu pendek. Rekam minimal 2 detik.', true);
      siapkanVideo(blob, tipe, durasi);
    };
    perekam.start(1000);
    mulaiRekam = Date.now();
    $('#btn-rekam').classList.add('merekam');
    $('#btn-rekam').setAttribute('aria-label', 'Berhenti merekam');
    $('#timer-rekam').classList.add('merekam');
    timerRekam = setInterval(() => {
      const d = (Date.now() - mulaiRekam) / 1000;
      $('#timer-rekam').textContent = fmtDetik(d) + ' / ' + fmtDetik(C.MAKS_DURASI_DETIK);
      if (d >= C.MAKS_DURASI_DETIK) perekam.stop();
    }, 250);
  }
  $('#btn-buka-kamera').addEventListener('click', bukaKamera);
  $('#btn-tutup-kamera').addEventListener('click', tutupKamera);
  $('#btn-rekam').addEventListener('click', mulaiAtauHenti);
  $('#btn-balik-kamera').addEventListener('click', () => {
    if (perekam && perekam.state === 'recording') return toast('Hentikan rekaman dulu untuk ganti kamera.');
    arahKamera = arahKamera === 'user' ? 'environment' : 'user';
    bukaKamera();
  });

  $('#file-rekam').addEventListener('change', pilihFile);
  $('#file-galeri').addEventListener('change', pilihFile);

  function buatPoster(v) {
    return new Promise((ok, gagal) => {
      const ambil = () => {
        try {
          const skala = Math.min(1, 540 / (v.videoWidth || 540));
          const c = document.createElement('canvas');
          c.width = Math.round((v.videoWidth || 540) * skala);
          c.height = Math.round((v.videoHeight || 960) * skala);
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
          c.toBlob((b) => (b ? ok(b) : gagal()), 'image/jpeg', 0.75);
        } catch (e) { gagal(e); }
      };
      v.addEventListener('seeked', ambil, { once: true });
      v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
      setTimeout(() => gagal(new Error('timeout')), 5000);
    });
  }

  pasangCekLangsung($('#caption'), $('#cek-caption'), $('#btn-kirim'));

  // unggah dengan indikator progres (XHR ke Storage API)
  function unggahFile(path, file, onProgres) {
    return new Promise((ok, gagal) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', C.SUPABASE_URL + '/storage/v1/object/video/' + path);
      xhr.setRequestHeader('Authorization', 'Bearer ' + sesi.access_token);
      xhr.setRequestHeader('apikey', C.SUPABASE_KEY);
      xhr.setRequestHeader('x-upsert', 'false');
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgres && onProgres(e.loaded / e.total);
      xhr.onload = () => (xhr.status < 300 ? ok() : gagal(new Error(bacaErrorStorage(xhr.responseText))));
      xhr.onerror = () => gagal(new Error('Koneksi terputus saat mengunggah.'));
      const fd = new FormData();
      fd.append('cacheControl', '3600');
      fd.append('', file);
      xhr.send(fd);
    });
  }
  function bacaErrorStorage(t) {
    try { const j = JSON.parse(t); return j.message || j.error || t; } catch (_) { return t || 'Gagal mengunggah.'; }
  }

  $('#form-unggah').addEventListener('submit', async (e) => {
    e.preventDefault();
    const pesan = $('#pesan-unggah');
    pesan.hidden = true;
    const caption = $('#caption').value.trim();
    if (!fileDipilih) return;
    if (!$('#setuju').checked) { pesan.textContent = 'Centang pernyataan dulu ya.'; pesan.hidden = false; return; }
    const btn = $('#btn-kirim');
    btn.disabled = true;
    const { data: sesiBaru } = await sb.auth.getSession();
    sesi = sesiBaru.session || sesi;
    const cek = await sb.rpc('cek_teks', { teks: caption, catat: true });
    if (!cek.data || !cek.data.ok) {
      pesan.textContent = (cek.data && cek.data.pesan) || pesanError(cek.error);
      pesan.hidden = false; btn.disabled = false; return;
    }
    const dasar = saya.id + '/' + Date.now();
    const ext = fileDipilih.name.split('.').pop();
    const pathVideo = dasar + '.' + ext;
    const pathPoster = posterBlob ? dasar + '.jpg' : null;
    $('#progres').hidden = false;
    try {
      await unggahFile(pathVideo, fileDipilih, (p) => ($('#progres-isi').style.width = Math.round(p * 95) + '%'));
      if (pathPoster) await unggahFile(pathPoster, new File([posterBlob], 'poster.jpg', { type: 'image/jpeg' }));
      const { error } = await sb.from('video').insert({
        caption, path_video: pathVideo, path_poster: pathPoster, durasi_detik: durasiVideo,
      });
      if (error) {
        await sb.storage.from('video').remove([pathVideo, pathPoster].filter(Boolean));
        throw error;
      }
      $('#progres-isi').style.width = '100%';
      toast(saya.peran === 'guru' ? '✅ Video tayang!' : '✅ Terkirim! Video tampil setelah disetujui guru.');
      resetUnggah();
      feedSudahDimuat = false;
      keView('profil');
    } catch (err) {
      pesan.textContent = pesanError(err);
      pesan.hidden = false;
      btn.disabled = false;
      $('#progres').hidden = true;
    }
  });

  // =============================================================
  //  PERINGKAT
  // =============================================================
  let papan = 'video', periode = 'semua';
  $$('[data-papan]').forEach((b) => b.addEventListener('click', () => {
    papan = b.dataset.papan;
    $$('[data-papan]').forEach((x) => x.classList.toggle('aktif', x === b));
    muatPeringkat();
  }));
  $$('[data-periode]').forEach((b) => b.addEventListener('click', () => {
    periode = b.dataset.periode;
    $$('[data-periode]').forEach((x) => x.classList.toggle('aktif', x === b));
    muatPeringkat();
  }));

  async function muatPeringkat() {
    const fn = papan === 'video' ? 'peringkat_video' : 'peringkat_skor';
    $('#daftar-peringkat').innerHTML = '<li class="redup">Memuat…</li>';
    $('#podium').innerHTML = '';
    const { data, error } = await sb.rpc(fn, { periode });
    if (error) { $('#daftar-peringkat').innerHTML = ''; return toast(pesanError(error), true); }
    const nilai = (r) => (papan === 'video' ? r.jumlah : r.skor);
    const satuan = papan === 'video' ? ' video' : ' poin';
    if (!data.length) { $('#daftar-peringkat').innerHTML = '<li class="redup">Belum ada data. Ayo mulai! 💪</li>'; return; }
    const medali = ['🥇', '🥈', '🥉'];
    const urut = [1, 0, 2].filter((i) => data[i]);
    $('#podium').innerHTML = urut.map((i) => {
      const r = data[i];
      return '<div class="p p' + (i + 1) + '"><div class="medali">' + medali[i] + '</div><div class="n">' + esc(r.nama) +
        '</div><div class="k">' + esc(r.kelas) + '</div><div class="v">' + nilai(r) + '</div></div>';
    }).join('');
    $('#daftar-peringkat').innerHTML = data.slice(3).map((r, i) =>
      '<li class="' + (r.user_id === saya.id ? 'saya' : '') + '"><span class="no">' + (i + 4) + '</span><span class="n">' + esc(r.nama) +
      '<small>' + esc(r.kelas) + (papan === 'skor' ? ' · 🎬' + r.n_video + ' 💬' + r.n_komentar + ' ❤️' + r.n_suka : '') + '</small></span><span class="v">' + nilai(r) + satuan + '</span></li>').join('');
  }

  // =============================================================
  //  PROFIL
  // =============================================================
  let promptPasang = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); if (NATIVE) return; promptPasang = e; $('#btn-pasang').hidden = false; });
  $('#btn-pasang').addEventListener('click', async () => {
    if (!promptPasang) return;
    promptPasang.prompt();
    await promptPasang.userChoice;
    promptPasang = null;
    $('#btn-pasang').hidden = true;
  });

  async function muatProfil() {
    $('#avatar').textContent = inisial(saya.nama);
    $('#profil-nama').textContent = saya.nama;
    $('#profil-info').textContent = (saya.kelas ? saya.kelas + ' · ' : '') + saya.email + (saya.peran === 'guru' && saya.kelas !== 'Guru' ? ' · Guru' : '');
    const [poin, vids] = await Promise.all([
      sb.from('poin').select('jenis, nilai').eq('user_id', saya.id),
      sb.from('video').select('id, caption, path_video, path_poster, status, alasan_tolak, jumlah_suka, dibuat').eq('user_id', saya.id).order('dibuat', { ascending: false }),
    ]);
    const p = poin.data || [];
    const hit = (j) => p.filter((x) => x.jenis === j).length;
    $('#skor-total').textContent = p.reduce((a, x) => a + x.nilai, 0);
    $('#skor-video').textContent = hit('video');
    $('#skor-komentar').textContent = hit('komentar');
    $('#skor-suka').textContent = hit('suka');
    $('#skor-tonton').textContent = hit('tonton');

    const daftar = vids.data || [];
    const grid = $('#video-saya');
    if (!daftar.length) { grid.innerHTML = '<p class="redup" style="grid-column:1/-1">Belum ada video. Ketuk ＋ untuk membuat video pertamamu!</p>'; return; }
    const urls = await urlTertanda(daftar.map((v) => v.path_poster)).catch(() => ({}));
    const label = { menunggu: '⏳ Menunggu', disetujui: '✅ Tayang', ditolak: '❌ Ditolak' };
    grid.innerHTML = '';
    daftar.forEach((v) => {
      const d = document.createElement('div');
      d.className = 'thumb';
      if (urls[v.path_poster]) d.style.backgroundImage = 'url("' + urls[v.path_poster] + '")';
      d.innerHTML = '<span class="status ' + v.status + '">' + label[v.status] + '</span>' +
        '<button class="btn-ikon hapus" type="button" aria-label="Hapus video">🗑️</button>' +
        '<div class="bawah">' + (v.status === 'ditolak' && v.alasan_tolak ? '💬 ' + esc(v.alasan_tolak) : '❤️ ' + v.jumlah_suka + ' · ' + esc(v.caption.slice(0, 40))) + '</div>';
      $('.hapus', d).addEventListener('click', async () => {
        if (d.dataset.yakin !== '1') { d.dataset.yakin = '1'; toast('Ketuk 🗑️ sekali lagi untuk menghapus.'); setTimeout(() => (d.dataset.yakin = ''), 3500); return; }
        const { error } = await sb.from('video').delete().eq('id', v.id);
        if (error) return toast(pesanError(error), true);
        await sb.storage.from('video').remove([v.path_video, v.path_poster].filter(Boolean));
        d.remove(); feedSudahDimuat = false; toast('Video dihapus.');
      });
      grid.appendChild(d);
    });
  }

  // =============================================================
  //  PANEL GURU
  // =============================================================
  let tabGuru = 'moderasi';
  $$('[data-guru]').forEach((b) => b.addEventListener('click', () => bukaTabGuru(b.dataset.guru)));
  function bukaTabGuru(t) {
    if (!saya || saya.peran !== 'guru') return;
    tabGuru = t;
    $$('[data-guru]').forEach((x) => x.classList.toggle('aktif', x.dataset.guru === t));
    $$('.guru-bagian').forEach((s) => (s.hidden = s.id !== 'guru-' + t));
    ({ moderasi: muatModerasi, siswa: muatUndangan, filter: muatFilter, musik: muatMusikGuru, rekap: muatRekap })[t]();
  }

  async function hitungModerasi() {
    const { count } = await sb.from('video').select('id', { count: 'exact', head: true }).eq('status', 'menunggu');
    const b = $('#badge-moderasi');
    b.hidden = !count; b.textContent = count || '';
  }

  // --- moderasi ---
  async function muatModerasi() {
    const wadah = $('#daftar-moderasi');
    wadah.innerHTML = '<p class="redup">Memuat…</p>';
    const { data, error } = await sb.from('video')
      .select('id, caption, path_video, path_poster, durasi_detik, dibuat, profil!video_user_id_fkey(nama, kelas)')
      .eq('status', 'menunggu').order('dibuat', { ascending: true }).limit(30);
    if (error) return (wadah.innerHTML = '<p class="pesan-error">' + esc(pesanError(error)) + '</p>');
    hitungModerasi();
    if (!data.length) return (wadah.innerHTML = '<div class="kartu">🎉 Tidak ada video yang menunggu persetujuan.</div>');
    const urls = await urlTertanda(data.flatMap((v) => [v.path_video, v.path_poster]));
    wadah.innerHTML = '';
    data.forEach((v) => {
      const k = document.createElement('div');
      k.className = 'kartu-moderasi';
      k.innerHTML = '<div><b>' + esc(v.profil && v.profil.nama) + '</b> <span class="redup">' + esc(v.profil && v.profil.kelas) + ' · ' + waktuLalu(v.dibuat) + (v.durasi_detik ? ' · ' + v.durasi_detik + ' dtk' : '') + '</span></div>' +
        '<video controls preload="metadata"></video>' +
        '<p style="margin:0">“' + esc(v.caption) + '”</p>' +
        '<p class="redup" style="margin:0;font-size:.85rem">Dengarkan: apakah siswa berbicara bahasa Jerman dengan jelas dan sopan?</p>' +
        '<input class="cari alasan" type="text" placeholder="Alasan ditolak (opsional), mis. Bitte mehr Deutsch sprechen!">' +
        '<div class="baris-tombol"><button class="btn btn-bahaya tolak" type="button">❌ Tolak</button><button class="btn btn-hijau setuju" type="button">✅ Setujui</button></div>';
      const vid = $('video', k);
      kunciVideo(vid);
      vid.src = urls[v.path_video] || '';
      if (urls[v.path_poster]) vid.poster = urls[v.path_poster];
      const putuskan = async (status) => {
        const alasan = $('.alasan', k).value.trim() || null;
        const { error: er } = await sb.from('video').update({ status, alasan_tolak: status === 'ditolak' ? alasan : null }).eq('id', v.id);
        if (er) return toast(pesanError(er), true);
        k.remove();
        feedSudahDimuat = false;
        toast(status === 'disetujui' ? 'Video disetujui (+10 poin untuk siswa).' : 'Video ditolak.');
        hitungModerasi();
        if (!wadah.children.length) muatModerasi();
      };
      $('.setuju', k).addEventListener('click', () => putuskan('disetujui'));
      $('.tolak', k).addEventListener('click', () => putuskan('ditolak'));
      wadah.appendChild(k);
    });
  }

  // --- siswa & undangan ---
  let cacheUndangan = [], cacheProfil = [];
  async function muatUndangan() {
    const [u, p] = await Promise.all([
      sb.from('undangan').select('*').order('kelas').order('nama'),
      sb.from('profil').select('id, email, aktif'),
    ]);
    if (u.error) return toast(pesanError(u.error), true);
    cacheUndangan = u.data; cacheProfil = p.data || [];
    tampilUndangan();
  }
  function tampilUndangan() {
    const q = $('#cari-siswa').value.trim().toLowerCase();
    const daftar = cacheUndangan.filter((r) => !q || (r.nama + ' ' + r.kelas + ' ' + r.email).toLowerCase().includes(q));
    const masuk = new Map(cacheProfil.map((p) => [p.email, p]));
    $('#daftar-undangan').innerHTML = '<p class="redup">' + cacheUndangan.length + ' undangan · ' + cacheProfil.length + ' sudah pernah masuk</p>' +
      '<table><thead><tr><th>Nama</th><th>Kelas</th><th>Status</th><th>Email</th><th></th></tr></thead><tbody>' +
      daftar.map((r) => {
        const pr = masuk.get(r.email);
        const st = pr ? (pr.aktif ? '<span class="pil ya">Sudah masuk</span>' : '<span class="pil mati">Nonaktif</span>') : '<span class="pil belum">Belum masuk</span>';
        return '<tr><td>' + esc(r.nama) + (r.peran === 'guru' ? ' 👩‍🏫' : '') + '</td><td>' + esc(r.kelas) + '</td><td>' + st + '</td><td>' + esc(r.email) +
          '</td><td><button class="btn btn-kecil btn-bahaya cabut" data-email="' + esc(r.email) + '" type="button">Cabut</button></td></tr>';
      }).join('') + '</tbody></table>';
    $$('.cabut', $('#daftar-undangan')).forEach((b) => b.addEventListener('click', async () => {
      if (b.dataset.yakin !== '1') { b.dataset.yakin = '1'; b.textContent = 'Yakin?'; return; }
      if (b.dataset.email === saya.email) return toast('Tidak bisa mencabut akun sendiri.', true);
      const { error } = await sb.from('undangan').delete().eq('email', b.dataset.email);
      if (error) return toast(pesanError(error), true);
      toast('Undangan dicabut, akun dinonaktifkan.');
      muatUndangan();
    }));
  }
  $('#cari-siswa').addEventListener('input', jeda(tampilUndangan, 200));

  $('#btn-undang').addEventListener('click', async () => {
    const baris = $('#input-undangan').value.split(/\r?\n/).map((b) => b.trim()).filter(Boolean);
    const peran = $('#undang-guru').checked ? 'guru' : 'siswa';
    const valid = [], salah = [];
    baris.forEach((b) => {
      const kol = b.split(/\t|;|,/).map((x) => x.trim());
      const email = (kol[0] || '').toLowerCase();
      if (/^[^\s@]+@santa-laurensia\.sch\.id$/.test(email)) valid.push({ email, nama: kol[1] || '', kelas: kol[2] || '', peran });
      else salah.push(b);
    });
    const out = $('#pesan-undang');
    if (!valid.length) { out.className = 'cek salah'; out.textContent = 'Tidak ada email @santa-laurensia.sch.id yang valid.'; return; }
    const { error } = await sb.from('undangan').upsert(valid, { onConflict: 'email' });
    if (error) { out.className = 'cek salah'; out.textContent = pesanError(error); return; }
    out.className = 'cek ' + (salah.length ? 'salah' : 'ok');
    out.textContent = '✅ ' + valid.length + ' diundang.' + (salah.length ? ' ⚠️ Dilewati (email tidak valid): ' + salah.join(' | ') : '');
    $('#input-undangan').value = '';
    $('#undang-guru').checked = false;
    muatUndangan();
  });

  // --- filter kata ---
  async function muatFilter() {
    const [info, ditolak, terlarang] = await Promise.all([
      sb.rpc('info_kamus'),
      sb.from('kata_ditolak').select('*').order('jumlah', { ascending: false }).limit(60),
      sb.from('kata_terlarang').select('*').order('jenis').order('kata'),
    ]);
    const nk = info.data ? info.data.kamus : 0;
    $('#info-kamus').innerHTML = nk ? nk.toLocaleString('id-ID') + ' kata terpasang ✅' : '<b style="color:#ff8a8d">BELUM dipasang — klik tombol di bawah dulu!</b>';
    $('#daftar-ditolak').innerHTML = (ditolak.data || []).length ? '' : '<p class="redup">Belum ada.</p>';
    (ditolak.data || []).forEach((r) => {
      const d = document.createElement('div');
      d.className = 'baris-kata';
      d.innerHTML = '<span><b>' + esc(r.kata) + '</b> <small class="redup">×' + r.jumlah + '</small></span>' +
        '<button class="btn btn-kecil btn-hijau" type="button">Izinkan</button><button class="btn btn-kecil btn-bahaya" type="button">Abaikan</button>';
      const [bIzin, bAbai] = $$('button', d);
      bIzin.addEventListener('click', async () => {
        const { error } = await sb.rpc('tambah_kamus', { daftar: [r.kata], izinkan: true });
        if (error) return toast(pesanError(error), true);
        d.remove(); toast('"' + r.kata + '" sekarang diizinkan.');
      });
      bAbai.addEventListener('click', async () => {
        await sb.from('kata_ditolak').delete().eq('kata', r.kata);
        d.remove();
      });
      $('#daftar-ditolak').appendChild(d);
    });
    const jenisLabel = { kasar: '🤬 kasar', bully: '😢 bully', asing: '🌐 asing' };
    $('#daftar-terlarang').innerHTML = '';
    (terlarang.data || []).forEach((r) => {
      const d = document.createElement('div');
      d.className = 'baris-kata';
      d.innerHTML = '<span>' + esc(r.kata) + ' <small class="redup">' + jenisLabel[r.jenis] + ' · ' + r.cara + '</small></span><button class="btn btn-kecil" type="button">Hapus</button>';
      $('button', d).addEventListener('click', async () => {
        const { error } = await sb.from('kata_terlarang').delete().eq('kata', r.kata);
        if (error) return toast(pesanError(error), true);
        d.remove();
      });
      $('#daftar-terlarang').appendChild(d);
    });
  }

  $('#btn-kamus').addEventListener('click', async () => {
    const btn = $('#btn-kamus');
    btn.disabled = true;
    $('#progres-kamus').hidden = false;
    try {
      const res = await fetch('kamus.txt', { cache: 'no-store' });
      if (!res.ok) throw new Error('kamus.txt tidak ditemukan di server.');
      const kata = (await res.text()).split('\n').map((x) => x.trim()).filter(Boolean);
      const UK = 5000;
      for (let i = 0; i < kata.length; i += UK) {
        const { error } = await sb.rpc('tambah_kamus', { daftar: kata.slice(i, i + UK), izinkan: false });
        if (error) throw error;
        $('#progres-kamus-isi').style.width = Math.round(((i + UK) / kata.length) * 100) + '%';
      }
      toast('📚 Kamus Jerman terpasang!');
      muatFilter();
    } catch (e) {
      toast(pesanError(e), true);
    } finally {
      btn.disabled = false;
      setTimeout(() => ($('#progres-kamus').hidden = true), 800);
    }
  });

  pasangCekLangsung($('#uji-teks'), $('#hasil-uji'), null);

  $('#btn-blok').addEventListener('click', async () => {
    const kata = $('#blok-kata').value.trim();
    if (!kata) return;
    const { error } = await sb.rpc('blokir_kata', { p_kata: kata, p_jenis: $('#blok-jenis').value, p_cara: 'persis' });
    if (error) return toast(pesanError(error), true);
    $('#blok-kata').value = '';
    toast('"' + kata + '" diblokir.');
    muatFilter();
  });

  // --- musik dari guru ---
  async function muatMusikGuru() {
    const wadah = $('#daftar-musik');
    wadah.innerHTML = '<p class="redup">Memuat…</p>';
    try {
      const daftar = await daftarMusikGuru(true);
      wadah.innerHTML = daftar.length ? '' : '<div class="kartu">Belum ada musik. Unggah musik pertama di atas.</div>';
      daftar.forEach((m) => {
        const d = document.createElement('div'); d.className = 'kartu-musik';
        d.innerHTML = '<span>🎶 ' + esc(m.judul) + '</span><audio controls preload="none"></audio><button class="btn btn-kecil btn-bahaya" type="button">Hapus</button>';
        $('audio', d).src = m.url;
        $('button', d).addEventListener('click', async () => {
          const b = $('button', d);
          if (b.dataset.yakin !== '1') { b.dataset.yakin = '1'; b.textContent = 'Yakin?'; return; }
          const { error } = await sb.from('musik').delete().eq('id', m.id);
          if (error) return toast(pesanError(error), true);
          await sb.storage.from('musik').remove([m.path]);
          d.remove(); cacheMusikGuru = null; toast('Musik dihapus.');
        });
        wadah.appendChild(d);
      });
    } catch (e) { wadah.innerHTML = '<p class="pesan-error">' + esc(pesanError(e)) + '</p>'; }
  }
  $('#musik-file').addEventListener('change', async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    const out = $('#musik-pesan');
    if (!f) return;
    if (!/^audio\//.test(f.type)) { out.className = 'cek salah'; out.textContent = 'File harus audio (MP3/M4A/WAV).'; return; }
    if (f.size > 20 * 1024 * 1024) { out.className = 'cek salah'; out.textContent = 'Maksimal 20 MB.'; return; }
    const judul = ($('#musik-judul').value.trim() || f.name.replace(/\.[^.]+$/, '')).slice(0, 60);
    out.className = 'cek'; out.textContent = '⏳ Mengunggah…';
    const path = saya.id + '/' + Date.now() + '.' + ((f.name.split('.').pop() || 'mp3').toLowerCase());
    const up = await sb.storage.from('musik').upload(path, f, { contentType: f.type, upsert: false });
    if (up.error) { out.className = 'cek salah'; out.textContent = pesanError(up.error); return; }
    const { error } = await sb.from('musik').insert({ judul, path });
    if (error) { await sb.storage.from('musik').remove([path]); out.className = 'cek salah'; out.textContent = pesanError(error); return; }
    out.className = 'cek ok'; out.textContent = '✅ "' + judul + '" siap dipakai siswa.';
    $('#musik-judul').value = ''; cacheMusikGuru = null; muatMusikGuru();
  });

  // --- rekap nilai ---
  let dataRekap = [];
  async function muatRekap() {
    $('#tabel-rekap').innerHTML = '<p class="redup">Memuat…</p>';
    const [prof, poin] = await Promise.all([
      sb.from('profil').select('id, nama, kelas, email, peran').eq('peran', 'siswa').order('kelas').order('nama'),
      ambilSemua('poin', 'user_id, jenis, nilai'),
    ]);
    if (prof.error) return toast(pesanError(prof.error), true);
    const peta = new Map(prof.data.map((p) => [p.id, { ...p, video: 0, komentar: 0, suka: 0, tonton: 0, dapat_suka: 0, skor: 0 }]));
    poin.forEach((x) => { const r = peta.get(x.user_id); if (r) { r[x.jenis]++; r.skor += x.nilai; } });
    dataRekap = [...peta.values()].sort((a, b) => b.skor - a.skor);
    $('#tabel-rekap').innerHTML = '<table><thead><tr><th>#</th><th>Nama</th><th>Kelas</th><th>Video</th><th>Komentar</th><th>Like</th><th>Tonton</th><th>Skor</th></tr></thead><tbody>' +
      dataRekap.map((r, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(r.nama) + '</td><td>' + esc(r.kelas) + '</td><td>' + r.video + '</td><td>' + r.komentar + '</td><td>' + r.suka + '</td><td>' + r.tonton + '</td><td><b>' + r.skor + '</b></td></tr>').join('') +
      '</tbody></table>';
  }
  async function ambilSemua(tabel, kolom) {
    const hasil = [];
    for (let dari = 0; ; dari += 1000) {
      const { data, error } = await sb.from(tabel).select(kolom).range(dari, dari + 999);
      if (error) throw error;
      hasil.push(...data);
      if (data.length < 1000) return hasil;
    }
  }
  $('#btn-csv').addEventListener('click', () => {
    if (!dataRekap.length) return toast('Data rekap masih kosong.', true);
    const kol = ['nama', 'kelas', 'email', 'video', 'komentar', 'suka', 'tonton', 'dapat_suka', 'skor'];
    const csv = [kol.join(';')].concat(dataRekap.map((r) => kol.map((k) => '"' + String(r[k]).replace(/"/g, '""') + '"').join(';'))).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'rekap-deutschtok-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });

  // =============================================================
  //  PWA (bisa dipasang di layar utama HP)
  // =============================================================
  if (!NATIVE && 'serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
