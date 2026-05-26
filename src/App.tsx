import React, { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { 
  Thermometer, Droplets, ShieldAlert, 
  Settings, LayoutDashboard, Database,
  Wrench, Search, Camera,
  LogOut, BarChart3, AlertTriangle, 
  ShieldCheck, Terminal, Copy, Check, X,
  Cpu, Activity as ActivityIcon, RefreshCw,
  Lock, Eye, EyeOff, Usb, Network
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from "recharts";
import { 
  RoomSensorData, DEFAULT_THRESHOLDS, Thresholds, 
  UserRole, SystemLog 
} from "./types";
import { translations, getLanguage, Language } from "./translations";
import { AeroMascot, MascotState } from "./components/Mascot";
import { auth, db, handleFirestoreError, OperationType, testFirebaseConnection } from "./lib/firebase";
import { signInAnonymously } from "firebase/auth";
import { alarmService } from "./services/alarmService";
import { 
  collection, onSnapshot, query, orderBy, limit, doc, setDoc, addDoc, serverTimestamp, getDocs, where
} from "firebase/firestore";

// Initialize Firebase (Managed within ./lib/firebase)

// Error Boundary Component
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean, error: any }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("App Crash:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-bg text-white flex flex-col items-center justify-center p-12 text-center">
          <AlertTriangle className="w-24 h-24 text-danger mb-8" />
          <h1 className="text-4xl font-black mb-4">CRITICAL SYSTEM FAILURE</h1>
          <p className="text-gray-500 mb-8 max-w-lg">The application encountered a fatal error and could not continue.</p>
          <div className="bg-black/50 border border-line p-6 rounded-2xl w-full max-w-2xl text-left overflow-auto">
            <p className="text-danger font-mono text-sm">{this.state.error?.toString()}</p>
          </div>
          <button 
            onClick={() => window.location.reload()}
            className="mt-12 px-8 py-4 bg-primary text-white font-black rounded-xl uppercase tracking-widest"
          >
            Attempt System Reboot
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const ROOMS = [
  { id: 'OK-1', name: 'OK 1' },
  { id: 'OK-2', name: 'OK 2' },
  { id: 'OK-3', name: 'OK 3' },
  { id: 'OK-4', name: 'OK 4' },
  { id: 'OK-5', name: 'OK 5' },
  { id: 'OK-6', name: 'OK 6' },
  { id: 'OK-7', name: 'OK 7' },
  { id: 'OK-8', name: 'OK 8' },
];

const AppContent = () => {
  const [lang] = useState<Language>(getLanguage());
  const t = (key: string, params?: any) => {
    let str = translations[lang][key] || key;
    if (params) {
      Object.keys(params).forEach((k: string) => {
        str = str.replace(`{${k}}`, params[k]);
      });
    }
    return str;
  };

  const [role, setRole] = useState<UserRole>(() => {
    return localStorage.getItem('paras_user_role') as UserRole || null;
  });
  const [authLoading, setAuthLoading] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    return !!localStorage.getItem('paras_user_role');
  });
  const [selectedRoomId, setSelectedRoomId] = useState('OK-1');
  
  // Sensor State
  const [data, setData] = useState<RoomSensorData>({
    temperature: 0,
    humidity: 0,
    pressure: 1013,
    co2: 450,
    ph: 7.0,
    rhFresh: 60,
    co2Fresh: 400,
    tempFresh: 25,
    dp: 5,
    vibration: 0,
    faultAc: false,
    activityIndoor: false,
    activityOutdoor: false,
    deviceId: "INITIALIZING...",
    roomId: "OK-1",
    timestamp: new Date().toISOString()
  });

  const [thresholds, setThresholds] = useState<Thresholds>(DEFAULT_THRESHOLDS);
  const [isSimulationMode, setIsSimulationMode] = useState(true); // Default to TRUE for preview mode
  const [history, setHistory] = useState<RoomSensorData[]>([]);
  const [logs, setLogs] = useState<SystemLog[]>([]);
  
  // UI State
  const [isAlarmActive, setIsAlarmActive] = useState(false);
  const [lastSilencedAt, setLastSilencedAt] = useState<number | null>(null);
  const [showRoleSelector, setShowRoleSelector] = useState(false);
  const [showSetupGuide, setShowSetupGuide] = useState(false);
  const [activeGuideTab, setActiveGuideTab] = useState<'usr-gateway' | 'mcu-bridge'>('usr-gateway');
  const [isCopied, setIsCopied] = useState(false);
  const [firebaseAuthError, setFirebaseAuthError] = useState<string | null>(null);
  const [allRoomsData, setAllRoomsData] = useState<Record<string, RoomSensorData>>({});
  
  // Admin password states
  const [showAdminPasswordPrompt, setShowAdminPasswordPrompt] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  
  // URL of the current app for API info
  const appUrl = typeof window !== "undefined" ? window.location.origin : "";

  // Technician Camera State
  const [scannedImage, setScannedImage] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Push Notification & Service Worker Registration
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js')
        .then((reg) => {
          console.log('✅ Service Worker registered with scope:', reg.scope);
        })
        .catch((err) => {
          console.error('❌ Service Worker registration failed:', err);
        });
    }

    if ("Notification" in window) {
      if (Notification.permission === "default") {
        Notification.requestPermission();
      }
    }
  }, []);

  const sendPushNotification = (title: string, body: string) => {
    alarmService.sendNotification(title, body);
    if ("vibrate" in navigator) {
      navigator.vibrate([300, 100, 300, 100, 300]);
    }
  };

  const handleCameraScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsScanning(true);
      const reader = new FileReader();
      reader.onloadend = async () => {
        setScannedImage(reader.result as string);
        setIsScanning(false);
        addLog('info', `Photo captured: ${file.name}`);
      };
      reader.readAsDataURL(file);
    }
  };

  const triggerCamera = () => {
    fileInputRef.current?.click();
  };

  // Sync Thresholds
  useEffect(() => {
    if (!isLoggedIn) return;
    
    return onSnapshot(doc(db, "config", "thresholds"), (snap) => {
      if (snap.exists()) setThresholds(snap.data() as Thresholds);
    }, (err) => handleFirestoreError(err, OperationType.GET, "config/thresholds"));
  }, [isLoggedIn]);

  // Auth Replacement (Persistent Role Logic with Anonymous Auth)
  useEffect(() => {
    setAuthLoading(true);
    signInAnonymously(auth)
      .then(() => {
        console.log("🔒 Authed anonymously for security compliance");
        setFirebaseAuthError(null);
        testFirebaseConnection();
      })
      .catch(err => {
        console.error("❌ Anonymous auth failed:", err);
        const errMsg = err?.code || err?.message || String(err);
        if (errMsg.includes('admin-restricted-operation')) {
          setFirebaseAuthError('admin-restricted-operation');
        } else {
          setFirebaseAuthError(errMsg);
        }
      })
      .finally(() => {
        const savedRole = localStorage.getItem('paras_user_role');
        if (savedRole) {
          setRole(savedRole as UserRole);
          setIsLoggedIn(true);
        }
        setAuthLoading(false);
      });
  }, []);

  const handleRoleSelection = (selectedRole: UserRole) => {
    if (selectedRole) {
      if (selectedRole === 'admin') {
        setShowAdminPasswordPrompt(true);
        setAdminPasswordInput('');
        setPasswordError(false);
        return;
      }
      setRole(selectedRole);
      localStorage.setItem('paras_user_role', selectedRole);
      setIsLoggedIn(true);
      addLog('info', `Role initialized: ${selectedRole}`);
    } else {
      setRole(null);
      localStorage.removeItem('paras_user_role');
      setIsLoggedIn(false);
    }
    setShowRoleSelector(false);
  };

  const handleVerifyAdminPassword = () => {
    const trimmed = adminPasswordInput.trim();
    if (trimmed === 'admin123' || trimmed === 'PARASECO2026') {
      setRole('admin');
      localStorage.setItem('paras_user_role', 'admin');
      setIsLoggedIn(true);
      addLog('safe', `Admin role verified via secure password.`);
      setShowAdminPasswordPrompt(false);
      setAdminPasswordInput('');
      setPasswordError(false);
      setShowRoleSelector(false);
    } else {
      setPasswordError(true);
      addLog('danger', `Failed secure login attempt to Admin role.`);
    }
  };

  const addLog = useCallback((type: 'info' | 'safe' | 'danger', message: string) => {
    const newLog: SystemLog = {
      id: Math.random().toString(36).substring(2, 11),
      type,
      message,
      timestamp: new Date().toISOString()
    };
    setLogs(prev => [newLog, ...prev].slice(0, 50));
  }, []);

  // Listen to remote alarmState from Firestore (Real-time synchronization across app and hardware)
  useEffect(() => {
    if (!isLoggedIn) return;

    const alarmStateUnsub = onSnapshot(doc(db, "config", "alarmState"), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (data.isAlarmActive !== undefined) {
          setIsAlarmActive(data.isAlarmActive);
        }
        if (data.lastSilencedAt !== undefined) {
          setLastSilencedAt(data.lastSilencedAt);
        }
      }
    }, (err) => handleFirestoreError(err, OperationType.GET, "config/alarmState"));

    return () => alarmStateUnsub();
  }, [isLoggedIn]);

  const silenceActiveAlarm = useCallback((isAuto = false) => {
    const now = Date.now();
    setIsAlarmActive(false);
    setLastSilencedAt(now);
    alarmService.stopAlarm();
    addLog('info', isAuto ? 'Alarm auto-silenced (30s timeout)' : 'Alarm silenced by user');

    // Sync down to Firestore config/alarmState so physical hardware & other devices know it's turned off
    setDoc(doc(db, "config", "alarmState"), {
      isAlarmActive: false,
      lastSilencedAt: now,
      silencedBy: role || 'system',
      updatedAt: now
    }, { merge: true }).catch(err => {
      console.error("❌ Failed to sync alarm silencing to Firestore:", err);
    });
  }, [addLog, role]);

  // Listen to messages from Service Worker (e.g. STOP_ALARM custom push notification actions)
  useEffect(() => {
    if ('serviceWorker' in navigator && navigator.serviceWorker) {
      const handleMessage = (event: any) => {
        if (event.data && event.data.type === 'STOP_ALARM') {
          console.log('📬 Received STOP_ALARM message from Service Worker');
          silenceActiveAlarm(false);
        }
      };

      const handleControllerChange = () => {
        const ctrl = navigator.serviceWorker.controller as any;
        ctrl?.addEventListener?.('message', handleMessage);
      };

      const sw = navigator.serviceWorker as any;
      sw.addEventListener('message', handleMessage);
      sw.addEventListener('controllerchange', handleControllerChange);
      
      const ctrl = navigator.serviceWorker.controller as any;
      ctrl?.addEventListener?.('message', handleMessage);

      return () => {
        sw.removeEventListener('message', handleMessage);
        sw.removeEventListener('controllerchange', handleControllerChange);
        const activeCtrl = navigator.serviceWorker.controller as any;
        activeCtrl?.removeEventListener?.('message', handleMessage);
      };
    }
  }, [silenceActiveAlarm]);

  // Global Anomaly Detection across all rooms
  const globalAnomalies = useMemo(() => {
    return Object.entries(allRoomsData).map(([roomId, rData]) => {
      const list: string[] = [];
      if (rData.temperature > thresholds.tempMax) list.push("TEMPERATURE_HIGH");
      if (rData.temperature < thresholds.tempMin) list.push("TEMPERATURE_LOW");
      if (rData.humidity > thresholds.humidityMax) list.push("HUMIDITY_HIGH");
      if (rData.humidity < thresholds.humidityMin) list.push("HUMIDITY_LOW");
      if (rData.co2 > thresholds.co2Max) list.push("CO2_CRITICAL");
      if (rData.vibration > 12) list.push("EXCESSIVE_VIBRATION");
      if (rData.faultAc) list.push("HVAC_FAILURE");
      
      const roomName = ROOMS.find(r => r.id === roomId)?.name || roomId;
      const isCritical = rData.co2 > thresholds.co2Max || rData.vibration > 12;
      
      return { roomId, roomName, anomalies: list, isCritical };
    }).filter(item => item.anomalies.length > 0);
  }, [allRoomsData, thresholds]);

  // Current Room Detection Logic (for the UI display)
  const anomalies = useMemo(() => {
    return globalAnomalies.find(a => a.roomId === selectedRoomId)?.anomalies || [];
  }, [globalAnomalies, selectedRoomId]);

  const currentRoomName = useMemo(() => {
    return ROOMS.find(r => r.id === selectedRoomId)?.name || selectedRoomId;
  }, [selectedRoomId]);

  // Alarm Control (Global Scrutiny)
  useEffect(() => {
    const criticalAnomalies = globalAnomalies.filter(a => a.isCritical);
    const hasAnyCritical = criticalAnomalies.length > 0;
    const hasAnyWarning = globalAnomalies.length > 0;
    
    if (hasAnyWarning) {
      const now = Date.now();
      
      // 1. Critical Push Notifications
      if (hasAnyCritical) {
        criticalAnomalies.forEach(a => {
           const logKey = `last_push_${a.roomId}`;
           const lastPush = parseInt(localStorage.getItem(logKey) || '0');
           if (now - lastPush > 60000) { 
             const desc = a.anomalies.map(key => t(key)).join(", ");
             sendPushNotification(`CRITICAL: ${a.roomName}`, `${desc}`);
             localStorage.setItem(logKey, now.toString());
           }
        });
      }

      // 2. In-App Popup (Trigger if ANY critical, persistent across rooms)
      if (hasAnyCritical && !isAlarmActive) {
        // "Matikan" time = 30 minutes (cooldown)
        const canShowPopup = !lastSilencedAt || (now - lastSilencedAt > 30 * 60 * 1000);
        if (canShowPopup) {
          setIsAlarmActive(true);
          // Sync down to Firestore config/alarmState so physical hardware knows to raise physical alarm
          setDoc(doc(db, "config", "alarmState"), {
            isAlarmActive: true,
            updatedAt: now
          }, { merge: true }).catch(err => {
            console.error("❌ Failed to push alarm activation to Firestore:", err);
          });
          criticalAnomalies.forEach(a => {
            addLog('danger', `[${a.roomName}] ALERT: ${a.anomalies.map(k => t(k)).join(", ")}`);
          });
        }
      } else if (!hasAnyCritical && hasAnyWarning) {
        // Warning logs for all rooms
        globalAnomalies.forEach(a => {
          const lastLogTime = parseInt(localStorage.getItem(`last_log_${a.roomId}`) || '0');
          if (now - lastLogTime > 300000) { 
            addLog('danger', `[${a.roomName}] WARNING: ${a.anomalies.map(k => t(k)).join(", ")}`);
            localStorage.setItem(`last_log_${a.roomId}`, now.toString());
          }
        });
      }
    }
  }, [globalAnomalies, isAlarmActive, lastSilencedAt, addLog, t]);

  // Alarm Audio & Auto-Silence Logic
  useEffect(() => {
    if (isAlarmActive) {
      alarmService.startAlarm();
      
      // "Senyap" time = 30 seconds (Auto-silence if not handled)
      const autoSilenceTimer = setTimeout(() => {
        silenceActiveAlarm(true);
      }, 30 * 1000);

      return () => {
        alarmService.stopAlarm();
        clearTimeout(autoSilenceTimer);
      };
    } else {
      alarmService.stopAlarm();
    }
  }, [isAlarmActive, silenceActiveAlarm]);

  // Sensor Data Stream
  useEffect(() => {
    if (!isLoggedIn) return;

    // Global Background Monitor (monitor all latest room data)
    // Removed dependency on selectedRoomId to keep it truly global and stable
    const globalUnsub = onSnapshot(collection(db, "sensor_data"), (snap) => {
       const latestMap: Record<string, RoomSensorData> = {};
       snap.docs.forEach(docSnap => {
          const item = docSnap.data() as RoomSensorData;
          if (item.roomId) {
             latestMap[item.roomId] = item;
          }
       });
       setAllRoomsData(latestMap);
    }, (error) => handleFirestoreError(error, OperationType.LIST, "sensor_data"));
    
    return () => globalUnsub();
  }, [isLoggedIn]); // Only depend on Login status

  // Sensor Data Stream & History
  useEffect(() => {
    if (!isLoggedIn) return;
    
    // Load Initial History
    getDocs(query(
      collection(db, "history"), 
      where("roomId", "==", selectedRoomId),
      orderBy("timestamp", "desc"), 
      limit(30)
    )).then(snap => {
      const hData = snap.docs.map(d => d.data() as RoomSensorData).reverse();
      setHistory(hData);
    });

    if (isSimulationMode) {
      const interval = setInterval(() => {
        // Randomly pick a room to simulate background notifications
        const randomRoom = ROOMS[Math.floor(Math.random() * ROOMS.length)];
        const isCurrentRoom = randomRoom.id === selectedRoomId;

        const next: RoomSensorData = {
          temperature: 18 + Math.random() * 20, 
          humidity: 30 + Math.random() * 60,
          pressure: 1013,
          co2: 300 + Math.random() * 1200, // Range can hit > 800 (critical co2)
          ph: 7.0,
          rhFresh: 60,
          co2Fresh: 400,
          tempFresh: 25,
          dp: 5,
          vibration: Math.random() * 18, // Range can hit > 12 (critical vibration)
          faultAc: Math.random() > 0.95,
          activityIndoor: false,
          activityOutdoor: false,
          deviceId: `SIM-NODE-01`,
          roomId: randomRoom.id,
          timestamp: new Date().toISOString()
        };
        
        if (isCurrentRoom) setData(next);
        
        // Persist to Firestore
        // Update latest state (used for notifications)
        setDoc(doc(db, "sensor_data", randomRoom.id), next);
        
        // Only log to history for current room to keep charts clean, or all for global history
        addDoc(collection(db, "history"), next);
        
        if (isCurrentRoom) {
          setHistory(h => [...h, next].slice(-30));
        }
      }, 5000); 
      return () => clearInterval(interval);
    }
    
    const q = query(
      collection(db, "sensor_data"), 
      where("roomId", "==", selectedRoomId),
      limit(1) 
    );
    
    return onSnapshot(q, (snap) => {
      if (!snap.empty) {
        const latest = snap.docs[0].data() as RoomSensorData;
        setData(latest);
        
        setHistory(h => {
          const lastEntry = h[h.length - 1];
          if (!lastEntry || lastEntry.timestamp !== latest.timestamp) {
            return [...h, latest].slice(-30);
          }
          return h;
        });
      }
    }, (error) => handleFirestoreError(error, OperationType.LIST, "sensor_data_current"));
  }, [isSimulationMode, isLoggedIn, selectedRoomId]);

  const mascotState = useMemo((): MascotState => {
    if (data.co2 > thresholds.co2Max || data.vibration > 12) return "critical";
    if (data.temperature > thresholds.tempMax || data.temperature < thresholds.tempMin) return "warning";
    return "stable";
  }, [data, thresholds]);

  // login function is not utilized since persistent and local role-selection is used.
  
  const logout = () => {
    handleRoleSelection(null as any);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-bg flex items-center justify-center">
        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1, ease: "linear" }} className="w-12 h-12 border-2 border-primary border-t-transparent rounded-full shadow-[0_0_20px_rgba(14,165,233,0.3)]" />
      </div>
    );
  }

  if (showAdminPasswordPrompt) {
    return (
      <div className="min-h-screen bg-bg flex flex-col items-center justify-center p-6 bg-[radial-gradient(circle_at_center,rgba(245,158,11,0.07)_0%,transparent_70%)]">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }} 
          animate={{ opacity: 1, scale: 1 }} 
          className="max-w-md w-full bg-panel border border-amber-500/30 rounded-[2.5rem] p-12 text-center relative overflow-hidden group shadow-[0_0_50px_rgba(245,158,11,0.05)]"
        >
          <div className="absolute top-0 left-0 w-full h-1 bg-linear-to-r from-transparent via-amber-500 to-transparent animate-pulse" />
          
          <div className="w-16 h-16 bg-amber-500/10 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-amber-500/30 rotate-12 group-hover:rotate-0 transition-transform duration-500">
            <Lock className="w-8 h-8 text-amber-500" />
          </div>
          
          <h2 className="text-2xl font-black mb-2 tracking-tighter text-white uppercase">
            {t('enterAdminPassword')}
          </h2>
          <p className="text-gray-500 mb-8 text-[9px] font-bold uppercase tracking-[0.2em]">
            SYSTEM CONTROL ACCESS AUTHORIZATION
          </p>

          <div className="space-y-4 mb-8 text-left">
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={adminPasswordInput}
                onChange={(e) => {
                  setAdminPasswordInput(e.target.value);
                  setPasswordError(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleVerifyAdminPassword();
                  }
                }}
                autoFocus
                placeholder={t('adminPasswordPlaceholder')}
                className={`w-full bg-black/40 border-2 ${passwordError ? 'border-danger focus:border-danger/80' : 'border-line focus:border-amber-500'} rounded-2xl py-4 px-6 pr-14 text-white text-sm font-semibold placeholder:text-gray-600 outline-none transition-all`}
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-5 top-1/2 -translate-y-1/2 p-1.5 text-gray-500 hover:text-white transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4 animate-pulse" />}
              </button>
            </div>

            {passwordError && (
              <motion.div 
                initial={{ opacity: 0, y: -5 }} 
                animate={{ opacity: 1, y: 0 }}
                className="text-danger text-[10px] uppercase font-black tracking-wider flex items-center gap-1.5 px-2 animate-bounce"
              >
                <ShieldAlert className="w-4 h-4" />
                {t('wrongPassword')}
              </motion.div>
            )}

            <div className="bg-amber-500/5 border border-amber-500/10 rounded-2xl p-4 text-[10px] text-gray-400 font-medium leading-relaxed">
              <span className="text-amber-500 font-bold uppercase tracking-wider block mb-1">🔐 Security Notice:</span>
             
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <button
              onClick={handleVerifyAdminPassword}
              className="w-full py-4 bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-black font-black uppercase text-[10px] tracking-widest rounded-2xl transition-all shadow-lg shadow-amber-500/20 cursor-pointer"
            >
              {t('submitPassword')}
            </button>
            
            <button
              onClick={() => {
                setShowAdminPasswordPrompt(false);
                setAdminPasswordInput('');
                setPasswordError(false);
              }}
              className="w-full py-4 bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white font-black uppercase text-[10px] tracking-widest rounded-2xl border border-line transition-all cursor-pointer"
            >
              {t('backCode')}
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  if (!isLoggedIn) {
    const roles: { id: UserRole; title: string; desc: string; icon: any; color: string }[] = [
      { id: 'pemantau', title: 'Pemantau', desc: 'Real-time dashboard and telemetry overview.', icon: LayoutDashboard, color: 'text-primary' },
      { id: 'admin', title: 'Admin', desc: 'Manage thresholds, configurations, and system logs.', icon: ShieldCheck, color: 'text-amber-500' },
      { id: 'teknisi', title: 'Teknisi', desc: 'Hardware calibration and camera-assisted maintenance.', icon: Wrench, color: 'text-emerald-500' }
    ];

    return (
      <div className="min-h-screen bg-bg flex flex-col items-center justify-center p-6 bg-[radial-gradient(circle_at_center,rgba(14,165,233,0.1)_0%,transparent_70%)]">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-xl w-full bg-panel border border-line rounded-[2.5rem] p-12 text-center relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-full h-1 bg-linear-to-r from-transparent via-primary to-transparent" />
          
          <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mx-auto mb-6 border border-primary/20 rotate-12 group-hover:rotate-0 transition-transform duration-500">
            <Cpu className="w-8 h-8 text-primary" />
          </div>
          
          <h1 className="text-4xl font-black mb-2 tracking-tighter text-white">PARAS<span className="text-primary italic">.ECO</span></h1>
          <p className="text-gray-500 mb-12 text-[10px] font-medium uppercase tracking-[0.3em]">{t('systemDesc')}</p>
          
          {firebaseAuthError && (
            <div className="mb-8 p-5 bg-amber-500/10 border border-amber-500/30 rounded-2xl text-left flex gap-4 relative overflow-hidden">
              

              <div className="space-y-1.5">
                <h4 className="text-sm font-black text-white uppercase tracking-wider">

                </h4>
                <p className="text-[11px] text-gray-300 leading-relaxed font-medium">
                  {firebaseAuthError === 'admin-restricted-operation' ? (
                    <>
                
                    
                      <br /><br />
                      
                    </>
                  ) : (
                    <>Gagal melakukan autentikasi otomatis: <code className="text-amber-400 bg-black/30 px-1 py-0.5 rounded">{firebaseAuthError}</code>. Pastikan konfigurasi Firebase sudah benar.</>
                  )}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 mb-8">
            <div className="relative mb-4">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-line"></div></div>
              <div className="relative flex justify-center text-[9px] uppercase font-black px-4"><span className="bg-panel px-2 text-gray-400">Pilih Mode Operasional</span></div>
            </div>

            {roles.map((r) => (
              <button 
                key={r.id}
                onClick={() => handleRoleSelection(r.id)}
                className="flex items-center gap-6 p-6 bg-white/5 border border-line rounded-2xl text-left hover:bg-white/10 hover:border-primary/50 transition-all group/role"
              >
                <div className={`w-14 h-14 rounded-xl bg-black/40 flex items-center justify-center border border-line group-hover/role:border-current transition-colors ${r.color}`}>
                  <r.icon className="w-7 h-7" />
                </div>
                <div className="flex-1">
                  <h3 className="text-sm font-black text-white uppercase tracking-widest mb-1 group-hover/role:text-primary transition-colors">{r.title}</h3>
                  <p className="text-[10px] text-gray-500 font-medium leading-relaxed">{r.desc}</p>
                </div>
              </button>
            ))}
          </div>

          <p className="text-[9px] text-gray-600 uppercase font-black tracking-widest mt-4">
            * Pilihan ini hanya dilakukan satu kali saat instalasi
          </p>
        </motion.div>
      </div>
    );
  }

  if (!role && showRoleSelector) {
    return (
      <div className="min-h-screen bg-bg flex flex-col items-center justify-center p-6">
        <div className="max-w-5xl w-full">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <h2 className="text-4xl font-black mb-16 tracking-tighter text-center uppercase italic flex items-center justify-center gap-4">
               <ShieldCheck className="w-10 h-10 text-primary" /> {t('accessProtocol')}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <RoleCard icon={<ShieldCheck className="w-10 h-10 text-primary" />} title={t('coreAdmin')} desc={t('coreAdminDesc')} onClick={() => handleRoleSelection('admin')} />
              <RoleCard icon={<Wrench className="w-10 h-10 text-accent" />} title={t('fieldTech')} desc={t('fieldTechDesc')} onClick={() => handleRoleSelection('teknisi')} />
              <RoleCard icon={<LayoutDashboard className="w-10 h-10 text-emerald-400" />} title={t('observer')} desc={t('observerDesc')} onClick={() => handleRoleSelection('pemantau')} />
            </div>
          </motion.div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg text-white">
      {/* Alert Overlay */}
      <AnimatePresence>
        {isAlarmActive && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-100 bg-danger/20 backdrop-blur-md flex items-center justify-center p-6">
            <motion.div layout initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="max-w-lg w-full bg-danger border border-danger/50 rounded-3xl p-12 text-center shadow-2xl relative overflow-hidden">
               <div className="absolute inset-0 bg-[repeating-linear-gradient(45deg,transparent,transparent_20px,rgba(0,0,0,0.1)_20px,rgba(0,0,0,0.1)_40px)]" />
               <AlertTriangle className="w-24 h-24 text-white mx-auto mb-8 animate-pulse relative z-10" />
               <div className="space-y-6 mb-12 relative z-10 max-h-[50vh] overflow-y-auto no-scrollbar">
                 {globalAnomalies.filter(ga => ga.isCritical).map(ga => (
                   <div key={ga.roomId} className="bg-black/20 p-4 rounded-2xl border border-white/10">
                     <h3 className="text-2xl font-black text-white italic uppercase tracking-tighter mb-2">{ga.roomName}</h3>
                     <div className="space-y-1">
                        {ga.anomalies.map(a => (
                          <div key={a} className="flex items-center justify-center gap-3 text-white/90 font-black text-sm">
                            <AlertTriangle className="w-4 h-4" />
                            {t(a)}
                          </div>
                        ))}
                     </div>
                   </div>
                 ))}
                 {globalAnomalies.filter(ga => ga.isCritical).length === 0 && (
                   <p className="text-white/80 font-bold">{t('emergencyDetected')}</p>
                 )}
               </div>
               <button 
                 onClick={() => silenceActiveAlarm(false)}
                 className="w-full py-5 bg-white text-danger font-black rounded-2xl uppercase tracking-widest hover:bg-gray-100 transition-all relative z-10"
               >
                 {t('silenceAlarm')}
               </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <header className="sticky top-0 z-60 px-8 py-5 border-b border-line bg-bg/80 backdrop-blur-xl">
        <div className="max-w-400 mx-auto flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div className="p-2 bg-primary/10 rounded-xl border border-primary/20">
              <ActivityIcon className="w-8 h-8 text-primary" />
            </div>
            <div>
              <h1 className="font-black text-2xl tracking-tighter">PARAS<span className="text-primary italic">.ECO</span></h1>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">{t('systemActive', { role: role?.toUpperCase() })}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-6">
            <button onClick={() => setShowSetupGuide(true)} className="flex items-center gap-3 px-4 py-2 bg-white/5 hover:bg-white/10 border border-line rounded-xl text-[10px] font-black uppercase tracking-widest transition-all">
              <Terminal className="w-4 h-4 text-accent" /> {t('setupBridge')}
            </button>
            <div className={`px-4 py-2 rounded-xl text-[10px] font-black tracking-widest border transition-all ${isSimulationMode ? 'bg-accent/10 border-accent text-accent' : 'bg-emerald-500/10 border-emerald-500 text-emerald-500'}`}>
              <div className="flex items-center gap-2">
                <RefreshCw className={`w-3 h-3 ${isSimulationMode ? 'animate-spin' : ''}`} />
                {isSimulationMode ? t('simulation') : t('realTime')}
              </div>
            </div>
            <button onClick={logout} className="p-3 hover:bg-white/5 border border-line rounded-xl transition-all"><LogOut className="w-5 h-5 text-gray-500" /></button>
          </div>
        </div>
      </header>

      {/* Room Selector */}
      <div className="bg-black/20 border-b border-line overflow-x-auto no-scrollbar scroll-smooth">
        <div className="max-w-400 mx-auto flex">
          {ROOMS.map(r => (
            <button 
              key={r.id} 
              onClick={() => setSelectedRoomId(r.id)}
              className={`px-12 py-6 text-xs font-black uppercase tracking-[0.2em] border-r border-line transition-all shrink-0 hover:bg-white/5 relative ${selectedRoomId === r.id ? 'bg-white/5 text-primary' : 'text-gray-500'}`}
            >
              {selectedRoomId === r.id && (
                <motion.div layoutId="room-pill" className="absolute bottom-0 left-0 right-0 h-1 bg-primary" />
              )}
              {r.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-400 mx-auto p-8 space-y-8">
        {firebaseAuthError && (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-4xl p-6 relative flex flex-col md:flex-row items-start md:items-center justify-between gap-6 overflow-hidden">
            <div className="absolute top-0 left-0 h-1 md:h-full w-full md:w-1 bg-amber-500" />
            <div className="flex gap-4">
              <ShieldAlert className="w-8 h-8 text-amber-500 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-black text-sm text-white uppercase tracking-wider mb-1">
                  Firebase Anonymous Sign-In Disabled
                </h4>
                <p className="text-xs text-gray-400 font-medium leading-relaxed">
            
                </p>
              </div>
            </div>
            <button 
              onClick={() => setFirebaseAuthError(null)} 
              className="p-2 sm:p-2.5 hover:bg-white/5 border border-line rounded-xl text-gray-500 hover:text-white transition-all shrink-0 self-end md:self-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Main Hero View */}
          <div className={`lg:col-span-8 p-16 rounded-[3rem] relative overflow-hidden flex flex-col justify-between border border-line transition-all duration-700 ${
            mascotState === 'critical' ? 'bg-danger shadow-[0_0_50px_rgba(239,68,68,0.3)]' : 
            mascotState === 'warning' ? 'bg-accent shadow-[0_0_50px_rgba(245,158,11,0.3)]' : 
            'bg-primary shadow-[0_0_50px_rgba(14,165,233,0.3)]'
          }`}>
             <div className="relative z-10">
                <div className="flex gap-3 mb-10">
                  <span className="px-4 py-1.5 bg-black/20 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-white animate-pulse" /> {t('facilityAudit')}
                  </span>
                  <span className="px-4 py-1.5 bg-white/20 rounded-full text-[10px] font-black uppercase tracking-widest">{data.deviceId}</span>
                </div>
                <h2 className="text-6xl md:text-8xl font-black mb-8 leading-[0.85] tracking-tighter italic uppercase">
                  {anomalies.length > 0 ? (
                    <span className="flex flex-col">
                      <span className="text-sm not-italic opacity-70 tracking-[0.3em] mb-4">{currentRoomName}</span>
                      {t(anomalies[0])}
                    </span>
                  ) : t('operationSecure')}
                </h2>
                <p className="max-w-xl text-lg font-bold text-white/90 leading-snug">
                  {anomalies.length > 0 
                    ? `${t('anomalyAlert')}: ${anomalies.map(a => t(a)).join(", ")}. ${t('aiDescription')}` 
                    : t('aiDescription')}
                </p>
             </div>

             <div className="relative z-10 flex flex-wrap gap-8 mt-16 pt-8 border-t border-white/10 text-white/70">
                <div className="flex-1 min-w-50">
                   <p className="text-[10px] font-black uppercase tracking-widest mb-4 flex items-center gap-2">
                     <Search className="w-3 h-3" /> {t('eventLogs')}
                   </p>
                   <div className="space-y-2">
                      {logs.slice(0, 3).map(log => (
                        <div key={log.id} className="flex items-center gap-3 text-[10px] bg-black/20 px-3 py-2 rounded-lg border border-white/5 overflow-hidden">
                           <div className={`w-1 h-1 rounded-full shrink-0 ${log.type === 'danger' ? 'bg-white animate-pulse' : 'bg-white/40'}`} />
                           <span className="font-bold truncate text-white/90">{log.message}</span>
                           <span className="ml-auto opacity-50 shrink-0 font-mono italic">{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                      ))}
                      {logs.length === 0 && <p className="text-[9px] opacity-40 italic">{t('noData')}</p>}
                   </div>
                </div>
                <div className="flex gap-8">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest mb-1">{t('latency')}</p>
                    <p className="text-2xl font-black text-white italic">42MS</p>
                  </div>
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest mb-1">{t('dataFlow')}</p>
                    <p className="text-2xl font-black text-white italic">1.2KB/S</p>
                  </div>
                  <div className="ml-auto flex items-center gap-4">
                    <div className="text-right">
                      <p className="text-[10px] font-black uppercase tracking-widest mb-1 underline">{t('systemClock')}</p>
                      <p className="text-2xl font-black text-white italic">{new Date(data.timestamp).toLocaleTimeString()}</p>
                    </div>
                  </div>
                </div>
             </div>

             <div className="absolute top-0 right-0 w-200 h-200 bg-white/5 blur-[120px] rounded-full -mr-96 -mt-96 animate-pulse" />
          </div>

          {/* AI Companion & Sensor Cards Column */}
          <div className="lg:col-span-4 flex flex-col gap-8">
            {/* AI Companion Card */}
            <div className="technical-panel p-12 flex flex-col items-center justify-center text-center relative">
              <div className="w-full h-64 mb-8 relative group cursor-pointer" onClick={() => setIsSimulationMode(!isSimulationMode)}>
                 <div className="absolute inset-0 bg-primary/20 blur-[60px] group-hover:bg-primary/40 transition-colors duration-700" />
                 <AeroMascot state={mascotState} className="w-full h-full relative z-10 transform group-hover:scale-110 transition-transform duration-700" />
              </div>
              <h3 className="text-2xl font-black mb-2 uppercase">{t('aeroCoreAi')}</h3>
              <p className="text-xs text-gray-500 font-bold uppercase tracking-[0.3em] mb-6">{mascotState.toUpperCase()} ACTIVE</p>
              
              <div className="w-full">
                <button 
                  onClick={() => setIsSimulationMode(!isSimulationMode)} 
                  className={`w-full py-3.5 rounded-xl text-[10px] font-black uppercase tracking-widest border transition-all ${isSimulationMode ? 'bg-danger text-white border-danger' : 'bg-primary text-white border-primary shadow-lg shadow-primary/20'}`}
                >
                  {isSimulationMode ? t('stopSim') : t('startSim')}
                </button>
              </div>
            </div>

            {/* Sensor Grid (Diatas tapi di bawahnya maskot) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-4">
               <SensorCard label={t('thermal')} value={`${data.temperature.toFixed(1)}°C`} icon={<Thermometer className="w-5 h-5 text-orange-500" />} trend="+0.2" alert={data.temperature > thresholds.tempMax || data.temperature < thresholds.tempMin} />
               <SensorCard label={t('moisture')} value={`${data.humidity.toFixed(1)}%`} icon={<Droplets className="w-5 h-5 text-primary" />} trend="-1.5" alert={data.humidity > thresholds.humidityMax || data.humidity < thresholds.humidityMin} />
               <SensorCard label={t('vibration')} value={`${data.vibration.toFixed(2)} mm/s`} icon={<ActivityIcon className="w-5 h-5 text-accent" />} trend="+0.01" alert={data.vibration > 12} />
               <SensorCard label={t('gasSmoke')} value={`${data.co2.toFixed(0)} PPM`} icon={<ShieldAlert className={`w-5 h-5 ${data.co2 > thresholds.co2Max ? 'text-danger' : 'text-emerald-500'}`} />} trend="STABLE" alert={data.co2 > thresholds.co2Max} />
            </div>
          </div>
        </div>

        {/* Dynamic Panels based on Role */}
        <AnimatePresence mode="wait">
          {role === 'admin' && (
            <AdminDashboard thresholds={thresholds} setThresholds={setThresholds} t={t} />
          )}

          {role === 'teknisi' && (
            <TechnicianDashboard 
              triggerCamera={triggerCamera} 
              fileInputRef={fileInputRef} 
              handleCameraScan={handleCameraScan}
              isScanning={isScanning}
              scannedImage={scannedImage}
              t={t}
            />
          )}

          {role === 'pemantau' && (
            <ObserverDashboard t={t} />
          )}
        </AnimatePresence>

        {/* Visualizer & Logs Section */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-8">
           <div className="xl:col-span-8 technical-panel p-12">
              <div className="flex items-center justify-between mb-12">
                <h4 className="text-2xl flex items-center gap-4 italic"><BarChart3 className="w-8 h-8 text-primary" /> {t('telemetryStream')}</h4>
                <div className="flex gap-6">
                  <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-orange-500">
                    <div className="w-3 h-3 rounded-sm bg-orange-500" /> {t('thermal')}
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-primary">
                    <div className="w-3 h-3 rounded-sm bg-primary" /> {t('moisture')}
                  </div>
                </div>
              </div>
              <div className="h-112.5 w-full">
                <ResponsiveContainer width="100%" height="100%">
                   <AreaChart data={history.length > 0 ? history : [data]}>
                      <defs>
                        <linearGradient id="gTemp" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#f97316" stopOpacity={0.25}/><stop offset="95%" stopColor="#f97316" stopOpacity={0}/></linearGradient>
                        <linearGradient id="gHum" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.25}/><stop offset="95%" stopColor="#0ea5e9" stopOpacity={0}/></linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" vertical={false} />
                      <XAxis dataKey="timestamp" hide />
                      <YAxis domain={['auto', 'auto']} tick={{fill: '#444', fontSize: 10}} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ background: '#111', border: '1px solid #222', borderRadius: '12px', fontSize: '12px' }} />
                      <Area type="monotone" dataKey="temperature" stroke="#f97316" strokeWidth={3} fill="url(#gTemp)" animationDuration={1000} />
                      <Area type="monotone" dataKey="humidity" stroke="#0ea5e9" strokeWidth={3} fill="url(#gHum)" animationDuration={1000} />
                   </AreaChart>
                </ResponsiveContainer>
              </div>
           </div>

           <div className="xl:col-span-4 technical-panel p-12">
              <div className="flex items-center justify-between mb-10">
                <h4 className="text-2xl flex items-center gap-4 italic"><Search className="w-8 h-8 text-accent" /> {t('eventLogs')}</h4>
                <div className="flex items-center gap-3 px-4 py-2 bg-white/5 rounded-2xl border border-line">
                  <div className={`w-2 h-2 rounded-full ${Object.keys(allRoomsData).length > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-gray-500'}`} />
                  <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">{Object.keys(allRoomsData).length} {t('rooms')}</span>
                </div>
              </div>
              <div className="space-y-4 max-h-120 overflow-y-auto px-2 custom-scrollbar">
                {/* Global Status Bar */}
                <div className="grid grid-cols-8 gap-2 mb-6">
                   {ROOMS.map(r => {
                      const roomData = allRoomsData[r.id];
                      const isAnomalous = globalAnomalies.some(a => a.roomId === r.id);
                      const isCritical = globalAnomalies.some(a => a.roomId === r.id && a.isCritical);
                      return (
                        <div key={r.id} className={`h-1.5 rounded-full ${!roomData ? 'bg-white/5' : isCritical ? 'bg-danger shadow-[0_0_5px_rgba(239,68,68,0.5)]' : isAnomalous ? 'bg-yellow-500' : 'bg-emerald-500'}`} />
                      );
                   })}
                </div>
                {logs.map((log) => (
                  <div key={log.id} className="p-6 bg-white/5 border border-line rounded-2xl flex gap-5 relative group overflow-hidden">
                    <div className={`absolute top-0 left-0 bottom-0 w-1 ${log.type === 'danger' ? 'bg-danger' : log.type === 'safe' ? 'bg-emerald-500' : 'bg-primary'}`} />
                    <div className="flex-1">
                       <p className="text-xs font-bold leading-relaxed mb-1.5">{log.message}</p>
                       <div className="flex items-center gap-3 text-[9px] font-black text-gray-500 uppercase tracking-widest">
                          <span className="flex items-center gap-1"><RefreshCw className="w-2.5 h-2.5" /> LOG_0x{log.id}</span>
                          <span>{new Date(log.timestamp).toLocaleTimeString()}</span>
                       </div>
                    </div>
                  </div>
                ))}
                {logs.length === 0 && (
                  <div className="py-24 text-center opacity-20 flex flex-col items-center gap-4">
                    <Database className="w-12 h-12" />
                    <p className="text-[10px] font-black uppercase tracking-[0.5em]">{t('bufferEmpty')}</p>
                  </div>
                )}
              </div>
           </div>
        </div>
      </main>

      {/* Setup Guide Dialog */}
      <AnimatePresence>
        {showSetupGuide && (
          <div className="fixed inset-0 z-100 bg-black/70 backdrop-blur-xl flex items-center justify-center p-6">
             <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="max-w-4xl w-full max-h-[90vh] technical-panel p-12 overflow-y-auto custom-scrollbar">
                <div className="flex justify-between items-start mb-16">
                   <div>
                     <h2 className="text-4xl sm:text-5xl font-black italic tracking-tighter uppercase mb-4 underline decoration-primary">HARDWARE CONNECTION GUIDE</h2>
                     <p className="text-gray-500 text-xs sm:text-sm font-bold uppercase tracking-widest mb-6">Connect hardware devices and sensors to PARAS.ECO infrastructure</p>
                     
                     <div className="flex border-b border-line mb-8 gap-2 overflow-x-auto no-scrollbar">
                       <button 
                         onClick={() => setActiveGuideTab('usr-gateway')}
                         className={`flex items-center gap-2 px-5 py-3 font-semibold uppercase text-[10px] tracking-widest border-b-2 whitespace-nowrap transition-all cursor-pointer ${activeGuideTab === 'usr-gateway' ? 'border-primary text-primary bg-primary/5 font-black' : 'border-transparent text-gray-500 hover:text-white'}`}
                       >
                         <Network className="w-4 h-4" /> Industrial Gateway (USR-M300 / EG628)
                       </button>
                       <button 
                         onClick={() => setActiveGuideTab('mcu-bridge')}
                         className={`flex items-center gap-2 px-5 py-3 font-semibold uppercase text-[10px] tracking-widest border-b-2 whitespace-nowrap transition-all cursor-pointer ${activeGuideTab === 'mcu-bridge' ? 'border-accent text-accent bg-accent/5 font-black' : 'border-transparent text-gray-500 hover:text-white'}`}
                       >
                         <Usb className="w-4 h-4" /> Microcontroller (ESP32 / Arduino / USB)
                       </button>
                     </div>
                   </div>
                  <button onClick={() => setShowSetupGuide(false)} className="p-4 hover:bg-white/5 border border-line rounded-full transition-all text-gray-500 hover:text-white"><X className="w-8 h-8" /></button>
                </div>

                {activeGuideTab === 'usr-gateway' ? (
                  /* USR Gateway Instructions */
                  <div className="space-y-16 text-left">
                     <div className="flex gap-8">
                        <div className="w-14 h-14 bg-primary/10 border border-primary/30 rounded-2xl flex items-center justify-center text-2xl font-black text-primary italic shrink-0 animate-pulse">01</div>
                        <div className="flex-1">
                           <h4 className="text-xl mb-3 underline underline-offset-4 decoration-line">Hubungkan via HTTP POST (Rekomendasi Utama)</h4>
                           <p className="text-sm text-gray-400 font-bold leading-relaxed mb-4">
                             Gateway industri USR-M300 / EG628 Anda dapat diprogram untuk mengirim data JSON dari sensor AHU langsung ke REST API server. Silakan buka konfigurasi web terminal USR Gateway Anda, atur tipe koneksi ke <strong className="text-white">HTTP Client (POST)</strong>, lalu daftarkan alamat tujuan pengiriman ke:
                           </p>
                           <div className="p-6 bg-black/50 border border-line rounded-xl text-primary font-mono text-xs flex justify-between items-center group">
                              <span className="break-all">{appUrl}/api/telemetry</span>
                              <button onClick={() => { copyToClipboard(`${appUrl}/api/telemetry`); }} className="p-2 hover:bg-white/5 border border-line rounded-xl text-gray-400 hover:text-white transition-all cursor-pointer">
                                 {isCopied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
                              </button>
                           </div>
                        </div>
                     </div>

                     <div className="flex gap-8">
                        <div className="w-14 h-14 bg-primary/10 border border-primary/30 rounded-2xl flex items-center justify-center text-2xl font-black text-primary italic shrink-0 animate-pulse">02</div>
                        <div className="flex-1">
                           <h4 className="text-xl mb-6 underline underline-offset-4 decoration-line">Skema Payload JSON</h4>
                           <p className="text-sm text-gray-400 font-bold leading-relaxed mb-4">
                             Pastikan data parameter yang dikirim berbentuk JSON dengan kata kunci (key) berikut agar dapat dibaca otomatis oleh server:
                           </p>
                           <div className="relative">
                              <pre className="bg-black/50 p-8 rounded-3xl border border-line text-[11px] font-mono text-gray-300 overflow-x-auto selection:bg-primary/40 leading-relaxed">
{`{
  "roomId": "${selectedRoomId}",       // ID Ruang: OK-1, OK-2, OK-3, atau RR-1
  "deviceId": "USR-M300-DEPT01", // Pengenal gateway hardware Anda
  "temp": 24.5,                  // Nilai suhu (°C)
  "hum": 65.2,                   // Kelembaban (%)
  "co2": 450,                    // Kadar CO2 (PPM)
  "vibration": 0.5,              // Amplitudo getaran (mm/s)
  "pressure": 1013               // Tekanan udara differential (Pa)
}`}
                              </pre>
                              <button onClick={() => { copyToClipboard(`{\n  "roomId": "${selectedRoomId}",\n  "deviceId": "USR-M300-DEPT01",\n  "temp": 24.5,\n  "hum": 65.2,\n  "co2": 450,\n  "vibration": 0.5,\n  "pressure": 1013\n}`); }} className="absolute top-6 right-6 p-3 bg-white/5 border border-line rounded-xl hover:bg-white/10 transition-all cursor-pointer">
                                 {isCopied ? <Check className="w-5 h-5 text-emerald-500" /> : <Copy className="w-5 h-5 text-gray-500" />}
                              </button>
                           </div>
                        </div>
                     </div>

                     <div className="flex gap-8">
                        <div className="w-14 h-14 bg-primary/10 border border-primary/30 rounded-2xl flex items-center justify-center text-2xl font-black text-primary italic shrink-0 animate-pulse">03</div>
                        <div className="flex-1">
                           <h4 className="text-xl mb-3 underline underline-offset-4 decoration-line">Hubungkan via MQTT Bridge (Opsional)</h4>
                           <p className="text-sm text-gray-400 font-bold leading-relaxed mb-4">
                             Apabila gateway industri Anda mempublish data murni ke MQTT Broker (seperti Topic <code className="text-accent">paras/ahu/data</code>), Anda dapat menggunakan skrip jembatan pintar kami untuk menjembataninya ke Dashboard PARAS.CO:
                           </p>
                           <div className="bg-black/40 border border-line rounded-3xl p-8 space-y-4 font-bold text-sm leading-relaxed text-gray-300">
                             <p>Buka terminal di komputer/VS Code lokal Anda, kemudian eksekusi baris perintah berikut untuk mengaktifkan jembatan: </p>
                             <div className="bg-black/60 font-mono text-[12px] p-5 rounded-2xl text-accent border border-line select-all space-y-1 font-normal">
                               <div>cd iot-gateway</div>
                               <div>npm install</div>
                               <div>node bridge.js</div>
                             </div>
                             <p className="text-xs text-gray-500 font-semibold font-mono">ℹ️ Catatan: Anda dapat mengedit berkas <code className="text-white">/iot-gateway/bridge.js</code> untuk mengubah broker MQTT atau mengganti URL pengiriman target.</p>
                           </div>
                        </div>
                     </div>
                  </div>
                ) : (
                  /* Microcontroller / Serial Bridge Instructions */
                  <div className="space-y-16 text-left">
                     <div className="flex gap-8">
                        <div className="w-14 h-14 bg-accent/10 border border-accent/30 rounded-2xl flex items-center justify-center text-2xl font-black text-accent italic shrink-0 animate-pulse">01</div>
                        <div className="flex-1">
                           <h4 className="text-xl mb-3 underline underline-offset-4 decoration-line">Program Mikrokontroler Anda (ESP32 / Arduino / DLL)</h4>
                           <p className="text-sm text-gray-400 font-bold leading-relaxed mb-4">
                             Program board mikrokontroler Anda (seperti ESP32) agar menuliskan data bacaan pin analog/sensor suhu langsung ke Serial komunikasi USB dengan format JSON murni sebagai berikut:
                           </p>
                           <pre className="bg-black/50 p-6 rounded-2xl border border-line text-[11.5px] font-mono text-gray-300 overflow-x-auto leading-relaxed select-all">
{`Serial.println("{\\"temperature\\":24.5,\\"humidity\\":62.1,\\"vibration\\":1.2,\\"smoke\\":false,\\"smokePpm\\":150}");`}
                           </pre>
                        </div>
                     </div>

                     <div className="flex gap-8">
                        <div className="w-14 h-14 bg-accent/10 border border-accent/30 rounded-2xl flex items-center justify-center text-2xl font-black text-accent italic shrink-0 animate-pulse">02</div>
                        <div className="flex-1">
                           <h4 className="text-xl mb-3 underline underline-offset-4 decoration-line">Aktifkan Jembatan Serial Node.js</h4>
                           <p className="text-sm text-gray-400 font-bold leading-relaxed mb-4">
                             Di komputer lokal tempat kabel mikrokontroler terpasang, instal dependensi dan jalankan gateway jembatannya untuk mendengarkan Serial Port lalu mengunggahnya ke Firebase cloud:
                           </p>
                           <div className="bg-black/60 font-mono text-[12px] p-6 rounded-3xl text-accent border border-line select-all space-y-2 leading-relaxed">
                             <div># Masuk ke folder jembatan mikrokontroler</div>
                             <div>cd microcontroller_bridge</div>
                             <br />
                             <div># Pasang pustaka serial dan database</div>
                             <div>npm install</div>
                             <br />
                             <div># Jalankan jembatan pengiriman data</div>
                             <div>node gateway.js</div>
                           </div>
                        </div>
                     </div>

                     <div className="flex gap-8">
                        <div className="w-14 h-14 bg-accent/10 border border-accent/30 rounded-2xl flex items-center justify-center text-2xl font-black text-accent italic shrink-0 animate-pulse">03</div>
                        <div className="flex-1">
                           <h4 className="text-xl mb-3 underline underline-offset-4 decoration-line">Sesuaikan Port USB Fisik</h4>
                           <p className="text-sm text-gray-400 font-bold leading-relaxed mb-4">
                             Buka berkas <code className="text-white">/microcontroller_bridge/gateway.js</code> di editor komputer Anda. Ganti parameter port seperti <code className="text-accent">'COM3'</code> (Windows) atau <code className="text-accent">'/dev/ttyUSB0'</code> (Linux/Mac) agar sesuai dengan port USB fisik tempat mikrokontroler Anda dicolokkan.
                           </p>
                           <div className="bg-amber-500/5 border border-amber-500/10 rounded-2xl p-6 text-[12px] text-gray-400 leading-relaxed font-semibold">
                             <span className="text-amber-500 font-bold block mb-1">🔗 Integrasi Cloud Otomatis:</span>
                             Program jembatan `gateway.js` memanfaatkan setelan rahasia dari `firebase-applet-config.json` di PC Anda agar data sensor otomatis masuk ke server dari belahan dunia manapun secara real-time!
                           </div>
                        </div>
                     </div>
                  </div>
                )}


                <button onClick={() => setShowSetupGuide(false)} className="w-full mt-20 py-6 bg-white text-black font-black uppercase tracking-[0.3em] rounded-3xl hover:bg-gray-200 transition-all text-sm">{t('closeConsole')}</button>
             </motion.div>
          </div>
        )}
      </AnimatePresence>

      <footer className="max-w-400 mx-auto p-12 text-center opacity-30">
         <p className="text-[10px] font-black uppercase tracking-[0.5em]">{t('systemName')} AI AUDIT LOG 2026 // ALL SYSTEMS NOMINAL</p>
      </footer>
    </div>
  );
};

// --- Sub-Dashboards ---

function AdminDashboard({ thresholds, setThresholds, t }: { thresholds: any, setThresholds: any, t: any }) {
  const [reports, setReports] = useState<any[]>([]);

  useEffect(() => {
    return onSnapshot(query(collection(db, "reports"), orderBy("timestamp", "desc"), limit(10)), (snap) => {
      setReports(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
  }, []);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="technical-panel p-10">
          <div className="flex items-center justify-between mb-10">
             <h4 className="text-xl flex items-center gap-3"><Settings className="w-6 h-6 text-primary" /> {t('configuration')}</h4>
             <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{t('globalConstraints')}</span>
          </div>
          <div className="space-y-6">
             <AdminInput label={t('tempCeiling')} value={thresholds.tempMax} unit="°C" onChange={n => setThresholds((prev: any) => ({...prev, tempMax: n}))} />
             <AdminInput label={t('tempFloor')} value={thresholds.tempMin} unit="°C" onChange={n => setThresholds((prev: any) => ({...prev, tempMin: n}))} />
             <AdminInput label={t('humidityThreshold')} value={thresholds.humidityMax} unit="%" onChange={n => setThresholds((prev: any) => ({...prev, humidityMax: n}))} />
             <AdminInput label={t('co2Threshold')} value={thresholds.co2Max} unit="PPM" onChange={n => setThresholds((prev: any) => ({...prev, co2Max: n}))} />
          </div>
          <button 
            onClick={() => setDoc(doc(db, "config", "thresholds"), thresholds)}
            className="w-full mt-10 py-5 bg-primary text-white font-black rounded-2xl uppercase tracking-[0.2em] shadow-xl shadow-primary/20"
          >
            {t('commitToCloud')}
          </button>
        </div>
        <div className="technical-panel p-10 flex flex-col justify-center">
           <div className="text-center space-y-6">
              <Database className="w-20 h-20 text-accent mx-auto animate-pulse" />
              <h4 className="text-3xl font-black italic">{t('cloudIntegrity')}</h4>
              <p className="text-sm text-gray-500 max-w-xs mx-auto">{t('databaseOperational')}</p>
              <div className="flex justify-center gap-3">
                 {['SSL', 'ENCRYPTED', 'REAL-TIME', 'PARAS_V.2'].map(tag => (
                   <span key={tag} className="px-3 py-1 bg-white/5 border border-line rounded-lg text-[9px] font-black tracking-widest text-gray-400">{tag}</span>
                 ))}
              </div>
           </div>
        </div>
      </div>
      
      <div className="technical-panel p-12 border-accent/20">
         <div className="flex items-center justify-between mb-10">
            <h4 className="text-3xl flex items-center gap-4"><Wrench className="w-10 h-10 text-accent" /> {t('incomingReports')}</h4>
            <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest">{t('siteTechSubmissions')}</span>
         </div>
         <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {reports.map((item: any) => (
              <div key={item.id} className="p-6 bg-white/5 border border-line rounded-2xl hover:border-accent/50 transition-colors flex flex-col justify-between group">
                 <div>
                    <div className="flex justify-between items-start mb-4">
                       <div className="flex flex-col">
                         <span className="text-[10px] font-black text-gray-500 uppercase">
                           {item.timestamp?.toDate ? item.timestamp.toDate().toLocaleTimeString() : t('recent')}
                         </span>
                         <span className="text-[8px] font-black text-primary uppercase mt-0.5 tracking-widest">{item.room || t('globalSite')}</span>
                         {item.damageType && <span className="text-[9px] font-black text-danger italic mt-1">[{item.damageType}]</span>}
                       </div>
                       <span className={`px-2 py-0.5 rounded text-[8px] font-black uppercase bg-accent/10 text-accent border border-accent/30`}>{t('new')}</span>
                    </div>
                    <span className="font-black italic text-lg line-clamp-1 group-hover:text-primary transition-colors">{item.activity}</span>
                    <p className="mt-3 text-[10px] text-gray-500 font-medium leading-relaxed italic border-l border-line pl-3">"{item.notes}"</p>
                 </div>
                 <div className="mt-6 pt-4 border-t border-line flex items-center justify-between">
                    <span className="text-[9px] font-black text-gray-600 uppercase">{t('techName').toUpperCase()}: {item.technicianName || 'STAFF'}</span>
                    <button className="text-[9px] font-black text-primary uppercase hover:underline">{t('verify')}</button>
                 </div>
              </div>
            ))}
            {reports.length === 0 && <p className="col-span-full py-12 text-center text-gray-500 font-bold uppercase tracking-widest opacity-30 italic">{t('noReports')}</p>}
         </div>
      </div>
    </motion.div>
  );
}

function TechnicianDashboard({ 
  triggerCamera, fileInputRef, handleCameraScan, isScanning, scannedImage, t
}: any) {
  const [techName, setTechName] = useState('');
  const [activity, setActivity] = useState('');
  const [damageType, setDamageType] = useState('');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [myReports, setMyReports] = useState<any[]>([]);

  useEffect(() => {
    return onSnapshot(query(collection(db, "reports"), orderBy("timestamp", "desc"), limit(5)), (snap) => {
      setMyReports(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
  }, []);

  const submitReport = async () => {
    if (!activity || !techName) return;
    setIsSubmitting(true);
    try {
      await addDoc(collection(db, "reports"), {
        activity,
        damageType,
        notes,
        technicianName: techName,
        timestamp: serverTimestamp(),
        photo: scannedImage || null
      });
      setActivity('');
      setDamageType('');
      setNotes('');
      alert(t('reportSuccess'));
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "reports");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-8">
      <div className="technical-panel p-10">
        <h4 className="text-3xl mb-8 flex items-center gap-4 italic"><Wrench className="w-10 h-10 text-accent" /> {t('submitReport')}</h4>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="space-y-6">
            <div className="p-4 bg-white/5 border border-line rounded-xl mb-4">
              <span className="text-[10px] font-black text-gray-500 uppercase tracking-widest block mb-1">{t('targetFacility')}</span>
              <span className="text-primary font-black italic">{t('globalSite')}</span>
            </div>
            <div>
              <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest block mb-1">{t('techName')}</label>
              <input 
                type="text" 
                value={techName}
                onChange={e => setTechName(e.target.value)}
                placeholder={t('enterName')} 
                className="w-full bg-black/30 border border-line rounded-xl px-6 py-4 font-black italic text-white outline-none focus:border-primary transition-all" 
              />
            </div>
            <div>
              <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest block mb-1">{t('taskActivity')}</label>
              <input 
                type="text" 
                value={activity}
                onChange={e => setActivity(e.target.value)}
                placeholder={t('taskPlaceholder')} 
                className="w-full bg-black/30 border border-line rounded-xl px-6 py-4 font-black italic text-white outline-none focus:border-primary transition-all" 
              />
            </div>
            <div>
              <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest block mb-1">{t('damageType')}</label>
              <select 
                value={damageType}
                onChange={e => setDamageType(e.target.value)}
                className="w-full bg-black/30 border border-line rounded-xl px-6 py-4 font-black italic text-white/50 outline-none focus:border-primary transition-all appearance-none cursor-pointer"
              >
                <option value="">{t('noDamage')}</option>
                <option value="Hardware Failure">{t('damageHardware')}</option>
                <option value="Wiring Issue">{t('damageWiring')}</option>
                <option value="Software Glitch">{t('damageSoftware')}</option>
                <option value="Physical Damage">{t('damagePhysical')}</option>
              </select>
            </div>
          </div>
          <div>
            <label className="text-[10px] font-black text-gray-500 uppercase tracking-widest block mb-1">{t('additionalNote')}</label>
            <textarea 
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder={t('notePlaceholder')} 
              rows={5} className="w-full bg-black/30 border border-line rounded-xl px-6 py-4 font-black text-xs text-white outline-none focus:border-primary transition-all resize-none"></textarea>
          </div>
        </div>
        <button 
          onClick={submitReport}
          disabled={isSubmitting || !activity || !techName}
          className={`w-full mt-8 py-5 font-black rounded-2xl uppercase tracking-[0.2em] shadow-xl transition-all ${isSubmitting || !activity || !techName ? 'bg-gray-500 cursor-not-allowed opacity-50' : 'bg-accent text-white shadow-accent/20 hover:scale-[1.01] active:scale-95'}`}
        >
          {isSubmitting ? t('transmitting') : t('transmitReport')}
        </button>
      </div>

      <div className="technical-panel p-12 flex flex-col md:flex-row gap-12 border-accent/20">
        <div className="flex-1">
           <h4 className="text-3xl mb-8 flex items-center gap-4"><Wrench className="w-10 h-10 text-accent" /> {t('maintenanceFeed')}</h4>
           <div className="space-y-4">
              {myReports.map((item: any) => (
                <div key={item.id} className="flex flex-col p-6 bg-white/5 border border-line rounded-2xl hover:border-accent/50 transition-colors">
                   <div className="flex justify-between items-center mb-2">
                     <span className="font-black italic text-sm">{item.activity}</span>
                     <span className="text-[10px] font-black text-accent uppercase">{item.damageType || t('general')}</span>
                   </div>
                   <div className="flex justify-between items-center">
                     <p className="text-[10px] text-gray-500 italic">"{item.notes}"</p>
                     <p className="text-[8px] text-gray-500 font-bold uppercase mt-1">{item.timestamp?.toDate ? item.timestamp.toDate().toLocaleTimeString() : t('recent')}</p>
                   </div>
                </div>
              ))}
              {myReports.length === 0 && <p className="text-center text-gray-500 italic py-8">{t('noActivities')}</p>}
           </div>
        </div>
        <div 
          onClick={triggerCamera}
          className="md:w-80 bg-black/40 rounded-3xl p-10 flex flex-col items-center justify-center text-center border border-line border-dashed hover:border-primary/50 transition-all cursor-pointer relative overflow-hidden group"
        >
           <input 
             type="file" 
             ref={fileInputRef} 
             onChange={handleCameraScan} 
             capture="environment" 
             className="hidden" 
           />
           
           {isScanning ? (
             <div className="flex flex-col items-center gap-4">
               <motion.div 
                 animate={{ rotate: 360 }} 
                 transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                 className="w-16 h-16 border-2 border-primary border-t-transparent rounded-full shadow-[0_0_20px_rgba(14,165,233,0.3)]"
               />
               <p className="text-[10px] font-black italic text-primary animate-pulse uppercase tracking-[0.3em]">{t('scanning')}</p>
             </div>
           ) : scannedImage ? (
             <div className="relative w-full aspect-square bg-black rounded-xl overflow-hidden border border-line group">
                <img src={scannedImage} alt="Scan" className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity" />
                <div className="absolute bottom-0 left-0 right-0 bg-linear-to-t from-black to-transparent p-4">
                   <div className="flex items-center gap-2 mb-1">
                     <div className="w-2 h-2 rounded-full bg-emerald-500" />
                     <span className="text-[8px] font-black uppercase text-emerald-500 tracking-widest">{t('verified')}</span>
                   </div>
                   <p className="text-[10px] font-black text-white uppercase italic">{t('tapToRescan')}</p>
                </div>
             </div>
           ) : (
             <>
               <Camera className="w-16 h-16 text-gray-600 mb-6 group-hover:text-primary transition-colors" />
               <h5 className="font-black italic text-lg mb-2">{t('scanFacility')}</h5>
               <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest">{t('diagnosticDesc')}</p>
             </>
           )}
           
           <AnimatePresence>
             {isScanning && (
               <motion.div 
                 key="scanner"
                 initial={{ top: "-10%" }}
                 animate={{ top: "110%" }}
                 exit={{ opacity: 0 }}
                 transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
                 className="absolute left-0 right-0 h-1 bg-primary/50 shadow-[0_0_15px_rgba(14,165,233,0.8)] z-20"
               />
             )}
           </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}

function ObserverDashboard({ t }: { t: any }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="technical-panel p-12 border-emerald-500/20 bg-emerald-500/5">
      <div className="flex items-center justify-between mb-8">
        <h4 className="text-3xl font-black italic flex items-center gap-4 text-emerald-400">
          <LayoutDashboard className="w-10 h-10" /> {t('observerMode')}
        </h4>
        <div className="flex flex-col items-end">
          <div className="flex items-center gap-3">
             <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
             <span className="text-[10px] font-black uppercase tracking-[0.3em] text-emerald-500">{t('liveBridge')}</span>
          </div>
          <span className="text-[8px] font-black text-gray-500 uppercase mt-1">{t('monitoringGlobal')}</span>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
        <div>
          <p className="text-gray-300 text-lg font-bold italic leading-relaxed mb-8">
            {t('observationModeDesc')}
          </p>
          <div className="space-y-4">
             {[
               t('readOnly'),
               t('realTimeSync'),
               t('historicalLogs'),
               t('authLocked')
             ].map(perk => (
               <div key={perk} className="flex items-center gap-4 text-[10px] font-black text-gray-400 uppercase tracking-widest">
                  <ShieldCheck className="w-4 h-4 text-emerald-500" />
                  {perk}
               </div>
             ))}
          </div>
        </div>
        <div className="bg-black/40 border border-emerald-500/20 rounded-4xl p-10 flex flex-col items-center justify-center text-center relative overflow-hidden group">
           <div className="absolute inset-0 bg-emerald-500/5 group-hover:bg-emerald-500/10 transition-all duration-700" />
           <ActivityIcon className="w-16 h-16 text-emerald-500/30 mb-6 group-hover:scale-110 transition-transform duration-700" />
           <h5 className="text-xl font-black italic text-emerald-500/80 mb-2">{t('passiveMonitoringTitle')}</h5>
           <p className="text-[10px] text-gray-600 font-bold uppercase tracking-widest">{t('passiveDesc')}</p>
        </div>
      </div>
    </motion.div>
  );
}

function RoleCard({ icon, title, desc, onClick }: { icon: React.ReactNode, title: string, desc: string, onClick: () => void }) {
  return (
    <button onClick={onClick} className="technical-panel p-12 hover:bg-white/3 transition-all group flex flex-col items-center text-center">
      <div className="mb-8 p-6 bg-white/2 border border-line rounded-3xl group-hover:scale-110 group-hover:border-primary/50 transition-all duration-500">{icon}</div>
      <h3 className="text-2xl mb-4 text-white uppercase">{title}</h3>
      <p className="text-gray-500 text-xs font-bold leading-relaxed">{desc}</p>
    </button>
  );
}

function SensorCard({ label, value, icon, trend, alert }: { label: string, value: string, icon: React.ReactNode, trend: string, alert: boolean }) {
  return (
    <div className={`technical-panel p-6 sm:p-8 relative overflow-hidden transition-all duration-500 ${alert ? 'bg-danger/10 border-danger shadow-[inset_0_0_20px_rgba(239,68,68,0.1)]' : ''}`}>
       {alert && <div className="absolute top-0 left-0 w-full h-1 bg-danger animate-pulse" />}
       <div className="flex items-center justify-between mb-6">
          <div className="p-2 bg-white/5 rounded-xl border border-line">{icon}</div>
          <span className={`text-[8px] font-black tracking-widest px-2 py-0.5 rounded border border-line ${trend.startsWith('+') ? 'text-danger' : 'text-emerald-500'}`}>{trend}</span>
       </div>
       <p className="text-[9px] font-black text-gray-500 uppercase tracking-[0.2em] mb-1.5">{label}</p>
       <p className={`text-2xl sm:text-3xl font-black italic tracking-tighter ${alert ? 'text-danger' : 'text-white'}`}>{value}</p>
    </div>
  );
}

function AdminInput({ label, value, unit, onChange }: { label: string, value: number, unit: string, onChange: (v: number) => void }) {
  return (
    <div className="flex items-center justify-between p-6 bg-black/30 border border-line rounded-2xl group hover:border-primary/50 transition-all">
       <span className="text-[10px] font-black text-gray-500 tracking-widest uppercase">{label}</span>
       <div className="flex items-center gap-3">
          <input 
            type="number" 
            value={value} 
            onChange={e => onChange(parseFloat(e.target.value) || 0)} 
            className="w-24 bg-transparent text-right font-mono font-black text-primary text-xl outline-none"
          />
          <span className="text-[10px] font-black text-gray-600">{unit}</span>
       </div>
    </div>
  );
}

const App = () => (
  <ErrorBoundary>
    <AppContent />
  </ErrorBoundary>
);

export default App;
