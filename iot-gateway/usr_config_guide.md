# Panduan Koneksi USR-EG628 & USR-M300 ke Dashboard PARAS.CO

Perangkat USR-EG628 dan USR-M300 berfungsi sebagai gateway untuk meneruskan data dari sensor AHU ke server ini.

## 1. Konfigurasi Modbus RTU (Sisi Sensor)
Pastikan sensor AHU terhubung ke port RS485 pada USR-Gateway dengan setting berikut:
- **Baudrate**: 9600 (Umumnya)
- **Data Bits**: 8
- **Stop Bits**: 1
- **Parity**: None

## 2. Konfigurasi Cloud / MQTT
Agar dashboard bisa menerima data secara real-time, disarankan menggunakan protokol **MQTT**:

1.  **MQTT Broker**: (Gunakan alamat server tempat dashboard dideploy)
2.  **Port**: 1883
3.  **Client ID**: `PARAS_AHU_01` (Unik untuk setiap gateway)
4.  **Publish Topic**: `paras/ahu/data`
5.  **Subscribe Topic**: `paras/ahu/command`

## 3. Format Data (JSON)
Pastikan gateway dikonfigurasi untuk mengirim data dalam format JSON agar server bisa memprosesnya:

```json
{
  "id": "AHU-UNIT-01",
  "temp": 24.5,
  "humidity": 60,
  "vibration": 0.02,
  "smoke": false,
  "status": "RUNNING",
  "timestamp": "2026-05-11T10:30:00Z"
}
```

## 4. Cara Debugging
- Gunakan software **USR-VCOM** untuk memantau data serial secara virtual.
- Gunakan **MQTT Explorer** untuk memastikan data sudah masuk ke broker sebelum ditampilkan di Dashboard.
