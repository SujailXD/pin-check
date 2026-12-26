const test = require('node:test'), assert = require('node:assert/strict'), P = require('../engine.js');
const rules = (code, b = 'uno') => P.check(code, b).findings.map(f => `${f.rule}:${f.pin}`).sort();
const setup = b => `void setup() { ${b} }`;
test('PWM only on PWM pins', () => { assert.deepEqual(rules(setup('pinMode(4,OUTPUT); analogWrite(4, 9); pinMode(5,OUTPUT); analogWrite(5,9);')), ['pwm:4']); assert.deepEqual(rules(setup('pinMode(4,OUTPUT); analogWrite(4, 9);'), 'mega'), []); });
test('comments and strings are ignored, line numbers stay right', () => {
  const r = P.check('// analogWrite(4, 1);\n/* analogWrite(7,1);\n*/\nchar *s = "analogWrite(8,1)";\nvoid setup(){ analogWrite(12, 1); }', 'uno');
  assert.deepEqual(r.findings.map(f => [f.pin, f.line]), [[12, 5]]);
});
test('names: #define, const, chained, arithmetic, enum, arrays, loops', () => {
  const pins = c => P.check(c, 'uno').table.filter(t => t.used).map(t => t.pin);
  assert.deepEqual(pins('#define A_PIN 3\nconst int B = A_PIN + 1;\nenum { C = 6, D };\nvoid setup(){pinMode(A_PIN,INPUT);pinMode(B,INPUT);pinMode(C,INPUT);pinMode(D,INPUT);}'), [3, 4, 6, 7]);
  assert.deepEqual(pins('int p[] = {2, 5, A1};\nvoid setup(){for(int i=0;i<3;i++) pinMode(p[i],INPUT);}'), [2, 5, 15]);
  assert.deepEqual(pins('void setup(){for (int i = 4; i <= 6; i++) { pinMode(i, INPUT); } pinMode(LED_BUILTIN, OUTPUT);}'), [4, 5, 6, 13]);
  assert.deepEqual(pins('byte p[] = {2, 9};\nvoid setup(){for (byte x : p) pinMode(x, INPUT);}'), [2, 9]);
});
test('pins are followed through helper functions', () => {
  const r = P.check('const int M = 4;\nvoid go(int pin, int v);\nvoid go(int pin, int v) {\n  analogWrite(pin, v);\n}\nvoid both(int q){ go(q, 1); }\nvoid setup(){ pinMode(M, OUTPUT); both(M); go(5, 2); pinMode(5, OUTPUT); }', 'uno');
  assert.deepEqual(r.unknown, []); assert.deepEqual(r.findings.map(f => [f.rule, f.pin, f.line]), [['pwm', 4, 4]]);
});
test('a pin that changes while running is reported as not checked', () => {
  const r = P.check('int p = 3;\nvoid loop(){ p = p + 1; pinMode(p, OUTPUT); }', 'uno'); assert.equal(r.findings.length, 0); assert.equal(r.unknown[0].expr, 'p');
});
test('analogRead(0) means A0 on AVR boards', () => { assert.deepEqual(rules('void setup(){Serial.begin(9600);} void loop(){ analogRead(0); }'), []); assert.equal(P.check('void loop(){analogRead(0);}', 'mega').table.find(t => t.used).label, 'A0'); });
test('interrupts', () => {
  assert.deepEqual(rules('void setup(){attachInterrupt(digitalPinToInterrupt(4), f, RISING);}'), ['interrupt:4']);
  assert.deepEqual(rules('void setup(){attachInterrupt(digitalPinToInterrupt(2), f, RISING); attachInterrupt(1, f, RISING);}'), []);
  assert.deepEqual(rules('void setup(){attachInterrupt(5, f, RISING);}'), ['interrupt:5']);
  assert.deepEqual(rules('void setup(){attachInterrupt(digitalPinToInterrupt(18), f, RISING);}', 'mega'), []);
});
test('buses', () => {
  assert.deepEqual(rules('void setup(){Wire.begin(); pinMode(A4, INPUT);}'), ['bus:18']);
  assert.deepEqual(rules('void setup(){SPI.begin(); pinMode(13, OUTPUT);}'), ['bus:13']);
  assert.deepEqual(rules('void setup(){Wire.begin(32, 33); pinMode(21, INPUT);}', 'esp32'), []);
});
test('Servo and tone() take timers', () => {
  const c = 'Servo s; void setup(){s.attach(6); pinMode(9,OUTPUT); analogWrite(9,1);}'; assert.deepEqual(rules(c), ['servo-timer:9']); assert.deepEqual(rules(c, 'mega'), []);
  assert.deepEqual(rules('void setup(){tone(8,440); pinMode(3,OUTPUT); analogWrite(3,1);}'), ['tone-timer:3']);
});
test('ESP32: flash, input-only, ADC2 with Wi-Fi, boot pins', () => {
  assert.deepEqual(rules(setup('pinMode(6,OUTPUT);'), 'esp32'), ['flash:6']);
  assert.deepEqual(rules(setup('pinMode(34,OUTPUT);'), 'esp32'), ['input-only:34']);
  assert.deepEqual(rules(setup('analogRead(26);'), 'esp32'), []); assert.deepEqual(rules(setup('WiFi.begin("a"); analogRead(26); analogRead(34);'), 'esp32'), ['adc2-wifi:26']);
  assert.deepEqual(rules(setup('pinMode(12,OUTPUT);'), 'esp32'), ['strapping:12']); assert.deepEqual(rules(setup('pinMode(24,OUTPUT);'), 'esp32'), ['missing:24']);
});
test('pinMode mistakes', () => {
  assert.deepEqual(rules('void loop(){digitalWrite(7,HIGH);}'), ['mode:7']); assert.deepEqual(rules('void loop(){pinMode(7,INPUT);digitalWrite(7,HIGH);}'), ['mode:7']);
});
test('two names on one pin', () => { assert.deepEqual(rules('#define LED 7\n#define FAN 7\nvoid setup(){pinMode(LED,OUTPUT);pinMode(FAN,OUTPUT);}'), ['shared:7']); assert.deepEqual(rules('#define LED 7\n#define LAMP LED\nvoid setup(){pinMode(LED,OUTPUT);pinMode(LAMP,OUTPUT);}'), []); });
test('suggested pins are free and suitable', () => { const f = P.check(setup('pinMode(3,OUTPUT); pinMode(4,OUTPUT); analogWrite(4,1);'), 'uno').findings[0]; assert.match(f.fix, /D5, D6, D9, D10/); });
test('board guess', () => { assert.equal(P.guessBoard('#include <WiFi.h>'), 'esp32'); assert.equal(P.guessBoard('void setup(){Serial1.begin(9);}'), 'mega'); assert.equal(P.guessBoard('int x = A7;'), 'nano'); assert.equal(P.guessBoard(''), 'uno'); });
test('empty and broken text do not crash', () => { for (const c of ['', '((((', 'void setup(){ pinMode(', 'pinMode()', '#define', '"']) for (const b of Object.keys(P.BOARDS)) P.check(c, b); });
test('examples give exactly the expected rules', () => { for (const e of require('../examples.js')) { const r = P.check(e.code, e.board); assert.deepEqual([...new Set(r.findings.map(f => f.rule))].sort(), [...e.rules].sort(), e.name + JSON.stringify(r.findings, null, 1)); assert.deepEqual(r.unknown, [], e.name); assert.equal(P.guessBoard(e.code), e.board, e.name); } });
