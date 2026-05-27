import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyBND73dA_GAXRp9lpoJD_AaHK51w0S4yfc',
  authDomain: 'foti-tours-90bba.firebaseapp.com',
  projectId: 'foti-tours-90bba',
  storageBucket: 'foti-tours-90bba.firebasestorage.app',
  messagingSenderId: '136835864807',
  appId: '1:136835864807:web:3c6edc23f6fc2554d52a42',
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
export const auth = getAuth(app);
export const db = getFirestore(app);
export default app;
