import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { heyoApi } from '../services/heyoApi';
import { playGentlePopChime } from '../utils/proximity';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [platformSettings, setPlatformSettings] = useState({
    maintenance_mode: false,
    maintenance_message: '',
    pop_global_enabled: true,
  });
  const [popSnapshot, setPopSnapshot] = useState(null);
  const [popPopupOpen, setPopPopupOpen] = useState(false);
  const [popPillDismissed, setPopPillDismissed] = useState(false);
  const [popChimeEnabled, setPopChimeEnabled] = useState(true);
  const [toast, setToast] = useState(null);
  const prevIncomingIdsRef = useRef(new Set());

  const notify = useCallback((message, type = 'success') => {
    setToast({ id: Date.now(), message, type });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const refreshPlatformSettings = useCallback(async () => {
    try {
      const settings = await heyoApi.getPlatformSettings();
      if (settings) setPlatformSettings(settings);
    } catch {
      // Keep default settings if network fetch fails
    }
  }, []);

  const seedPopSnapshot = useCallback((pop) => {
    setPopSnapshot(pop);
    prevIncomingIdsRef.current = new Set((pop?.incoming_requests || []).map((r) => r.id));
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const data = await heyoApi.getSession();
      setSession(data);
      if (data?.profile?.pop_enabled) {
        const pop = await heyoApi.getPopState();
        seedPopSnapshot(pop);
      } else {
        seedPopSnapshot(null);
      }
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, [seedPopSnapshot]);

  useEffect(() => {
    refreshPlatformSettings();
    refreshSession();
  }, [refreshPlatformSettings, refreshSession]);

  const signIn = async (credentials) => {
    const data = await heyoApi.signIn(credentials);
    setSession(data);
    if (data?.profile?.pop_enabled) {
      seedPopSnapshot(await heyoApi.getPopState());
    }
    return data;
  };

  const signUp = async (payload) => {
    const data = await heyoApi.signUp(payload);
    setSession(data);
    return data;
  };

  const signInDemo = async (role) => {
    const data = await heyoApi.signInDemo(role);
    setSession(data);
    if (data?.profile?.pop_enabled) {
      seedPopSnapshot(await heyoApi.getPopState());
    }
    return data;
  };

  const signOut = async () => {
    await heyoApi.signOut();
    setSession(null);
    seedPopSnapshot(null);
  };

  const updateProfile = async (updates) => {
    const updatedProfile = await heyoApi.updateProfile(updates);
    setSession((prev) => (prev ? { ...prev, profile: updatedProfile } : prev));
    return updatedProfile;
  };

  const updatePermissions = async (nextPermissions) => {
    const merged = await heyoApi.updatePermissions(nextPermissions);
    setSession((prev) => (prev ? { ...prev, permissions: merged } : prev));
    return merged;
  };

  const notifyArrivalEffects = useCallback(
    (pop) => {
      const incoming = pop?.incoming_requests || [];
      const currentIds = new Set(incoming.map((r) => r.id));
      const newOnes = incoming.filter((r) => !prevIncomingIdsRef.current.has(r.id));
      prevIncomingIdsRef.current = currentIds;

      if (newOnes.length > 0) {
        if (popChimeEnabled) playGentlePopChime();
        setPopPillDismissed(false);
        setPopPopupOpen(true);

        if (
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted' &&
          document.visibilityState === 'hidden'
        ) {
          try {
            new Notification('heyo. POP — Someone opted-in is nearby', {
              body: `${newOnes[0].from_alias} (${newOnes[0].proximity_zone}) asked to say hello. Nothing is shared until you accept.`,
            });
          } catch {
            // Ignore notification errors on unsupported browsers
          }
        }
      }
    },
    [popChimeEnabled]
  );

  const refreshPop = useCallback(async () => {
    if (!session) return null;
    const pop = await heyoApi.getPopState();
    setPopSnapshot(pop);
    notifyArrivalEffects(pop);
    return pop;
  }, [session, notifyArrivalEffects]);

  useEffect(() => {
    if (!session?.profile?.pop_enabled || !session?.user?.id) return undefined;

    const unsubscribe = heyoApi.subscribeToPopRealtime({
      userId: session.user.id,
      proximityHash: popSnapshot?.my_session?.proximity_hash || 'global-demo-space',
      onUpdate: () => {
        refreshPop().catch(() => {});
      },
    });

    const interval = setInterval(() => {
      refreshPop().catch(() => {});
    }, 8000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [
    session?.profile?.pop_enabled,
    session?.user?.id,
    popSnapshot?.my_session?.proximity_hash,
    refreshPop,
  ]);

  const simulatePopPing = async () => {
    const pop = await heyoApi.simulateIncomingPopPing();
    setSession((prev) =>
      prev ? { ...prev, profile: { ...prev.profile, pop_enabled: true } } : prev
    );
    setPopSnapshot(pop);
    notifyArrivalEffects(pop);
    setPopPillDismissed(false);
    setPopPopupOpen(true);
    return pop;
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user || null,
        profile: session?.profile || null,
        permissions: session?.permissions || null,
        loading,
        platformSettings,
        popSnapshot,
        popPopupOpen,
        setPopPopupOpen,
        popPillDismissed,
        setPopPillDismissed,
        popChimeEnabled,
        setPopChimeEnabled,
        toast,
        notify,
        clearToast: () => setToast(null),
        refreshSession,
        refreshPlatformSettings,
        refreshPop,
        simulatePopPing,
        signIn,
        signUp,
        signInDemo,
        signOut,
        updateProfile,
        updatePermissions,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
