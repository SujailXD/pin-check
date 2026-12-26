/* A plain textarea with line numbers. mark(line, kind) highlights one line number. */
function makeEditor(box, onChange) {
  const text = box.querySelector('textarea'), gutter = box.querySelector('.gutter'); let count = 0;
  const sync = () => { gutter.scrollTop = text.scrollTop; };
  function number() {
    const n = text.value.split('\n').length; if (n === count) return; count = n;
    gutter.replaceChildren(...Array.from({ length: n }, (_, i) => { const s = document.createElement('span'); s.textContent = i + 1; return s; })); gutter.append(document.createElement('span'));
  }
  text.addEventListener('scroll', sync);
  text.addEventListener('input', () => { number(); onChange(); });
  number();
  return {
    text, get value() { return text.value; },
    set value(v) { text.value = v; text.scrollTop = 0; number(); sync(); },
    clear() { gutter.querySelectorAll('[class]').forEach(s => s.removeAttribute('class')); },
    mark(line, kind, scroll = true) {
      const s = gutter.children[line - 1]; if (!s || line > count) return; s.className = kind; const y = (line - 1) * 22 + 12;
      if (scroll && (y < text.scrollTop + 22 || y > text.scrollTop + text.clientHeight - 44)) text.scrollTop = Math.max(0, y - text.clientHeight / 2); sync();
    },
    select(line) { const l = text.value.split('\n'), a = l.slice(0, line - 1).reduce((n, x) => n + x.length + 1, 0); text.focus({ preventScroll: true }); text.setSelectionRange(a, a + (l[line - 1] || '').length); this.mark(line, 'is-now'); },
  };
}
/* Shareable links: the page state goes in the part of the address after #, which is never sent to a server. */
const Link = {
  read() { try { const b = atob(location.hash.slice(1).replace(/-/g, '+').replace(/_/g, '/')); return JSON.parse(new TextDecoder().decode(Uint8Array.from(b, c => c.charCodeAt(0)))); } catch { return null; } },
  make(state) { let b = ''; new TextEncoder().encode(JSON.stringify(state)).forEach(x => { b += String.fromCharCode(x); }); return location.href.split('#')[0] + '#' + btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  async copy(state, button) {
    const url = this.make(state), old = button.dataset.label || (button.dataset.label = button.textContent); history.replaceState(null, '', url);
    try { await navigator.clipboard.writeText(url); button.textContent = 'Link copied'; } catch { button.textContent = 'Link is in the address bar'; }
    setTimeout(() => { button.textContent = old; }, 2000);
  },
};
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
