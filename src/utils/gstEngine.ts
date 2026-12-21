import type { Customer, Product, Purchase, Sale, Supplier } from '../types';

export const INDIAN_STATE_CODES: Record<string, string> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Daman & Diu',
  '26': 'Dadra & Nagar Haveli',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh (Old)',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
};

export const SORTED_STATE_ENTRIES: Array<[string, string]> = Object.entries(
  INDIAN_STATE_CODES
).sort(([a], [b]) => Number(a) - Number(b));

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export interface CategoryHsnConfig {
  hsn: string;
  description: string;
  uqc: string;
}

export const DEFAULT_CATEGORY_HSN: Record<string, CategoryHsnConfig> = {
  'Chandeliers': { hsn: '940510', description: 'Chandeliers & Ceiling Light Fittings', uqc: 'PCS-PIECES' },
  'COB & Downlights': { hsn: '940540', description: 'LED COB & Recessed Downlights', uqc: 'PCS-PIECES' },
  'Track Lighting': { hsn: '940540', description: 'Architectural Track Luminaires', uqc: 'PCS-PIECES' },
  'Strip & Profile Lights': { hsn: '940540', description: 'LED Strip & Aluminium Profile Lights', uqc: 'MTR-METERS' },
  'Drivers & Power': { hsn: '850440', description: 'LED Power Supplies & Static Converters', uqc: 'PCS-PIECES' },
  'Outdoor & Facade': { hsn: '940540', description: 'Outdoor & Facade Lighting Fixtures', uqc: 'PCS-PIECES' },
  'Decorative Pendants': { hsn: '940510', description: 'Decorative Pendant & Hanging Lamps', uqc: 'PCS-PIECES' },
  'Switches & Automation': { hsn: '853650', description: 'Electrical Switches & Smart Dimmers', uqc: 'PCS-PIECES' },
  'Bulbs & Tubes': { hsn: '853950', description: 'LED Lamps, Bulbs & Tubes', uqc: 'PCS-PIECES' },
  'Other Fixtures': { hsn: '940599', description: 'Other Electric Lamps & Lighting Parts', uqc: 'PCS-PIECES' },
  'General': { hsn: '940540', description: 'Electric Luminaires & Lighting Fittings', uqc: 'PCS-PIECES' },
};

const HSN_STORAGE_KEY = 'gst_category_hsn_map_v1';
const HOME_STATE_STORAGE_KEY = 'gst_home_state_code_v2';
const LEGACY_HOME_STATE_STORAGE_KEY = 'gst_home_state_code_v1';

export function getCategoryHsnMap(): Record<string, CategoryHsnConfig> {
  try {
    const saved = localStorage.getItem(HSN_STORAGE_KEY);
    if (saved) {
      return { ...DEFAULT_CATEGORY_HSN, ...JSON.parse(saved) };
    }
  } catch {
    // ignore storage read error
  }
  return { ...DEFAULT_CATEGORY_HSN };
}

export function saveCategoryHsnMap(map: Record<string, CategoryHsnConfig>): void {
  try {
    localStorage.setItem(HSN_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage write error
  }
}

export function unitToUqc(unit?: string): string {
  const u = (unit || 'pcs').toLowerCase();
  if (u === 'meters' || u === 'm' || u === 'mtr') return 'MTR-METERS';
  if (u === 'boxes' || u === 'box') return 'BOX-BOXES';
  if (u === 'sets' || u === 'set') return 'SET-SETS';
  if (u === 'rolls' || u === 'rol') return 'ROL-ROLLS';
  return 'PCS-PIECES';
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function formatInr(amount: number): string {
  const rounded = round2(amount);
  return rounded.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function isValidGstin(gstin?: string | null): boolean {
  if (!gstin) return false;
  const clean = gstin.trim().toUpperCase();
  if (!GSTIN_REGEX.test(clean)) return false;
  return Boolean(INDIAN_STATE_CODES[clean.slice(0, 2)]);
}

export function detectStateCodeFromAddress(address?: string | null): string | null {
  if (!address) return null;
  const lower = address.toLowerCase();

  // Match full state names using word boundaries so e.g. "Bihari" does not match "Bihar"
  for (const [code, name] of SORTED_STATE_ENTRIES) {
    const cleanName = name.replace(/\s*\(old\)/i, '').trim().toLowerCase();
    const escaped = cleanName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');
    if (regex.test(lower)) return code;
  }

  // City / District shortcuts
  if (
    /\b(sikar|jaipur|jodhpur|udaipur|kota|ajmer|bikaner|alwar|jhunjhunu|churu|nagaur|fatehpur|laxmangarh|ringas|reengus|neem ka thana|srimadhopur|khandela|losal|pali|bhilwara|tonk|dausa)\b/i.test(
      lower
    )
  ) {
    return '08';
  }
  if (/\b(dehradun|haridwar|rishikesh|nainital|haldwani)\b/i.test(lower)) return '05';
  if (/\b(gurgaon|gurugram|faridabad|panipat|hisar|rohtak|ambala)\b/i.test(lower)) return '06';
  if (/\b(new delhi|delhi|dwarka|rohini)\b/i.test(lower)) return '07';
  if (/\b(noida|lucknow|kanpur|agra|varanasi|ghaziabad|meerut)\b/i.test(lower)) return '09';
  if (/\b(mumbai|pune|nagpur|thane|nashik)\b/i.test(lower)) return '27';
  if (/\b(ahmedabad|surat|vadodara|rajkot)\b/i.test(lower)) return '24';
  if (/\b(bengaluru|bangalore|mysore|mangalore)\b/i.test(lower)) return '29';
  return null;
}

export interface StoreGstProfile {
  name: string;
  gstin: string;
  address: string;
  phone: string;
  gstinStateCode: string | null;
  addressStateCode: string | null;
  homeStateCode: string;
  homeStateName: string;
  hasStateMismatchWarning: boolean;
}

export function getStoreGstProfile(): StoreGstProfile {
  let name = 'Garhwal Lights';
  let gstin = '05AAACG1234F1Z8';
  let address = 'Shivam Heights, Ramlila Maidan, Tilak Nagar, Sikar, Rajasthan 332001';
  let phone = '+91 98970 12345';

  try {
    const stored = localStorage.getItem('store_profile');
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed.name) name = parsed.name;
      if (parsed.gstin) gstin = String(parsed.gstin).trim().toUpperCase();
      if (parsed.address) address = parsed.address;
      if (parsed.phone) phone = parsed.phone;
    }
  } catch {
    // fallback to defaults
  }

  const gstinPrefix = gstin.slice(0, 2);
  const gstinStateCode = INDIAN_STATE_CODES[gstinPrefix] ? gstinPrefix : null;
  const addressStateCode = detectStateCodeFromAddress(address);
  const isPlaceholderGstin = gstin === '05AAACG1234F1Z8';

  let overrideCode: string | null = null;
  try {
    // Clear legacy key that could have been defaulted to '10' due to JS key ordering
    if (localStorage.getItem(LEGACY_HOME_STATE_STORAGE_KEY)) {
      localStorage.removeItem(LEGACY_HOME_STATE_STORAGE_KEY);
    }
    const savedOverride = localStorage.getItem(HOME_STATE_STORAGE_KEY);
    if (savedOverride && INDIAN_STATE_CODES[savedOverride]) {
      overrideCode = savedOverride;
    }
  } catch {
    // ignore
  }

  // Keep Rajasthan ('08') by default for Sikar showroom unless explicitly overridden or valid non-placeholder GSTIN/address state exists
  const homeStateCode =
    overrideCode ||
    addressStateCode ||
    (isPlaceholderGstin ? '08' : gstinStateCode) ||
    '08';
  const homeStateName = INDIAN_STATE_CODES[homeStateCode] || 'Rajasthan';
  const hasStateMismatchWarning = Boolean(
    !isPlaceholderGstin &&
      gstinStateCode &&
      addressStateCode &&
      gstinStateCode !== addressStateCode &&
      !overrideCode
  );

  return {
    name,
    gstin,
    address,
    phone,
    gstinStateCode,
    addressStateCode,
    homeStateCode,
    homeStateName,
    hasStateMismatchWarning,
  };
}

export function saveHomeStateOverride(code: string | null): void {
  try {
    if (!code) {
      localStorage.removeItem(HOME_STATE_STORAGE_KEY);
    } else {
      localStorage.setItem(HOME_STATE_STORAGE_KEY, code);
    }
  } catch {
    // ignore
  }
}

export type Gstr1TableType = 'B2B' | 'B2CL' | 'B2CS' | 'NIL';

export interface ProcessedGstSale {
  sale: Sale;
  invoiceDateFormatted: string;
  customerGstin: string;
  customerAddress: string;
  hasCustomerGstinInput: boolean;
  isValidCustomerGstin: boolean;
  posCode: string;
  posName: string;
  isInterState: boolean;
  taxRate: number;
  taxableValue: number;
  igst: number;
  cgst: number;
  sgst: number;
  cess: number;
  totalTax: number;
  invoiceValue: number;
  tableType: Gstr1TableType;
  issues: string[];
}

export interface B2csConsolidatedRow {
  key: string;
  type: 'OE';
  posCode: string;
  posName: string;
  rate: number;
  invoiceCount: number;
  taxableValue: number;
  igst: number;
  cgst: number;
  sgst: number;
  cess: number;
  totalTax: number;
  totalValue: number;
}

export interface HsnSummaryRow {
  key: string;
  hsnCode: string;
  description: string;
  uqc: string;
  rate: number;
  totalQty: number;
  totalValue: number;
  taxableValue: number;
  igst: number;
  cgst: number;
  sgst: number;
  cess: number;
  totalTax: number;
}

export interface NilSummaryRow {
  description: string;
  nilRatedAmount: number;
  exemptedAmount: number;
  nonGstAmount: number;
  voucherCount: number;
}

export interface DocIssuedRow {
  natureOfDocument: string;
  srNoFrom: string;
  srNoTo: string;
  totalNumber: number;
  cancelled: number;
  netIssued: number;
}

export interface Gstr1SectionRow {
  id: 'B2B' | 'B2CL' | 'B2CS' | 'NIL' | 'HSN' | 'DOC';
  tableCode: string;
  particulars: string;
  description: string;
  voucherCount: number;
  taxableValue: number;
  igst: number;
  cgst: number;
  sgst: number;
  cess: number;
  totalTax: number;
  invoiceAmount: number;
}

export interface Gstr1Report {
  store: StoreGstProfile;
  period: {
    from: string;
    to: string;
    label: string;
    fp: string;
  };
  voucherStats: {
    totalVouchers: number;
    includedInReturns: number;
    taxableVouchers: number;
    exemptVouchers: number;
    b2bCount: number;
    b2clCount: number;
    b2csCount: number;
    uncertainCount: number;
  };
  sectionSummary: Gstr1SectionRow[];
  processedSales: ProcessedGstSale[];
  b2bInvoices: ProcessedGstSale[];
  b2clInvoices: ProcessedGstSale[];
  b2csInvoices: ProcessedGstSale[];
  nilInvoices: ProcessedGstSale[];
  uncertainInvoices: ProcessedGstSale[];
  b2csConsolidated: B2csConsolidatedRow[];
  nilSummary: NilSummaryRow[];
  hsnSummary: HsnSummaryRow[];
  docSummary: DocIssuedRow[];
  gstr3bSummary: {
    outwardTaxableValue: number;
    igst: number;
    cgst: number;
    sgst: number;
    cess: number;
    totalTaxLiability: number;
    nilExemptSupply: number;
  };
  totals: {
    taxableValue: number;
    igst: number;
    cgst: number;
    sgst: number;
    cess: number;
    totalTax: number;
    invoiceAmount: number;
  };
}

export function buildGstr1Report(
  sales: Sale[],
  customers: Customer[],
  products: Product[],
  periodFrom: string,
  periodTo: string,
  periodLabel: string
): Gstr1Report {
  const store = getStoreGstProfile();
  const hsnMap = getCategoryHsnMap();

  const customerMap = new Map<string, Customer>();
  customers.forEach(c => customerMap.set(c.id, c));

  const productMap = new Map<string, Product>();
  products.forEach(p => productMap.set(p.id, p));

  const fromDate = new Date(`${periodFrom}T00:00:00`);
  const toDate = new Date(`${periodTo}T23:59:59.999`);

  const periodSales = sales
    .filter(s => {
      if (s.isNonGst || (s.invoiceNumber && s.invoiceNumber.startsWith('NG-'))) {
        return false;
      }
      const d = new Date(s.createdAt);
      return d >= fromDate && d <= toDate;
    })
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

  const processedSales: ProcessedGstSale[] = [];
  const b2bInvoices: ProcessedGstSale[] = [];
  const b2clInvoices: ProcessedGstSale[] = [];
  const b2csInvoices: ProcessedGstSale[] = [];
  const nilInvoices: ProcessedGstSale[] = [];
  const uncertainInvoices: ProcessedGstSale[] = [];

  const b2csMap = new Map<string, B2csConsolidatedRow>();
  const hsnAccMap = new Map<string, HsnSummaryRow>();

  for (const sale of periodSales) {
    const linkedCustomer = sale.customerId ? customerMap.get(sale.customerId) : undefined;
    const rawGstin = (sale.customerGstin || linkedCustomer?.gstin || '').trim().toUpperCase();
    const customerAddress = (sale.customerAddress || linkedCustomer?.address || '').trim();
    const hasCustomerGstinInput = rawGstin.length > 0;
    const validCustomerGstin = isValidGstin(rawGstin);

    const issues: string[] = [];
    if (hasCustomerGstinInput && !validCustomerGstin) {
      issues.push(`Invalid Customer GSTIN format ("${rawGstin}") — classified as unregistered B2C until corrected.`);
    }

    let posCode = store.homeStateCode;
    if (validCustomerGstin) {
      posCode = rawGstin.slice(0, 2);
    } else {
      const detected = detectStateCodeFromAddress(customerAddress);
      if (detected) posCode = detected;
    }
    const posName = INDIAN_STATE_CODES[posCode] || 'Rajasthan';
    const isInterState = posCode !== store.homeStateCode;

    const invoiceValue = round2(sale.grandTotal || 0);
    const totalTax = round2(sale.taxAmount || 0);
    const effectiveRate = totalTax > 0 ? (sale.taxRate || 18) : 0;
    const taxableValue = round2(Math.max(0, invoiceValue - totalTax));

    if ((sale.taxRate || 0) > 0 && invoiceValue > 0 && totalTax === 0) {
      issues.push(`Tax rate is ${sale.taxRate}% but Tax Amount is ₹0.00 — placed under Nil/Exempt.`);
    }

    let igst = 0;
    let cgst = 0;
    let sgst = 0;

    if (totalTax > 0) {
      if (isInterState) {
        igst = totalTax;
      } else {
        cgst = round2(totalTax / 2);
        sgst = round2(totalTax - cgst);
      }
    }

    let tableType: Gstr1TableType = 'B2CS';
    if (totalTax === 0) {
      tableType = 'NIL';
    } else if (validCustomerGstin) {
      tableType = 'B2B';
    } else if (isInterState && invoiceValue > 250000) {
      tableType = 'B2CL';
    } else {
      tableType = 'B2CS';
    }

    const d = new Date(sale.createdAt);
    const invoiceDateFormatted = `${String(d.getDate()).padStart(2, '0')}-${d.toLocaleString('en-US', { month: 'short' })}-${String(d.getFullYear()).slice(-2)}`;

    const processed: ProcessedGstSale = {
      sale,
      invoiceDateFormatted,
      customerGstin: rawGstin,
      customerAddress,
      hasCustomerGstinInput,
      isValidCustomerGstin: validCustomerGstin,
      posCode,
      posName,
      isInterState,
      taxRate: effectiveRate,
      taxableValue,
      igst,
      cgst,
      sgst,
      cess: 0,
      totalTax,
      invoiceValue,
      tableType,
      issues,
    };

    processedSales.push(processed);
    if (issues.length > 0) uncertainInvoices.push(processed);

    if (tableType === 'B2B') b2bInvoices.push(processed);
    else if (tableType === 'B2CL') b2clInvoices.push(processed);
    else if (tableType === 'B2CS') {
      b2csInvoices.push(processed);
      const b2csKey = `${posCode}_${effectiveRate}`;
      const existingB2cs = b2csMap.get(b2csKey);
      if (existingB2cs) {
        existingB2cs.invoiceCount += 1;
        existingB2cs.taxableValue = round2(existingB2cs.taxableValue + taxableValue);
        existingB2cs.igst = round2(existingB2cs.igst + igst);
        existingB2cs.cgst = round2(existingB2cs.cgst + cgst);
        existingB2cs.sgst = round2(existingB2cs.sgst + sgst);
        existingB2cs.totalTax = round2(existingB2cs.totalTax + totalTax);
        existingB2cs.totalValue = round2(existingB2cs.totalValue + invoiceValue);
      } else {
        b2csMap.set(b2csKey, {
          key: b2csKey,
          type: 'OE',
          posCode,
          posName,
          rate: effectiveRate,
          invoiceCount: 1,
          taxableValue,
          igst,
          cgst,
          sgst,
          cess: 0,
          totalTax,
          totalValue: invoiceValue,
        });
      }
    } else {
      nilInvoices.push(processed);
    }

    const items = sale.items || [];
    const itemsTotalSum = items.reduce((sum, item) => sum + (item.total || 0), 0);

    if (items.length > 0) {
      let runningTaxable = 0;
      let runningIgst = 0;
      let runningCgst = 0;
      let runningSgst = 0;
      let runningVal = 0;

      items.forEach((item, idx) => {
        const isLast = idx === items.length - 1;
        const share = itemsTotalSum > 0 ? (item.total || 0) / itemsTotalSum : 1 / items.length;

        const itemTaxable = isLast ? round2(taxableValue - runningTaxable) : round2(taxableValue * share);
        const itemIgst = isLast ? round2(igst - runningIgst) : round2(igst * share);
        const itemCgst = isLast ? round2(cgst - runningCgst) : round2(cgst * share);
        const itemSgst = isLast ? round2(sgst - runningSgst) : round2(sgst * share);
        const itemVal = isLast ? round2(invoiceValue - runningVal) : round2(invoiceValue * share);

        runningTaxable = round2(runningTaxable + itemTaxable);
        runningIgst = round2(runningIgst + itemIgst);
        runningCgst = round2(runningCgst + itemCgst);
        runningSgst = round2(runningSgst + itemSgst);
        runningVal = round2(runningVal + itemVal);

        const prod = productMap.get(item.productId);
        const category = prod?.category || 'General';
        const cfg = hsnMap[category] || hsnMap['General'] || DEFAULT_CATEGORY_HSN['General'];
        const uqc = item.unit ? unitToUqc(item.unit) : cfg.uqc;
        const hsnKey = `${cfg.hsn}_${uqc}_${effectiveRate}`;

        const existingHsn = hsnAccMap.get(hsnKey);
        if (existingHsn) {
          existingHsn.totalQty = round2(existingHsn.totalQty + (item.quantity || 0));
          existingHsn.totalValue = round2(existingHsn.totalValue + itemVal);
          existingHsn.taxableValue = round2(existingHsn.taxableValue + itemTaxable);
          existingHsn.igst = round2(existingHsn.igst + itemIgst);
          existingHsn.cgst = round2(existingHsn.cgst + itemCgst);
          existingHsn.sgst = round2(existingHsn.sgst + itemSgst);
          existingHsn.totalTax = round2(existingHsn.totalTax + itemIgst + itemCgst + itemSgst);
        } else {
          hsnAccMap.set(hsnKey, {
            key: hsnKey,
            hsnCode: cfg.hsn,
            description: cfg.description,
            uqc,
            rate: effectiveRate,
            totalQty: item.quantity || 0,
            totalValue: itemVal,
            taxableValue: itemTaxable,
            igst: itemIgst,
            cgst: itemCgst,
            sgst: itemSgst,
            cess: 0,
            totalTax: round2(itemIgst + itemCgst + itemSgst),
          });
        }
      });
    }
  }

  const sumGroup = (list: ProcessedGstSale[]) => ({
    count: list.length,
    taxableValue: round2(list.reduce((s, x) => s + x.taxableValue, 0)),
    igst: round2(list.reduce((s, x) => s + x.igst, 0)),
    cgst: round2(list.reduce((s, x) => s + x.cgst, 0)),
    sgst: round2(list.reduce((s, x) => s + x.sgst, 0)),
    cess: 0,
    totalTax: round2(list.reduce((s, x) => s + x.totalTax, 0)),
    invoiceAmount: round2(list.reduce((s, x) => s + x.invoiceValue, 0)),
  });

  const b2bSum = sumGroup(b2bInvoices);
  const b2clSum = sumGroup(b2clInvoices);
  const b2csSum = sumGroup(b2csInvoices);
  const nilSum = sumGroup(nilInvoices);

  const hsnSummary = Array.from(hsnAccMap.values()).sort((a, b) => a.hsnCode.localeCompare(b.hsnCode) || b.rate - a.rate);
  const hsnTotals = {
    taxableValue: round2(hsnSummary.reduce((s, x) => s + x.taxableValue, 0)),
    igst: round2(hsnSummary.reduce((s, x) => s + x.igst, 0)),
    cgst: round2(hsnSummary.reduce((s, x) => s + x.cgst, 0)),
    sgst: round2(hsnSummary.reduce((s, x) => s + x.sgst, 0)),
    totalTax: round2(hsnSummary.reduce((s, x) => s + x.totalTax, 0)),
    totalValue: round2(hsnSummary.reduce((s, x) => s + x.totalValue, 0)),
  };

  const nilBreakdown = [
    {
      description: 'Inter-State supplies to registered persons',
      list: nilInvoices.filter(x => x.isInterState && x.isValidCustomerGstin),
    },
    {
      description: 'Intra-State supplies to registered persons',
      list: nilInvoices.filter(x => !x.isInterState && x.isValidCustomerGstin),
    },
    {
      description: 'Inter-State supplies to unregistered persons',
      list: nilInvoices.filter(x => x.isInterState && !x.isValidCustomerGstin),
    },
    {
      description: 'Intra-State supplies to unregistered persons',
      list: nilInvoices.filter(x => !x.isInterState && !x.isValidCustomerGstin),
    },
  ];

  const nilSummary: NilSummaryRow[] = nilBreakdown.map(b => ({
    description: b.description,
    nilRatedAmount: round2(b.list.reduce((s, x) => s + x.invoiceValue, 0)),
    exemptedAmount: 0,
    nonGstAmount: 0,
    voucherCount: b.list.length,
  }));

  const invoiceNumbers = processedSales.map(p => p.sale.invoiceNumber).filter(Boolean);
  const docSummary: DocIssuedRow[] = invoiceNumbers.length > 0
    ? [{
        natureOfDocument: 'Invoices for outward supply',
        srNoFrom: invoiceNumbers[0],
        srNoTo: invoiceNumbers[invoiceNumbers.length - 1],
        totalNumber: invoiceNumbers.length,
        cancelled: 0,
        netIssued: invoiceNumbers.length,
      }]
    : [];

  const sectionSummary: Gstr1SectionRow[] = [
    {
      id: 'B2B',
      tableCode: '4A, 4B, 4C, 6B, 6C',
      particulars: 'B2B Invoices - 4A, 4B, 4C, 6B, 6C',
      description: 'Taxable supplies made to registered dealers (with GSTIN)',
      voucherCount: b2bSum.count,
      taxableValue: b2bSum.taxableValue,
      igst: b2bSum.igst,
      cgst: b2bSum.cgst,
      sgst: b2bSum.sgst,
      cess: 0,
      totalTax: b2bSum.totalTax,
      invoiceAmount: b2bSum.invoiceAmount,
    },
    {
      id: 'B2CL',
      tableCode: '5A, 5B',
      particulars: 'B2C (Large) Invoices - 5A, 5B',
      description: 'Inter-State supplies > ₹2,50,000 to unregistered customers',
      voucherCount: b2clSum.count,
      taxableValue: b2clSum.taxableValue,
      igst: b2clSum.igst,
      cgst: b2clSum.cgst,
      sgst: b2clSum.sgst,
      cess: 0,
      totalTax: b2clSum.totalTax,
      invoiceAmount: b2clSum.invoiceAmount,
    },
    {
      id: 'B2CS',
      tableCode: '7',
      particulars: 'B2C (Small) Invoices - 7',
      description: 'Consolidated retail & Intra-State unregistered supplies',
      voucherCount: b2csSum.count,
      taxableValue: b2csSum.taxableValue,
      igst: b2csSum.igst,
      cgst: b2csSum.cgst,
      sgst: b2csSum.sgst,
      cess: 0,
      totalTax: b2csSum.totalTax,
      invoiceAmount: b2csSum.invoiceAmount,
    },
    {
      id: 'NIL',
      tableCode: '8',
      particulars: 'Nil Rated, Exempted & Non-GST - 8',
      description: 'Zero-tax / Exempted outward supplies',
      voucherCount: nilSum.count,
      taxableValue: nilSum.taxableValue,
      igst: 0,
      cgst: 0,
      sgst: 0,
      cess: 0,
      totalTax: 0,
      invoiceAmount: nilSum.invoiceAmount,
    },
    {
      id: 'HSN',
      tableCode: '12',
      particulars: 'HSN-wise Summary of Outward Supplies - 12',
      description: `${hsnSummary.length} HSN/SAC group(s) reconciled with outward sales`,
      voucherCount: hsnSummary.length,
      taxableValue: hsnTotals.taxableValue,
      igst: hsnTotals.igst,
      cgst: hsnTotals.cgst,
      sgst: hsnTotals.sgst,
      cess: 0,
      totalTax: hsnTotals.totalTax,
      invoiceAmount: hsnTotals.totalValue,
    },
    {
      id: 'DOC',
      tableCode: '13',
      particulars: 'Documents Issued - 13',
      description: invoiceNumbers.length > 0 ? `Series ${invoiceNumbers[0]} to ${invoiceNumbers[invoiceNumbers.length - 1]}` : 'No invoices issued',
      voucherCount: invoiceNumbers.length,
      taxableValue: 0,
      igst: 0,
      cgst: 0,
      sgst: 0,
      cess: 0,
      totalTax: 0,
      invoiceAmount: 0,
    },
  ];

  const totals = {
    taxableValue: round2(b2bSum.taxableValue + b2clSum.taxableValue + b2csSum.taxableValue + nilSum.taxableValue),
    igst: round2(b2bSum.igst + b2clSum.igst + b2csSum.igst),
    cgst: round2(b2bSum.cgst + b2clSum.cgst + b2csSum.cgst),
    sgst: round2(b2bSum.sgst + b2clSum.sgst + b2csSum.sgst),
    cess: 0,
    totalTax: round2(b2bSum.totalTax + b2clSum.totalTax + b2csSum.totalTax),
    invoiceAmount: round2(b2bSum.invoiceAmount + b2clSum.invoiceAmount + b2csSum.invoiceAmount + nilSum.invoiceAmount),
  };

  const outwardTaxableValue = round2(b2bSum.taxableValue + b2clSum.taxableValue + b2csSum.taxableValue);

  const fpDate = new Date(`${periodTo}T00:00:00`);
  const fp = `${String(fpDate.getMonth() + 1).padStart(2, '0')}${fpDate.getFullYear()}`;

  return {
    store,
    period: {
      from: periodFrom,
      to: periodTo,
      label: periodLabel,
      fp,
    },
    voucherStats: {
      totalVouchers: processedSales.length,
      includedInReturns: processedSales.length,
      taxableVouchers: b2bSum.count + b2clSum.count + b2csSum.count,
      exemptVouchers: nilSum.count,
      b2bCount: b2bSum.count,
      b2clCount: b2clSum.count,
      b2csCount: b2csSum.count,
      uncertainCount: uncertainInvoices.length,
    },
    sectionSummary,
    processedSales,
    b2bInvoices,
    b2clInvoices,
    b2csInvoices,
    nilInvoices,
    uncertainInvoices,
    b2csConsolidated: Array.from(b2csMap.values()).sort((a, b) => a.posCode.localeCompare(b.posCode) || b.rate - a.rate),
    nilSummary,
    hsnSummary,
    docSummary,
    gstr3bSummary: {
      outwardTaxableValue,
      igst: totals.igst,
      cgst: totals.cgst,
      sgst: totals.sgst,
      cess: 0,
      totalTaxLiability: totals.totalTax,
      nilExemptSupply: nilSum.invoiceAmount,
    },
    totals,
  };
}

export function buildGstr1PortalJson(report: Gstr1Report) {
  const b2bByGstin = new Map<string, ProcessedGstSale[]>();
  report.b2bInvoices.forEach(item => {
    const list = b2bByGstin.get(item.customerGstin) || [];
    list.push(item);
    b2bByGstin.set(item.customerGstin, list);
  });

  const b2b = Array.from(b2bByGstin.entries()).map(([ctin, invList]) => ({
    ctin,
    inv: invList.map(p => {
      const d = new Date(p.sale.createdAt);
      const idt = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
      return {
        inum: p.sale.invoiceNumber,
        idt,
        val: p.invoiceValue,
        pos: p.posCode,
        rchrg: 'N',
        inv_typ: 'R',
        itms: [
          {
            num: 1,
            itm_det: {
              rt: p.taxRate,
              txval: p.taxableValue,
              ...(p.isInterState
                ? { iamt: p.igst }
                : { camt: p.cgst, samt: p.sgst }),
              csamt: 0,
            },
          },
        ],
      };
    }),
  }));

  const b2clByPos = new Map<string, ProcessedGstSale[]>();
  report.b2clInvoices.forEach(item => {
    const list = b2clByPos.get(item.posCode) || [];
    list.push(item);
    b2clByPos.set(item.posCode, list);
  });

  const b2cl = Array.from(b2clByPos.entries()).map(([pos, invList]) => ({
    pos,
    inv: invList.map(p => {
      const d = new Date(p.sale.createdAt);
      const idt = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
      return {
        inum: p.sale.invoiceNumber,
        idt,
        val: p.invoiceValue,
        itms: [
          {
            num: 1,
            itm_det: {
              rt: p.taxRate,
              txval: p.taxableValue,
              iamt: p.igst,
              csamt: 0,
            },
          },
        ],
      };
    }),
  }));

  const b2cs = report.b2csConsolidated.map(row => ({
    sply_ty: row.posCode === report.store.homeStateCode ? 'INTRA' : 'INTER',
    rt: row.rate,
    typ: row.type,
    pos: row.posCode,
    txval: row.taxableValue,
    ...(row.posCode === report.store.homeStateCode
      ? { camt: row.cgst, samt: row.sgst }
      : { iamt: row.igst }),
    csamt: 0,
  }));

  const hsn = {
    data: report.hsnSummary.map((h, idx) => ({
      num: idx + 1,
      hsn_sc: h.hsnCode,
      desc: h.description,
      uqc: h.uqc.split('-')[0],
      qty: h.totalQty,
      rt: h.rate,
      txval: h.taxableValue,
      iamt: h.igst,
      camt: h.cgst,
      samt: h.sgst,
      csamt: 0,
    })),
  };

  const doc_issue = {
    doc_det: report.docSummary.map((doc, idx) => ({
      doc_num: idx + 1,
      docs: [
        {
          num: 1,
          from: doc.srNoFrom,
          to: doc.srNoTo,
          totnum: doc.totalNumber,
          cancel: doc.cancelled,
          net_issue: doc.netIssued,
        },
      ],
    })),
  };

  return {
    gstin: report.store.gstin,
    fp: report.period.fp,
    gt: report.totals.invoiceAmount,
    cur_gt: report.totals.invoiceAmount,
    b2b,
    b2cl,
    b2cs,
    ...(report.nilInvoices.length > 0
      ? {
          nil: {
            inv: report.nilSummary.map((n, i) => ({
              sply_ty: i === 0 ? 'INTRB2B' : i === 1 ? 'INTRAB2B' : i === 2 ? 'INTRB2C' : 'INTRAB2C',
              expt_amt: n.exemptedAmount,
              nil_amt: n.nilRatedAmount,
              ngsup_amt: n.nonGstAmount,
            })),
          },
        }
      : {}),
    hsn,
    doc_issue,
  };
}

export interface ProcessedGstPurchase {
  purchase: Purchase;
  effectiveDate: string;
  invoiceDateFormatted: string;
  supplierGstin: string;
  isValidSupplierGstin: boolean;
  posCode: string;
  posName: string;
  isInterState: boolean;
  taxMode: 'included' | 'added' | 'none';
  taxRate: number;
  taxableValue: number;
  igst: number;
  cgst: number;
  sgst: number;
  totalTax: number;
  invoiceValue: number;
  itcEligible: boolean;
  isLegacyAssumed: boolean;
  issues: string[];
}

export interface Gstr3bTaxBuckets {
  igst: number;
  cgst: number;
  sgst: number;
  total: number;
}

export interface Gstr3bReport {
  store: StoreGstProfile;
  period: Gstr1Report['period'];
  table3_1: {
    outwardTaxableValue: number;
    igst: number;
    cgst: number;
    sgst: number;
    cess: number;
    totalTaxLiability: number;
    nilExemptSupply: number;
  };
  table4: {
    eligibleItc: Gstr3bTaxBuckets;
    ineligibleItc: Gstr3bTaxBuckets;
    eligibleCount: number;
    ineligibleCount: number;
    nonGstCount: number;
  };
  table5: {
    nonGstInwardValue: number;
    unregisteredInwardValue: number;
  };
  table6_1: {
    outputTax: Gstr3bTaxBuckets;
    itcAvailable: Gstr3bTaxBuckets;
    itcUtilized: Gstr3bTaxBuckets;
    netCashPayable: Gstr3bTaxBuckets;
    closingItcBalance: Gstr3bTaxBuckets;
  };
  processedPurchases: ProcessedGstPurchase[];
  purchaseStats: {
    totalPos: number;
    receivedPos: number;
    orderedPos: number;
    gstPos: number;
    nonGstPos: number;
    issuesCount: number;
    totalPurchaseValue: number;
    totalTaxablePurchase: number;
  };
}

function parsePurchaseDate(p: Purchase): Date {
  const raw = p.supplierInvoiceDate || p.orderDate || p.receivedDate || p.createdAt;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return new Date(`${raw}T12:00:00`);
  }
  return new Date(raw);
}

export function buildGstr3bReport(
  gstr1Report: Gstr1Report,
  purchases: Purchase[],
  suppliers: Supplier[],
  periodFrom: string,
  periodTo: string,
  receivedOnly: boolean = false
): Gstr3bReport {
  const store = gstr1Report.store;
  const supplierMap = new Map<string, Supplier>();
  suppliers.forEach(s => supplierMap.set(s.id, s));

  const fromDate = new Date(`${periodFrom}T00:00:00`);
  const toDate = new Date(`${periodTo}T23:59:59.999`);

  const periodPurchases = purchases
    .filter(p => {
      if (p.status === 'Cancelled') return false;
      if (receivedOnly && p.status !== 'Received') return false;
      const d = parsePurchaseDate(p);
      return !isNaN(d.getTime()) && d >= fromDate && d <= toDate;
    })
    .sort((a, b) => parsePurchaseDate(a).getTime() - parsePurchaseDate(b).getTime());

  const processedPurchases: ProcessedGstPurchase[] = [];
  let eligibleIgst = 0;
  let eligibleCgst = 0;
  let eligibleSgst = 0;
  let ineligibleIgst = 0;
  let ineligibleCgst = 0;
  let ineligibleSgst = 0;
  let eligibleCount = 0;
  let ineligibleCount = 0;
  let nonGstCount = 0;
  let nonGstInwardValue = 0;
  let unregisteredInwardValue = 0;
  let receivedPos = 0;
  let orderedPos = 0;
  let issuesCount = 0;
  let totalPurchaseValue = 0;
  let totalTaxablePurchase = 0;

  for (const po of periodPurchases) {
    if (po.status === 'Received') receivedPos += 1;
    else orderedPos += 1;

    const linkedSupplier = po.supplierId ? supplierMap.get(po.supplierId) : undefined;
    const rawGstin = (po.supplierGstin || linkedSupplier?.gstin || '').trim().toUpperCase();
    const validSupplierGstin = isValidGstin(rawGstin);
    const issues: string[] = [];

    if (rawGstin && !validSupplierGstin) {
      issues.push(`Invalid Supplier GSTIN ("${rawGstin}") — verify in Suppliers or Edit PO.`);
    }

    let posCode = store.homeStateCode;
    if (validSupplierGstin) {
      posCode = rawGstin.slice(0, 2);
    } else if (linkedSupplier?.address) {
      const detected = detectStateCodeFromAddress(linkedSupplier.address);
      if (detected) posCode = detected;
    }
    const posName = INDIAN_STATE_CODES[posCode] || store.homeStateName;
    const isInterState = posCode !== store.homeStateCode;

    const invoiceValue = round2(po.totalAmount || 0);
    let taxMode: 'included' | 'added' | 'none';
    let taxRate = 0;
    let totalTax = 0;
    let taxableValue = invoiceValue;
    let itcEligible = false;
    let isLegacyAssumed = false;

    if (po.taxMode !== undefined) {
      taxMode = po.taxMode;
      if (taxMode === 'none' || (po.taxRate ?? 0) <= 0) {
        taxRate = 0;
        totalTax = 0;
        taxableValue = invoiceValue;
        itcEligible = false;
      } else {
        taxRate = po.taxRate ?? 18;
        if (po.taxAmount !== undefined) {
          totalTax = round2(po.taxAmount);
          taxableValue = round2(Math.max(0, invoiceValue - totalTax));
        } else if (taxMode === 'added') {
          const itemsSub = round2((po.items || []).reduce((s, it) => s + (it.total || 0), 0));
          const base = itemsSub > 0 ? itemsSub : round2(invoiceValue / (1 + taxRate / 100));
          taxableValue = base;
          totalTax = round2(Math.max(0, invoiceValue - base));
        } else {
          totalTax = round2((invoiceValue * taxRate) / (100 + taxRate));
          taxableValue = round2(Math.max(0, invoiceValue - totalTax));
        }
        itcEligible = po.itcEligible !== false;
        if (itcEligible && !validSupplierGstin) {
          issues.push('Supplier GSTIN missing — add Supplier GSTIN to claim ITC accurately on gst.gov.in.');
        }
      }
    } else {
      // Legacy Purchase Order without GST metadata
      if (validSupplierGstin) {
        isLegacyAssumed = true;
        taxMode = 'included';
        taxRate = 18;
        totalTax = round2((invoiceValue * 18) / 118);
        taxableValue = round2(Math.max(0, invoiceValue - totalTax));
        itcEligible = true;
        issues.push('Legacy PO without GST settings — assumed 18% GST included (click Edit on PO to confirm).');
      } else {
        taxMode = 'none';
        taxRate = 0;
        totalTax = 0;
        taxableValue = invoiceValue;
        itcEligible = false;
      }
    }

    let igst = 0;
    let cgst = 0;
    let sgst = 0;
    if (totalTax > 0) {
      if (isInterState) {
        igst = totalTax;
      } else {
        cgst = round2(totalTax / 2);
        sgst = round2(totalTax - cgst);
      }
    }

    const d = parsePurchaseDate(po);
    const invoiceDateFormatted = `${String(d.getDate()).padStart(2, '0')}-${d.toLocaleString('en-US', { month: 'short' })}-${String(d.getFullYear()).slice(-2)}`;

    if (issues.length > 0) issuesCount += 1;
    totalPurchaseValue = round2(totalPurchaseValue + invoiceValue);

    if (taxMode === 'none' || totalTax === 0) {
      nonGstCount += 1;
      nonGstInwardValue = round2(nonGstInwardValue + invoiceValue);
      if (!validSupplierGstin) {
        unregisteredInwardValue = round2(unregisteredInwardValue + invoiceValue);
      }
    } else if (itcEligible) {
      eligibleCount += 1;
      totalTaxablePurchase = round2(totalTaxablePurchase + taxableValue);
      eligibleIgst = round2(eligibleIgst + igst);
      eligibleCgst = round2(eligibleCgst + cgst);
      eligibleSgst = round2(eligibleSgst + sgst);
    } else {
      ineligibleCount += 1;
      totalTaxablePurchase = round2(totalTaxablePurchase + taxableValue);
      ineligibleIgst = round2(ineligibleIgst + igst);
      ineligibleCgst = round2(ineligibleCgst + cgst);
      ineligibleSgst = round2(ineligibleSgst + sgst);
    }

    processedPurchases.push({
      purchase: po,
      effectiveDate: d.toISOString(),
      invoiceDateFormatted,
      supplierGstin: rawGstin,
      isValidSupplierGstin: validSupplierGstin,
      posCode,
      posName,
      isInterState,
      taxMode,
      taxRate,
      taxableValue,
      igst,
      cgst,
      sgst,
      totalTax,
      invoiceValue,
      itcEligible,
      isLegacyAssumed,
      issues,
    });
  }

  // Indian GST Rule 88A ITC Set-Off Order
  const outIgst = round2(gstr1Report.gstr3bSummary.igst);
  const outCgst = round2(gstr1Report.gstr3bSummary.cgst);
  const outSgst = round2(gstr1Report.gstr3bSummary.sgst);
  const outTotal = round2(outIgst + outCgst + outSgst);

  let remI = outIgst;
  let remC = outCgst;
  let remS = outSgst;

  let credI = eligibleIgst;
  let credC = eligibleCgst;
  let credS = eligibleSgst;

  // 1. IGST credit -> IGST, then CGST, then SGST
  const iOnI = Math.min(credI, remI);
  credI = round2(credI - iOnI);
  remI = round2(remI - iOnI);

  const iOnC = Math.min(credI, remC);
  credI = round2(credI - iOnC);
  remC = round2(remC - iOnC);

  const iOnS = Math.min(credI, remS);
  credI = round2(credI - iOnS);
  remS = round2(remS - iOnS);

  // 2. CGST credit -> CGST, then remaining IGST
  const cOnC = Math.min(credC, remC);
  credC = round2(credC - cOnC);
  remC = round2(remC - cOnC);

  const cOnI = Math.min(credC, remI);
  credC = round2(credC - cOnI);
  remI = round2(remI - cOnI);

  // 3. SGST credit -> SGST, then remaining IGST
  const sOnS = Math.min(credS, remS);
  credS = round2(credS - sOnS);
  remS = round2(remS - sOnS);

  const sOnI = Math.min(credS, remI);
  credS = round2(credS - sOnI);
  remI = round2(remI - sOnI);

  const utilIgst = round2(iOnI + cOnI + sOnI);
  const utilCgst = round2(iOnC + cOnC);
  const utilSgst = round2(iOnS + sOnS);
  const utilTotal = round2(utilIgst + utilCgst + utilSgst);

  const netIgst = round2(remI);
  const netCgst = round2(remC);
  const netSgst = round2(remS);
  const netTotal = round2(netIgst + netCgst + netSgst);

  const eligibleTotal = round2(eligibleIgst + eligibleCgst + eligibleSgst);
  const ineligibleTotal = round2(ineligibleIgst + ineligibleCgst + ineligibleSgst);
  const closeTotal = round2(credI + credC + credS);

  return {
    store,
    period: gstr1Report.period,
    table3_1: gstr1Report.gstr3bSummary,
    table4: {
      eligibleItc: {
        igst: eligibleIgst,
        cgst: eligibleCgst,
        sgst: eligibleSgst,
        total: eligibleTotal,
      },
      ineligibleItc: {
        igst: ineligibleIgst,
        cgst: ineligibleCgst,
        sgst: ineligibleSgst,
        total: ineligibleTotal,
      },
      eligibleCount,
      ineligibleCount,
      nonGstCount,
    },
    table5: {
      nonGstInwardValue,
      unregisteredInwardValue,
    },
    table6_1: {
      outputTax: {
        igst: outIgst,
        cgst: outCgst,
        sgst: outSgst,
        total: outTotal,
      },
      itcAvailable: {
        igst: eligibleIgst,
        cgst: eligibleCgst,
        sgst: eligibleSgst,
        total: eligibleTotal,
      },
      itcUtilized: {
        igst: utilIgst,
        cgst: utilCgst,
        sgst: utilSgst,
        total: utilTotal,
      },
      netCashPayable: {
        igst: netIgst,
        cgst: netCgst,
        sgst: netSgst,
        total: netTotal,
      },
      closingItcBalance: {
        igst: credI,
        cgst: credC,
        sgst: credS,
        total: closeTotal,
      },
    },
    processedPurchases,
    purchaseStats: {
      totalPos: processedPurchases.length,
      receivedPos,
      orderedPos,
      gstPos: eligibleCount + ineligibleCount,
      nonGstPos: nonGstCount,
      issuesCount,
      totalPurchaseValue,
      totalTaxablePurchase,
    },
  };
}
