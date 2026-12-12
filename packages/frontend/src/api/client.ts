// ========================================================================
// API Client (Typed HTTP Client with Security Headers)
// ========================================================================

import { isDemoModeActive, handleDemoRequest } from '../demo/demoSandbox.js';

const rawApiUrl = (import.meta as any).env?.VITE_API_URL?.trim();
const API_BASE_URL = rawApiUrl ? `${rawApiUrl.replace(/\/$/, '')}/api/v1` : '/api/v1';

let authToken: string | null = localStorage.getItem('sms_auth_token');
let activeBranchId: string | null = localStorage.getItem('sms_active_branch_id');
let activeSchoolId: string | null = localStorage.getItem('sms_active_school_id');

export function setApiAuthToken(token: string | null) {
  authToken = token;
  if (token) {
    localStorage.setItem('sms_auth_token', token);
  } else {
    localStorage.removeItem('sms_auth_token');
  }
}

export function getApiAuthToken(): string | null {
  return authToken;
}

export function setApiActiveBranchId(branchId: string | null) {
  activeBranchId = branchId;
  if (branchId) {
    localStorage.setItem('sms_active_branch_id', branchId);
  } else {
    localStorage.removeItem('sms_active_branch_id');
  }
}

export function setApiActiveSchoolId(schoolId: string | null) {
  activeSchoolId = schoolId;
  if (schoolId) {
    localStorage.setItem('sms_active_school_id', schoolId);
  } else {
    localStorage.removeItem('sms_active_school_id');
  }
}

export class ApiError extends Error {
  code: string;
  status: number;
  details?: any;

  constructor(message: string, code = 'API_ERROR', status = 500, details?: any) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}, preserveEnvelope = false): Promise<T> {
  // If Interactive Demo Sandbox Mode is active, handle client-side without calling backend
  if (isDemoModeActive()) {
    const demoData = await handleDemoRequest<any>(endpoint, options);
    return (preserveEnvelope
      ? { success: true, data: demoData, total: Array.isArray(demoData) ? demoData.length : 0 }
      : demoData) as T;
  }

  const url = `${API_BASE_URL}${endpoint}`;
  const headers = new Headers(options.headers || {});

  headers.set('Content-Type', 'application/json');
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (activeBranchId) {
    headers.set('x-branch-id', activeBranchId);
  }
  if (activeSchoolId) {
    headers.set('x-school-id', activeSchoolId);
  }

  // AbortController with 30 second timeout to prevent UI hanging indefinitely
  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_resolve, reject) => {
    timeoutId = setTimeout(() => {
      controller.abort();
      reject(new ApiError('Permintaan melewati batas waktu. Periksa koneksi lalu coba lagi.', 'REQUEST_TIMEOUT', 408));
    }, 30000);
  });

  const config: RequestInit = {
    ...options,
    headers,
    signal: options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal,
  };

  let response: Response;
  let data: any;
  try {
    response = await Promise.race([fetch(url, config), timeout]);
    data = await Promise.race([response.json().catch(() => ({})), timeout]);
  } catch (err: any) {
    if (err instanceof ApiError) throw err;
    if (err.name === 'AbortError') {
      throw new ApiError('Permintaan dibatalkan atau melewati batas waktu.', 'REQUEST_TIMEOUT', 408);
    }
    throw new ApiError(err.message || 'Network connection error', 'NETWORK_ERROR', 0);
  } finally {
    clearTimeout(timeoutId!);
  }

  if (!response.ok || data.success === false) {
    let errorMsg = data?.error?.message || response.statusText || 'An error occurred';
    try {
      if (typeof errorMsg === 'string' && (errorMsg.startsWith('[') || errorMsg.startsWith('{'))) {
        const parsed = JSON.parse(errorMsg);
        if (Array.isArray(parsed)) {
          errorMsg = parsed.map((item: any) => `${item.path?.join('.') || 'Field'}: ${item.message}`).join('; ');
        } else if (parsed && typeof parsed === 'object' && parsed.message) {
          errorMsg = parsed.message;
        }
      }
    } catch {}
    const errorCode = data?.error?.code || `HTTP_${response.status}`;
    throw new ApiError(errorMsg, errorCode, response.status, data?.error?.details);
  }

  return (preserveEnvelope ? data : data.data) as T;
}

function withQuery(endpoint: string, params?: Record<string, any>): string {
  if (!params) return endpoint;
  const filtered = Object.entries(params).filter(([_, v]) => v !== undefined && v !== null && v !== '');
  return filtered.length > 0 ? `${endpoint}?${new URLSearchParams(filtered as any).toString()}` : endpoint;
}

export const api = {
  download: async (endpoint: string): Promise<Blob> => {
    const headers = new Headers();
    if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
    if (activeBranchId) headers.set('x-branch-id', activeBranchId);
    const response = await fetch(`${API_BASE_URL}${endpoint}`, { headers });
    if (!response.ok) throw new ApiError('Template tidak dapat diunduh', 'DOWNLOAD_ERROR', response.status);
    return response.blob();
  },
  get: <T>(endpoint: string, params?: Record<string, any>) => {
    return request<T>(withQuery(endpoint, params), { method: 'GET' });
  },
  getEnvelope: <T>(endpoint: string, params?: Record<string, any>) =>
    request<T>(withQuery(endpoint, params), { method: 'GET' }, true),

  post: <T>(endpoint: string, body?: any, options?: { idempotencyKey?: string }) => {
    return request<T>(endpoint, {
      method: 'POST',
      headers: options?.idempotencyKey ? { 'Idempotency-Key': options.idempotencyKey } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  },

  put: <T>(endpoint: string, body?: any) => {
    return request<T>(endpoint, {
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
  },

  delete: <T>(endpoint: string) => {
    return request<T>(endpoint, { method: 'DELETE' });
  },
};
