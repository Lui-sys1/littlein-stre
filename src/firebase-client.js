import { getApps, initializeApp } from "firebase/app";
import {
  CustomProvider,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider
} from "firebase/app-check";
import {
  browserLocalPersistence,
  connectAuthEmulator,
  getAuth,
  setPersistence
} from "firebase/auth";
import {
  connectFunctionsEmulator,
  getFunctions,
  httpsCallable
} from "firebase/functions";

const useEmulators = import.meta.env.VITE_FIREBASE_USE_EMULATORS === "true";
const projectId = useEmulators
  ? "demo-littlefin-stream"
  : import.meta.env.VITE_FIREBASE_PROJECT_ID;
const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY;
const firebaseConfig = useEmulators
  ? {
      apiKey: "demo-api-key",
      authDomain: "localhost",
      projectId,
      appId: "1:1234567890:web:demo"
    }
  : {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId,
      appId: import.meta.env.VITE_FIREBASE_APP_ID
    };

const hasRequiredConfig = useEmulators
  || (Object.values(firebaseConfig).every(Boolean) && Boolean(appCheckSiteKey));
let clientPromise;

// The Functions Emulator requires a token header but skips signature verification.
function createEmulatorAppCheckToken() {
  const payload = btoa(JSON.stringify({ sub: firebaseConfig.appId }))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
  return `e30.${payload}.emulator`;
}

export function getFirebaseClient() {
  if (!hasRequiredConfig) {
    return Promise.reject(new Error("Firebase or App Check configuration is missing."));
  }

  if (!clientPromise) {
    clientPromise = (async () => {
      const app = getApps().find(existingApp => existingApp.name === "[DEFAULT]")
        || initializeApp(firebaseConfig);

      if (useEmulators) {
        initializeAppCheck(app, {
          provider: new CustomProvider({
            getToken: async () => ({
              token: createEmulatorAppCheckToken(),
              expireTimeMillis: Date.now() + 60 * 60 * 1000
            })
          }),
          isTokenAutoRefreshEnabled: true
        });
      } else {
        initializeAppCheck(app, {
          provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
          isTokenAutoRefreshEnabled: true
        });
      }

      const auth = getAuth(app);
      const functions = getFunctions(
        app,
        import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION || "us-central1"
      );

      if (useEmulators) {
        connectAuthEmulator(auth, "http://127.0.0.1:9099", {
          disableWarnings: true
        });
        connectFunctionsEmulator(functions, "127.0.0.1", 5001);
      }

      await setPersistence(auth, browserLocalPersistence);

      return {
        app,
        auth,
        functions,
        call: async (name, data) => {
          const result = await httpsCallable(functions, name)(data);
          return result.data;
        }
      };
    })();
  }

  return clientPromise;
}

export function isFirebaseConfigured() {
  return hasRequiredConfig;
}
