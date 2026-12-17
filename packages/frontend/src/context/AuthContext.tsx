// ========================================================================
// AuthContext
// Authentication state, user context, and multi-branch switching
// ========================================================================

import React, { createContext, useContext, useState, useEffect } from 'react';
import { api, ApiError, setApiAuthToken, setApiActiveBranchId, setApiActiveSchoolId } from '../api/client.js';
import { UserContext, Location } from '../types/index.js';
import {
  isDemoModeActive,
  setDemoModeActive,
  resetDemoData as resetDemoSandboxData,
  DEMO_USER_CONTEXT,
  DEMO_BRANCHES,
} from '../demo/demoSandbox.js';

interface AuthContextType {
  userContext: UserContext | null;
  loading: boolean;
  sessionError: string | null;
  branches: Location[];
  activeBranch: Location | null;
  isDemoMode: boolean;
  login: (schoolId: string, userId: string, password: string) => Promise<void>;
  logout: () => void;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  resetDemoData: () => void;
  switchBranch: (branchId: string) => Promise<void>;
  refreshContext: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LOCATION_READ_PERMISSIONS = new Set([
  'locations.view',
  'academics.view',
  'attendance.students.read',
  'exams.marks.read',
  'fees.read',
]);

function canReadBranches(context: UserContext | null | undefined): boolean {
  if (!context) return false;
  if (context.is_super_admin) return true;
  return (context.permissions || []).some(p => LOCATION_READ_PERMISSIONS.has(p.code));
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [userContext, setUserContext] = useState<UserContext | null>(null);
  const [branches, setBranches] = useState<Location[]>([]);
  const [activeBranch, setActiveBranch] = useState<Location | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => isDemoModeActive());
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const fetchBranches = async (schoolId: string | null, strict = false) => {
    if (!schoolId) {
      setBranches([]);
      setActiveBranch(null);
      return;
    }
    try {
      const list = await api.get<Location[]>('/locations', { school_id: schoolId });
      setBranches(list);
      return list;
    } catch (err) {
      // A valid session may lack locations.view. Branch names are optional
      // navigation metadata; keep the server-provided active location header.
      if (err instanceof ApiError && err.status === 403) {
        setBranches([]);
        setActiveBranch(null);
        return [];
      }
      console.error('Failed to load branches', err);
      if (strict) throw err;
      return [];
    }
  };

  const refreshContext = async () => {
    setLoading(true);
    setSessionError(null);
    if (isDemoModeActive()) {
      setUserContext(DEMO_USER_CONTEXT);
      setBranches(DEMO_BRANCHES);
      setActiveBranch(DEMO_BRANCHES[0]);
      setIsDemoMode(true);
      setLoading(false);
      return;
    }

    try {
      setApiActiveSchoolId(null);
      const context = await api.get<UserContext>('/auth/me');
      setUserContext(context);
      setApiActiveBranchId(context.active_location_id || null);

      if (context.school_id && canReadBranches(context)) {
        const branchList = await fetchBranches(context.school_id, true);
        if (branchList && context.active_location_id) {
          const matched = branchList.find(b => b.id === context.active_location_id);
          setActiveBranch(matched || branchList[0] || null);
        } else if (branchList && branchList.length > 0) {
          setActiveBranch(branchList[0]);
        }
      } else {
        setBranches([]);
        setActiveBranch(null);
      }
    } catch (err) {
      console.warn('Session refresh failed', err);
      setUserContext(null);
      if (err instanceof ApiError && err.status === 401) {
        logout();
      } else {
        setSessionError('Sesi belum dapat dimuat. Periksa koneksi lalu coba lagi.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isDemoModeActive()) {
      setIsDemoMode(true);
      setUserContext(DEMO_USER_CONTEXT);
      setBranches(DEMO_BRANCHES);
      setActiveBranch(DEMO_BRANCHES[0]);
      setLoading(false);
      return;
    }

    const savedToken = localStorage.getItem('sms_auth_token');
    if (savedToken) {
      setApiAuthToken(savedToken);
      refreshContext();
    } else {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleModeSwitch = async (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail || isDemoModeActive() || !userContext?.is_super_admin) return;
      if (detail.mode === 'school' && detail.schoolId) {
        setApiActiveSchoolId(detail.schoolId);
        const branchList = await fetchBranches(detail.schoolId);
        const nextBranch = branchList && branchList.length > 0 ? branchList[0] : null;
        setActiveBranch(nextBranch);
        setApiActiveBranchId(nextBranch?.id || null);
        setUserContext(prev => prev ? {
          ...prev,
          school_id: detail.schoolId,
          school_name: detail.schoolName || prev.school_name,
          active_location_id: nextBranch?.id,
        } : prev);
      } else if (detail.mode === 'platform') {
        setApiActiveSchoolId(null);
        await refreshContext();
      }
    };
    window.addEventListener('madrasaqu_switch_mode', handleModeSwitch);
    return () => window.removeEventListener('madrasaqu_switch_mode', handleModeSwitch);
  }, [userContext?.is_super_admin]);

  const enterDemoMode = () => {
    setDemoModeActive(true);
    setIsDemoMode(true);
    setApiAuthToken(null);
    setApiActiveBranchId(DEMO_BRANCHES[0].id);
    setUserContext(DEMO_USER_CONTEXT);
    setBranches(DEMO_BRANCHES);
    setActiveBranch(DEMO_BRANCHES[0]);
    setLoading(false);
  };

  const exitDemoMode = () => {
    setDemoModeActive(false);
    setIsDemoMode(false);
    logout();
  };

  const resetDemoData = () => {
    resetDemoSandboxData();
    setUserContext({ ...DEMO_USER_CONTEXT });
    setBranches([...DEMO_BRANCHES]);
    setActiveBranch(DEMO_BRANCHES[0]);
  };

  const login = async (schoolId: string, userId: string, password: string) => {
    setSessionError(null);
    // If was in demo mode, disable it for genuine login
    if (isDemoModeActive()) {
      setDemoModeActive(false);
      setIsDemoMode(false);
    }

    const res = await api.post<{ token: string; context: UserContext }>('/auth/login', {
      schoolId,
      userId,
      password,
    });
    setApiAuthToken(res.token);
    setApiActiveSchoolId(null);
    setUserContext(res.context);
    setApiActiveBranchId(res.context.active_location_id || null);

    if (res.context.school_id && canReadBranches(res.context)) {
      const branchList = await fetchBranches(res.context.school_id);
      if (branchList && res.context.active_location_id) {
        const matched = branchList.find(b => b.id === res.context.active_location_id);
        setActiveBranch(matched || branchList[0] || null);
      } else if (branchList && branchList.length > 0) {
        setActiveBranch(branchList[0]);
      }
    } else {
      setBranches([]);
      setActiveBranch(null);
    }
  };

  const logout = () => {
    setSessionError(null);
    if (isDemoModeActive()) {
      setDemoModeActive(false);
      setIsDemoMode(false);
    }
    setApiAuthToken(null);
    setApiActiveBranchId(null);
    setApiActiveSchoolId(null);
    setUserContext(null);
    setBranches([]);
    setActiveBranch(null);
  };

  const switchBranch = async (branchId: string) => {
    if (isDemoModeActive()) {
      const matched = branches.find(b => b.id === branchId) || branches[0];
      setActiveBranch(matched);
      if (userContext) {
        setUserContext({ ...userContext, active_location_id: branchId });
      }
      return;
    }

    const updated = await api.post<UserContext>('/auth/switch-branch', { locationId: branchId });
    setUserContext(updated);
    setApiActiveBranchId(branchId);
    const matched = branches.find(b => b.id === branchId);
    if (matched) setActiveBranch(matched);
  };

  return (
    <AuthContext.Provider
      value={{
        userContext,
        loading,
        sessionError,
        branches,
        activeBranch,
        isDemoMode,
        login,
        logout,
        enterDemoMode,
        exitDemoMode,
        resetDemoData,
        switchBranch,
        refreshContext,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
