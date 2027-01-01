/* The Drape Room: magnetic ring cursor.
   A gold dot follows the pointer with a trailing ring. Over buttons the ring snaps around
   the button and the main call-to-action buttons lean gently toward the pointer.
   Only on devices with a mouse or trackpad; text fields keep the normal cursor. */
(function () {
  "use strict";
  if (!window.matchMedia || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  var SNAP = ".btn, .topbar-cta, .menu-btn, .swatch-btn, .finish, .tab-btn, button[type='submit'], [data-magnetic]";
  var LEAN = ".btn, .topbar-cta, button[type='submit'], [data-magnetic]";
  var HOVER = "a, button, summary, label, [role='button']";
  var TEXT = "input:not([type='checkbox']):not([type='radio']):not([type='submit']):not([type='button']), textarea, select";

  var root = document.documentElement;
  var dot = document.createElement("div"); dot.className = "cur-dot"; dot.setAttribute("aria-hidden", "true");
  var ring = document.createElement("div"); ring.className = "cur-ring"; ring.setAttribute("aria-hidden", "true");
  document.body.appendChild(ring); document.body.appendChild(dot);
  root.classList.add("has-cursor");

  var x = -100, y = -100, rx = x, ry = y, rw = 34, rh = 34, rr = 17;
  var snapEl = null, hoverEl = false, leanEl = null, pressed = false, shown = false, raf = 0;

  function setShown(on) { if (on !== shown) { shown = on; root.classList.toggle("cursor-on", on); } if (on && !raf) raf = requestAnimationFrame(tick); }
  function clearLean() { if (leanEl) { leanEl.style.translate = ""; leanEl = null; } }

  document.addEventListener("pointermove", function (e) {
    if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    x = e.clientX; y = e.clientY;
    var el = e.target && e.target.closest ? e.target : null;
    if (el && el.closest(TEXT)) { snapEl = null; clearLean(); setShown(false); return; }
    var s = el ? el.closest(SNAP) : null;
    if (s) { var r = s.getBoundingClientRect(); if (r.width > 440 || r.height > 130) s = null; }
    if (s !== snapEl) { clearLean(); snapEl = s; }
    hoverEl = !!(el && el.closest(HOVER));
    if (!shown && rx < -50) { rx = x; ry = y; }
    setShown(true);
  }, { passive: true });

  document.addEventListener("pointerdown", function () { pressed = true; });
  document.addEventListener("pointerup", function () { pressed = false; });
  document.addEventListener("mouseout", function (e) { if (!e.relatedTarget) { snapEl = null; clearLean(); setShown(false); } });
  window.addEventListener("blur", function () { setShown(false); });
  window.addEventListener("scroll", function () { if (snapEl) { var r = snapEl.getBoundingClientRect(); if (x < r.left || x > r.right || y < r.top || y > r.bottom) { snapEl = null; clearLean(); } } }, { passive: true });

  function tick() {
    raf = 0;
    var cx = x, cy = y, w = hoverEl ? 46 : 34, h = w, rad = w / 2;
    if (snapEl && document.contains(snapEl)) {
      var r = snapEl.getBoundingClientRect(), bx = r.left + r.width / 2, by = r.top + r.height / 2;
      cx = bx + (x - bx) * 0.12; cy = by + (y - by) * 0.12;
      w = r.width + 14; h = r.height + 12;
      var br = parseFloat(getComputedStyle(snapEl).borderTopLeftRadius) || 0;
      rad = Math.min(h / 2, br + 6);
      if (!reduce && snapEl.matches(LEAN)) {
        leanEl = snapEl;
        snapEl.style.translate = ((x - bx) * 0.14).toFixed(1) + "px " + ((y - by) * 0.22).toFixed(1) + "px";
      }
    }
    var k = reduce ? 1 : 0.2;
    rx += (cx - rx) * k; ry += (cy - ry) * k; rw += (w - rw) * k; rh += (h - rh) * k; rr += (rad - rr) * k;
    var sc = pressed ? 0.88 : 1;
    ring.style.width = rw.toFixed(1) + "px"; ring.style.height = rh.toFixed(1) + "px"; ring.style.borderRadius = rr.toFixed(1) + "px";
    ring.style.transform = "translate(" + (rx - rw / 2).toFixed(1) + "px," + (ry - rh / 2).toFixed(1) + "px) scale(" + sc + ")";
    dot.style.transform = "translate(" + (x - 3) + "px," + (y - 3) + "px)";
    if (shown) raf = requestAnimationFrame(tick);
  }
})();
