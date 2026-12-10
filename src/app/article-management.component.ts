import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { ApiConsumable, ApiMaterial, ApiStock, PyroApiService } from './api.service';

type ArticleKind = 'consumable' | 'material';

@Component({
  selector: 'app-article-management',
  imports: [CommonModule, FormsModule],
  templateUrl: './article-management.component.html',
  styleUrl: './article-management.component.css',
})
export class ArticleManagementComponent {
  @Input() consumables: ApiConsumable[] = [];
  @Input() materials: ApiMaterial[] = [];
  @Input() stocks: ApiStock[] = [];
  @Output() changed = new EventEmitter<void>();

  protected activeType: ArticleKind = 'consumable';
  protected searchTerm = '';
  protected modalOpen = false;
  protected isSaving = false;
  protected errorMessage = '';
  protected successMessage = '';
  protected form = this.emptyForm();

  constructor(private readonly api: PyroApiService) {}

  protected get filteredConsumables(): ApiConsumable[] {
    const term = this.searchTerm.trim().toLocaleLowerCase('fr-FR');
    return this.consumables.filter((item) => !term || `${item.name} ${item.reference} ${item.category ?? ''}`.toLocaleLowerCase('fr-FR').includes(term));
  }

  protected get filteredMaterials(): ApiMaterial[] {
    const term = this.searchTerm.trim().toLocaleLowerCase('fr-FR');
    return this.materials.filter((item) => !term || `${item.name} ${item.serialNumber} ${item.category ?? ''}`.toLocaleLowerCase('fr-FR').includes(term));
  }

  protected openCreate(type: ArticleKind): void {
    this.activeType = type;
    this.form = this.emptyForm();
    this.errorMessage = '';
    this.modalOpen = true;
  }

  protected saveArticle(): void {
    if (!this.form.name.trim() || !this.form.reference.trim()) return;
    this.isSaving = true;
    this.errorMessage = '';
    // Le formulaire commun est converti au format propre au consommable ou au matériel.
    const request: Observable<unknown> = this.activeType === 'consumable'
      ? this.api.createConsumable({
          reference: this.form.reference.trim(),
          name: this.form.name.trim(),
          category: this.form.category.trim() || null,
          unitOfMeasurement: this.form.unitOfMeasurement.trim() || null,
        })
      : this.api.createMaterial({
          serialNumber: this.form.reference.trim(),
          name: this.form.name.trim(),
          category: this.form.category.trim() || null,
        });
    request.subscribe({
      next: () => {
        this.isSaving = false;
        this.modalOpen = false;
        this.successMessage = this.activeType === 'consumable' ? 'Consommable ajouté au catalogue.' : 'Matériel ajouté au catalogue.';
        this.changed.emit();
      },
      error: () => {
        this.isSaving = false;
        this.errorMessage = 'Impossible d’enregistrer cet article. Vérifiez les informations puis réessayez.';
      },
    });
  }

  protected stockQuantity(reference: string): number | null {
    const rows = this.stocks.filter((stock) => stock.product.reference === reference);
    return rows.length ? rows.reduce((quantity, stock) => quantity + stock.quantityAvailable, 0) : null;
  }

  protected formatNumber(value: number): string {
    return new Intl.NumberFormat('fr-FR').format(value);
  }

  private emptyForm(): { reference: string; name: string; category: string; unitOfMeasurement: string } {
    return { reference: '', name: '', category: '', unitOfMeasurement: '' };
  }
}