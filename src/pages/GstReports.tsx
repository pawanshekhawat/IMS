import React, { useState, useEffect, useMemo } from 'react';
import {
  FileSpreadsheet,
  Download,
  Printer,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  ArrowLeft,
  Copy,
  Check,
  Settings2,
  Eye,
  FileJson,
  ChevronRight,
  Landmark,
  Info,
  ArrowUpDown,
} from 'lucide-react';
import { Header } from '../components/layout/Header';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { dataService } from '../services/dataService';
import type { Customer, Product, Purchase, Sale, Supplier } from '../types';
import { InvoicePrintModal } from '../crud/InvoicePrintModal';
import { exportTextFile } from '../utils/exportFile';
import {
  INDIAN_STATE_CODES,
  SORTED_STATE_ENTRIES,
  DEFAULT_CATEGORY_HSN,
  buildGstr1Report,
  buildGstr1PortalJson,
  buildGstr3bReport,
  formatInr,
  getCategoryHsnMap,
  saveCategoryHsnMap,
  saveHomeStateOverride,
  type CategoryHsnConfig,
  type ProcessedGstSale,
} from '../utils/gstEngine';

type GstTabId =
  | 'SUMMARY'
  | 'GSTR3B'
  | 'B2B'
  | 'B2CL'
  | 'B2CS'
  | 'NIL'
  | 'HSN'
  | 'DOC'
  | 'REGISTER'
  | 'MISMATCH';

type PeriodPreset = 'THIS_MONTH' | 'LAST_MONTH' | 'MONTH_PICKER' | 'QUARTER' | 'FY' | 'CUSTOM';

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getCurrentFyStartYear(now: Date): number {
  return now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
}

function formatTallyDateRange(from: string, to: string): string {
  const f = new Date(`${from}T00:00:00`);
  const t = new Date(`${to}T00:00:00`);
  const fmt = (d: Date) =>
    d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  return `${fmt(f)} to ${fmt(t)}`;
}

export const GstReports: React.FC = () => {
  const now = useMemo(() => new Date(), []);
  const [sales, setSales] = useState<Sale[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [receivedPoOnly, setReceivedPoOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [invoiceSortBy, setInvoiceSortBy] = useState<
    'date_asc' | 'date_desc' | 'inv_asc' | 'inv_desc' | 'amount_desc' | 'amount_asc'
  >('date_asc');
  const [exportNotice, setExportNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Active Tally View Tab
  const [activeTab, setActiveTab] = useState<GstTabId>('SUMMARY');

  // Period State
  const [preset, setPreset] = useState<PeriodPreset>('THIS_MONTH');
  const [selectedMonth, setSelectedMonth] = useState<string>(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  );
  const [selectedFy, setSelectedFy] = useState<number>(getCurrentFyStartYear(now));
  const [selectedQuarter, setSelectedQuarter] = useState<'Q1' | 'Q2' | 'Q3' | 'Q4'>(() => {
    const m = now.getMonth();
    if (m >= 3 && m <= 5) return 'Q1';
    if (m >= 6 && m <= 8) return 'Q2';
    if (m >= 9 && m <= 11) return 'Q3';
    return 'Q4';
  });
  const [customFrom, setCustomFrom] = useState<string>(
    toYmd(new Date(now.getFullYear(), now.getMonth(), 1))
  );
  const [customTo, setCustomTo] = useState<string>(
    toYmd(new Date(now.getFullYear(), now.getMonth() + 1, 0))
  );

  // HSN Config & Home State Override State
  const [hsnConfigVersion, setHsnConfigVersion] = useState(0);
  const [isHsnModalOpen, setIsHsnModalOpen] = useState(false);
  const [editingHsnMap, setEditingHsnMap] = useState<Record<string, CategoryHsnConfig>>(() =>
    getCategoryHsnMap()
  );

  // Preview Invoice Modal
  const [saleForPrint, setSaleForPrint] = useState<Sale | null>(null);

  // Copy feedback
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const loadData = async (forceRefresh = false) => {
    setLoading(true);
    try {
      const [sList, cList, pList, poList, supList] = await Promise.all([
        dataService.getSales(forceRefresh),
        dataService.getCustomers(forceRefresh),
        dataService.getProducts(forceRefresh),
        dataService.getPurchases(forceRefresh).catch(() => [] as Purchase[]),
        dataService.getSuppliers(forceRefresh).catch(() => [] as Supplier[]),
      ]);
      setSales(sList);
      setCustomers(cList);
      setProducts(pList);
      setPurchases(poList);
      setSuppliers(supList);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  // Tally-style Escape key goes back to GSTR-1 Summary when inside a drill-down tab
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
      if (e.key === 'Escape' && activeTab !== 'SUMMARY' && !saleForPrint && !isHsnModalOpen) {
        setActiveTab('SUMMARY');
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeTab, saleForPrint, isHsnModalOpen]);

  // Resolve Period Range
  const { periodFrom, periodTo, periodLabel } = useMemo(() => {
    if (preset === 'THIS_MONTH') {
      const from = toYmd(new Date(now.getFullYear(), now.getMonth(), 1));
      const to = toYmd(new Date(now.getFullYear(), now.getMonth() + 1, 0));
      const label = now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
      return { periodFrom: from, periodTo: to, periodLabel: label };
    }
    if (preset === 'LAST_MONTH') {
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const from = toYmd(prev);
      const to = toYmd(new Date(prev.getFullYear(), prev.getMonth() + 1, 0));
      const label = prev.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
      return { periodFrom: from, periodTo: to, periodLabel: label };
    }
    if (preset === 'MONTH_PICKER') {
      const [yStr, mStr] = selectedMonth.split('-');
      const y = Number(yStr) || now.getFullYear();
      const m = (Number(mStr) || 1) - 1;
      const fromDate = new Date(y, m, 1);
      const toDate = new Date(y, m + 1, 0);
      return {
        periodFrom: toYmd(fromDate),
        periodTo: toYmd(toDate),
        periodLabel: fromDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
      };
    }
    if (preset === 'QUARTER') {
      const fyEnd = selectedFy + 1;
      if (selectedQuarter === 'Q1') {
        return {
          periodFrom: `${selectedFy}-04-01`,
          periodTo: `${selectedFy}-06-30`,
          periodLabel: `Q1 (Apr - Jun ${selectedFy})`,
        };
      }
      if (selectedQuarter === 'Q2') {
        return {
          periodFrom: `${selectedFy}-07-01`,
          periodTo: `${selectedFy}-09-30`,
          periodLabel: `Q2 (Jul - Sep ${selectedFy})`,
        };
      }
      if (selectedQuarter === 'Q3') {
        return {
          periodFrom: `${selectedFy}-10-01`,
          periodTo: `${selectedFy}-12-31`,
          periodLabel: `Q3 (Oct - Dec ${selectedFy})`,
        };
      }
      const febEnd = new Date(fyEnd, 3, 0);
      return {
        periodFrom: `${fyEnd}-01-01`,
        periodTo: toYmd(febEnd),
        periodLabel: `Q4 (Jan - Mar ${fyEnd})`,
      };
    }
    if (preset === 'FY') {
      return {
        periodFrom: `${selectedFy}-04-01`,
        periodTo: `${selectedFy + 1}-03-31`,
        periodLabel: `FY ${selectedFy}-${String(selectedFy + 1).slice(-2)}`,
      };
    }
    return {
      periodFrom: customFrom,
      periodTo: customTo,
      periodLabel: formatTallyDateRange(customFrom, customTo),
    };
  }, [preset, selectedMonth, selectedFy, selectedQuarter, customFrom, customTo, now]);

  const report = useMemo(() => {
    void hsnConfigVersion;
    return buildGstr1Report(sales, customers, products, periodFrom, periodTo, periodLabel);
  }, [sales, customers, products, periodFrom, periodTo, periodLabel, hsnConfigVersion]);

  const gstr3b = useMemo(() => {
    return buildGstr3bReport(report, purchases, suppliers, periodFrom, periodTo, receivedPoOnly);
  }, [report, purchases, suppliers, periodFrom, periodTo, receivedPoOnly]);

  const handleCopyText = (text: string, key: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 1500);
  };

  const downloadFile = async (content: string, filename: string, mimeType: string) => {
    try {
      const res = await exportTextFile(content, filename, mimeType);
      if (res.saved) {
        setExportNotice({
          type: 'success',
          message: `Exported successfully: ${res.path || filename}`,
        });
        setTimeout(() => setExportNotice(null), 6000);
      }
    } catch (err: any) {
      console.error('Export failed:', err);
      setExportNotice({
        type: 'error',
        message: err?.message || `Failed to export ${filename}`,
      });
    }
  };

  const handleExportPortalJson = async () => {
    const jsonObj = buildGstr1PortalJson(report);
    const filename = `GSTR1_${report.store.gstin}_${report.period.fp}.json`;
    await downloadFile(JSON.stringify(jsonObj, null, 2), filename, 'application/json;charset=utf-8;');
  };

  const csvCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const handleExportCsv = async () => {
    const lines: string[] = [];
    const pushRow = (cols: Array<string | number>) => lines.push(cols.map(csvCell).join(','));

    if (activeTab === 'GSTR3B') {
      pushRow([`${report.store.name} - GSTR-3B RETURN SUMMARY & PURCHASE ITC (${report.period.label})`]);
      pushRow([`GSTIN: ${report.store.gstin}`, `Home State: ${report.store.homeStateCode}-${report.store.homeStateName}`, `Period: ${periodFrom} to ${periodTo}`]);
      pushRow([]);

      pushRow(['=== TABLE 3.1 - OUTWARD SUPPLIES (SALES) ===']);
      pushRow(['Nature of Supplies', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Total Tax']);
      pushRow([
        '3.1(a) Outward Taxable Supplies',
        gstr3b.table3_1.outwardTaxableValue.toFixed(2),
        gstr3b.table3_1.igst.toFixed(2),
        gstr3b.table3_1.cgst.toFixed(2),
        gstr3b.table3_1.sgst.toFixed(2),
        gstr3b.table3_1.totalTaxLiability.toFixed(2),
      ]);
      pushRow([
        '3.1(c) Nil Rated / Exempted Outward Supplies',
        gstr3b.table3_1.nilExemptSupply.toFixed(2),
        '0.00',
        '0.00',
        '0.00',
        '0.00',
      ]);
      pushRow([]);

      pushRow(['=== TABLE 4 - ELIGIBLE INPUT TAX CREDIT (FROM PURCHASE ORDERS) ===']);
      pushRow(['Details', 'PO Count', 'IGST', 'CGST', 'SGST', 'Total ITC']);
      pushRow([
        '4(A)(5) All Other ITC (Eligible Purchase Orders)',
        gstr3b.table4.eligibleCount,
        gstr3b.table4.eligibleItc.igst.toFixed(2),
        gstr3b.table4.eligibleItc.cgst.toFixed(2),
        gstr3b.table4.eligibleItc.sgst.toFixed(2),
        gstr3b.table4.eligibleItc.total.toFixed(2),
      ]);
      pushRow([
        '4(D) Ineligible / Excluded Purchase GST',
        gstr3b.table4.ineligibleCount,
        gstr3b.table4.ineligibleItc.igst.toFixed(2),
        gstr3b.table4.ineligibleItc.cgst.toFixed(2),
        gstr3b.table4.ineligibleItc.sgst.toFixed(2),
        gstr3b.table4.ineligibleItc.total.toFixed(2),
      ]);
      pushRow([
        'Table 5 - Non-GST / Unregistered Inward Supplies',
        gstr3b.table4.nonGstCount,
        '0.00',
        '0.00',
        '0.00',
        gstr3b.table5.nonGstInwardValue.toFixed(2),
      ]);
      pushRow([]);

      pushRow(['=== TABLE 6.1 - PAYMENT OF TAX (NET GST PAYABLE AFTER ITC) ===']);
      pushRow(['Head', 'Output Tax Liability', 'ITC Available', 'ITC Utilized (Rule 88A)', 'Net Cash GST Payable', 'Closing ITC Carry-Forward']);
      pushRow([
        'IGST',
        gstr3b.table6_1.outputTax.igst.toFixed(2),
        gstr3b.table6_1.itcAvailable.igst.toFixed(2),
        gstr3b.table6_1.itcUtilized.igst.toFixed(2),
        gstr3b.table6_1.netCashPayable.igst.toFixed(2),
        gstr3b.table6_1.closingItcBalance.igst.toFixed(2),
      ]);
      pushRow([
        'CGST',
        gstr3b.table6_1.outputTax.cgst.toFixed(2),
        gstr3b.table6_1.itcAvailable.cgst.toFixed(2),
        gstr3b.table6_1.itcUtilized.cgst.toFixed(2),
        gstr3b.table6_1.netCashPayable.cgst.toFixed(2),
        gstr3b.table6_1.closingItcBalance.cgst.toFixed(2),
      ]);
      pushRow([
        'SGST',
        gstr3b.table6_1.outputTax.sgst.toFixed(2),
        gstr3b.table6_1.itcAvailable.sgst.toFixed(2),
        gstr3b.table6_1.itcUtilized.sgst.toFixed(2),
        gstr3b.table6_1.netCashPayable.sgst.toFixed(2),
        gstr3b.table6_1.closingItcBalance.sgst.toFixed(2),
      ]);
      pushRow([
        'TOTAL',
        gstr3b.table6_1.outputTax.total.toFixed(2),
        gstr3b.table6_1.itcAvailable.total.toFixed(2),
        gstr3b.table6_1.itcUtilized.total.toFixed(2),
        gstr3b.table6_1.netCashPayable.total.toFixed(2),
        gstr3b.table6_1.closingItcBalance.total.toFixed(2),
      ]);
      pushRow([]);

      pushRow(['=== PURCHASE ORDERS ITC REGISTER ===']);
      pushRow(['Date', 'PO Number', 'Supplier Bill No', 'Supplier Name', 'Supplier GSTIN', 'PO Status', 'Supply Place', 'GST Mode', 'Rate %', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Total PO Value', 'ITC Status']);
      gstr3b.processedPurchases.forEach(p => {
        pushRow([
          p.invoiceDateFormatted,
          p.purchase.poNumber,
          p.purchase.supplierInvoiceNo || '-',
          p.purchase.supplierName,
          p.supplierGstin || 'Unregistered',
          p.purchase.status,
          `${p.posCode}-${p.posName}`,
          p.taxMode,
          p.taxRate,
          p.taxableValue.toFixed(2),
          p.igst.toFixed(2),
          p.cgst.toFixed(2),
          p.sgst.toFixed(2),
          p.invoiceValue.toFixed(2),
          p.taxMode === 'none' ? 'Without GST' : p.itcEligible ? 'Eligible ITC' : 'Ineligible',
        ]);
      });

      await downloadFile(lines.join('\n'), `GSTR3B_${report.store.gstin}_${report.period.fp}.csv`, 'text/csv;charset=utf-8;');
      return;
    }

    if (activeTab === 'B2B' || activeTab === 'B2CL' || activeTab === 'MISMATCH') {
      const rows = activeTab === 'B2B' ? report.b2bInvoices : activeTab === 'B2CL' ? report.b2clInvoices : report.uncertainInvoices;
      pushRow([
        'GSTIN/UIN of Recipient',
        'Receiver Name',
        'Invoice Number',
        'Invoice Date',
        'Invoice Value',
        'Place Of Supply',
        'Reverse Charge',
        'Invoice Type',
        'Rate (%)',
        'Taxable Value',
        'IGST',
        'CGST',
        'SGST',
        'Cess',
      ]);
      rows.forEach(p => {
        pushRow([
          p.customerGstin || 'Unregistered',
          p.sale.customerName,
          p.sale.invoiceNumber,
          p.invoiceDateFormatted,
          p.invoiceValue.toFixed(2),
          `${p.posCode}-${p.posName}`,
          'N',
          p.tableType,
          p.taxRate,
          p.taxableValue.toFixed(2),
          p.igst.toFixed(2),
          p.cgst.toFixed(2),
          p.sgst.toFixed(2),
          '0.00',
        ]);
      });
      await downloadFile(lines.join('\n'), `GSTR1_${activeTab}_${report.period.fp}.csv`, 'text/csv;charset=utf-8;');
      return;
    }

    if (activeTab === 'B2CS') {
      pushRow([
        'Type',
        'Place Of Supply',
        'Applicable % of Tax Rate',
        'Rate (%)',
        'Taxable Value',
        'IGST',
        'CGST',
        'SGST',
        'Cess Amount',
        'Total Invoice Value',
      ]);
      report.b2csConsolidated.forEach(r => {
        pushRow([
          r.type,
          `${r.posCode}-${r.posName}`,
          '',
          r.rate,
          r.taxableValue.toFixed(2),
          r.igst.toFixed(2),
          r.cgst.toFixed(2),
          r.sgst.toFixed(2),
          '0.00',
          r.totalValue.toFixed(2),
        ]);
      });
      await downloadFile(lines.join('\n'), `GSTR1_B2CS_${report.period.fp}.csv`, 'text/csv;charset=utf-8;');
      return;
    }

    if (activeTab === 'NIL') {
      pushRow(['Description', 'Vouchers', 'Nil Rated Supplies', 'Exempted', 'Non-GST Supplies']);
      report.nilSummary.forEach(n => {
        pushRow([n.description, n.voucherCount, n.nilRatedAmount.toFixed(2), n.exemptedAmount.toFixed(2), n.nonGstAmount.toFixed(2)]);
      });
      await downloadFile(lines.join('\n'), `GSTR1_NIL_${report.period.fp}.csv`, 'text/csv;charset=utf-8;');
      return;
    }

    if (activeTab === 'DOC') {
      pushRow(['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled', 'Net Issued']);
      report.docSummary.forEach(d => {
        pushRow([d.natureOfDocument, d.srNoFrom, d.srNoTo, d.totalNumber, d.cancelled, d.netIssued]);
      });
      await downloadFile(lines.join('\n'), `GSTR1_DOC_${report.period.fp}.csv`, 'text/csv;charset=utf-8;');
      return;
    }

    if (activeTab === 'HSN') {
      pushRow([
        'HSN',
        'Description',
        'UQC',
        'Total Quantity',
        'Total Value',
        'Rate (%)',
        'Taxable Value',
        'Integrated Tax Amount',
        'Central Tax Amount',
        'State/UT Tax Amount',
        'Cess Amount',
      ]);
      report.hsnSummary.forEach(h => {
        pushRow([
          h.hsnCode,
          h.description,
          h.uqc,
          h.totalQty,
          h.totalValue.toFixed(2),
          h.rate,
          h.taxableValue.toFixed(2),
          h.igst.toFixed(2),
          h.cgst.toFixed(2),
          h.sgst.toFixed(2),
          '0.00',
        ]);
      });
      await downloadFile(lines.join('\n'), `GSTR1_HSN_${report.period.fp}.csv`, 'text/csv;charset=utf-8;');
      return;
    }

    // Default / Summary / Register: Full Tally Prime GSTR-1 & GSTR-3B Complete Workbook CSV
    pushRow([`${report.store.name} - GSTR-1 RETURN REPORT (${report.period.label})`]);
    pushRow([`GSTIN: ${report.store.gstin}`, `Home State: ${report.store.homeStateCode}-${report.store.homeStateName}`, `Period: ${periodFrom} to ${periodTo}`]);
    pushRow([]);

    pushRow(['=== 1. GSTR-1 SUMMARY (TALLY PRIME PARTICULARS) ===']);
    pushRow(['Particulars', 'GSTR-1 Table', 'Vouchers', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Total Tax', 'Invoice Amount']);
    report.sectionSummary.forEach(sec => {
      pushRow([
        sec.particulars,
        sec.tableCode,
        sec.voucherCount,
        sec.taxableValue.toFixed(2),
        sec.igst.toFixed(2),
        sec.cgst.toFixed(2),
        sec.sgst.toFixed(2),
        sec.totalTax.toFixed(2),
        sec.invoiceAmount.toFixed(2),
      ]);
    });
    pushRow([
      'TOTAL OUTWARD SUPPLIES',
      '',
      report.voucherStats.totalVouchers,
      report.totals.taxableValue.toFixed(2),
      report.totals.igst.toFixed(2),
      report.totals.cgst.toFixed(2),
      report.totals.sgst.toFixed(2),
      report.totals.totalTax.toFixed(2),
      report.totals.invoiceAmount.toFixed(2),
    ]);
    pushRow([]);

    pushRow(['=== 2. TABLE 4A - B2B INVOICES ===']);
    pushRow(['Receiver GSTIN', 'Receiver Name', 'Invoice No', 'Date', 'Place of Supply', 'Rate %', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Invoice Value']);
    report.b2bInvoices.forEach(p => {
      pushRow([
        p.customerGstin,
        p.sale.customerName,
        p.sale.invoiceNumber,
        p.invoiceDateFormatted,
        `${p.posCode}-${p.posName}`,
        p.taxRate,
        p.taxableValue.toFixed(2),
        p.igst.toFixed(2),
        p.cgst.toFixed(2),
        p.sgst.toFixed(2),
        p.invoiceValue.toFixed(2),
      ]);
    });
    pushRow([]);

    pushRow(['=== 3. TABLE 7 - B2C (SMALL) CONSOLIDATED FOR PORTAL ===']);
    pushRow(['Type', 'Place Of Supply', 'Rate %', 'Invoices', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Total Value']);
    report.b2csConsolidated.forEach(r => {
      pushRow([
        r.type,
        `${r.posCode}-${r.posName}`,
        r.rate,
        r.invoiceCount,
        r.taxableValue.toFixed(2),
        r.igst.toFixed(2),
        r.cgst.toFixed(2),
        r.sgst.toFixed(2),
        r.totalValue.toFixed(2),
      ]);
    });
    pushRow([]);

    pushRow(['=== 4. TABLE 12 - HSN-WISE SUMMARY ===']);
    pushRow(['HSN', 'Description', 'UQC', 'Total Qty', 'Rate %', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Total Value']);
    report.hsnSummary.forEach(h => {
      pushRow([
        h.hsnCode,
        h.description,
        h.uqc,
        h.totalQty,
        h.rate,
        h.taxableValue.toFixed(2),
        h.igst.toFixed(2),
        h.cgst.toFixed(2),
        h.sgst.toFixed(2),
        h.totalValue.toFixed(2),
      ]);
    });
    pushRow([]);

    pushRow(['=== 5. TABLE 13 - DOCUMENTS ISSUED ===']);
    pushRow(['Nature of Document', 'Sr. No. From', 'Sr. No. To', 'Total Number', 'Cancelled', 'Net Issued']);
    report.docSummary.forEach(d => {
      pushRow([d.natureOfDocument, d.srNoFrom, d.srNoTo, d.totalNumber, d.cancelled, d.netIssued]);
    });
    pushRow([]);

    pushRow(['=== 6. COMPLETE SALES REGISTER (VOUCHER WISE) ===']);
    pushRow(['Date', 'Invoice No', 'Party Name', 'GSTIN', 'GSTR-1 Table', 'POS', 'Rate %', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Grand Total', 'Payment Status']);
    report.processedSales.forEach(p => {
      pushRow([
        p.invoiceDateFormatted,
        p.sale.invoiceNumber,
        p.sale.customerName,
        p.customerGstin || 'Unregistered',
        p.tableType,
        `${p.posCode}-${p.posName}`,
        p.taxRate,
        p.taxableValue.toFixed(2),
        p.igst.toFixed(2),
        p.cgst.toFixed(2),
        p.sgst.toFixed(2),
        p.invoiceValue.toFixed(2),
        p.sale.paymentStatus,
      ]);
    });

    pushRow([]);

    pushRow(['=== 7. GSTR-3B SUMMARY & PURCHASE ORDER ITC ===']);
    pushRow(['Head', 'Output Liability', 'Eligible Purchase ITC', 'ITC Utilized', 'Net Cash GST Payable', 'Closing ITC Balance']);
    pushRow([
      'IGST',
      gstr3b.table6_1.outputTax.igst.toFixed(2),
      gstr3b.table6_1.itcAvailable.igst.toFixed(2),
      gstr3b.table6_1.itcUtilized.igst.toFixed(2),
      gstr3b.table6_1.netCashPayable.igst.toFixed(2),
      gstr3b.table6_1.closingItcBalance.igst.toFixed(2),
    ]);
    pushRow([
      'CGST',
      gstr3b.table6_1.outputTax.cgst.toFixed(2),
      gstr3b.table6_1.itcAvailable.cgst.toFixed(2),
      gstr3b.table6_1.itcUtilized.cgst.toFixed(2),
      gstr3b.table6_1.netCashPayable.cgst.toFixed(2),
      gstr3b.table6_1.closingItcBalance.cgst.toFixed(2),
    ]);
    pushRow([
      'SGST',
      gstr3b.table6_1.outputTax.sgst.toFixed(2),
      gstr3b.table6_1.itcAvailable.sgst.toFixed(2),
      gstr3b.table6_1.itcUtilized.sgst.toFixed(2),
      gstr3b.table6_1.netCashPayable.sgst.toFixed(2),
      gstr3b.table6_1.closingItcBalance.sgst.toFixed(2),
    ]);
    pushRow([
      'TOTAL',
      gstr3b.table6_1.outputTax.total.toFixed(2),
      gstr3b.table6_1.itcAvailable.total.toFixed(2),
      gstr3b.table6_1.itcUtilized.total.toFixed(2),
      gstr3b.table6_1.netCashPayable.total.toFixed(2),
      gstr3b.table6_1.closingItcBalance.total.toFixed(2),
    ]);
    pushRow([]);

    pushRow(['=== 8. PURCHASE ORDERS ITC REGISTER (GSTR-3B TABLE 4) ===']);
    pushRow(['Date', 'PO Number', 'Supplier Bill No', 'Supplier Name', 'Supplier GSTIN', 'PO Status', 'Rate %', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Total PO Value', 'ITC Status']);
    gstr3b.processedPurchases.forEach(p => {
      pushRow([
        p.invoiceDateFormatted,
        p.purchase.poNumber,
        p.purchase.supplierInvoiceNo || '-',
        p.purchase.supplierName,
        p.supplierGstin || 'Unregistered',
        p.purchase.status,
        p.taxRate,
        p.taxableValue.toFixed(2),
        p.igst.toFixed(2),
        p.cgst.toFixed(2),
        p.sgst.toFixed(2),
        p.invoiceValue.toFixed(2),
        p.taxMode === 'none' ? 'Without GST' : p.itcEligible ? 'Eligible ITC' : 'Ineligible',
      ]);
    });

    await downloadFile(
      lines.join('\n'),
      `Tally_GSTR1_3B_Complete_${report.period.fp}.csv`,
      'text/csv;charset=utf-8;'
    );
  };

  // Search & sort helper for invoice lists
  const filterSales = (list: ProcessedGstSale[]) => {
    const q = searchQuery.trim().toLowerCase();
    const base = !q
      ? [...list]
      : list.filter(
          p =>
            p.sale.invoiceNumber.toLowerCase().includes(q) ||
            p.sale.customerName.toLowerCase().includes(q) ||
            p.customerGstin.toLowerCase().includes(q) ||
            p.posName.toLowerCase().includes(q)
        );
    return base.sort((a, b) => {
      switch (invoiceSortBy) {
        case 'date_desc':
          return new Date(b.sale.createdAt).getTime() - new Date(a.sale.createdAt).getTime();
        case 'inv_asc':
          return a.sale.invoiceNumber.localeCompare(b.sale.invoiceNumber, undefined, { numeric: true, sensitivity: 'base' });
        case 'inv_desc':
          return b.sale.invoiceNumber.localeCompare(a.sale.invoiceNumber, undefined, { numeric: true, sensitivity: 'base' });
        case 'amount_desc':
          return b.invoiceValue - a.invoiceValue;
        case 'amount_asc':
          return a.invoiceValue - b.invoiceValue;
        case 'date_asc':
        default:
          return new Date(a.sale.createdAt).getTime() - new Date(b.sale.createdAt).getTime();
      }
    });
  };

  const handleSaveHsnConfig = () => {
    saveCategoryHsnMap(editingHsnMap);
    void dataService.saveGstSettings({ hsnMap: editingHsnMap }).catch(() => {});
    setHsnConfigVersion(v => v + 1);
    setIsHsnModalOpen(false);
  };

  const handleResetHsnDefaults = () => {
    const reset = { ...DEFAULT_CATEGORY_HSN };
    setEditingHsnMap(reset);
    saveCategoryHsnMap(reset);
    void dataService.saveGstSettings({ hsnMap: reset }).catch(() => {});
    setHsnConfigVersion(v => v + 1);
  };

  const handleHomeStateChange = (newCode: string) => {
    saveHomeStateOverride(newCode);
    void dataService.saveGstSettings({ homeStateCode: newCode }).catch(() => {});
    setHsnConfigVersion(v => v + 1);
  };

  const tallyThStyle: React.CSSProperties = {
    padding: '10px 12px',
    fontSize: '11px',
    fontWeight: 800,
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    color: '#043228',
    backgroundColor: '#E2ECE6',
    borderBottom: '2px solid #064D3D',
    borderRight: '1px solid #CBD5E1',
    whiteSpace: 'nowrap',
  };

  const tallyTdStyle: React.CSSProperties = {
    padding: '10px 12px',
    fontSize: '12.5px',
    borderBottom: '1px solid #E2E8F0',
    borderRight: '1px solid #EEF2F6',
    fontVariantNumeric: 'tabular-nums',
  };

  const tallyTotalTdStyle: React.CSSProperties = {
    padding: '11px 12px',
    fontSize: '13px',
    fontWeight: 800,
    backgroundColor: '#064D3D',
    color: '#FFFFFF',
    borderTop: '2px solid #043228',
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  };

  const renderCopyButton = (value: string, key: string, label = 'Copy') => (
    <button
      type="button"
      className="no-print"
      onClick={(e) => {
        e.stopPropagation();
        handleCopyText(value, key);
      }}
      title={`Copy ${value}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '3px',
        padding: '2px 6px',
        borderRadius: '4px',
        border: '1px solid #CBD5E1',
        backgroundColor: copiedKey === key ? '#DCFCE7' : '#FFFFFF',
        color: copiedKey === key ? '#15803D' : '#475569',
        fontSize: '10px',
        fontWeight: 700,
        cursor: 'pointer',
        marginLeft: '6px',
      }}
    >
      {copiedKey === key ? <Check size={10} /> : <Copy size={10} />}
      {copiedKey === key ? 'Copied' : label}
    </button>
  );

  const renderInvoiceTable = (
    rows: ProcessedGstSale[],
    emptyText: string,
    showIssues = false
  ) => {
    const filtered = filterSales(rows);
    const totTaxable = filtered.reduce((s, r) => s + r.taxableValue, 0);
    const totIgst = filtered.reduce((s, r) => s + r.igst, 0);
    const totCgst = filtered.reduce((s, r) => s + r.cgst, 0);
    const totSgst = filtered.reduce((s, r) => s + r.sgst, 0);
    const totTax = filtered.reduce((s, r) => s + r.totalTax, 0);
    const totVal = filtered.reduce((s, r) => s + r.invoiceValue, 0);

    return (
      <div className="gst-table-wrap" style={{
        border: '1px solid #CBD5E1',
        borderRadius: '10px',
        overflowX: 'auto',
        backgroundColor: '#FFFFFF',
      }}>
        <table className="gst-table" style={{ width: '100%', minWidth: '960px', borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={{ ...tallyThStyle, textAlign: 'left' }}>Date</th>
              <th style={{ ...tallyThStyle, textAlign: 'left' }}>Invoice No.</th>
              <th style={{ ...tallyThStyle, textAlign: 'left' }}>Particulars (Party Name)</th>
              <th style={{ ...tallyThStyle, textAlign: 'left' }}>GSTIN / UIN</th>
              <th style={{ ...tallyThStyle, textAlign: 'left' }}>Place of Supply</th>
              <th style={{ ...tallyThStyle, textAlign: 'center' }}>Rate</th>
              <th style={{ ...tallyThStyle, textAlign: 'right' }}>Taxable Value</th>
              <th style={{ ...tallyThStyle, textAlign: 'right' }}>IGST</th>
              <th style={{ ...tallyThStyle, textAlign: 'right' }}>CGST</th>
              <th style={{ ...tallyThStyle, textAlign: 'right' }}>SGST</th>
              <th style={{ ...tallyThStyle, textAlign: 'right' }}>Total Tax</th>
              <th style={{ ...tallyThStyle, textAlign: 'right' }}>Invoice Value</th>
              <th className="no-print" style={{ ...tallyThStyle, textAlign: 'center', borderRight: 'none' }}>Bill</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={13} style={{ padding: '36px 16px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
                  {emptyText}
                </td>
              </tr>
            ) : (
              filtered.map((p, idx) => (
                <React.Fragment key={p.sale.id}>
                  <tr style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                    <td style={{ ...tallyTdStyle, whiteSpace: 'nowrap', color: '#475569' }}>
                      {p.invoiceDateFormatted}
                    </td>
                    <td style={{ ...tallyTdStyle, fontWeight: 700, color: '#064D3D', whiteSpace: 'nowrap' }}>
                      {p.sale.invoiceNumber}
                    </td>
                    <td style={{ ...tallyTdStyle, fontWeight: 600, color: '#0F172A' }}>
                      <div>{p.sale.customerName}</div>
                      <div style={{ fontSize: '10.5px', color: '#64748B' }}>
                        {p.tableType} • {p.sale.taxMode === 'added' ? '+GST Added' : 'GST Included'}
                      </div>
                    </td>
                    <td style={{ ...tallyTdStyle, fontFamily: 'monospace', fontSize: '11.5px', whiteSpace: 'nowrap' }}>
                      {p.customerGstin ? (
                        <span style={{
                          color: p.isValidCustomerGstin ? '#065F46' : '#B91C1C',
                          fontWeight: 700,
                        }}>
                          {p.customerGstin}
                          {p.isValidCustomerGstin && renderCopyButton(p.customerGstin, `gst_${p.sale.id}`, '')}
                        </span>
                      ) : (
                        <span style={{ color: '#94A3B8' }}>Unregistered</span>
                      )}
                    </td>
                    <td style={{ ...tallyTdStyle, fontSize: '12px', whiteSpace: 'nowrap' }}>
                      <span style={{ fontWeight: 600 }}>{p.posCode}</span>-{p.posName}
                      {p.isInterState && (
                        <span style={{
                          marginLeft: '6px',
                          fontSize: '10px',
                          fontWeight: 700,
                          color: '#0369A1',
                          backgroundColor: '#E0F2FE',
                          padding: '1px 5px',
                          borderRadius: '4px',
                        }}>
                          Inter-State
                        </span>
                      )}
                    </td>
                    <td style={{ ...tallyTdStyle, textAlign: 'center', fontWeight: 700 }}>
                      {p.taxRate}%
                    </td>
                    <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 600 }}>
                      {formatInr(p.taxableValue)}
                    </td>
                    <td style={{ ...tallyTdStyle, textAlign: 'right', color: p.igst > 0 ? '#0369A1' : '#94A3B8' }}>
                      {formatInr(p.igst)}
                    </td>
                    <td style={{ ...tallyTdStyle, textAlign: 'right', color: p.cgst > 0 ? '#0F172A' : '#94A3B8' }}>
                      {formatInr(p.cgst)}
                    </td>
                    <td style={{ ...tallyTdStyle, textAlign: 'right', color: p.sgst > 0 ? '#0F172A' : '#94A3B8' }}>
                      {formatInr(p.sgst)}
                    </td>
                    <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 700, color: '#065F46' }}>
                      {formatInr(p.totalTax)}
                    </td>
                    <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 800, color: '#0F172A' }}>
                      {formatInr(p.invoiceValue)}
                    </td>
                    <td className="no-print" style={{ ...tallyTdStyle, textAlign: 'center', borderRight: 'none' }}>
                      <button
                        type="button"
                        onClick={() => setSaleForPrint(p.sale)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '4px 9px',
                          borderRadius: '6px',
                          border: '1px solid #CBD5E1',
                          backgroundColor: '#F8FAFC',
                          color: '#064D3D',
                          fontSize: '11px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <Eye size={12} /> View
                      </button>
                    </td>
                  </tr>
                  {showIssues && p.issues.length > 0 && (
                    <tr style={{ backgroundColor: '#FFFBEB' }}>
                      <td colSpan={13} style={{ padding: '6px 12px', fontSize: '11.5px', color: '#92400E', borderBottom: '1px solid #FDE68A' }}>
                        <strong>Reason:</strong> {p.issues.join(' | ')}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))
            )}
          </tbody>
          {filtered.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={6} style={tallyTotalTdStyle}>
                  TOTAL ({filtered.length} Voucher{filtered.length === 1 ? '' : 's'})
                </td>
                <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>{formatInr(totTaxable)}</td>
                <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>{formatInr(totIgst)}</td>
                <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>{formatInr(totCgst)}</td>
                <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>{formatInr(totSgst)}</td>
                <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>{formatInr(totTax)}</td>
                <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>{formatInr(totVal)}</td>
                <td className="no-print" style={tallyTotalTdStyle} />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    );
  };

  const tabItems: Array<{ id: GstTabId; label: string; count?: number; alert?: boolean }> = [
    { id: 'SUMMARY', label: 'GSTR-1 Summary' },
    { id: 'GSTR3B', label: 'GSTR-3B (Purchase ITC)', count: gstr3b.purchaseStats.totalPos, alert: gstr3b.purchaseStats.issuesCount > 0 },
    { id: 'B2B', label: '4A - B2B', count: report.voucherStats.b2bCount },
    { id: 'B2CL', label: '5A - B2C Large', count: report.voucherStats.b2clCount },
    { id: 'B2CS', label: '7 - B2C Small', count: report.voucherStats.b2csCount },
    { id: 'NIL', label: '8 - Nil / Exempt', count: report.voucherStats.exemptVouchers },
    { id: 'HSN', label: '12 - HSN Summary', count: report.hsnSummary.length },
    { id: 'DOC', label: '13 - Docs Issued', count: report.voucherStats.totalVouchers },
    { id: 'REGISTER', label: 'Sales Register', count: report.voucherStats.totalVouchers },
    {
      id: 'MISMATCH',
      label: 'Uncertain / Mismatch',
      count: report.voucherStats.uncertainCount,
      alert: report.voucherStats.uncertainCount > 0,
    },
  ];

  // Reconcile Table 12 HSN vs Outward Supplies Total
  const hsnRow = report.sectionSummary.find(s => s.id === 'HSN');
  const hsnReconciled = hsnRow
    ? Math.abs(hsnRow.taxableValue - report.totals.taxableValue) < 1 &&
      Math.abs(hsnRow.totalTax - report.totals.totalTax) < 1
    : true;

  return (
    <>
      <Header
        title="GST Reporting (GSTR-1 & GSTR-3B)"
        subtitle="Tally Prime-style outward return, GSTR-3B Purchase ITC set-off, HSN summary & Excel/JSON export"
        onSearch={setSearchQuery}
      />

      <div
        className={saleForPrint || isHsnModalOpen ? 'no-print' : 'gst-print-root'}
        style={{ padding: '20px 28px 36px', display: 'flex', flexDirection: 'column', gap: '16px' }}
      >
        {exportNotice && (
          <div
            className="no-print"
            style={{
              padding: '10px 16px',
              borderRadius: '10px',
              backgroundColor: exportNotice.type === 'success' ? '#ECFDF5' : '#FEF2F2',
              border: `1px solid ${exportNotice.type === 'success' ? '#6EE7B7' : '#FCA5A5'}`,
              color: exportNotice.type === 'success' ? '#065F46' : '#991B1B',
              fontSize: '12.5px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
            }}
          >
            <span>{exportNotice.message}</span>
            <button
              type="button"
              onClick={() => setExportNotice(null)}
              style={{ border: 'none', background: 'none', cursor: 'pointer', fontWeight: 800, color: 'inherit' }}
            >
              ✕
            </button>
          </div>
        )}
        {/* 1. Tally Prime Period & Export Function Bar (Hidden on Print) */}
        <div
          className="no-print"
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid var(--color-neutral-300)',
            borderRadius: 'var(--radius-lg)',
            padding: '14px 18px',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            boxShadow: 'var(--shadow-sm)',
          }}
        >
          {/* Period Controls */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <span style={{
              fontSize: '11px',
              fontWeight: 800,
              color: '#064D3D',
              backgroundColor: '#ECFDF5',
              border: '1px solid #A7F3D0',
              padding: '4px 9px',
              borderRadius: '6px',
              letterSpacing: '0.03em',
            }}>
              F2: PERIOD
            </span>

            {([
              { id: 'THIS_MONTH', label: 'This Month' },
              { id: 'LAST_MONTH', label: 'Last Month' },
              { id: 'MONTH_PICKER', label: 'Select Month' },
              { id: 'QUARTER', label: 'Quarterly' },
              { id: 'FY', label: 'Full FY' },
              { id: 'CUSTOM', label: 'Custom Dates' },
            ] as Array<{ id: PeriodPreset; label: string }>).map(p => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreset(p.id)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '9999px',
                  border: preset === p.id ? '1.5px solid #064D3D' : '1px solid #CBD5E1',
                  backgroundColor: preset === p.id ? '#064D3D' : '#F8FAFC',
                  color: preset === p.id ? '#FFFFFF' : '#334155',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {p.label}
              </button>
            ))}

            {preset === 'MONTH_PICKER' && (
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                style={{
                  padding: '5px 10px',
                  borderRadius: '8px',
                  border: '1.5px solid #CBD5E1',
                  fontSize: '12.5px',
                  fontWeight: 600,
                }}
              />
            )}

            {(preset === 'QUARTER' || preset === 'FY') && (
              <select
                value={selectedFy}
                onChange={(e) => setSelectedFy(Number(e.target.value))}
                style={{
                  padding: '5px 10px',
                  borderRadius: '8px',
                  border: '1.5px solid #CBD5E1',
                  fontSize: '12.5px',
                  fontWeight: 700,
                }}
              >
                {[2024, 2025, 2026, 2027].map(y => (
                  <option key={y} value={y}>FY {y}-{String(y + 1).slice(-2)}</option>
                ))}
              </select>
            )}

            {preset === 'QUARTER' && (
              <select
                value={selectedQuarter}
                onChange={(e) => setSelectedQuarter(e.target.value as 'Q1' | 'Q2' | 'Q3' | 'Q4')}
                style={{
                  padding: '5px 10px',
                  borderRadius: '8px',
                  border: '1.5px solid #CBD5E1',
                  fontSize: '12.5px',
                  fontWeight: 700,
                }}
              >
                <option value="Q1">Q1 (Apr - Jun)</option>
                <option value="Q2">Q2 (Jul - Sep)</option>
                <option value="Q3">Q3 (Oct - Dec)</option>
                <option value="Q4">Q4 (Jan - Mar)</option>
              </select>
            )}

            {preset === 'CUSTOM' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  style={{ padding: '5px 8px', borderRadius: '8px', border: '1.5px solid #CBD5E1', fontSize: '12px' }}
                />
                <span style={{ fontSize: '12px', color: '#64748B' }}>to</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  style={{ padding: '5px 8px', borderRadius: '8px', border: '1.5px solid #CBD5E1', fontSize: '12px' }}
                />
              </div>
            )}
          </div>

          {/* Export, Sort & Print Buttons */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 10px',
              borderRadius: '8px',
              border: '1px solid #CBD5E1',
              backgroundColor: '#F8FAFC',
            }}>
              <ArrowUpDown size={13} color="#064D3D" />
              <span style={{ fontSize: '11.5px', fontWeight: 700, color: '#475569' }}>Sort:</span>
              <select
                value={invoiceSortBy}
                onChange={(e) => setInvoiceSortBy(e.target.value as any)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#0F172A',
                  outline: 'none',
                  cursor: 'pointer',
                }}
              >
                <option value="date_asc">Date: Oldest First</option>
                <option value="date_desc">Date: Newest First</option>
                <option value="inv_asc">Invoice ID: Low → High</option>
                <option value="inv_desc">Invoice ID: High → Low</option>
                <option value="amount_desc">Amount: High → Low</option>
                <option value="amount_asc">Amount: Low → High</option>
              </select>
            </div>
            <Button
              variant="outlined"
              size="sm"
              icon={<RefreshCw size={14} className={loading ? 'animate-spin' : ''} />}
              onClick={() => loadData(true)}
            >
              Refresh
            </Button>
            <Button
              variant="outlined"
              size="sm"
              icon={<FileJson size={14} />}
              onClick={handleExportPortalJson}
              title="Download official GSTN JSON file for Government GST Offline Tool"
            >
              GSTR-1 JSON
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Download size={14} />}
              onClick={handleExportCsv}
            >
              Export Excel / CSV
            </Button>
            <Button
              variant="tertiary"
              size="sm"
              icon={<Printer size={14} />}
              onClick={() => window.print()}
            >
              Print Return
            </Button>
          </div>
        </div>

        {/* Home State Mismatch Notice (if GSTIN state prefix differs from Sikar Rajasthan address) */}
        {report.store.hasStateMismatchWarning && (
          <div
            className="no-print"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              padding: '10px 16px',
              borderRadius: '10px',
              backgroundColor: '#FFFBEB',
              border: '1px solid #FCD34D',
              color: '#92400E',
              fontSize: '12.5px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <AlertTriangle size={16} style={{ flexShrink: 0 }} />
              <span>
                Your Store GSTIN (<strong>{report.store.gstin}</strong>) starts with{' '}
                <strong>{report.store.gstinStateCode} ({INDIAN_STATE_CODES[report.store.gstinStateCode || '08']})</strong>,
                while your Showroom Address mentions{' '}
                <strong>{report.store.addressStateCode} ({INDIAN_STATE_CODES[report.store.addressStateCode || '08']})</strong>.
                Confirm your Home State for CGST/SGST vs IGST calculation:
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <select
                value={report.store.homeStateCode}
                onChange={(e) => handleHomeStateChange(e.target.value)}
                style={{
                  padding: '4px 8px',
                  borderRadius: '6px',
                  border: '1px solid #D97706',
                  fontSize: '12px',
                  fontWeight: 700,
                  backgroundColor: '#FFFFFF',
                }}
              >
                {SORTED_STATE_ENTRIES.map(([code, name]) => (
                  <option key={code} value={code}>
                    {code} - {name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* 2. Classic Tally Prime Return Banner */}
        <div className="gst-banner" style={{
          background: 'linear-gradient(135deg, #043228 0%, #064D3D 100%)',
          color: '#FFFFFF',
          borderRadius: '12px',
          padding: '16px 22px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          boxShadow: '0 4px 14px rgba(4, 50, 40, 0.18)',
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span className="gst-badge-pill" style={{
                backgroundColor: '#84CC16',
                color: '#043228',
                fontWeight: 900,
                fontSize: '11px',
                padding: '3px 9px',
                borderRadius: '4px',
                letterSpacing: '0.05em',
              }}>
                GSTR-1
              </span>
              <h3 style={{ color: '#FFFFFF', fontSize: '18px', fontWeight: 800, margin: 0 }}>
                {report.store.name} — Outward Supplies Return
              </h3>
            </div>
            <div style={{ fontSize: '12.5px', color: '#A7F3E2', marginTop: '6px', display: 'flex', flexWrap: 'wrap', gap: '14px' }}>
              <span>Period: <strong style={{ color: '#FFFFFF' }}>{formatTallyDateRange(periodFrom, periodTo)}</strong></span>
              <span>Return Period (FP): <strong style={{ color: '#FEF08A' }}>{report.period.fp}</strong></span>
              <span>GSTIN: <strong style={{ color: '#FFFFFF', fontFamily: 'monospace' }}>{report.store.gstin}</strong></span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{
              backgroundColor: 'rgba(255,255,255,0.1)',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: '8px',
              padding: '6px 12px',
              fontSize: '12px',
            }}>
              <span style={{ color: '#A7F3E2', marginRight: '6px' }}>Home State:</span>
              <select
                className="no-print"
                value={report.store.homeStateCode}
                onChange={(e) => handleHomeStateChange(e.target.value)}
                style={{
                  background: 'transparent',
                  color: '#FFFFFF',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                {SORTED_STATE_ENTRIES.map(([code, name]) => (
                  <option key={code} value={code} style={{ color: '#0F172A' }}>
                    {code} - {name}
                  </option>
                ))}
              </select>
              <span style={{ display: 'none' }} className="print-only-inline">
                {report.store.homeStateCode} - {report.store.homeStateName}
              </span>
            </div>

            {report.voucherStats.uncertainCount === 0 ? (
              <div className="gst-status-pill" style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: 'rgba(132, 204, 22, 0.2)',
                border: '1px solid #84CC16',
                color: '#ECFCCB',
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 700,
              }}>
                <CheckCircle2 size={14} /> Ready for Filing
              </div>
            ) : (
              <button
                type="button"
                className="gst-status-pill"
                onClick={() => setActiveTab('MISMATCH')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: '#FEF3C7',
                  border: '1px solid #F59E0B',
                  color: '#92400E',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                <AlertTriangle size={14} /> {report.voucherStats.uncertainCount} Uncertain Transaction(s)
              </button>
            )}
          </div>
        </div>

        {/* 3. Tally Voucher Statistics Strip */}
        <div className="gst-stats-grid" style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '10px',
        }}>
          {[
            { label: 'Total Vouchers', value: report.voucherStats.totalVouchers, sub: 'Sales bills in period', accent: '#064D3D', bg: '#FFFFFF' },
            { label: 'Included in Return', value: report.voucherStats.includedInReturns, sub: `${report.voucherStats.taxableVouchers} taxable • ${report.voucherStats.exemptVouchers} nil/exempt`, accent: '#15803D', bg: '#FFFFFF' },
            { label: 'B2B Registered', value: report.voucherStats.b2bCount, sub: 'Invoices with valid GSTIN', accent: '#0369A1', bg: '#FFFFFF', tab: 'B2B' as GstTabId },
            { label: 'B2C Retail (Small + Large)', value: report.voucherStats.b2csCount + report.voucherStats.b2clCount, sub: `${report.b2csConsolidated.length} consolidated rate group(s)`, accent: '#0F172A', bg: '#FFFFFF', tab: 'B2CS' as GstTabId },
            {
              label: 'Uncertain / Mismatch',
              value: report.voucherStats.uncertainCount,
              sub: report.voucherStats.uncertainCount > 0 ? 'Click to review issues' : 'Zero discrepancies',
              accent: report.voucherStats.uncertainCount > 0 ? '#D97706' : '#15803D',
              bg: report.voucherStats.uncertainCount > 0 ? '#FFFBEB' : '#FFFFFF',
              tab: 'MISMATCH' as GstTabId,
            },
          ].map((stat, i) => (
            <div
              key={i}
              onClick={() => stat.tab && setActiveTab(stat.tab)}
              style={{
                backgroundColor: stat.bg,
                border: '1px solid #CBD5E1',
                borderLeft: `4px solid ${stat.accent}`,
                borderRadius: '8px',
                padding: '10px 14px',
                cursor: stat.tab ? 'pointer' : 'default',
              }}
            >
              <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                {stat.label}
              </div>
              <div style={{ fontSize: '20px', fontWeight: 800, color: stat.accent, marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                {stat.value}
              </div>
              <div style={{ fontSize: '11px', color: '#64748B', marginTop: '1px' }}>{stat.sub}</div>
            </div>
          ))}
        </div>

        {/* 4. Tally Section Drill-Down Tabs */}
        <div
          className="no-print"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            overflowX: 'auto',
            paddingBottom: '4px',
            borderBottom: '2px solid #CBD5E1',
          }}
        >
          {tabItems.map(tab => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '8px 8px 0 0',
                  border: '1px solid',
                  borderColor: isActive ? '#064D3D' : 'transparent',
                  borderBottom: 'none',
                  backgroundColor: isActive
                    ? '#064D3D'
                    : tab.alert
                    ? '#FEF3C7'
                    : '#E2E8F0',
                  color: isActive ? '#FFFFFF' : tab.alert ? '#92400E' : '#334155',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span style={{
                    fontSize: '10.5px',
                    fontWeight: 800,
                    padding: '1px 6px',
                    borderRadius: '9999px',
                    backgroundColor: isActive ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.08)',
                    color: isActive ? '#FFFFFF' : 'inherit',
                  }}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Back Bar when inside any Drill-down View */}
        {activeTab !== 'SUMMARY' && (
          <div className="no-print" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
            <button
              type="button"
              onClick={() => setActiveTab('SUMMARY')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                backgroundColor: '#FFFFFF',
                color: '#064D3D',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <ArrowLeft size={14} /> Back to GSTR-1 Summary (Esc)
            </button>

            {activeTab === 'HSN' && (
              <Button
                variant="outlined"
                size="sm"
                icon={<Settings2 size={14} />}
                onClick={() => {
                  setEditingHsnMap(getCategoryHsnMap());
                  setIsHsnModalOpen(true);
                }}
              >
                Configure Category HSN Codes
              </Button>
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 1: TALLY PRIME GSTR-1 SUMMARY                           */}
        {/* ============================================================ */}
        {activeTab === 'SUMMARY' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div className="gst-table-wrap" style={{
              border: '1.5px solid #94A3B8',
              borderRadius: '10px',
              overflowX: 'auto',
              backgroundColor: '#FFFFFF',
              boxShadow: 'var(--shadow-sm)',
            }}>
              <div style={{
                padding: '10px 16px',
                backgroundColor: '#F1F5F9',
                borderBottom: '1px solid #CBD5E1',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}>
                <div style={{ fontSize: '13px', fontWeight: 800, color: '#0F172A' }}>
                  GSTR-1 Return Particulars <span className="no-print">(Click any row to drill down)</span>
                </div>
                <div style={{ fontSize: '11.5px', color: '#475569', fontWeight: 600 }}>
                  Amounts in INR (₹)
                </div>
              </div>

              <table className="gst-table" style={{ width: '100%', minWidth: '920px', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...tallyThStyle, textAlign: 'left' }}>Particulars</th>
                    <th style={{ ...tallyThStyle, textAlign: 'center' }}>Table</th>
                    <th style={{ ...tallyThStyle, textAlign: 'center' }}>Vouchers</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>Taxable Amt</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>IGST</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>CGST</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>SGST</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>Total Tax</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right', borderRight: 'none' }}>Invoice Amt</th>
                  </tr>
                </thead>
                <tbody>
                  {report.sectionSummary.map((row, idx) => (
                    <tr
                      key={row.id}
                      onClick={() => setActiveTab(row.id)}
                      style={{
                        backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC',
                        cursor: 'pointer',
                        transition: 'background-color 0.12s ease',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = '#FEF9C3';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
                      }}
                    >
                      <td style={{ ...tallyTdStyle, fontWeight: 700, color: '#064D3D' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                          <div>
                            <div>{row.particulars}</div>
                            <div style={{ fontSize: '11px', fontWeight: 500, color: '#64748B', marginTop: '1px' }}>
                              {row.description}
                            </div>
                          </div>
                          <ChevronRight size={15} color="#94A3B8" className="no-print" />
                        </div>
                      </td>
                      <td style={{ ...tallyTdStyle, textAlign: 'center', fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
                        <span style={{
                          backgroundColor: '#F1F5F9',
                          border: '1px solid #CBD5E1',
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '11px',
                        }}>
                          {row.tableCode}
                        </span>
                      </td>
                      <td style={{ ...tallyTdStyle, textAlign: 'center', fontWeight: 700 }}>
                        {row.voucherCount}
                      </td>
                      <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 600 }}>
                        {row.id === 'DOC' ? '—' : formatInr(row.taxableValue)}
                      </td>
                      <td style={{ ...tallyTdStyle, textAlign: 'right', color: row.igst > 0 ? '#0369A1' : '#64748B' }}>
                        {row.id === 'DOC' ? '—' : formatInr(row.igst)}
                      </td>
                      <td style={{ ...tallyTdStyle, textAlign: 'right' }}>
                        {row.id === 'DOC' ? '—' : formatInr(row.cgst)}
                      </td>
                      <td style={{ ...tallyTdStyle, textAlign: 'right' }}>
                        {row.id === 'DOC' ? '—' : formatInr(row.sgst)}
                      </td>
                      <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 700, color: '#065F46' }}>
                        {row.id === 'DOC' ? '—' : formatInr(row.totalTax)}
                      </td>
                      <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 800, color: '#0F172A', borderRight: 'none' }}>
                        {row.id === 'DOC' ? '—' : formatInr(row.invoiceAmount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td style={tallyTotalTdStyle} colSpan={2}>
                      TOTAL OUTWARD SUPPLIES (Tables 4 + 5 + 7 + 8)
                    </td>
                    <td style={{ ...tallyTotalTdStyle, textAlign: 'center' }}>
                      {report.voucherStats.totalVouchers}
                    </td>
                    <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>
                      ₹{formatInr(report.totals.taxableValue)}
                    </td>
                    <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>
                      ₹{formatInr(report.totals.igst)}
                    </td>
                    <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>
                      ₹{formatInr(report.totals.cgst)}
                    </td>
                    <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>
                      ₹{formatInr(report.totals.sgst)}
                    </td>
                    <td style={{ ...tallyTotalTdStyle, textAlign: 'right', color: '#BEF264' }}>
                      ₹{formatInr(report.totals.totalTax)}
                    </td>
                    <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>
                      ₹{formatInr(report.totals.invoiceAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>

              <div style={{
                padding: '9px 16px',
                backgroundColor: hsnReconciled ? '#F0FDF4' : '#FEF2F2',
                borderTop: '1px solid #CBD5E1',
                fontSize: '12px',
                color: hsnReconciled ? '#166534' : '#991B1B',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px',
              }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
                  {hsnReconciled ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                  {hsnReconciled
                    ? 'HSN Reconciliation Passed: Table 12 HSN Summary matches Total Outward Supplies.'
                    : 'HSN Summary has minor difference from Outward Supplies — check invoices with empty line items.'}
                </span>
                <span className="no-print" style={{ fontSize: '11px', color: '#475569' }}>
                  Tip: Press <strong>Esc</strong> inside any sub-table to return here
                </span>
              </div>
            </div>

            {/* Bottom 2-Column Govt Portal Filing Helpers */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '18px' }}>
              {/* Card 1: GSTR-3B Live Output + Purchase ITC Net Liability Summary */}
              <Card
                className="gst-gstr3b-card"
                title="GSTR-3B Output, Purchase ITC & Net Payable"
                subtitle="Live calculation connected to Sales (Table 3.1) & Purchase Orders (Table 4)"
                action={
                  <button
                    type="button"
                    className="no-print"
                    onClick={() => setActiveTab('GSTR3B')}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '5px 10px',
                      borderRadius: '6px',
                      border: '1px solid #064D3D',
                      backgroundColor: '#ECFDF5',
                      color: '#064D3D',
                      fontSize: '11.5px',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    Open Full GSTR-3B <ChevronRight size={14} />
                  </button>
                }
              >
                <table className="gst-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#F1F5F9', borderBottom: '1px solid #CBD5E1' }}>
                      <th style={{ padding: '8px', textAlign: 'left', fontWeight: 700 }}>GSTR-3B Section</th>
                      <th style={{ padding: '8px', textAlign: 'right', fontWeight: 700 }}>IGST</th>
                      <th style={{ padding: '8px', textAlign: 'right', fontWeight: 700 }}>CGST</th>
                      <th style={{ padding: '8px', textAlign: 'right', fontWeight: 700 }}>SGST</th>
                      <th style={{ padding: '8px', textAlign: 'right', fontWeight: 700 }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid #E2E8F0' }}>
                      <td style={{ padding: '9px 8px', fontWeight: 600 }}>3.1(a) Output Tax (Sales)</td>
                      <td style={{ padding: '9px 8px', textAlign: 'right' }}>₹{formatInr(gstr3b.table6_1.outputTax.igst)}</td>
                      <td style={{ padding: '9px 8px', textAlign: 'right' }}>₹{formatInr(gstr3b.table6_1.outputTax.cgst)}</td>
                      <td style={{ padding: '9px 8px', textAlign: 'right' }}>₹{formatInr(gstr3b.table6_1.outputTax.sgst)}</td>
                      <td style={{ padding: '9px 8px', textAlign: 'right', fontWeight: 700 }}>₹{formatInr(gstr3b.table6_1.outputTax.total)}</td>
                    </tr>
                    <tr style={{ borderBottom: '1px solid #E2E8F0', backgroundColor: '#F0FDF4' }}>
                      <td style={{ padding: '9px 8px', fontWeight: 700, color: '#15803D' }}>
                        4(A) Purchase ITC ({gstr3b.table4.eligibleCount} PO{gstr3b.table4.eligibleCount === 1 ? '' : 's'})
                      </td>
                      <td style={{ padding: '9px 8px', textAlign: 'right', color: '#15803D' }}>-₹{formatInr(gstr3b.table4.eligibleItc.igst)}</td>
                      <td style={{ padding: '9px 8px', textAlign: 'right', color: '#15803D' }}>-₹{formatInr(gstr3b.table4.eligibleItc.cgst)}</td>
                      <td style={{ padding: '9px 8px', textAlign: 'right', color: '#15803D' }}>-₹{formatInr(gstr3b.table4.eligibleItc.sgst)}</td>
                      <td style={{ padding: '9px 8px', textAlign: 'right', fontWeight: 800, color: '#15803D' }}>-₹{formatInr(gstr3b.table4.eligibleItc.total)}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr style={{ backgroundColor: '#ECFDF5' }}>
                      <td style={{ padding: '10px 8px', fontWeight: 800, color: '#064D3D' }}>
                        6.1 Net Cash GST Payable
                      </td>
                      <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 800, color: '#064D3D' }}>
                        ₹{formatInr(gstr3b.table6_1.netCashPayable.igst)}
                      </td>
                      <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 800, color: '#064D3D' }}>
                        ₹{formatInr(gstr3b.table6_1.netCashPayable.cgst)}
                      </td>
                      <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 800, color: '#064D3D' }}>
                        ₹{formatInr(gstr3b.table6_1.netCashPayable.sgst)}
                      </td>
                      <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 900, color: '#064D3D', fontSize: '14px' }}>
                        ₹{formatInr(gstr3b.table6_1.netCashPayable.total)}
                      </td>
                    </tr>
                    {gstr3b.table6_1.closingItcBalance.total > 0 && (
                      <tr style={{ backgroundColor: '#EFF6FF' }}>
                        <td colSpan={4} style={{ padding: '7px 8px', fontWeight: 700, color: '#1D4ED8', fontSize: '12px' }}>
                          Closing ITC Credit Carried Forward
                        </td>
                        <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 800, color: '#1D4ED8', fontSize: '12.5px' }}>
                          ₹{formatInr(gstr3b.table6_1.closingItcBalance.total)}
                        </td>
                      </tr>
                    )}
                  </tfoot>
                </table>
              </Card>

              {/* Card 2: Step-by-Step Government Portal Filling Guide */}
              <Card
                className="no-print"
                title="Government GST Portal (gst.gov.in) Entry Guide"
                subtitle="Quick checklist for filling the online GSTR-1 form manually or via Offline Tool"
                action={<FileSpreadsheet size={18} color="#064D3D" />}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12.5px', color: '#334155' }}>
                  <div style={{ padding: '8px 12px', borderRadius: '8px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                    <strong>1. Tile 4A, 4B, 6B, 6C (B2B Invoices):</strong> Open the <em>4A - B2B</em> tab and add each registered customer invoice ({report.voucherStats.b2bCount} invoice{report.voucherStats.b2bCount === 1 ? '' : 's'}) using their GSTIN & Taxable Value.
                  </div>
                  <div style={{ padding: '8px 12px', borderRadius: '8px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                    <strong>2. Tile 7 (B2C Others / Small):</strong> Open the <em>7 - B2C Small</em> tab and copy the <strong>Consolidated State + Tax Rate</strong> totals ({report.b2csConsolidated.length} row{report.b2csConsolidated.length === 1 ? '' : 's'}) — do not enter retail bills individually on the portal!
                  </div>
                  <div style={{ padding: '8px 12px', borderRadius: '8px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                    <strong>3. Tile 12 (HSN-wise Summary):</strong> Open <em>12 - HSN Summary</em> and enter total Qty, Taxable Value, CGST, SGST, and IGST per HSN code ({report.hsnSummary.length} HSN group{report.hsnSummary.length === 1 ? '' : 's'}).
                  </div>
                  <div style={{ padding: '8px 12px', borderRadius: '8px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                    <strong>4. Tile 13 (Documents Issued):</strong> Open <em>13 - Docs Issued</em> and enter Sr. No. From <strong>{report.docSummary[0]?.srNoFrom || '—'}</strong> to <strong>{report.docSummary[0]?.srNoTo || '—'}</strong> ({report.voucherStats.totalVouchers} issued).
                  </div>
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 1B: GSTR-3B RETURN & PURCHASE ORDER ITC                 */}
        {/* ============================================================ */}
        {activeTab === 'GSTR3B' && (() => {
          const poSearch = searchQuery.trim().toLowerCase();
          const filteredPos = poSearch
            ? gstr3b.processedPurchases.filter(
                p =>
                  p.purchase.poNumber.toLowerCase().includes(poSearch) ||
                  p.purchase.supplierName.toLowerCase().includes(poSearch) ||
                  (p.purchase.supplierInvoiceNo || '').toLowerCase().includes(poSearch) ||
                  p.supplierGstin.toLowerCase().includes(poSearch)
              )
            : gstr3b.processedPurchases;

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              {/* Top Filter & Status Strip */}
              <div
                className="no-print"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  backgroundColor: '#ECFDF5',
                  border: '1px solid #A7F3D0',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: '#064D3D', fontWeight: 700 }}>
                  <Landmark size={16} />
                  <span>
                    GSTR-3B auto-syncs Output GST from Sales with Input Tax Credit (ITC) from Admin Purchase Orders.
                  </span>
                </div>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#064D3D', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={receivedPoOnly}
                    onChange={(e) => setReceivedPoOnly(e.target.checked)}
                  />
                  Include Stock-Received POs Only
                </label>
              </div>

              {/* 4 KPI Summary Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '12px' }}>
                <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #0F172A', borderRadius: '8px', padding: '12px 14px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>3.1 Output GST Liability</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F172A', marginTop: '3px' }}>₹{formatInr(gstr3b.table6_1.outputTax.total)}</div>
                  <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                    Taxable Sales: ₹{formatInr(gstr3b.table3_1.outwardTaxableValue)}
                  </div>
                </div>
                <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #15803D', borderRadius: '8px', padding: '12px 14px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>4(A) Eligible Purchase ITC</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#15803D', marginTop: '3px' }}>₹{formatInr(gstr3b.table4.eligibleItc.total)}</div>
                  <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                    From {gstr3b.table4.eligibleCount} Purchase Order{gstr3b.table4.eligibleCount === 1 ? '' : 's'}
                  </div>
                </div>
                <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #064D3D', borderRadius: '8px', padding: '12px 14px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>6.1 Net Cash GST Payable</div>
                  <div style={{ fontSize: '20px', fontWeight: 900, color: '#064D3D', marginTop: '3px' }}>₹{formatInr(gstr3b.table6_1.netCashPayable.total)}</div>
                  <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                    After Rule 88A ITC set-off
                  </div>
                </div>
                <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', borderLeft: '4px solid #0369A1', borderRadius: '8px', padding: '12px 14px' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Closing ITC Carry-Forward</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#0369A1', marginTop: '3px' }}>₹{formatInr(gstr3b.table6_1.closingItcBalance.total)}</div>
                  <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                    Available credit for next period
                  </div>
                </div>
              </div>

              {/* Tables 3.1 & 4 Side-by-Side */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '16px' }}>
                <div className="gst-table-wrap" style={{ border: '1px solid #CBD5E1', borderRadius: '10px', overflowX: 'auto', backgroundColor: '#FFFFFF' }}>
                  <div style={{ padding: '10px 14px', backgroundColor: '#F1F5F9', borderBottom: '1px solid #CBD5E1', fontWeight: 800, fontSize: '13px' }}>
                    Table 3.1 — Outward Supplies (Sales)
                  </div>
                  <table className="gst-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={{ ...tallyThStyle, textAlign: 'left' }}>Nature of Supplies</th>
                        <th style={{ ...tallyThStyle, textAlign: 'right' }}>Taxable</th>
                        <th style={{ ...tallyThStyle, textAlign: 'right' }}>IGST</th>
                        <th style={{ ...tallyThStyle, textAlign: 'right' }}>CGST</th>
                        <th style={{ ...tallyThStyle, textAlign: 'right', borderRight: 'none' }}>SGST</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ ...tallyTdStyle, fontWeight: 600 }}>3.1(a) Outward Taxable Supplies</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 700 }}>{formatInr(gstr3b.table3_1.outwardTaxableValue)}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(gstr3b.table3_1.igst)}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(gstr3b.table3_1.cgst)}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', borderRight: 'none' }}>{formatInr(gstr3b.table3_1.sgst)}</td>
                      </tr>
                      <tr>
                        <td style={{ ...tallyTdStyle, fontWeight: 600 }}>3.1(c) Nil Rated / Exempted</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 700 }}>{formatInr(gstr3b.table3_1.nilExemptSupply)}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', color: '#94A3B8' }}>0.00</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', color: '#94A3B8' }}>0.00</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', color: '#94A3B8', borderRight: 'none' }}>0.00</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="gst-table-wrap" style={{ border: '1px solid #CBD5E1', borderRadius: '10px', overflowX: 'auto', backgroundColor: '#FFFFFF' }}>
                  <div style={{ padding: '10px 14px', backgroundColor: '#F1F5F9', borderBottom: '1px solid #CBD5E1', fontWeight: 800, fontSize: '13px' }}>
                    Table 4 &amp; 5 — Eligible ITC &amp; Inward Supplies (Purchase Orders)
                  </div>
                  <table className="gst-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={{ ...tallyThStyle, textAlign: 'left' }}>Particulars</th>
                        <th style={{ ...tallyThStyle, textAlign: 'right' }}>IGST</th>
                        <th style={{ ...tallyThStyle, textAlign: 'right' }}>CGST</th>
                        <th style={{ ...tallyThStyle, textAlign: 'right' }}>SGST</th>
                        <th style={{ ...tallyThStyle, textAlign: 'right', borderRight: 'none' }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ ...tallyTdStyle, fontWeight: 700, color: '#15803D' }}>4(A)(5) All Other ITC ({gstr3b.table4.eligibleCount} POs)</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(gstr3b.table4.eligibleItc.igst)}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(gstr3b.table4.eligibleItc.cgst)}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(gstr3b.table4.eligibleItc.sgst)}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 800, color: '#15803D', borderRight: 'none' }}>{formatInr(gstr3b.table4.eligibleItc.total)}</td>
                      </tr>
                      <tr>
                        <td style={{ ...tallyTdStyle, fontWeight: 600, color: '#B45309' }}>4(D) Ineligible ITC ({gstr3b.table4.ineligibleCount} POs)</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(gstr3b.table4.ineligibleItc.igst)}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(gstr3b.table4.ineligibleItc.cgst)}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(gstr3b.table4.ineligibleItc.sgst)}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', borderRight: 'none' }}>{formatInr(gstr3b.table4.ineligibleItc.total)}</td>
                      </tr>
                      <tr>
                        <td style={{ ...tallyTdStyle, fontWeight: 600, color: '#64748B' }}>Table 5 Non-GST Inward ({gstr3b.table4.nonGstCount} POs)</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', color: '#94A3B8' }}>0.00</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', color: '#94A3B8' }}>0.00</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', color: '#94A3B8' }}>0.00</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 700, borderRight: 'none' }}>{formatInr(gstr3b.table5.nonGstInwardValue)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Table 6.1 Tax Payment & ITC Set-off Matrix */}
              <div className="gst-table-wrap" style={{ border: '1.5px solid #064D3D', borderRadius: '10px', overflowX: 'auto', backgroundColor: '#FFFFFF' }}>
                <div style={{ padding: '11px 16px', backgroundColor: '#ECFDF5', borderBottom: '1px solid #A7F3D0', fontWeight: 800, fontSize: '13.5px', color: '#064D3D' }}>
                  Table 6.1 — Payment of Tax &amp; ITC Set-Off (Rule 88A)
                </div>
                <table className="gst-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ ...tallyThStyle, textAlign: 'left' }}>Tax Head</th>
                      <th style={{ ...tallyThStyle, textAlign: 'right' }}>Output Tax Payable</th>
                      <th style={{ ...tallyThStyle, textAlign: 'right' }}>Purchase ITC Available</th>
                      <th style={{ ...tallyThStyle, textAlign: 'right' }}>Paid Through ITC</th>
                      <th style={{ ...tallyThStyle, textAlign: 'right' }}>Net Tax Payable in Cash</th>
                      <th style={{ ...tallyThStyle, textAlign: 'right', borderRight: 'none' }}>Closing ITC Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {([
                      { label: 'IGST', k: 'igst' as const },
                      { label: 'CGST', k: 'cgst' as const },
                      { label: 'SGST', k: 'sgst' as const },
                    ]).map((row, idx) => (
                      <tr key={row.k} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                        <td style={{ ...tallyTdStyle, fontWeight: 800, color: '#0F172A' }}>{row.label}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 600 }}>₹{formatInr(gstr3b.table6_1.outputTax[row.k])}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', color: '#15803D', fontWeight: 600 }}>₹{formatInr(gstr3b.table6_1.itcAvailable[row.k])}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', color: '#15803D', fontWeight: 700 }}>₹{formatInr(gstr3b.table6_1.itcUtilized[row.k])}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', color: '#064D3D', fontWeight: 800 }}>₹{formatInr(gstr3b.table6_1.netCashPayable[row.k])}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', color: '#0369A1', fontWeight: 700, borderRight: 'none' }}>₹{formatInr(gstr3b.table6_1.closingItcBalance[row.k])}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td style={tallyTotalTdStyle}>TOTAL</td>
                      <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>₹{formatInr(gstr3b.table6_1.outputTax.total)}</td>
                      <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>₹{formatInr(gstr3b.table6_1.itcAvailable.total)}</td>
                      <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>₹{formatInr(gstr3b.table6_1.itcUtilized.total)}</td>
                      <td style={{ ...tallyTotalTdStyle, textAlign: 'right', color: '#BEF264' }}>₹{formatInr(gstr3b.table6_1.netCashPayable.total)}</td>
                      <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>₹{formatInr(gstr3b.table6_1.closingItcBalance.total)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Purchase Orders ITC Register */}
              <div className="gst-table-wrap" style={{ border: '1px solid #CBD5E1', borderRadius: '10px', overflowX: 'auto', backgroundColor: '#FFFFFF' }}>
                <div style={{ padding: '11px 16px', backgroundColor: '#F1F5F9', borderBottom: '1px solid #CBD5E1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>
                      Purchase Orders ITC Register ({filteredPos.length})
                    </div>
                    <div style={{ fontSize: '11.5px', color: '#475569' }}>
                      Any Purchase Order created or updated by Admin in Purchases automatically updates this GSTR-3B ledger
                    </div>
                  </div>
                  <Badge variant="primary">Total PO Value: ₹{formatInr(gstr3b.purchaseStats.totalPurchaseValue)}</Badge>
                </div>
                <table className="gst-table" style={{ width: '100%', minWidth: '960px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ ...tallyThStyle, textAlign: 'left' }}>Date</th>
                      <th style={{ ...tallyThStyle, textAlign: 'left' }}>PO / Bill No.</th>
                      <th style={{ ...tallyThStyle, textAlign: 'left' }}>Supplier</th>
                      <th style={{ ...tallyThStyle, textAlign: 'left' }}>Supplier GSTIN</th>
                      <th style={{ ...tallyThStyle, textAlign: 'center' }}>Status</th>
                      <th style={{ ...tallyThStyle, textAlign: 'center' }}>Rate</th>
                      <th style={{ ...tallyThStyle, textAlign: 'right' }}>Taxable Value</th>
                      <th style={{ ...tallyThStyle, textAlign: 'right' }}>IGST</th>
                      <th style={{ ...tallyThStyle, textAlign: 'right' }}>CGST</th>
                      <th style={{ ...tallyThStyle, textAlign: 'right' }}>SGST</th>
                      <th style={{ ...tallyThStyle, textAlign: 'right' }}>Total PO</th>
                      <th style={{ ...tallyThStyle, textAlign: 'center', borderRight: 'none' }}>ITC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPos.length === 0 ? (
                      <tr>
                        <td colSpan={12} style={{ padding: '32px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
                          No purchase orders found in {report.period.label}. Create a Purchase Order in Purchases to update GSTR-3B ITC.
                        </td>
                      </tr>
                    ) : (
                      filteredPos.map((p, idx) => (
                        <React.Fragment key={p.purchase.id}>
                          <tr style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                            <td style={{ ...tallyTdStyle, whiteSpace: 'nowrap', color: '#475569' }}>{p.invoiceDateFormatted}</td>
                            <td style={{ ...tallyTdStyle, whiteSpace: 'nowrap' }}>
                              <div style={{ fontWeight: 700, color: '#064D3D' }}>{p.purchase.poNumber}</div>
                              {p.purchase.supplierInvoiceNo && (
                                <div style={{ fontSize: '10.5px', color: '#64748B' }}>Bill: {p.purchase.supplierInvoiceNo}</div>
                              )}
                            </td>
                            <td style={{ ...tallyTdStyle, fontWeight: 600 }}>
                              <div>{p.purchase.supplierName}</div>
                              <div style={{ fontSize: '10.5px', color: '#64748B' }}>{p.posCode}-{p.posName}</div>
                            </td>
                            <td style={{ ...tallyTdStyle, fontFamily: 'monospace', fontSize: '11.5px' }}>
                              {p.supplierGstin ? (
                                <span style={{ color: p.isValidSupplierGstin ? '#065F46' : '#B91C1C', fontWeight: 700 }}>{p.supplierGstin}</span>
                              ) : (
                                <span style={{ color: '#94A3B8' }}>Not Provided</span>
                              )}
                            </td>
                            <td style={{ ...tallyTdStyle, textAlign: 'center' }}>
                              <Badge variant={p.purchase.status === 'Received' ? 'success' : 'warning'} size="sm">
                                {p.purchase.status}
                              </Badge>
                            </td>
                            <td style={{ ...tallyTdStyle, textAlign: 'center', fontWeight: 700 }}>{p.taxRate}%</td>
                            <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 600 }}>{formatInr(p.taxableValue)}</td>
                            <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(p.igst)}</td>
                            <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(p.cgst)}</td>
                            <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(p.sgst)}</td>
                            <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 800 }}>{formatInr(p.invoiceValue)}</td>
                            <td style={{ ...tallyTdStyle, textAlign: 'center', borderRight: 'none' }}>
                              <Badge
                                variant={p.taxMode === 'none' ? 'secondary' : p.itcEligible ? 'success' : 'warning'}
                                size="sm"
                              >
                                {p.taxMode === 'none' ? 'No GST' : p.itcEligible ? 'Eligible' : 'Ineligible'}
                              </Badge>
                            </td>
                          </tr>
                          {p.issues.length > 0 && (
                            <tr style={{ backgroundColor: '#FFFBEB' }}>
                              <td colSpan={12} style={{ padding: '5px 12px', fontSize: '11px', color: '#92400E', borderBottom: '1px solid #FDE68A' }}>
                                <strong>Note:</strong> {p.issues.join(' | ')}
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {/* ============================================================ */}
        {/* VIEW 2: 4A B2B INVOICES                                      */}
        {/* ============================================================ */}
        {activeTab === 'B2B' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>
                  Table 4A, 4B, 4C, 6B, 6C — B2B Invoices (Supplies to Registered Customers)
                </h4>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748B' }}>
                  Includes only sales where the customer has a valid 15-character GSTIN.
                </p>
              </div>
              <Badge variant="primary">{report.b2bInvoices.length} B2B Invoices</Badge>
            </div>
            {renderInvoiceTable(
              report.b2bInvoices,
              'No B2B (Registered GSTIN) invoices found in this period. Add customer GSTIN in Customers or during Checkout to classify invoices as B2B.'
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 3: 5A B2C LARGE                                         */}
        {/* ============================================================ */}
        {activeTab === 'B2CL' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div>
              <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>
                Table 5A, 5B — B2C (Large) Invoices
              </h4>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748B' }}>
                Inter-State supplies to unregistered buyers where invoice value exceeds ₹2,50,000.
              </p>
            </div>
            {renderInvoiceTable(
              report.b2clInvoices,
              'No B2C (Large) Inter-State invoices > ₹2,50,000 found in this period.'
            )}
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 4: 7 B2C SMALL (CONSOLIDATED + VOUCHER DRILLDOWN)       */}
        {/* ============================================================ */}
        {activeTab === 'B2CS' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Part A: Portal Table 7 Consolidated Table */}
            <div className="gst-table-wrap" style={{
              border: '1.5px solid #064D3D',
              borderRadius: '10px',
              overflowX: 'auto',
              backgroundColor: '#FFFFFF',
            }}>
              <div style={{
                padding: '12px 16px',
                backgroundColor: '#ECFDF5',
                borderBottom: '1px solid #A7F3D0',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
              }}>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 800, color: '#064D3D' }}>
                    GSTR-1 Table 7 — Consolidated B2C (Others) for Government Portal Entry
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#047857' }}>
                    Enter these consolidated State + Tax Rate totals directly into Tile 7 (B2CS) on gst.gov.in
                  </div>
                </div>
                <Badge variant="success">{report.b2csConsolidated.length} Consolidated Group(s)</Badge>
              </div>

              <table className="gst-table" style={{ width: '100%', minWidth: '820px', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...tallyThStyle, textAlign: 'center' }}>Type</th>
                    <th style={{ ...tallyThStyle, textAlign: 'left' }}>Place Of Supply (State)</th>
                    <th style={{ ...tallyThStyle, textAlign: 'center' }}>Rate (%)</th>
                    <th style={{ ...tallyThStyle, textAlign: 'center' }}>Invoices</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>Taxable Value (₹)</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>IGST (₹)</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>CGST (₹)</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>SGST (₹)</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right', borderRight: 'none' }}>Total Value (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {report.b2csConsolidated.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ padding: '32px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
                        No B2C (Small) taxable invoices in this period.
                      </td>
                    </tr>
                  ) : (
                    report.b2csConsolidated.map((r, idx) => (
                      <tr key={r.key} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                        <td style={{ ...tallyTdStyle, textAlign: 'center', fontWeight: 700 }}>{r.type}</td>
                        <td style={{ ...tallyTdStyle, fontWeight: 700, color: '#0F172A' }}>
                          {r.posCode}-{r.posName}
                        </td>
                        <td style={{ ...tallyTdStyle, textAlign: 'center', fontWeight: 700 }}>{r.rate}%</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'center', fontWeight: 700 }}>{r.invoiceCount}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 700 }}>
                          {formatInr(r.taxableValue)}
                          {renderCopyButton(r.taxableValue.toFixed(2), `b2cs_tx_${r.key}`, '')}
                        </td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right' }}>
                          {formatInr(r.igst)}
                          {r.igst > 0 && renderCopyButton(r.igst.toFixed(2), `b2cs_ig_${r.key}`, '')}
                        </td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right' }}>
                          {formatInr(r.cgst)}
                          {r.cgst > 0 && renderCopyButton(r.cgst.toFixed(2), `b2cs_cg_${r.key}`, '')}
                        </td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right' }}>
                          {formatInr(r.sgst)}
                          {r.sgst > 0 && renderCopyButton(r.sgst.toFixed(2), `b2cs_sg_${r.key}`, '')}
                        </td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 800, borderRight: 'none' }}>
                          {formatInr(r.totalValue)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Part B: Detailed Invoice Breakdown */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: '#334155' }}>
                Underlying B2C (Small) Retail Vouchers ({report.b2csInvoices.length})
              </h4>
              {renderInvoiceTable(report.b2csInvoices, 'No B2C retail invoices in this period.')}
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 5: 8 NIL RATED / EXEMPT                                 */}
        {/* ============================================================ */}
        {activeTab === 'NIL' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            <div className="gst-table-wrap" style={{
              border: '1px solid #CBD5E1',
              borderRadius: '10px',
              overflowX: 'auto',
              backgroundColor: '#FFFFFF',
            }}>
              <div style={{ padding: '12px 16px', backgroundColor: '#F1F5F9', borderBottom: '1px solid #CBD5E1', fontWeight: 800, fontSize: '13.5px' }}>
                GSTR-1 Table 8 — Nil Rated, Exempted & Non-GST Outward Supplies
              </div>
              <table className="gst-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...tallyThStyle, textAlign: 'left' }}>Description</th>
                    <th style={{ ...tallyThStyle, textAlign: 'center' }}>Vouchers</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>Nil Rated Supplies (₹)</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>Exempted (₹)</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right', borderRight: 'none' }}>Non-GST Supplies (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {report.nilSummary.map((n, i) => (
                    <tr key={i} style={{ backgroundColor: i % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                      <td style={{ ...tallyTdStyle, fontWeight: 600 }}>{n.description}</td>
                      <td style={{ ...tallyTdStyle, textAlign: 'center', fontWeight: 700 }}>{n.voucherCount}</td>
                      <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 700 }}>{formatInr(n.nilRatedAmount)}</td>
                      <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(n.exemptedAmount)}</td>
                      <td style={{ ...tallyTdStyle, textAlign: 'right', borderRight: 'none' }}>{formatInr(n.nonGstAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {renderInvoiceTable(report.nilInvoices, 'No Nil-rated or zero-GST invoices found in this period.')}
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 6: 12 HSN SUMMARY                                       */}
        {/* ============================================================ */}
        {activeTab === 'HSN' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div className="gst-table-wrap" style={{
              border: '1.5px solid #94A3B8',
              borderRadius: '10px',
              overflowX: 'auto',
              backgroundColor: '#FFFFFF',
            }}>
              <div style={{
                padding: '12px 16px',
                backgroundColor: '#F1F5F9',
                borderBottom: '1px solid #CBD5E1',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
              }}>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A' }}>
                    GSTR-1 Table 12 — HSN-wise Summary of Outward Supplies
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#475569' }}>
                    Amounts proportionally reconciled against invoice discounts and tax modes
                  </div>
                </div>
                <Badge variant="primary">{report.hsnSummary.length} HSN Row(s)</Badge>
              </div>

              <table className="gst-table" style={{ width: '100%', minWidth: '920px', borderCollapse: 'collapse' }}>
                <thead>
                  <tr>
                    <th style={{ ...tallyThStyle, textAlign: 'left' }}>HSN</th>
                    <th style={{ ...tallyThStyle, textAlign: 'left' }}>Description</th>
                    <th style={{ ...tallyThStyle, textAlign: 'center' }}>UQC</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>Total Qty</th>
                    <th style={{ ...tallyThStyle, textAlign: 'center' }}>Rate</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>Total Value</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>Taxable Value</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>IGST</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right' }}>CGST</th>
                    <th style={{ ...tallyThStyle, textAlign: 'right', borderRight: 'none' }}>SGST</th>
                  </tr>
                </thead>
                <tbody>
                  {report.hsnSummary.length === 0 ? (
                    <tr>
                      <td colSpan={10} style={{ padding: '32px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
                        No items sold in the selected period.
                      </td>
                    </tr>
                  ) : (
                    report.hsnSummary.map((h, idx) => (
                      <tr key={h.key} style={{ backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' }}>
                        <td style={{ ...tallyTdStyle, fontWeight: 800, color: '#064D3D', fontFamily: 'monospace', fontSize: '13px' }}>
                          {h.hsnCode}
                          {renderCopyButton(h.hsnCode, `hsn_${h.key}`, '')}
                        </td>
                        <td style={{ ...tallyTdStyle, fontWeight: 600 }}>{h.description}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'center', fontWeight: 600 }}>{h.uqc}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 700 }}>{h.totalQty}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'center', fontWeight: 700 }}>{h.rate}%</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 700 }}>{formatInr(h.totalValue)}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', fontWeight: 700 }}>
                          {formatInr(h.taxableValue)}
                          {renderCopyButton(h.taxableValue.toFixed(2), `hsntx_${h.key}`, '')}
                        </td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(h.igst)}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right' }}>{formatInr(h.cgst)}</td>
                        <td style={{ ...tallyTdStyle, textAlign: 'right', borderRight: 'none' }}>{formatInr(h.sgst)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                {report.hsnSummary.length > 0 && (
                  <tfoot>
                    <tr>
                      <td colSpan={3} style={tallyTotalTdStyle}>TOTAL HSN SUMMARY</td>
                      <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>
                        {report.hsnSummary.reduce((s, x) => s + x.totalQty, 0)}
                      </td>
                      <td style={tallyTotalTdStyle} />
                      <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>
                        ₹{formatInr(report.hsnSummary.reduce((s, x) => s + x.totalValue, 0))}
                      </td>
                      <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>
                        ₹{formatInr(report.hsnSummary.reduce((s, x) => s + x.taxableValue, 0))}
                      </td>
                      <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>
                        ₹{formatInr(report.hsnSummary.reduce((s, x) => s + x.igst, 0))}
                      </td>
                      <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>
                        ₹{formatInr(report.hsnSummary.reduce((s, x) => s + x.cgst, 0))}
                      </td>
                      <td style={{ ...tallyTotalTdStyle, textAlign: 'right' }}>
                        ₹{formatInr(report.hsnSummary.reduce((s, x) => s + x.sgst, 0))}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 7: 13 DOCUMENTS ISSUED                                  */}
        {/* ============================================================ */}
        {activeTab === 'DOC' && (
          <div className="gst-table-wrap" style={{
            border: '1px solid #CBD5E1',
            borderRadius: '10px',
            overflowX: 'auto',
            backgroundColor: '#FFFFFF',
          }}>
            <div style={{ padding: '12px 16px', backgroundColor: '#F1F5F9', borderBottom: '1px solid #CBD5E1', fontWeight: 800, fontSize: '14px' }}>
              GSTR-1 Table 13 — Documents Issued During Return Period
            </div>
            <table className="gst-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  <th style={{ ...tallyThStyle, textAlign: 'left' }}>Nature of Document</th>
                  <th style={{ ...tallyThStyle, textAlign: 'left' }}>Sr. No. From</th>
                  <th style={{ ...tallyThStyle, textAlign: 'left' }}>Sr. No. To</th>
                  <th style={{ ...tallyThStyle, textAlign: 'center' }}>Total Number</th>
                  <th style={{ ...tallyThStyle, textAlign: 'center' }}>Cancelled</th>
                  <th style={{ ...tallyThStyle, textAlign: 'center', borderRight: 'none' }}>Net Issued</th>
                </tr>
              </thead>
              <tbody>
                {report.docSummary.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#64748B', fontSize: '13px' }}>
                      No invoices issued during {report.period.label}.
                    </td>
                  </tr>
                ) : (
                  report.docSummary.map((d, idx) => (
                    <tr key={idx}>
                      <td style={{ ...tallyTdStyle, fontWeight: 700 }}>{d.natureOfDocument}</td>
                      <td style={{ ...tallyTdStyle, fontFamily: 'monospace', fontWeight: 700, color: '#064D3D' }}>
                        {d.srNoFrom}
                        {renderCopyButton(d.srNoFrom, 'doc_from', '')}
                      </td>
                      <td style={{ ...tallyTdStyle, fontFamily: 'monospace', fontWeight: 700, color: '#064D3D' }}>
                        {d.srNoTo}
                        {renderCopyButton(d.srNoTo, 'doc_to', '')}
                      </td>
                      <td style={{ ...tallyTdStyle, textAlign: 'center', fontWeight: 800 }}>{d.totalNumber}</td>
                      <td style={{ ...tallyTdStyle, textAlign: 'center' }}>{d.cancelled}</td>
                      <td style={{ ...tallyTdStyle, textAlign: 'center', fontWeight: 800, color: '#15803D', borderRight: 'none' }}>
                        {d.netIssued}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 8: SALES REGISTER (F8 VOUCHER VIEW)                     */}
        {/* ============================================================ */}
        {activeTab === 'REGISTER' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 800 }}>
                  Sales Register (All Outward Tax Vouchers)
                </h4>
                <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748B' }}>
                  Complete chronological ledger of all showroom invoices in {report.period.label}
                </p>
              </div>
              <Badge variant="primary">{report.processedSales.length} Total Vouchers</Badge>
            </div>
            {renderInvoiceTable(report.processedSales, 'No sales vouchers recorded in this period.')}
          </div>
        )}

        {/* ============================================================ */}
        {/* VIEW 9: UNCERTAIN / MISMATCH TRANSACTIONS                    */}
        {/* ============================================================ */}
        {activeTab === 'MISMATCH' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{
              padding: '12px 16px',
              borderRadius: '10px',
              backgroundColor: '#FFFBEB',
              border: '1px solid #FDE68A',
              color: '#92400E',
              fontSize: '12.5px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
            }}>
              <Info size={16} style={{ flexShrink: 0 }} />
              <span>
                Tally Prime checks every invoice for valid 15-character GSTINs and consistent tax values. Fix any customer GSTIN in the <strong>Customers</strong> section and click Refresh.
              </span>
            </div>
            {renderInvoiceTable(
              report.uncertainInvoices,
              'Zero uncertain or mismatched transactions found for this period. Your return is clean!',
              true
            )}
          </div>
        )}
      </div>

      {/* Category HSN Code Configuration Modal */}
      <Modal
        isOpen={isHsnModalOpen}
        onClose={() => setIsHsnModalOpen(false)}
        title="Configure HSN & UQC Mapping by Category"
        subtitle="Customize Indian GST HSN codes and Units (UQC) used for GSTR-1 Table 12"
        maxWidth="680px"
        footer={
          <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
            <Button variant="outlined" type="button" onClick={handleResetHsnDefaults}>
              Reset Defaults
            </Button>
            <div style={{ display: 'flex', gap: '10px' }}>
              <Button variant="outlined" type="button" onClick={() => setIsHsnModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="button" onClick={handleSaveHsnConfig}>
                Save HSN Settings
              </Button>
            </div>
          </div>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '55vh', overflowY: 'auto' }}>
          {Object.entries(editingHsnMap).map(([cat, cfg]) => (
            <div
              key={cat}
              style={{
                display: 'grid',
                gridTemplateColumns: '1.2fr 0.7fr 1.4fr 0.9fr',
                gap: '8px',
                alignItems: 'center',
                padding: '8px 10px',
                borderRadius: '8px',
                backgroundColor: '#F8FAFC',
                border: '1px solid #E2E8F0',
              }}
            >
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A' }}>{cat}</div>
              <input
                type="text"
                value={cfg.hsn}
                placeholder="HSN"
                onChange={(e) =>
                  setEditingHsnMap(prev => ({
                    ...prev,
                    [cat]: { ...prev[cat], hsn: e.target.value.trim() },
                  }))
                }
                style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px', fontFamily: 'monospace' }}
              />
              <input
                type="text"
                value={cfg.description}
                placeholder="Description"
                onChange={(e) =>
                  setEditingHsnMap(prev => ({
                    ...prev,
                    [cat]: { ...prev[cat], description: e.target.value },
                  }))
                }
                style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px' }}
              />
              <select
                value={cfg.uqc}
                onChange={(e) =>
                  setEditingHsnMap(prev => ({
                    ...prev,
                    [cat]: { ...prev[cat], uqc: e.target.value },
                  }))
                }
                style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #CBD5E1', fontSize: '12px' }}
              >
                <option value="PCS-PIECES">PCS-PIECES</option>
                <option value="NOS-NUMBERS">NOS-NUMBERS</option>
                <option value="MTR-METERS">MTR-METERS</option>
                <option value="SET-SETS">SET-SETS</option>
                <option value="BOX-BOXES">BOX-BOXES</option>
                <option value="ROL-ROLLS">ROL-ROLLS</option>
              </select>
            </div>
          ))}
        </div>
      </Modal>

      {/* Invoice Preview / Print Modal */}
      <InvoicePrintModal
        isOpen={!!saleForPrint}
        onClose={() => setSaleForPrint(null)}
        sale={saleForPrint}
        customers={customers}
      />
    </>
  );
};

export default GstReports;
