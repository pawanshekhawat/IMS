import { getRequiredSupabase } from './supabaseClient';
import { authService } from './authService';
import { rateLimiter } from './rateLimiter';
import { auditService } from './auditService';
import type { 
  Product, 
  ProductPriceLot,
  Customer, 
  Supplier, 
  Sale, 
  Purchase, 
  Expense, 
  StockMovement, 
  DashboardStats,
  Quotation,
  Electrician,
  ElectricianSite,
  WhatsAppTemplate,
  StaffMember,
  StaffAttendance,
  StaffSalaryPayment,
  ManagedSite,
  StoreProfile
} from '../types';
import {
  getEffectivePriceLots,
  applyLotStockIn,
  applyLotStockOut,
} from '../utils/priceLots';
import {
  DEFAULT_STORE_PROFILE,
  DEFAULT_APP_SETTINGS,
  getCachedStoreProfile,
  setCachedStoreProfile,
  getCachedAppSettings,
  setCachedAppSettings,
  type AppDocumentSettings,
} from '../utils/storeProfile';
import {
  DEFAULT_CATEGORY_HSN,
  saveCategoryHsnMap,
  saveHomeStateOverride,
  type CategoryHsnConfig,
} from '../utils/gstEngine';

export type CacheEntity = 
  | 'products' 
  | 'customers' 
  | 'suppliers' 
  | 'sales' 
  | 'purchases' 
  | 'expenses' 
  | 'stockMovements'
  | 'quotations'
  | 'electricians'
  | 'electricianSites'
  | 'managedSites'
  | 'whatsappTemplates'
  | 'staffMembers'
  | 'staffAttendance'
  | 'staffSalaries';

export interface IDataService {
  // Products
  getProducts(forceRefresh?: boolean): Promise<Product[]>;
  getProductById(id: string): Promise<Product | undefined>;
  createProduct(product: Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'status'>): Promise<Product>;
  updateProduct(id: string, updates: Partial<Product>): Promise<Product>;
  deleteProduct(id: string): Promise<void>;

  // Customers
  getCustomers(forceRefresh?: boolean): Promise<Customer[]>;
  createCustomer(customer: Omit<Customer, 'id' | 'createdAt' | 'totalPurchases' | 'outstandingBalance'>): Promise<Customer>;
  updateCustomer(id: string, updates: Partial<Customer>): Promise<Customer>;
  deleteCustomer(id: string): Promise<void>;

  // Suppliers
  getSuppliers(forceRefresh?: boolean): Promise<Supplier[]>;
  createSupplier(supplier: Omit<Supplier, 'id' | 'createdAt' | 'balanceDue'>): Promise<Supplier>;
  updateSupplier(id: string, updates: Partial<Supplier>): Promise<Supplier>;
  deleteSupplier(id: string): Promise<void>;

  // Sales & POS
  getSales(forceRefresh?: boolean): Promise<Sale[]>;
  getSaleById(id: string): Promise<Sale | undefined>;
  getNextInvoiceNumber(isNonGst: boolean, date?: Date): Promise<string>;
  createSale(saleData: Omit<Sale, 'id' | 'createdAt' | 'invoiceNumber'> & { createdAt?: string; invoiceNumber?: string }): Promise<Sale>;
  updateSale(id: string, updates: Partial<Sale>, adjustStock?: boolean): Promise<Sale>;
  returnSaleItems(saleId: string, returns: { itemIndex: number; returnQty: number }[], reason?: string): Promise<Sale>;
  deleteSale(id: string, restoreInventory?: boolean): Promise<void>;
  clearAllSales(restoreInventory?: boolean): Promise<number>;

  // Purchases
  getPurchases(forceRefresh?: boolean): Promise<Purchase[]>;
  createPurchase(purchaseData: Omit<Purchase, 'id' | 'createdAt' | 'poNumber' | 'status'>): Promise<Purchase>;
  updatePurchase(id: string, updates: Partial<Purchase>): Promise<Purchase>;
  receivePurchase(id: string): Promise<Purchase>;
  updatePurchasePaymentStatus(id: string, paymentStatus: 'Paid' | 'Pending' | 'Partial'): Promise<Purchase>;
  deletePurchase(id: string, deductStock?: boolean): Promise<void>;
  clearAllPurchases(deductStock?: boolean): Promise<number>;

  // Expenses
  getExpenses(forceRefresh?: boolean): Promise<Expense[]>;
  createExpense(expense: Omit<Expense, 'id' | 'createdAt' | 'expenseNumber'>): Promise<Expense>;
  deleteExpense(id: string): Promise<void>;

  // Stock Adjustments
  getStockMovements(forceRefresh?: boolean): Promise<StockMovement[]>;
  adjustStock(
    productId: string,
    quantityChange: number,
    type: 'IN' | 'OUT' | 'ADJUSTMENT' | 'DAMAGE',
    reason: string,
    options?: { costPrice?: number; sellingPrice?: number; lotId?: string }
  ): Promise<void>;

  // Stats & Stock Alerts
  getDashboardStats(): Promise<DashboardStats>;
  getStockAlertCounts(): Promise<{ low: number; out: number }>;

  // Quotations (Admin Only)
  getQuotations(forceRefresh?: boolean): Promise<Quotation[]>;
  createQuotation(quotation: Omit<Quotation, 'id' | 'createdAt' | 'quoteNumber'>): Promise<Quotation>;
  updateQuotation(id: string, updates: Partial<Quotation>): Promise<Quotation>;
  deleteQuotation(id: string): Promise<void>;

  // Electricians & Sites (Admin Only)
  getElectricians(forceRefresh?: boolean): Promise<Electrician[]>;
  createElectrician(data: Omit<Electrician, 'id' | 'createdAt'>): Promise<Electrician>;
  updateElectrician(id: string, updates: Partial<Electrician>): Promise<Electrician>;
  deleteElectrician(id: string): Promise<void>;

  getElectricianSites(forceRefresh?: boolean): Promise<ElectricianSite[]>;
  createElectricianSite(data: Omit<ElectricianSite, 'id' | 'createdAt'>): Promise<ElectricianSite>;
  updateElectricianSite(id: string, updates: Partial<ElectricianSite>): Promise<ElectricianSite>;
  deleteElectricianSite(id: string): Promise<void>;

  // Standalone Site Management (Admin Only)
  getManagedSites(forceRefresh?: boolean): Promise<ManagedSite[]>;
  createManagedSite(data: Omit<ManagedSite, 'id' | 'createdAt'>): Promise<ManagedSite>;
  updateManagedSite(id: string, updates: Partial<ManagedSite>): Promise<ManagedSite>;
  deleteManagedSite(id: string): Promise<void>;

  // WhatsApp Message Templates
  getWhatsAppTemplates(forceRefresh?: boolean): Promise<WhatsAppTemplate[]>;
  createWhatsAppTemplate(data: Omit<WhatsAppTemplate, 'id' | 'createdAt'>): Promise<WhatsAppTemplate>;
  deleteWhatsAppTemplate(id: string): Promise<void>;

  // Staff Management, Attendance & Salaries (Admin Only)
  getStaffMembers(forceRefresh?: boolean): Promise<StaffMember[]>;
  createStaffMember(data: Omit<StaffMember, 'id' | 'createdAt'>): Promise<StaffMember>;
  updateStaffMember(id: string, updates: Partial<StaffMember>): Promise<StaffMember>;
  deleteStaffMember(id: string): Promise<void>;

  getStaffAttendance(forceRefresh?: boolean): Promise<StaffAttendance[]>;
  upsertStaffAttendance(data: Omit<StaffAttendance, 'id' | 'createdAt'>): Promise<StaffAttendance>;
  deleteStaffAttendance(id: string): Promise<void>;

  getStaffSalaries(forceRefresh?: boolean): Promise<StaffSalaryPayment[]>;
  createStaffSalary(data: Omit<StaffSalaryPayment, 'id' | 'createdAt'>): Promise<StaffSalaryPayment>;
  updateStaffSalary(id: string, updates: Partial<StaffSalaryPayment>): Promise<StaffSalaryPayment>;
  deleteStaffSalary(id: string): Promise<void>;

  // Dynamic Product Categories, Units, Expense Categories, Store Profile & GST Config (Cloud Synced)
  getProductCategories(): Promise<string[]>;
  addProductCategory(name: string): Promise<string[]>;
  getProductUnits(): Promise<{ value: string; label: string }[]>;
  addProductUnit(value: string, label?: string): Promise<{ value: string; label: string }[]>;
  getExpenseCategories(): Promise<string[]>;
  addExpenseCategory(name: string): Promise<string[]>;
  getStoreProfile(forceRefresh?: boolean): Promise<StoreProfile>;
  saveStoreProfile(profile: StoreProfile): Promise<StoreProfile>;
  getGstSettings(): Promise<{ homeStateCode: string | null; hsnMap: Record<string, CategoryHsnConfig> }>;
  saveGstSettings(settings: { homeStateCode?: string | null; hsnMap?: Record<string, CategoryHsnConfig> }): Promise<void>;
  getAppSettings(): Promise<AppDocumentSettings>;
  saveAppSettings(settings: Partial<AppDocumentSettings>): Promise<AppDocumentSettings>;

  // Cache Management
  invalidateCache(entity?: CacheEntity): void;
}

// Purge any legacy offline/mock database stores from browser localStorage
try {
  const legacyStoreKeys = [
    'gl_store_products_v2',
    'gl_store_customers_v2',
    'gl_store_suppliers_v2',
    'gl_store_sales_v2',
    'gl_store_purchases_v2',
    'gl_store_expenses_v2',
    'gl_store_movements_v2',
    'gl_ims_products',
    'gl_ims_sales',
    'gl_ims_customers',
    'gl_ims_suppliers',
    'gl_ims_purchases',
    'gl_ims_expenses',
    'gl_ims_inventory_tx'
  ];
  legacyStoreKeys.forEach(k => localStorage.removeItem(k));
} catch {
  // ignore
}

interface MemoryCache {
  products: Product[] | null;
  customers: Customer[] | null;
  suppliers: Supplier[] | null;
  sales: Sale[] | null;
  purchases: Purchase[] | null;
  expenses: Expense[] | null;
  stockMovements: StockMovement[] | null;
  quotations: Quotation[] | null;
  electricians: Electrician[] | null;
  electricianSites: ElectricianSite[] | null;
  managedSites: ManagedSite[] | null;
  whatsappTemplates: WhatsAppTemplate[] | null;
  staffMembers: StaffMember[] | null;
  staffAttendance: StaffAttendance[] | null;
  staffSalaries: StaffSalaryPayment[] | null;
}

class SupabaseDataServiceImpl implements IDataService {
  /**
   * In-Memory Cache: keeps data in RAM during user session to prevent
   * repetitive network fetches when navigating between pages.
   */
  private cache: MemoryCache = {
    products: null,
    customers: null,
    suppliers: null,
    sales: null,
    purchases: null,
    expenses: null,
    stockMovements: null,
    quotations: null,
    electricians: null,
    electricianSites: null,
    managedSites: null,
    whatsappTemplates: null,
    staffMembers: null,
    staffAttendance: null,
    staffSalaries: null,
  };

  public invalidateCache(entity?: CacheEntity): void {
    if (entity) {
      this.cache[entity] = null;
    } else {
      this.cache = {
        products: null,
        customers: null,
        suppliers: null,
        sales: null,
        purchases: null,
        expenses: null,
        stockMovements: null,
        quotations: null,
        electricians: null,
        electricianSites: null,
        managedSites: null,
        whatsappTemplates: null,
        staffMembers: null,
        staffAttendance: null,
        staffSalaries: null,
      };
    }
  }

  /**
   * Enforce authentication gate on every data access route/call.
   */
  private ensureAuthenticated(): void {
    if (!authService.isAuthenticated()) {
      throw new Error('Unauthorized: An active showroom login session is required to access data.');
    }
  }

  private getActiveRole(): 'admin' | 'staff' | null {
    const session = authService.getActiveSession();
    return session?.role || null;
  }

  /**
   * Strict Code-Level Security Gate:
   * Blocks non-admin callers (such as Staff) from viewing or modifying sensitive records.
   */
  private ensureAdminRole(actionDescription: string): void {
    this.ensureAuthenticated();
    const role = this.getActiveRole();
    if (role !== 'admin') {
      throw new Error(`Access Denied: Only showroom administrators are authorized to ${actionDescription}.`);
    }
  }

  private sanitizeProductForRole(p: Product): Product {
    if (this.getActiveRole() === 'staff') {
      return {
        ...p,
        costPrice: 0,
        priceLots: p.priceLots?.map(l => ({ ...l, costPrice: 0 })),
      };
    }
    return { ...p };
  }

  private async saveProductLots(productId: string, productName: string, lots: ProductPriceLot[]): Promise<void> {
    const supabase = getRequiredSupabase();
    const docId = `plot_${productId}`;
    const cleanLots = lots.filter(l => Number(l.quantity) > 0);

    if (cleanLots.length === 0) {
      await supabase.from('store_profile').delete().eq('id', docId).then(() => undefined, () => undefined);
      return;
    }

    const payload = {
      id: docId,
      productId,
      lots: cleanLots,
      createdAt: cleanLots[0]?.receivedAt || new Date().toISOString(),
    };
    const { error } = await supabase
      .from('store_profile')
      .upsert(this.toProfileRow(docId, productName, 'Price Lots', '', payload));
    if (error) {
      console.warn(`Could not persist price lots for ${productId}:`, error.message);
    }
  }

  // ==========================================
  // PRODUCTS (Live Supabase Cloud Database + In-Memory Cache)
  // ==========================================
  async getProducts(forceRefresh = false): Promise<Product[]> {
    this.ensureAuthenticated();

    if (!forceRefresh && this.cache.products !== null) {
      return this.cache.products.map(p => this.sanitizeProductForRole(p));
    }

    const supabase = getRequiredSupabase();
    const [prodResult, lotDocs] = await Promise.all([
      supabase
        .from('products')
        .select('*')
        .order('created_at', { ascending: false }),
      this.fetchProfileDocs<{ id: string; productId: string; lots: ProductPriceLot[]; createdAt: string }>('plot_').catch(() => []),
    ]);

    const { data, error } = prodResult;
    if (error) {
      console.error('Supabase getProducts error:', error);
      throw new Error(`Failed to load products from cloud database: ${error.message}`);
    }

    const lotsByProdId = new Map<string, ProductPriceLot[]>();
    for (const doc of lotDocs) {
      const pid = doc.productId || doc.id.replace(/^plot_/, '');
      if (pid && Array.isArray(doc.lots)) {
        lotsByProdId.set(pid, doc.lots);
      }
    }

    const rawList = (data || []).map(row => {
      const mapped = this.mapProductFromDb(row);
      const lots = lotsByProdId.get(mapped.id);
      if (lots && lots.length > 0) {
        mapped.priceLots = lots;
      }
      return mapped;
    });
    this.cache.products = rawList;

    return rawList.map(p => this.sanitizeProductForRole(p));
  }

  async getProductById(id: string): Promise<Product | undefined> {
    this.ensureAuthenticated();
    const raw = await this.getRawProductById(id);
    return raw ? this.sanitizeProductForRole(raw) : undefined;
  }

  private async getRawProductById(id: string): Promise<Product | undefined> {
    if (this.cache.products !== null) {
      const found = this.cache.products.find(p => p.id === id);
      if (found) {
        return { ...found, priceLots: found.priceLots ? found.priceLots.map(l => ({ ...l })) : undefined };
      }
    }

    const supabase = getRequiredSupabase();
    const [{ data, error }, { data: lotRow }] = await Promise.all([
      supabase
        .from('products')
        .select('*')
        .eq('id', id)
        .maybeSingle(),
      supabase
        .from('store_profile')
        .select('address')
        .eq('id', `plot_${id}`)
        .maybeSingle(),
    ]);

    if (error) {
      console.error('Supabase getProductById error:', error);
      throw new Error(`Failed to load product from cloud database: ${error.message}`);
    }

    if (!data) return undefined;

    const prod = this.mapProductFromDb(data);
    if (lotRow?.address) {
      try {
        const parsed = JSON.parse(lotRow.address) as { lots?: ProductPriceLot[] };
        if (Array.isArray(parsed.lots) && parsed.lots.length > 0) {
          prod.priceLots = parsed.lots;
        }
      } catch {
        // ignore malformed lot doc
      }
    }
    if (this.cache.products && !this.cache.products.some(p => p.id === prod.id)) {
      this.cache.products = [prod, ...this.cache.products];
    }

    return prod;
  }

  async createProduct(productData: Omit<Product, 'id' | 'createdAt' | 'updatedAt' | 'status'>): Promise<Product> {
    this.ensureAuthenticated();
    // Rate limit: max 20 products per minute
    rateLimiter.enforceLimit('create_product_limit', 20, 60 * 1000, 'create products');

    const now = new Date().toISOString();
    const id = `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const status = productData.stockQuantity <= 0 ? 'out_of_stock' : productData.stockQuantity <= productData.minStockLevel ? 'low_stock' : 'in_stock';

    const newProduct: Product = {
      ...productData,
      id,
      status,
      createdAt: now,
      updatedAt: now,
    };

    // Update in-memory cache immediately
    if (this.cache.products) {
      this.cache.products = [newProduct, ...this.cache.products];
    }

    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('products').insert(this.mapProductToDb(newProduct));
    if (error) {
      // Rollback cache if network insert failed
      if (this.cache.products) {
        this.cache.products = this.cache.products.filter(p => p.id !== id);
      }
      console.error('Supabase createProduct error:', error);
      throw new Error(`Failed to create product in cloud database: ${error.message}`);
    }

    return newProduct;
  }

  async updateProduct(id: string, updates: Partial<Product>): Promise<Product> {
    this.ensureAuthenticated();
    const existing = await this.getRawProductById(id);
    if (!existing) {
      throw new Error(`Product with ID ${id} not found in cloud database.`);
    }

    const updatedQty = updates.stockQuantity !== undefined ? updates.stockQuantity : existing.stockQuantity;
    const minStock = updates.minStockLevel !== undefined ? updates.minStockLevel : existing.minStockLevel;
    const status = updatedQty <= 0 ? 'out_of_stock' : updatedQty <= minStock ? 'low_stock' : 'in_stock';

    // If product has 0 or 1 lot and caller didn't supply explicit priceLots, keep that single lot in sync
    let nextLots = updates.priceLots !== undefined ? updates.priceLots : existing.priceLots;
    let shouldSyncLots = updates.priceLots !== undefined;
    if (
      updates.priceLots === undefined &&
      (!existing.priceLots || existing.priceLots.length <= 1) &&
      (updates.costPrice !== undefined || updates.sellingPrice !== undefined || updates.stockQuantity !== undefined)
    ) {
      const nextCost = updates.costPrice !== undefined ? updates.costPrice : existing.costPrice;
      const nextSell = updates.sellingPrice !== undefined ? updates.sellingPrice : existing.sellingPrice;
      if (updatedQty <= 0) {
        nextLots = [];
      } else {
        const baseLot = existing.priceLots?.[0];
        nextLots = [{
          id: baseLot?.id || `lot_base_${id}`,
          costPrice: nextCost,
          sellingPrice: nextSell,
          quantity: updatedQty,
          receivedAt: baseLot?.receivedAt || existing.createdAt,
        }];
      }
      shouldSyncLots = true;
    }

    const updatedProduct: Product = {
      ...existing,
      ...updates,
      priceLots: nextLots,
      status,
      updatedAt: new Date().toISOString(),
    };

    // Update in-memory cache immediately
    if (this.cache.products) {
      this.cache.products = this.cache.products.map(p => p.id === id ? updatedProduct : p);
    }

    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('products')
      .update(this.mapProductToDb(updatedProduct))
      .eq('id', id);

    if (error) {
      // Rollback cache if network update failed
      if (this.cache.products) {
        this.cache.products = this.cache.products.map(p => p.id === id ? existing : p);
      }
      console.error('Supabase updateProduct error:', error);
      throw new Error(`Failed to update product in cloud database: ${error.message}`);
    }

    if (shouldSyncLots && nextLots !== undefined) {
      await this.saveProductLots(id, updatedProduct.name, nextLots);
    }

    return updatedProduct;
  }

  async deleteProduct(id: string): Promise<void> {
    this.ensureAuthenticated();
    // Rate limit: max 15 deletions per 30 seconds
    rateLimiter.enforceLimit('delete_product_limit', 15, 30 * 1000, 'delete products');

    const deletedItem = this.cache.products?.find(p => p.id === id);

    // 1. Instantly delete from local memory cache for immediate UI responsiveness
    const prevProducts = this.cache.products;
    if (this.cache.products) {
      this.cache.products = this.cache.products.filter(p => p.id !== id);
    }

    // 2. Delete from Supabase cloud database
    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('products').delete().eq('id', id);
    if (error) {
      // Rollback cache if database deletion failed
      this.cache.products = prevProducts;
      console.error('Supabase deleteProduct error:', error);
      throw new Error(`Failed to delete product from cloud database: ${error.message}`);
    }

    // Best-effort cleanup of stored price lots document
    await supabase.from('store_profile').delete().eq('id', `plot_${id}`).then(() => undefined, () => undefined);

    auditService.logActivity(
      'DELETE',
      'Product',
      deletedItem ? `${deletedItem.name} (${deletedItem.sku})` : id,
      deletedItem ? `Stock was ${deletedItem.stockQuantity} ${deletedItem.unit} • Price ₹${deletedItem.sellingPrice}` : undefined
    );
  }

  // ==========================================
  // CUSTOMERS (Live Supabase Cloud Database + In-Memory Cache)
  // ==========================================
  async getCustomers(forceRefresh = false): Promise<Customer[]> {
    this.ensureAuthenticated();

    if (!forceRefresh && this.cache.customers !== null) {
      return [...this.cache.customers];
    }

    const supabase = getRequiredSupabase();
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase getCustomers error:', error);
      throw new Error(`Failed to load customers from cloud database: ${error.message}`);
    }

    const list = (data || []).map(c => this.mapCustomerFromDb(c));
    this.cache.customers = list;
    return [...list];
  }

  async createCustomer(data: Omit<Customer, 'id' | 'createdAt' | 'totalPurchases' | 'outstandingBalance'>): Promise<Customer> {
    this.ensureAuthenticated();
    const now = new Date().toISOString();
    const customer: Customer = {
      ...data,
      id: `cust_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      totalPurchases: 0,
      outstandingBalance: 0,
      createdAt: now,
    };

    // Update in-memory cache immediately
    if (this.cache.customers) {
      this.cache.customers = [customer, ...this.cache.customers];
    }

    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('customers').insert(this.mapCustomerToDb(customer));
    if (error) {
      // Rollback cache if insert failed
      if (this.cache.customers) {
        this.cache.customers = this.cache.customers.filter(c => c.id !== customer.id);
      }
      console.error('Supabase createCustomer error:', error);
      throw new Error(`Failed to create customer in cloud database: ${error.message}`);
    }

    return customer;
  }

  async updateCustomer(id: string, updates: Partial<Customer>): Promise<Customer> {
    this.ensureAuthenticated();
    const supabase = getRequiredSupabase();

    const existing = this.cache.customers?.find(c => c.id === id) || await (async () => {
      const { data: row, error: getErr } = await supabase
        .from('customers')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (getErr || !row) return null;
      return this.mapCustomerFromDb(row);
    })();

    if (!existing) {
      throw new Error('Customer not found in cloud database.');
    }

    const updated = { ...existing, ...updates };

    // Update in-memory cache immediately
    if (this.cache.customers) {
      this.cache.customers = this.cache.customers.map(c => c.id === id ? updated : c);
    }

    const { error } = await supabase
      .from('customers')
      .update(this.mapCustomerToDb(updated))
      .eq('id', id);

    if (error) {
      if (this.cache.customers) {
        this.cache.customers = this.cache.customers.map(c => c.id === id ? existing : c);
      }
      console.error('Supabase updateCustomer error:', error);
      throw new Error(`Failed to update customer in cloud database: ${error.message}`);
    }

    return updated;
  }

  async deleteCustomer(id: string): Promise<void> {
    this.ensureAuthenticated();
    // Rate limit: max 15 deletions per 30 seconds
    rateLimiter.enforceLimit('delete_customer_limit', 15, 30 * 1000, 'delete customers');

    const deletedCust = this.cache.customers?.find(c => c.id === id);

    // 1. Instantly delete from local memory cache
    const prevCustomers = this.cache.customers;
    if (this.cache.customers) {
      this.cache.customers = this.cache.customers.filter(c => c.id !== id);
    }

    // 2. Delete from Supabase cloud database
    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('customers').delete().eq('id', id);
    if (error) {
      this.cache.customers = prevCustomers;
      console.error('Supabase deleteCustomer error:', error);
      throw new Error(`Failed to delete customer from cloud database: ${error.message}`);
    }

    auditService.logActivity(
      'DELETE',
      'Customer',
      deletedCust?.name || id,
      deletedCust?.phone ? `Phone: ${deletedCust.phone}` : undefined
    );
  }

  // ==========================================
  // SUPPLIERS (Admin-Only Live Supabase + In-Memory Cache)
  // ==========================================
  async getSuppliers(forceRefresh = false): Promise<Supplier[]> {
    this.ensureAdminRole('view supplier contacts and trade balances');

    if (!forceRefresh && this.cache.suppliers !== null) {
      return [...this.cache.suppliers];
    }

    const supabase = getRequiredSupabase();
    const { data, error } = await supabase
      .from('suppliers')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase getSuppliers error:', error);
      throw new Error(`Failed to load suppliers from cloud database: ${error.message}`);
    }

    const list = (data || []).map(s => this.mapSupplierFromDb(s));
    this.cache.suppliers = list;
    return [...list];
  }

  async createSupplier(data: Omit<Supplier, 'id' | 'createdAt' | 'balanceDue'>): Promise<Supplier> {
    this.ensureAdminRole('create suppliers');
    const supplier: Supplier = {
      ...data,
      id: `supp_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      balanceDue: 0,
      createdAt: new Date().toISOString(),
    };

    // Update in-memory cache immediately
    if (this.cache.suppliers) {
      this.cache.suppliers = [supplier, ...this.cache.suppliers];
    }

    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('suppliers').insert(this.mapSupplierToDb(supplier));
    if (error) {
      if (this.cache.suppliers) {
        this.cache.suppliers = this.cache.suppliers.filter(s => s.id !== supplier.id);
      }
      console.error('Supabase createSupplier error:', error);
      throw new Error(`Failed to create supplier in cloud database: ${error.message}`);
    }

    return supplier;
  }

  async updateSupplier(id: string, updates: Partial<Supplier>): Promise<Supplier> {
    this.ensureAdminRole('update supplier profiles');
    const supabase = getRequiredSupabase();

    const existing = this.cache.suppliers?.find(s => s.id === id) || await (async () => {
      const { data: row, error: getErr } = await supabase
        .from('suppliers')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (getErr || !row) return null;
      return this.mapSupplierFromDb(row);
    })();

    if (!existing) {
      throw new Error('Supplier not found in cloud database.');
    }

    const updated = { ...existing, ...updates };

    // Update in-memory cache immediately
    if (this.cache.suppliers) {
      this.cache.suppliers = this.cache.suppliers.map(s => s.id === id ? updated : s);
    }

    const { error } = await supabase
      .from('suppliers')
      .update(this.mapSupplierToDb(updated))
      .eq('id', id);

    if (error) {
      if (this.cache.suppliers) {
        this.cache.suppliers = this.cache.suppliers.map(s => s.id === id ? existing : s);
      }
      console.error('Supabase updateSupplier error:', error);
      throw new Error(`Failed to update supplier in cloud database: ${error.message}`);
    }

    return updated;
  }

  async deleteSupplier(id: string): Promise<void> {
    this.ensureAdminRole('delete suppliers');
    // Rate limit: max 15 deletions per 30 seconds
    rateLimiter.enforceLimit('delete_supplier_limit', 15, 30 * 1000, 'delete suppliers');

    const deletedSupp = this.cache.suppliers?.find(s => s.id === id);

    // 1. Instantly delete from local memory cache
    const prevSuppliers = this.cache.suppliers;
    if (this.cache.suppliers) {
      this.cache.suppliers = this.cache.suppliers.filter(s => s.id !== id);
    }

    // 2. Delete from Supabase cloud database
    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('suppliers').delete().eq('id', id);
    if (error) {
      this.cache.suppliers = prevSuppliers;
      console.error('Supabase deleteSupplier error:', error);
      throw new Error(`Failed to delete supplier from cloud database: ${error.message}`);
    }

    auditService.logActivity(
      'DELETE',
      'Supplier',
      deletedSupp?.name || id,
      deletedSupp?.phone ? `Phone: ${deletedSupp.phone}` : undefined
    );
  }

  // ==========================================
  // SALES & POS (Live Supabase Cloud Database + In-Memory Cache)
  // ==========================================
  async getSales(forceRefresh = false): Promise<Sale[]> {
    this.ensureAuthenticated();

    if (!forceRefresh && this.cache.sales !== null) {
      return [...this.cache.sales];
    }

    const supabase = getRequiredSupabase();
    const { data, error } = await supabase
      .from('sales')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase getSales error:', error);
      throw new Error(`Failed to load sales from cloud database: ${error.message}`);
    }

    const list = (data || []).map(s => this.mapSaleFromDb(s));
    this.cache.sales = list;
    return [...list];
  }

  async getSaleById(id: string): Promise<Sale | undefined> {
    this.ensureAuthenticated();

    if (this.cache.sales !== null) {
      const found = this.cache.sales.find(s => s.id === id);
      if (found) return { ...found };
    }

    const supabase = getRequiredSupabase();
    const { data, error } = await supabase
      .from('sales')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      console.error('Supabase getSaleById error:', error);
      throw new Error(`Failed to load invoice from cloud database: ${error.message}`);
    }

    return data ? this.mapSaleFromDb(data) : undefined;
  }

  async getNextInvoiceNumber(isNonGst: boolean, _date: Date = new Date()): Promise<string> {
    this.ensureAuthenticated();
    const prefix = isNonGst ? 'NG' : 'INV';

    const supabase = getRequiredSupabase();
    const { data, error } = await supabase
      .from('sales')
      .select('invoice_number')
      .like('invoice_number', `${prefix}-%`);

    if (error) {
      console.warn('Could not query existing invoice numbers for sequence:', error);
    }

    let maxSeq = 0;
    const pattern = new RegExp(`^${prefix}-(\\d+)$`);

    for (const row of data || []) {
      const match = typeof row.invoice_number === 'string' ? row.invoice_number.match(pattern) : null;
      if (match && match[1]) {
        const seq = parseInt(match[1], 10);
        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
      }
    }

    for (const cached of this.cache.sales || []) {
      const match = cached.invoiceNumber?.match(pattern);
      if (match && match[1]) {
        const seq = parseInt(match[1], 10);
        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
      }
    }

    return `${prefix}-${String(maxSeq + 1).padStart(3, '0')}`;
  }

  async createSale(
    saleData: Omit<Sale, 'id' | 'createdAt' | 'invoiceNumber'> & { createdAt?: string; invoiceNumber?: string }
  ): Promise<Sale> {
    this.ensureAuthenticated();
    // Anti-double-submit debounce (1.5 seconds) to prevent accidental duplicate customer charges
    rateLimiter.checkMinInterval('sale_checkout_debounce', 1500, 'sale invoice transaction');
    // Rate limit: max 15 sales invoices per minute
    rateLimiter.enforceLimit('create_sale_limit', 15, 60 * 1000, 'create sales invoices');

    const effectiveDate = saleData.createdAt ? new Date(saleData.createdAt) : new Date();
    const now = isNaN(effectiveDate.getTime()) ? new Date().toISOString() : effectiveDate.toISOString();
    let invoiceNumber = saleData.invoiceNumber?.trim() || await this.getNextInvoiceNumber(Boolean(saleData.isNonGst), effectiveDate);

    const sale: Sale = {
      ...saleData,
      id: `sale_${Date.now()}`,
      invoiceNumber,
      createdAt: now,
    };

    // Auto-fill customer details from cache if customer is from our list
    if (sale.customerId) {
      const cust = this.cache.customers?.find(c => c.id === sale.customerId);
      if (cust) {
        if (!sale.customerAddress && cust.address) sale.customerAddress = cust.address;
        if (!sale.customerGstin && cust.gstin) sale.customerGstin = cust.gstin;
        if (!sale.customerPhone && cust.phone) sale.customerPhone = cust.phone;
      }
    }

    const supabase = getRequiredSupabase();

    // 1. Insert Sale record into Supabase FIRST so a failed insert never leaves orphaned stock deductions
    // Retry with incremented sequence if two concurrent checkouts collide on invoice_number
    let insertError: any = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { error } = await supabase.from('sales').insert(this.mapSaleToDb(sale));
      if (!error) {
        insertError = null;
        break;
      }
      insertError = error;
      if (error.code === '23505' && !saleData.invoiceNumber) {
        const seqMatch = sale.invoiceNumber.match(/^((?:INV|NG)-)(\d+)$/);
        if (seqMatch) {
          const nextNum = parseInt(seqMatch[2], 10) + 1;
          sale.invoiceNumber = `${seqMatch[1]}${String(nextNum).padStart(3, '0')}`;
          invoiceNumber = sale.invoiceNumber;
          continue;
        }
      }
      break;
    }
    if (insertError) {
      console.error('Supabase createSale error:', insertError);
      throw new Error(`Failed to save invoice in cloud database: ${insertError.message}`);
    }

    // 2. Deduct Stock for sold items per price lot (sequential within same productId, batched across distinct products)
    type LotDeductionTask = {
      productId: string;
      qty: number;
      lotId?: string;
      sellingPrice: number;
      costPrice: number;
    };
    const groupedByKey = new Map<string, LotDeductionTask>();
    for (const item of sale.items) {
      const key = `${item.productId}::${item.lotId || ''}::${Number(item.unitPrice || 0).toFixed(2)}::${Number(item.costPrice || 0).toFixed(2)}`;
      const existing = groupedByKey.get(key);
      if (existing) {
        existing.qty += item.quantity;
      } else {
        groupedByKey.set(key, {
          productId: item.productId,
          qty: item.quantity,
          lotId: item.lotId,
          sellingPrice: item.unitPrice,
          costPrice: item.costPrice,
        });
      }
    }

    const tasksByProduct = new Map<string, LotDeductionTask[]>();
    for (const task of groupedByKey.values()) {
      const list = tasksByProduct.get(task.productId) || [];
      list.push(task);
      tasksByProduct.set(task.productId, list);
    }

    const appliedAdjustments: Array<{
      productId: string;
      previousStock: number;
      newStock: number;
      previousCostPrice: number;
      previousSellingPrice: number;
      previousLots: ProductPriceLot[];
      movementId: string;
    }> = [];
    const productQueues = Array.from(tasksByProduct.entries());
    const BATCH_SIZE = 5;

    try {
      for (let i = 0; i < productQueues.length; i += BATCH_SIZE) {
        const batch = productQueues.slice(i, i + BATCH_SIZE);
        const settled = await Promise.allSettled(
          batch.map(async ([productId, tasks]) => {
            const perProductResults = [];
            for (const task of tasks) {
              const adj = await this.applyStockAdjustment(
                productId,
                -task.qty,
                'OUT',
                `Sold on Invoice #${invoiceNumber}`,
                sale.id,
                {
                  lotId: task.lotId,
                  sellingPrice: task.sellingPrice,
                  costPrice: task.costPrice > 0 ? task.costPrice : undefined,
                }
              );
              if (adj) perProductResults.push(adj);
            }
            return perProductResults;
          })
        );
        let firstRejection: unknown = null;
        for (const outcome of settled) {
          if (outcome.status === 'fulfilled') {
            for (const adj of outcome.value) {
              appliedAdjustments.push(adj);
            }
          } else if (outcome.status === 'rejected' && !firstRejection) {
            firstRejection = outcome.reason;
          }
        }
        if (firstRejection) {
          throw firstRejection;
        }
      }
    } catch (stockErr) {
      // Roll back any partial stock/lot deductions (reverse order so earliest snapshot wins)
      for (let k = appliedAdjustments.length - 1; k >= 0; k--) {
        const adj = appliedAdjustments[k];
        try {
          await this.updateProduct(adj.productId, {
            stockQuantity: adj.previousStock,
            costPrice: adj.previousCostPrice,
            sellingPrice: adj.previousSellingPrice,
            priceLots: adj.previousLots,
          });
        } catch (rollbackProdErr) {
          console.warn(`Rollback stock failed for product ${adj.productId}:`, rollbackProdErr);
        }
      }
      const mvtIds = appliedAdjustments.map(a => a.movementId);
      if (mvtIds.length > 0) {
        if (this.cache.stockMovements) {
          const mvtSet = new Set(mvtIds);
          this.cache.stockMovements = this.cache.stockMovements.filter(m => !mvtSet.has(m.id));
        }
        const { data: deletedMvts } = await supabase
          .from('stock_movements')
          .delete()
          .in('id', mvtIds)
          .select('id');

        // If RLS prevents deleting audit rows, record compensating IN reversals so the ledger stays balanced
        if (!deletedMvts || deletedMvts.length === 0) {
          for (const adj of appliedAdjustments) {
            const delta = adj.previousStock - adj.newStock;
            if (delta <= 0) continue;
            const prod = await this.getProductById(adj.productId).catch(() => undefined);
            if (!prod) continue;
            const revMovement: StockMovement = {
              id: `mvt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
              productId: adj.productId,
              productName: prod.name,
              type: 'IN',
              quantity: delta,
              previousStock: adj.newStock,
              newStock: adj.previousStock,
              referenceType: 'Manual_Audit',
              referenceId: sale.id,
              reason: `Reverted failed invoice #${invoiceNumber}`,
              date: new Date().toISOString(),
            };
            if (this.cache.stockMovements) {
              this.cache.stockMovements = [revMovement, ...this.cache.stockMovements];
            }
            await supabase.from('stock_movements').insert(this.mapMovementToDb(revMovement, prod.sku));
          }
        }
      }
      await supabase.from('sales').delete().eq('id', sale.id);
      throw stockErr;
    }

    // 3. Add to in-memory cache after DB sale + stock updates succeed
    if (this.cache.sales) {
      this.cache.sales = [sale, ...this.cache.sales];
    }

    // 4. Update customer purchase balance if customerId provided
    if (sale.customerId) {
      try {
        const customer = this.cache.customers?.find(c => c.id === sale.customerId) || await (async () => {
          const { data: custRow } = await supabase
            .from('customers')
            .select('*')
            .eq('id', sale.customerId)
            .maybeSingle();
          return custRow ? this.mapCustomerFromDb(custRow) : null;
        })();

        if (customer) {
          const pending = sale.pendingAmount !== undefined 
            ? sale.pendingAmount 
            : (sale.paymentStatus === 'Pending' ? sale.grandTotal : 0);

          await this.updateCustomer(customer.id, {
            totalPurchases: customer.totalPurchases + sale.grandTotal,
            outstandingBalance: customer.outstandingBalance + pending,
          });
        }
      } catch (err) {
        console.warn('Failed to update customer purchase totals in cloud database:', err);
      }
    }

    auditService.logActivity(
      'CREATE',
      'Invoice',
      `#${sale.invoiceNumber}`,
      `${sale.customerName} • ₹${sale.grandTotal.toLocaleString('en-IN')} (${sale.items.length} items)`
    );

    return sale;
  }

  async updateSale(id: string, updates: Partial<Sale>, adjustStock: boolean = true): Promise<Sale> {
    this.ensureAdminRole('edit invoice and sales records');
    rateLimiter.enforceLimit('update_sale_limit', 30, 60 * 1000, 'update sales invoices');

    const oldSale = await this.getSaleById(id);
    if (!oldSale) {
      throw new Error(`Invoice with ID ${id} not found in cloud database.`);
    }

    const updatedSale: Sale = {
      ...oldSale,
      ...updates,
      id: oldSale.id,
      invoiceNumber: updates.invoiceNumber || oldSale.invoiceNumber,
    };

    // Auto-fill customer details from cache if customer was chosen from list
    if (updatedSale.customerId) {
      const cust = this.cache.customers?.find(c => c.id === updatedSale.customerId);
      if (cust) {
        if (!updatedSale.customerAddress && cust.address) updatedSale.customerAddress = cust.address;
        if (!updatedSale.customerGstin && cust.gstin) updatedSale.customerGstin = cust.gstin;
        if (!updatedSale.customerPhone && cust.phone) updatedSale.customerPhone = cust.phone;
      }
    }

    const supabase = getRequiredSupabase();

    // 1. Adjust inventory differences per price lot if adjustStock is true and items were updated
    if (adjustStock && updates.items) {
      type ItemKeyEntry = { productId: string; lotId?: string; unitPrice: number; costPrice: number; qty: number };
      const buildKeyMap = (list: Sale['items']) => {
        const map = new Map<string, ItemKeyEntry>();
        (list || []).forEach(i => {
          const key = `${i.productId}::${i.lotId || ''}::${Number(i.unitPrice || 0).toFixed(2)}::${Number(i.costPrice || 0).toFixed(2)}`;
          const cur = map.get(key);
          if (cur) {
            cur.qty += i.quantity;
          } else {
            map.set(key, {
              productId: i.productId,
              lotId: i.lotId,
              unitPrice: i.unitPrice,
              costPrice: i.costPrice,
              qty: i.quantity,
            });
          }
        });
        return map;
      };

      const oldItemMap = buildKeyMap(oldSale.items || []);
      const newItemMap = buildKeyMap(updatedSale.items || []);
      const allKeys = new Set([...oldItemMap.keys(), ...newItemMap.keys()]);

      for (const key of allKeys) {
        const oldEntry = oldItemMap.get(key);
        const newEntry = newItemMap.get(key);
        const meta = (newEntry || oldEntry)!;
        const oldQty = oldEntry?.qty || 0;
        const newQty = newEntry?.qty || 0;
        const diff = newQty - oldQty;
        const lotOpts = {
          lotId: meta.lotId,
          sellingPrice: meta.unitPrice,
          costPrice: meta.costPrice > 0 ? meta.costPrice : undefined,
        };
        if (diff > 0) {
          await this.applyStockAdjustment(
            meta.productId,
            -diff,
            'OUT',
            `Invoice #${updatedSale.invoiceNumber} updated (quantity increased by ${diff})`,
            updatedSale.id,
            lotOpts
          );
        } else if (diff < 0) {
          await this.applyStockAdjustment(
            meta.productId,
            Math.abs(diff),
            'IN',
            `Invoice #${updatedSale.invoiceNumber} updated (quantity reduced by ${Math.abs(diff)})`,
            updatedSale.id,
            lotOpts
          );
        }
      }
    }

    // 2. Adjust customer lifetime spend & outstanding balance
    const oldPending = oldSale.pendingAmount !== undefined 
      ? oldSale.pendingAmount 
      : (oldSale.paymentStatus === 'Pending' ? oldSale.grandTotal : 0);
    const newPending = updatedSale.pendingAmount !== undefined 
      ? updatedSale.pendingAmount 
      : (updatedSale.paymentStatus === 'Pending' ? updatedSale.grandTotal : 0);

    // If customer changed
    if (oldSale.customerId && oldSale.customerId !== updatedSale.customerId) {
      try {
        const oldCust = this.cache.customers?.find(c => c.id === oldSale.customerId);
        if (oldCust) {
          await this.updateCustomer(oldCust.id, {
            totalPurchases: Math.max(0, oldCust.totalPurchases - oldSale.grandTotal),
            outstandingBalance: Math.max(0, oldCust.outstandingBalance - oldPending),
          });
        }
      } catch (e) {
        console.warn('Failed to update old customer balance on sale update', e);
      }

      if (updatedSale.customerId) {
        try {
          const newCust = this.cache.customers?.find(c => c.id === updatedSale.customerId);
          if (newCust) {
            await this.updateCustomer(newCust.id, {
              totalPurchases: newCust.totalPurchases + updatedSale.grandTotal,
              outstandingBalance: newCust.outstandingBalance + newPending,
            });
          }
        } catch (e) {
          console.warn('Failed to update new customer balance on sale update', e);
        }
      }
    } else if (updatedSale.customerId) {
      const totalDelta = updatedSale.grandTotal - oldSale.grandTotal;
      const pendingDelta = newPending - oldPending;
      if (totalDelta !== 0 || pendingDelta !== 0) {
        try {
          const cust = this.cache.customers?.find(c => c.id === updatedSale.customerId);
          if (cust) {
            await this.updateCustomer(cust.id, {
              totalPurchases: Math.max(0, cust.totalPurchases + totalDelta),
              outstandingBalance: Math.max(0, cust.outstandingBalance + pendingDelta),
            });
          }
        } catch (e) {
          console.warn('Failed to update customer balance on sale update', e);
        }
      }
    }

    // 3. Update memory cache immediately
    if (this.cache.sales) {
      this.cache.sales = this.cache.sales.map(s => s.id === id ? updatedSale : s);
    }

    // 4. Update Supabase
    const { error } = await supabase
      .from('sales')
      .update(this.mapSaleToDb(updatedSale))
      .eq('id', id);

    if (error) {
      if (this.cache.sales) {
        this.cache.sales = this.cache.sales.map(s => s.id === id ? oldSale : s);
      }
      console.error('Supabase updateSale error:', error);
      throw new Error(`Failed to update invoice in cloud database: ${error.message}`);
    }

    auditService.logActivity(
      'UPDATE',
      'Invoice',
      `#${updatedSale.invoiceNumber}`,
      `${updatedSale.customerName} • ₹${updatedSale.grandTotal.toLocaleString('en-IN')}`
    );

    return updatedSale;
  }

  async returnSaleItems(
    saleId: string,
    returns: { itemIndex: number; returnQty: number }[],
    reason?: string
  ): Promise<Sale> {
    this.ensureAuthenticated();
    rateLimiter.enforceLimit('return_sale_limit', 30, 60 * 1000, 'process product returns');

    const oldSale = await this.getSaleById(saleId);
    if (!oldSale) {
      throw new Error(`Invoice with ID ${saleId} not found.`);
    }

    const validReturns = returns.filter(r => r.returnQty > 0);
    if (validReturns.length === 0) {
      throw new Error('Select at least 1 product quantity to return.');
    }

    const nowIso = new Date().toISOString();
    const updatedItems = (oldSale.items || []).map(i => ({ ...i }));
    const restoredSummary: string[] = [];

    for (const req of validReturns) {
      const target = updatedItems[req.itemIndex];
      if (!target) continue;
      if (req.returnQty > target.quantity) {
        throw new Error(
          `Cannot return ${req.returnQty} of "${target.productName}" (only ${target.quantity} remaining on bill).`
        );
      }

      target.quantity = Math.round(((target.quantity - req.returnQty) + Number.EPSILON) * 100) / 100;
      target.returnedQuantity = Math.round((((target.returnedQuantity || 0) + req.returnQty) + Number.EPSILON) * 100) / 100;
      target.isReturned = target.quantity <= 0;
      target.returnedAt = nowIso;
      target.total = Math.round(((target.quantity * target.unitPrice) + Number.EPSILON) * 100) / 100;

      await this.applyStockAdjustment(
        target.productId,
        req.returnQty,
        'IN',
        `Returned on Invoice #${oldSale.invoiceNumber}${reason ? ` (${reason})` : ''}`,
        oldSale.id,
        {
          lotId: target.lotId,
          sellingPrice: target.unitPrice,
          costPrice: target.costPrice > 0 ? target.costPrice : undefined,
        }
      );

      restoredSummary.push(`${target.productName} (+${req.returnQty} ${target.unit})`);
    }

    // Recompute bill totals after subtracting returned items
    const isNonGst = Boolean(oldSale.isNonGst);
    const taxRate = isNonGst ? 0 : (oldSale.taxRate || 18);
    const subtotal = Math.round(
      (updatedItems.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0) + Number.EPSILON) * 100
    ) / 100;

    const isIncluded =
      !isNonGst &&
      (oldSale.taxMode === 'included' ||
        (!oldSale.taxMode && Math.abs(oldSale.grandTotal - (oldSale.subtotal - (oldSale.discountAmount || 0))) < 0.05));

    let discountAmount = Math.min(oldSale.discountAmount || 0, subtotal);
    let taxAmount = 0;
    let grandTotal = 0;

    if (isNonGst) {
      taxAmount = 0;
      grandTotal = Math.max(0, subtotal - discountAmount);
    } else if (isIncluded) {
      const netBase = Math.max(0, subtotal - discountAmount);
      taxAmount = Math.round(((netBase * taxRate / (100 + taxRate)) + Number.EPSILON) * 100) / 100;
      grandTotal = netBase;
    } else {
      taxAmount = Math.round(((subtotal * taxRate / 100) + Number.EPSILON) * 100) / 100;
      discountAmount = Math.min(oldSale.discountAmount || 0, subtotal + taxAmount);
      grandTotal = Math.max(0, subtotal + taxAmount - discountAmount);
    }

    grandTotal = Math.round((grandTotal + Number.EPSILON) * 100) / 100;
    const deductedFromBill = Math.max(0, Math.round(((oldSale.grandTotal - grandTotal) + Number.EPSILON) * 100) / 100);
    const returnedAmount = Math.round((((oldSale.returnedAmount || 0) + deductedFromBill) + Number.EPSILON) * 100) / 100;

    const oldPaid =
      oldSale.paidAmount !== undefined
        ? oldSale.paidAmount
        : (oldSale.paymentStatus === 'Pending' ? 0 : oldSale.grandTotal);
    const oldPending =
      oldSale.pendingAmount !== undefined
        ? oldSale.pendingAmount
        : (oldSale.paymentStatus === 'Pending' ? oldSale.grandTotal : 0);

    const paidAmount = Math.min(oldPaid, grandTotal);
    const pendingAmount = Math.max(0, Math.round(((grandTotal - paidAmount) + Number.EPSILON) * 100) / 100);
    const paymentStatus: Sale['paymentStatus'] =
      grandTotal <= 0 || paidAmount >= grandTotal
        ? 'Paid'
        : paidAmount > 0
        ? 'Partial'
        : 'Pending';

    let cashAmount = oldSale.cashAmount;
    let upiAmount = oldSale.upiAmount;
    if (oldSale.paymentMethod === 'Split (Cash + UPI)' && oldPaid > 0 && paidAmount < oldPaid) {
      const ratio = paidAmount / oldPaid;
      cashAmount = Math.round((((oldSale.cashAmount || 0) * ratio) + Number.EPSILON) * 100) / 100;
      upiAmount = Math.round(((paidAmount - cashAmount) + Number.EPSILON) * 100) / 100;
    }

    const updatedSale: Sale = {
      ...oldSale,
      items: updatedItems,
      subtotal,
      taxRate,
      taxAmount,
      taxMode: isNonGst ? undefined : (isIncluded ? 'included' : 'added'),
      discountAmount,
      grandTotal,
      returnedAmount,
      paidAmount,
      pendingAmount,
      cashAmount,
      upiAmount,
      paymentStatus,
    };

    const supabase = getRequiredSupabase();

    if (updatedSale.customerId) {
      const totalDelta = updatedSale.grandTotal - oldSale.grandTotal;
      const pendingDelta = pendingAmount - oldPending;
      if (totalDelta !== 0 || pendingDelta !== 0) {
        try {
          const cust = this.cache.customers?.find(c => c.id === updatedSale.customerId);
          if (cust) {
            await this.updateCustomer(cust.id, {
              totalPurchases: Math.max(0, cust.totalPurchases + totalDelta),
              outstandingBalance: Math.max(0, cust.outstandingBalance + pendingDelta),
            });
          }
        } catch (e) {
          console.warn('Failed to adjust customer balance on return', e);
        }
      }
    }

    if (this.cache.sales) {
      this.cache.sales = this.cache.sales.map(s => (s.id === saleId ? updatedSale : s));
    }

    const { error } = await supabase
      .from('sales')
      .update(this.mapSaleToDb(updatedSale))
      .eq('id', saleId);

    if (error) {
      if (this.cache.sales) {
        this.cache.sales = this.cache.sales.map(s => (s.id === saleId ? oldSale : s));
      }
      throw new Error(`Failed to save return on invoice: ${error.message}`);
    }

    auditService.logActivity(
      'STOCK_ADJUST',
      'Invoice Return',
      `#${updatedSale.invoiceNumber}`,
      `${restoredSummary.join(', ')} • Bill deducted: -₹${deductedFromBill.toLocaleString('en-IN')}`
    );

    return updatedSale;
  }

  async deleteSale(id: string, restoreInventory: boolean = true): Promise<void> {
    this.ensureAdminRole('delete sales invoices and profit records');
    // Rate limit: max 15 invoice deletions per 30 seconds
    rateLimiter.enforceLimit('delete_sale_limit', 15, 30 * 1000, 'delete sales invoices');

    const sale = await this.getSaleById(id);
    if (!sale) {
      throw new Error(`Invoice with ID ${id} not found in cloud database.`);
    }

    // 1. Optionally restore inventory for items sold on this invoice
    if (restoreInventory && sale.items && sale.items.length > 0) {
      for (const item of sale.items) {
        try {
          await this.applyStockAdjustment(
            item.productId,
            item.quantity,
            'IN',
            `Restored from deleted invoice #${sale.invoiceNumber}`,
            sale.id,
            {
              lotId: item.lotId,
              sellingPrice: item.unitPrice,
              costPrice: item.costPrice > 0 ? item.costPrice : undefined,
            }
          );
        } catch (stockErr) {
          console.warn(`Could not restore stock for product ${item.productId}:`, stockErr);
        }
      }
    }

    // 2. If sale was billed to customer, reverse customer total purchases & balance
    if (sale.customerId) {
      try {
        const customer = this.cache.customers?.find(c => c.id === sale.customerId) || await (async () => {
          const supabase = getRequiredSupabase();
          const { data: custRow } = await supabase
            .from('customers')
            .select('*')
            .eq('id', sale.customerId)
            .maybeSingle();
          return custRow ? this.mapCustomerFromDb(custRow) : null;
        })();

        if (customer) {
          const pending = sale.pendingAmount !== undefined
            ? sale.pendingAmount
            : (sale.paymentStatus === 'Pending' ? sale.grandTotal : 0);

          const newTotalPurchases = Math.max(0, customer.totalPurchases - sale.grandTotal);
          const newOutstanding = Math.max(0, customer.outstandingBalance - pending);

          await this.updateCustomer(customer.id, {
            totalPurchases: newTotalPurchases,
            outstandingBalance: newOutstanding,
          });
        }
      } catch (custErr) {
        console.warn('Could not reverse customer balance on sale deletion:', custErr);
      }
    }

    // 3. Remove immediately from local memory cache
    const prevSales = this.cache.sales;
    if (this.cache.sales) {
      this.cache.sales = this.cache.sales.filter(s => s.id !== id);
    }

    // 4. Delete sale record from Supabase cloud database
    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('sales').delete().eq('id', id);
    if (error) {
      this.cache.sales = prevSales;
      console.error('Supabase deleteSale error:', error);
      throw new Error(`Failed to delete invoice from cloud database: ${error.message}`);
    }

    auditService.logActivity(
      'DELETE',
      'Invoice',
      `#${sale.invoiceNumber}`,
      `${sale.customerName} • ₹${sale.grandTotal.toLocaleString('en-IN')} • Stock restored: ${restoreInventory ? 'Yes' : 'No'}`
    );
  }

  async clearAllSales(restoreInventory: boolean = false): Promise<number> {
    this.ensureAdminRole('clear all sales history');
    const sales = await this.getSales(true);
    const count = sales.length;
    if (count === 0) return 0;

    for (const sale of sales) {
      await this.deleteSale(sale.id, restoreInventory);
    }
    auditService.logActivity(
      'BULK_DELETE',
      'Invoices',
      `${count} invoices cleared`,
      `Stock restored: ${restoreInventory ? 'Yes' : 'No'}`
    );
    return count;
  }

  // ==========================================
  // PURCHASES (INWARD STOCK - Admin Only + In-Memory Cache)
  // ==========================================
  async getPurchases(forceRefresh = false): Promise<Purchase[]> {
    this.ensureAdminRole('view supplier purchase orders');

    if (!forceRefresh && this.cache.purchases !== null) {
      return [...this.cache.purchases];
    }

    const supabase = getRequiredSupabase();
    const { data, error } = await supabase
      .from('purchases')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase getPurchases error:', error);
      throw new Error(`Failed to load purchases from cloud database: ${error.message}`);
    }

    const list = (data || []).map(p => this.mapPurchaseFromDb(p));
    this.cache.purchases = list;
    return [...list];
  }

  async createPurchase(data: Omit<Purchase, 'id' | 'createdAt' | 'poNumber' | 'status'>): Promise<Purchase> {
    this.ensureAdminRole('create supplier purchase orders');
    // Anti-double-submit debounce (1.5 seconds)
    rateLimiter.checkMinInterval('purchase_submit_debounce', 1500, 'purchase order');
    // Rate limit: max 15 purchases per minute
    rateLimiter.enforceLimit('create_purchase_limit', 15, 60 * 1000, 'create purchase orders');

    const now = new Date().toISOString();
    const poNumber = `PO-${Date.now().toString().slice(-6)}`;
    const purchase: Purchase = {
      ...data,
      id: `po_${Date.now()}`,
      poNumber,
      status: 'Ordered',
      createdAt: now,
    };

    // Update in-memory cache immediately
    if (this.cache.purchases) {
      this.cache.purchases = [purchase, ...this.cache.purchases];
    }

    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('purchases').insert(this.mapPurchaseToDb(purchase));
    if (error) {
      if (this.cache.purchases) {
        this.cache.purchases = this.cache.purchases.filter(p => p.id !== purchase.id);
      }
      console.error('Supabase createPurchase error:', error);
      throw new Error(`Failed to save purchase order in cloud database: ${error.message}`);
    }

    return purchase;
  }

  async updatePurchase(id: string, updates: Partial<Purchase>): Promise<Purchase> {
    this.ensureAdminRole('update supplier purchase orders');
    rateLimiter.enforceLimit('update_purchase_limit', 30, 60 * 1000, 'update purchase orders');

    const supabase = getRequiredSupabase();
    const existing = this.cache.purchases?.find(p => p.id === id) || await (async () => {
      const { data: row, error: getErr } = await supabase
        .from('purchases')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (getErr || !row) return null;
      return this.mapPurchaseFromDb(row);
    })();

    if (!existing) {
      throw new Error(`Purchase order with ID ${id} not found in cloud database.`);
    }

    const updated: Purchase = {
      ...existing,
      ...updates,
      id: existing.id,
      poNumber: updates.poNumber || existing.poNumber,
    };

    // If PO was already received and item quantities changed, keep inventory synced
    if (existing.status === 'Received' && updates.items) {
      const oldMap = new Map<string, number>();
      (existing.items || []).forEach(i => oldMap.set(i.productId, (oldMap.get(i.productId) || 0) + i.quantity));
      const newMap = new Map<string, number>();
      (updated.items || []).forEach(i => newMap.set(i.productId, (newMap.get(i.productId) || 0) + i.quantity));

      const allIds = new Set([...oldMap.keys(), ...newMap.keys()]);
      for (const pid of allIds) {
        const diff = (newMap.get(pid) || 0) - (oldMap.get(pid) || 0);
        if (diff > 0) {
          await this.applyStockAdjustment(
            pid,
            diff,
            'IN',
            `PO #${updated.poNumber} updated (qty increased by ${diff})`,
            updated.id
          );
        } else if (diff < 0) {
          await this.applyStockAdjustment(
            pid,
            diff,
            'OUT',
            `PO #${updated.poNumber} updated (qty reduced by ${Math.abs(diff)})`,
            updated.id
          );
        }
      }
    }

    if (this.cache.purchases) {
      this.cache.purchases = this.cache.purchases.map(p => p.id === id ? updated : p);
    }

    const { error } = await supabase
      .from('purchases')
      .update(this.mapPurchaseToDb(updated))
      .eq('id', id);

    if (error) {
      if (this.cache.purchases) {
        this.cache.purchases = this.cache.purchases.map(p => p.id === id ? existing : p);
      }
      console.error('Supabase updatePurchase error:', error);
      throw new Error(`Failed to update purchase order in cloud database: ${error.message}`);
    }

    return updated;
  }

  async receivePurchase(id: string): Promise<Purchase> {
    this.ensureAdminRole('receive inward purchase orders');
    rateLimiter.checkMinInterval(`receive_purchase_${id}`, 2000, 'inward stock receipt');
    const supabase = getRequiredSupabase();

    const existing = this.cache.purchases?.find(p => p.id === id) || await (async () => {
      const { data: row, error: getErr } = await supabase
        .from('purchases')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (getErr || !row) return null;
      return this.mapPurchaseFromDb(row);
    })();

    if (!existing) {
      throw new Error('Purchase order not found in cloud database.');
    }

    if (existing.status === 'Received') return existing;

    // Inward stock adjustment for received items in Supabase & cache (preserving per-lot prices)
    for (const item of existing.items) {
      await this.applyStockAdjustment(
        item.productId,
        item.quantity,
        'IN',
        `Received via Purchase Order #${existing.poNumber}`,
        existing.id,
        {
          costPrice: item.costPrice,
          sellingPrice: item.sellingPrice,
        }
      );
    }

    const updated: Purchase = {
      ...existing,
      status: 'Received',
      receivedDate: new Date().toISOString(),
    };

    // Update in-memory cache immediately
    if (this.cache.purchases) {
      this.cache.purchases = this.cache.purchases.map(p => p.id === id ? updated : p);
    }

    const { error } = await supabase
      .from('purchases')
      .update(this.mapPurchaseToDb(updated))
      .eq('id', id);

    if (error) {
      if (this.cache.purchases) {
        this.cache.purchases = this.cache.purchases.map(p => p.id === id ? existing : p);
      }
      console.error('Supabase receivePurchase error:', error);
      throw new Error(`Failed to update purchase order in cloud database: ${error.message}`);
    }

    auditService.logActivity(
      'RECEIVE_PO',
      'Purchase Order',
      `#${updated.poNumber}`,
      `${updated.supplierName} • ₹${updated.totalAmount.toLocaleString('en-IN')} (${updated.items.length} items)`
    );

    return updated;
  }

  async updatePurchasePaymentStatus(id: string, paymentStatus: 'Paid' | 'Pending' | 'Partial'): Promise<Purchase> {
    this.ensureAdminRole('update purchase order payment statuses');
    const supabase = getRequiredSupabase();

    const existing = this.cache.purchases?.find(p => p.id === id) || await (async () => {
      const { data: row, error: getErr } = await supabase
        .from('purchases')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (getErr || !row) return null;
      return this.mapPurchaseFromDb(row);
    })();

    if (!existing) {
      throw new Error('Purchase order not found in cloud database.');
    }

    const updated: Purchase = {
      ...existing,
      paymentStatus,
    };

    // Update in-memory cache immediately
    if (this.cache.purchases) {
      this.cache.purchases = this.cache.purchases.map(p => p.id === id ? updated : p);
    }

    const { error } = await supabase
      .from('purchases')
      .update(this.mapPurchaseToDb(updated))
      .eq('id', id);

    if (error) {
      if (this.cache.purchases) {
        this.cache.purchases = this.cache.purchases.map(p => p.id === id ? existing : p);
      }
      console.error('Supabase updatePurchasePaymentStatus error:', error);
      throw new Error(`Failed to update purchase payment status in cloud database: ${error.message}`);
    }

    return updated;
  }

  async deletePurchase(id: string, deductStock: boolean = false): Promise<void> {
    this.ensureAdminRole('delete purchase orders');
    rateLimiter.enforceLimit('delete_purchase_limit', 15, 30 * 1000, 'delete purchase orders');

    const po = this.cache.purchases?.find(p => p.id === id) || await (async () => {
      const supabase = getRequiredSupabase();
      const { data: row } = await supabase.from('purchases').select('*').eq('id', id).maybeSingle();
      return row ? this.mapPurchaseFromDb(row) : null;
    })();

    if (!po) {
      throw new Error(`Purchase order with ID ${id} not found.`);
    }

    // If PO was received and deductStock is true, remove the inwarded items from stock
    if (deductStock && po.status === 'Received' && po.items && po.items.length > 0) {
      for (const item of po.items) {
        try {
          await this.applyStockAdjustment(
            item.productId,
            -item.quantity,
            'OUT',
            `Reverted from deleted Purchase Order #${po.poNumber}`,
            po.id,
            {
              costPrice: item.costPrice,
              sellingPrice: item.sellingPrice,
            }
          );
        } catch (stockErr) {
          console.warn(`Could not adjust stock for item ${item.productId}:`, stockErr);
        }
      }
    }

    const prevPurchases = this.cache.purchases;
    if (this.cache.purchases) {
      this.cache.purchases = this.cache.purchases.filter(p => p.id !== id);
    }

    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('purchases').delete().eq('id', id);
    if (error) {
      this.cache.purchases = prevPurchases;
      console.error('Supabase deletePurchase error:', error);
      throw new Error(`Failed to delete purchase order from cloud database: ${error.message}`);
    }

    auditService.logActivity(
      'DELETE',
      'Purchase Order',
      `#${po.poNumber}`,
      `${po.supplierName} • ₹${po.totalAmount.toLocaleString('en-IN')} • Stock deducted: ${deductStock ? 'Yes' : 'No'}`
    );
  }

  async clearAllPurchases(deductStock: boolean = false): Promise<number> {
    this.ensureAdminRole('clear all purchase orders');
    const pos = await this.getPurchases(true);
    const count = pos.length;
    if (count === 0) return 0;

    for (const po of pos) {
      await this.deletePurchase(po.id, deductStock);
    }
    auditService.logActivity(
      'BULK_DELETE',
      'Purchase Orders',
      `${count} POs cleared`,
      `Stock deducted: ${deductStock ? 'Yes' : 'No'}`
    );
    return count;
  }

  // ==========================================
  // EXPENSES (Admin Only - Live Supabase + In-Memory Cache)
  // ==========================================
  async getExpenses(forceRefresh = false): Promise<Expense[]> {
    this.ensureAdminRole('view showroom expenses');

    if (!forceRefresh && this.cache.expenses !== null) {
      return [...this.cache.expenses];
    }

    const supabase = getRequiredSupabase();
    const { data, error } = await supabase
      .from('expenses')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase getExpenses error:', error);
      throw new Error(`Failed to load expenses from cloud database: ${error.message}`);
    }

    const list = (data || []).map(e => this.mapExpenseFromDb(e));
    this.cache.expenses = list;
    return [...list];
  }

  async createExpense(data: Omit<Expense, 'id' | 'createdAt' | 'expenseNumber'>): Promise<Expense> {
    this.ensureAdminRole('record showroom expenses');
    // Rate limit: max 20 expenses per minute
    rateLimiter.enforceLimit('create_expense_limit', 20, 60 * 1000, 'record showroom expenses');

    const now = new Date().toISOString();
    const expenseNumber = `EXP-${Date.now().toString().slice(-6)}`;
    const expense: Expense = {
      ...data,
      id: `exp_${Date.now()}`,
      expenseNumber,
      createdAt: now,
    };

    // Update in-memory cache immediately
    if (this.cache.expenses) {
      this.cache.expenses = [expense, ...this.cache.expenses];
    }

    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('expenses').insert(this.mapExpenseToDb(expense));
    if (error) {
      if (this.cache.expenses) {
        this.cache.expenses = this.cache.expenses.filter(e => e.id !== expense.id);
      }
      console.error('Supabase createExpense error:', error);
      throw new Error(`Failed to save expense in cloud database: ${error.message}`);
    }

    return expense;
  }

  async deleteExpense(id: string): Promise<void> {
    this.ensureAdminRole('delete showroom expenses');
    // Rate limit: max 15 deletions per 30 seconds
    rateLimiter.enforceLimit('delete_expense_limit', 15, 30 * 1000, 'delete showroom expenses');

    const deletedExp = this.cache.expenses?.find(e => e.id === id);

    // 1. Instantly delete from local memory cache
    const prevExpenses = this.cache.expenses;
    if (this.cache.expenses) {
      this.cache.expenses = this.cache.expenses.filter(e => e.id !== id);
    }

    // 2. Delete from Supabase cloud database
    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('expenses').delete().eq('id', id);
    if (error) {
      this.cache.expenses = prevExpenses;
      console.error('Supabase deleteExpense error:', error);
      throw new Error(`Failed to delete expense from cloud database: ${error.message}`);
    }

    auditService.logActivity(
      'DELETE',
      'Expense',
      deletedExp ? `${deletedExp.category}: ${deletedExp.paidTo}${deletedExp.notes ? ` (${deletedExp.notes})` : ''}` : id,
      deletedExp ? `₹${deletedExp.amount.toLocaleString('en-IN')} (${deletedExp.date})` : undefined
    );
  }

  // ==========================================
  // STOCK ADJUSTMENTS & MOVEMENTS (In-Memory Cache + Supabase)
  // ==========================================
  async getStockMovements(forceRefresh = false): Promise<StockMovement[]> {
    this.ensureAuthenticated();

    if (!forceRefresh && this.cache.stockMovements !== null) {
      return [...this.cache.stockMovements];
    }

    const supabase = getRequiredSupabase();
    const { data, error } = await supabase
      .from('stock_movements')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase getStockMovements error:', error);
      throw new Error(`Failed to load stock movements from cloud database: ${error.message}`);
    }

    const products = await this.getProducts();
    const validProductIds = new Set(products.map(p => p.id));
    const list = (data || [])
      .filter(m => validProductIds.has(m.product_id))
      .map(m => this.mapMovementFromDb(m));
    this.cache.stockMovements = list;
    return [...list];
  }

  async adjustStock(
    productId: string,
    quantityChange: number,
    type: 'IN' | 'OUT' | 'ADJUSTMENT' | 'DAMAGE',
    reason: string,
    options?: { costPrice?: number; sellingPrice?: number; lotId?: string }
  ): Promise<void> {
    this.ensureAuthenticated();
    // Rate limit: max 30 manual stock adjustments per minute
    rateLimiter.enforceLimit('adjust_stock_limit', 30, 60 * 1000, 'perform stock adjustments');
    const res = await this.applyStockAdjustment(productId, quantityChange, type, reason, '', options);
    const prod = this.cache.products?.find(p => p.id === productId);
    const rateNote = options?.sellingPrice !== undefined ? ` @ ₹${options.sellingPrice}` : '';
    auditService.logActivity(
      'STOCK_ADJUST',
      'Inventory',
      prod?.name || productId,
      `${type} (${quantityChange >= 0 ? '+' : ''}${quantityChange})${rateNote}${res ? ` [${res.previousStock}→${res.newStock}]` : ''} • ${reason}`
    );
  }

  private async applyStockAdjustment(
    productId: string,
    quantityChange: number,
    type: 'IN' | 'OUT' | 'ADJUSTMENT' | 'DAMAGE',
    reason: string,
    referenceId: string = '',
    lotOptions?: { costPrice?: number; sellingPrice?: number; lotId?: string }
  ): Promise<{
    productId: string;
    previousStock: number;
    newStock: number;
    previousCostPrice: number;
    previousSellingPrice: number;
    previousLots: ProductPriceLot[];
    movementId: string;
  } | null> {
    const product = await this.getRawProductById(productId);
    if (!product) return null;

    const previousStock = product.stockQuantity;
    const previousCostPrice = product.costPrice;
    const previousSellingPrice = product.sellingPrice;
    const previousLots = getEffectivePriceLots(product);

    let nextLots: ProductPriceLot[] = previousLots.map(l => ({ ...l }));
    if (quantityChange > 0) {
      const targetCost = lotOptions?.costPrice !== undefined ? lotOptions.costPrice : product.costPrice;
      const targetSell = lotOptions?.sellingPrice !== undefined ? lotOptions.sellingPrice : product.sellingPrice;
      nextLots = applyLotStockIn(nextLots, quantityChange, targetCost, targetSell);
    } else if (quantityChange < 0) {
      nextLots = applyLotStockOut(nextLots, Math.abs(quantityChange), lotOptions);
    }

    const newStock = Math.max(0, previousStock + quantityChange);
    // Keep headline costPrice/sellingPrice pointed to the oldest active FIFO lot (or existing when empty)
    const headlineLot = nextLots[0];
    const nextCostPrice = headlineLot ? headlineLot.costPrice : product.costPrice;
    const nextSellingPrice = headlineLot ? headlineLot.sellingPrice : product.sellingPrice;

    await this.updateProduct(productId, {
      stockQuantity: newStock,
      costPrice: nextCostPrice,
      sellingPrice: nextSellingPrice,
      priceLots: nextLots,
    });

    const movementId = `mvt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const rateSuffix =
      type === 'IN' &&
      lotOptions?.sellingPrice !== undefined &&
      Math.abs(lotOptions.sellingPrice - previousSellingPrice) > 0.01
        ? ` (Rate ₹${lotOptions.sellingPrice})`
        : '';
    const movement: StockMovement = {
      id: movementId,
      productId,
      productName: product.name,
      type,
      quantity: Math.abs(quantityChange),
      previousStock,
      newStock,
      referenceType: type === 'IN' ? 'Purchase' : type === 'OUT' ? 'Sale' : type === 'DAMAGE' ? 'Damaged_Stock' : 'Manual_Audit',
      referenceId,
      reason: `${reason}${rateSuffix}`,
      date: new Date().toISOString(),
    };

    if (this.cache.stockMovements) {
      this.cache.stockMovements = [movement, ...this.cache.stockMovements];
    }

    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('stock_movements').insert(this.mapMovementToDb(movement, product.sku));
    if (error) {
      console.warn('Could not record stock movement in cloud database:', error);
    }

    return {
      productId,
      previousStock,
      newStock,
      previousCostPrice,
      previousSellingPrice,
      previousLots,
      movementId,
    };
  }

  // ==========================================
  // DASHBOARD STATS (Admin Only - Resets Today's Sales Every Day at Midnight)
  // ==========================================
  async getDashboardStats(): Promise<DashboardStats> {
    this.ensureAdminRole('view showroom financial dashboard and net profit metrics');
    const products = await this.getProducts();
    const sales = await this.getSales();
    const expenses = await this.getExpenses();

    // Client's local calendar date comparison (resets strictly every day at local 00:00 midnight)
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const currentDate = now.getDate();

    const todaySales = sales.filter(s => {
      const d = new Date(s.createdAt);
      return (
        d.getFullYear() === currentYear &&
        d.getMonth() === currentMonth &&
        d.getDate() === currentDate
      );
    });

    const todaySalesTotal = todaySales.reduce((acc, s) => acc + (s.grandTotal || 0), 0);
    const monthlySalesTotal = sales.reduce((acc, s) => acc + (s.grandTotal || 0), 0);
    const monthlyExpensesTotal = expenses.reduce((acc, e) => acc + (e.amount || 0), 0);

    const totalInventoryValue = products.reduce((acc, p) => acc + (p.stockQuantity * p.costPrice), 0);
    const retailValue = products.reduce((acc, p) => acc + (p.stockQuantity * p.sellingPrice), 0);

    const outOfStockCount = products.filter(p => p.stockQuantity <= 0).length;
    const lowStockCount = products.filter(p => p.stockQuantity > 0 && p.stockQuantity <= p.minStockLevel).length;

    return {
      totalInventoryValue,
      retailValue,
      totalProductsCount: products.length,
      lowStockCount,
      outOfStockCount,
      todaySalesTotal,
      todayOrdersCount: todaySales.length,
      monthlySalesTotal,
      monthlyExpensesTotal,
    };
  }

  async getStockAlertCounts(): Promise<{ low: number; out: number }> {
    this.ensureAuthenticated();
    const products = await this.getProducts();
    const outCount = products.filter(p => p.stockQuantity <= 0).length;
    const lowCount = products.filter(p => p.stockQuantity > 0 && p.stockQuantity <= p.minStockLevel).length;
    return { low: lowCount, out: outCount };
  }

  // ==========================================
  // QUOTATIONS & ESTIMATES (Admin Only - Live Supabase Cloud via store_profile 'qtn_%')
  // ==========================================
  async getQuotations(forceRefresh = false): Promise<Quotation[]> {
    this.ensureAdminRole('view and manage customer quotations');

    if (!forceRefresh && this.cache.quotations !== null) {
      return [...this.cache.quotations];
    }

    const supabase = getRequiredSupabase();
    const { data, error } = await supabase
      .from('store_profile')
      .select('*')
      .like('id', 'qtn_%')
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('Supabase getQuotations error:', error);
      throw new Error(`Failed to load quotations from cloud database: ${error.message}`);
    }

    const list: Quotation[] = [];
    for (const row of data || []) {
      const mapped = this.mapQuotationFromDb(row);
      if (mapped) list.push(mapped);
    }

    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    this.cache.quotations = list;
    return [...list];
  }

  async createQuotation(
    quotationData: Omit<Quotation, 'id' | 'createdAt' | 'quoteNumber'>
  ): Promise<Quotation> {
    this.ensureAdminRole('create customer quotations');
    rateLimiter.enforceLimit('create_quotation_limit', 20, 60 * 1000, 'create quotations');

    const now = new Date().toISOString();
    const quoteNumber = `QTN-${Date.now().toString().slice(-6)}`;
    const quotation: Quotation = {
      ...quotationData,
      id: `qtn_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      quoteNumber,
      createdAt: now,
    };

    if (this.cache.quotations) {
      this.cache.quotations = [quotation, ...this.cache.quotations];
    }

    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('store_profile').insert(this.mapQuotationToDb(quotation));
    if (error) {
      if (this.cache.quotations) {
        this.cache.quotations = this.cache.quotations.filter(q => q.id !== quotation.id);
      }
      console.error('Supabase createQuotation error:', error);
      throw new Error(`Failed to save quotation in cloud database: ${error.message}`);
    }

    return quotation;
  }

  async updateQuotation(id: string, updates: Partial<Quotation>): Promise<Quotation> {
    this.ensureAdminRole('update customer quotations');

    const list = await this.getQuotations();
    const existing = list.find(q => q.id === id);
    if (!existing) {
      throw new Error(`Quotation with ID ${id} not found.`);
    }

    const updated: Quotation = {
      ...existing,
      ...updates,
      id: existing.id,
      quoteNumber: updates.quoteNumber || existing.quoteNumber,
    };

    if (this.cache.quotations) {
      this.cache.quotations = this.cache.quotations.map(q => (q.id === id ? updated : q));
    }

    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .update(this.mapQuotationToDb(updated))
      .eq('id', id);

    if (error) {
      if (this.cache.quotations) {
        this.cache.quotations = this.cache.quotations.map(q => (q.id === id ? existing : q));
      }
      console.error('Supabase updateQuotation error:', error);
      throw new Error(`Failed to update quotation in cloud database: ${error.message}`);
    }

    return updated;
  }

  async deleteQuotation(id: string): Promise<void> {
    this.ensureAdminRole('delete customer quotations');
    const deletedQ = this.cache.quotations?.find(q => q.id === id);
    const prev = this.cache.quotations;
    if (this.cache.quotations) {
      this.cache.quotations = this.cache.quotations.filter(q => q.id !== id);
    }

    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('store_profile').delete().eq('id', id);
    if (error) {
      this.cache.quotations = prev;
      console.error('Supabase deleteQuotation error:', error);
      throw new Error(`Failed to delete quotation from cloud database: ${error.message}`);
    }

    auditService.logActivity(
      'DELETE',
      'Quotation',
      deletedQ ? `#${deletedQ.quoteNumber} (${deletedQ.customerName})` : id,
      deletedQ ? `₹${deletedQ.grandTotal.toLocaleString('en-IN')}` : undefined
    );
  }

  // ==========================================
  // GENERIC PROFILE DOCUMENT HELPERS (store_profile JSON docs)
  // ==========================================
  private async fetchProfileDocs<T extends { createdAt: string }>(prefix: string): Promise<T[]> {
    const supabase = getRequiredSupabase();
    const { data, error } = await supabase
      .from('store_profile')
      .select('*')
      .like('id', `${prefix}%`)
      .order('updated_at', { ascending: false });

    if (error) {
      console.error(`Supabase fetch ${prefix} error:`, error);
      throw new Error(`Failed to load records from cloud database: ${error.message}`);
    }

    const list: T[] = [];
    for (const row of data || []) {
      try {
        if (row.address) {
          const parsed = JSON.parse(row.address) as T;
          list.push({ ...parsed, id: row.id } as T);
        }
      } catch {
        // skip malformed doc
      }
    }
    list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return list;
  }

  private toProfileRow(id: string, name: string, tagline: string, phone: string, payload: unknown) {
    return {
      id,
      name: name || 'Record',
      tagline: tagline || '',
      gstin: '',
      phone: phone || '',
      email: '',
      address: JSON.stringify(payload),
      updated_at: new Date().toISOString(),
    };
  }

  // ==========================================
  // ELECTRICIANS & SITES (Admin Only)
  // ==========================================
  async getElectricians(forceRefresh = false): Promise<Electrician[]> {
    this.ensureAdminRole('manage electricians');
    if (!forceRefresh && this.cache.electricians !== null) {
      return [...this.cache.electricians];
    }
    const list = await this.fetchProfileDocs<Electrician>('elec_');
    this.cache.electricians = list;
    return [...list];
  }

  private normalizeElectricianPhone(phone?: string): string {
    const digits = (phone || '').replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
  }

  private async assertUniqueElectricianPhone(phone: string, excludeId?: string): Promise<void> {
    const targetKey = this.normalizeElectricianPhone(phone);
    if (!targetKey) return;
    const existingList = await this.getElectricians(true);
    const duplicate = existingList.find(
      (e) => e.id !== excludeId && this.normalizeElectricianPhone(e.phone) === targetKey
    );
    if (duplicate) {
      throw new Error(
        `Electrician "${duplicate.name}" is already registered with mobile number ${duplicate.phone}. Please enter a different mobile number.`
      );
    }
  }

  async createElectrician(data: Omit<Electrician, 'id' | 'createdAt'>): Promise<Electrician> {
    this.ensureAdminRole('add electricians');
    await this.assertUniqueElectricianPhone(data.phone);
    const item: Electrician = {
      ...data,
      id: `elec_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    if (this.cache.electricians) {
      this.cache.electricians = [item, ...this.cache.electricians];
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .insert(this.toProfileRow(item.id, item.name, item.area || 'Electrician', item.phone, item));
    if (error) {
      if (this.cache.electricians) {
        this.cache.electricians = this.cache.electricians.filter(e => e.id !== item.id);
      }
      throw new Error(`Failed to save electrician: ${error.message}`);
    }
    return item;
  }

  async updateElectrician(id: string, updates: Partial<Electrician>): Promise<Electrician> {
    this.ensureAdminRole('update electricians');
    const list = await this.getElectricians();
    const existing = list.find(e => e.id === id);
    if (!existing) throw new Error('Electrician not found');
    const updated: Electrician = { ...existing, ...updates, id: existing.id };
    if (updates.phone !== undefined) {
      await this.assertUniqueElectricianPhone(updated.phone, id);
    }
    if (this.cache.electricians) {
      this.cache.electricians = this.cache.electricians.map(e => (e.id === id ? updated : e));
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .update(this.toProfileRow(updated.id, updated.name, updated.area || 'Electrician', updated.phone, updated))
      .eq('id', id);
    if (error) {
      if (this.cache.electricians) {
        this.cache.electricians = this.cache.electricians.map(e => (e.id === id ? existing : e));
      }
      throw new Error(`Failed to update electrician: ${error.message}`);
    }
    return updated;
  }

  async deleteElectrician(id: string): Promise<void> {
    this.ensureAdminRole('delete electricians');
    const deletedEl = this.cache.electricians?.find(e => e.id === id);
    const prev = this.cache.electricians;
    if (this.cache.electricians) {
      this.cache.electricians = this.cache.electricians.filter(e => e.id !== id);
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('store_profile').delete().eq('id', id);
    if (error) {
      this.cache.electricians = prev;
      throw new Error(`Failed to delete electrician: ${error.message}`);
    }
    auditService.logActivity(
      'DELETE',
      'Electrician',
      deletedEl?.name || id,
      deletedEl?.phone ? `Phone: ${deletedEl.phone}` : undefined
    );
  }

  async getElectricianSites(forceRefresh = false): Promise<ElectricianSite[]> {
    this.ensureAdminRole('view electrician sites');
    if (!forceRefresh && this.cache.electricianSites !== null) {
      return [...this.cache.electricianSites];
    }
    const list = await this.fetchProfileDocs<ElectricianSite>('esite_');
    this.cache.electricianSites = list;
    return [...list];
  }

  async createElectricianSite(data: Omit<ElectricianSite, 'id' | 'createdAt'>): Promise<ElectricianSite> {
    this.ensureAdminRole('add electrician sites');
    const item: ElectricianSite = {
      ...data,
      id: `esite_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    if (this.cache.electricianSites) {
      this.cache.electricianSites = [item, ...this.cache.electricianSites];
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .insert(this.toProfileRow(item.id, item.siteName, item.electricianName, item.clientPhone || '', item));
    if (error) {
      if (this.cache.electricianSites) {
        this.cache.electricianSites = this.cache.electricianSites.filter(s => s.id !== item.id);
      }
      throw new Error(`Failed to save site: ${error.message}`);
    }
    return item;
  }

  async updateElectricianSite(id: string, updates: Partial<ElectricianSite>): Promise<ElectricianSite> {
    this.ensureAdminRole('update electrician sites');
    const list = await this.getElectricianSites();
    const existing = list.find(s => s.id === id);
    if (!existing) throw new Error('Site record not found');
    const updated: ElectricianSite = { ...existing, ...updates, id: existing.id };
    if (this.cache.electricianSites) {
      this.cache.electricianSites = this.cache.electricianSites.map(s => (s.id === id ? updated : s));
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .update(this.toProfileRow(updated.id, updated.siteName, updated.electricianName, updated.clientPhone || '', updated))
      .eq('id', id);
    if (error) {
      if (this.cache.electricianSites) {
        this.cache.electricianSites = this.cache.electricianSites.map(s => (s.id === id ? existing : s));
      }
      throw new Error(`Failed to update site: ${error.message}`);
    }
    return updated;
  }

  async deleteElectricianSite(id: string): Promise<void> {
    this.ensureAdminRole('delete electrician sites');
    const deletedSite = this.cache.electricianSites?.find(s => s.id === id);
    const prev = this.cache.electricianSites;
    if (this.cache.electricianSites) {
      this.cache.electricianSites = this.cache.electricianSites.filter(s => s.id !== id);
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('store_profile').delete().eq('id', id);
    if (error) {
      this.cache.electricianSites = prev;
      throw new Error(`Failed to delete site: ${error.message}`);
    }
    auditService.logActivity(
      'DELETE',
      'Electrician Site',
      deletedSite ? `${deletedSite.siteName} (${deletedSite.electricianName})` : id
    );
  }

  // ==========================================
  // STANDALONE SITE MANAGEMENT (msite_ in store_profile)
  // ==========================================
  async getManagedSites(forceRefresh = false): Promise<ManagedSite[]> {
    this.ensureAdminRole('view sites');
    if (!forceRefresh && this.cache.managedSites !== null) {
      return [...this.cache.managedSites];
    }
    const list = await this.fetchProfileDocs<ManagedSite>('msite_');
    this.cache.managedSites = list;
    return [...list];
  }

  async createManagedSite(data: Omit<ManagedSite, 'id' | 'createdAt'>): Promise<ManagedSite> {
    this.ensureAdminRole('add sites');
    const item: ManagedSite = {
      ...data,
      id: `msite_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    if (this.cache.managedSites) {
      this.cache.managedSites = [item, ...this.cache.managedSites];
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .insert(this.toProfileRow(item.id, item.siteName, item.clientName, item.clientPhone || '', item));
    if (error) {
      if (this.cache.managedSites) {
        this.cache.managedSites = this.cache.managedSites.filter(s => s.id !== item.id);
      }
      throw new Error(`Failed to save site: ${error.message}`);
    }
    return item;
  }

  async updateManagedSite(id: string, updates: Partial<ManagedSite>): Promise<ManagedSite> {
    this.ensureAdminRole('update sites');
    const list = await this.getManagedSites();
    const existing = list.find(s => s.id === id);
    if (!existing) throw new Error('Site not found');
    const updated: ManagedSite = { ...existing, ...updates, id: existing.id };
    if (this.cache.managedSites) {
      this.cache.managedSites = this.cache.managedSites.map(s => (s.id === id ? updated : s));
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .update(this.toProfileRow(updated.id, updated.siteName, updated.clientName, updated.clientPhone || '', updated))
      .eq('id', id);
    if (error) {
      if (this.cache.managedSites) {
        this.cache.managedSites = this.cache.managedSites.map(s => (s.id === id ? existing : s));
      }
      throw new Error(`Failed to update site: ${error.message}`);
    }
    return updated;
  }

  async deleteManagedSite(id: string): Promise<void> {
    this.ensureAdminRole('delete sites');
    const deletedSite = this.cache.managedSites?.find(s => s.id === id);
    const prev = this.cache.managedSites;
    if (this.cache.managedSites) {
      this.cache.managedSites = this.cache.managedSites.filter(s => s.id !== id);
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('store_profile').delete().eq('id', id);
    if (error) {
      this.cache.managedSites = prev;
      throw new Error(`Failed to delete site: ${error.message}`);
    }
    auditService.logActivity(
      'DELETE',
      'Site',
      deletedSite ? `${deletedSite.siteName} (${deletedSite.clientName})` : id
    );
  }

  // ==========================================
  // DYNAMIC PRODUCT CATEGORIES (pcat_ in store_profile)
  // ==========================================
  async getProductCategories(): Promise<string[]> {
    this.ensureAuthenticated();
    const defaults = [
      'Chandeliers',
      'COB & Downlights',
      'Track Lighting',
      'Strip & Profile Lights',
      'Drivers & Power',
      'Outdoor & Facade',
      'Decorative Pendants',
      'Switches & Automation',
      'Bulbs & Tubes',
      'Conduit',
      'Modular Box',
      'Fan',
      'Other Fixtures',
    ];

    const mergedMap = new Map<string, string>();
    defaults.forEach(c => mergedMap.set(c.toLowerCase(), c));

    try {
      const customDocs = await this.fetchProfileDocs<{ id: string; name: string; createdAt: string }>('pcat_');
      customDocs.forEach(doc => {
        const clean = (doc?.name || '').trim();
        if (clean && !mergedMap.has(clean.toLowerCase())) {
          mergedMap.set(clean.toLowerCase(), clean);
        }
      });
    } catch {
      // ignore if fetch fails
    }

    if (this.cache.products) {
      this.cache.products.forEach(p => {
        const clean = (p.category || '').trim();
        if (clean && !mergedMap.has(clean.toLowerCase())) {
          mergedMap.set(clean.toLowerCase(), clean);
        }
      });
    }

    return Array.from(mergedMap.values());
  }

  async addProductCategory(name: string): Promise<string[]> {
    this.ensureAuthenticated();
    const clean = name.trim();
    if (!clean) throw new Error('Category name cannot be empty.');
    const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const id = `pcat_${slug || Date.now()}`;
    const doc = { id, name: clean, createdAt: new Date().toISOString() };
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .upsert(this.toProfileRow(id, clean, 'Product Category', '', doc));
    if (error) {
      throw new Error(`Failed to save category: ${error.message}`);
    }
    return this.getProductCategories();
  }

  async getProductUnits(): Promise<{ value: string; label: string }[]> {
    this.ensureAuthenticated();
    const defaults: { value: string; label: string }[] = [
      { value: 'pcs', label: 'Pieces (pcs)' },
      { value: 'meters', label: 'Meters (m)' },
      { value: 'rolls', label: 'Rolls (5m/10m)' },
      { value: 'sets', label: 'Sets' },
      { value: 'boxes', label: 'Boxes' },
    ];
    const map = new Map<string, { value: string; label: string }>();
    defaults.forEach(u => map.set(u.value.toLowerCase(), u));

    try {
      const docs = await this.fetchProfileDocs<{ id: string; value: string; label: string; createdAt: string }>('punit_');
      docs.forEach(d => {
        const val = (d?.value || '').trim();
        if (val && !map.has(val.toLowerCase())) {
          map.set(val.toLowerCase(), { value: val, label: (d.label || val).trim() });
        }
      });
    } catch {
      // ignore
    }

    if (this.cache.products) {
      this.cache.products.forEach(p => {
        const val = (p.unit || '').trim();
        if (val && !map.has(val.toLowerCase())) {
          map.set(val.toLowerCase(), { value: val, label: val });
        }
      });
    }
    return Array.from(map.values());
  }

  async addProductUnit(value: string, label?: string): Promise<{ value: string; label: string }[]> {
    this.ensureAuthenticated();
    const cleanVal = value.trim();
    if (!cleanVal) throw new Error('Unit name cannot be empty.');
    const cleanLabel = (label || cleanVal).trim();
    const slug = cleanVal.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const id = `punit_${slug || Date.now()}`;
    const doc = { id, value: cleanVal, label: cleanLabel, createdAt: new Date().toISOString() };
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .upsert(this.toProfileRow(id, cleanLabel, 'Product Unit', '', doc));
    if (error) {
      throw new Error(`Failed to save unit: ${error.message}`);
    }
    return this.getProductUnits();
  }

  async getExpenseCategories(): Promise<string[]> {
    this.ensureAuthenticated();
    const defaults = [
      'Showroom Rent',
      'Electricity & Utilities',
      'Staff Wages',
      'Logistics & Freight',
      'Marketing & Ads',
      'Display & Maintenance',
      'Tea & Refreshments',
      'Misc Store Supplies',
    ];
    const map = new Map<string, string>();
    defaults.forEach(c => map.set(c.toLowerCase(), c));

    try {
      const docs = await this.fetchProfileDocs<{ id: string; name: string; createdAt: string }>('ecat_');
      docs.forEach(d => {
        const clean = (d?.name || '').trim();
        if (clean && !map.has(clean.toLowerCase())) {
          map.set(clean.toLowerCase(), clean);
        }
      });
    } catch {
      // ignore
    }

    if (this.cache.expenses) {
      this.cache.expenses.forEach(ex => {
        const clean = (ex.category || '').trim();
        if (clean && !map.has(clean.toLowerCase())) {
          map.set(clean.toLowerCase(), clean);
        }
      });
    }
    return Array.from(map.values());
  }

  async addExpenseCategory(name: string): Promise<string[]> {
    this.ensureAuthenticated();
    const clean = name.trim();
    if (!clean) throw new Error('Expense category name cannot be empty.');
    const slug = clean.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const id = `ecat_${slug || Date.now()}`;
    const doc = { id, name: clean, createdAt: new Date().toISOString() };
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .upsert(this.toProfileRow(id, clean, 'Expense Category', '', doc));
    if (error) {
      throw new Error(`Failed to save expense category: ${error.message}`);
    }
    return this.getExpenseCategories();
  }

  async getStoreProfile(_forceRefresh = false): Promise<StoreProfile> {
    this.ensureAuthenticated();
    const supabase = getRequiredSupabase();
    try {
      const { data, error } = await supabase
        .from('store_profile')
        .select('id, name, tagline, gstin, phone, email, address')
        .eq('id', 'default')
        .maybeSingle();

      if (!error && data) {
        const profile: StoreProfile = {
          name: data.name || DEFAULT_STORE_PROFILE.name,
          tagline: data.tagline || DEFAULT_STORE_PROFILE.tagline,
          gstin: data.gstin || DEFAULT_STORE_PROFILE.gstin,
          phone: data.phone || DEFAULT_STORE_PROFILE.phone,
          email: data.email || DEFAULT_STORE_PROFILE.email,
          address: data.address || DEFAULT_STORE_PROFILE.address,
        };
        setCachedStoreProfile(profile);
        return profile;
      }
    } catch {
      // ignore network error and use cached
    }
    return getCachedStoreProfile();
  }

  async saveStoreProfile(profile: StoreProfile): Promise<StoreProfile> {
    this.ensureAdminRole('update showroom profile');
    const clean: StoreProfile = {
      name: profile.name.trim() || DEFAULT_STORE_PROFILE.name,
      tagline: profile.tagline.trim(),
      gstin: profile.gstin.trim().toUpperCase(),
      phone: profile.phone.trim(),
      email: profile.email.trim(),
      address: profile.address.trim(),
    };
    setCachedStoreProfile(clean);

    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('store_profile').upsert(
      {
        id: 'default',
        name: clean.name,
        tagline: clean.tagline,
        gstin: clean.gstin,
        phone: clean.phone,
        email: clean.email,
        address: clean.address,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
    if (error) {
      throw new Error(`Failed to save showroom profile to cloud database: ${error.message}`);
    }
    return clean;
  }

  async getGstSettings(): Promise<{ homeStateCode: string | null; hsnMap: Record<string, CategoryHsnConfig> }> {
    this.ensureAuthenticated();
    const supabase = getRequiredSupabase();
    try {
      const { data, error } = await supabase
        .from('store_profile')
        .select('address')
        .eq('id', 'cfg_gst_settings')
        .maybeSingle();

      if (!error && data?.address) {
        const parsed = JSON.parse(data.address) as {
          homeStateCode?: string | null;
          hsnMap?: Record<string, CategoryHsnConfig>;
        };
        const mergedHsn = { ...DEFAULT_CATEGORY_HSN, ...(parsed.hsnMap || {}) };
        saveCategoryHsnMap(mergedHsn);
        if (parsed.homeStateCode !== undefined) {
          saveHomeStateOverride(parsed.homeStateCode);
        }
        return { homeStateCode: parsed.homeStateCode ?? null, hsnMap: mergedHsn };
      }
    } catch {
      // ignore
    }
    return { homeStateCode: null, hsnMap: { ...DEFAULT_CATEGORY_HSN } };
  }

  async saveGstSettings(settings: {
    homeStateCode?: string | null;
    hsnMap?: Record<string, CategoryHsnConfig>;
  }): Promise<void> {
    this.ensureAdminRole('update GST configuration');
    const current = await this.getGstSettings();
    const next = {
      homeStateCode: settings.homeStateCode !== undefined ? settings.homeStateCode : current.homeStateCode,
      hsnMap: settings.hsnMap !== undefined ? settings.hsnMap : current.hsnMap,
    };
    saveCategoryHsnMap(next.hsnMap);
    saveHomeStateOverride(next.homeStateCode);

    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .upsert(this.toProfileRow('cfg_gst_settings', 'GST Configuration', 'HSN & Home State', '', next));
    if (error) {
      throw new Error(`Failed to save GST settings to cloud database: ${error.message}`);
    }
  }

  async getAppSettings(): Promise<AppDocumentSettings> {
    this.ensureAuthenticated();
    const supabase = getRequiredSupabase();
    try {
      const { data, error } = await supabase
        .from('store_profile')
        .select('address')
        .eq('id', 'cfg_app_settings')
        .maybeSingle();

      if (!error && data?.address) {
        const parsed = JSON.parse(data.address) as Partial<AppDocumentSettings>;
        const merged: AppDocumentSettings = {
          ...DEFAULT_APP_SETTINGS,
          ...parsed,
        };
        setCachedAppSettings(merged);
        return merged;
      }
    } catch {
      // ignore
    }
    return getCachedAppSettings();
  }

  async saveAppSettings(settings: Partial<AppDocumentSettings>): Promise<AppDocumentSettings> {
    this.ensureAdminRole('update app settings');
    const current = await this.getAppSettings();
    const next: AppDocumentSettings = {
      ...current,
      ...settings,
      adminTimeoutMinutes: Math.max(1, Math.round(settings.adminTimeoutMinutes ?? current.adminTimeoutMinutes)),
    };
    setCachedAppSettings(next);

    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .upsert(this.toProfileRow('cfg_app_settings', 'App & Document Settings', 'Timeout & Terms', '', next));
    if (error) {
      throw new Error(`Failed to save app settings to cloud database: ${error.message}`);
    }
    return next;
  }

  // ==========================================
  // WHATSAPP MESSAGE TEMPLATES
  // ==========================================
  async getWhatsAppTemplates(forceRefresh = false): Promise<WhatsAppTemplate[]> {
    this.ensureAuthenticated();
    if (!forceRefresh && this.cache.whatsappTemplates !== null) {
      return [...this.cache.whatsappTemplates];
    }
    const list = await this.fetchProfileDocs<WhatsAppTemplate>('wtpl_');
    this.cache.whatsappTemplates = list;
    return [...list];
  }

  async createWhatsAppTemplate(data: Omit<WhatsAppTemplate, 'id' | 'createdAt'>): Promise<WhatsAppTemplate> {
    this.ensureAuthenticated();
    const tpl: WhatsAppTemplate = {
      ...data,
      id: `wtpl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    if (this.cache.whatsappTemplates) {
      this.cache.whatsappTemplates = [tpl, ...this.cache.whatsappTemplates];
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .insert(this.toProfileRow(tpl.id, tpl.title, tpl.category, '', tpl));
    if (error) {
      if (this.cache.whatsappTemplates) {
        this.cache.whatsappTemplates = this.cache.whatsappTemplates.filter(t => t.id !== tpl.id);
      }
      throw new Error(`Failed to save WhatsApp template: ${error.message}`);
    }
    return tpl;
  }

  async deleteWhatsAppTemplate(id: string): Promise<void> {
    this.ensureAuthenticated();
    const prev = this.cache.whatsappTemplates;
    if (this.cache.whatsappTemplates) {
      this.cache.whatsappTemplates = this.cache.whatsappTemplates.filter(t => t.id !== id);
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('store_profile').delete().eq('id', id);
    if (error) {
      this.cache.whatsappTemplates = prev;
      throw new Error(`Failed to delete WhatsApp template: ${error.message}`);
    }
  }

  // ==========================================
  // STAFF MANAGEMENT, ATTENDANCE & SALARIES (Admin Only)
  // ==========================================
  async getStaffMembers(forceRefresh = false): Promise<StaffMember[]> {
    this.ensureAdminRole('view staff members');
    if (!forceRefresh && this.cache.staffMembers !== null) {
      return [...this.cache.staffMembers];
    }
    const list = await this.fetchProfileDocs<StaffMember>('staffm_');
    this.cache.staffMembers = list;
    return [...list];
  }

  async createStaffMember(data: Omit<StaffMember, 'id' | 'createdAt'>): Promise<StaffMember> {
    this.ensureAdminRole('add staff members');
    const member: StaffMember = {
      ...data,
      id: `staffm_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    if (this.cache.staffMembers) {
      this.cache.staffMembers = [member, ...this.cache.staffMembers];
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .insert(this.toProfileRow(member.id, member.name, member.role, member.phone || '', member));
    if (error) {
      if (this.cache.staffMembers) {
        this.cache.staffMembers = this.cache.staffMembers.filter(m => m.id !== member.id);
      }
      throw new Error(`Failed to save staff member: ${error.message}`);
    }
    return member;
  }

  async updateStaffMember(id: string, updates: Partial<StaffMember>): Promise<StaffMember> {
    this.ensureAdminRole('update staff members');
    const list = await this.getStaffMembers();
    const existing = list.find(m => m.id === id);
    if (!existing) throw new Error('Staff member not found');
    const updated: StaffMember = { ...existing, ...updates, id: existing.id };
    if (this.cache.staffMembers) {
      this.cache.staffMembers = this.cache.staffMembers.map(m => (m.id === id ? updated : m));
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .update(this.toProfileRow(updated.id, updated.name, updated.role, updated.phone || '', updated))
      .eq('id', id);
    if (error) {
      if (this.cache.staffMembers) {
        this.cache.staffMembers = this.cache.staffMembers.map(m => (m.id === id ? existing : m));
      }
      throw new Error(`Failed to update staff member: ${error.message}`);
    }
    return updated;
  }

  async deleteStaffMember(id: string): Promise<void> {
    this.ensureAdminRole('delete staff members');
    const deletedSt = this.cache.staffMembers?.find(m => m.id === id);
    const prev = this.cache.staffMembers;
    if (this.cache.staffMembers) {
      this.cache.staffMembers = this.cache.staffMembers.filter(m => m.id !== id);
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('store_profile').delete().eq('id', id);
    if (error) {
      this.cache.staffMembers = prev;
      throw new Error(`Failed to delete staff member: ${error.message}`);
    }
    auditService.logActivity(
      'DELETE',
      'Staff Member',
      deletedSt ? `${deletedSt.name} (${deletedSt.role})` : id
    );
  }

  async getStaffAttendance(forceRefresh = false): Promise<StaffAttendance[]> {
    this.ensureAdminRole('view staff attendance');
    if (!forceRefresh && this.cache.staffAttendance !== null) {
      return [...this.cache.staffAttendance];
    }
    const list = await this.fetchProfileDocs<StaffAttendance>('satt_');
    this.cache.staffAttendance = list;
    return [...list];
  }

  async upsertStaffAttendance(data: Omit<StaffAttendance, 'id' | 'createdAt'>): Promise<StaffAttendance> {
    this.ensureAdminRole('record staff attendance');
    const id = `satt_${data.staffId}_${data.date}`;
    const existingList = this.cache.staffAttendance || [];
    const existing = existingList.find(a => a.id === id);
    const record: StaffAttendance = {
      ...data,
      id,
      createdAt: existing?.createdAt || new Date().toISOString(),
    };
    if (this.cache.staffAttendance) {
      const hasIt = this.cache.staffAttendance.some(a => a.id === id);
      this.cache.staffAttendance = hasIt
        ? this.cache.staffAttendance.map(a => (a.id === id ? record : a))
        : [record, ...this.cache.staffAttendance];
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .upsert(this.toProfileRow(record.id, record.staffName, `${record.date} • ${record.status}`, '', record));
    if (error) {
      throw new Error(`Failed to save staff attendance: ${error.message}`);
    }
    return record;
  }

  async deleteStaffAttendance(id: string): Promise<void> {
    this.ensureAdminRole('delete staff attendance');
    const deletedAtt = this.cache.staffAttendance?.find(a => a.id === id);
    const prev = this.cache.staffAttendance;
    if (this.cache.staffAttendance) {
      this.cache.staffAttendance = this.cache.staffAttendance.filter(a => a.id !== id);
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('store_profile').delete().eq('id', id);
    if (error) {
      this.cache.staffAttendance = prev;
      throw new Error(`Failed to delete attendance record: ${error.message}`);
    }
    auditService.logActivity(
      'DELETE',
      'Staff Attendance',
      deletedAtt ? `${deletedAtt.staffName} (${deletedAtt.date})` : id
    );
  }

  async getStaffSalaries(forceRefresh = false): Promise<StaffSalaryPayment[]> {
    this.ensureAdminRole('view staff salaries');
    if (!forceRefresh && this.cache.staffSalaries !== null) {
      return [...this.cache.staffSalaries];
    }
    const list = await this.fetchProfileDocs<StaffSalaryPayment>('ssal_');
    this.cache.staffSalaries = list;
    return [...list];
  }

  async createStaffSalary(data: Omit<StaffSalaryPayment, 'id' | 'createdAt'>): Promise<StaffSalaryPayment> {
    this.ensureAdminRole('record staff salary payment');
    const item: StaffSalaryPayment = {
      ...data,
      id: `ssal_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString(),
    };
    if (this.cache.staffSalaries) {
      this.cache.staffSalaries = [item, ...this.cache.staffSalaries];
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .insert(this.toProfileRow(item.id, item.staffName, `${item.salaryMonth} • ${item.status}`, '', item));
    if (error) {
      if (this.cache.staffSalaries) {
        this.cache.staffSalaries = this.cache.staffSalaries.filter(s => s.id !== item.id);
      }
      throw new Error(`Failed to save salary payout: ${error.message}`);
    }
    return item;
  }

  async updateStaffSalary(id: string, updates: Partial<StaffSalaryPayment>): Promise<StaffSalaryPayment> {
    this.ensureAdminRole('update staff salary payment');
    const list = await this.getStaffSalaries();
    const existing = list.find(s => s.id === id);
    if (!existing) throw new Error('Salary record not found');
    const updated: StaffSalaryPayment = { ...existing, ...updates, id: existing.id };
    if (this.cache.staffSalaries) {
      this.cache.staffSalaries = this.cache.staffSalaries.map(s => (s.id === id ? updated : s));
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase
      .from('store_profile')
      .update(this.toProfileRow(updated.id, updated.staffName, `${updated.salaryMonth} • ${updated.status}`, '', updated))
      .eq('id', id);
    if (error) {
      if (this.cache.staffSalaries) {
        this.cache.staffSalaries = this.cache.staffSalaries.map(s => (s.id === id ? existing : s));
      }
      throw new Error(`Failed to update salary payout: ${error.message}`);
    }
    return updated;
  }

  async deleteStaffSalary(id: string): Promise<void> {
    this.ensureAdminRole('delete staff salary payment');
    const deletedSal = this.cache.staffSalaries?.find(s => s.id === id);
    const prev = this.cache.staffSalaries;
    if (this.cache.staffSalaries) {
      this.cache.staffSalaries = this.cache.staffSalaries.filter(s => s.id !== id);
    }
    const supabase = getRequiredSupabase();
    const { error } = await supabase.from('store_profile').delete().eq('id', id);
    if (error) {
      this.cache.staffSalaries = prev;
      throw new Error(`Failed to delete salary payout: ${error.message}`);
    }
    auditService.logActivity(
      'DELETE',
      'Staff Salary',
      deletedSal ? `${deletedSal.staffName} (${deletedSal.salaryMonth})` : id,
      deletedSal ? `Paid ₹${deletedSal.paidAmount.toLocaleString('en-IN')}` : undefined
    );
  }

  // ==========================================
  // DATABASE MAPPER HELPERS (CamelCase <-> Snake_Case)
  // ==========================================
  private mapProductFromDb(row: any): Product {
    const qty = row.stock_quantity ?? 0;
    const min = row.min_stock_threshold ?? 5;
    return {
      id: row.id,
      name: row.name,
      sku: row.sku,
      barcode: row.barcode || '',
      category: row.category || 'General',
      costPrice: Number(row.cost_price || 0),
      sellingPrice: Number(row.selling_price || 0),
      stockQuantity: qty,
      minStockLevel: min,
      unit: 'pcs',
      location: row.shelf_location || '',
      imageUrl: row.photo_url || '',
      isNonGst: row.color_temperature === 'NON_GST',
      status: qty <= 0 ? 'out_of_stock' : qty <= min ? 'low_stock' : 'in_stock',
      createdAt: row.created_at || new Date().toISOString(),
      updatedAt: row.updated_at || new Date().toISOString(),
    };
  }

  private mapProductToDb(p: Product): any {
    return {
      id: p.id,
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      category: p.category,
      cost_price: p.costPrice,
      selling_price: p.sellingPrice,
      stock_quantity: p.stockQuantity,
      min_stock_threshold: p.minStockLevel,
      shelf_location: p.location,
      photo_url: p.imageUrl,
      color_temperature: p.isNonGst ? 'NON_GST' : 'GST',
      status: 'ACTIVE',
      updated_at: new Date().toISOString(),
    };
  }

  private mapCustomerFromDb(row: any): Customer {
    return {
      id: row.id,
      name: row.name,
      phone: row.phone || '',
      email: row.email,
      address: row.address,
      gstin: row.gstin,
      totalPurchases: Number(row.total_purchases || 0),
      outstandingBalance: Number(row.outstanding_balance || 0),
      createdAt: row.created_at || new Date().toISOString(),
    };
  }

  private mapCustomerToDb(c: Customer): any {
    return {
      id: c.id,
      name: c.name,
      phone: c.phone,
      email: c.email,
      address: c.address,
      gstin: c.gstin,
      total_purchases: c.totalPurchases,
      outstanding_balance: c.outstandingBalance,
    };
  }

  private mapSupplierFromDb(row: any): Supplier {
    return {
      id: row.id,
      name: row.name,
      contactPerson: row.contact_person || '',
      phone: row.phone || '',
      email: row.email,
      address: row.address,
      gstin: row.gstin,
      balanceDue: Number(row.balance_due || 0),
      createdAt: row.created_at || new Date().toISOString(),
    };
  }

  private mapSupplierToDb(s: Supplier): any {
    return {
      id: s.id,
      name: s.name,
      contact_person: s.contactPerson,
      phone: s.phone,
      email: s.email,
      address: s.address,
      gstin: s.gstin,
      balance_due: s.balanceDue,
    };
  }

  private mapSaleFromDb(row: any): Sale {
    let cleanNotes = row.notes || '';
    let paidAmount = Number(row.total_amount || 0);
    let pendingAmount = 0;
    let cashAmount: number | undefined;
    let upiAmount: number | undefined;
    let customerAddress: string | undefined;
    let customerGstin: string | undefined;
    let taxMode: 'included' | 'added' | undefined;
    let taxRate = 18;
    let isNonGst = typeof row.invoice_number === 'string' && row.invoice_number.startsWith('NG-');
    let returnedAmount: number | undefined;

    if (row.notes && row.notes.includes('<!--PAYMENT_META:')) {
      try {
        const match = row.notes.match(/<!--PAYMENT_META:(.*?)-->/);
        if (match && match[1]) {
          const meta = JSON.parse(match[1]);
          if (meta.paidAmount !== undefined) paidAmount = Number(meta.paidAmount);
          if (meta.pendingAmount !== undefined) pendingAmount = Number(meta.pendingAmount);
          if (meta.cashAmount !== undefined) cashAmount = Number(meta.cashAmount);
          if (meta.upiAmount !== undefined) upiAmount = Number(meta.upiAmount);
          if (meta.customerAddress) customerAddress = meta.customerAddress;
          if (meta.customerGstin) customerGstin = meta.customerGstin;
          if (meta.taxMode) taxMode = meta.taxMode;
          if (meta.taxRate !== undefined) taxRate = Number(meta.taxRate);
          if (meta.isNonGst !== undefined) isNonGst = Boolean(meta.isNonGst);
          if (meta.returnedAmount !== undefined) returnedAmount = Number(meta.returnedAmount);
          cleanNotes = row.notes.replace(/<!--PAYMENT_META:.*?-->/, '').trim();
        }
      } catch (e) {
        console.warn('Failed to parse payment metadata from notes', e);
      }
    } else {
      if (row.payment_status === 'Pending') {
        paidAmount = 0;
        pendingAmount = Number(row.total_amount || 0);
      } else {
        paidAmount = Number(row.total_amount || 0);
        pendingAmount = 0;
      }
    }

    const subtotal = Number(row.subtotal || 0);
    const discountAmount = Number(row.discount || 0);
    const grandTotal = Number(row.total_amount || 0);
    const taxAmount = Number(row.tax_amount || 0);
    if (isNonGst) {
      taxRate = 0;
    }

    // If taxMode wasn't stored, deduce it: if grandTotal equals subtotal - discount, tax was included
    if (!taxMode && taxAmount > 0) {
      if (Math.abs(grandTotal - (subtotal - discountAmount)) < 0.05) {
        taxMode = 'included';
      } else {
        taxMode = 'added';
      }
    }

    return {
      id: row.id,
      invoiceNumber: row.invoice_number,
      customerId: row.customer_id,
      customerName: row.customer_name,
      customerAddress,
      customerGstin,
      items: Array.isArray(row.items) ? row.items : [],
      subtotal,
      taxRate,
      taxAmount,
      taxMode,
      isNonGst,
      discountAmount,
      grandTotal,
      returnedAmount,
      paidAmount,
      pendingAmount,
      cashAmount,
      upiAmount,
      paymentMethod: row.payment_method || 'UPI',
      paymentStatus: row.payment_status || 'Paid',
      notes: cleanNotes,
      createdAt: row.created_at || new Date().toISOString(),
    };
  }

  private mapSaleToDb(s: Sale): any {
    let finalNotes = s.notes || '';
    const paymentMeta: any = {};
    if (s.paidAmount !== undefined) paymentMeta.paidAmount = s.paidAmount;
    if (s.pendingAmount !== undefined) paymentMeta.pendingAmount = s.pendingAmount;
    if (s.cashAmount !== undefined) paymentMeta.cashAmount = s.cashAmount;
    if (s.upiAmount !== undefined) paymentMeta.upiAmount = s.upiAmount;
    if (s.customerAddress) paymentMeta.customerAddress = s.customerAddress;
    if (s.customerGstin) paymentMeta.customerGstin = s.customerGstin;
    if (s.taxMode) paymentMeta.taxMode = s.taxMode;
    if (s.taxRate !== undefined) paymentMeta.taxRate = s.taxRate;
    if (s.isNonGst !== undefined) paymentMeta.isNonGst = s.isNonGst;
    if (s.returnedAmount !== undefined && s.returnedAmount > 0) paymentMeta.returnedAmount = s.returnedAmount;

    if (Object.keys(paymentMeta).length > 0) {
      const metaTag = `<!--PAYMENT_META:${JSON.stringify(paymentMeta)}-->`;
      finalNotes = finalNotes ? `${finalNotes}\n${metaTag}` : metaTag;
    }

    return {
      id: s.id,
      invoice_number: s.invoiceNumber,
      customer_id: s.customerId || null,
      customer_name: s.customerName,
      subtotal: s.subtotal,
      discount: s.discountAmount,
      tax_amount: s.taxAmount,
      total_amount: s.grandTotal,
      payment_method: s.paymentMethod,
      payment_status: s.paymentStatus,
      items: s.items,
      notes: finalNotes,
      cashier_name: 'Counter Staff',
      created_at: s.createdAt,
    };
  }

  private mapPurchaseFromDb(row: any): Purchase {
    const rawNotes = row.notes || '';
    let cleanNotes = rawNotes;
    let supplierGstin: string | undefined;
    let supplierInvoiceNo: string | undefined;
    let supplierInvoiceDate: string | undefined;
    let subtotal: number | undefined;
    let taxMode: 'included' | 'added' | 'none' | undefined;
    let taxRate: number | undefined;
    let taxAmount: number | undefined;
    let itcEligible: boolean | undefined;
    let orderDate: string | undefined;

    const metaMatch = rawNotes.match(/<!--GST_META:(.*?)-->/s);
    if (metaMatch && metaMatch[1]) {
      try {
        const meta = JSON.parse(metaMatch[1]);
        if (meta.supplierGstin) supplierGstin = meta.supplierGstin;
        if (meta.supplierInvoiceNo) supplierInvoiceNo = meta.supplierInvoiceNo;
        if (meta.supplierInvoiceDate) supplierInvoiceDate = meta.supplierInvoiceDate;
        if (meta.subtotal !== undefined) subtotal = Number(meta.subtotal);
        if (meta.taxMode) taxMode = meta.taxMode;
        if (meta.taxRate !== undefined) taxRate = Number(meta.taxRate);
        if (meta.taxAmount !== undefined) taxAmount = Number(meta.taxAmount);
        if (meta.itcEligible !== undefined) itcEligible = Boolean(meta.itcEligible);
        if (meta.orderDate) orderDate = meta.orderDate;
      } catch {
        // ignore invalid metadata
      }
      cleanNotes = rawNotes.replace(/\n?<!--GST_META:.*?-->/s, '').trim();
    }

    return {
      id: row.id,
      poNumber: row.po_number,
      supplierId: row.supplier_id,
      supplierName: row.supplier_name,
      supplierGstin,
      supplierInvoiceNo,
      supplierInvoiceDate,
      items: Array.isArray(row.items) ? row.items : [],
      subtotal,
      taxMode,
      taxRate,
      taxAmount,
      itcEligible,
      totalAmount: Number(row.total_amount || 0),
      status: row.status === 'RECEIVED' ? 'Received' : row.status === 'CANCELLED' ? 'Cancelled' : 'Ordered',
      paymentStatus: row.payment_status || 'Pending',
      orderDate: orderDate || row.created_at,
      receivedDate: row.received_at,
      notes: cleanNotes,
      createdAt: row.created_at || new Date().toISOString(),
    };
  }

  private mapPurchaseToDb(p: Purchase): any {
    let finalNotes = p.notes || '';
    const gstMeta: Record<string, unknown> = {};
    if (p.supplierGstin) gstMeta.supplierGstin = p.supplierGstin;
    if (p.supplierInvoiceNo) gstMeta.supplierInvoiceNo = p.supplierInvoiceNo;
    if (p.supplierInvoiceDate) gstMeta.supplierInvoiceDate = p.supplierInvoiceDate;
    if (p.subtotal !== undefined) gstMeta.subtotal = p.subtotal;
    if (p.taxMode) gstMeta.taxMode = p.taxMode;
    if (p.taxRate !== undefined) gstMeta.taxRate = p.taxRate;
    if (p.taxAmount !== undefined) gstMeta.taxAmount = p.taxAmount;
    if (p.itcEligible !== undefined) gstMeta.itcEligible = p.itcEligible;
    if (p.orderDate) gstMeta.orderDate = p.orderDate;

    if (Object.keys(gstMeta).length > 0) {
      const metaTag = `<!--GST_META:${JSON.stringify(gstMeta)}-->`;
      finalNotes = finalNotes ? `${finalNotes}\n${metaTag}` : metaTag;
    }

    return {
      id: p.id,
      po_number: p.poNumber,
      supplier_id: p.supplierId,
      supplier_name: p.supplierName,
      items: p.items,
      total_amount: p.totalAmount,
      payment_status: p.paymentStatus,
      status: p.status === 'Received' ? 'RECEIVED' : p.status === 'Cancelled' ? 'CANCELLED' : 'ORDERED',
      received_at: p.receivedDate || null,
      notes: finalNotes,
    };
  }

  private mapExpenseFromDb(row: any): Expense {
    return {
      id: row.id,
      expenseNumber: row.expense_number,
      title: row.title,
      category: row.category as any,
      amount: Number(row.amount || 0),
      paymentMethod: row.payment_method || 'Cash',
      paidTo: '',
      date: row.date || row.created_at,
      notes: row.notes,
      createdAt: row.created_at || new Date().toISOString(),
    };
  }

  private mapExpenseToDb(e: Expense): any {
    return {
      id: e.id,
      expense_number: e.expenseNumber,
      title: e.title,
      category: e.category,
      amount: e.amount,
      payment_method: e.paymentMethod,
      date: e.date,
      notes: e.notes,
    };
  }

  private mapMovementFromDb(row: any): StockMovement {
    return {
      id: row.id,
      productId: row.product_id,
      productName: row.product_name,
      type: row.type,
      quantity: row.quantity_change,
      previousStock: row.previous_quantity,
      newStock: row.new_quantity,
      referenceType: 'Manual_Audit',
      referenceId: row.reference_id || '',
      reason: row.reason || '',
      date: row.created_at || new Date().toISOString(),
    };
  }

  private mapMovementToDb(m: StockMovement, sku: string = ''): any {
    return {
      id: m.id,
      product_id: m.productId,
      product_name: m.productName,
      product_sku: sku,
      type: m.type,
      quantity_change: m.quantity,
      previous_quantity: m.previousStock,
      new_quantity: m.newStock,
      reference_id: m.referenceId || null,
      reason: m.reason,
    };
  }

  private mapQuotationFromDb(row: any): Quotation | null {
    try {
      const payload = row.address ? JSON.parse(row.address) : {};
      return {
        id: row.id,
        quoteNumber: row.tagline || 'QTN-0000',
        customerId: payload.customerId,
        customerName: row.name || payload.customerName || 'Customer',
        customerPhone: row.phone || payload.customerPhone || undefined,
        customerEmail: row.email || payload.customerEmail || undefined,
        customerAddress: payload.customerAddress || undefined,
        customerGstin: payload.customerGstin || undefined,
        referenceTitle: payload.referenceTitle || undefined,
        items: Array.isArray(payload.items) ? payload.items : [],
        subtotal: Number(payload.subtotal || 0),
        discountAmount: Number(payload.discountAmount || 0),
        taxMode: payload.taxMode || 'included',
        taxRate: Number(payload.taxRate ?? 18),
        taxAmount: Number(payload.taxAmount || 0),
        grandTotal: Number(payload.grandTotal || 0),
        validUntil: payload.validUntil || new Date().toISOString().split('T')[0],
        status: payload.status || (row.gstin as any) || 'Draft',
        notes: payload.notes || undefined,
        createdAt: payload.createdAt || row.updated_at || new Date().toISOString(),
      };
    } catch (err) {
      console.warn('Skipping malformed quotation row:', row?.id, err);
      return null;
    }
  }

  private mapQuotationToDb(q: Quotation): any {
    const payload = {
      customerId: q.customerId,
      customerName: q.customerName,
      customerPhone: q.customerPhone,
      customerEmail: q.customerEmail,
      customerAddress: q.customerAddress,
      customerGstin: q.customerGstin,
      referenceTitle: q.referenceTitle,
      items: q.items,
      subtotal: q.subtotal,
      discountAmount: q.discountAmount,
      taxMode: q.taxMode,
      taxRate: q.taxRate,
      taxAmount: q.taxAmount,
      grandTotal: q.grandTotal,
      validUntil: q.validUntil,
      status: q.status,
      notes: q.notes,
      createdAt: q.createdAt,
    };

    return {
      id: q.id,
      name: q.customerName,
      tagline: q.quoteNumber,
      gstin: q.status,
      phone: q.customerPhone || '',
      email: q.customerEmail || '',
      address: JSON.stringify(payload),
      updated_at: new Date().toISOString(),
    };
  }
}

export const dataService: IDataService = new SupabaseDataServiceImpl();
