import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { PackSummary, PrivacyPolicyContext, SpecialtyPack, User } from '../types';

interface AuthContextValue {
  user: User | null;
  privacyPolicy: PrivacyPolicyContext | null;
  loading: boolean;
  packs: PackSummary[];
  activeSpecialtyId: string;
  activePack: SpecialtyPack | null;
  packLoading: boolean;
  setActiveSpecialtyId: (specialtyId: string) => void;
  refreshPacks: (preferredSpecialtyId?: string) => Promise<void>;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [privacyPolicy, setPrivacyPolicy] = useState<PrivacyPolicyContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [packs, setPacks] = useState<PackSummary[]>([]);
  const [activeSpecialtyId, setActiveSpecialtyIdState] = useState<string>('vascular_surgery');
  const [activePack, setActivePack] = useState<SpecialtyPack | null>(null);
  const [packLoading, setPackLoading] = useState(false);

  const loadPackSchema = useCallback(async (specialtyId: string) => {
    if (!specialtyId) return;
    setPackLoading(true);
    try {
      const data = await apiFetch<{ pack: SpecialtyPack }>(`/api/packs/${specialtyId}`);
      setActivePack(data.pack);
    } catch (err) {
      console.error('Failed loading specialty pack schema:', err);
      setActivePack(null);
    } finally {
      setPackLoading(false);
    }
  }, []);

  const refreshPacks = useCallback(
    async (preferredSpecialtyId?: string) => {
      try {
        const res = await apiFetch<{ packs: PackSummary[] }>('/api/packs');
        setPacks(res.packs);
        const target =
          preferredSpecialtyId &&
          res.packs.some((p) => p.specialty_id === preferredSpecialtyId)
            ? preferredSpecialtyId
            : res.packs.some((p) => p.specialty_id === activeSpecialtyId)
              ? activeSpecialtyId
              : res.packs[0]?.specialty_id || '';

        if (target) {
          setActiveSpecialtyIdState(target);
          await loadPackSchema(target);
        }
      } catch (err) {
        console.error('Failed fetching specialty packs:', err);
      }
    },
    [activeSpecialtyId, loadPackSchema]
  );

  const setActiveSpecialtyId = useCallback(
    (specialtyId: string) => {
      setActiveSpecialtyIdState(specialtyId);
      void loadPackSchema(specialtyId);
    },
    [loadPackSchema]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const me = await apiFetch<{ user: User; privacyPolicy: PrivacyPolicyContext }>(
          '/api/auth/me'
        );
        if (!mounted) return;
        setUser(me.user);
        setPrivacyPolicy(me.privacyPolicy);
        await refreshPacks(me.user.specialty_id);
      } catch {
        try {
          const policy = await apiFetch<{ privacyPolicy: PrivacyPolicyContext }>(
            '/api/auth/policy-status'
          );
          if (mounted) {
            setPrivacyPolicy(policy.privacyPolicy);
          }
        } catch {
          // ignore offline startup probe error
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const login = useCallback(
    async (email: string, password: string): Promise<User> => {
      const res = await apiFetch<{ user: User; privacyPolicy: PrivacyPolicyContext }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password })
        }
      );
      setUser(res.user);
      setPrivacyPolicy(res.privacyPolicy);
      await refreshPacks(res.user.specialty_id);
      return res.user;
    },
    [refreshPacks]
  );

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setActivePack(null);
    setPacks([]);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        privacyPolicy,
        loading,
        packs,
        activeSpecialtyId,
        activePack,
        packLoading,
        setActiveSpecialtyId,
        refreshPacks,
        login,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
