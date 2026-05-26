/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface RoomSensorData {
  deviceId?: string;
  roomId?: string;
  temperature: number;
  humidity: number;
  pressure: number;
  co2: number;
  ph: number;
  rhFresh: number;
  co2Fresh: number;
  tempFresh: number;
  dp: number;
  vibration: number;
  faultAc: boolean;
  activityIndoor: boolean;
  activityOutdoor: boolean;
  timestamp: string;
}

export type UserRole = 'admin' | 'teknisi' | 'pemantau' | null;

export interface MaintenanceReport {
  id: string;
  technicianName: string;
  photo: string;
  checklist: {
    kabelKendor: boolean;
    sensorKotor: boolean;
    bateraiLemah: boolean;
    kerusakanFisik: boolean;
  };
  notes: string;
  timestamp: string;
}

export interface SystemLog {
  id: string;
  type: 'danger' | 'safe' | 'info';
  message: string;
  timestamp: string;
}

export interface Thresholds {
  tempMin: number;
  tempMax: number;
  humidityMin: number;
  humidityMax: number;
  co2Max: number;
  rhFreshMin: number;
  rhFreshMax: number;
  co2FreshMax: number;
  tempFreshMax: number;
  dpMin: number;
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  tempMin: 17,
  tempMax: 24,
  humidityMin: 30,
  humidityMax: 70,
  co2Max: 700,
  rhFreshMin: 30,
  rhFreshMax: 90,
  co2FreshMax: 800,
  tempFreshMax: 28,
  dpMin: 2.5
};
