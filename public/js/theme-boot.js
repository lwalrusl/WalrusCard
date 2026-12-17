// Runs before the page renders (classic script in <head>): applies the saved visual theme and «Экономия заряда».
try {
  if (localStorage.getItem('zv_theme') === 'kids') {
    document.documentElement.dataset.theme = 'kids';
    document.getElementById('theme-css').disabled = true;
    document.querySelector('meta[name=theme-color]').content = '#3a2313';
    // the bright theme's fonts are fetched only for its players (the dark theme never uses them)
    const f = document.createElement('link');
    f.rel = 'stylesheet';
    f.href = 'https://fonts.googleapis.com/css2?family=Noto+Color+Emoji&family=Nunito:wght@400;600;700;800;900&family=Rubik:wght@500;600;700;800;900&family=Rubik+Bubbles&display=swap';
    document.head.append(f);
  }
} catch (e) { /* storage blocked: keep the default theme */ }
// lite mode (see js/perf.js, css/perf.css): 'on' | 'off' | auto = touch device, weak CPU/RAM, data saver, reduced motion
try {
  const pref = localStorage.getItem('zv_lite');
  const mm = (q) => window.matchMedia && matchMedia(q).matches;
  const auto = mm('(pointer: coarse)') || mm('(prefers-reduced-motion: reduce)')
    || (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4 || !!(navigator.connection && navigator.connection.saveData);
  if (pref === 'on' || (pref !== 'off' && auto)) document.documentElement.classList.add('lite');
} catch (e) { /* ignore */ }
