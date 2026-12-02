(async () => {
  const dock = document.getElementById('dock');
  const tip = document.getElementById('tip');
  const cfg = await window.api.getConfig();
  const BASE = cfg.dock.iconSize || 52;
  const MAX = BASE * (cfg.dock.magnification || 1.6);
  const RANGE = BASE * 2.4;
  // Tinggi latar dock tetap; ikon yang membesar naik keluar dari dock seperti di Mac
  dock.style.height = BASE + 12 + 'px';

  const WIN_LOGO =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="15" fill="#1f6feb"/>' +
        '<g fill="#fff"><rect x="15" y="15" width="16" height="16" rx="1.5"/><rect x="33" y="15" width="16" height="16" rx="1.5"/>' +
        '<rect x="15" y="33" width="16" height="16" rx="1.5"/><rect x="33" y="33" width="16" height="16" rx="1.5"/></g></svg>'
    );

  let els = []; // { el, key }
  let structure = '';

  function makeIcon(name, src, onClick, onMenu) {
    const el = document.createElement('div');
    el.className = 'app';
    el.style.width = el.style.height = BASE + 'px';
    const img = document.createElement('img');
    img.src = src || WIN_LOGO;
    img.alt = name;
    const dot = document.createElement('span');
    dot.className = 'dot';
    el.append(img, dot);
    el.dataset.name = name;
    el.addEventListener('click', () => {
      onClick();
      el.classList.remove('bounce');
      void el.offsetWidth;
      el.classList.add('bounce');
    });
    if (onMenu) {
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        onMenu();
      });
    }
    el.addEventListener('mouseenter', () => {
      tip.textContent = el.dataset.name;
      tip.classList.add('show');
    });
    el.addEventListener('mouseleave', () => tip.classList.remove('show'));
    return el;
  }

  function render(items) {
    // Susun ulang ikon hanya kalau daftar aplikasinya berubah
    const s = items.map((i) => i.key + (i.pinned ? '1' : '0')).join('|');
    if (s !== structure) {
      structure = s;
      dock.innerHTML = '';
      els = [];
      const start = makeIcon('Start (klik kanan: menu Lunar Island)', WIN_LOGO, () => window.api.shortcut('start'), () => window.api.appMenu());
      start.classList.add('start');
      dock.appendChild(start);
      els.push({ el: start, key: null });

      let addedSep = false;
      const firstSep = document.createElement('div');
      firstSep.className = 'sep';
      dock.appendChild(firstSep);

      for (const it of items) {
        if (!it.pinned && !addedSep && items.some((x) => x.pinned)) {
          const sep = document.createElement('div');
          sep.className = 'sep';
          dock.appendChild(sep);
          addedSep = true;
        }
        const el = makeIcon(
          it.name,
          it.icon,
          () => window.api.dockClick(it.key),
          () => window.api.dockMenu(it.key)
        );
        dock.appendChild(el);
        els.push({ el, key: it.key });
      }
    }
    // Perbarui status: titik (sedang terbuka), aktif, nama, ikon
    for (const it of items) {
      const e = els.find((x) => x.key === it.key);
      if (!e) continue;
      e.el.classList.toggle('running', it.count > 0);
      e.el.classList.toggle('active', it.active);
      e.el.dataset.name = it.count > 1 ? `${it.name} (${it.count} jendela)` : it.name;
      const img = e.el.querySelector('img');
      if (it.icon && img.getAttribute('src') !== it.icon) img.src = it.icon;
    }
  }

  window.api.onDockState(render);

  // Efek membesar seperti dock Mac
  function magnify(mx) {
    for (const { el } of els) {
      const r = el.getBoundingClientRect();
      const d = Math.abs(mx - (r.left + r.width / 2));
      const t = Math.max(0, 1 - d / RANGE);
      const size = BASE + (MAX - BASE) * Math.cos(((1 - t) * Math.PI) / 2) * t;
      el.style.width = el.style.height = size + 'px';
    }
  }
  function reset() {
    for (const { el } of els) el.style.width = el.style.height = BASE + 'px';
  }

  dock.addEventListener('mousemove', (e) => {
    magnify(e.clientX);
    const hovered = els.find(({ el }) => el.matches(':hover'));
    if (hovered) {
      const r = hovered.el.getBoundingClientRect();
      tip.style.left = r.left + r.width / 2 + 'px';
      tip.style.top = r.top - 30 + 'px';
    }
  });

  let leaveTimer;
  dock.addEventListener('mouseenter', () => {
    clearTimeout(leaveTimer);
    window.api.hover(true);
  });
  dock.addEventListener('mouseleave', () => {
    reset();
    tip.classList.remove('show');
    leaveTimer = setTimeout(() => window.api.hover(false), 200);
  });

  // Tampilkan tombol Start dulu walau daftar jendela belum masuk
  render([]);
})();
