/* Pin Check: reads an Arduino sketch as text and reports pin problems. It never runs or uploads the code.
   Works in a browser (window.PinCheck) and in Node. No dependencies. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./boards.js'));
  else root.PinCheck = factory(root.BOARDS);
})(typeof self !== 'undefined' ? self : this, function (BOARDS) {
  'use strict';

  /* Blanks out comments and strings but keeps every character position, so line numbers stay right. */
  function clean(src) {
    return src.replace(/\r\n?/g, '\n').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
      m => m[0] === '/' ? m.replace(/[^\n]/g, ' ') : m[0] + ' '.repeat(Math.max(0, m.length - 2)) + m[0]);
  }
  function closing(s, i, a, b) { let d = 0; for (; i < s.length; i++) { if (s[i] === a) d++; else if (s[i] === b && --d === 0) return i; } return s.length; }
  function splitArgs(s) {
    const out = []; let d = 0, cur = '';
    for (const c of s) { if ('([{'.includes(c)) d++; if (')]}'.includes(c)) d--; if (c === ',' && !d) { out.push(cur.trim()); cur = ''; } else cur += c; }
    if (cur.trim() || out.length) out.push(cur.trim()); return out;
  }
  const CALLS = /(?<![\w.])([A-Za-z_]\w*)\s*\(/g;

  function guessBoard(src) {
    const s = clean(src);
    if (/#include\s*[<"](WiFi|BluetoothSerial|BLEDevice|esp_\w+|ESP32Servo|WebServer|esp32-hal[\w-]*|ESPAsyncWebServer|Preferences)\.h/.test(src) || /\bledc\w+\s*\(|\bGPIO_NUM_\d|\bIRAM_ATTR\b|\banalogSetAttenuation\b|\btouchRead\s*\(/.test(s)) return 'esp32';
    if (/\bSerial[123]\.begin\b/.test(s)) return 'mega';
    if (/\bA[67]\b/.test(s)) return 'nano';
    return 'uno';
  }

  function check(source, boardId) {
    const board = BOARDS[boardId]; if (!board) throw new Error('Unknown board: ' + boardId);
    const src = clean(source), raw = source.replace(/\r\n?/g, '\n'), avr = board.family === 'avr';
    const starts = [0]; for (let i = 0; i < src.length; i++) if (src[i] === '\n') starts.push(i + 1);
    const lineAt = i => { let a = 0, b = starts.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (starts[m] <= i) a = m; else b = m - 1; } return a + 1; };

    /* 1. Names that stand for pin numbers */
    const names = new Map(), arrays = new Map(), changed = new Set(), loops = [], shadow = [];
    for (const m of src.matchAll(/^[ \t]*#define[ \t]+(\w+)[ \t]+([^\n]+)$/gm)) names.set(m[1], m[2].trim());
    const TYPE = '(?:unsigned\\s+)?(?:int|byte|char|short|long|uint8_t|int8_t|uint16_t|int16_t|uint32_t|int32_t|gpio_num_t|auto)';
    for (const m of src.matchAll(new RegExp(`\\b${TYPE}\\s+(\\w+)\\s*\\[[^\\]]*\\]\\s*(?:PROGMEM\\s*)?=\\s*\\{([^}]*)\\}`, 'g'))) arrays.set(m[1], splitArgs(m[2]));
    for (const m of src.matchAll(new RegExp(`\\b${TYPE}\\s+(\\w+\\s*=[^;(){}]*(?:\\([^;{}]*\\)[^;{}]*)?);`, 'g'))) {
      if (/\bfor\s*\(\s*$/.test(src.slice(Math.max(0, m.index - 8), m.index))) continue;
      for (const part of splitArgs(m[1])) { const q = /^(\w+)\s*=\s*([\s\S]+)$/.exec(part); if (q) names.has(q[1]) && names.get(q[1]) !== q[2].trim() ? changed.add(q[1]) : names.set(q[1], q[2].trim()); }
    }
    for (const m of src.matchAll(/\benum\b[^{;]*\{([^}]*)\}/g)) { let n = 0; for (const p of splitArgs(m[1])) { const q = /^(\w+)(?:\s*=\s*(\d+))?$/.exec(p); if (!q) break; if (q[2]) n = +q[2]; names.set(q[1], String(n++)); } }
    const noEnum = src.replace(/\benum\b[^{;]*\{[^}]*\}/g, m => ' '.repeat(m.length));
    for (const m of noEnum.matchAll(/(^|[;{})\n])\s*(\w+)\s*(?:[-+*/|&]?=(?!=)|\+\+|--)/g)) changed.add(m[2]);
    for (const m of src.matchAll(/(?:\+\+|--)\s*(\w+)/g)) changed.add(m[1]);
    for (const m of src.matchAll(/\bfor\s*\(\s*(?:\w+\s+)*?(\w+)\s*=\s*([^;]+);\s*\1\s*(<=|<)\s*([^;]+);\s*(?:\1\s*\+\+|\+\+\s*\1|\1\s*\+=\s*1)\s*\)/g)) {
      const from = m.index + m[0].length; let i = from; while (/\s/.test(src[i])) i++;
      loops.push({ name: m[1], a: m[2], op: m[3], b: m[4], from: m.index, to: src[i] === '{' ? closing(src, i, '{', '}') : (src.indexOf(';', i) + 1 || src.length) });
    }
    for (const m of src.matchAll(/\bfor\s*\(\s*(?:\w+[\s&]+)+(\w+)\s*:\s*(\w+)\s*\)/g)) { // for (int p : pins)
      let i = m.index + m[0].length; const from = i; while (/\s/.test(src[i])) i++;
      loops.push({ name: m[1], each: m[2], from, to: src[i] === '{' ? closing(src, i, '{', '}') : (src.indexOf(';', i) + 1 || src.length) });
    }
    for (const m of src.matchAll(/\b[\w:<>*&]+\s+[*&]?(\w+)\s*\(([^(){};]*)\)\s*\{/g)) { // parameters hide globals of the same name
      if (/^\s*(else|return|new)\b/.test(m[0])) continue; const open = m.index + m[0].length - 1;
      splitArgs(m[2]).forEach((p, index) => { const q = /^(?:[\w:]+[\s*&]+)+(\w+)/.exec(p); if (q) shadow.push({ name: q[1], fn: m[1], index, def: m.index, from: open, to: closing(src, open, '{', '}') }); });
    }

    /* A pin that arrives as a function parameter is traced back to what each caller passed in. */
    const callsTo = new Map();
    function callers(fn, def) {
      if (!callsTo.has(fn)) callsTo.set(fn, [...src.matchAll(new RegExp(`(?<![\\w.])${fn}\\s*\\(`, 'g'))].filter(m => m.index < def || m.index > src.indexOf('{', def)).map(m => {
        const open = m.index + m[0].length - 1, end = closing(src, open, '(', ')'); return { at: m.index, args: splitArgs(src.slice(open + 1, end)), proto: /[\w*&]\s+$/.test(src.slice(0, m.index).split('\n').pop()) && !/\b(return|else)\s+$/.test(src.slice(0, m.index)) };
      }).filter(c => !c.proto));
      return callsTo.get(fn);
    }
    function origins(e, at, depth = 0) {
      const s = shadow.find(x => x.name === e.trim() && at > x.from && at < x.to); if (!s) return [{ e, at }];
      const c = depth > 5 || changed.has(s.name) && new RegExp(`\\b${s.name}\\s*(?:[-+*/|&]?=(?!=)|\\+\\+)`).test(src.slice(s.from, s.to)) ? [] : callers(s.fn, s.def).filter(x => x.args[s.index] !== undefined && !(x.at > s.from && x.at < s.to));
      return c.length ? c.flatMap(x => origins(x.args[s.index], x.at, depth + 1)) : [{ e, at }];
    }

    /* Turns an expression into pin numbers. Returns null when only running the code could tell. */
    function resolve(e, at, depth = 0) {
      e = e.trim().replace(/^\(\s*(?:gpio_num_t|int|uint8_t|byte)\s*\)\s*/, ''); if (depth > 12 || !e) return null;
      while (e[0] === '(' && closing(e, 0, '(', ')') === e.length - 1) e = e.slice(1, -1).trim();
      let m;
      if (/^\d+[uUlL]*$/.test(e)) return [parseInt(e, 10)];
      if (/^0x[\da-f]+$/i.test(e)) return [parseInt(e, 16)];
      if (shadow.some(s => s.name === e && at > s.from && at < s.to)) return null;
      const loop = loops.filter(l => l.name === e && at > l.from && at < l.to).pop();
      if (loop && loop.each) { const r = (arrays.get(loop.each) || ['']).map(x => resolve(x, loop.from, depth + 1)); return r.some(x => !x) ? null : r.flat(); }
      if (loop) { const a = resolve(loop.a, loop.from, depth + 1), b = resolve(loop.b, loop.from, depth + 1); if (!a || !b || a.length > 1 || b.length > 1) return null; const end = b[0] - (loop.op === '<' ? 1 : 0); return end - a[0] > 100 ? null : Array.from({ length: Math.max(0, end - a[0] + 1) }, (_, i) => a[0] + i); }
      if (changed.has(e)) return null;
      if (names.has(e)) return resolve(names.get(e), at, depth + 1);
      if ((m = /^A(\d+)$/.exec(e))) return avr ? [board.analogBase + +m[1]] : ({ A0: [36], A3: [39], A4: [32], A5: [33], A6: [34], A7: [35] })[e] || null;
      if ((m = /^GPIO_NUM_(\d+)$/.exec(e))) return [+m[1]];
      if (e === 'LED_BUILTIN') return [board.led];
      if (e in board.i2c) return [board.i2c[e]]; if (e in board.spi) return [board.spi[e]];
      if ((m = /^sizeof\s*\(\s*(\w+)\s*\)\s*\/\s*sizeof\s*\(/.exec(e)) && arrays.has(m[1])) return [arrays.get(m[1]).length];
      if ((m = /^digitalPinToInterrupt\s*\(([\s\S]*)\)$/.exec(e))) return resolve(m[1], at, depth + 1);
      if ((m = /^(\w+)\s*\[([\s\S]+)\]$/.exec(e)) && arrays.has(m[1])) {
        const all = arrays.get(m[1]), ix = resolve(m[2], at, depth + 1), pick = ix ? ix.map(i => all[i]).filter(x => x !== undefined) : all;
        const r = pick.map(x => resolve(x, at, depth + 1)); return r.some(x => !x) ? null : r.flat();
      }
      if ((m = /^(.+?)\s*([+-])\s*([^+-]+)$/.exec(e))) { const a = resolve(m[1], at, depth + 1), b = resolve(m[3], at, depth + 1); if (a && b && b.length === 1) return a.map(x => m[2] === '+' ? x + b[0] : x - b[0]); if (a && b && a.length === 1 && m[2] === '+') return b.map(x => x + a[0]); }
      return null;
    }

    /* 2. Every place the sketch uses a pin */
    const uses = [], unknown = [], features = {};
    const feat = (n, at) => { features[n] = features[n] || lineAt(at); };
    function use(expr, role, at, extra = {}) {
      for (const o of origins(expr, at)) useOne(o.e, role, o.at, lineAt(at), extra);
    }
    function useOne(expr, role, at, line, extra) {
      let r = resolve(expr, at); const name = /^[A-Za-z_]\w*$/.test(expr.trim()) && !/^A\d+$/.test(expr.trim()) ? expr.trim() : (/^(\w+)\s*\[/.exec(expr.trim()) || [])[1] || '';
      if (!r) { if (!unknown.some(u => u.line === line && u.expr === expr.trim())) unknown.push({ line, expr: expr.trim(), role }); return; }
      if (role === 'analogRead' && avr) r = r.map(p => p < board.analog.length ? board.analogBase + p : p); // analogRead(0) means A0
      r.forEach(pin => uses.push({ pin, role, line, name, ...extra }));
    }
    const objects = new Map(); // variable -> library class
    for (const m of src.matchAll(/^[ \t]*(?:static\s+)?(Servo|SoftwareSerial|IRrecv|HardwareSerial|Adafruit_SSD1306|LiquidCrystal_I2C|LiquidCrystal|DHT|NewPing|Adafruit_NeoPixel|Stepper|AccelStepper|Ultrasonic|OneWire|MFRC522|HCSR04)\s+([^;{}]+);/gm)) {
      const cls = m[1], at = m.index + m[0].indexOf(cls);
      for (const d of splitArgs(m[2])) {
        const q = /^(\w+)\s*(?:\[[^\]]*\]\s*)?(?:\(([\s\S]*)\))?$/.exec(d); if (!q) continue; objects.set(q[1], cls); const a = q[2] !== undefined ? splitArgs(q[2]) : [];
        const each = (ix, role) => ix.forEach(i => a[i] && use(a[i], role, at, { via: cls }));
        if (cls === 'SoftwareSerial') { each([0], 'softRx'); each([1], 'output'); }
        else if (cls === 'NewPing' || cls === 'Ultrasonic') { each([0], 'output'); each([1], 'input'); }
        else if (cls === 'LiquidCrystal') each(a.map((_, i) => i), 'output');
        else if (cls === 'DHT' || cls === 'OneWire') each([0], 'both');
        else if (cls === 'IRrecv') { each([0], 'input'); feat('ir', at); }
        else if (cls === 'Adafruit_NeoPixel') each([1], 'output');
        else if (cls === 'Stepper') each([1, 2, 3, 4], 'output'); else if (cls === 'AccelStepper') each(a.slice(1).map((_, i) => i + 1).slice(0, 4), 'output');
        else if (cls === 'MFRC522') { each([0, 1], 'output'); feat('spi', at); }
        else if (cls === 'LiquidCrystal_I2C') feat('i2c', at);
      }
    }
    for (const m of src.matchAll(CALLS)) {
      const f = m[1], open = m.index + m[0].length - 1, a = splitArgs(src.slice(open + 1, closing(src, open, '(', ')'))), at = m.index;
      const line = src.slice(starts[lineAt(at) - 1], at); if (/^\s*#define\s+$/.test(line)) continue;
      if (/^\s*(?:static\s+|inline\s+)*(void|int|bool|float|long|uint\w+_t|unsigned|byte|double)\s+$/.test(line)) continue; // a definition, not a call
      if (f === 'pinMode' && a.length === 2) use(a[0], 'mode', at, { mode: a[1] });
      else if (f === 'digitalWrite' && a[0]) use(a[0], 'digitalWrite', at); else if (f === 'digitalRead' && a[0]) use(a[0], 'digitalRead', at);
      else if (f === 'analogWrite' && a[0]) use(a[0], 'pwm', at); else if (f === 'analogRead' && a[0]) use(a[0], 'analogRead', at);
      else if (f === 'analogReadMilliVolts' && a[0]) use(a[0], 'analogRead', at);
      else if (f === 'tone' && a[0]) { use(a[0], 'output', at, { via: 'tone()' }); feat('tone', at); }
      else if (f === 'pulseIn' && a[0]) use(a[0], 'input', at, { via: 'pulseIn()' });
      else if (f === 'shiftOut') a.slice(0, 2).forEach(x => use(x, 'output', at, { via: 'shiftOut()' }));
      else if (f === 'ledcAttachPin' || f === 'ledcAttach' || f === 'ledcAttachChannel') use(a[0] || '', 'pwm', at, { via: f + '()' });
      else if (f === 'dacWrite' && a[0]) use(a[0], 'dac', at); else if (f === 'touchRead' && a[0]) use(a[0], 'touch', at);
      else if (f === 'attachInterrupt' && a[0]) {
        if (avr && !/digitalPinToInterrupt/.test(a[0])) { const r = resolve(a[0], at); if (r) r.forEach(n => { const pin = (boardId === 'mega' ? [2, 3, 21, 20, 19, 18] : [2, 3])[n]; if (pin === undefined) uses.push({ pin: n, role: 'interrupt', line: lineAt(at), name: '', number: true }); else uses.push({ pin, role: 'interrupt', line: lineAt(at), name: '' }); }); else use(a[0], 'interrupt', at); }
        else use(a[0], 'interrupt', at);
      }
    }
    for (const m of src.matchAll(/\b(\w+)(?:\s*\[[^\]]*\])?\s*\.\s*(attach|begin|init|setPins)\s*\(/g)) {
      const [, o, f] = m, at = m.index, open = at + m[0].length - 1, a = splitArgs(src.slice(open + 1, closing(src, open, '(', ')'))), cls = objects.get(o);
      if (cls === 'Servo' && f === 'attach') { use(a[0] || '', 'output', at, { via: 'Servo' }); feat('servo', at); }
      else if (o === 'Wire' && f === 'begin') { if (!avr && a.length >= 2) { use(a[0], 'i2c', at, { via: 'Wire' }); use(a[1], 'i2c', at, { via: 'Wire' }); features.i2cCustom = true; } feat('i2c', at); }
      else if (o === 'SPI' && f === 'begin') { if (!avr && a.length >= 3) { a.slice(0, 3).forEach((x, i) => use(x, i === 1 ? 'input' : 'output', at, { via: 'SPI' })); features.spiCustom = true; } feat('spi', at); }
      else if (o === 'SD' && f === 'begin') { feat('spi', at); if (a[0]) use(a[0], 'output', at, { via: 'SD card' }); }
      else if (o === 'IrReceiver' && f === 'begin') { use(a[0], 'input', at, { via: 'IRremote' }); feat('ir', at); }
      else if (o === 'WiFi' && f === 'begin') feat('wifi', at);
      else if (/^Serial\d?$/.test(o) && f === 'begin') { if (!avr && a.length >= 4) { use(a[2], 'input', at, { via: o }); use(a[3], 'output', at, { via: o }); } else feat(o, at); }
    }
    for (const m of src.matchAll(/\bWiFi\s*\.\s*(softAP|mode)\s*\(/g)) feat('wifi', m.index);
    for (const m of src.matchAll(/\besp_now_init\s*\(/g)) feat('wifi', m.index);
    if (/Adafruit_SSD1306/.test(src) && /&\s*Wire/.test(src)) feat('i2c', src.search(/&\s*Wire/));

    /* 3. Pins taken by a bus */
    const bus = new Map(); const take = (pin, label, line) => bus.set(pin, { label, line });
    if (features.i2c && !features.i2cCustom) Object.entries(board.i2c).forEach(([k, p]) => take(p, 'I2C ' + k, features.i2c));
    if (features.spi && !features.spiCustom) Object.entries(board.spi).forEach(([k, p]) => k !== 'SS' && take(p, 'SPI ' + k, features.spi));
    for (const [n, [rx, tx]] of Object.entries(board.serial)) if (features[n]) { take(rx, n + ' RX', features[n]); take(tx, n + ' TX', features[n]); }

    /* 4. Rules */
    const used = [...new Set(uses.map(u => u.pin))].sort((a, b) => a - b), taken = new Set([...used, ...bus.keys()]);
    const free = need => board.prefer.filter(p => !taken.has(p) && (!need || need.includes(p)) && !(board.strapping && board.strapping[p]));
    const suggest = need => { const f = free(need).slice(0, 4).map(board.label); return f.length ? `Free pins that work: ${f.join(', ')}.` : 'No free pin can do this job, so something else has to move.'; };
    const found = []; const add = (level, rule, pin, line, title, why, fix) => { if (!found.some(f => f.rule === rule && f.pin === pin)) found.push({ level, rule, pin, line, title, why, fix }); };
    const OUT = ['digitalWrite', 'pwm', 'output', 'dac', 'both'];
    const L = board.label;
    const wifi = features.wifi;
    for (const pin of used) {
      const u = uses.filter(x => x.pin === pin), roles = r => u.find(x => r.includes(x.role)), line = u[0].line, modes = u.filter(x => x.role === 'mode');
      const outMode = modes.find(x => /^OUTPUT/.test(x.mode)), out = roles(OUT) || outMode, first = x => (x || u[0]).line;
      const bad = u.find(x => x.number); if (bad) { add('error', 'interrupt', pin, bad.line, `Interrupt number ${pin} does not exist on ${board.name}`, 'attachInterrupt() was given an interrupt number that this board does not have.', 'Use attachInterrupt(digitalPinToInterrupt(pin), ...) with a pin that supports interrupts.'); continue; }
      if (board.flash && board.flash.includes(pin)) { add('error', 'flash', pin, line, `${L(pin)} is wired to the flash chip`, 'GPIO6 to GPIO11 connect the ESP32 to its own program memory. Using one crashes the board.', suggest()); continue; }
      if (!board.pins.includes(pin)) { add('error', 'missing', pin, line, `There is no pin ${L(pin)} on ${board.name}`, 'The sketch compiles, but nothing happens on that pin.', suggest()); continue; }
      if (board.noDigital.includes(pin)) { const x = u.find(y => y.role !== 'analogRead'); if (x) add('error', 'analog-only', pin, x.line, `${L(pin)} only works with analogRead()`, 'On the Nano, A6 and A7 have no digital circuit, so they cannot switch, or read HIGH and LOW.', suggest()); }
      if (board.inputOnly && board.inputOnly.includes(pin)) {
        if (out) add('error', 'input-only', pin, first(out), `${L(pin)} cannot be an output`, 'GPIO34, 35, 36 and 39 are inputs only.', suggest());
        const pu = modes.find(x => /PULLUP|PULLDOWN/.test(x.mode)); if (pu) add('error', 'no-pullup', pin, pu.line, `${L(pin)} has no internal pull-up`, `${pu.mode} does nothing on this pin, so the reading floats.`, 'Add a 10k resistor, or move it. ' + suggest());
      }
      const pwm = roles(['pwm']); if (pwm && !board.pwm.includes(pin) && !(board.inputOnly || []).includes(pin)) add('error', 'pwm', pin, pwm.line, `${L(pin)} cannot do PWM`, 'analogWrite() on this pin only gives fully on or fully off.', suggest(board.pwm));
      const an = roles(['analogRead']); if (an && !board.analog.includes(pin)) add('error', 'analog', pin, an.line, `${L(pin)} cannot read analogue values`, 'It is not connected to the analogue converter.', suggest(board.analog));
      if (an && wifi && (board.adc2 || []).includes(pin)) add('error', 'adc2-wifi', pin, an.line, `${L(pin)} cannot be read while Wi-Fi is on`, `This pin uses ADC2, which the Wi-Fi radio also needs. Wi-Fi starts on line ${wifi}.`, `Use an ADC1 pin: ${[36, 39, 34, 35, 32, 33].filter(p => !taken.has(p)).map(L).join(', ') || 'all are taken'}.`);
      const it = roles(['interrupt']); if (it && board.interrupts !== 'all' && !board.interrupts.includes(pin)) add('error', 'interrupt', pin, it.line, `${L(pin)} has no external interrupt`, 'attachInterrupt() will never run your function from this pin.', suggest(board.interrupts));
      const dac = roles(['dac']); if (dac && !(board.dac || []).includes(pin)) add('error', 'dac', pin, dac.line, `${L(pin)} has no DAC`, 'dacWrite() only works on GPIO25 and GPIO26.', 'Move it to GPIO25 or GPIO26.');
      const tp = roles(['touch']); if (tp && board.touch && !board.touch.includes(pin)) add('error', 'touch', pin, tp.line, `${L(pin)} is not a touch pin`, 'touchRead() needs one of the ten touch pins.', suggest(board.touch));
      const srx = roles(['softRx']); if (srx && board.softRx && !board.softRx.includes(pin)) add('error', 'soft-rx', pin, srx.line, `SoftwareSerial cannot receive on ${L(pin)}`, 'On the Mega only some pins can receive.', 'Use Serial1, Serial2 or Serial3 instead. They are built in.');
      const nm = [...new Set(u.filter(x => x.name && !arrays.has(x.name)).map(x => x.name))], values = nm.filter(n => names.has(n) && !names.has(names.get(n)));
      if (values.length > 1) { const s = u.find(x => x.name === values[1]); add('error', 'shared', pin, s.line, `${values.join(' and ')} are both on ${L(pin)}`, 'Two names point to the same pin, so the two parts will affect each other.', `Give one of them its own pin. ${suggest()}`); }
      const b = bus.get(pin); if (b && !u.every(x => x.role === 'i2c')) add(/^Serial (RX|TX)/.test(b.label) ? 'warning' : 'error', 'bus', pin, line, `${L(pin)} is also ${b.label}`, /^Serial (RX|TX)/.test(b.label) ? `Serial starts on line ${b.line}. Uploads and Serial Monitor use this pin too, so parts here can block an upload or act randomly.` : `The bus starts on line ${b.line} and needs this pin for itself.`, suggest());
      if (pwm && features.servo && board.servoPwm.includes(pin)) add(boardId === 'mega' ? 'warning' : 'error', 'servo-timer', pin, pwm.line, `PWM on ${L(pin)} stops when a servo is used`, `The Servo library takes over the timer behind this pin (first servo on line ${features.servo}).`, suggest(board.pwm.filter(p => !board.servoPwm.includes(p))));
      if (pwm && features.tone && board.tonePwm.includes(pin)) add('warning', 'tone-timer', pin, pwm.line, `PWM on ${L(pin)} is disturbed by tone()`, `tone() uses the same timer (line ${features.tone}).`, suggest(board.pwm.filter(p => !board.tonePwm.includes(p))));
      if (board.strapping && board.strapping[pin]) add(pin === 12 || pin === 0 ? 'warning' : 'note', 'strapping', pin, line, `${L(pin)} is checked when the ESP32 starts`, board.strapping[pin], `If the board has trouble starting, move it. ${suggest()}`);
      const w = roles(['digitalWrite']);
      if (w && !outMode && !unknown.some(x => x.role === 'mode')) {
        if (modes.length) add('warning', 'mode', pin, w.line, `${L(pin)} is written to but set as ${modes[0].mode}`, avr ? 'Writing to an input only switches its pull-up on or off.' : 'Writing to an input does not drive the pin.', `Use pinMode(${nm[0] || pin}, OUTPUT).`);
        else add('warning', 'mode', pin, w.line, `${L(pin)} is never set as an OUTPUT`, 'Without pinMode() the pin stays an input, so an LED glows faintly and a relay may not switch.', `Add pinMode(${nm[0] || pin}, OUTPUT) in setup().`);
      }
    }
    const rank = { error: 0, warning: 1, note: 2 }; found.sort((a, b) => rank[a.level] - rank[b.level] || a.line - b.line);

    /* 5. The pin table */
    const WORD = { digitalWrite: 'output', digitalRead: 'input', analogRead: 'analogue input', pwm: 'PWM output', output: 'output', input: 'input', both: 'data', interrupt: 'interrupt', softRx: 'serial receive', dac: 'DAC output', touch: 'touch', i2c: 'I2C' };
    const table = [...new Set([...board.pins, ...taken])].sort((a, b) => a - b).map(pin => {
      const u = uses.filter(x => x.pin === pin), b = bus.get(pin), f = found.find(x => x.pin === pin);
      const jobs = new Set(u.map(x => x.role === 'mode' ? (/^OUTPUT/.test(x.mode) ? 'output' : /PULLUP/.test(x.mode) ? 'input with pull-up' : 'input') : WORD[x.role]));
      if (jobs.has('PWM output') || jobs.has('DAC output')) jobs.delete('output'); if (jobs.has('input with pull-up') || jobs.has('analogue input')) jobs.delete('input');
      return { pin, label: board.label(pin), names: [...new Set(u.map(x => x.name).filter(Boolean))], jobs: [...jobs, ...(b ? [b.label] : [])], via: [...new Set(u.map(x => x.via).filter(Boolean))], lines: [...new Set(u.map(x => x.line))], used: u.length > 0 || !!b, level: f ? f.level : null };
    });
    return { board: boardId, boardName: board.name, findings: found, table, unknown, free: free().map(board.label), counts: { error: found.filter(f => f.level === 'error').length, warning: found.filter(f => f.level === 'warning').length, note: found.filter(f => f.level === 'note').length }, usedCount: taken.size, lines: raw.split('\n').length };
  }
  return { check, guessBoard, clean, BOARDS };
});
