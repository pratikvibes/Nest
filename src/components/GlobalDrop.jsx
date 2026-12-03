'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import Icon from './Icon';
import { useUI } from '../core/ui';
import { useLibrary } from '../core/store';
import { isImage, isVideo } from '../core/media';

const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
const media = (list) => [...(list || [])].filter((f) => isImage(f) || isVideo(f));

/* On any page: drop photos / videos anywhere, or paste with Ctrl/Cmd + V, and the "Add memories" dialog opens by itself with them already in it.
   (While the dialog is open it takes drops and pastes itself.) */
export default function GlobalDrop() {
  const { upload, openUpload } = useUI();
  const { albumMap } = useLibrary();
  const path = usePathname();
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const live = useRef({});
  live.current = { upload, openUpload, albumMap, path };

  useEffect(() => {
    /* Open the dialog on the place the person is looking at: an event page files into that event, the Lobby into the lobby. */
    const open = (files) => {
      const { openUpload: go, albumMap: albums, path: p } = live.current;
      const m = /^\/albums\/([^/]+)/.exec(p || '');
      const al = m ? albums.get(decodeURIComponent(m[1])) : null;
      if (al && al.type === 'event') go({ files, albumId: al.id });
      else if (p === '/lobby') go({ files, dest: 'lobby' });
      else go({ files });
    };
    const reset = () => { depth.current = 0; setOver(false); };

    const onEnter = (e) => { if (!hasFiles(e)) return; depth.current += 1; if (!live.current.upload) setOver(true); };
    const onLeave = (e) => { if (!hasFiles(e)) return; depth.current = Math.max(0, depth.current - 1); if (depth.current === 0) setOver(false); };
    const onOver = (e) => { if (hasFiles(e)) e.preventDefault(); }; // otherwise the browser would open the file in this tab
    const onDrop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      reset();
      if (live.current.upload) return; // the dialog handles its own drops
      const files = media(e.dataTransfer.files);
      if (files.length) open(files);
    };
    const onPaste = (e) => {
      if (live.current.upload) return;
      const files = media([...(e.clipboardData?.items || [])].filter((it) => it.kind === 'file').map((it) => it.getAsFile()).filter(Boolean));
      if (!files.length) return; // plain text pastes (comments, captions) are left alone
      e.preventDefault();
      open(files);
    };

    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragover', onOver);
    window.addEventListener('drop', onDrop);
    window.addEventListener('paste', onPaste);
    window.addEventListener('blur', reset);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('paste', onPaste);
      window.removeEventListener('blur', reset);
    };
  }, []);

  if (!over || upload) return null;
  return (
    <div className="gdrop" aria-hidden="true">
      <div className="gdrop-card">
        <Icon name="upload" size={38} />
        <strong>Drop to add memories</strong>
        <span>Photos and videos open in the upload window</span>
      </div>
    </div>
  );
}
