(() => {
  const $ = (id) => document.getElementById(id);
  const island = $('island');
  const el = {
    cover: $('cover'), line: $('line'), title: $('title'), artist: $('artist'),
    lyric: $('lyric'), cur: $('cur'), dur: $('dur'), fill: $('fill'),
    iconPlay: $('icon-play'), iconPause: $('icon-pause')
  };

  let cfg = { island: { autoExpandSeconds: 4, lyrics: true } };
  let hasMedia = false;
  let playing = false;
  let hovering = false;
  let autoExpand = false;
  let autoTimer = null;
  let leaveTimer = null;

  // Posisi lagu: dihitung sendiri di antara update supaya lirik mulus
  let basePos = 0;
  let baseTime = performance.now();
  let duration = 0;

  let trackKey = '';
  let lyrics = { key: '', lines: [], plain: '' };

  const fmt = (s) => {
    s = Math.max(0, Math.floor(s || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  function render() {
    const expanded = hasMedia && (hovering || autoExpand);
    island.className = !hasMedia ? 'idle' : expanded ? 'expanded' : 'compact';
    if (playing) island.classList.add('playing');
    el.iconPlay.style.display = playing ? 'none' : '';
    el.iconPause.style.display = playing ? '' : 'none';
  }

  function currentPos() {
    return playing ? basePos + (performance.now() - baseTime) / 1000 : basePos;
  }

  function currentLyricLine(pos) {
    const L = lyrics.key === trackKey ? lyrics.lines : [];
    if (!L.length) return '';
    let lo = 0, hi = L.length - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (L[mid].t <= pos + 0.25) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans >= 0 ? L[ans].text : '';
  }

  function tick() {
    if (hasMedia) {
      const pos = duration > 0 ? Math.min(currentPos(), duration) : currentPos();
      el.cur.textContent = fmt(pos);
      el.dur.textContent = duration > 0 ? fmt(duration) : '--:--';
      el.fill.style.width = duration > 0 ? `${(pos / duration) * 100}%` : '0%';

      const hasLyrics = lyrics.key === trackKey && cfg.island.lyrics;
      const line = hasLyrics ? currentLyricLine(pos) : '';
      if (hasLyrics && lyrics.lines.length) {
        el.lyric.textContent = line || '♪';
        el.lyric.classList.toggle('dim', !line);
        el.line.textContent = line || el.title.textContent;
      } else {
        const none = hasLyrics && !lyrics.lines.length;
        el.lyric.textContent = none ? 'Lirik tidak ditemukan' : cfg.island.lyrics ? 'Mencari lirik…' : '';
        el.lyric.classList.add('dim');
        el.line.textContent = el.title.textContent;
      }
    }
    requestAnimationFrame(tick);
  }

  function triggerAutoExpand() {
    const sec = cfg.island.autoExpandSeconds;
    if (!sec) return;
    autoExpand = true;
    clearTimeout(autoTimer);
    autoTimer = setTimeout(() => { autoExpand = false; render(); }, sec * 1000);
    render();
  }

  window.api.onMedia((m) => {
    if (m.status === 'playing' || m.status === 'paused') {
      const key = `${m.title}|${m.artist}`;
      const changed = key !== trackKey;
      trackKey = key;
      const wasMedia = hasMedia;
      hasMedia = true;
      playing = m.status === 'playing';
      basePos = m.pos || 0;
      baseTime = performance.now();
      duration = m.dur || 0;

      el.title.textContent = m.title || 'Tanpa judul';
      el.artist.textContent = m.artist || m.app || '';
      if (changed) {
        if (m.thumbData) el.cover.src = m.thumbData;
        else el.cover.removeAttribute('src');
        triggerAutoExpand();
      } else if (!wasMedia) {
        triggerAutoExpand();
      }
      render();
    } else {
      hasMedia = false;
      playing = false;
      trackKey = '';
      autoExpand = false;
      render();
    }
  });

  window.api.onLyrics((l) => { lyrics = l; });

  // Hover: island menangkap klik hanya saat kursor di atasnya
  island.addEventListener('mouseenter', () => {
    clearTimeout(leaveTimer);
    hovering = true;
    window.api.hover(true);
    render();
  });
  island.addEventListener('mouseleave', () => {
    leaveTimer = setTimeout(() => {
      hovering = false;
      window.api.hover(false);
      render();
    }, 350);
  });

  const press = (id, cmd, optimistic) =>
    $(id).addEventListener('click', () => {
      window.api.control(cmd);
      if (optimistic) optimistic();
    });
  press('prev', 'prev');
  press('next', 'next');
  press('toggle', 'toggle', () => {
    basePos = currentPos();
    baseTime = performance.now();
    playing = !playing;
    render();
  });

  window.api.getConfig().then((c) => { cfg = c; });
  window.api.onConfigChanged((c) => { cfg = c; });
  render();
  requestAnimationFrame(tick);
})();
