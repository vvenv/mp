/**
 * Animated scrolling for the editor.
 *
 * A textarea has no `behavior: "smooth"` scroll of its own, so the motion is
 * driven by requestAnimationFrame and matches the preview pane's easing.
 */

type Ease = (t: number) => number;

/** easeInOutCubic — same shape as the browser's native smooth scroll. */
const easeInOutCubic: Ease = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

let frame = 0;

/** Stop any running scroll animation. */
export function cancelScrollAnimation(): void {
  if (frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

/** Ease the element's scrollTop towards a target offset. */
export function animateScrollTop(
  element: HTMLElement,
  target: number,
  duration = 320,
): void {
  cancelScrollAnimation();
  const max = Math.max(0, element.scrollHeight - element.clientHeight);
  const end = Math.max(0, Math.min(target, max));
  const start = element.scrollTop;
  const distance = end - start;
  if (Math.abs(distance) < 1) {
    element.scrollTop = end;
    return;
  }
  const started = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - started) / duration);
    element.scrollTop = start + distance * easeInOutCubic(t);
    if (t < 1) {
      frame = requestAnimationFrame(step);
    } else {
      frame = 0;
    }
  };
  frame = requestAnimationFrame(step);
}
