/* Example sketches. Every one has real mistakes in it except the last. The tests check what is found in each. */
(function (root, list) { if (typeof module === 'object' && module.exports) module.exports = list; else root.EXAMPLES = list; })(typeof self !== 'undefined' ? self : this, [
  { name: 'Robot car on an Uno', board: 'uno', rules: ['pwm', 'servo-timer', 'shared', 'bus'], code:
`#include <Servo.h>

const int LEFT_SPEED  = 9;    // motor driver ENA
const int RIGHT_SPEED = 4;    // motor driver ENB
const int TRIG        = 7;
const int ECHO        = 8;
const int BUZZER      = 8;
const int HEADLIGHT   = 1;
Servo neck;

void setup() {
  Serial.begin(9600);
  pinMode(LEFT_SPEED, OUTPUT);
  pinMode(RIGHT_SPEED, OUTPUT);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(BUZZER, OUTPUT);
  pinMode(HEADLIGHT, OUTPUT);
  neck.attach(6);
}

void drive(int speed) {
  analogWrite(LEFT_SPEED, speed);
  analogWrite(RIGHT_SPEED, speed);
}

void loop() {
  digitalWrite(TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG, LOW);
  long time = pulseIn(ECHO, HIGH, 30000);
  bool close = time > 0 && time < 1200;
  digitalWrite(BUZZER, close);
  digitalWrite(HEADLIGHT, close);
  drive(close ? 0 : 180);
}
` },
  { name: 'Plant monitor on an ESP32', board: 'esp32', rules: ['adc2-wifi', 'input-only', 'no-pullup', 'strapping'], code:
`#include <WiFi.h>

#define SOIL_PIN   25   // soil moisture sensor
#define LIGHT_PIN  34   // light sensor
#define PUMP_PIN   35   // relay for the pump
#define BUTTON_PIN 39
#define LED_PIN    12

void setup() {
  Serial.begin(115200);
  pinMode(PUMP_PIN, OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
  WiFi.begin("my-network", "my-password");
}

void loop() {
  int soil = analogRead(SOIL_PIN);
  int light = analogRead(LIGHT_PIN);
  bool dry = soil > 2600 && light > 500;
  digitalWrite(PUMP_PIN, dry || digitalRead(BUTTON_PIN) == LOW);
  digitalWrite(LED_PIN, dry);
  delay(1000);
}
` },
  { name: 'Weather display on a Nano', board: 'nano', rules: ['bus', 'interrupt', 'analog-only'], code:
`#include <Wire.h>
#include <LiquidCrystal_I2C.h>

LiquidCrystal_I2C lcd(0x27, 16, 2);
const byte RAIN_GAUGE = 4;
const byte LIGHT = A4;
const byte ALARM = A7;
volatile int tips = 0;

void countTip() { tips++; }

void setup() {
  lcd.init();
  pinMode(RAIN_GAUGE, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(RAIN_GAUGE), countTip, FALLING);
  pinMode(ALARM, OUTPUT);
}

void loop() {
  lcd.setCursor(0, 0);
  lcd.print(analogRead(LIGHT));
  digitalWrite(ALARM, tips > 20);
  delay(500);
}
` },
  { name: 'Line follower with no mistakes', board: 'uno', rules: [], code:
`const int SENSORS[] = {A0, A1, A2, A3};
const int LEFT_PWM = 5, RIGHT_PWM = 6;
const int LEFT_DIR = 7, RIGHT_DIR = 8;

void motor(int pwmPin, int dirPin, int speed) {
  digitalWrite(dirPin, speed >= 0);
  analogWrite(pwmPin, abs(speed));
}

void setup() {
  for (int i = 0; i < 4; i++) pinMode(SENSORS[i], INPUT);
  for (int p = 5; p <= 8; p++) pinMode(p, OUTPUT);
}

void loop() {
  int left = analogRead(SENSORS[0]) + analogRead(SENSORS[1]);
  int right = analogRead(SENSORS[2]) + analogRead(SENSORS[3]);
  int turn = (left - right) / 8;
  motor(LEFT_PWM, LEFT_DIR, 150 + turn);
  motor(RIGHT_PWM, RIGHT_DIR, 150 - turn);
}
` },
]);
