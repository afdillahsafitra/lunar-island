(async () => {
  let cfg = await window.api.getConfig();

  const get = (k) => k.split('.').reduce((o, x) => (o ? o[x] : undefined), cfg);
  const pct = (v) => Math.round(v * 100) + '%';
  const times = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',') + '×';
  const px = (v) => Math.round(v) + ' px';
  const num = (v) => String(Math.round(v));
  const sec = (v) => (v === 0 ? 'Mati' : Math.round(v) + ' dtk');

  // Daftar semua pengaturan. "when" = baris hanya aktif kalau syaratnya terpenuhi.
  const SECTIONS = [
    {
      id: 'wallpaper', title: 'Wallpaper', color: '#7c5cff',
      lead: 'Wallpaper bergerak di belakang ikon desktop. Perubahan langsung terlihat.',
      groups: [
        { title: 'Umum', rows: [
          { k: 'wallpaper.enabled', type: 'toggle', label: 'Wallpaper interaktif' },
          { k: 'wallpaper.image', type: 'image', label: 'Gambar latar', hint: 'Kosongkan untuk latar warna saja' },
          { k: 'wallpaper.dim', type: 'range', label: 'Gelapkan gambar', min: 0, max: 0.9, step: 0.05, fmt: pct, when: () => !!cfg.wallpaper.image }
        ] },
        { title: 'Warna', rows: [
          { k: 'wallpaper.colorMode', type: 'select', label: 'Sumber warna', options: [['album', 'Ikut sampul album'], ['fixed', 'Warna pilihan sendiri']] },
          { k: 'wallpaper.colors', type: 'colors', label: 'Warna pilihan', hint: 'Juga dipakai saat tidak ada lagu yang diputar' }
        ] },
        { title: 'Partikel', rows: [
          { k: 'wallpaper.particles', type: 'range', label: 'Jumlah', min: 20, max: 400, step: 10, fmt: num, hint: 'Lebih sedikit = lebih ringan untuk laptop' },
          { k: 'wallpaper.particleSize', type: 'range', label: 'Ukuran', min: 0.4, max: 3, step: 0.1, fmt: times },
          { k: 'wallpaper.speed', type: 'range', label: 'Kecepatan', min: 0.2, max: 3, step: 0.1, fmt: times },
          { k: 'wallpaper.lines', type: 'toggle', label: 'Garis antar partikel' }
        ] },
        { title: 'Kursor', rows: [
          { k: 'wallpaper.cursor', type: 'toggle', label: 'Ikut gerak kursor dan klik' },
          { k: 'wallpaper.cursorStrength', type: 'range', label: 'Kekuatan efek', min: 0.2, max: 3, step: 0.1, fmt: times, when: () => cfg.wallpaper.cursor }
        ] },
        { title: 'Musik', rows: [
          { k: 'wallpaper.music', type: 'toggle', label: 'Ikut irama musik' },
          { k: 'wallpaper.musicSensitivity', type: 'range', label: 'Kepekaan', min: 0.3, max: 3, step: 0.1, fmt: times, when: () => cfg.wallpaper.music },
          { k: 'wallpaper.spectrum', type: 'toggle', label: 'Gelombang suara di bawah', when: () => cfg.wallpaper.music }
        ] },
        { title: 'Widget', rows: [
          { k: 'wallpaper.clock', type: 'toggle', label: 'Jam dan tanggal' },
          { k: 'wallpaper.clockSize', type: 'range', label: 'Ukuran jam', min: 48, max: 200, step: 2, fmt: px, when: () => cfg.wallpaper.clock },
          { k: 'wallpaper.weather', type: 'toggle', label: 'Cuaca', when: () => cfg.wallpaper.clock },
          { k: 'wallpaper.city', type: 'text', label: 'Kota', placeholder: 'Batam', when: () => cfg.wallpaper.clock && cfg.wallpaper.weather },
          { k: 'wallpaper.nowPlaying', type: 'toggle', label: 'Kartu lagu' },
          { k: 'wallpaper.lyrics', type: 'toggle', label: 'Lirik besar' },
          { k: 'wallpaper.lyricsSize', type: 'range', label: 'Ukuran lirik', min: 20, max: 72, step: 1, fmt: px, when: () => cfg.wallpaper.lyrics }
        ] }
      ]
    },
    {
      id: 'island', title: 'Dynamic Island', color: '#000000',
      lead: 'Pulau hitam di atas layar yang menampilkan lagu yang sedang diputar.',
      groups: [
        { title: 'Umum', rows: [
          { k: 'island.enabled', type: 'toggle', label: 'Tampilkan Dynamic Island' },
          { k: 'island.lyrics', type: 'toggle', label: 'Tampilkan lirik', when: () => cfg.island.enabled },
          { k: 'island.autoExpandSeconds', type: 'range', label: 'Membesar saat lagu berganti', min: 0, max: 10, step: 1, fmt: sec, when: () => cfg.island.enabled }
        ] }
      ]
    },
    {
      id: 'bar', title: 'Bar atas', color: '#636366',
      lead: 'Bar tipis di atas layar seperti menu bar Mac.',
      groups: [
        { title: 'Umum', rows: [
          { k: 'bar.enabled', type: 'toggle', label: 'Tampilkan bar atas' },
          { k: 'bar.leftText', type: 'text', label: 'Teks di kiri', placeholder: 'Windows', when: () => cfg.bar.enabled },
          { k: 'bar.height', type: 'range', label: 'Tinggi', min: 20, max: 40, step: 1, fmt: px, when: () => cfg.bar.enabled },
          { k: 'bar.opacity', type: 'range', label: 'Kegelapan latar', min: 0, max: 1, step: 0.05, fmt: pct, when: () => cfg.bar.enabled },
          { k: 'bar.use24h', type: 'toggle', label: 'Jam 24 jam', when: () => cfg.bar.enabled }
        ] }
      ]
    },
    {
      id: 'dock', title: 'Dock', color: '#0a84ff',
      lead: 'Dock bawah yang menggantikan taskbar Windows.',
      groups: [
        { title: 'Umum', rows: [
          { k: 'dock.enabled', type: 'toggle', label: 'Tampilkan dock' },
          { k: 'dock.mergeTaskbar', type: 'toggle', label: 'Gabungkan dengan taskbar Windows', hint: 'Taskbar asli disembunyikan', when: () => cfg.dock.enabled },
          { k: 'dock.transparentTaskbar', type: 'toggle', label: 'Taskbar Windows transparan', hint: 'Hanya kalau tidak digabung', when: () => !(cfg.dock.enabled && cfg.dock.mergeTaskbar) }
        ] },
        { title: 'Ukuran', rows: [
          { k: 'dock.iconSize', type: 'range', label: 'Ukuran ikon', min: 32, max: 88, step: 2, fmt: px, when: () => cfg.dock.enabled },
          { k: 'dock.magnification', type: 'range', label: 'Efek membesar', min: 1, max: 2.4, step: 0.1, fmt: (v) => (v <= 1 ? 'Mati' : times(v)), when: () => cfg.dock.enabled }
        ] },
        { title: 'Aplikasi di dock', rows: [{ k: 'dock.apps', type: 'apps' }] }
      ]
    },
    {
      id: 'general', title: 'Umum', color: '#30d158',
      lead: 'Pengaturan aplikasi Lunar Island.',
      groups: [
        { title: 'Umum', rows: [
          { k: 'startWithWindows', type: 'toggle', label: 'Jalankan saat Windows menyala' }
        ] }
      ],
      noReset: true
    }
  ];

  const nav = document.getElementById('nav');
  const main = document.getElementById('main');
  const toast = document.createElement('div');
  toast.id = 'toast';
  document.body.appendChild(toast);
  let toastTimer;
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 1400);
  }

  // Simpan: slider dikirim berkala selama digeser supaya hasilnya langsung terlihat
  const pending = {};
  function save(k, v, now) {
    clearTimeout(pending[k]);
    const send = async () => {
      cfg = await window.api.setConfig(k, v);
      refreshStates();
    };
    if (now) send();
    else pending[k] = setTimeout(send, 70);
  }

  let rowsWithWhen = [];
  function refreshStates() {
    for (const { el, row } of rowsWithWhen) el.classList.toggle('off', !row.when());
    const colorsRow = main.querySelector('[data-k="wallpaper.colors"]');
    if (colorsRow) colorsRow.classList.toggle('hidden', cfg.wallpaper.colorMode !== 'fixed');
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function buildRow(row) {
    const r = el('div', 'row');
    r.dataset.k = row.k;
    if (row.type === 'apps') return buildApps(r);

    const label = el('div', 'label', row.label);
    if (row.hint) label.appendChild(el('span', 'hint', row.hint));
    const ctl = el('div', 'ctl');
    r.append(label, ctl);
    const v = get(row.k);

    if (row.type === 'toggle') {
      const w = el('label', 'switch');
      const i = el('input');
      i.type = 'checkbox';
      i.checked = !!v;
      i.setAttribute('aria-label', row.label);
      i.addEventListener('change', () => save(row.k, i.checked, true));
      w.append(i, el('span'));
      ctl.appendChild(w);
    } else if (row.type === 'range') {
      const i = el('input');
      i.type = 'range';
      i.min = row.min;
      i.max = row.max;
      i.step = row.step;
      i.value = v;
      i.setAttribute('aria-label', row.label);
      const out = el('span', 'val', row.fmt(Number(v)));
      i.addEventListener('input', () => {
        out.textContent = row.fmt(Number(i.value));
        save(row.k, Number(i.value));
      });
      ctl.append(i, out);
    } else if (row.type === 'text') {
      const i = el('input');
      i.type = 'text';
      i.value = v || '';
      i.placeholder = row.placeholder || '';
      i.setAttribute('aria-label', row.label);
      const commit = () => {
        save(row.k, i.value.trim(), true);
        showToast('Disimpan');
      };
      i.addEventListener('change', commit);
      i.addEventListener('keydown', (e) => e.key === 'Enter' && i.blur());
      ctl.appendChild(i);
    } else if (row.type === 'select') {
      const s = el('select');
      s.setAttribute('aria-label', row.label);
      for (const [val, text] of row.options) {
        const o = el('option', null, text);
        o.value = val;
        if (val === v) o.selected = true;
        s.appendChild(o);
      }
      s.addEventListener('change', () => save(row.k, s.value, true));
      ctl.appendChild(s);
    } else if (row.type === 'colors') {
      const vals = (v || ['#7c5cff', '#00beaa', '#ff5f8c']).slice();
      vals.forEach((c, idx) => {
        const i = el('input');
        i.type = 'color';
        i.value = c;
        i.setAttribute('aria-label', `Warna ${idx + 1}`);
        i.addEventListener('input', () => {
          vals[idx] = i.value;
          save(row.k, vals.slice());
        });
        ctl.appendChild(i);
      });
    } else if (row.type === 'image') {
      const p = el('span', 'path', v ? v : 'Tidak ada');
      const pick = el('button', 'btn small', 'Pilih…');
      const clear = el('button', 'btn small', 'Hapus');
      clear.style.display = v ? '' : 'none';
      pick.addEventListener('click', async () => {
        const f = await window.api.pickImage();
        if (!f) return;
        p.textContent = f;
        clear.style.display = '';
        save(row.k, f, true);
      });
      clear.addEventListener('click', () => {
        p.textContent = 'Tidak ada';
        clear.style.display = 'none';
        save(row.k, '', true);
      });
      ctl.append(p, pick, clear);
    }

    if (row.when) rowsWithWhen.push({ el: r, row });
    return r;
  }

  // Daftar aplikasi dock: ubah nama, urutan, hapus, tambah
  function buildApps(container) {
    container.style.display = 'block';
    container.style.padding = '0';
    function render() {
      container.innerHTML = '';
      const apps = cfg.dock.apps.slice();
      apps.forEach((a, idx) => {
        const r = el('div', 'row app-row');
        const img = el('img');
        img.alt = '';
        window.api.appIcon(a.path).then((d) => d && (img.src = d));
        const name = el('input');
        name.type = 'text';
        name.value = a.name;
        name.setAttribute('aria-label', 'Nama aplikasi');
        name.addEventListener('change', () => {
          apps[idx] = { ...a, name: name.value.trim() || a.name };
          save('dock.apps', apps, true);
        });
        const path = el('span', 'path', a.path);
        path.style.flex = '1';
        const up = el('button', 'btn small', '↑');
        up.setAttribute('aria-label', 'Naikkan');
        up.disabled = idx === 0;
        up.addEventListener('click', async () => {
          [apps[idx - 1], apps[idx]] = [apps[idx], apps[idx - 1]];
          cfg = await window.api.setConfig('dock.apps', apps);
          render();
        });
        const down = el('button', 'btn small', '↓');
        down.setAttribute('aria-label', 'Turunkan');
        down.disabled = idx === apps.length - 1;
        down.addEventListener('click', async () => {
          [apps[idx + 1], apps[idx]] = [apps[idx], apps[idx + 1]];
          cfg = await window.api.setConfig('dock.apps', apps);
          render();
        });
        const del = el('button', 'btn small danger', 'Hapus');
        del.addEventListener('click', async () => {
          apps.splice(idx, 1);
          cfg = await window.api.setConfig('dock.apps', apps);
          render();
        });
        r.append(img, name, path, up, down, del);
        container.appendChild(r);
      });
      const addRow = el('div', 'row');
      const add = el('button', 'btn', '+ Tambah aplikasi…');
      add.addEventListener('click', async () => {
        const a = await window.api.pickApp();
        if (!a) return;
        cfg = await window.api.setConfig('dock.apps', [...cfg.dock.apps, a]);
        render();
        showToast(`${a.name} ditambahkan`);
      });
      addRow.appendChild(add);
      container.appendChild(addRow);
    }
    render();
    return container;
  }

  function show(id) {
    const sec = SECTIONS.find((s) => s.id === id);
    nav.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.id === id));
    main.innerHTML = '';
    rowsWithWhen = [];
    main.appendChild(el('h1', null, sec.title));
    main.appendChild(el('p', 'lead', sec.lead));
    for (const g of sec.groups) {
      const box = el('div', 'group');
      box.appendChild(el('h2', null, g.title));
      const card = el('div', 'card');
      for (const row of g.rows) card.appendChild(buildRow(row));
      box.appendChild(card);
      main.appendChild(box);
    }
    if (!sec.noReset) {
      const f = el('div', 'footer');
      const b = el('button', 'btn', 'Kembalikan ke bawaan');
      b.addEventListener('click', async () => {
        cfg = await window.api.resetSection(sec.id);
        show(sec.id);
        showToast('Dikembalikan ke bawaan');
      });
      f.appendChild(b);
      main.appendChild(f);
    }
    refreshStates();
    main.scrollTop = 0;
  }

  const brand = el('div', 'brand');
  const logo = el('i', null, '☾');
  brand.append(logo, document.createTextNode('Lunar Island'));
  nav.appendChild(brand);
  for (const s of SECTIONS) {
    const b = el('button');
    b.dataset.id = s.id;
    const dot = el('span', 'dot');
    dot.style.background = s.color;
    if (s.color === '#000000') dot.style.border = '1px solid #48484a';
    b.append(dot, document.createTextNode(s.title));
    b.addEventListener('click', () => show(s.id));
    nav.appendChild(b);
  }
  show('wallpaper');
})();
