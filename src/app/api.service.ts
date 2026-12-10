import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable, tap } from 'rxjs';

export interface ApiUser {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  roles: string[];
}

export interface ApiRole {
  id: number;
  label: string;
}

export interface UserPayload {
  email: string;
  firstName: string;
  lastName: string;
  roleIds: number[];
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  user: ApiUser;
}

export interface ApiDashboard {
  aggregatedStocks: {
    totalProductsCount: number;
    totalNecKg: number;
    totalEstimatedValueEur: number;
  };
  safetyMetrics: {
    depotsNearSaturationCount: number;
    expiredProductsCount: number;
    underThresholdCount: number;
  };
  recentActivity: { movementsLast24h: number };
}

export interface ApiProduct {
  id: number;
  reference: string;
  name: string;
  visibilityState?: boolean | null;
  euClassification?: string | null;
  approvalNumber?: number | null;
  sellable?: string | null;
  caliberMm?: number | null;
  sellPrice?: number | null;
  expirationDate?: string | null;
  necGrams?: number | null;
  weightKg?: number | null;
  duration?: number | null;
  family?: { id: number; nom: string } | null;
  brand?: { id: number; nom: string } | null;
  effects?: ApiReference[];
  colors?: ApiReference[];
  images?: ApiProductImage[];
  videoUrl?: string | null;
  quantityInStock: number;
  stocks: { warehouseId: number; warehouseName: string; quantity: number; lowThreshold?: number | null }[];
}

export interface ApiProductImage {
  id: number;
  url: string;
}

export interface ApiProductImportResult {
  totalProcessed: number;
  successCount: number;
  errorCount: number;
  errors: string[];
}

export interface ApiConsumable {
  id: number;
  reference: string;
  name: string;
  category?: string | null;
  unitOfMeasurement?: string | null;
}

export interface ApiMaterial {
  id: number;
  serialNumber: string;
  name: string;
  category?: string | null;
}

export interface ProductPayload {
  reference: string;
  name: string;
  euClassification: string;
  familyId: number;
  brandId: number | null;
  duration: number;
  caliberMm: number;
  approvalNumber: number;
  weightKg: number;
  necGrams: number;
  sellPrice: number;
  expirationDate: string | null;
  visibilityState: boolean;
  effectIds: number[];
  colorIds: number[];
}

export interface ApiStock {
  articleId: number;
  warehouseId: number;
  product: { id: number; reference: string; name: string; necGrams?: number | null };
  warehouse: { id: number; name: string };
  quantityAvailable: number;
  lowThreshold?: number | null;
  totalNecGrams: number;
  isUnderAlertThreshold: boolean;
}

export interface ApiWarehouse {
  id: number;
  name: string;
  address: string;
  maxCapacity?: number | null;
  lowThreshold?: number | null;
  currentWeightKg: number;
  fillRatePercent?: number | null;
  isNearCapacity: boolean;
  isOverCapacity: boolean;
}

export interface ApiAlert {
  articleId: number;
  warehouseId: number;
  type: string;
  severity: string;
  title: string;
  message: string;
}

export interface ApiInventoryLine {
  productId: number;
  articleId: number;
  productReference: string;
  productName: string;
  theoreticalQuantity: number;
  countedQuantity: number;
  discrepancy: number;
}

export interface ApiInventory {
  id: number;
  warehouseId: number;
  userId: number;
  date?: string | null;
  lines: ApiInventoryLine[];
}

export interface ApiMovement {
  id: number;
  type: string;
  quantity: number;
  productId: number;
  articleId: number;
  sourceWarehouseId?: number | null;
  targetWarehouseId: number;
  performedByUserId: number;
  executedAt?: string | null;
}

export interface ApiSupplier {
  id: number;
  nom: string;
}

export interface ApiReference {
  id: number;
  nom: string;
}

export interface ApiPurchaseOrderLine {
  articleId: number;
  reference: string;
  name: string;
  quantity: number;
  historyPrice?: number | null;
}

export interface ApiPurchaseOrder {
  id: number;
  date?: string | null;
  label?: string | null;
  supplierId: number;
  supplierName: string;
  lines: ApiPurchaseOrderLine[];
}

// Centralise les échanges avec l'API et l'ajout du jeton de connexion.
@Injectable({ providedIn: 'root' })
export class PyroApiService {
  private readonly baseUrl = '/api';
  private readonly tokenKey = 'pyro-fetes-access-token';
  private readonly userKey = 'pyro-fetes-user';

  constructor(private readonly http: HttpClient) {}

  get isAuthenticated(): boolean {
    return this.readStorage(this.tokenKey) !== null;
  }

  get currentUser(): ApiUser | null {
    const storedUser = this.readStorage(this.userKey);
    if (!storedUser) return null;
    try {
      return JSON.parse(storedUser) as ApiUser;
    } catch {
      return null;
    }
  }

  // La réponse de connexion contient le jeton et le compte à conserver pour les prochains appels.
  login(email: string, password: string): Observable<ApiUser> {
    return this.http.post<AuthResponse>(`${this.baseUrl}/auth/login`, { email, password }).pipe(
      tap((response) => {
        this.writeStorage(this.tokenKey, response.accessToken);
        this.writeStorage(this.userKey, JSON.stringify(response.user));
      }),
      map((response) => response.user),
    );
  }

  logout(): void {
    this.removeStorage(this.tokenKey);
    this.removeStorage(this.userKey);
  }

  users(): Observable<ApiUser[]> {
    return this.http.get<ApiUser[]>(`${this.baseUrl}/users`, { headers: this.authHeaders() });
  }

  roles(): Observable<ApiRole[]> {
    return this.http.get<ApiRole[]>(`${this.baseUrl}/roles`, { headers: this.authHeaders() });
  }

  createUser(user: UserPayload & { password: string }): Observable<ApiUser> {
    return this.http.post<ApiUser>(`${this.baseUrl}/users`, user, { headers: this.authHeaders() });
  }

  updateUser(id: number, user: UserPayload): Observable<ApiUser> {
    return this.http.put<ApiUser>(`${this.baseUrl}/users/${id}`, { dto: user }, { headers: this.authHeaders() });
  }

  deleteUser(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/users/${id}`, { headers: this.authHeaders() });
  }

  dashboard(): Observable<ApiDashboard> {
    return this.http.get<ApiDashboard>(`${this.baseUrl}/dashboard`, { headers: this.authHeaders() });
  }

  products(): Observable<ApiProduct[]> {
    return this.http.get<ApiProduct[]>(`${this.baseUrl}/products`, { headers: this.authHeaders() });
  }

  stocks(): Observable<ApiStock[]> {
    return this.http.get<ApiStock[]>(`${this.baseUrl}/stocks`, { headers: this.authHeaders() });
  }

  warehouses(): Observable<ApiWarehouse[]> {
    return this.http.get<ApiWarehouse[]>(`${this.baseUrl}/warehouses`, { headers: this.authHeaders() });
  }

  alerts(): Observable<ApiAlert[]> {
    return this.http.get<ApiAlert[]>(`${this.baseUrl}/alerts`, { headers: this.authHeaders() });
  }

  movements(): Observable<ApiMovement[]> {
    return this.http.get<ApiMovement[]>(`${this.baseUrl}/stock-movements`, { headers: this.authHeaders() });
  }

  inventories(): Observable<ApiInventory[]> {
    return this.http.get<ApiInventory[]>(`${this.baseUrl}/inventories`, { headers: this.authHeaders() });
  }

  createInventory(warehouseId: number): Observable<ApiInventory> {
    return this.http.post<ApiInventory>(`${this.baseUrl}/inventories`, { warehouseId }, { headers: this.authHeaders() });
  }

  addInventoryLine(inventoryId: number, countedQuantity: number, item: { productId?: number; articleId?: number }): Observable<ApiInventoryLine> {
    // L'API attend les données de la ligne dans une propriété "dto".
    return this.http.post<ApiInventoryLine>(`${this.baseUrl}/inventories/${inventoryId}/lines`, {
      dto: {
        ...item,
        countedQuantity,
      },
    }, { headers: this.authHeaders() });
  }

  completeInventory(inventoryId: number): Observable<ApiInventory> {
    return this.http.post<ApiInventory>(`${this.baseUrl}/inventories/${inventoryId}/complete`, {}, { headers: this.authHeaders() });
  }

  suppliers(): Observable<ApiSupplier[]> {
    return this.http.get<ApiSupplier[]>(`${this.baseUrl}/suppliers`, { headers: this.authHeaders() });
  }

  purchaseOrders(): Observable<ApiPurchaseOrder[]> {
    return this.http.get<ApiPurchaseOrder[]>(`${this.baseUrl}/purchase-orders`, { headers: this.authHeaders() });
  }

  productFamilies(): Observable<ApiReference[]> {
    return this.http.get<ApiReference[]>(`${this.baseUrl}/product-families`, { headers: this.authHeaders() });
  }

  brands(): Observable<ApiReference[]> {
    return this.http.get<ApiReference[]>(`${this.baseUrl}/brands`, { headers: this.authHeaders() });
  }

  effects(): Observable<ApiReference[]> {
    return this.http.get<ApiReference[]>(`${this.baseUrl}/effects`, { headers: this.authHeaders() });
  }

  colors(): Observable<ApiReference[]> {
    return this.http.get<ApiReference[]>(`${this.baseUrl}/colors`, { headers: this.authHeaders() });
  }

  createProduct(product: ProductPayload): Observable<ApiProduct> {
    return this.http.post<ApiProduct>(`${this.baseUrl}/products`, product, { headers: this.authHeaders() });
  }

  updateProduct(id: number, product: ProductPayload): Observable<ApiProduct> {
    return this.http.put<ApiProduct>(`${this.baseUrl}/products/${id}`, { dto: product }, { headers: this.authHeaders() });
  }

  createProductImage(productId: number, url: string): Observable<ApiProductImage> {
    return this.http.post<ApiProductImage>(`${this.baseUrl}/products/${productId}/images`, { dto: { url } }, { headers: this.authHeaders() });
  }

  updateProductImage(productId: number, imageId: number, url: string): Observable<ApiProductImage> {
    return this.http.put<ApiProductImage>(`${this.baseUrl}/products/${productId}/images/${imageId}`, { dto: { url } }, { headers: this.authHeaders() });
  }

  deleteProductImage(productId: number, imageId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/products/${productId}/images/${imageId}`, { headers: this.authHeaders() });
  }

  updateProductVideo(productId: number, url: string): Observable<ApiProduct> {
    return this.http.put<ApiProduct>(`${this.baseUrl}/products/${productId}/video`, { dto: { url } }, { headers: this.authHeaders() });
  }

  deleteProductVideo(productId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/products/${productId}/video`, { headers: this.authHeaders() });
  }

  exportProductsCsv(): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/products/export.csv`, {
      headers: this.authHeaders(),
      responseType: 'blob',
    });
  }

  importProductsCsv(file: File): Observable<ApiProductImportResult> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<ApiProductImportResult>(`${this.baseUrl}/products/import.csv`, formData, {
      headers: this.authHeaders(),
    });
  }

  // Les routes des consommables sont historiques et ne commencent pas par /api.
  consumables(): Observable<ApiConsumable[]> {
    return this.http.get<ApiConsumable[]>('/consumables/GetConsumable', { headers: this.authHeaders() });
  }

  createConsumable(consumable: Pick<ApiConsumable, 'reference' | 'name' | 'category' | 'unitOfMeasurement'>): Observable<ApiConsumable> {
    return this.http.post<ApiConsumable>('/consumables/CreateConsumable', consumable, { headers: this.authHeaders() });
  }

  materials(): Observable<ApiMaterial[]> {
    return this.http.get<ApiMaterial[]>(`${this.baseUrl}/materials`, { headers: this.authHeaders() });
  }

  createMaterial(material: Pick<ApiMaterial, 'serialNumber' | 'name' | 'category'>): Observable<ApiMaterial> {
    return this.http.post<ApiMaterial>(`${this.baseUrl}/materials`, material, { headers: this.authHeaders() });
  }

  createWarehouse(warehouse: Pick<ApiWarehouse, 'name' | 'address' | 'maxCapacity' | 'lowThreshold'>): Observable<ApiWarehouse> {
    return this.http.post<ApiWarehouse>(`${this.baseUrl}/warehouses`, warehouse, { headers: this.authHeaders() });
  }

  updateWarehouse(id: number, warehouse: Pick<ApiWarehouse, 'name' | 'address' | 'maxCapacity' | 'lowThreshold'>): Observable<ApiWarehouse> {
    return this.http.put<ApiWarehouse>(`${this.baseUrl}/warehouses/${id}`, { dto: warehouse }, { headers: this.authHeaders() });
  }

  createPurchaseOrder(order: {
    supplierId: number;
    date: string;
    label: string;
    lines: { articleId: number; quantity: number; historyPrice: number | null }[];
  }): Observable<ApiPurchaseOrder> {
    return this.http.post<ApiPurchaseOrder>(`${this.baseUrl}/purchase-orders`, order, { headers: this.authHeaders() });
  }

  createMovement(movement: {
    type: 'entry' | 'exit' | 'transfer';
    productId?: number;
    articleId?: number;
    warehouseId?: number;
    sourceWarehouseId?: number;
    targetWarehouseId?: number;
    quantity: number;
  }): Observable<unknown> {
    // Un transfert utilise deux dépôts ; une entrée ou une sortie en utilise un seul.
    const body = movement.type === 'transfer'
      ? {
          productId: movement.productId,
          articleId: movement.articleId,
          sourceWarehouseId: movement.sourceWarehouseId,
          targetWarehouseId: movement.targetWarehouseId,
          quantity: movement.quantity,
        }
      : { productId: movement.productId, articleId: movement.articleId, warehouseId: movement.warehouseId, quantity: movement.quantity };
    return this.http.post(`${this.baseUrl}/stock-movements/${movement.type}`, body, { headers: this.authHeaders() });
  }

  private authHeaders(): HttpHeaders {
    // Le jeton est envoyé comme Bearer pour les routes protégées.
    const token = this.readStorage(this.tokenKey);
    return new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {});
  }

  private readStorage(key: string): string | null {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  }

  private writeStorage(key: string, value: string): void {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  }

  private removeStorage(key: string): void {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  }
}