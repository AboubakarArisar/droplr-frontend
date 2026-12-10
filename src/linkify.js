// F07 AC-12: split a note into text and link pieces. React renders both as text nodes or <a>,
// so nothing is ever parsed as HTML. Only http(s) URLs become links.
const URL_PATTERN = /\bhttps?:\/\/[^\s<>"']+/gi;
const TRAILING = /[.,;:!?)\]}'"]+$/;

/** "see https://a.b/c." → [{ text: "see " }, { href: "https://a.b/c" }, { text: "." }] */
export function linkify(text) {
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(URL_PATTERN)) {
    let url = match[0];
    const trail = url.match(TRAILING)?.[0] ?? "";
    // Keep a closing bracket that has its opening partner inside the URL (Wikipedia style links).
    const keep = trail.startsWith(")") && url.slice(0, -trail.length).includes("(") ? 1 : 0;
    url = url.slice(0, url.length - trail.length + keep);
    if (match.index > last) parts.push({ text: text.slice(last, match.index) });
    parts.push({ href: url });
    last = match.index + url.length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}
