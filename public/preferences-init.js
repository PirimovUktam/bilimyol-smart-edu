// Runs before rendering or stylesheet loading. Must agree with preferences.ts.
(() => {
  let theme = 'light';
  let language = 'uz';
  try {
    if (localStorage.getItem('bilimyol.theme') === 'dark') theme = 'dark';
    const saved = localStorage.getItem('bilimyol.language');
    if (saved === 'ru' || saved === 'en') language = saved;
  } catch { /* Restricted storage: keep explicit defaults. */ }
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  document.documentElement.lang = language;
  document.documentElement.style.colorScheme = theme;
})();
