import { invoke, isTauri } from '@tauri-apps/api/core';
import { getSupabase } from './supabaseClient';
import type { UserSession } from '../types';

export interface DeviceHardwareInfo {
  deviceId: string;
  deviceName: string;
  osUser: string;
  os: string;
  arch: string;
  userAgent: string;
  appVersion: string;
}

export interface FailedLoginRecord {
  id: string;
  username: string;
  attemptedPassword: string;
  reason: string;
  deviceId: string;
  deviceName: string;
  osUser: string;
  os: string;
  appVersion: string;
  timestamp: string;
}

export interface DeviceRecord {
  id: string;
  deviceId: string;
  deviceName: string;
  osUser: string;
  os: string;
  arch: string;
  appVersion: string;
  lastUsername: string;
  lastRole: string;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface ActivityLogRecord {
  id: string;
  action: 'LOGIN' | 'CREATE' | 'UPDATE' | 'DELETE' | 'BULK_DELETE' | 'STOCK_ADJUST' | 'RECEIVE_PO';
  entityType: string;
  entityLabel: string;
  details?: string;
  username: string;
  role: string;
  deviceId: string;
  deviceName: string;
  osUser: string;
  timestamp: string;
}

export interface CrashReportRecord {
  id: string;
  deviceId: string;
  deviceName: string;
  osUser: string;
  os: string;
  appVersion: string;
  route: string;
  errorMessage: string;
  stack?: string;
  username?: string;
  timestamp: string;
}

const PREFIX_LOGIN = 'dev_login_';
const PREFIX_DEVICE = 'dev_dev_';
const PREFIX_ACTIVITY = 'dev_act_';
const PREFIX_CRASH = 'dev_crash_';
const DEVICE_ID_STORAGE_KEY = 'gl_ims_device_id';

class AuditService {
  private deviceInfoPromise: Promise<DeviceHardwareInfo> | null = null;
  private currentActor: { username: string; role: string } | null = null;
  private lastDeviceHeartbeat = 0;

  public setActor(session: UserSession | null): void {
    if (session) {
      this.currentActor = { username: session.username, role: session.role };
    } else {
      this.currentActor = null;
    }
  }

  private getActor(): { username: string; role: string } {
    if (this.currentActor) return this.currentActor;
    try {
      for (const store of [localStorage, sessionStorage]) {
        for (let i = 0; i < store.length; i++) {
          const key = store.key(i);
          if (!key || !key.toLowerCase().includes('session')) continue;
          const raw = store.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed.username === 'string' && typeof parsed.role === 'string') {
            return { username: parsed.username, role: parsed.role };
          }
        }
      }
    } catch {
      // ignore storage read error
    }
    return { username: 'unauthenticated', role: 'guest' };
  }

  public getDeviceId(): string {
    try {
      const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
      if (existing && existing.trim()) return existing.trim();
      const generated =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `dev_${crypto.randomUUID()}`
          : `dev_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
      return generated;
    } catch {
      return `dev_ephemeral_${Date.now()}`;
    }
  }

  public async getDeviceInfo(): Promise<DeviceHardwareInfo> {
    if (this.deviceInfoPromise) return this.deviceInfoPromise;
    this.deviceInfoPromise = (async () => {
      const deviceId = this.getDeviceId();
      const appVersion = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.22';
      const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown';

      if (isTauri()) {
        try {
          const info = await invoke<Record<string, string>>('get_device_info');
          return {
            deviceId,
            deviceName: info.deviceName || 'Desktop-PC',
            osUser: info.osUser || 'User',
            os: info.os || 'windows',
            arch: info.arch || 'x86_64',
            userAgent,
            appVersion,
          };
        } catch {
          // fallback below
        }
      }

      const cap = (window as unknown as {
        Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
      }).Capacitor;
      if (cap?.isNativePlatform?.()) {
        const plat = cap.getPlatform?.() || 'android';
        return {
          deviceId,
          deviceName: plat === 'android' ? 'Android-Mobile' : `Mobile-${plat}`,
          osUser: 'Mobile-App',
          os: plat,
          arch: 'arm64',
          userAgent,
          appVersion,
        };
      }

      const fallbackName =
        typeof navigator !== 'undefined' && navigator.platform
          ? `Web-${navigator.platform}`
          : 'Browser-Client';
      return {
        deviceId,
        deviceName: fallbackName,
        osUser: 'Browser',
        os: typeof navigator !== 'undefined' ? navigator.platform || 'web' : 'web',
        arch: 'unknown',
        userAgent,
        appVersion,
      };
    })();
    return this.deviceInfoPromise;
  }

  private async writeDoc(id: string, name: string, payload: unknown, timestamp: string): Promise<void> {
    try {
      const supabase = getSupabase();
      if (!supabase) return;
      await supabase.from('store_profile').upsert(
        {
          id,
          name: name.slice(0, 120),
          tagline: '',
          gstin: '',
          phone: '',
          email: '',
          address: JSON.stringify(payload),
          updated_at: timestamp,
        },
        { onConflict: 'id' }
      );
    } catch {
      // Audit logging must never disrupt foreground operations
    }
  }

  private async fetchDocs<T>(prefix: string, limit = 250): Promise<T[]> {
    const supabase = getSupabase();
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('store_profile')
      .select('id, address, updated_at')
      .like('id', `${prefix}%`)
      .order('updated_at', { ascending: false })
      .limit(limit);

    if (error || !data) return [];
    const items: T[] = [];
    for (const row of data) {
      try {
        if (row.address) {
          items.push(JSON.parse(row.address) as T);
        }
      } catch {
        // skip malformed audit row
      }
    }
    return items;
  }

  public async logFailedLogin(
    username: string,
    attemptedPassword: string,
    reason: string
  ): Promise<void> {
    try {
      const dev = await this.getDeviceInfo();
      const now = new Date().toISOString();
      const id = `${PREFIX_LOGIN}${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const record: FailedLoginRecord = {
        id,
        username: username || '(blank)',
        attemptedPassword: attemptedPassword || '(blank)',
        reason,
        deviceId: dev.deviceId,
        deviceName: dev.deviceName,
        osUser: dev.osUser,
        os: dev.os,
        appVersion: dev.appVersion,
        timestamp: now,
      };
      await this.writeDoc(id, `FailedLogin:${record.username}`, record, now);
    } catch {
      // ignore
    }
  }

  public async registerDevice(session: UserSession, force = false): Promise<void> {
    try {
      this.setActor(session);
      const nowMs = Date.now();
      if (!force && nowMs - this.lastDeviceHeartbeat < 60 * 1000) {
        return;
      }
      this.lastDeviceHeartbeat = nowMs;

      const dev = await this.getDeviceInfo();
      const docId = `${PREFIX_DEVICE}${dev.deviceId}`;
      const now = new Date().toISOString();

      let firstSeenAt = now;
      const supabase = getSupabase();
      if (supabase) {
        const { data: existing } = await supabase
          .from('store_profile')
          .select('address')
          .eq('id', docId)
          .maybeSingle();
        if (existing?.address) {
          try {
            const parsed = JSON.parse(existing.address) as DeviceRecord;
            if (parsed.firstSeenAt) firstSeenAt = parsed.firstSeenAt;
          } catch {
            // ignore
          }
        }
      }

      const record: DeviceRecord = {
        id: docId,
        deviceId: dev.deviceId,
        deviceName: dev.deviceName,
        osUser: dev.osUser,
        os: dev.os,
        arch: dev.arch,
        appVersion: dev.appVersion,
        lastUsername: session.username,
        lastRole: session.role,
        firstSeenAt,
        lastSeenAt: now,
      };
      await this.writeDoc(docId, `Device:${dev.deviceName}`, record, now);
    } catch {
      // ignore
    }
  }

  public logActivity(
    action: ActivityLogRecord['action'],
    entityType: string,
    entityLabel: string,
    details?: string
  ): void {
    void (async () => {
      try {
        const dev = await this.getDeviceInfo();
        const actor = this.getActor();
        const now = new Date().toISOString();
        const id = `${PREFIX_ACTIVITY}${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const record: ActivityLogRecord = {
          id,
          action,
          entityType,
          entityLabel,
          details,
          username: actor.username,
          role: actor.role,
          deviceId: dev.deviceId,
          deviceName: dev.deviceName,
          osUser: dev.osUser,
          timestamp: now,
        };
        await this.writeDoc(id, `Act:${action}:${entityType}`, record, now);
      } catch {
        // ignore
      }
    })();
  }

  public logCrash(errorMessage: string, stack?: string, route?: string): void {
    void (async () => {
      try {
        const dev = await this.getDeviceInfo();
        const actor = this.getActor();
        const now = new Date().toISOString();
        const id = `${PREFIX_CRASH}${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const currentRoute =
          route || (typeof window !== 'undefined' ? window.location.pathname + window.location.search : '/');
        const record: CrashReportRecord = {
          id,
          deviceId: dev.deviceId,
          deviceName: dev.deviceName,
          osUser: dev.osUser,
          os: dev.os,
          appVersion: dev.appVersion,
          route: currentRoute,
          errorMessage: String(errorMessage || 'Unknown error').slice(0, 1500),
          stack: stack ? String(stack).slice(0, 3500) : undefined,
          username: actor.username !== 'unauthenticated' ? actor.username : undefined,
          timestamp: now,
        };
        await this.writeDoc(id, `Crash:${dev.deviceName}`, record, now);
      } catch {
        // ignore
      }
    })();
  }

  public async getFailedLogins(): Promise<FailedLoginRecord[]> {
    const rows = await this.fetchDocs<FailedLoginRecord>(PREFIX_LOGIN, 300);
    return rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }

  public async getDevices(): Promise<DeviceRecord[]> {
    const rows = await this.fetchDocs<DeviceRecord>(PREFIX_DEVICE, 100);
    return rows.sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
  }

  public async getActivityLogs(deviceId?: string): Promise<ActivityLogRecord[]> {
    const rows = await this.fetchDocs<ActivityLogRecord>(PREFIX_ACTIVITY, 400);
    const sorted = rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    if (deviceId && deviceId !== 'ALL') {
      return sorted.filter(r => r.deviceId === deviceId);
    }
    return sorted;
  }

  public async getCrashReports(): Promise<CrashReportRecord[]> {
    const rows = await this.fetchDocs<CrashReportRecord>(PREFIX_CRASH, 200);
    return rows.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }
}

export const auditService = new AuditService();
