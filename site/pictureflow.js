/*
 * Music browsing built with Swiper's Coverflow effect.
 * Swiper is by Vladimir Kharlampidi and contributors, MIT licensed.
 * See vendor/swiper/LICENSE and https://swiperjs.com/.
 */
(() => {
  "use strict";

  const root = document.getElementById("album-flow");
  const element = document.getElementById("album-swiper");
  const previous = document.getElementById("album-prev");
  const next = document.getElementById("album-next");
  const title = document.getElementById("album-title");
  const artist = document.getElementById("album-artist");
  const count = document.getElementById("album-count");
  if (!root || !element || !previous || !next || !title || !artist || !count) return;

  // Keep the original logical order: Swiper moves slide elements in the DOM
  // while looping, so their current DOM positions aren't album positions.
  const slides = [...element.querySelectorAll(".swiper-slide")];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const normalSpeed = 640;
  let swiper = null;
  let wheelAmount = 0;
  let lastWheelStep = -Infinity;
  let wheelDirection = 0;
  let followKeyboardFocus = false;

  function sync(instance) {
    const position = Math.max(0, Math.min(instance.realIndex || 0, slides.length - 1));
    const slide = slides[position];
    title.textContent = slide?.dataset.title || "";
    artist.textContent = slide?.dataset.artist || "";
    const description = [slide?.dataset.artist, slide?.dataset.title].filter(Boolean).join(" — ");
    count.textContent = slides.length
      ? `${position + 1} of ${slides.length}${description ? ` · ${description}` : ""}`
      : "No albums";
    previous.disabled = slides.length < 2;
    next.disabled = slides.length < 2;
    slides.forEach((item, index) => {
      const button = item.querySelector("button");
      if (!button) return;
      button.setAttribute("aria-pressed", String(index === position));
      button.tabIndex = index === position ? 0 : -1;
    });
    if (followKeyboardFocus) {
      followKeyboardFocus = false;
      slide?.querySelector("button")?.focus({ preventScroll: true });
    }
  }

  function setMotion() {
    if (!swiper) return;
    swiper.params.speed = reduced.matches ? 0 : normalSpeed;
    if (reduced.matches) swiper.setTransition(0);
  }

  function initialise() {
    if (swiper) return swiper;
    if (!slides.length || typeof window.Swiper !== "function") return null;

    const requested = Number(root.dataset.initialIndex || 0);
    const initialSlide = Number.isFinite(requested) ? Math.max(0, Math.min(slides.length - 1, Math.floor(requested))) : 0;
    swiper = new window.Swiper(element, {
      effect: "coverflow",
      centeredSlides: true,
      slidesPerView: "auto",
      loop: slides.length > 1,
      loopAddBlankSlides: false,
      initialSlide,
      grabCursor: true,
      watchSlidesProgress: true,
      speed: reduced.matches ? 0 : normalSpeed,
      keyboard: { enabled: false },
      a11y: { enabled: false },
      coverflowEffect: { rotate: 45, stretch: 0, depth: 170, modifier: 1, slideShadows: false },
      on: {
        init(instance) { sync(instance); },
        slideChange(instance) { sync(instance); },
        update(instance) { sync(instance); }
      }
    });
    sync(swiper);
    return swiper;
  }

  previous.addEventListener("click", () => { if (swiper) swiper.slidePrev(); });
  next.addEventListener("click", () => { if (swiper) swiper.slideNext(); });

  slides.forEach((slide, index) => {
    const button = slide.querySelector("button");
    if (!button) return;
    button.addEventListener("click", () => {
      if (!swiper || swiper.allowClick === false) return;
      if (swiper.realIndex !== index) swiper.slideToLoop(index);
    });
  });

  root.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    event.stopPropagation();
    if (!swiper) return;
    followKeyboardFocus = slides.some(slide => slide.contains(event.target));
    const moved = event.key === "ArrowLeft" ? swiper.slidePrev() : swiper.slideNext();
    if (moved === false) followKeyboardFocus = false;
  });

  // A wheel or trackpad over the covers advances one sleeve at a time.
  // Ignore pinch-to-zoom and accumulate fine trackpad deltas. Since this is a
  // loop, scrolling past either end moves naturally to the opposite side.
  root.addEventListener("wheel", event => {
    if (!swiper || slides.length < 2 || event.ctrlKey || event.metaKey || event.altKey) return;
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
    const raw = horizontal ? event.deltaX : event.deltaY;
    if (!raw || !Number.isFinite(raw)) return;
    const direction = raw > 0 ? 1 : -1;
    if (event.cancelable) event.preventDefault();
    event.stopPropagation();

    const now = typeof event.timeStamp === "number" ? event.timeStamp : Date.now();
    // Consume residual momentum during the cover's transition without banking
    // it into an unexpected second move afterwards.
    if (now - lastWheelStep < normalSpeed) {
      wheelAmount = 0;
      wheelDirection = 0;
      return;
    }
    const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? (root.clientHeight || 600) : 1;
    if (wheelDirection !== direction) wheelAmount = 0;
    wheelDirection = direction;
    wheelAmount += raw * multiplier;
    if (Math.abs(wheelAmount) < 40) return;
    wheelAmount = 0;
    wheelDirection = 0;
    lastWheelStep = now;
    if (direction < 0) swiper.slidePrev(); else swiper.slideNext();
  }, { passive: false });

  if (typeof reduced.addEventListener === "function") reduced.addEventListener("change", setMotion);
  else if (typeof reduced.addListener === "function") reduced.addListener(setMotion);

  window.portfolioPictureFlow = {
    show() {
      const instance = initialise();
      if (!instance) return false;
      // Swiper may have been hidden while another XMB category was selected.
      instance.update();
      sync(instance);
      return true;
    }
  };
})();
