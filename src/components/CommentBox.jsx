'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import UserCircle from './UserCircle';
import { userByName } from '../core/users';
import { useProfiles } from '../core/profiles';
import { useLibrary } from '../core/store';
import { fmtDate } from '../core/utils';

/* `compact`: the small inline version used in the timeline dropdown. `focusKey` (compact only): when it changes the box scrolls to the newest comment and, if nobody has commented yet, focuses the input. */
export default function CommentBox({ targetType, targetId, placeholder = 'Write a comment', compact = false, focusKey }) {
  const { comments, actions } = useLibrary();
  const { get } = useProfiles();
  const [text, setText] = useState('');
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const list = useMemo(
    () => comments.filter((c) => c.targetType === targetType && c.targetId === targetId).sort((a, b) => a.at.localeCompare(b.at)),
    [comments, targetType, targetId]
  );
  const count = list.length;
  useEffect(() => {
    if (focusKey == null) return;
    const ul = listRef.current;
    if (ul) ul.scrollTop = ul.scrollHeight; // newest comment in view
    if (count === 0) inputRef.current?.focus({ preventScroll: true }); // smart: only pop the keyboard when there is nothing to read yet
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey]);
  useEffect(() => { const ul = listRef.current; if (compact && ul) ul.scrollTop = ul.scrollHeight; }, [count, compact]);
  const submit = (e) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    actions.addComment(targetType, targetId, t);
    setText('');
  };
  return (
    <div className={`comments ${compact ? 'compact' : ''}`}>
      {list.length === 0 ? (
        <p className="comments-empty">{compact ? 'No comments yet.' : <>No comments yet. Say something about this {targetType === 'album' ? 'event' : 'photo'}.</>}</p>
      ) : (
        <ul className="comment-list" ref={listRef}>
          {list.map((c) => {
            const who = get(c.authorId) || userByName(c.author);
            const shown = who ? get(who.id).name : c.author;
            return (
            <li key={c.id} className="comment">
              {who ? <UserCircle user={who.id} size={compact ? 'sm' : 'md'} /> : <span className="avatar" aria-hidden="true">{c.author.slice(0, 1)}</span>}
              <div className="comment-body">
                <div className="comment-head"><strong>{shown}</strong><time dateTime={c.at}>{fmtDate(c.at)}</time></div>
                <p>{c.text}</p>
              </div>
              <button type="button" className="icon-btn tiny" onClick={() => actions.deleteComment(c.id)} aria-label="Delete comment" title="Delete comment"><Icon name="trash" size={compact ? 14 : 15} /></button>
            </li>
            );
          })}
        </ul>
      )}
      <form className="comment-form" onSubmit={submit}>
        <input ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} maxLength={400} />
        <button className="btn btn-orange btn-sm" type="submit" disabled={!text.trim()}>Post</button>
      </form>
    </div>
  );
}