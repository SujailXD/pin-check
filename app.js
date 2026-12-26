(() => {
  const $ = id => document.getElementById(id), WORD = { error: 'Error', warning: 'Warning', note: 'Note' }; let timer = 0, picked = false;
  for (const [id, b] of Object.entries(BOARDS)) $('board').append(new Option(b.name, id));
  EXAMPLES.forEach((e, i) => $('example').append(new Option(e.name, i))); $('example').append(new Option('My own sketch', 'own'));
  const ed = makeEditor(document.querySelector('.editor'), () => { $('example').value = 'own'; clearTimeout(timer); timer = setTimeout(check, 250); });
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  function check() {
    ed.clear(); const code = ed.value; if (!picked && code.trim()) $('board').value = PinCheck.guessBoard(code);
    $('guess').textContent = picked || !code.trim() ? '' : 'The board was guessed from the sketch. Change it above if that is wrong.';
    const r = PinCheck.check(code, $('board').value), box = $('results'); box.replaceChildren();
    const c = r.counts, parts = [c.error && plural(c.error, 'error'), c.warning && plural(c.warning, 'warning'), c.note && plural(c.note, 'note')].filter(Boolean);
    $('verdict').textContent = !code.trim() ? 'Nothing to check yet' : parts.length ? parts.join(', ') : 'No pin problems found';
    if (!code.trim()) box.append(el('p', { textContent: 'Paste a sketch or open an .ino file. The check runs as you type.' }));
    else if (!r.findings.length) box.append(el('p', { textContent: r.usedCount ? `The sketch uses ${plural(r.usedCount, 'pin')} and each one can do its job on ${r.boardName}. This checks pins only, so the wiring and the rest of the code can still have mistakes.` : 'This sketch does not use any pins that could be found.' }));
    else box.append(el('ul', { className: 'findings' }, ...r.findings.map(f => el('li', { className: f.level }, el('span', { className: 'level', textContent: WORD[f.level] }), el('div', {}, el('h3', { textContent: f.title }), el('p', { textContent: f.why }), el('p', { textContent: f.fix })), el('button', { type: 'button', className: 'btn', textContent: `Line ${f.line}`, onclick: () => show(f.line) })))));
    if (r.unknown.length) box.append(el('p', { className: 'small', textContent: `Not checked, because the pin is only known when the sketch runs: ${r.unknown.slice(0, 8).map(u => `${u.expr} (line ${u.line})`).join(', ')}${r.unknown.length > 8 ? ` and ${r.unknown.length - 8} more` : ''}.` }));
    r.findings.slice().reverse().forEach(f => // errors last, so they win a shared line
       ed.mark(f.line, f.level === 'error' ? 'is-error' : 'is-warning', false));
    $('free').textContent = r.free.length ? `Free: ${r.free.slice(0, 8).join(', ')}${r.free.length > 8 ? ' and more' : ''}` : 'No free pins left';
    $('strip').replaceChildren(...r.table.map(p => {
      const what = p.names[0] || p.jobs[p.jobs.length - 1] || 'free', full = [p.label, p.names.join(', '), p.jobs.join(', '), p.via.join(', ')].filter(Boolean).join('. ');
      return p.used ? el('button', { type: 'button', className: `pin ${p.level || ''}`, title: full, ariaLabel: `${full}${p.level ? `. ${WORD[p.level]}` : ''}`, onclick: () => show((r.findings.find(f => f.pin === p.pin) || {}).line || p.lines[0] || 1) }, el('b', { textContent: p.label }), el('span', { textContent: what })) : el('div', { className: 'pin' }, el('b', { textContent: p.label }), el('span', { textContent: 'free' }));
    }));
  }
  const show = line => { ed.clear(); ed.select(line); if (matchMedia('(max-width: 60rem)').matches) document.querySelector('.editor').scrollIntoView({ block: 'center' }); };
  function load(code, board) { ed.value = code; picked = !!board; if (board) $('board').value = board; check(); }
  $('board').onchange = () => { picked = true; check(); };
  $('example').onchange = e => { const x = EXAMPLES[e.target.value]; if (x) load(x.code, x.board); else { load('', null); ed.text.focus(); } };
  $('open').onclick = () => $('file').click();
  $('file').onchange = async e => { const f = e.target.files[0]; if (!f) return; $('example').value = 'own'; load(await f.text(), null); e.target.value = ''; };
  $('clear').onclick = () => { ed.text.focus(); ed.text.select(); document.execCommand('delete'); picked = false; clearTimeout(timer); check(); }; // keeps Ctrl+Z working
  $('share').onclick = e => Link.copy({ code: ed.value, board: $('board').value }, e.currentTarget);
  const s = Link.read(); if (s && typeof s.code === 'string') { $('example').value = 'own'; load(s.code, Object.hasOwn(BOARDS, s.board) ? s.board : null); } else load(EXAMPLES[0].code, EXAMPLES[0].board);
})();
