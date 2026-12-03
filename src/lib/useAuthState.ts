import { useEffect, useState, useCallback } from "react";
import { auth, db } from "./firebase";
import { onIdTokenChanged, User, getIdTokenResult } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import type { Role, InstructorStatus } from "./types";

export type AuthState = {
  user: User | null;
  role: Role;
  instructorStatus: InstructorStatus | null;
  isAdmin: boolean;
  isApprovedInstructor: boolean;
  isHost: boolean;
  loading: boolean;
  statusLoading: boolean;
  refreshToken: () => Promise<void>;
};

export function useAuthState(): AuthState {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [role, setRole] = useState<Role>("player");
  const [instructorStatus, setInstructorStatus] = useState<InstructorStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusLoading, setStatusLoading] = useState(false);
  const [statusFor, setStatusFor] = useState<string | null>(null);
  const [authEpoch, setAuthEpoch] = useState(0);

  const refreshToken = useCallback(async () => {
    if (auth.currentUser) {
      await auth.currentUser.getIdToken(true);
    }
  }, []);

  useEffect(() => {
    let generation = 0;
    const unsub = onIdTokenChanged(auth, async (u) => {
      const current = ++generation;
      setAuthEpoch(current);
      setLoading(true);
      setUser(u);
      setRole("player");
      setInstructorStatus(null);
      setStatusFor(null);
      if (u) {
        try {
          const token = await getIdTokenResult(u, false);
          if (current !== generation || auth.currentUser?.uid !== u.uid) return;
          setRole((token.claims.role as Role | undefined) ?? "player");
        } catch (error) {
          if (current !== generation) return;
          console.error("Could not load account permissions", error);
        }
      }
      if (current !== generation) return;
      setLoading(false);
    });
    return () => { generation++; unsub(); };
  }, []);

  // Listen to instructor status changes
  useEffect(() => {
    if (!user) {
      setInstructorStatus(null);
      setStatusLoading(false);
      setStatusFor(null);
      return;
    }

    const identity = user.uid + ":" + role + ":" + authEpoch;

    if (role === "admin") {
      setInstructorStatus("approved");
      setStatusLoading(false);
      setStatusFor(identity);
      return;
    }

    setStatusLoading(true);
    let active = true;
    const instructorRef = doc(db, "instructors", user.uid);
    const unsub = onSnapshot(
      instructorRef,
      (snap) => {
        if (!active) return;
        if (snap.exists()) {
          setInstructorStatus(snap.data().status as InstructorStatus);
        } else {
          setInstructorStatus(null);
        }
        setStatusLoading(false);
        setStatusFor(identity);
      },
      (error) => {
        if (!active) return;
        console.error("Error listening to instructor status:", error);
        setInstructorStatus(null);
        setStatusLoading(false);
        setStatusFor(identity);
      }
    );

    return () => { active = false; unsub(); };
  }, [user, role, authEpoch]);

  const isAdmin = role === "admin";
  const isApprovedInstructor =
    isAdmin || instructorStatus === "approved" || role === "host";
  const isHost = isApprovedInstructor;

  return {
    user,
    role,
    instructorStatus,
    isAdmin,
    isApprovedInstructor,
    isHost,
    loading,
    statusLoading: statusLoading || Boolean(user && role !== "admin" && statusFor !== user.uid + ":" + role + ":" + authEpoch),
    refreshToken,
  };
}
