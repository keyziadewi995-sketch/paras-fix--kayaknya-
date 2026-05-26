# PARAS ECO - Microcontroller Bridge (M300 & EG628)

Panduan ini untuk menghubungkan mikrokontroler Anda ke Dashboard PARAS ECO melalui **VS Code**.

## Persiapan di VS Code
1. Buka folder ini (`/microcontroller_bridge`) di VS Code.
2. Buka terminal di VS Code.
3. Jalankan perintah:
   ```bash
   npm install
   ```

## Cara Menjalankan
Jalankan script gateway untuk mulai mengirim data:
```bash
node gateway.js
```

## Menghubungkan ke Perangkat Fisik (Hardware)
Jika Anda ingin membaca data langsung dari Kabel USB (Serial), tambahkan library `serialport` ke script `gateway.js`:

```javascript
const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline');

// Ganti 'COM3' dengan port mikrokontroler Anda
const port = new SerialPort({ path: 'COM3', baudRate: 9600 });
const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }));

parser.on('data', (data) => {
    console.log('Data Masuk:', data);
    // Parsing data JSON dari mikrokontroler
    const sensorData = JSON.parse(data);
    sendSensorData('M300', sensorData); 
});
```

## Struktur Data yang Diharapkan
Pastikan mikrokontroler Anda mengirimkan data dalam format JSON seperti ini:
```json
{
  "temperature": 25.5,
  "humidity": 60,
  "vibration": 1.2,
  "smoke": false,
  "smokePpm": 150
}
```
