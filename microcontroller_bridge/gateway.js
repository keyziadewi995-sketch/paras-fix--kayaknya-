const { initializeApp } = require('firebase/app');
const { getFirestore, collection, addDoc, serverTimestamp } = require('firebase/firestore');
const fs = require('fs');
const path = require('path');

// 1. Load your Firebase Config from the root
const configPath = path.join(__dirname, '../firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

// 2. Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

/**
 * Function to send data from your Microcontroller (M300 or EG628)
 * @param {string} deviceId - Either 'M300' or 'EG628'
 * @param {object} sensorData - Object containing temperature, humidity, etc.
 */
async function sendSensorData(deviceId, sensorData) {
    try {
        const docRef = await addDoc(collection(db, "sensor_data"), {
            deviceId: deviceId,
            temperature: sensorData.temperature || 0,
            humidity: sensorData.humidity || 0,
            vibration: sensorData.vibration || 0,
            smoke: sensorData.smoke || false,
            smokePpm: sensorData.smokePpm || 0,
            timestamp: serverTimestamp() // Use Server Timestamp for reliability
        });
        console.log(`[${deviceId}] Data sent! Doc ID: ${docRef.id}`);
    } catch (e) {
        console.error("Error adding document: ", e);
    }
}

// EXAMPLE USAGE:
// In VS Code, you can trigger this when your serial port receives data
console.log("--- Monitoring M300 & EG628 Gateway ---");

// Example Simulation (Every 5 seconds)
setInterval(() => {
    const mockM300 = {
        temperature: 25 + Math.random() * 5,
        humidity: 60 + Math.random() * 10,
        vibration: Math.random() * 5,
        smoke: false
    };
    sendSensorData('M300', mockM300);
}, 5000);

setInterval(() => {
    const mockEG628 = {
        temperature: 45 + Math.random() * 10, // Higher temp for different node
        humidity: 30 + Math.random() * 5,
        vibration: 8 + Math.random() * 10,
        smoke: Math.random() > 0.9
    };
    sendSensorData('EG628', mockEG628);
}, 8000);
