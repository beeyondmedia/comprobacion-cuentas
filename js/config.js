// Configuración. Mientras FIREBASE_CONFIG esté vacío la app trabaja en modo demostración
// (todo se guarda solo en tu navegador). Estos valores no son secretos: la seguridad la dan firestore.rules.
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDrOejPbGoIxcSFAr1FDzJpNezkn5v3Ex8',
  authDomain: 'comprobacion-cuentas.firebaseapp.com',
  projectId: 'comprobacion-cuentas',
  storageBucket: 'comprobacion-cuentas.firebasestorage.app',
  messagingSenderId: '780019259639',
  appId: '1:780019259639:web:5b803369ebd551ffc0dbf2',
};
// Solo entran cuentas de Google de este dominio (también está en firestore.rules).
export const DOMINIO = 'beeyondmedia.com';
export const DEMO = !FIREBASE_CONFIG.apiKey || new URLSearchParams(globalThis.location?.search || '').has('demo');
