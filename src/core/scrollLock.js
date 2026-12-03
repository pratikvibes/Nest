/* One shared page-scroll lock for dialogs. Every open dialog adds one lock and removes it when it closes; the page only scrolls
   again when the last one is gone. (Dialogs that each saved and restored `overflow` on their own could leave the page stuck.) */
let locks = 0;
let saved = '';

export function lockScroll() {
  if (typeof document === 'undefined') return () => {};
  if (locks === 0) { saved = document.body.style.overflow; document.body.style.overflow = 'hidden'; }
  locks += 1;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    locks = Math.max(0, locks - 1);
    if (locks === 0) document.body.style.overflow = saved === 'hidden' ? '' : saved;
  };
}

/* Safety net for pages: if nothing is open, make sure the page can scroll. */
export function unlockIfIdle() {
  if (typeof document !== 'undefined' && locks === 0 && document.body.style.overflow === 'hidden') document.body.style.overflow = '';
}
