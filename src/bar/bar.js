(async () => {
  const cfg = await window.api.getConfig();
  const bar = document.getElementById('bar');
  bar.style.background = `rgba(0,0,0,${cfg.bar.opacity})`;
  document.getElementById('left').textContent = cfg.bar.leftText;

  const clock = document.getElementById('clock');
  const date = document.getElementById('date');
  function tick() {
    const d = new Date();
    clock.textContent = d.toLocaleTimeString('id-ID', {
      hour: '2-digit', minute: '2-digit', hour12: !cfg.bar.use24h
    });
    date.textContent = d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
  }
  tick();
  setInterval(tick, 1000);

  const wifi = document.getElementById('wifi');
  const net = () => (wifi.style.opacity = navigator.onLine ? '1' : '0.35');
  net();
  window.addEventListener('online', net);
  window.addEventListener('offline', net);

  if (navigator.getBattery) {
    const b = await navigator.getBattery();
    const box = document.getElementById('batt');
    const upd = () => {
      const p = Math.round(b.level * 100);
      box.style.display = 'flex';
      document.getElementById('pct').textContent = p + '%';
      document.getElementById('level').style.width = p + '%';
      box.classList.toggle('low', p <= 20 && !b.charging);
      box.classList.toggle('charging', b.charging);
    };
    upd();
    b.addEventListener('levelchange', upd);
    b.addEventListener('chargingchange', upd);
  }

  // Ikon bar bisa diklik: logo = Start, Wi-Fi/baterai = pengaturan cepat, jam = notifikasi
  const actions = { logo: 'start', quick: 'quick', notif: 'notif' };
  let leave;
  for (const [id, name] of Object.entries(actions)) {
    const el = document.getElementById(id);
    el.addEventListener('click', () => window.api.shortcut(name));
    if (id === 'logo') {
      el.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        window.api.appMenu();
      });
    }
    el.addEventListener('mouseenter', () => {
      clearTimeout(leave);
      window.api.hover(true);
    });
    el.addEventListener('mouseleave', () => {
      leave = setTimeout(() => window.api.hover(false), 150);
    });
  }
})();
