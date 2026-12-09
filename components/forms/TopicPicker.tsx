'use client';
// Multi-select dropdown for speaker topics: pick from the guide's topic list (so speakers match the
// events people browse) and add your own. Submits as one field, topics separated by "; ".
import { useEffect, useId, useRef, useState } from 'react';

type Props = { name: string; label: React.ReactNode; options: string[]; initial?: string[]; max?: number; required?: boolean; hint?: string; describedBy?: string };

export function TopicPicker({ name, label, options, initial = [], max = 8, required, hint, describedBy }: Props) {
  const id = useId();
  const [picked, setPicked] = useState<string[]>(() => [...new Set(initial.map(s => s.trim()).filter(Boolean))].slice(0, max));
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const proxy = useRef<HTMLInputElement>(null);
  // Clear the "choose a topic" warning as soon as one is picked.
  useEffect(() => { proxy.current?.setCustomValidity(''); }, [picked]);
  const full = picked.length >= max;
  const all = [...options, ...picked.filter(p => !options.some(o => o.toLowerCase() === p.toLowerCase()))];

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); button.current?.focus(); } };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const toggle = (t: string) => setPicked(p => p.includes(t) ? p.filter(x => x !== t) : p.length >= max ? p : [...p, t]);
  const addCustom = () => {
    const t = custom.replace(/[;,]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!t) return;
    const match = all.find(o => o.toLowerCase() === t.toLowerCase());
    setPicked(p => p.some(x => x.toLowerCase() === t.toLowerCase()) || p.length >= max ? p : [...p, match ?? t]);
    setCustom('');
  };
  const summary = picked.length ? `${picked.length} chosen` : 'Choose topics';

  return (
    <div className="topic-picker" ref={box}>
      <span className="tp-label" id={`${id}-l`}>{label}</span>
      <div className="tp-anchor">
      <button ref={button} type="button" className="tp-button" aria-expanded={open} aria-controls={`${id}-panel`} aria-labelledby={`${id}-l ${id}-b`} onClick={() => setOpen(o => !o)}>
        <span id={`${id}-b`}>{summary}</span><span aria-hidden="true">{open ? '▲' : '▼'}</span>
      </button>
      {/* Carries the value and the "required" check; kept off-screen but reachable by the browser's validation. */}
      <input ref={proxy} className="tp-proxy" name={name} value={picked.join('; ')} onChange={() => {}} required={required} tabIndex={-1} aria-hidden="true"
        onInvalid={e => { (e.target as HTMLInputElement).setCustomValidity('Choose at least one topic'); setOpen(true); }} />
      {open && (
        <div className="tp-panel" id={`${id}-panel`} role="group" aria-labelledby={`${id}-l`}>
          <p className="tp-count" aria-live="polite">{picked.length} of {max} chosen{full ? ' — untick one to choose another' : ''}</p>
          <div className="tp-options">
            {all.map(t => {
              const on = picked.includes(t);
              return <label key={t} className="check"><input type="checkbox" checked={on} disabled={!on && full} onChange={() => toggle(t)} /> {t}</label>;
            })}
          </div>
          <div className="tp-custom">
            <label htmlFor={`${id}-c`} className="sr-only">Add your own topic</label>
            <input id={`${id}-c`} value={custom} maxLength={40} placeholder="Add your own, e.g. Loyalty schemes" disabled={full}
              onChange={e => setCustom(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addCustom(); } }} />
            <button type="button" className="btn btn-secondary btn-sm" onClick={addCustom} disabled={full || !custom.trim()}>Add</button>
          </div>
          <button type="button" className="btn btn-primary btn-sm tp-done" onClick={() => { setOpen(false); button.current?.focus(); }}>Done</button>
        </div>
      )}
      </div>
      {picked.length > 0 && (
        <ul className="tp-chips" aria-label="Chosen topics">
          {picked.map(t => <li key={t}>{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => setPicked(p => p.filter(x => x !== t))}>×</button></li>)}
        </ul>
      )}
      {hint && <span className="hint" id={describedBy}>{hint}</span>}
    </div>
  );
}
