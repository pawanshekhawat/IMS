import { invoke, isTauri } from '@tauri-apps/api/core';
import { Capacitor, registerPlugin } from '@capacitor/core';
import type { Sale } from '../types';

interface WhatsAppLauncherPlugin {
  openChat(options: { url: string; nativeUri: string }): Promise<{ openedWith: string }>;
}

const WhatsAppLauncher = registerPlugin<WhatsAppLauncherPlugin>('WhatsAppLauncher');

export function normalizeWhatsAppPhone(phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

export function buildWhatsAppUrl(phone?: string, message?: string): string {
  const normalized = normalizeWhatsAppPhone(phone);
  const textParam = message ? `text=${encodeURIComponent(message)}` : '';
  if (normalized) {
    return textParam ? `https://wa.me/${normalized}?${textParam}` : `https://wa.me/${normalized}`;
  }
  return textParam ? `https://wa.me/?${textParam}` : 'https://wa.me/';
}

export function buildWhatsAppNativeUri(phone?: string, message?: string): string {
  const normalized = normalizeWhatsAppPhone(phone);
  const params: string[] = [];
  if (normalized) params.push(`phone=${encodeURIComponent(normalized)}`);
  if (message) params.push(`text=${encodeURIComponent(message)}`);
  return params.length > 0 ? `whatsapp://send?${params.join('&')}` : 'whatsapp://send';
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauri()) {
    await invoke('open_external_url', { url });
  } else if (Capacitor.isNativePlatform()) {
    const win = window.open(url, '_blank');
    if (!win) {
      window.location.href = url;
    }
  } else {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export async function openWhatsAppChat(phone: string | undefined, message: string): Promise<void> {
  const url = buildWhatsAppUrl(phone, message);
  if (Capacitor.isNativePlatform()) {
    const nativeUri = buildWhatsAppNativeUri(phone, message);
    try {
      await WhatsAppLauncher.openChat({ url, nativeUri });
      return;
    } catch {
      // Fallback below
    }
  }
  await openExternalUrl(url);
}

export function getStoreContactInfo(): { name: string; phone: string; address: string } {
  try {
    const raw = localStorage.getItem('store_profile');
    if (raw) {
      const p = JSON.parse(raw);
      return {
        name: (p.name || 'Garhwal Lights').trim(),
        phone: (p.phone || '+91 98970 12345').trim(),
        address: (p.address || 'Shivam Heights, Sikar, Rajasthan').trim(),
      };
    }
  } catch {
    // ignore
  }
  return {
    name: 'Garhwal Lights',
    phone: '+91 98970 12345',
    address: 'Shivam Heights, Sikar, Rajasthan',
  };
}

function fmtInr(amount: number): string {
  const rounded = Math.round((amount + Number.EPSILON) * 100) / 100;
  return rounded % 1 === 0
    ? rounded.toLocaleString('en-IN')
    : rounded.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function buildInvoiceWhatsAppMessage(sale: Sale): string {
  const store = getStoreContactInfo();
  const dateStr = new Date(sale.createdAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const paid = sale.paidAmount !== undefined
    ? sale.paidAmount
    : (sale.paymentStatus === 'Pending' ? 0 : sale.grandTotal);
  const pending = sale.pendingAmount !== undefined
    ? sale.pendingAmount
    : Math.max(0, sale.grandTotal - paid);

  const lines: string[] = [
    `*${store.name} — ${sale.isNonGst ? 'RETAIL BILL' : 'TAX INVOICE'}*`,
    `Invoice No: *${sale.invoiceNumber}* | Date: ${dateStr}`,
    `Customer: *${sale.customerName}*`,
    '',
    '*Items:*',
  ];

  sale.items.forEach((item, idx) => {
    if (item.isReturned || (item.quantity <= 0 && (item.returnedQuantity || 0) > 0)) {
      lines.push(`${idx + 1}. ~${item.productName}~ — [RETURNED: ${item.returnedQuantity || 0} ${item.unit}] = ₹0`);
    } else if ((item.returnedQuantity || 0) > 0) {
      lines.push(
        `${idx + 1}. ${item.productName} — ${item.quantity} ${item.unit} × ₹${fmtInr(item.unitPrice)} = *₹${fmtInr(item.total)}* _(Returned: ${item.returnedQuantity})_`
      );
    } else {
      lines.push(
        `${idx + 1}. ${item.productName} — ${item.quantity} ${item.unit} × ₹${fmtInr(item.unitPrice)} = *₹${fmtInr(item.total)}*`
      );
    }
  });

  lines.push('');
  lines.push(`Subtotal: ₹${fmtInr(sale.subtotal)}`);
  if (sale.returnedAmount && sale.returnedAmount > 0) {
    lines.push(`Returned Items Deducted: -₹${fmtInr(sale.returnedAmount)}`);
  }
  if (sale.discountAmount > 0) {
    lines.push(`Discount: -₹${fmtInr(sale.discountAmount)}`);
  }
  if (sale.taxAmount > 0) {
    lines.push(
      sale.taxMode === 'added'
        ? `GST (${sale.taxRate}%): ₹${fmtInr(sale.taxAmount)}`
        : `(Includes ${sale.taxRate}% GST: ₹${fmtInr(sale.taxAmount)})`
    );
  }
  lines.push(`*Grand Total: ₹${fmtInr(sale.grandTotal)}*`);
  lines.push(`Paid: ₹${fmtInr(paid)} (${sale.paymentMethod})`);
  if (pending > 0) {
    lines.push(`*Pending Balance: ₹${fmtInr(pending)}*`);
  }
  lines.push('');
  lines.push(`Thank you for shopping with *${store.name}*!`);
  lines.push(`Contact: ${store.phone}`);
  return lines.join('\n');
}

export function buildPendingPaymentWhatsAppMessage(sale: Sale): string {
  const store = getStoreContactInfo();
  const paid = sale.paidAmount !== undefined
    ? sale.paidAmount
    : (sale.paymentStatus === 'Pending' ? 0 : sale.grandTotal);
  const pending = sale.pendingAmount !== undefined
    ? sale.pendingAmount
    : Math.max(0, sale.grandTotal - paid);
  const dateStr = new Date(sale.createdAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return [
    `Namaste *${sale.customerName}*,`,
    '',
    `This is a gentle payment reminder from *${store.name}*.`,
    `• Invoice No: *${sale.invoiceNumber}* (${dateStr})`,
    `• Total Bill Amount: ₹${fmtInr(sale.grandTotal)}`,
    `• Amount Paid: ₹${fmtInr(paid)}`,
    `• *Pending Balance Due: ₹${fmtInr(pending)}*`,
    '',
    `Kindly arrange the pending payment at your earliest convenience.`,
    `For any query, please call ${store.phone}.`,
    `Thank you! — *${store.name}*`,
  ].join('\n');
}

export function buildElectricianWelcomeMessage(electricianName: string): string {
  const store = getStoreContactInfo();
  return [
    `Namaste *${electricianName}* ji,`,
    '',
    `Welcome to the *${store.name}* Electrician Partner Network!`,
    `We look forward to working with you on lighting & electrical site requirements.`,
    `Visit our showroom (${store.address}) or call ${store.phone} anytime for site quotations, stock availability & support.`,
    '',
    `Warm regards,`,
    `*${store.name}*`,
  ].join('\n');
}
