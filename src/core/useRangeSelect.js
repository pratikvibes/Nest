'use client';
import { useCallback, useMemo, useRef } from 'react';

/* Click one photo, then Shift-click another: everything between them (in the order shown) is selected.
   `order` = ids in the order they appear on screen, `canPick(id)` = may this one be selected, `sel` / `setSel` = the page's Set of selected ids.
   Returns pick(id, shiftKey) and forget() (call it when selecting stops). A Shift-click copies what the first click did: select a range, or clear it. */
export function useRangeSelect({ order, sel, setSel, canPick = () => true }) {
  const anchor = useRef(null); // { id, on }
  const at = useMemo(() => new Map(order.map((id, i) => [id, i])), [order]);
  const pick = useCallback((id, shift) => {
    const a = anchor.current;
    if (shift && a && a.id !== id && at.has(a.id) && at.has(id)) {
      const i = at.get(a.id), j = at.get(id);
      const range = order.slice(Math.min(i, j), Math.max(i, j) + 1).filter(canPick);
      setSel((cur) => { const n = new Set(cur); range.forEach((x) => (a.on ? n.add(x) : n.delete(x))); return n; });
      anchor.current = { id, on: a.on };
      return;
    }
    const on = !sel.has(id);
    anchor.current = { id, on };
    setSel((cur) => { const n = new Set(cur); if (on) n.add(id); else n.delete(id); return n; });
  }, [order, at, sel, setSel, canPick]);
  const forget = useCallback(() => { anchor.current = null; }, []);
  return { pick, forget };
}
