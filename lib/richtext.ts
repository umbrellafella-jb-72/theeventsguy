// Formatted email text (Admin → Emails & forms → the mini editor).
// The editor saves a small, safe subset of HTML: paragraphs, line breaks, bold, italic,
// underline, links and lists. Everything else is removed, here on the server and in the editor,
// so nothing an admin pastes can break the email or the admin page. Placeholders such as
// {first_name} stay as typed and are filled in (escaped) when the email is sent.
// Templates saved before the editor existed are plain text: blank lines separate paragraphs.

const ALLOWED = new Set(['p', 'br', 'strong', 'em', 'u', 'a', 'ul', 'ol', 'li']);
const RENAME: Record<string, string> = { b: 'strong', i: 'em', div: 'p', h1: 'p', h2: 'p', h3: 'p', h4: 'p' };
const SAFE_HREF = /^(https?:\/\/|mailto:|\{[a-z_]+\}$)/i;

const escText = (s: string) => s.replace(/&(?!(?:[a-z]+|#\d+|#x[0-9a-f]+);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s: string) => s.replace(/&(?!(?:[a-z]+|#\d+|#x[0-9a-f]+);)/gi, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');

/** Does this body use the editor's formatting (rather than older plain text)? */
export const isRich = (body: string) => /<(p|br|strong|em|u|a|ul|ol|li)[\s>/]/i.test(body);

/** Keep only the allowed tags and a link's href (http, https, mailto or a {placeholder}). */
export function cleanHtml(input: string): string {
  let s = String(input ?? '').slice(0, 20000)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|head|title|iframe|object|svg|math|template|noscript)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|style|iframe|object|svg|math|template)\b[^>]*>/gi, '');
  const open: string[] = [];
  s = s.split(/(<\/?[a-z][^>]*>)/gi).map(tok => {
    const m = tok.match(/^<\s*(\/)?\s*([a-z0-9]+)([^>]*)>$/i);
    if (!m) return escText(tok); // text (a lone < is kept as text)
    const closing = Boolean(m[1]); let tag = m[2].toLowerCase(); tag = RENAME[tag] ?? tag;
    if (!ALLOWED.has(tag)) return '';
    if (tag === 'br') return closing ? '' : '<br>';
    if (closing) { const i = open.lastIndexOf(tag); if (i < 0) return ''; const shut = open.splice(i).reverse(); return shut.map(t => `</${t}>`).join(''); }
    if (tag === 'a') {
      const h = m[3].match(/href\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const href = decode((h?.[2] ?? h?.[3] ?? h?.[4] ?? '').trim());
      if (!SAFE_HREF.test(href)) return '';
      open.push('a'); return `<a href="${escAttr(href)}">`;
    }
    // A paragraph can't contain another block: close it before a new paragraph or list starts.
    if ((tag === 'p' || tag === 'ul' || tag === 'ol') && open.includes('p')) { const i = open.lastIndexOf('p'); const shut = open.splice(i).reverse(); open.push(tag); return shut.map(t => `</${t}>`).join('') + `<${tag}>`; }
    if (tag === 'li' && !open.some(t => t === 'ul' || t === 'ol')) { open.push('ul', 'li'); return '<ul><li>'; }
    open.push(tag); return `<${tag}>`;
  }).join('');
  s += open.reverse().map(t => `</${t}>`).join('');
  // Tidy: no empty paragraphs or lists, no stray whitespace between blocks.
  return s.replace(/\s+(?=<\/?(?:p|ul|ol|li)>)/g, '').replace(/(<\/?(?:p|ul|ol|li)>)\s+/g, '$1')
    .replace(/<(p|li|strong|em|u)>(?:\s|<br>|&nbsp;)*<\/\1>/g, '').replace(/<(ul|ol)><\/\1>/g, '').trim();
}

/** Older plain-text bodies as editor HTML: one paragraph per blank-line block. */
export const plainToHtml = (body: string) => String(body ?? '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
  .map(p => `<p>${escText(p).replace(/\n/g, '<br>')}</p>`).join('');

/** The email's plain-text version of formatted text. */
export function htmlToText(html: string): string {
  return decode(html
    .replace(/<br>/g, '\n')
    .replace(/<li>/g, '\n• ').replace(/<\/li>/g, '')
    .replace(/<\/(p|ul|ol)>/g, '\n\n')
    .replace(/<a href="([^"]*)">([\s\S]*?)<\/a>/g, (_, href, t) => { const label = t.replace(/<[^>]+>/g, ''); return label === decode(href) ? label : `${label} (${decode(href)})`; })
    .replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Inline styles, because email apps ignore style sheets. */
export function emailStyles(html: string): string {
  return html
    .replace(/<p>/g, '<p style="margin:0 0 14px;line-height:1.55">')
    .replace(/<a href=/g, '<a style="color:#0a6449;text-decoration:underline" href=')
    .replace(/<(ul|ol)>/g, '<$1 style="margin:0 0 14px;padding-left:22px;line-height:1.55">')
    .replace(/<li>/g, '<li style="margin:0 0 6px">');
}
