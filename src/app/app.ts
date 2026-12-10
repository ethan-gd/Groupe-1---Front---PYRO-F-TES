import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of } from 'rxjs';
import {
  ApiAlert,
  ApiConsumable,
  ApiDashboard,
  ApiInventory,
  ApiMovement,
  ApiMaterial,
  ApiProduct,
  ApiPurchaseOrder,
  ApiReference,
  ApiStock,
  ApiSupplier,
  ApiUser,
  ApiWarehouse,
  PyroApiService,
} from './api.service';
import { CatalogueComponent } from './catalogue.component';
import { StockManagementComponent } from './stock-management.component';
import { ArticleManagementComponent } from './article-management.component';
import { UserManagementComponent } from './user-management.component';

interface InventoryArticleOption {
  key: string;
  label: string;
  reference: string;
  productId?: number;
  articleId?: number;
}

@Component({
  imports: [CommonModule, FormsModule, CatalogueComponent, StockManagementComponent, ArticleManagementComponent, UserManagementComponent],
  selector: 'app-root',
  templateUrl: './workspace.html',
})
export class App {
  protected readonly navigation: { id: ViewName; label: string; icon: string }[] = [
    { id: 'dashboard', label: 'Vue d’ensemble', icon: '◫' },
    { id: 'catalogue', label: 'Catalogue', icon: '▦' },
    { id: 'stocks', label: 'Stocks & dépôts', icon: '▤' },
    { id: 'articles', label: 'Consommables & matériel', icon: '⚙' },
    { id: 'mouvements', label: 'Mouvements', icon: '↔' },
    { id: 'inventaires', label: 'Inventaires', icon: '☷' },
    { id: 'achats', label: 'Commandes d’achat', icon: '▧' },
    { id: 'alertes', label: 'Alertes', icon: '⌁' },
    { id: 'utilisateurs', label: 'Utilisateurs', icon: '♙' },
  ];
  protected activeView: ViewName = 'dashboard';
  protected isSidebarCollapsed = true;
  protected isMobileNavOpen = false;
  protected isDarkTheme = false;
  protected currentUser: ApiUser | null = null;
  protected dashboard: ApiDashboard | null = null;
  protected products: ApiProduct[] = [];
  protected stocks: ApiStock[] = [];
  protected warehouses: ApiWarehouse[] = [];
  protected alerts: ApiAlert[] = [];
  protected movements: ApiMovement[] = [];
  protected inventories: ApiInventory[] = [];
  protected purchaseOrders: ApiPurchaseOrder[] = [];
  protected suppliers: ApiSupplier[] = [];
  protected families: ApiReference[] = [];
  protected brands: ApiReference[] = [];
  protected effects: ApiReference[] = [];
  protected colors: ApiReference[] = [];
  protected consumables: ApiConsumable[] = [];
  protected materials: ApiMaterial[] = [];
  protected isLoading = false;
  protected isLoggingIn = false;
  protected isSavingMovement = false;
  protected apiMessage = '';
  protected authError = '';
  protected toastMessage = '';
  protected searchTerm = '';
  protected loginEmail = '';
  protected loginPassword = '';
  protected movementType: 'entry' | 'exit' | 'transfer' = 'entry';
  protected movementProductId = 0;
  protected movementWarehouseId = 0;
  protected movementSourceWarehouseId = 0;
  protected movementTargetWarehouseId = 0;
  protected movementQuantity = 1;
  protected movementModalOpen = false;
  protected selectedWarehouseId = 0;
  protected isSavingInventory = false;
  protected activeInventory: ApiInventory | null = null;
  protected inventoryLineModalOpen = false;
  protected countItemKey = '';
  protected countedQuantity = 0;
  protected isSavingInventoryLine = false;
  protected isSavingPurchaseOrder = false;
  protected purchaseOrderModalOpen = false;
  protected purchaseSupplierId = 0;
  protected purchaseArticleId = 0;
  protected purchaseQuantity = 1;
  protected purchaseHistoryPrice: number | null = null;
  protected purchaseLabel = '';
  protected productModalOpen = false;
  protected isSavingProduct = false;
  protected newProduct = this.emptyProductForm();
  private readonly completedInventoryIds = new Set<number>();
  protected readonly dateLabel = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }).format(new Date());

  constructor(private readonly api: PyroApiService, private readonly changeDetector: ChangeDetectorRef) {
    this.isDarkTheme = this.readThemePreference();
    this.applyTheme();
    if (this.api.isAuthenticated) {
      this.currentUser = this.api.currentUser;
      this.loadData();
    }
  }

  protected get isAuthenticated(): boolean {
    return this.api.isAuthenticated;
  }

  protected get pageTitle(): string {
    return this.navigation.find((item) => item.id === this.activeView)?.label ?? 'Vue d’ensemble';
  }

  protected get filteredProducts(): ApiProduct[] {
    const term = this.searchTerm.trim().toLocaleLowerCase('fr-FR');
    if (!term) return this.products;
    return this.products.filter((product) =>
      [product.name, product.reference, product.family?.nom, product.brand?.nom, product.euClassification]
        .some((value) => value?.toLocaleLowerCase('fr-FR').includes(term)),
    );
  }

  protected get availableArticles(): ApiStock[] {
    return [...new Map(this.stocks.map((stock) => [stock.articleId, stock])).values()];
  }

  protected get availableInventoryItems(): InventoryArticleOption[] {
    // L'API distingue les produits pyrotechniques des autres articles; les lignes déjà comptées sont exclues.
    const countedArticleIds = new Set(this.activeInventory?.lines.map((line) => line.articleId) ?? []);
    const countedProductReferences = new Set(this.activeInventory?.lines.map((line) => line.productReference) ?? []);
    const productItems = this.products
      .filter((product) => !countedProductReferences.has(product.reference))
      .map((product) => ({
        key: `product:${product.id}`,
        label: `${product.reference} — ${product.name}`,
        reference: product.reference,
        productId: product.id,
      }));
    const otherStockItems = [...new Map(this.stocks.map((stock) => [stock.articleId, stock])).values()]
      .filter((stock) => !this.products.some((product) => product.id === stock.product.id && product.reference === stock.product.reference) &&
        !countedArticleIds.has(stock.articleId))
      .map((stock) => ({
        key: `article:${stock.articleId}`,
        label: `${stock.product.reference} — ${stock.product.name}`,
        reference: stock.product.reference,
        articleId: stock.articleId,
      }));
    return [...productItems, ...otherStockItems];
  }

  protected get userInitials(): string {
    const first = this.currentUser?.firstName?.[0] ?? 'P';
    const last = this.currentUser?.lastName?.[0] ?? 'F';
    return `${first}${last}`.toUpperCase();
  }

  protected get userDisplayName(): string {
    const name = `${this.currentUser?.firstName ?? ''} ${this.currentUser?.lastName ?? ''}`.trim();
    return name || this.currentUser?.email || 'Équipe Pyro';
  }

  protected navigate(view: ViewName): void {
    this.activeView = view;
    this.isMobileNavOpen = false;
  }

  protected toggleMobileNav(): void {
    this.isMobileNavOpen = !this.isMobileNavOpen;
  }

  protected closeMobileNav(): void {
    this.isMobileNavOpen = false;
  }

  protected toggleTheme(): void {
    this.isDarkTheme = !this.isDarkTheme;
    this.applyTheme();
    try {
      localStorage.setItem('pyro-fetes-theme', this.isDarkTheme ? 'dark' : 'light');
    } catch {
      // Le thème reste actif pour la session si le stockage du navigateur est indisponible.
    }
  }

  private readThemePreference(): boolean {
    try {
      return typeof localStorage !== 'undefined' && localStorage.getItem('pyro-fetes-theme') === 'dark';
    } catch {
      return false;
    }
  }

  private applyTheme(): void {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset['theme'] = this.isDarkTheme ? 'dark' : 'light';
    }
  }

  protected login(): void {
    this.authError = '';
    this.isLoggingIn = true;
    this.api.login(this.loginEmail, this.loginPassword).subscribe({
      next: (user) => {
        this.currentUser = user;
        this.loginPassword = '';
        this.isLoggingIn = false;
        this.loadData();
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.authError = this.getErrorMessage(error);
        this.isLoggingIn = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  protected logout(): void {
    this.api.logout();
    this.currentUser = null;
    this.dashboard = null;
    this.products = [];
    this.stocks = [];
    this.warehouses = [];
    this.alerts = [];
    this.movements = [];
    this.inventories = [];
    this.purchaseOrders = [];
    this.consumables = [];
    this.materials = [];
    this.apiMessage = '';
  }

  protected loadData(): void {
    // Charge les différentes pages en parallèle et conserve les données disponibles si une route échoue.
    this.isLoading = true;
    this.apiMessage = '';
    let firstError = '';
    const captureError = (error: unknown): string => {
      firstError ||= this.getErrorMessage(error);
      return firstError;
    };

    forkJoin({
      dashboard: this.api.dashboard().pipe(catchError((error: unknown) => {
        captureError(error);
        return of(null);
      })),
      products: this.api.products().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
      stocks: this.api.stocks().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
      warehouses: this.api.warehouses().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
      alerts: this.api.alerts().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
      movements: this.api.movements().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
      inventories: this.api.inventories().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
      purchaseOrders: this.api.purchaseOrders().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
      suppliers: this.api.suppliers().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
      families: this.api.productFamilies().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
      brands: this.api.brands().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
      effects: this.api.effects().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
      colors: this.api.colors().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
      consumables: this.api.consumables().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
      materials: this.api.materials().pipe(catchError((error: unknown) => {
        captureError(error);
        return of([]);
      })),
    }).subscribe((data) => {
      this.dashboard = data.dashboard;
      this.products = data.products;
      this.stocks = data.stocks;
      this.warehouses = data.warehouses;
      this.alerts = data.alerts;
      this.movements = data.movements;
      this.inventories = data.inventories;
      this.purchaseOrders = data.purchaseOrders;
      this.suppliers = data.suppliers;
      this.families = data.families;
      this.brands = data.brands;
      this.effects = data.effects;
      this.colors = data.colors;
      this.consumables = data.consumables;
      this.materials = data.materials;
      this.selectedWarehouseId ||= this.warehouses[0]?.id ?? 0;
      this.purchaseSupplierId ||= this.suppliers[0]?.id ?? 0;
      this.purchaseArticleId ||= this.availableArticles[0]?.articleId ?? 0;
      this.apiMessage = firstError;
      this.isLoading = false;
      this.changeDetector.markForCheck();
    });
  }

  protected openMovement(type: 'entry' | 'exit' | 'transfer' = 'entry', productId?: number, warehouseId?: number): void {
    this.movementType = type;
    this.movementProductId = productId ?? this.products[0]?.id ?? 0;
    this.movementWarehouseId = warehouseId ?? this.warehouses[0]?.id ?? 0;
    this.movementSourceWarehouseId = warehouseId ?? this.warehouses[0]?.id ?? 0;
    this.movementTargetWarehouseId = this.warehouses.find((warehouse) => warehouse.id !== this.movementSourceWarehouseId)?.id ?? 0;
    this.movementQuantity = 1;
    this.movementModalOpen = true;
  }

  protected saveMovement(): void {
    // Un transfert doit avoir deux dépôts différents; les autres mouvements n'en demandent qu'un.
    if (!this.movementProductId || this.movementQuantity < 1) return;
    if (this.movementType === 'transfer' && (!this.movementSourceWarehouseId || !this.movementTargetWarehouseId || this.movementSourceWarehouseId === this.movementTargetWarehouseId)) return;
    if (this.movementType !== 'transfer' && !this.movementWarehouseId) return;
    this.isSavingMovement = true;
    this.api.createMovement({
      type: this.movementType,
      productId: this.movementProductId,
      warehouseId: this.movementWarehouseId,
      sourceWarehouseId: this.movementSourceWarehouseId,
      targetWarehouseId: this.movementTargetWarehouseId,
      quantity: this.movementQuantity,
    }).subscribe({
      next: () => {
        this.isSavingMovement = false;
        this.movementModalOpen = false;
        this.toastMessage = this.movementType === 'entry' ? 'Entrée de stock enregistrée.' : this.movementType === 'exit' ? 'Sortie de stock enregistrée.' : 'Transfert de stock enregistré.';
        window.setTimeout(() => this.toastMessage = '', 3500);
        this.loadData();
      },
      error: (error: unknown) => {
        this.isSavingMovement = false;
        this.toastMessage = this.getErrorMessage(error);
        window.setTimeout(() => this.toastMessage = '', 5000);
      },
    });
  }

  protected formatNumber(value: number | null | undefined, digits = 0): string {
    return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits }).format(value ?? 0);
  }

  protected formatCurrency(value: number | null | undefined): string {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(value ?? 0);
  }

  protected stockStatus(stock: ApiStock): 'critical' | 'low' | 'ok' {
    if (stock.quantityAvailable <= 0) return 'critical';
    if (stock.isUnderAlertThreshold) return 'low';
    return 'ok';
  }

  protected createInventory(): void {
    if (!this.selectedWarehouseId) return;
    this.isSavingInventory = true;
    this.api.createInventory(this.selectedWarehouseId).subscribe({
      next: () => {
        this.isSavingInventory = false;
        this.toastMessage = 'Inventaire créé. Vous pouvez commencer le comptage.';
        window.setTimeout(() => this.toastMessage = '', 3500);
        this.loadData();
      },
      error: (error: unknown) => {
        this.isSavingInventory = false;
        this.toastMessage = this.getErrorMessage(error);
        window.setTimeout(() => this.toastMessage = '', 5000);
      },
    });
  }

  protected openInventoryLine(inventory: ApiInventory): void {
    this.activeInventory = inventory;
    this.countItemKey = this.availableInventoryItems[0]?.key ?? '';
    this.selectInventoryItem(this.countItemKey);
    this.inventoryLineModalOpen = true;
  }

  protected selectInventoryItem(key: string): void {
    this.countItemKey = key;
    const item = this.availableInventoryItems.find((option) => option.key === key);
    const currentStock = this.stocks.find((stock) => stock.warehouseId === this.activeInventory?.warehouseId &&
      (item?.articleId ? stock.articleId === item.articleId : stock.product.id === item?.productId && stock.product.reference === item.reference));
    this.countedQuantity = currentStock?.quantityAvailable ?? 0;
  }

  protected saveInventoryLine(): void {
    const item = this.availableInventoryItems.find((option) => option.key === this.countItemKey);
    if (!this.activeInventory || !item || this.countedQuantity < 0) return;
    this.isSavingInventoryLine = true;
    this.api.addInventoryLine(this.activeInventory.id, this.countedQuantity, {
      productId: item.productId,
      articleId: item.articleId,
    }).subscribe({
      next: () => {
        this.isSavingInventoryLine = false;
        this.inventoryLineModalOpen = false;
        this.toastMessage = 'Comptage ajouté à l’inventaire.';
        window.setTimeout(() => this.toastMessage = '', 3500);
        this.loadData();
      },
      error: (error: unknown) => {
        this.isSavingInventoryLine = false;
        this.toastMessage = this.getErrorMessage(error);
        window.setTimeout(() => this.toastMessage = '', 5000);
      },
    });
  }

  protected applyInventory(inventory: ApiInventory): void {
    if (!inventory.lines.length || !window.confirm(`Appliquer les quantités comptées de l’inventaire #${inventory.id} au stock ?`)) return;
    this.isSavingInventory = true;
    this.api.completeInventory(inventory.id).subscribe({
      next: () => {
        this.isSavingInventory = false;
        this.completedInventoryIds.add(inventory.id);
        this.toastMessage = 'Inventaire appliqué aux stocks.';
        window.setTimeout(() => this.toastMessage = '', 3500);
        this.loadData();
      },
      error: (error: unknown) => {
        this.isSavingInventory = false;
        this.toastMessage = this.getErrorMessage(error);
        window.setTimeout(() => this.toastMessage = '', 5000);
      },
    });
  }

  protected exportInventory(inventory: ApiInventory): void {
    const blob = new Blob([this.inventoryCsvContent(inventory)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `inventaire-${inventory.id}-pyro-fetes.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  protected inventoryCsvContent(inventory: ApiInventory): string {
    // Le BOM et le séparateur point-virgule facilitent l'ouverture du fichier dans les tableurs français.
    const columns = ['N° inventaire', 'Dépôt', 'Date', 'Référence', 'Article', 'Stock théorique', 'Quantité comptée', 'Écart', 'État'];
    const rows = inventory.lines.length
      ? inventory.lines.map((line) => [
        inventory.id,
        this.inventoryWarehouseName(inventory.warehouseId),
        this.formatDate(inventory.date),
        line.productReference,
        line.productName,
        line.theoreticalQuantity,
        line.countedQuantity,
        line.discrepancy,
        this.isInventoryApplied(inventory.id) ? 'Appliqué' : 'En cours',
      ])
      : [[
        inventory.id,
        this.inventoryWarehouseName(inventory.warehouseId),
        this.formatDate(inventory.date),
        '', '', '', '', '',
        this.isInventoryApplied(inventory.id) ? 'Appliqué' : 'En cours',
      ]];
    return '\uFEFF' + [columns, ...rows]
      .map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(';'))
      .join('\r\n');
  }

  protected openPurchaseOrder(): void {
    this.purchaseSupplierId = this.suppliers[0]?.id ?? 0;
    this.purchaseArticleId = this.availableArticles[0]?.articleId ?? 0;
    this.purchaseQuantity = 1;
    this.purchaseHistoryPrice = null;
    this.purchaseLabel = '';
    this.purchaseOrderModalOpen = true;
  }

  protected openProductForm(): void {
    this.newProduct = this.emptyProductForm();
    this.newProduct.familyId = this.families[0]?.id ?? 0;
    this.productModalOpen = true;
  }

  protected saveProduct(): void {
    if (!this.newProduct.familyId) return;
    this.isSavingProduct = true;
    this.api.createProduct({
      ...this.newProduct,
      brandId: this.newProduct.brandId || null,
      visibilityState: true,
      effectIds: [],
      colorIds: [],
    }).subscribe({
      next: () => {
        this.isSavingProduct = false;
        this.productModalOpen = false;
        this.toastMessage = 'Produit ajouté au catalogue.';
        window.setTimeout(() => this.toastMessage = '', 3500);
        this.loadData();
      },
      error: (error: unknown) => {
        this.isSavingProduct = false;
        this.toastMessage = this.getErrorMessage(error);
        window.setTimeout(() => this.toastMessage = '', 5000);
      },
    });
  }

  protected savePurchaseOrder(): void {
    if (!this.purchaseSupplierId || !this.purchaseArticleId || this.purchaseQuantity < 1 || (this.purchaseHistoryPrice !== null && this.purchaseHistoryPrice < 0)) return;
    this.isSavingPurchaseOrder = true;
    this.api.createPurchaseOrder({
      supplierId: this.purchaseSupplierId,
      date: new Date().toISOString().slice(0, 10),
      label: this.purchaseLabel,
      lines: [{ articleId: this.purchaseArticleId, quantity: this.purchaseQuantity, historyPrice: this.purchaseHistoryPrice }],
    }).subscribe({
      next: () => {
        this.isSavingPurchaseOrder = false;
        this.purchaseOrderModalOpen = false;
        this.toastMessage = 'Commande d’achat créée.';
        window.setTimeout(() => this.toastMessage = '', 3500);
        this.loadData();
      },
      error: (error: unknown) => {
        this.isSavingPurchaseOrder = false;
        this.toastMessage = this.getErrorMessage(error);
        window.setTimeout(() => this.toastMessage = '', 5000);
      },
    });
  }

  protected inventoryWarehouseName(warehouseId: number): string {
    return this.warehouses.find((warehouse) => warehouse.id === warehouseId)?.name ?? `Dépôt #${warehouseId}`;
  }

  protected isInventoryApplied(inventoryId: number): boolean {
    return this.completedInventoryIds.has(inventoryId);
  }

  protected movementProductName(movement: ApiMovement): string {
    return this.products.find((product) => product.id === movement.productId)?.name
      ?? this.stocks.find((stock) => stock.articleId === movement.articleId)?.product.name
      ?? `Article #${movement.articleId}`;
  }

  protected movementWarehouseName(warehouseId: number | null | undefined): string {
    if (!warehouseId) return '—';
    return this.inventoryWarehouseName(warehouseId);
  }

  protected movementLabel(type: string): string {
    if (type === 'ENTRY') return 'Entrée';
    if (type === 'EXIT') return 'Sortie';
    if (type === 'TRANSFER') return 'Transfert';
    if (type === 'INVENTORY_INCREASE') return 'Écart positif';
    if (type === 'INVENTORY_DECREASE') return 'Écart négatif';
    return type || 'Mouvement';
  }

  protected purchaseOrderTotal(order: ApiPurchaseOrder): number | null {
    if (!order.lines.length || order.lines.some((line) => line.historyPrice == null)) return null;
    return order.lines.reduce((total, line) => total + line.quantity * (line.historyPrice ?? 0), 0);
  }

  protected formatDate(value: string | null | undefined): string {
    return value ? new Date(value).toLocaleDateString('fr-FR') : '—';
  }

  private emptyProductForm(): {
    reference: string;
    name: string;
    euClassification: string;
    familyId: number;
    brandId: number;
    duration: number;
    caliberMm: number;
    approvalNumber: number;
    weightKg: number;
    necGrams: number;
    sellPrice: number;
    expirationDate: string | null;
  } {
    return {
      reference: '',
      name: '',
      euClassification: 'F2',
      familyId: 0,
      brandId: 0,
      duration: 1,
      caliberMm: 1,
      approvalNumber: 1,
      weightKg: 0.001,
      necGrams: 0,
      sellPrice: 0,
      expirationDate: null,
    };
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const parseError = error.error instanceof SyntaxError ? error.error.message : '';
      const isHtmlResponse = error.headers.get('content-type')?.includes('text/html') || /<!doctype|<html/i.test(parseError);
      if (isHtmlResponse) {
        const requestUrl = error.url ? ` (${error.url})` : '';
        return `Le serveur a renvoyé une page HTML au lieu du JSON attendu${requestUrl}. Démarrez le frontend avec npm start et redémarrez-le après toute modification de proxy.conf.json.`;
      }
      const body = error.error as { message?: string; title?: string; errors?: Record<string, string[]> } | null;
      if (body?.message) return body.message;
      if (body?.title) return body.title;
      const validationErrors = body?.errors ? Object.values(body.errors).flat() : [];
      if (validationErrors.length) return validationErrors.join(' ');
      if (error.status === 0) return 'Connexion à l’API impossible. Vérifiez que le backend est démarré.';
      if (error.status === 401) return 'Identifiants invalides ou session expirée.';
      return `La requête a échoué (${error.status}). Réessayez dans un instant.`;
    }
    return 'Une erreur inattendue est survenue.';
  }
}

type ViewName = 'dashboard' | 'catalogue' | 'stocks' | 'articles' | 'mouvements' | 'inventaires' | 'achats' | 'alertes' | 'utilisateurs';
