import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { UserManagementComponent } from './user-management.component';

describe('UserManagementComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('pyro-fetes-access-token', 'access-token');
    TestBed.configureTestingModule({
      imports: [UserManagementComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('creates a user with the selected role and reloads the list', async () => {
    const fixture = TestBed.createComponent(UserManagementComponent);
    fixture.detectChanges();
    http.expectOne('/api/users').flush([]);
    http.expectOne('/api/roles').flush([{ id: 2, label: 'Gestionnaire' }]);
    await fixture.whenStable();
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      form: { firstName: string; lastName: string; email: string; password: string; roleIds: number[] };
      users: { email: string }[];
      isLoading: boolean;
      openCreate: () => void;
      saveUser: () => void;
    };
    component.openCreate();
    component.form = {
      firstName: 'Camille',
      lastName: 'Martin',
      email: 'camille@pyrofetes.fr',
      password: 'motdepasse',
      roleIds: [2],
    };
    component.saveUser();

    const createRequest = http.expectOne('/api/users');
    expect(createRequest.request.method).toBe('POST');
    expect(createRequest.request.body).toEqual({
      firstName: 'Camille',
      lastName: 'Martin',
      email: 'camille@pyrofetes.fr',
      password: 'motdepasse',
      roleIds: [2],
    });
    createRequest.flush({ id: 8, firstName: 'Camille', lastName: 'Martin', email: 'camille@pyrofetes.fr', roles: ['Gestionnaire'] });

    http.expectOne('/api/users').flush([{ id: 8, firstName: 'Camille', lastName: 'Martin', email: 'camille@pyrofetes.fr', roles: ['Gestionnaire'] }]);
    http.expectOne('/api/roles').flush([{ id: 2, label: 'Gestionnaire' }]);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.isLoading).toBe(false);
    expect(component.users).toHaveLength(1);
    expect(fixture.nativeElement.textContent).toContain('camille@pyrofetes.fr');
    expect(fixture.nativeElement.querySelector('.user-modal')).toBeNull();
  });
});