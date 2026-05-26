/*
  MQTT to Dashboard Bridge
  Gunakan script ini untuk meneruskan data dari USR-EG628 atau USR-M300
  ke dashboard PARAS.CO secara real-time.
*/

const mqtt = require('mqtt');
const axios = require('axios');

// KONFIGURASI
const MQTT_BROKER = 'mqtt://broker.hivemq.com'; // Ganti dengan broker Anda
const MQTT_TOPIC = 'paras/ahu/data';
const DASHBOARD_URL = 'http://localhost:3000/api/telemetry'; // Point to our Express API

const client = mqtt.connect(MQTT_BROKER);

client.on('connect', () => {
    console.log('Connected to MQTT Broker:', MQTT_BROKER);
    client.subscribe(MQTT_TOPIC);
});

client.on('message', (topic, message) => {
    try {
        const data = JSON.parse(message.toString());
        console.log('Data diterima dari Gateway:', data);

        // Jika running secara lokal dan dashboard dibuka di browser,
        // Anda bisa menggunakan WebSocket atau post message.
        // Di AI Studio, data diteruskan via API atau 'pushHardwareData' internal.
        
        // Contoh mapping data USR ke format Dashboard:
        const mappedData = {
            roomId: data.roomId || 'OK-1', // ID Ruangan
            temperature: data.temp || data.temperature,
            humidity: data.humidity || data.rh,
            co2: data.co2,
            dp: data.dp || data.pressure,
            timestamp: new Date().toISOString()
        };

        // Kirim ke server dashboard
        axios.post(DASHBOARD_URL, mappedData)
            .then(() => console.log('🚀 Data pushed to PARAS Dashboard'))
            .catch(err => console.error('❌ Upload failed:', err.message));
        
    } catch (e) {
        console.error('Format data tidak valid:', e.message);
    }
});
const { getFirestore, doc, onSnapshot } = require('firebase/firestore');

// Hubungkan pendengar real-time ke status alarm di Firestore
const alarmDocRef = doc(db, "config", "alarmState");

onSnapshot(alarmDocRef, (snapshot) => {
  if (snapshot.exists()) {
    const alarmState = snapshot.data();
    
    if (alarmState.isAlarmActive === false) {
      console.log("📣 [COMMAND] Alarm dimatikan dari HP! Matikan Buzzer Fisik.");
      // Kode hardware Anda untuk mematikan GPIO Relay Buzzer / Mengirim Modbus Command:
      // contoh: writeModbusRegister(40005, 0); // Matikan Buzzer
    } else if (alarmState.isAlarmActive === true) {
      console.log("🚨 [COMMAND] Alarm diaktifkan oleh sistem! Nyalakan Buzzer Fisik.");
      // Kode hardware Anda untuk menghidupkan GPIO Relay Buzzer / Mengirim Modbus Command:
      // contoh: writeModbusRegister(40005, 1); // Hidupkan Buzzer
    }
  }
});
