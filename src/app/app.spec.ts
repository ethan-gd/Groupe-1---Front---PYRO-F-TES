import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    })
      .compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render the sign-in form when no session exists', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h2')?.textContent).toContain('Connexion');
    expect(compiled.querySelector('input[type="email"]')).toBeTruthy();
  });

  it('switches between light and dark themes and remembers the selection', async () => {
    localStorage.removeItem('pyro-fetes-theme');
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const button = fixture.nativeElement.querySelector('.login-theme-toggle') as HTMLButtonElement;

    expect(document.documentElement.dataset['theme']).toBe('light');
    button.click();
    fixture.detectChanges();
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(localStorage.getItem('pyro-fetes-theme')).toBe('dark');
    expect(button.getAttribute('aria-label')).toBe('Activer le thème clair');

    fixture.destroy();
    const restoredFixture = TestBed.createComponent(App);
    await restoredFixture.whenStable();
    expect(document.documentElement.dataset['theme']).toBe('dark');

    const restoredButton = restoredFixture.nativeElement.querySelector('.login-theme-toggle') as HTMLButtonElement;
    restoredButton.click();
    restoredFixture.detectChanges();
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(localStorage.getItem('pyro-fetes-theme')).toBe('light');
  });

  it('should stop showing the login spinner when the API rejects credentials', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const email = fixture.nativeElement.querySelector('#login-email') as HTMLInputElement;
    const password = fixture.nativeElement.querySelector('#login-password') as HTMLInputElement;
    email.value = 'gestion@pyrofetes.fr';
    email.dispatchEvent(new Event('input'));
    password.value = 'incorrect';
    password.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    fixture.nativeElement.querySelector('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    const http = TestBed.inject(HttpTestingController);
    const request = http.expectOne('/api/auth/login');
    request.flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.login-submit')?.textContent).not.toContain('Connexion');
    expect(compiled.querySelector('[role="alert"]')?.textContent).toBeTruthy();
    http.verify();
  });

  it('explains when an API request receives HTML instead of JSON', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance as unknown as { getErrorMessage: (error: unknown) => string };
    const error = new HttpErrorResponse({
      error: new SyntaxError('Unexpected token \'<\', "<!doctype ..." is not valid JSON'),
      status: 200,
      url: '/api/products',
    });

    expect(app.getErrorMessage(error)).toContain('HTML au lieu du JSON');
    expect(app.getErrorMessage(error)).toContain('/api/products');
    expect(app.getErrorMessage(error)).toContain('npm start');
  });

  it('exports inventory counts as an escaped French CSV', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance as unknown as {
      inventoryCsvContent: (inventory: {
        id: number;
        warehouseId: number;
        date: string;
        lines: { productReference: string; productName: string; theoreticalQuantity: number; countedQuantity: number; discrepancy: number }[];
      }) => string;
    };

    const csv = app.inventoryCsvContent({
      id: 12,
      warehouseId: 3,
      date: '2026-12-04',
      lines: [{
        productReference: 'PF-001',
        productName: 'Fontaine; "Étoile"',
        theoreticalQuantity: 10,
        countedQuantity: 8,
        discrepancy: -2,
      }],
    });

    expect(csv).toContain('\uFEFF"N° inventaire";"Dépôt";"Date";"Référence";"Article";"Stock théorique";"Quantité comptée";"Écart";"État"');
    expect(csv).toContain('"12";"Dépôt #3";"04/12/2026";"PF-001";"Fontaine; ""Étoile""";"10";"8";"-2";"En cours"');
  });
});
