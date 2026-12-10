import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, Observable, of } from 'rxjs';
import {
  ApiProduct,
  ApiPurchaseOrder,
  ApiReference,
  ApiSupplier,
  ProductPayload,
  PyroApiService,
} from './api.service';

interface ProductEditorForm extends ProductPayload {
  imageUrls: string;
  videoUrl: string;
}

@Component({
  selector: 'app-catalogue',
  imports: [CommonModule, FormsModule],
  templateUrl: './catalogue.component.html',
  styleUrl: './catalogue.component.css',
})
export class CatalogueComponent {
  @Input() products: ApiProduct[] = [];
  @Input() families: ApiReference[] = [];
  @Input() brands: ApiReference[] = [];
  @Input() effects: ApiReference[] = [];
  @Input() colors: ApiReference[] = [];
  @Input() suppliers: ApiSupplier[] = [];
  @Input() purchaseOrders: ApiPurchaseOrder[] = [];
  @Output() saved = new EventEmitter<void>();
  @Output() movement = new EventEmitter<number>();

  protected searchTerm = '';
  protected familyFilter = '';
  protected brandFilter = '';
  protected classificationFilter = '';
  protected supplierFilter = '';
  protected editorOpen = false;
  protected isSaving = false;
  protected isImporting = false;
  protected editorError = '';
  protected importMessage = '';
  protected form = this.emptyForm();
  private editingProduct: ApiProduct | null = null;

  constructor(private readonly api: PyroApiService) {}

  protected get filteredProducts(): ApiProduct[] {
    const term = this.searchTerm.trim().toLocaleLowerCase('fr-FR');
    return this.products.filter((product) => {
      const matchesTerm = !term || [product.name, product.reference, product.family?.nom, product.brand?.nom,
        product.euClassification, ...(product.effects ?? []).map((effect) => effect.nom),
        ...(product.colors ?? []).map((color) => color.nom)]
        .some((value) => value?.toLocaleLowerCase('fr-FR').includes(term));
      const matchesFamily = !this.familyFilter || String(product.family?.id) === this.familyFilter;
      const matchesBrand = !this.brandFilter || String(product.brand?.id) === this.brandFilter;
      const matchesClassification = !this.classificationFilter || product.euClassification === this.classificationFilter;
      const matchesSupplier = !this.supplierFilter || this.purchaseOrders.some((order) =>
        String(order.supplierId) === this.supplierFilter && order.lines.some((line) => line.reference === product.reference));
      return matchesTerm && matchesFamily && matchesBrand && matchesClassification && matchesSupplier;
    });
  }

  protected openCreate(): void {
    this.editingProduct = null;
    this.form = this.emptyForm();
    this.form.familyId = this.families[0]?.id ?? 0;
    this.editorError = '';
    this.editorOpen = true;
  }

  protected openEdit(product: ApiProduct): void {
    this.editingProduct = product;
    this.form = {
      reference: product.reference,
      name: product.name,
      euClassification: product.euClassification ?? 'F2',
      familyId: product.family?.id ?? 0,
      brandId: product.brand?.id ?? 0,
      duration: product.duration ?? 1,
      caliberMm: product.caliberMm ?? 1,
      approvalNumber: product.approvalNumber ?? 1,
      weightKg: product.weightKg ?? 0.001,
      necGrams: product.necGrams ?? 0,
      sellPrice: product.sellPrice ?? 0,
      expirationDate: product.expirationDate ?? null,
      visibilityState: product.visibilityState ?? true,
      effectIds: (product.effects ?? []).map((effect) => effect.id),
      colorIds: (product.colors ?? []).map((color) => color.id),
      imageUrls: (product.images ?? []).map((image) => image.url).join('\n'),
      videoUrl: product.videoUrl ?? '',
    };
    this.editorError = '';
    this.editorOpen = true;
  }

  protected toggleId(values: number[], id: number, checked: boolean): number[] {
    return checked ? [...new Set([...values, id])] : values.filter((value) => value !== id);
  }

  protected saveProduct(): void {
    if (!this.form.familyId || !this.form.reference.trim() || !this.form.name.trim()) return;
    if (this.form.videoUrl && !this.isYouTubeUrl(this.form.videoUrl)) {
      this.editorError = 'La vidéo doit être un lien HTTPS YouTube.';
      return;
    }
    const imageUrls = this.form.imageUrls.split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
    if (imageUrls.some((url) => !this.isHttpUrl(url) || this.isYouTubeUrl(url))) {
      this.editorError = 'Chaque photo doit être une URL HTTP ou HTTPS valide, différente d’un lien YouTube.';
      return;
    }
    this.editorError = '';
    this.isSaving = true;
    const payload: ProductPayload = {
      reference: this.form.reference.trim(),
      name: this.form.name.trim(),
      euClassification: this.form.euClassification,
      familyId: this.form.familyId,
      brandId: this.form.brandId || null,
      duration: Number(this.form.duration),
      caliberMm: Number(this.form.caliberMm),
      approvalNumber: Number(this.form.approvalNumber),
      weightKg: Number(this.form.weightKg),
      necGrams: Number(this.form.necGrams),
      sellPrice: Number(this.form.sellPrice),
      expirationDate: this.form.expirationDate || null,
      visibilityState: this.form.visibilityState,
      effectIds: this.form.effectIds,
      colorIds: this.form.colorIds,
    };
    const saveRequest = this.editingProduct
      ? this.api.updateProduct(this.editingProduct.id, payload)
      : this.api.createProduct(payload);
    saveRequest.subscribe({
      next: (product) => this.saveMedia(product),
      error: (error: unknown) => this.handleEditorError(error),
    });
  }

  protected exportCsv(): void {
    this.importMessage = '';
    this.api.exportProductsCsv().subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'catalogue-pyro-fetes.csv';
        link.click();
        URL.revokeObjectURL(url);
      },
      error: () => this.importMessage = 'L’export CSV a échoué. Vérifiez la connexion à l’API.',
    });
  }

  protected importCsv(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.name.toLocaleLowerCase('fr-FR').endsWith('.csv')) {
      this.importMessage = 'Choisissez un fichier au format CSV.';
      return;
    }
    this.isImporting = true;
    this.importMessage = '';
    this.api.importProductsCsv(file).subscribe({
      next: (result) => {
        this.isImporting = false;
        this.importMessage = `${result.successCount} ligne(s) importée(s), ${result.errorCount} erreur(s).`;
        this.saved.emit();
      },
      error: () => {
        this.isImporting = false;
        this.importMessage = 'L’import a échoué. Le fichier doit respecter le modèle CSV de l’API.';
      },
    });
  }

  protected formatCurrency(value: number | null | undefined): string {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(value ?? 0);
  }

  protected formatNumber(value: number | null | undefined, digits = 0): string {
    return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits }).format(value ?? 0);
  }

  protected productEffects(product: ApiProduct): string {
    return product.effects?.map((effect) => effect.nom).join(', ') || 'Effets non renseignés';
  }

  protected productColors(product: ApiProduct): string {
    return product.colors?.map((color) => color.nom).join(', ') ?? '';
  }

  protected latestPurchase(product: ApiProduct): { supplierName: string; historyPrice: number | null; date: string | null } {
    // Le fournisseur et le prix d'achat sont historisés sur la ligne de commande, pas sur la fiche produit.
    const latest = this.purchaseOrders
      .flatMap((order) => order.lines
        .filter((line) => line.reference === product.reference)
        .map((line) => ({
          supplierName: order.supplierName,
          historyPrice: line.historyPrice ?? null,
          date: order.date ?? null,
          orderId: order.id,
        })))
      .sort((left, right) => (right.date ?? '').localeCompare(left.date ?? '') || right.orderId - left.orderId)[0];
    return latest ?? { supplierName: '', historyPrice: null, date: null };
  }

  private saveMedia(product: ApiProduct): void {
    // Les médias sont enregistrés après la fiche produit, car leurs routes nécessitent son identifiant.
    const nextUrls = this.form.imageUrls.split(/\r?\n/).map((url) => url.trim()).filter(Boolean);
    const currentImages = this.editingProduct?.images ?? [];
    const imageRequests: Observable<unknown>[] = nextUrls.map((url, index) => {
      const current = currentImages[index];
      if (!current) return this.api.createProductImage(product.id, url);
      if (current.url === url) return of(current);
      return this.api.updateProductImage(product.id, current.id, url);
    });
    currentImages.slice(nextUrls.length).forEach((image) => imageRequests.push(this.api.deleteProductImage(product.id, image.id)));
    const videoRequest = this.form.videoUrl.trim()
      ? this.api.updateProductVideo(product.id, this.form.videoUrl.trim())
      : this.editingProduct?.videoUrl ? this.api.deleteProductVideo(product.id) : of(null);
    const requests = [...imageRequests, videoRequest];
    (requests.length ? forkJoin(requests) : of([])).subscribe({
      next: () => {
        this.isSaving = false;
        this.editorOpen = false;
        this.importMessage = '';
        this.saved.emit();
      },
      error: (error: unknown) => this.handleEditorError(error),
    });
  }

  private handleEditorError(error: unknown): void {
    this.isSaving = false;
    this.editorError = error instanceof Error ? error.message : 'L’enregistrement a échoué. Vérifiez les données saisies.';
  }

  private isHttpUrl(value: string): boolean {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' || url.protocol === 'http:';
    } catch {
      return false;
    }
  }

  private isYouTubeUrl(value: string): boolean {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && (url.hostname === 'youtu.be' || url.hostname === 'youtube.com' || url.hostname.endsWith('.youtube.com'));
    } catch {
      return false;
    }
  }

  private emptyForm(): ProductEditorForm {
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
      visibilityState: true,
      effectIds: [],
      colorIds: [],
      imageUrls: '',
      videoUrl: '',
    };
  }
}