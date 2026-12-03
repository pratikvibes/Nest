'use client';
import { useState } from 'react';
import ManageCircles from './ManageCircles';
import CircleLookDialog from './CircleLookDialog';
import CircleDialog from './CircleDialog';
import { useLibrary } from '../core/store';
import { downloadZip } from '../core/zip';
import { notify } from '../core/toast';
import { confirmDeleteCircle } from '../core/confirm';

/* The whole "Edit circles" flow (list → name / image / colour → events & days) for pages other than the timeline.
   Open it with `open`; it calls `onClose` when finished and `onPick(id)` after a circle is created / saved. */
export default function CircleManager({ open, onClose, countOf, unit = 'photo', onPick }) {
  const { circles, photos, photoCircles, albumMap, actions } = useLibrary();
  const [manage, setManage] = useState(open);
  const [look, setLook] = useState(null);
  const [dialog, setDialog] = useState(null);
  const startNew = (from = null) => setLook({ create: true, draft: { name: '', icon: '', tint: 0, color: '', kind: 'other', albumIds: [] }, from });

  const zipCircle = (c) => {
    const list = photos.filter((p) => photoCircles.get(p.id)?.has(c.id));
    if (!list.length) { notify({ key: 'zip', type: 'info', title: c.name, text: 'Nothing in this circle to download yet.' }); return; }
    downloadZip(c.name, list.map((p) => ({ id: p.id, folder: p.albumId ? (albumMap.get(p.albumId)?.title || 'Event') : 'Lobby' })));
  };
  const closeAll = () => { setManage(false); setLook(null); setDialog(null); onClose(); };

  return (
    <>
      {manage && <ManageCircles circles={circles} countOf={countOf} unit={unit} onZip={(c) => { setManage(false); zipCircle(c); onClose(); }}
        onClose={closeAll}
        onNew={() => { setManage(false); startNew('manage'); }}
        onLook={(c) => { setManage(false); setLook({ circle: c, from: 'manage' }); }}
        onEvents={(c) => { setManage(false); setDialog({ circle: c, back: 'manage' }); }}
        onDelete={async (c) => { if (await confirmDeleteCircle(c.name)) actions.deleteCircle(c.id); }} />}
      {look && <CircleLookDialog
        circle={look.create ? null : (circles.find((c) => c.id === look.circle.id) || look.circle)}
        draft={look.draft}
        onClose={closeAll}
        onBack={look.from === 'manage' ? () => { setLook(null); setManage(true); } : null}
        onEvents={look.create ? null : () => { const c = circles.find((x) => x.id === look.circle.id) || look.circle; setLook(null); setDialog({ circle: c, back: 'look', from: look.from }); }}
        onNext={(d) => { setLook(null); setDialog({ draft: d, back: 'create', from: look.from }); }} />}
      {dialog && <CircleDialog
        circle={dialog.circle ? (circles.find((c) => c.id === dialog.circle.id) || dialog.circle) : null}
        draft={dialog.draft}
        onClose={closeAll}
        onBack={(ids) => {
          const d = dialog; setDialog(null);
          if (d.back === 'manage') setManage(true);
          else if (d.back === 'look') setLook({ circle: d.circle, from: d.from });
          else setLook({ create: true, draft: { ...d.draft, albumIds: ids }, from: d.from });
        }}
        onSaved={(id) => { onPick?.(id); }} />}
    </>
  );
}
