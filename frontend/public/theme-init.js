// Sets the colour theme before first paint, so a dark choice never flashes light. A separate file because the page's
// Content-Security-Policy allows no inline script. Reads the choice cached by src/utils/theme.js.
(function () {
  var theme = 'light';
  try {
    var choice = localStorage.getItem('walflow_theme');
    if (choice === 'dark') {
      theme = 'dark';
    } else if (choice === 'system') {
      theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
  } catch (e) { // eslint-disable-line no-unused-vars
    // storage or matchMedia not accessible: keep the light theme
  }
  document.documentElement.setAttribute('data-theme', theme);
})();
