import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiStock, ApiWarehouse, PyroApiService } from './api.service';

interface WarehouseForm {
  name: string;
  address: string;
  maxCapacity: number;
  lowThreshold: number;
}

@Component({
  selector: 'app-stock-management',
  imports: [CommonModule, FormsModule],
  templateUrl: './stock-management.component.html',
  styleUrl: './stock-management.component.css',
})
export class StockManagementComponent {
  @Input() stocks: ApiStock[] = [];
  @Input() warehouses: ApiWarehouse[] = [];
  @Input() isLoading = false;
  @Output() changed = new EventEmitter<void>();

  protected searchTerm = '';
  protected warehouseFilter = '';
  protected warehouseModalOpen = false;
  protected movementModalOpen = false;
  protected isSaving = false;
  protected message = '';
  protected selectedWarehouse: ApiWarehouse | null = null;
  protected warehouseForm = this.emptyWarehouseForm();
  protected movementType: 'entry' | 'exit' | 'transfer' = 'entry';
  protected selectedStock: ApiStock | null = null;
  protected movementWarehouseId = 0;
  protected sourceWarehouseId = 0;
  protected targetWarehouseId = 0;
  protected quantity = 1;

  constructor(private readonly api: PyroApiService) {}

  protected get filteredStocks(): ApiStock[] {
    const term = this.searchTerm.trim().toLocaleLowerCase('fr-FR');
    return this.stocks.filter((stock) => {
      const matchesTerm = !term || `${stock.product.name} ${stock.product.reference} ${stock.warehouse.name}`.toLocaleLowerCase('fr-FR').includes(term);
      return matchesTerm && (!this.warehouseFilter || String(stock.warehouseId) === this.warehouseFilter);
    });
  }

  protected createWarehouse(): void {
    this.selectedWarehouse = null;
    this.warehouseForm = this.emptyWarehouseForm();
    this.message = '';
    this.warehouseModalOpen = true;
  }

  protected editWarehouse(warehouse: ApiWarehouse): void {
    this.selectedWarehouse = warehouse;
    this.warehouseForm = {
      name: warehouse.name,
      address: warehouse.address ?? '',
      maxCapacity: warehouse.maxCapacity ?? 1,
      lowThreshold: warehouse.lowThreshold ?? 0,
    };
    this.message = '';
    this.warehouseModalOpen = true;
  }

  protected saveWarehouse(): void {
    if (!this.warehouseForm.name.trim() || this.warehouseForm.maxCapacity <= 0 || this.warehouseForm.lowThreshold < 0) return;
    this.isSaving = true;
    this.message = '';
    const payload = {
      ...this.warehouseForm,
      name: this.warehouseForm.name.trim(),
      address: this.warehouseForm.address.trim(),
    };
    // Le dépôt sélectionné détermine si l'on crée une fiche ou si on la met à jour.
    const request = this.selectedWarehouse
      ? this.api.updateWarehouse(this.selectedWarehouse.id, payload)
      : this.api.createWarehouse(payload);
    request.subscribe({
      next: () => {
        this.isSaving = false;
        this.warehouseModalOpen = false;
        this.changed.emit();
      },
      error: () => {
        this.isSaving = false;
        this.message = 'Impossible d’enregistrer ce dépôt. Vérifiez les informations et réessayez.';
      },
    });
  }

  protected openMovement(stock: ApiStock, type: 'entry' | 'exit' | 'transfer' = 'entry'): void {
    this.selectedStock = stock;
    this.movementType = type;
    this.movementWarehouseId = stock.warehouseId;
    this.sourceWarehouseId = stock.warehouseId;
    this.targetWarehouseId = this.warehouses.find((warehouse) => warehouse.id !== stock.warehouseId)?.id ?? 0;
    this.quantity = 1;
    this.message = '';
    this.movementModalOpen = true;
  }

  protected saveMovement(): void {
    // Vérifie les dépôts avant d'envoyer un transfert à l'API.
    if (!this.selectedStock || this.quantity < 1) return;
    if (this.movementType === 'transfer' && (!this.sourceWarehouseId || !this.targetWarehouseId || this.sourceWarehouseId === this.targetWarehouseId)) return;
    if (this.movementType !== 'transfer' && !this.movementWarehouseId) return;
    this.isSaving = true;
    this.message = '';
    this.api.createMovement({
      type: this.movementType,
      articleId: this.selectedStock.articleId,
      warehouseId: this.movementWarehouseId,
      sourceWarehouseId: this.sourceWarehouseId,
      targetWarehouseId: this.targetWarehouseId,
      quantity: Number(this.quantity),
    }).subscribe({
      next: () => {
        this.isSaving = false;
        this.movementModalOpen = false;
        this.changed.emit();
      },
      error: () => {
        this.isSaving = false;
        this.message = 'Le mouvement a été refusé. Vérifiez la quantité et les disponibilités du dépôt.';
      },
    });
  }

  protected status(stock: ApiStock): 'critical' | 'low' | 'ok' {
    if (stock.quantityAvailable <= 0) return 'critical';
    if (stock.isUnderAlertThreshold) return 'low';
    return 'ok';
  }

  protected formatNumber(value: number | null | undefined, digits = 0): string {
    return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits }).format(value ?? 0);
  }

  private emptyWarehouseForm(): WarehouseForm {
    return { name: '', address: '', maxCapacity: 1000, lowThreshold: 10 };
  }
}