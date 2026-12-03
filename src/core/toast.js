/* Tiny notification bus. Call notify() from anywhere (components, store, handlers); <ToastHost /> shows it.
   notify({ type: 'success' | 'error' | 'info', title, text, duration, key, action: { label, onClick } })
   - duration is in ms (default 4500, errors 6500). 0 keeps it until dismissed.
   - a second notification with the same key replaces the first one. */
const send = (name, detail) => { if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(name, { detail })); };

export const notify = (opts) => send('nest:toast', opts);
export const dismissToast = (key) => send('nest:toast-dismiss', key);
