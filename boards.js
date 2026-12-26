/* Pin facts for each board. Sources are listed in README.md. */
(function (root, b) { if (typeof module === 'object' && module.exports) module.exports = b; else root.BOARDS = b; })(typeof self !== 'undefined' ? self : this, (() => {
  const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
  const avrName = (first, n) => p => p >= first && p < first + n ? 'A' + (p - first) : 'D' + p;
  const uno = {
    family: 'avr', analogBase: 14, name: 'Arduino Uno', led: 13, pins: range(0, 19), pwm: [3, 5, 6, 9, 10, 11], interrupts: [2, 3], analog: range(14, 19), noDigital: [],
    i2c: { SDA: 18, SCL: 19 }, spi: { SS: 10, MOSI: 11, MISO: 12, SCK: 13 }, serial: { Serial: [0, 1] },
    servoPwm: [9, 10], tonePwm: [3, 11], label: avrName(14, 6), prefer: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17],
  };
  return {
    uno,
    nano: { ...uno, name: 'Arduino Nano', pins: range(0, 21), analog: range(14, 21), noDigital: [20, 21], label: avrName(14, 8) },
    mega: {
      family: 'avr', analogBase: 54, name: 'Arduino Mega 2560', led: 13, pins: range(0, 69), pwm: [...range(2, 13), 44, 45, 46], interrupts: [2, 3, 18, 19, 20, 21], analog: range(54, 69), noDigital: [],
      i2c: { SDA: 20, SCL: 21 }, spi: { SS: 53, MOSI: 51, MISO: 50, SCK: 52 }, serial: { Serial: [0, 1], Serial1: [19, 18], Serial2: [17, 16], Serial3: [15, 14] },
      servoPwm: [44, 45, 46], tonePwm: [9, 10], softRx: [...range(10, 15), ...range(50, 53), ...range(62, 69)], label: avrName(54, 16), prefer: [...range(22, 49), ...range(2, 12)],
    },
    esp32: {
      family: 'esp32', name: 'ESP32 DevKit (WROOM-32)', led: 2, pins: [...range(0, 19), 21, 22, 23, 25, 26, 27, ...range(32, 36), 39],
      pwm: [...range(0, 5), ...range(12, 19), 21, 22, 23, 25, 26, 27, 32, 33], interrupts: 'all', analog: [0, 2, 4, 12, 13, 14, 15, 25, 26, 27, 32, 33, 34, 35, 36, 39], noDigital: [],
      adc2: [0, 2, 4, 12, 13, 14, 15, 25, 26, 27], inputOnly: [34, 35, 36, 39], flash: range(6, 11), dac: [25, 26], touch: [0, 2, 4, 12, 13, 14, 15, 27, 32, 33],
      strapping: { 0: 'If it is low at power-on, the board waits for an upload and your program does not start.', 2: 'If it is held high while you upload, the upload can fail.', 5: 'It is read at power-on and also sends out a short signal then.', 12: 'If it is high at power-on, the board picks the wrong flash voltage and does not start.', 15: 'It is read at power-on and also sends out a short signal then.' },
      i2c: { SDA: 21, SCL: 22 }, spi: { SS: 5, MOSI: 23, MISO: 19, SCK: 18 }, serial: { Serial: [3, 1], Serial2: [16, 17] },
      servoPwm: [], tonePwm: [], label: p => 'GPIO' + p, prefer: [25, 26, 27, 32, 33, 13, 14, 16, 17, 18, 19, 21, 22, 23, 4],
    },
  };
})());
