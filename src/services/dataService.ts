import { getRequiredSupabase } from './supabaseClient';
import { authService } from './authService';
import { rateLimiter } from './rateLimiter';
import type { 
  Product, 
  Customer, 
  Supplier, 
  Sale, 
  Purchase, 
  Expense, 
  StockMovement, 
  DashboardStats,
  Quotation 
} from '../types';

export type CacheEntity = 
  | 'products' 
  | 'customers' 
  | 'suppliers' 
  | 'sales' 
  | 'purchases' 
  | 'expenses' 
  | 'stockMovements'
  | 'quotations';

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
  adjustStock(productId: string, quantityChange: number, type: 'IN' | 'OUT' | 'ADJUSTMENT' | 'DAMAGE', reason: string): Promise<void>;

  // Stats & Stock Alerts
  getDashboardStats(): Promise<DashboardStats>;
  getStockAlertCounts(): Promise<{ low: number; out: number }>;

  // Quotations (Admin Only)
  getQuotations(forceRefresh?: boolean): Promise<Quotation[]>;
  createQuotation(quotation: Omit<Quotation, 'id' | 'createdAt' | 'quoteNumber'>): Promise<Quotation>;
  updateQuotation(id: string, updates: Partial<Quotation>): Promise<Quotation>;
  deleteQuotation(id: string): Promise<void>;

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

  // ==========================================
  // PRODUCTS (Live Supabase Cloud Database + In-Memory Cache)
  // ==========================================
  async getProducts(forceRefresh = false): Promise<Product[]> {
    this.ensureAuthenticated();

    if (!forceRefresh && this.cache.products !== null) {
      if (this.getActiveRole() === 'staff') {
        return this.cache.products.map(p => ({ ...p, costPrice: 0 }));
      }
      return [...this.cache.products];
    }

    const supabase = getRequiredSupabase();
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Supabase getProducts error:', error);
      throw new Error(`Failed to load products from cloud database: ${error.message}`);
    }

    const rawList = (data || []).map(p => this.mapProductFromDb(p));
    this.cache.products = rawList;

    if (this.getActiveRole() === 'staff') {
      return rawList.map(p => ({
        ...p,
        costPrice: 0,
      }));
    }

    return [...rawList];
  }

  async getProductById(id: string): Promise<Product | undefined> {
    this.ensureAuthenticated();

    if (this.cache.products !== null) {
      const found = this.cache.products.find(p => p.id === id);
      if (found) {
        return this.getActiveRole() === 'staff' ? { ...found, costPrice: 0 } : { ...found };
      }
    }

    const supabase = getRequiredSupabase();
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      console.error('Supabase getProductById error:', error);
      throw new Error(`Failed to load product from cloud database: ${error.message}`);
    }

    if (!data) return undefined;

    const prod = this.mapProductFromDb(data);
    if (this.cache.products && !this.cache.products.some(p => p.id === prod.id)) {
      this.cache.products = [prod, ...this.cache.products];
    }

    if (this.getActiveRole() === 'staff') {
      return { ...prod, costPrice: 0 };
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
    const existing = await this.getProductById(id);
    if (!existing) {
      throw new Error(`Product with ID ${id} not found in cloud database.`);
    }

    const updatedQty = updates.stockQuantity !== undefined ? updates.stockQuantity : existing.stockQuantity;
    const minStock = updates.minStockLevel !== undefined ? updates.minStockLevel : existing.minStockLevel;
    const status = updatedQty <= 0 ? 'out_of_stock' : updatedQty <= minStock ? 'low_stock' : 'in_stock';

    const updatedProduct: Product = {
      ...existing,
      ...updates,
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

    return updatedProduct;
  }

  async deleteProduct(id: string): Promise<void> {
    this.ensureAuthenticated();
    // Rate limit: max 15 deletions per 30 seconds
    rateLimiter.enforceLimit('delete_product_limit', 15, 30 * 1000, 'delete products');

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

  async getNextInvoiceNumber(isNonGst: boolean, date: Date = new Date()): Promise<string> {
    this.ensureAuthenticated();
    const validDate = isNaN(date.getTime()) ? new Date() : date;
    const prefix = isNonGst ? 'NG' : 'INV';
    const yyyy = validDate.getFullYear();
    const mm = String(validDate.getMonth() + 1).padStart(2, '0');
    const yearMonth = `${yyyy}${mm}`;
    const basePrefix = `${prefix}-${yearMonth}`;

    const supabase = getRequiredSupabase();
    const { data, error } = await supabase
      .from('sales')
      .select('invoice_number')
      .like('invoice_number', `${basePrefix}%`);

    if (error) {
      console.warn('Could not query existing invoice numbers for sequence:', error);
    }

    let maxSeq = 0;
    const pattern = new RegExp(`^${prefix}-${yearMonth}(\\d+)$`);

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

    return `${basePrefix}${String(maxSeq + 1).padStart(3, '0')}`;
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
        const seqMatch = sale.invoiceNumber.match(/^((?:INV|NG)-\d{6})(\d+)$/);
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

    // 2. Deduct Stock for sold items (aggregated by productId, bypassing manual single-item rate limit)
    const qtyByProduct = new Map<string, number>();
    for (const item of sale.items) {
      qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + item.quantity);
    }

    const appliedAdjustments: Array<{ productId: string; previousStock: number; newStock: number; movementId: string }> = [];
    const productEntries = Array.from(qtyByProduct.entries());
    const BATCH_SIZE = 5;

    try {
      for (let i = 0; i < productEntries.length; i += BATCH_SIZE) {
        const batch = productEntries.slice(i, i + BATCH_SIZE);
        const settled = await Promise.allSettled(
          batch.map(([productId, totalQty]) =>
            this.applyStockAdjustment(
              productId,
              -totalQty,
              'OUT',
              `Sold on Invoice #${invoiceNumber}`,
              sale.id
            )
          )
        );
        let firstRejection: unknown = null;
        for (const outcome of settled) {
          if (outcome.status === 'fulfilled' && outcome.value) {
            appliedAdjustments.push({
              productId: outcome.value.productId,
              previousStock: outcome.value.previousStock,
              newStock: outcome.value.newStock,
              movementId: outcome.value.movementId,
            });
          } else if (outcome.status === 'rejected' && !firstRejection) {
            firstRejection = outcome.reason;
          }
        }
        if (firstRejection) {
          throw firstRejection;
        }
      }
    } catch (stockErr) {
      // Roll back any partial stock deductions and delete the pending sale row so DB stays consistent
      for (const adj of appliedAdjustments) {
        try {
          await this.updateProduct(adj.productId, { stockQuantity: adj.previousStock });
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

    // 1. Adjust inventory differences if adjustStock is true and items were updated
    if (adjustStock && updates.items) {
      const oldItemMap = new Map<string, number>();
      (oldSale.items || []).forEach(i => {
        oldItemMap.set(i.productId, (oldItemMap.get(i.productId) || 0) + i.quantity);
      });

      const newItemMap = new Map<string, number>();
      (updatedSale.items || []).forEach(i => {
        newItemMap.set(i.productId, (newItemMap.get(i.productId) || 0) + i.quantity);
      });

      const allProductIds = new Set([...oldItemMap.keys(), ...newItemMap.keys()]);
      for (const prodId of allProductIds) {
        const oldQty = oldItemMap.get(prodId) || 0;
        const newQty = newItemMap.get(prodId) || 0;
        const diff = newQty - oldQty;
        if (diff > 0) {
          // Sold more: deduct from stock
          await this.applyStockAdjustment(
            prodId,
            -diff,
            'OUT',
            `Invoice #${updatedSale.invoiceNumber} updated (quantity increased by ${diff})`,
            updatedSale.id
          );
        } else if (diff < 0) {
          // Sold less: restore to stock
          await this.applyStockAdjustment(
            prodId,
            Math.abs(diff),
            'IN',
            `Invoice #${updatedSale.invoiceNumber} updated (quantity reduced by ${Math.abs(diff)})`,
            updatedSale.id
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
            sale.id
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
  }

  async clearAllSales(restoreInventory: boolean = false): Promise<number> {
    this.ensureAdminRole('clear all sales history');
    const sales = await this.getSales(true);
    const count = sales.length;
    if (count === 0) return 0;

    for (const sale of sales) {
      await this.deleteSale(sale.id, restoreInventory);
    }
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

    // Inward stock adjustment for received items in Supabase & cache
    for (const item of existing.items) {
      await this.applyStockAdjustment(
        item.productId,
        item.quantity,
        'IN',
        `Received via Purchase Order #${existing.poNumber}`,
        existing.id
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
            po.id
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
  }

  async clearAllPurchases(deductStock: boolean = false): Promise<number> {
    this.ensureAdminRole('clear all purchase orders');
    const pos = await this.getPurchases(true);
    const count = pos.length;
    if (count === 0) return 0;

    for (const po of pos) {
      await this.deletePurchase(po.id, deductStock);
    }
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
    reason: string
  ): Promise<void> {
    this.ensureAuthenticated();
    // Rate limit: max 30 manual stock adjustments per minute
    rateLimiter.enforceLimit('adjust_stock_limit', 30, 60 * 1000, 'perform stock adjustments');
    await this.applyStockAdjustment(productId, quantityChange, type, reason);
  }

  private async applyStockAdjustment(
    productId: string,
    quantityChange: number,
    type: 'IN' | 'OUT' | 'ADJUSTMENT' | 'DAMAGE',
    reason: string,
    referenceId: string = ''
  ): Promise<{ productId: string; previousStock: number; newStock: number; movementId: string } | null> {
    const product = await this.getProductById(productId);
    if (!product) return null;

    const previousStock = product.stockQuantity;
    const newStock = Math.max(0, previousStock + quantityChange);

    await this.updateProduct(productId, { stockQuantity: newStock });

    const movementId = `mvt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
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
      reason,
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

    return { productId, previousStock, newStock, movementId };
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
