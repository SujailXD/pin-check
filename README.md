<h1 align="center">Pin Check</h1>

<p align="center">Paste an Arduino or ESP32 sketch and find wrong or clashing pins before you wire it.</p>

<p align="center">
  <a href="https://github.com/SujailXD"><img alt="Made by SujailXD" src="https://img.shields.io/badge/Made%20by-SujailXD-6e8bff?style=for-the-badge&logo=github&logoColor=white"></a>
</p>

<p align="center">
  <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-no%20dependencies-f7df1e?logo=javascript&logoColor=black">
  <img alt="boards" src="https://img.shields.io/badge/boards-Uno%20%7C%20Nano%20%7C%20Mega%20%7C%20ESP32-00676b">
  <img alt="license MIT" src="https://img.shields.io/badge/license-MIT-1c2230">
</p>

<p align="center"><a href="https://sujailxd.github.io/pin-check/"><img src="media/demo.gif" alt="Pin Check in use" width="760"></a></p>

<p align="center"><b><a href="https://sujailxd.github.io/pin-check/">Open the live tool</a></b> | <b><a href="media/demo.mp4">Watch the video</a></b></p>

## Why

A sketch with a bad pin choice still compiles. Then the motor only runs at full speed, or the sensor stops reading as soon as Wi-Fi connects, and it looks like a wiring fault. Pin Check reads the sketch and tells you about the pin.

## What it finds

| Problem | Boards |
|---|---|
| `analogWrite()` on a pin without PWM | All |
| Two names on the same pin | All |
| A part on a pin that Serial, I2C or SPI is using | All |
| PWM that stops because of the Servo library or is disturbed by `tone()` | Uno, Nano, Mega |
| `attachInterrupt()` on a pin that has no interrupt | Uno, Nano, Mega |
| A6 or A7 used as a digital pin | Nano |
| `analogRead()` on an ADC2 pin while Wi-Fi is on | ESP32 |
| GPIO34, 35, 36 or 39 used as an output or with a pull-up | ESP32 |
| Flash memory pins, and pins that affect starting up | ESP32 |
| `digitalWrite()` without `pinMode(pin, OUTPUT)` | All |

Each result gives the line, the reason and free pins that can do the job.

It follows pin names through `#define`, `const int`, arrays, `for` loops and your own functions, so `drive(LEFT_PIN, 200)` is checked too. When a pin is only known while the sketch runs, such as one stored in a struct, it is listed as not checked.

## Limits

Pin Check reads text. It does not compile the sketch or know what is wired to the board, so "no problems found" is only about pin choices. ESP32 rules are for the classic WROOM-32 module. The S3, C3 and other versions have different pins.

## Run it yourself

Download the repository and open `index.html`. Your sketch stays on your computer.

With [Node.js](https://nodejs.org/) you can check files in a terminal. The command exits with code 1 if there is an error:

```
node cli.js MySketch.ino --board esp32
npm test
```

## Files

| File | Job |
|---|---|
| [`boards.js`](boards.js) | Pin facts for each board. Add a board here. |
| [`engine.js`](engine.js) | Reads the sketch and applies the rules |
| [`app.js`](app.js) | The page |
| [`test/engine.test.js`](test/engine.test.js) | Tests |

## Sources

- [Arduino Uno R3](https://docs.arduino.cc/hardware/uno-rev3/) and [Mega 2560](https://docs.arduino.cc/hardware/mega-2560/)
- [Servo library](https://docs.arduino.cc/libraries/servo/), [`tone()`](https://docs.arduino.cc/language-reference/en/functions/advanced-io/tone/) and [`attachInterrupt()`](https://docs.arduino.cc/language-reference/en/functions/external-interrupts/attachInterrupt/)
- [ESP32 GPIO guide by Espressif](https://docs.espressif.com/projects/esp-idf/en/stable/esp32/api-reference/peripherals/gpio.html)

## More projects by SujailXD

- [MuseBot](https://github.com/nebucoders/MuseBot), a robot museum guide
- [Pseudocode Runner](https://github.com/SujailXD/pseudocode-runner)
- [Loadshedding Planner](https://github.com/SujailXD/loadshedding-planner)

## Author

Made by **[SujailXD](https://github.com/SujailXD)** (Sujail Bin Abdullah).

- Email: [sujail.info@gmail.com](mailto:sujail.info@gmail.com)
- Instagram: [@sujail_abdullah](https://www.instagram.com/sujail_abdullah/)
- GitHub: [@SujailXD](https://github.com/SujailXD)

<a href="https://github.com/SujailXD"><img src="assets/nebucoders-logo.png" alt="NebuCoders" height="28"></a>

## License

[MIT](LICENSE)
