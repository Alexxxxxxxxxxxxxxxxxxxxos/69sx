/*
 * Launcher for the PS3 XMB Waves Recreation by linkev / Mart (MIT).
 * The upstream spline and reverse-pipeline modules are unmodified. The particle
 * renderer is intentionally not loaded; only the wave is drawn.
 * https://github.com/linkev/PlayStation-3-XMB
 * See LICENSE in this directory. The author describes this as an approximation,
 * not a bit-exact copy of Sony's original, because some runtime data is missing.
 */
(function () {
  "use strict";
  window.startPS3Wave = function startPS3Wave(canvas) {
    if (!canvas) return null;
    const gl = canvas.getContext("webgl2", {
      antialias: true,
      alpha: false,
      powerPreference: "high-performance"
    });
    if (!gl) {
      console.warn("PS3 wave: WebGL2 unavailable; using page background.");
      return null;
    }

    gl.getExtension("OES_texture_float_linear");
    gl.getExtension("EXT_color_buffer_float");

    let splineLayer;
    try {
      splineLayer = window.createSplineLayer(gl, canvas);
    } catch (error) {
      console.error("PS3 wave could not start:", error);
      return null;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frameId = 0, previous = 0, splineTime = 0;
    let isStopped = false, isPaused = false;

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(bounds.width * pixelRatio));
      canvas.height = Math.max(1, Math.floor(bounds.height * pixelRatio));
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (reducedMotion.matches || isPaused) draw();
    }
    function draw() {
      splineLayer.render(splineTime);
    }
    function frame(now) {
      if (isStopped || isPaused || reducedMotion.matches || document.hidden) {
        frameId = 0;
        previous = 0;
        return;
      }
      if (previous) {
        const delta = Math.min(Math.max((now - previous) / 1000, 0), 0.1);
        splineTime += delta;
      }
      previous = now;
      draw();
      frameId = requestAnimationFrame(frame);
    }
    function sync() {
      if (frameId) cancelAnimationFrame(frameId);
      frameId = 0;
      previous = 0;
      if (isStopped) return;
      draw();
      if (!isPaused && !reducedMotion.matches && !document.hidden) frameId = requestAnimationFrame(frame);
    }
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", sync);
    reducedMotion.addEventListener("change", sync);
    resize();
    sync();
    return {
      pause() { isPaused = true; sync(); },
      resume() { isPaused = false; sync(); },
      destroy() {
        isStopped = true;
        if (frameId) cancelAnimationFrame(frameId);
        window.removeEventListener("resize", resize);
        document.removeEventListener("visibilitychange", sync);
        reducedMotion.removeEventListener("change", sync);
      }
    };
  };
})();
