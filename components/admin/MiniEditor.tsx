'use client';
import { useEffect, useRef, useState } from 'react';
import { cleanHtml } from '@/lib/richtext';

// A small formatting editor for email text (Admin → Emails & forms).
// Bold, italic, underline, links, bulleted and numbered lists, {placeholders}, and an
// "Edit HTML" view. What it saves is cleaned to the safe subset in lib/richtext, here and again
// on the server. Pasted text comes in as plain text, so other documents' styles don't follow it.

type Props = { name: string; initial: string; vars: string[]; label: string; id: string };
const CMDS = [
  { cmd: 'bold', label: 'Bold', key: 'B', icon: <b>B</b> },
  { cmd: 'italic', label: 'Italic', key: 'I', icon: <i>I</i> },
  { cmd: 'underline', label: 'Underline', key: 'U', icon: <u>U</u> },
] as const;

export function MiniEditor({ name, initial, vars, label, id }: Props) {
  const ed = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState(initial);
  const [source, setSource] = useState(false);
  const [state, setState] = useState<Record<string, boolean>>({});
  const [link, setLink] = useState<{ open: boolean; url: string }>({ open: false, url: '' });
  const saved = useRef<Range | null>(null);

  useEffect(() => { if (ed.current) ed.current.innerHTML = initial; try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* older browsers */ } }, [initial]);
  useEffect(() => {
    const onSel = () => {
      if (!ed.current || !document.activeElement || !ed.current.contains(document.activeElement)) return;
      const s: Record<string, boolean> = {};
      for (const c of ['bold', 'italic', 'underline', 'insertUnorderedList', 'insertOrderedList']) { try { s[c] = document.queryCommandState(c); } catch { s[c] = false; } }
      setState(s);
    };
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
  }, []);

  const sync = () => { if (ed.current) setHtml(cleanHtml(ed.current.innerHTML)); };
  const run = (cmd: string, value?: string) => { ed.current?.focus(); document.execCommand(cmd, false, value); sync(); };
  const keepSelection = () => { const s = window.getSelection(); saved.current = s && s.rangeCount ? s.getRangeAt(0).cloneRange() : null; };
  const restoreSelection = () => { const s = window.getSelection(); if (saved.current && s) { s.removeAllRanges(); s.addRange(saved.current); } };

  const openLink = () => {
    keepSelection();
    const a = window.getSelection()?.anchorNode?.parentElement?.closest('a');
    setLink({ open: true, url: a?.getAttribute('href') ?? 'https://' });
  };
  const applyLink = () => {
    let url = link.url.trim();
    if (url && !/^(https?:\/\/|mailto:|\{[a-z_]+\})/i.test(url)) url = url.includes('@') ? `mailto:${url}` : `https://${url}`;
    ed.current?.focus(); restoreSelection();
    if (!url || url === 'https://') document.execCommand('unlink');
    else if (window.getSelection()?.isCollapsed) document.execCommand('insertHTML', false, `<a href="${url.replace(/"/g, '&quot;')}">${url.replace(/</g, '&lt;')}</a>`);
    else document.execCommand('createLink', false, url);
    setLink({ open: false, url: '' }); sync();
  };

  const toggleSource = () => {
    if (source) { const clean = cleanHtml(html); setHtml(clean); setSource(false); requestAnimationFrame(() => { if (ed.current) ed.current.innerHTML = clean; }); }
    else { sync(); setSource(true); }
  };

  return (
    <div className="mini-ed">
      <span className="mini-ed-label" id={`${id}-label`}>{label}</span>
      <div className="mini-ed-bar" role="toolbar" aria-label="Formatting" aria-controls={id}>
        {CMDS.map(c => (
          <button key={c.cmd} type="button" className="mini-ed-btn" aria-label={`${c.label} (Ctrl+${c.key})`} title={`${c.label} (Ctrl+${c.key})`} aria-pressed={!!state[c.cmd]} disabled={source}
            onMouseDown={e => e.preventDefault()} onClick={() => run(c.cmd)}>{c.icon}</button>
        ))}
        <span className="mini-ed-sep" aria-hidden="true" />
        <button type="button" className="mini-ed-btn" aria-label="Bulleted list" title="Bulleted list" aria-pressed={!!state.insertUnorderedList} disabled={source} onMouseDown={e => e.preventDefault()} onClick={() => run('insertUnorderedList')}>• List</button>
        <button type="button" className="mini-ed-btn" aria-label="Numbered list" title="Numbered list" aria-pressed={!!state.insertOrderedList} disabled={source} onMouseDown={e => e.preventDefault()} onClick={() => run('insertOrderedList')}>1. List</button>
        <button type="button" className="mini-ed-btn" aria-label="Add or change a link" title="Link" disabled={source} onMouseDown={e => e.preventDefault()} onClick={openLink}>Link</button>
        <button type="button" className="mini-ed-btn" aria-label="Clear formatting" title="Clear formatting" disabled={source} onMouseDown={e => e.preventDefault()} onClick={() => { run('removeFormat'); run('unlink'); }}>Clear</button>
        {vars.length > 0 && (
          <select className="mini-ed-vars" aria-label="Insert a placeholder" value="" disabled={source} onChange={e => { const v = e.target.value; e.target.value = ''; if (v) run('insertText', `{${v}}`); }}>
            <option value="">Insert…</option>{vars.map(v => <option key={v} value={v}>{`{${v}}`}</option>)}
          </select>
        )}
        <span className="mini-ed-grow" />
        <button type="button" className="mini-ed-btn" aria-pressed={source} onClick={toggleSource}>{source ? 'Back to editor' : 'Edit HTML'}</button>
      </div>
      {link.open && (
        <div className="mini-ed-link" role="group" aria-label="Link">
          <label htmlFor={`${id}-url`} className="sr-only">Link address</label>
          <input id={`${id}-url`} value={link.url} autoFocus onChange={e => setLink({ ...link, url: e.target.value })}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); applyLink(); } if (e.key === 'Escape') setLink({ open: false, url: '' }); }} placeholder="https://… or an email address" />
          <button type="button" className="btn btn-primary btn-sm" onClick={applyLink}>Apply</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setLink({ open: false, url: '' }); }}>Cancel</button>
          <span className="hint">Leave empty and Apply to remove a link.</span>
        </div>
      )}
      <div ref={ed} id={id} className="mini-ed-area" contentEditable={!source} suppressContentEditableWarning role="textbox" aria-multiline="true" aria-labelledby={`${id}-label`} hidden={source}
        onInput={sync} onBlur={sync}
        onPaste={e => { e.preventDefault(); const t = e.clipboardData.getData('text/plain'); document.execCommand('insertText', false, t); sync(); }}
        onKeyDown={e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openLink(); } }} />
      {source && <textarea className="mini-ed-source" aria-label={`${label} (HTML)`} value={html} rows={10} onChange={e => setHtml(e.target.value)} spellCheck={false} />}
      <input type="hidden" name={name} value={source ? cleanHtml(html) : html} />
      <span className="hint">Bold, italic, links and lists work in every email app. Pasted text keeps its words, not its styling. Allowed in HTML: p, br, strong, em, u, a, ul, ol, li.</span>
    </div>
  );
}
