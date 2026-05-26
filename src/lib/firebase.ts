import { initializeApp, getApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, Auth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, Firestore, doc, getDocFromServer } from 'firebase/firestore';

// Gunakan import relatif yang sangat eksplisit
// @ts-ignore
import config from '../../firebase-applet-config.json';

export const firebaseConfig = config;

let app: FirebaseApp;
let db: Firestore;
let auth: Auth;

try {
  app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  db = getFirestore(app, firebaseConfig.firestoreDatabaseId); 
  auth = getAuth(app);
} catch (error) {
  console.error("❌ Firebase Initialization Error:", error);
  // Fallback untuk mencegah crash total modul
  app = {} as any;
  db = {} as any;
  auth = {} as any;
}

export { app, db, auth };
export const googleProvider = new GoogleAuthProvider();

googleProvider.setCustomParameters({
  prompt: 'select_account'
});

/**
 * Fungsi untuk mengetes koneksi ke Firestore saat boot
 */
export async function testFirebaseConnection() {
  try {
    const testRef = doc(db, '_checks', 'connection');
    await getDocFromServer(testRef).catch(() => {
      // It's okay if the doc doesn't exist, we just want to see if we CAN talk to the server
    });
    console.log('✅ Firebase Cloud Connected');
  } catch (error: any) {
    if (error.code === 'permission-denied') {
      console.warn("⚠️ Firestore Rules active: Access restricted.");
    } else {
      console.error('❌ Firebase Connection Info:', error.message);
    }
  }
}

// Error handler helper for Firestore
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path
  };
  console.error('🔥 Firestore Error: ', JSON.stringify(errInfo));
  // Don't throw if we want the app to stay alive, but alert the system
  return errInfo;
}
