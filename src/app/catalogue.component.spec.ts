import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiProduct, ApiPurchaseOrder } from './api.service';
import { CatalogueComponent } from './catalogue.component';

describe('CatalogueComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CatalogueComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('filters products by supplier association in purchase order lines', () => {
    const fixture = TestBed.createComponent(CatalogueComponent);
    const products: ApiProduct[] = [
      {
        id: 1,
        reference: 'PF-001',
        name: 'Bengale ivoire',
        euClassification: 'F1',
        family: { id: 2, nom: 'Fontaines' },
        quantityInStock: 4,
        stocks: [],
      },
      {
        id: 2,
        reference: 'PF-002',
        name: 'Comète dorée',
        euClassification: 'F2',
        family: { id: 2, nom: 'Fontaines' },
        quantityInStock: 8,
        stocks: [],
      },
    ];
    const orders: ApiPurchaseOrder[] = [{
      id: 30,
      supplierId: 7,
      supplierName: 'Fournisseur Lumière',
      lines: [{ articleId: 19, reference: 'PF-002', name: 'Comète dorée', quantity: 8, historyPrice: 3.5 }],
    }];

    fixture.componentRef.setInput('products', products);
    fixture.componentRef.setInput('suppliers', [{ id: 7, nom: 'Fournisseur Lumière' }]);
    fixture.componentRef.setInput('purchaseOrders', orders);
    fixture.detectChanges();

    const supplierFilter = fixture.nativeElement.querySelectorAll('.catalogue-filters select')[3] as HTMLSelectElement;
    supplierFilter.value = '7';
    supplierFilter.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const rows = fixture.nativeElement.querySelectorAll('.catalogue-table tbody tr');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('Comète dorée');
    expect(rows[0].textContent).toContain('Fournisseur Lumière');
    expect(rows[0].textContent).toContain('3,50');
  });

  it('creates a product with its family and visibility properties', () => {
    const fixture = TestBed.createComponent(CatalogueComponent);
    fixture.componentRef.setInput('families', [{ id: 4, nom: 'Fontaines' }]);
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      form: { name: string; reference: string; familyId: number };
      openCreate: () => void;
      saveProduct: () => void;
    };
    component.openCreate();
    fixture.detectChanges();
    expect(component.form).toMatchObject({ name: '', reference: '', familyId: 4 });
    component.form.name = 'Fontaine dorée';
    component.form.reference = 'PF-NEW';
    component.saveProduct();
    fixture.detectChanges();

    const request = http.expectOne('/api/products');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({
      reference: 'PF-NEW',
      name: 'Fontaine dorée',
      familyId: 4,
      visibilityState: true,
    });
    request.flush({
      id: 11,
      reference: 'PF-NEW',
      name: 'Fontaine dorée',
      quantityInStock: 0,
      stocks: [],
      images: [],
      videoUrl: null,
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.catalogue-editor')).toBeNull();
  });
});