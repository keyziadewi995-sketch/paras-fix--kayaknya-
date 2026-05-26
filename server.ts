import { Request, Response } from 'express';
import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import fs from "fs";


// Load Firebase Config
const configPath = path.join(process.cwd(), "firebase-applet-config.json");
const firebaseConfig = JSON.parse(fs.readFileSync(configPath, "utf-8"));

// Initialize Firebase Admin
// Note: In Cloud Run environment, the service account is usually attached automatically
if (!getApps().length) {
  initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const adminDb = getFirestore(firebaseConfig.firestoreDatabaseId);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.get("/api/health", (_req: Request, res: Response) => {
    res.status(200).json({ status: "healthy" });
  });
  app.get("/api/telemetry", async (req: Request, res: Response) => {
    
    try {
      const payload = req.body;
      console.log("📥 Telemetry received from Gateway:", payload);

      // Mapping logic for USR data to PARAS format
      // Expecting fields like: temp, hum, co2, pressure
      const mappedData = {
        roomId: payload.roomId || payload.room || "OK-1", // Default to OK-1
        temperature: parseFloat(payload.temp || payload.temperature || 0),
        humidity: parseFloat(payload.hum || payload.humidity || 0),
        co2: parseFloat(payload.co2 || 400),
        pressure: parseFloat(payload.pressure || payload.dp || 1013),
        vibration: parseFloat(payload.vibration || payload.vib || 0),
        deviceId: payload.deviceId || "GATEWAY-USR-M300",
        timestamp: new Date().toISOString(),
        serverTimestamp: FieldValue.serverTimestamp(),
      };

      // Store in Firestore sensor_data (Latest)
      // Use roomId as Document ID to only keep the most recent state efficiently
      await adminDb.collection("sensor_data").doc(mappedData.roomId).set(mappedData);
      
      // Also store in history (Historical log)
      await adminDb.collection("history").add(mappedData);

      console.log("✅ Data persisted to Firestore");
      res.status(200).json({ status: "success", message: "Data received" });
    } catch (error: any) {
      console.error("❌ Error processing telemetry:", error);
      res.status(500).json({ status: "error", message: error.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`🚀 PARAS.CO Server running on http://localhost:${PORT}`);
    console.log(`📡 Hardware should POST to: /api/telemetry`);
  });
}

startServer().catch(err => {
  console.error("Failed to start server:", err);
});
