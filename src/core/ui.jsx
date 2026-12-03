'use client';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';

const Ctx = createContext(null);
export const useUI = () => useContext(Ctx);

export function UIProvider({ children }) {
  const [viewer, setViewer] = useState(null);
  const [upload, setUpload] = useState(null);

  const openViewer = useCallback((ids, index = 0, opts = {}) => setViewer({ ids, index, albumId: opts.albumId || null, title: opts.title || '' }), []);
  const closeViewer = useCallback(() => setViewer(null), []);
  const setViewerIndex = useCallback((i) => setViewer((v) => (v ? { ...v, index: i } : v)), []);
  const openUpload = useCallback((defaults = {}) => setUpload({ ...defaults, key: Date.now() }), []);
  const closeUpload = useCallback(() => setUpload(null), []);

  const value = useMemo(
    () => ({ viewer, upload, openViewer, closeViewer, setViewerIndex, openUpload, closeUpload }),
    [viewer, upload, openViewer, closeViewer, setViewerIndex, openUpload, closeUpload]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
