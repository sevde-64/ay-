/* Caretta LightLab – Arduino Web Serial bağlantısı
 * Protokol (115200 baud, satır sonu \n):
 *   Arduino → Platform:  LIVE,<iDeniz>,<iKara>,<modelAci>
 *                        DATA,<kod>,<aci>,<duzeyNo>,<tekrar>,<iDeniz>,<iKara>,<yonelim>,<sureMs>
 *                        INFO,<mesaj>
 *   Platform → Arduino:  S,<kod>,<aci>,<duzeyNo>,<tekrar>   (denemeyi başlat)
 *                        H                                  (modeli 0° konuma getir) */
(function (global) {
  'use strict';
  const Serial = { port: null, writer: null, connected: false, onLine: null, onState: null };

  Serial.supported = () => 'serial' in navigator;

  Serial.connect = async function () {
    if (!Serial.supported()) throw new Error('Bu tarayıcı Web Serial desteklemiyor. Google Chrome veya Microsoft Edge kullanın.');
    Serial.port = await navigator.serial.requestPort();
    await Serial.port.open({ baudRate: 115200 });
    const enc = new TextEncoderStream();
    enc.readable.pipeTo(Serial.port.writable);
    Serial.writer = enc.writable.getWriter();
    Serial.connected = true; Serial.onState && Serial.onState(true);
    readLoop();
  };

  async function readLoop() {
    const dec = new TextDecoderStream();
    Serial.port.readable.pipeTo(dec.writable).catch(() => {});
    const reader = dec.readable.getReader();
    let buf = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
          if (line && Serial.onLine) Serial.onLine(line);
        }
      }
    } catch (e) { /* bağlantı koptu */ }
    Serial.connected = false; Serial.onState && Serial.onState(false);
  }

  Serial.send = async function (cmd) {
    if (!Serial.writer) throw new Error('Arduino bağlı değil.');
    await Serial.writer.write(cmd + '\n');
  };

  /** Gelen satırı nesneye çevirir */
  Serial.parse = function (line) {
    const p = line.split(',');
    if (p[0] === 'LIVE' && p.length >= 4) return { type: 'live', iDeniz: +p[1], iKara: +p[2], aci: +p[3] };
    if (p[0] === 'DATA' && p.length >= 9) return {
      type: 'data', kod: p[1], aci: +p[2], duzeyNo: +p[3], tekrar: +p[4],
      iDeniz: +p[5], iKara: +p[6], yonelim: +p[7], sure: +p[8] / 1000
    };
    if (p[0] === 'INFO') return { type: 'info', text: p.slice(1).join(',') };
    return { type: 'raw', text: line };
  };

  global.ArduinoSerial = Serial;
})(window);
