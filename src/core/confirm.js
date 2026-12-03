/* A confirm box in the site's own style (replaces the browser's "nest.us.ci says" pop-up).
   const ok = await confirmDialog({ title, text, confirmLabel, cancelLabel, danger, icon });   // true = confirmed, false = cancelled
   A plain string works too: confirmDialog('Sure?').  <ConfirmHost /> (in Shell) draws it. If the host is not mounted yet, it falls back to window.confirm. */
let hosts = 0;
export const registerConfirmHost = () => { hosts += 1; return () => { hosts = Math.max(0, hosts - 1); }; };

export function confirmDialog(opts) {
  const o = typeof opts === 'string' ? { text: opts } : opts || {};
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (hosts === 0) return Promise.resolve(window.confirm([o.title, o.text].filter(Boolean).join('\n\n')));
  return new Promise((resolve) => window.dispatchEvent(new CustomEvent('nest:confirm', { detail: { ...o, resolve } })));
}

/* The one wording for every "delete photos" button. */
export const confirmDeletePhotos = (n) => confirmDialog({
  title: n === 1 ? 'Delete this photo?' : `Delete ${n} photos?`,
  text: n === 1 ? 'It moves to Recently deleted (Settings) and is wiped for good after 30 days. You can restore it until then.' : 'They move to Recently deleted (Settings) and are wiped for good after 30 days. You can restore them until then.',
  confirmLabel: 'Delete',
  danger: true,
});

export const confirmDeleteCircle = (name) => confirmDialog({
  title: `Delete the circle “${name}”?`,
  text: 'Your photos stay untouched. The circle moves to Recently deleted (Settings) for 30 days.',
  confirmLabel: 'Delete circle',
  danger: true,
  icon: 'circles',
});
