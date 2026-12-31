import type { StoreProfile } from '../types';

export const DEFAULT_STORE_PROFILE: StoreProfile = {
  name: 'Garhwal Lights',
  tagline: 'Architectural & Decorative Lighting Showroom',
  gstin: '05AAACG1234F1Z8',
  phone: '+91 98970 12345',
  email: 'contact@garhwallights.in',
  address: 'Shivam Heights, Ramlila Maidan, Tilak Nagar, Sikar, Rajasthan 332001',
};

export interface AppDocumentSettings {
  adminTimeoutMinutes: number;
  invoiceTerms: string;
  quotationTerms: string;
}

export const DEFAULT_INVOICE_TERMS = [
  '1. Goods once sold can be returned or exchanged within 2 months in original condition.',
  '2. 1-2 Year Manufacturer Warranty on LED drivers, downlights & strip lights.',
  '3. Subject to Sikar Jurisdiction.',
].join('\n');

export const DEFAULT_QUOTATION_TERMS = [
  '1. This is a price estimate / quotation and not a tax invoice.',
  '2. Quoted prices are valid until {validUntil} and subject to stock availability.',
  '3. Delivery & installation schedule to be confirmed upon order confirmation.',
].join('\n');

export const DEFAULT_APP_SETTINGS: AppDocumentSettings = {
  adminTimeoutMinutes: 60,
  invoiceTerms: DEFAULT_INVOICE_TERMS,
  quotationTerms: DEFAULT_QUOTATION_TERMS,
};

export const STORE_PROFILE_STORAGE_KEY = 'store_profile';
export const APP_SETTINGS_STORAGE_KEY = 'gl_ims_app_settings';

export function cleanStoreDisplayName(name?: string): string {
  return (
    (name || DEFAULT_STORE_PROFILE.name)
      .replace(/\s*-\s*Retail\s*&\s*Showroom/gi, '')
      .replace(/\s*-\s*Retail\s*Showroom/gi, '')
      .replace(/\s*Retail\s*&\s*Showroom/gi, '')
      .replace(/\s*Retail\s*Showroom/gi, '')
      .trim() || DEFAULT_STORE_PROFILE.name
  );
}

export function getCachedStoreProfile(): StoreProfile {
  try {
    const raw = localStorage.getItem(STORE_PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_STORE_PROFILE,
        ...parsed,
      };
    }
  } catch {
    // ignore storage read error
  }
  return { ...DEFAULT_STORE_PROFILE };
}

export function setCachedStoreProfile(profile: StoreProfile): void {
  try {
    localStorage.setItem(STORE_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage write error
  }
}

export function getCachedAppSettings(): AppDocumentSettings {
  try {
    const raw = localStorage.getItem(APP_SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        ...DEFAULT_APP_SETTINGS,
        ...parsed,
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_APP_SETTINGS };
}

export function setCachedAppSettings(settings: AppDocumentSettings): void {
  try {
    localStorage.setItem(APP_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    if (settings.adminTimeoutMinutes > 0) {
      localStorage.setItem('gl_ims_admin_timeout_mins', String(settings.adminTimeoutMinutes));
    }
  } catch {
    // ignore
  }
}
