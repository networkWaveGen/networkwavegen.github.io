"use strict";

const Preferences = (() => {
  const root = document.documentElement;
  let themeFrame;
  function read(key) {
    try { return localStorage.getItem("libcity." + key); } catch { return null; }
  }
  function save(key, value) {
    try { localStorage.setItem("libcity." + key, value); } catch { /* private browsing */ }
  }
  function theme(value, persist = true) {
    if (root.dataset.theme && root.dataset.theme !== value) {
      // Change the whole palette at once so transitioning text cannot briefly
      // blend into a background already using the other theme.
      root.dataset.paletteChange = "";
      cancelAnimationFrame(themeFrame);
      themeFrame = requestAnimationFrame(() => {
        themeFrame = requestAnimationFrame(() => delete root.dataset.paletteChange);
      });
    }
    root.dataset.theme = value;
    document.querySelector('meta[name="theme-color"]').content = value === "dark" ? "#10191d" : "#f6f5f1";
    if (persist) save("theme", value);
  }
  function language(value, persist = true) {
    root.lang = value;
    if (persist) save("language", value);
  }
  const systemTheme = matchMedia("(prefers-color-scheme: dark)");
  const preferredLanguage = read("language") || navigator.languages?.[0] || navigator.language || "zh-CN";
  language(preferredLanguage.toLowerCase().startsWith("en") ? "en" : "zh-CN", false);
  theme(read("theme") || (systemTheme.matches ? "dark" : "light"), false);
  systemTheme.addEventListener("change", event => {
    if (!read("theme")) theme(event.matches ? "dark" : "light", false);
    document.dispatchEvent(new Event("themepreference"));
  });
  return { theme, language };
})();
