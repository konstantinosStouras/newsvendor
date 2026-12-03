import { useEffect } from "react";
import { auth } from "./firebase";
import { browserSessionPersistence, onAuthStateChanged, setPersistence, signInAnonymously, User } from "firebase/auth";

let preparing: Promise<User> | null = null;
let persistenceReady: Promise<void> | null = null;

// Every entry action waits for the same initial sign-in. Otherwise a slow
// anonymous sign-in can finish after an instructor login and replace it.
export function ensureAuth(): Promise<User> {
  if (!preparing) {
    preparing = (async () => {
      await auth.authStateReady();
      await (persistenceReady ??= setPersistence(auth, browserSessionPersistence).catch(error => {
        persistenceReady = null;
        throw error;
      }));
      return auth.currentUser || (await signInAnonymously(auth)).user;
    })().finally(() => { preparing = null; });
  }
  return preparing;
}

export function useEnsureAuth() {
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) {
        ensureAuth().catch(e => console.error("Anonymous sign-in failed", e));
      }
    });
    return () => unsub();
  }, []);
}
