export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export interface ProductPriceLot {
  id: string;
  costPrice: number;
  sellingPrice: number;
  quantity: number;
  receivedAt: string;
}

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  description?: string;
  costPrice: number;
  sellingPrice: number;
  stockQuantity: number;
  minStockLevel: number;
  unit: string; // 'pcs' | 'meters' | 'sets' | 'boxes' | 'rolls'
  location?: string; // 'Aisle 3, Rack B'
  supplierId?: string;
  supplierName?: string;
  status: StockStatus;
  isNonGst?: boolean;
  priceLots?: ProductPriceLot[];
  imageUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  totalPurchases: number;
  outstandingBalance: number;
  createdAt: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email?: string;
  address?: string;
  gstin?: string;
  balanceDue: number;
  paymentTerms?: string;
  createdAt: string;
}

export interface SaleItem {
  productId: string;
  productName: string;
  sku: string;
  unitPrice: number;
  costPrice: number;
  quantity: number;
  unit: string;
  total: number;
  lotId?: string;
  returnedQuantity?: number;
  isReturned?: boolean;
  returnedAt?: string;
}

export type PaymentMethod = 'Cash' | 'UPI' | 'Card' | 'Store Credit' | 'Split (Cash + UPI)';
export type PaymentStatus = 'Paid' | 'Pending' | 'Partial';

export interface Sale {
  id: string;
  invoiceNumber: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  customerAddress?: string;
  customerGstin?: string;
  items: SaleItem[];
  subtotal: number;
  taxRate: number; // percentage, e.g. 18 for GST
  taxAmount: number;
  taxMode?: 'included' | 'added';
  isNonGst?: boolean;
  discountAmount: number;
  grandTotal: number;
  returnedAmount?: number;
  paidAmount?: number;
  pendingAmount?: number;
  cashAmount?: number;
  upiAmount?: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  notes?: string;
  createdAt: string;
}

export interface PurchaseItem {
  productId: string;
  productName: string;
  costPrice: number;
  sellingPrice?: number;
  quantity: number;
  unit: string;
  total: number;
}

export type PurchaseStatus = 'Draft' | 'Ordered' | 'Received' | 'Cancelled';

export interface Purchase {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  supplierGstin?: string;
  supplierInvoiceNo?: string;
  supplierInvoiceDate?: string;
  items: PurchaseItem[];
  subtotal?: number;
  taxMode?: 'included' | 'added' | 'none';
  taxRate?: number;
  taxAmount?: number;
  itcEligible?: boolean;
  totalAmount: number;
  status: PurchaseStatus;
  paymentStatus: PaymentStatus;
  orderDate: string;
  receivedDate?: string;
  notes?: string;
  createdAt: string;
}

export type ExpenseCategory = string;

export interface StoreProfile {
  name: string;
  tagline: string;
  gstin: string;
  phone: string;
  email: string;
  address: string;
}

export interface Expense {
  id: string;
  expenseNumber: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  paymentMethod: PaymentMethod;
  paidTo: string;
  date: string;
  notes?: string;
  createdAt: string;
}

export type MovementType = 'IN' | 'OUT' | 'ADJUSTMENT' | 'DAMAGE';

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  type: MovementType;
  quantity: number;
  previousStock: number;
  newStock: number;
  referenceType: 'Sale' | 'Purchase' | 'Manual_Audit' | 'Damaged_Stock';
  referenceId: string;
  reason: string;
  date: string;
}

export interface DashboardStats {
  totalInventoryValue: number;
  retailValue: number;
  totalProductsCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  todaySalesTotal: number;
  todayOrdersCount: number;
  monthlySalesTotal: number;
  monthlyExpensesTotal: number;
}

export type UserRole = 'admin' | 'staff';

export interface UserAccount {
  id: string;
  username: string;
  passwordHash: string;
  displayName: string;
  role: UserRole;
  createdAt: string;
}

export interface UserSession {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  loginTime: string;
  expiresAt?: number;
  lastActiveTime?: number;
  timeoutMinutes?: number;
}

export type QuotationStatus = 'Draft' | 'Sent' | 'Accepted' | 'Converted' | 'Expired';

export interface QuotationItem {
  productId?: string;
  productName: string;
  sku: string;
  unitPrice: number;
  catalogPrice?: number;
  costPrice?: number;
  quantity: number;
  unit: string;
  total: number;
  isNonGst?: boolean;
}

export interface Quotation {
  id: string;
  quoteNumber: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  customerAddress?: string;
  customerGstin?: string;
  referenceTitle?: string;
  items: QuotationItem[];
  subtotal: number;
  discountAmount: number;
  taxMode: 'included' | 'added' | 'none';
  taxRate: number;
  taxAmount: number;
  grandTotal: number;
  validUntil: string;
  status: QuotationStatus;
  notes?: string;
  createdAt: string;
}

export interface Electrician {
  id: string;
  name: string;
  phone: string;
  dob?: string;
  address?: string;
  area?: string;
  notes?: string;
  createdAt: string;
}

export interface ElectricianSiteRequirement {
  id: string;
  itemName: string;
  specification?: string;
  quantity: number;
  unit?: string;
  confirmed: boolean;
}

export interface ElectricianManualPurchase {
  id: string;
  productName: string;
  quantity: number;
  unit: string;
  amount: number;
}

export type ElectricianSiteStatus = 'Lead' | 'Confirmed' | 'In Progress' | 'Completed';

export interface ElectricianSite {
  id: string;
  electricianId: string;
  electricianName: string;
  siteName: string;
  clientName?: string;
  clientPhone?: string;
  siteAddress?: string;
  visitDate: string;
  status: ElectricianSiteStatus;
  requirements: ElectricianSiteRequirement[];
  confirmedSummary?: string;
  linkedSaleIds: string[];
  manualPurchasedItems: ElectricianManualPurchase[];
  notes?: string;
  createdAt: string;
}

export type ManagedSiteStatus = 'Upcoming' | 'In Progress' | 'Completed';

export interface ManagedSite {
  id: string;
  siteName: string;
  siteAddress?: string;
  siteDate: string; // YYYY-MM-DD
  clientName: string;
  clientPhone?: string;
  electricianPhone?: string;
  status: ManagedSiteStatus;
  notes?: string;
  createdAt: string;
}

export type WhatsAppTemplateCategory = 'general' | 'welcome' | 'pending_payment' | 'electrician_group';

export interface WhatsAppTemplate {
  id: string;
  title: string;
  category: WhatsAppTemplateCategory;
  content: string;
  createdAt: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  phone?: string;
  address?: string;
  monthlySalary: number;
  defaultArrivingTime?: string; // default '09:00'
  defaultLeavingTime?: string;  // default '17:00'
  joiningDate: string;
  status: 'Active' | 'Inactive';
  notes?: string;
  createdAt: string;
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Half-Day' | 'Leave';

export interface StaffAttendance {
  id: string;
  staffId: string;
  staffName: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  arrivingTime?: string; // HH:mm
  leavingTime?: string; // HH:mm
  notes?: string;
  createdAt: string;
}

export interface StaffSalaryPayment {
  id: string;
  staffId: string;
  staffName: string;
  salaryMonth: string; // YYYY-MM
  baseSalary: number;
  bonusOrDeduction: number;
  netAmount: number;
  paidAmount: number;
  payingDate: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  status: PaymentStatus;
  notes?: string;
  createdAt: string;
}
