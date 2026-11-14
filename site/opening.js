/* A short, skippable first visit; the page remains usable throughout. */
(() => {
  "use strict";
  const root = document.documentElement;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const key = "69sx-intro-seen";
  let seen = false;
  try { seen = sessionStorage.getItem(key) === "1"; } catch (_) { /* Storage is optional. */ }
  if (seen || motion.matches) return;

  root.classList.add("intro-pending");
  let finished = false;
  let timer;
  let safeguard;
  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    clearTimeout(safeguard);
    root.classList.remove("intro-pending", "intro-playing");
    try { sessionStorage.setItem(key, "1"); } catch (_) { /* The site still works without storage. */ }
    document.removeEventListener("pointerdown", finish, true);
    document.removeEventListener("keydown", finish, true);
    if (motion.removeEventListener) motion.removeEventListener("change", onMotionChange);
  }
  function onMotionChange(event) { if (event.matches) finish(); }
  document.addEventListener("pointerdown", finish, true);
  document.addEventListener("keydown", finish, true);
  if (motion.addEventListener) motion.addEventListener("change", onMotionChange);
  // Even an unexpectedly slow load must not leave the page hidden.
  safeguard = setTimeout(finish, 4000);
  document.addEventListener("DOMContentLoaded", () => {
    if (finished) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (finished) return;
      root.classList.add("intro-playing");
      timer = setTimeout(finish, 1550);
    }));
  }, { once: true });
})();
