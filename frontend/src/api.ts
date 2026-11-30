import type {
  GoldPrices, Invoice, VisionAnalysisResult, User, StaffUser, SubscriberShop,
  AuditReportData, ShopInfo, JewelryType, InventoryItem, InventorySummary,
  CapitalSummary, LivePrices, CustomerRecord, CashTransactionRecord,
  TrustItem, TrustSummary,
} from './types';

const API_BASE = import.meta.env.VITE_API_BASE || 'https://gold-backend-web-97a37e51.hosted.cumin.dev/api';

// ---------- Auth token ----------
export function getAuthToken(): string | null {
  try {
    const u = JSON.parse(localStorage.getItem('gold_user') || '{}');
    return u.token || null;
  } catch {
    return null;
  }
}

export function setAuthToken(token: string) {
  try {
    const u = JSON.parse(localStorage.getItem('gold_user') || '{}');
    if (u && typeof u === 'object' && Object.keys(u).length > 0) {
      u.token = token;
      localStorage.setItem('gold_user', JSON.stringify(u));
    }
  } catch {
    /* ignore */
  }
}

// كل طلبات السيرفر بتمر من هنا: بتضيف التوكن، ولو السيرفر رد 401 (الجلسة انتهت
// أو كلمة المرور اتغيرت) بنخرج المستخدم لشاشة الدخول.
async function apiFetch(url: string, init: RequestInit = {}, tokenOverride?: string): Promise<Response> {
  const token = tokenOverride || getAuthToken();
  const headers = new Headers(init.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 && !url.endsWith('/auth/login') && localStorage.getItem('gold_user')) {
    localStorage.removeItem('gold_user');
    window.location.reload();
  }
  return res;
}

export const defaultPrices: GoldPrices = {
  sell_24k: 4285,
  sell_21k: 3750,
  sell_18k: 3214,
  sell_14k: 2500,
  sell_pound: 30000,
  buy_24k: 4260,
  buy_21k: 3730,
  buy_18k: 3195,
  buy_14k: 2480,
  buy_pound: 29840,
};

export async function loginAPI(username: string, password: string): Promise<{ success: boolean; user?: User; error?: string }> {
  try {
    const res = await apiFetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (res.ok && data.success) {
      return { success: true, user: data.user };
    }
    return { success: false, error: data.detail || 'بيانات الدخول غير صحيحة' };
  } catch (e) {
    console.warn('Backend login offline:', e);
    return { success: false, error: 'تعذر الاتصال بالسيرفر، تأكد من الإنترنت وحاول مرة أخرى' };
  }
}

// ---------- زراير الأصناف السريعة في شاشة البيع ----------
export interface QuickItem {
  label: string;
  item_name: string;
  karat: number;
}

export async function fetchQuickItems(): Promise<QuickItem[] | null> {
  try {
    const res = await apiFetch(`${API_BASE}/shop/quick-items`);
    if (res.ok) return (await res.json()).items;
  } catch (e) {
    console.warn('quick items offline:', e);
  }
  return null;
}

export async function saveQuickItems(items: QuickItem[]): Promise<{ ok: boolean; items?: QuickItem[]; error?: string }> {
  try {
    const res = await apiFetch(`${API_BASE}/shop/quick-items`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) return { ok: false, error: await readError(res, 'تعذر حفظ الزراير') };
    return { ok: true, items: (await res.json()).items };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بالسيرفر' };
  }
}

export async function fetchShopInfo(shopId?: number): Promise<ShopInfo> {
  const targetId = shopId || (() => {
    try {
      const u = JSON.parse(localStorage.getItem('gold_user') || '{}');
      return u.shop_id || 1;
    } catch { return 1; }
  })();

  try {
    const res = await apiFetch(`${API_BASE}/shop?shop_id=${targetId}`);
    if (res.ok) {
      const data = await res.json();
      localStorage.setItem(`gold_shop_info_${targetId}`, JSON.stringify(data));
      localStorage.setItem('gold_shop_info', JSON.stringify(data));
      return data;
    }
  } catch (e) {
    console.warn('Backend fetchShopInfo offline:', e);
  }

  const saved = localStorage.getItem(`gold_shop_info_${targetId}`) || localStorage.getItem('gold_shop_info');
  if (saved) return JSON.parse(saved);

  let fallbackName = 'محل الذهب والمجوهرات';
  let fallbackOwner = 'صاحب المحل';
  try {
    const u = JSON.parse(localStorage.getItem('gold_user') || '{}');
    if (u.shop_name) fallbackName = u.shop_name;
    if (u.name) fallbackOwner = u.name.replace(/\s*\(.*?\)/, '');
  } catch {}

  return {
    id: targetId,
    name: fallbackName,
    owner_name: fallbackOwner,
    phone: '',
    address: 'شارع الصاغة، مصر',
    commercial_record: '—',
    tax_number: '—',
    subscription_plan: 'الباقة الماسية (سنوي)',
    is_active: true,
  };
}

export async function updateShopInfoAPI(shopData: {
  id?: number;
  name: string;
  owner_name: string;
  phone: string;
  address: string;
  commercial_record: string;
  tax_number: string;
}): Promise<boolean> {
  const targetId = shopData.id || 1;
  localStorage.setItem(`gold_shop_info_${targetId}`, JSON.stringify(shopData));
  localStorage.setItem('gold_shop_info', JSON.stringify(shopData));
  try {
    const res = await apiFetch(`${API_BASE}/shop?shop_id=${targetId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...shopData, id: targetId, shop_id: targetId }),
    });
    return res.ok;
  } catch (e) {
    console.warn('Backend updateShopInfo offline:', e);
    return true;
  }
}

export async function changeUserPasswordAPI(
  userId: number,
  newPassword: string,
  tokenOverride?: string,
): Promise<{ ok: boolean; token?: string; error?: string }> {
  try {
    const res = await apiFetch(`${API_BASE}/user/password`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: userId, new_password: newPassword }),
    }, tokenOverride);
    if (!res.ok) {
      return { ok: false, error: await readError(res, 'تعذر تغيير كلمة المرور') };
    }
    const data = await res.json();
    if (data.token && !tokenOverride) setAuthToken(data.token);
    return { ok: true, token: data.token };
  } catch (e) {
    console.warn('Backend changePassword offline:', e);
    return { ok: false, error: 'تعذر الاتصال بالسيرفر' };
  }
}

export async function fetchGoldPrices(): Promise<GoldPrices> {
  try {
    const res = await apiFetch(`${API_BASE}/prices`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Backend not responding, using stored prices:', e);
  }
  const saved = localStorage.getItem('gold_prices');
  return saved ? JSON.parse(saved) : defaultPrices;
}

export async function saveGoldPrices(prices: GoldPrices): Promise<GoldPrices> {
  localStorage.setItem('gold_prices', JSON.stringify(prices));
  try {
    const res = await apiFetch(`${API_BASE}/prices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(prices),
    });
    if (res.ok) {
      const data = await res.json();
      return data.prices;
    }
  } catch (e) {
    console.warn('Backend not responding, saved locally:', e);
  }
  return prices;
}

// لا نحفظ الفاتورة محلياً في المتصفح: لو السيرفر لم يسجلها نرمي خطأ واضح
// حتى لا تُطبع فاتورة غير مسجلة في قاعدة البيانات ولا مخصومة من المخزن.
export async function createInvoiceAPI(invoiceData: any): Promise<Invoice> {
  let res: Response;
  try {
    res = await apiFetch(`${API_BASE}/invoices`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(invoiceData),
    });
  } catch (e) {
    console.warn('Backend not responding, invoice NOT saved:', e);
    throw new Error('تعذر الاتصال بالسيرفر — لم يتم حفظ الفاتورة. تأكد من الإنترنت وحاول مرة أخرى.');
  }

  if (!res.ok) {
    throw new Error(await readError(res, 'السيرفر رفض حفظ الفاتورة — لم يتم حفظها. حاول مرة أخرى.'));
  }

  const data = await res.json();
  return {
    ...invoiceData,
    ...data,
    items: (data.items && data.items.length > 0) ? data.items : (invoiceData.items || []),
    customer_phone: data.customer_phone || invoiceData.customer_phone,
    customer_national_id: data.customer_national_id || invoiceData.customer_national_id,
  };
}

export async function fetchInvoices(params?: { limit?: number; invoice_type?: string; q?: string }): Promise<Invoice[]> {
  try {
    const search = new URLSearchParams();
    if (params?.limit) search.set('limit', String(params.limit));
    if (params?.invoice_type && params.invoice_type !== 'all') search.set('invoice_type', params.invoice_type);
    if (params?.q) search.set('q', params.q);

    const queryStr = search.toString();
    const res = await apiFetch(`${API_BASE}/invoices${queryStr ? `?${queryStr}` : ''}`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Backend not responding, loading local invoices:', e);
  }
  return JSON.parse(localStorage.getItem('gold_invoices') || '[]');
}

export async function deleteInvoiceAPI(invoiceId: number): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await apiFetch(`${API_BASE}/invoices/${invoiceId}`, { method: 'DELETE' });
    if (res.ok) {
      // Also update local storage if present
      const stored: Invoice[] = JSON.parse(localStorage.getItem('gold_invoices') || '[]');
      const filtered = stored.filter(i => i.id !== invoiceId);
      localStorage.setItem('gold_invoices', JSON.stringify(filtered));
      return { ok: true };
    }
    return { ok: false, error: await readError(res, 'تعذر حذف الفاتورة') };
  } catch (e) {
    console.warn('Error deleting invoice:', e);
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function fetchAuditReportAPI(
  period: string = 'day',
  startDate?: string,
  endDate?: string
): Promise<AuditReportData | null> {
  try {
    let url = `${API_BASE}/reports/audit?period=${period}`;
    if (startDate && endDate) {
      url += `&start_date=${encodeURIComponent(startDate)}&end_date=${encodeURIComponent(endDate)}`;
    }
    const res = await apiFetch(url);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Backend audit API offline:', e);
  }
  return null;
}

export async function fetchStaffUsers(): Promise<StaffUser[]> {
  try {
    const res = await apiFetch(`${API_BASE}/users`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Backend fetchStaffUsers offline:', e);
  }
  return [
    { id: 2, name: 'أ/ وليد المقدم (صاحب المحل)', username: 'admin', role: 'shop_admin', is_active: true, created_at: new Date().toISOString() },
    { id: 3, name: 'محمود المصري (مساعد كاشير)', username: 'cashier', role: 'cashier', pin_code: '2222', is_active: true, created_at: new Date().toISOString() },
  ];
}

export async function createStaffUser(data: { name: string; username: string; password: string; role: string; pin_code?: string }): Promise<boolean> {
  try {
    const res = await apiFetch(`${API_BASE}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.ok;
  } catch (e) {
    console.warn('Error creating staff user:', e);
    return false;
  }
}

export async function deleteStaffUser(userId: number): Promise<boolean> {
  try {
    const res = await apiFetch(`${API_BASE}/users/${userId}`, { method: 'DELETE' });
    return res.ok;
  } catch (e) {
    console.warn('Error deleting staff user:', e);
    return false;
  }
}

// لو التحميل فشل نرمي خطأ واضح بدل ما نعرض محلات وهمية بأرقام مش حقيقية
export async function fetchSubscriberShops(): Promise<SubscriberShop[]> {
  let res: Response;
  try {
    res = await apiFetch(`${API_BASE}/admin/shops`);
  } catch (e) {
    console.warn('Backend fetchSubscriberShops offline:', e);
    throw new Error('تعذر الاتصال بالسيرفر. تأكد من الإنترنت وحاول تاني');
  }
  if (!res.ok) {
    throw new Error(await readError(res, 'تعذر تحميل بيانات المحلات'));
  }
  return await res.json();
}

export async function adminUpdateShopAPI(shopId: number, data: {
  name: string;
  owner_name: string;
  phone: string;
  address: string;
  subscription_plan: string;
  is_active: boolean;
  owner_new_password?: string;
}): Promise<boolean> {
  try {
    const res = await apiFetch(`${API_BASE}/admin/shops/${shopId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.ok;
  } catch (e) {
    console.warn('Backend adminUpdateShopAPI offline:', e);
    return true;
  }
}

export async function adminCreateShopAPI(data: {
  name: string;
  owner_name: string;
  phone: string;
  address: string;
  subscription_plan: string;
  admin_username: string;
  admin_password: string;
}): Promise<boolean> {
  try {
    const res = await apiFetch(`${API_BASE}/admin/shops`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.ok;
  } catch (e) {
    console.warn('Backend adminCreateShopAPI offline:', e);
    return false;
  }
}

// ---------- Inventory / Capital / Customers ----------
async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const data = await res.json();
    return data.detail || data.message || fallback;
  } catch {
    return fallback;
  }
}

export async function fetchJewelryTypes(): Promise<JewelryType[]> {
  try {
    const res = await apiFetch(`${API_BASE}/jewelry-types`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Backend jewelry types offline:', e);
  }
  return [];
}

export async function createJewelryType(name: string): Promise<{ ok: boolean; error?: string; type?: JewelryType }> {
  try {
    const res = await apiFetch(`${API_BASE}/jewelry-types`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    if (res.ok) {
      const data = await res.json();
      return { ok: true, type: data.type };
    }
    return { ok: false, error: await readError(res, 'تعذر إضافة النوع') };
  } catch (e) {
    console.warn('Error creating jewelry type:', e);
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function deleteJewelryType(id: number): Promise<boolean> {
  try {
    const res = await apiFetch(`${API_BASE}/jewelry-types/${id}`, { method: 'DELETE' });
    return res.ok;
  } catch (e) {
    console.warn('Error deleting jewelry type:', e);
    return false;
  }
}

export async function fetchInventory(params: {
  section?: 'new' | 'scrap' | 'all';
  status?: 'in_stock' | 'sold' | 'all';
  typeId?: number;
  q?: string;
} = {}): Promise<InventoryItem[]> {
  const search = new URLSearchParams();
  if (params.section) search.set('section', params.section);
  if (params.status) search.set('status', params.status);
  if (params.typeId) search.set('type_id', String(params.typeId));
  if (params.q) search.set('q', params.q);
  try {
    const res = await apiFetch(`${API_BASE}/inventory?${search.toString()}`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Backend inventory offline:', e);
  }
  return [];
}

export async function addInventoryItem(data: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await apiFetch(`${API_BASE}/inventory`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (res.ok) return { ok: true };
    return { ok: false, error: await readError(res, 'تعذر إضافة القطعة') };
  } catch (e) {
    console.warn('Error adding inventory item:', e);
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function updateInventoryItem(id: number, data: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await apiFetch(`${API_BASE}/inventory/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (res.ok) return { ok: true };
    return { ok: false, error: await readError(res, 'تعذر تحديث القطعة') };
  } catch (e) {
    console.warn('Error updating inventory item:', e);
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function deleteInventoryItem(id: number): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await apiFetch(`${API_BASE}/inventory/${id}`, { method: 'DELETE' });
    if (res.ok) return { ok: true };
    return { ok: false, error: await readError(res, 'تعذر حذف القطعة') };
  } catch (e) {
    console.warn('Error deleting inventory item:', e);
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function resetInventoryAPI(scope: 'in_stock' | 'all' = 'all'): Promise<{ ok: boolean; deleted_count?: number; message?: string; error?: string }> {
  try {
    let shopId = 1;
    try {
      const u = JSON.parse(localStorage.getItem('gold_user') || '{}');
      if (u.shop_id) shopId = u.shop_id;
    } catch {}
    const res = await apiFetch(`${API_BASE}/inventory/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope, shop_id: shopId }),
    });
    if (res.ok) {
      const data = await res.json();
      return { ok: true, deleted_count: data.deleted_count, message: data.message };
    }
    return { ok: false, error: await readError(res, 'تعذر تصفير المخزن والنقدية') };
  } catch (e) {
    console.warn('Error resetting inventory:', e);
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function fetchInventorySummary(): Promise<InventorySummary | null> {
  try {
    const res = await apiFetch(`${API_BASE}/inventory/summary`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Backend inventory summary offline:', e);
  }
  return null;
}

export async function fetchCapital(): Promise<CapitalSummary | null> {
  try {
    const res = await apiFetch(`${API_BASE}/capital`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Backend capital offline:', e);
  }
  return null;
}

export async function updateOpeningCash(openingCash: number): Promise<boolean> {
  try {
    const res = await apiFetch(`${API_BASE}/shop/opening-cash`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ opening_cash: openingCash }),
    });
    return res.ok;
  } catch (e) {
    console.warn('Error updating opening cash:', e);
    return false;
  }
}

export async function fetchCashTransactions(): Promise<CashTransactionRecord[]> {
  try {
    const res = await apiFetch(`${API_BASE}/cash/transactions`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Backend cash transactions offline:', e);
  }
  return [];
}

export async function addCashTransaction(data: {
  direction: 'in' | 'out';
  amount: number;
  note?: string;
  category?: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await apiFetch(`${API_BASE}/cash/transactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (res.ok) return { ok: true };
    return { ok: false, error: await readError(res, 'تعذر تسجيل الحركة') };
  } catch (e) {
    console.warn('Error adding cash transaction:', e);
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function fetchLivePrices(): Promise<{ ok: boolean; data?: LivePrices; error?: string }> {
  try {
    const res = await apiFetch(`${API_BASE}/prices/live`);
    if (res.ok) return { ok: true, data: await res.json() };
    return { ok: false, error: await readError(res, 'تعذر جلب الأسعار اللحظية') };
  } catch (e) {
    console.warn('Error fetching live prices:', e);
    return { ok: false, error: 'تعذر الاتصال بمصدر الأسعار' };
  }
}

export async function fetchCustomers(q?: string): Promise<CustomerRecord[]> {
  try {
    const suffix = q ? `?q=${encodeURIComponent(q)}` : '';
    const res = await apiFetch(`${API_BASE}/customers${suffix}`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Backend customers offline:', e);
  }
  return [];
}

export async function saveCustomer(data: {
  name: string;
  phone?: string;
  national_id?: string;
  address?: string;
}): Promise<{ ok: boolean; error?: string; customer?: CustomerRecord }> {
  try {
    const res = await apiFetch(`${API_BASE}/customers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (res.ok) {
      const result = await res.json();
      return { ok: true, customer: result.customer };
    }
    return { ok: false, error: await readError(res, 'تعذر حفظ العميل') };
  } catch (e) {
    console.warn('Error saving customer:', e);
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function payInvoiceAPI(invoiceId: number, amount: number): Promise<{ ok: boolean; error?: string; paid_amount?: number; remaining_amount?: number }> {
  try {
    const res = await apiFetch(`${API_BASE}/invoices/${invoiceId}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount }),
    });
    if (res.ok) return { ok: true, ...(await res.json()) };
    return { ok: false, error: await readError(res, 'تعذر تسجيل الدفعة') };
  } catch (e) {
    console.warn('Error collecting payment:', e);
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

function getCurrentShopId(): number {
  try {
    const u = JSON.parse(localStorage.getItem('gold_user') || '{}');
    return u.shop_id || 1;
  } catch {
    return 1;
  }
}

export async function fetchTrusts(trustType?: 'gold' | 'cash', status?: string): Promise<TrustItem[]> {
  try {
    const shopId = getCurrentShopId();
    let url = `${API_BASE}/trusts?shop_id=${shopId}`;
    if (trustType) url += `&trust_type=${trustType}`;
    if (status) url += `&status=${status}`;
    const res = await apiFetch(url);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Error fetching trusts:', e);
  }
  return [];
}

export async function fetchTrustsSummary(): Promise<TrustSummary> {
  const defaultSummary: TrustSummary = {
    active_gold_count: 0,
    total_gold_weight: 0,
    gold_by_karat: {},
    active_cash_count: 0,
    total_cash_amount: 0,
  };
  try {
    const shopId = getCurrentShopId();
    const res = await apiFetch(`${API_BASE}/trusts/summary?shop_id=${shopId}`);
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Error fetching trusts summary:', e);
  }
  return defaultSummary;
}

export async function createTrustAPI(data: Partial<TrustItem>): Promise<{ ok: boolean; data?: TrustItem; error?: string }> {
  try {
    const shopId = getCurrentShopId();
    const res = await apiFetch(`${API_BASE}/trusts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...data, shop_id: shopId }),
    });
    if (res.ok) {
      const item = await res.json();
      return { ok: true, data: item };
    }
    return { ok: false, error: await readError(res, 'تعذر تسجيل الأمانة') };
  } catch (e) {
    console.warn('Error creating trust item:', e);
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function updateTrustStatusAPI(
  itemId: number,
  status: 'held' | 'returned' | 'settled',
  notes?: string,
  settledNotes?: string
): Promise<{ ok: boolean; data?: TrustItem; error?: string }> {
  try {
    const res = await apiFetch(`${API_BASE}/trusts/${itemId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, notes, settled_notes: settledNotes }),
    });
    if (res.ok) {
      const item = await res.json();
      return { ok: true, data: item };
    }
    return { ok: false, error: await readError(res, 'تعذر تحديث حالة الأمانة') };
  } catch (e) {
    console.warn('Error updating trust status:', e);
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function deleteTrustAPI(itemId: number): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await apiFetch(`${API_BASE}/trusts/${itemId}`, {
      method: 'DELETE',
    });
    if (res.ok) return { ok: true };
    return { ok: false, error: await readError(res, 'تعذر حذف سجل الأمانة') };
  } catch (e) {
    console.warn('Error deleting trust item:', e);
    return { ok: false, error: 'تعذر الاتصال بالخادم' };
  }
}

export async function analyzeImageAPI(file: File, apiKey?: string): Promise<{ success: boolean; data?: VisionAnalysisResult; error?: string }> {
  try {
    const formData = new FormData();
    formData.append('file', file);
    if (apiKey) formData.append('api_key', apiKey);

    const res = await apiFetch(`${API_BASE}/vision/analyze`, {
      method: 'POST',
      body: formData,
    });
    if (res.ok) return await res.json();
  } catch (e) {
    console.warn('Backend vision failed or offline:', e);
  }
  return {
    success: false,
    error: 'تعذر الاتصال بخادم الذكاء الاصطناعي، يرجى التأكد من تشغيل الـ Backend وإدخال مفتاح Gemini API'
  };
}
