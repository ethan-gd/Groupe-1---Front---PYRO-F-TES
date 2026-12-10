import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiUser, PyroApiService } from './api.service';

describe('PyroApiService', () => {
  let api: PyroApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(PyroApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('stores the access token and user returned by the login endpoint', () => {
    const user: ApiUser = {
      id: 7,
      email: 'gestion@pyrofetes.fr',
      firstName: 'Camille',
      lastName: 'Martin',
      roles: ['Gestionnaire'],
    };
    let returnedUser: ApiUser | undefined;

    api.login(user.email, 'secret').subscribe((response) => returnedUser = response);

    const request = http.expectOne('/api/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ email: user.email, password: 'secret' });
    request.flush({ accessToken: 'access-token', refreshToken: 'refresh-token', expiresInSeconds: 3600, user });

    expect(returnedUser).toEqual(user);
    expect(api.isAuthenticated).toBe(true);
    expect(api.currentUser).toEqual(user);
  });

  it('sends a transfer with source and destination warehouses and the bearer token', () => {
    localStorage.setItem('pyro-fetes-access-token', 'access-token');
    api.createMovement({
      type: 'transfer',
      productId: 12,
      sourceWarehouseId: 3,
      targetWarehouseId: 8,
      quantity: 5,
    }).subscribe();

    const request = http.expectOne('/api/stock-movements/transfer');
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('Authorization')).toBe('Bearer access-token');
    expect(request.request.body).toEqual({
      productId: 12,
      sourceWarehouseId: 3,
      targetWarehouseId: 8,
      quantity: 5,
    });
    request.flush({ id: 1 });
  });

  it('wraps inventory line data in the DTO object expected by the API', () => {
    api.addInventoryLine(12, 4, { productId: 7 }).subscribe();

    const request = http.expectOne('/api/inventories/12/lines');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ dto: { productId: 7, countedQuantity: 4 } });
    request.flush({ productId: 7, articleId: 9, productReference: 'PF-009', productName: 'Fontaine', theoreticalQuantity: 2, countedQuantity: 4, discrepancy: 2 });
  });

  it('uses the consumable endpoints without the API prefix defined on the backend', () => {
    api.consumables().subscribe();
    const listRequest = http.expectOne('/consumables/GetConsumable');
    expect(listRequest.request.method).toBe('GET');
    listRequest.flush([]);

    api.createConsumable({ reference: 'C-001', name: 'Câble', category: 'Électricité', unitOfMeasurement: 'm' }).subscribe();
    const createRequest = http.expectOne('/consumables/CreateConsumable');
    expect(createRequest.request.method).toBe('POST');
    createRequest.flush({ id: 1, reference: 'C-001', name: 'Câble', category: 'Électricité', unitOfMeasurement: 'm' });
  });

  it('uses the user and role endpoints with the API request contracts', () => {
    localStorage.setItem('pyro-fetes-access-token', 'access-token');
    const user = { id: 7, email: 'equipe@pyrofetes.fr', firstName: 'Camille', lastName: 'Martin', roles: ['Gestionnaire'] };
    const payload = { email: user.email, firstName: user.firstName, lastName: user.lastName, roleIds: [2] };

    api.users().subscribe();
    const listRequest = http.expectOne('/api/users');
    expect(listRequest.request.method).toBe('GET');
    expect(listRequest.request.headers.get('Authorization')).toBe('Bearer access-token');
    listRequest.flush([user]);

    api.roles().subscribe();
    const rolesRequest = http.expectOne('/api/roles');
    expect(rolesRequest.request.method).toBe('GET');
    rolesRequest.flush([{ id: 2, label: 'Gestionnaire' }]);

    api.createUser({ ...payload, password: 'motdepasse' }).subscribe();
    const createRequest = http.expectOne('/api/users');
    expect(createRequest.request.method).toBe('POST');
    expect(createRequest.request.body).toEqual({ ...payload, password: 'motdepasse' });
    createRequest.flush(user);

    api.updateUser(user.id, payload).subscribe();
    const updateRequest = http.expectOne('/api/users/7');
    expect(updateRequest.request.method).toBe('PUT');
    expect(updateRequest.request.body).toEqual({ dto: payload });
    updateRequest.flush(user);

    api.deleteUser(user.id).subscribe();
    const deleteRequest = http.expectOne('/api/users/7');
    expect(deleteRequest.request.method).toBe('DELETE');
    deleteRequest.flush(null, { status: 204, statusText: 'No Content' });
  });
});