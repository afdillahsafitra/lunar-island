(async () => {
  const all = await window.api.getConfig();
  let cfg = all.wallpaper;
  const use24h = all.bar ? all.bar.use24h !== false : true;
  const $ = (id) => document.getElementById(id);

  const cv = $('cv');
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1;
  function resize() {
    DPR = window.devicePixelRatio || 1;
    W = window.innerWidth;
    H = window.innerHeight;
    cv.width = Math.round(W * DPR);
    cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  const rand = Math.random;
  const lerp = (a, b, t) => a + (b - a) * t;

  // ---------- Warna (ikut sampul album) ----------
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const fixedColors = () =>
    (cfg.colors && cfg.colors.length === 3 ? cfg.colors : ['#7c5cff', '#00beaa', '#ff5f8c']).map(hex);
  let DEFAULT = fixedColors();
  let pal = DEFAULT.map((c) => c.slice());
  let target = DEFAULT.map((c) => c.slice());
  let lastCover = '';

  function vivid(c) {
    const mx = Math.max(...c), mn = Math.min(...c);
    const mid = (mx + mn) / 2;
    return c.map((v) => Math.max(0, Math.min(255, mid + (v - mid) * 1.35 + 20)));
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  function paletteFrom(src) {
    lastCover = src || '';
    DEFAULT = fixedColors();
    if (cfg.colorMode === 'fixed' || !src) {
      target = DEFAULT.map((c) => c.slice());
      return;
    }
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = 24;
      const x = c.getContext('2d');
      x.drawImage(img, 0, 0, 24, 24);
      const d = x.getImageData(0, 0, 24, 24).data;
      const buckets = new Map();
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        if (mx < 40) continue;
        const sat = (mx - mn) / mx;
        const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
        const e = buckets.get(key) || { r: 0, g: 0, b: 0, n: 0, s: 0 };
        e.r += r; e.g += g; e.b += b; e.n++; e.s += sat;
        buckets.set(key, e);
      }
      const list = [...buckets.values()]
        .map((e) => ({ c: [e.r / e.n, e.g / e.n, e.b / e.n], score: e.n * (0.3 + e.s / e.n) }))
        .sort((a, b) => b.score - a.score);
      const picked = [];
      for (const it of list) {
        const v = vivid(it.c);
        if (picked.every((p) => dist(p, v) > 70)) picked.push(v);
        if (picked.length === 3) break;
      }
      while (picked.length < 3) picked.push(DEFAULT[picked.length]);
      target = picked;
    };
    img.src = src;
  }
  const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

  // ---------- Gambar latar opsional ----------
  let bgImg = null;
  let bgPath = null;
  async function loadImage() {
    bgPath = cfg.image || '';
    const data = bgPath ? await window.api.getWallImage() : '';
    if (data) {
      const img = new Image();
      img.src = data;
      bgImg = img;
    } else {
      bgImg = null;
    }
  }
  await loadImage();

  // ---------- Audio (ikut irama musik) ----------
  let analyser = null, freq = null;
  window.__startAudio = async () => {
    if (!cfg.music || analyser) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      stream.getVideoTracks().forEach((t) => t.stop());
      const tracks = stream.getAudioTracks();
      if (!tracks.length) return;
      const ac = new AudioContext();
      const src = ac.createMediaStreamSource(new MediaStream(tracks));
      analyser = ac.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      src.connect(analyser); // tidak disambung ke speaker, hanya dianalisis
      freq = new Uint8Array(analyser.frequencyBinCount);
    } catch {
      analyser = null; // pakai irama perkiraan saja
    }
  };

  const SPEC = 48;
  const spectrum = new Float32Array(SPEC);
  let bass = 0, level = 0;

  function readAudio(t) {
    let b = 0, l = 0;
    if (analyser && playing && cfg.music) {
      analyser.getByteFrequencyData(freq);
      for (let i = 1; i <= 6; i++) b += freq[i];
      b = Math.min(1, (b / 6 / 255) * cfg.musicSensitivity);
      for (let i = 0; i < SPEC; i++) {
        const v = Math.min(1, (freq[Math.min(freq.length - 1, Math.floor(Math.pow(i / SPEC, 1.6) * 90) + 1)] / 255) * cfg.musicSensitivity);
        spectrum[i] = lerp(spectrum[i], v, 0.4);
        l += v;
      }
      l /= SPEC;
    } else if (playing && cfg.music) {
      // Tanpa akses audio: denyut perkiraan sekitar 120 BPM
      const beat = Math.pow(Math.max(0, Math.sin(t * Math.PI * 4)), 6);
      b = Math.min(1, (0.18 + beat * 0.45) * cfg.musicSensitivity);
      for (let i = 0; i < SPEC; i++) {
        const v = (0.25 + 0.2 * Math.sin(t * 3 + i * 0.5) + beat * 0.3) * (1 - i / SPEC * 0.6);
        spectrum[i] = lerp(spectrum[i], v, 0.2);
        l += v;
      }
      l /= SPEC;
    } else {
      for (let i = 0; i < SPEC; i++) spectrum[i] = lerp(spectrum[i], 0, 0.08);
    }
    bass = lerp(bass, b, 0.35);
    level = lerp(level, l, 0.2);
  }

  // ---------- Partikel ----------
  const P = [];
  function setParticleCount(n) {
    while (P.length > n) P.pop();
    while (P.length < n) {
      const vx = (rand() - 0.5) * 0.35, vy = (rand() - 0.5) * 0.35;
      P.push({ x: rand() * W, y: rand() * H, vx, vy, bvx: vx, bvy: vy, r: 0.8 + rand() * 1.8, c: P.length % 3 });
    }
  }
  setParticleCount(cfg.particles || 140);

  let mx = -9999, my = -9999, mActive = 0, lastMove = 0;
  const waves = [];
  window.api.onWallCursor((p) => {
    mx = p.x;
    my = p.y;
    lastMove = performance.now();
  });
  window.api.onWallClick((p) => {
    waves.push({ x: p.x, y: p.y, r: 0, life: 1 });
    if (waves.length > 6) waves.shift();
  });

  // ---------- Widget: jam, tanggal, cuaca ----------
  const WEATHER = (code) => {
    if (code === 0) return 'Cerah';
    if (code <= 2) return 'Cerah berawan';
    if (code === 3) return 'Mendung';
    if (code === 45 || code === 48) return 'Berkabut';
    if (code >= 51 && code <= 57) return 'Gerimis';
    if (code >= 61 && code <= 67) return 'Hujan';
    if (code >= 71 && code <= 77) return 'Salju';
    if (code >= 80 && code <= 82) return 'Hujan lokal';
    if (code >= 95) return 'Badai petir';
    return '';
  };
  function applyWidgets() {
    $('clock').classList.toggle('hide', !cfg.clock);
    $('time').style.fontSize = cfg.clockSize + 'px';
    $('date').style.fontSize = Math.round(cfg.clockSize * 0.2) + 'px';
    $('weather').style.display = cfg.weather ? '' : 'none';
    $('lyNow').style.fontSize = cfg.lyricsSize + 'px';
    $('lyNext').style.fontSize = Math.round(cfg.lyricsSize * 0.55) + 'px';
    $('np').classList.toggle('hide', !(cfg.nowPlaying && hasMedia));
  }
  function tickClock() {
    const d = new Date();
    $('time').textContent = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: !use24h });
    $('date').textContent = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  tickClock();
  setInterval(tickClock, 1000);
  window.api.onWeather((w) => {
    if (!cfg.weather) return;
    $('weather').textContent = `${w.temp}°  ${WEATHER(w.code)}  ·  ${w.city}`;
  });

  // ---------- Widget: lagu dan lirik ----------
  let playing = false, hasMedia = false, trackKey = '';
  let basePos = 0, baseTime = performance.now(), duration = 0;
  let lyrics = { key: '', lines: [] };
  let shownLine = null;

  window.api.onMedia((m) => {
    if (m.status === 'playing' || m.status === 'paused') {
      const key = `${m.title}|${m.artist}`;
      if (key !== trackKey) {
        trackKey = key;
        $('cover').src = m.thumbData || '';
        paletteFrom(m.thumbData);
        shownLine = null;
      }
      hasMedia = true;
      playing = m.status === 'playing';
      basePos = m.pos || 0;
      baseTime = performance.now();
      duration = m.dur || 0;
      $('title').textContent = m.title || 'Tanpa judul';
      $('artist').textContent = m.artist || '';
      $('np').classList.toggle('hide', !cfg.nowPlaying);
    } else {
      if (hasMedia) paletteFrom('');
      hasMedia = false;
      playing = false;
      trackKey = '';
      $('np').classList.add('hide');
    }
  });
  window.api.onLyrics((l) => (lyrics = l));

  function pos() {
    return playing ? basePos + (performance.now() - baseTime) / 1000 : basePos;
  }

  function updateLyrics() {
    const box = $('lyrics');
    const L = lyrics.key === trackKey ? lyrics.lines : [];
    if (!cfg.lyrics || !hasMedia || !L.length) {
      box.classList.add('hide');
      return;
    }
    box.classList.remove('hide');
    const p = pos() + 0.25;
    let idx = -1;
    for (let i = 0; i < L.length; i++) {
      if (L[i].t <= p) idx = i;
      else break;
    }
    const now = idx >= 0 ? L[idx].text || '♪' : '♪';
    const next = L[idx + 1] ? L[idx + 1].text : '';
    if (now !== shownLine) {
      shownLine = now;
      const el = $('lyNow');
      el.classList.add('swap');
      setTimeout(() => {
        el.textContent = now;
        el.classList.remove('swap');
      }, 180);
      $('lyNext').textContent = next;
    }
    if (duration > 0) $('fill').style.width = `${Math.min(100, (pos() / duration) * 100)}%`;
  }

  // ---------- Gambar ----------
  const blobs = [
    { x: 0.2, y: 0.3, s: 0.11, o: 0 },
    { x: 0.8, y: 0.25, s: 0.09, o: 2 },
    { x: 0.55, y: 0.8, s: 0.13, o: 4 }
  ];

  function drawBackground(t) {
    ctx.globalCompositeOperation = 'source-over';
    if (bgImg && bgImg.complete && bgImg.naturalWidth) {
      const s = Math.max(W / bgImg.naturalWidth, H / bgImg.naturalHeight);
      const w = bgImg.naturalWidth * s, h = bgImg.naturalHeight * s;
      ctx.drawImage(bgImg, (W - w) / 2, (H - h) / 2, w, h);
      ctx.fillStyle = `rgba(0,0,0,${cfg.dim})`;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = '#07070d';
      ctx.fillRect(0, 0, W, H);
    }
    ctx.globalCompositeOperation = 'lighter';
    const strength = (bgImg ? 0.18 : 0.32) + bass * 0.3;
    blobs.forEach((b, i) => {
      const x = (b.x + Math.sin(t * b.s + b.o) * 0.08) * W;
      const y = (b.y + Math.cos(t * b.s * 0.8 + b.o) * 0.08) * H;
      const r = Math.max(W, H) * (0.45 + bass * 0.12);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, rgba(pal[i], strength));
      g.addColorStop(1, rgba(pal[i], 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    });
  }

  function drawSpectrum() {
    if (!cfg.spectrum || level < 0.01) return;
    const base = H - 110;
    const amp = 120;
    // Cermin: bass di tengah, nada tinggi di pinggir
    const pts = [];
    for (let i = 0; i < SPEC; i++) pts.push(spectrum[SPEC - 1 - i]);
    for (let i = 0; i < SPEC; i++) pts.push(spectrum[i]);
    const stepX = W / (pts.length - 1);
    const path = new Path2D();
    path.moveTo(0, base - pts[0] * amp);
    for (let i = 1; i < pts.length; i++) {
      const px = (i - 1) * stepX, py = base - pts[i - 1] * amp;
      const x = i * stepX, y = base - pts[i] * amp;
      path.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
    }
    path.lineTo(W, base - pts[pts.length - 1] * amp);

    ctx.globalCompositeOperation = 'lighter';
    // Isi yang memudar ke bawah
    const fill = new Path2D(path);
    fill.lineTo(W, H);
    fill.lineTo(0, H);
    fill.closePath();
    const v = ctx.createLinearGradient(0, base - amp, 0, H);
    v.addColorStop(0, rgba(pal[1], 0.3));
    v.addColorStop(1, rgba(pal[1], 0));
    ctx.fillStyle = v;
    ctx.fill(fill);
    // Garis gelombang
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, rgba(pal[0], 0.8));
    g.addColorStop(0.5, rgba(pal[2], 0.8));
    g.addColorStop(1, rgba(pal[0], 0.8));
    ctx.strokeStyle = g;
    ctx.lineWidth = 2;
    ctx.stroke(path);
  }

  function step(t) {
    // Kursor memudar kalau tidak bergerak beberapa detik
    const idle = performance.now() - lastMove > 4000;
    mActive = lerp(mActive, idle ? 0 : 1, 0.05);
    const speed = (1 + bass * 2.2) * cfg.speed;
    const cr = 200 * (0.7 + 0.3 * cfg.cursorStrength);

    for (const w of waves) {
      w.r += 14;
      w.life *= 0.955;
    }
    while (waves.length && waves[0].life < 0.03) waves.shift();

    for (const p of P) {
      if (cfg.cursor && mActive > 0.05) {
        const dx = mx - p.x, dy = my - p.y;
        const d = Math.hypot(dx, dy) || 1;
        if (d < cr) {
          const f = (1 - d / cr) * mActive * cfg.cursorStrength;
          // Tertarik sedikit dan berputar di sekitar kursor
          p.vx += (dx / d) * 0.05 * f - (dy / d) * 0.09 * f;
          p.vy += (dy / d) * 0.05 * f + (dx / d) * 0.09 * f;
        }
      }
      for (const w of waves) {
        const dx = p.x - w.x, dy = p.y - w.y;
        const d = Math.hypot(dx, dy) || 1;
        if (Math.abs(d - w.r) < 40) {
          p.vx += (dx / d) * 1.6 * w.life;
          p.vy += (dy / d) * 1.6 * w.life;
        }
      }
      p.vx = p.vx * 0.965 + p.bvx * 0.035;
      p.vy = p.vy * 0.965 + p.bvy * 0.035;
      p.x += p.vx * speed;
      p.y += p.vy * speed;
      if (p.x < -20) p.x = W + 20;
      else if (p.x > W + 20) p.x = -20;
      if (p.y < -20) p.y = H + 20;
      else if (p.y > H + 20) p.y = -20;
    }
  }

  function drawParticles() {
    ctx.globalCompositeOperation = 'lighter';
    // Garis antar partikel yang berdekatan
    ctx.lineWidth = 1;
    for (let i = 0; i < (cfg.lines ? P.length : 0); i++) {
      const a = P[i];
      for (let j = i + 1; j < P.length; j++) {
        const b = P[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        if (Math.abs(dx) > 110 || Math.abs(dy) > 110) continue;
        const d = Math.hypot(dx, dy);
        if (d < 110) {
          ctx.strokeStyle = rgba(pal[a.c], (1 - d / 110) * (0.16 + level * 0.3));
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
    // Garis ke kursor
    if (cfg.cursor && mActive > 0.05) {
      const cr = 200 * (0.7 + 0.3 * cfg.cursorStrength);
      for (const p of P) {
        const d = Math.hypot(mx - p.x, my - p.y);
        if (d < cr) {
          ctx.strokeStyle = rgba(pal[p.c], (1 - d / cr) * 0.55 * mActive);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(mx, my);
          ctx.stroke();
        }
      }
      const g = ctx.createRadialGradient(mx, my, 0, mx, my, 120);
      g.addColorStop(0, rgba(pal[0], 0.22 * mActive));
      g.addColorStop(1, rgba(pal[0], 0));
      ctx.fillStyle = g;
      ctx.fillRect(mx - 120, my - 120, 240, 240);
    }
    // Titik partikel (ikut membesar saat bass)
    for (const p of P) {
      const r = p.r * cfg.particleSize * (1 + bass * 1.6);
      ctx.fillStyle = rgba(pal[p.c], 0.12);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = rgba(pal[p.c], 0.9);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Gelombang klik
    for (const w of waves) {
      ctx.strokeStyle = `rgba(255,255,255,${0.5 * w.life})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  let paused = false;
  let raf = 0;
  function frame(now) {
    const t = now / 1000;
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) pal[i][k] = lerp(pal[i][k], target[i][k], 0.03);
    readAudio(t);
    step(t);
    drawBackground(t);
    drawSpectrum();
    drawParticles();
    updateLyrics();
    raf = paused ? 0 : requestAnimationFrame(frame);
  }

  window.api.onWallConfig(async (c) => {
    const oldImage = cfg.image;
    const oldMusic = cfg.music;
    cfg = c;
    setParticleCount(cfg.particles);
    applyWidgets();
    paletteFrom(lastCover);
    if (cfg.image !== oldImage) await loadImage();
    if (cfg.music && !oldMusic) window.__startAudio();
  });

  window.api.onWallPause((v) => {
    paused = v;
    if (!paused && !raf) raf = requestAnimationFrame(frame);
  });

  applyWidgets();
  raf = requestAnimationFrame(frame);
})();
