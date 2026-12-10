import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, Input, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { ApiRole, ApiUser, PyroApiService, UserPayload } from './api.service';

interface UserForm {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  roleIds: number[];
}

@Component({
  selector: 'app-user-management',
  imports: [CommonModule, FormsModule],
  templateUrl: './user-management.component.html',
  styleUrl: './user-management.component.css',
})
export class UserManagementComponent implements OnInit {
  @Input() currentUser: ApiUser | null = null;

  protected users: ApiUser[] = [];
  protected roles: ApiRole[] = [];
  protected searchTerm = '';
  protected isLoading = false;
  protected isSaving = false;
  protected deletingUserId: number | null = null;
  protected editingUserId: number | null = null;
  protected modalOpen = false;
  protected pendingDeleteUser: ApiUser | null = null;
  protected errorMessage = '';
  protected successMessage = '';
  protected form = this.emptyForm();

  constructor(private readonly api: PyroApiService, private readonly changeDetector: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.loadUsers();
  }

  protected get filteredUsers(): ApiUser[] {
    const term = this.searchTerm.trim().toLocaleLowerCase('fr-FR');
    return this.users.filter((user) => !term ||
      `${user.firstName} ${user.lastName} ${user.email} ${user.roles.join(' ')}`.toLocaleLowerCase('fr-FR').includes(term));
  }

  protected openCreate(): void {
    this.editingUserId = null;
    this.form = this.emptyForm();
    this.errorMessage = '';
    this.modalOpen = true;
  }

  protected openEdit(user: ApiUser): void {
    this.editingUserId = user.id;
    this.form = {
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      password: '',
      roleIds: this.roles.filter((role) => user.roles.includes(role.label)).map((role) => role.id),
    };
    this.errorMessage = '';
    this.modalOpen = true;
  }

  protected toggleRole(roleId: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.form.roleIds = checked
      ? [...new Set([...this.form.roleIds, roleId])]
      : this.form.roleIds.filter((id) => id !== roleId);
  }

  protected saveUser(): void {
    const firstName = this.form.firstName.trim();
    const lastName = this.form.lastName.trim();
    const email = this.form.email.trim();
    if (!firstName || !lastName || !email || (!this.editingUserId && this.form.password.length < 8)) return;

    const payload: UserPayload = { firstName, lastName, email, roleIds: [...this.form.roleIds] };
    this.isSaving = true;
    this.errorMessage = '';
    // La création exige un mot de passe; une modification réutilise le compte existant.
    const request = this.editingUserId
      ? this.api.updateUser(this.editingUserId, payload)
      : this.api.createUser({ ...payload, password: this.form.password });
    request.subscribe({
      next: () => {
        this.isSaving = false;
        this.modalOpen = false;
        this.successMessage = this.editingUserId ? 'Les informations du compte ont été mises à jour.' : 'Le compte utilisateur a été créé.';
        this.loadUsers();
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.isSaving = false;
        this.errorMessage = this.getErrorMessage(error);
        this.changeDetector.markForCheck();
      },
    });
  }

  protected requestDelete(user: ApiUser): void {
    // Empêche de lancer la suppression du compte actuellement connecté.
    if (user.id === this.currentUser?.id || this.deletingUserId !== null) return;
    this.pendingDeleteUser = user;
    this.errorMessage = '';
  }

  protected confirmDelete(): void {
    const user = this.pendingDeleteUser;
    if (!user || user.id === this.currentUser?.id) return;
    this.deletingUserId = user.id;
    this.errorMessage = '';
    this.api.deleteUser(user.id).subscribe({
      next: () => {
        this.deletingUserId = null;
        this.pendingDeleteUser = null;
        this.successMessage = 'Le compte utilisateur a été supprimé.';
        this.loadUsers();
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.deletingUserId = null;
        this.errorMessage = this.getErrorMessage(error);
        this.changeDetector.markForCheck();
      },
    });
  }

  protected isCurrentUser(user: ApiUser): boolean {
    return user.id === this.currentUser?.id;
  }

  protected loadUsers(): void {
    this.isLoading = true;
    this.errorMessage = '';
    this.changeDetector.markForCheck();
    // La liste et les rôles sont chargés ensemble pour afficher les affectations correctement.
    forkJoin({ users: this.api.users(), roles: this.api.roles() }).subscribe({
      next: ({ users, roles }) => {
        this.users = users;
        this.roles = roles;
        this.isLoading = false;
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.isLoading = false;
        this.errorMessage = this.getErrorMessage(error);
        this.changeDetector.markForCheck();
      },
    });
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as { message?: unknown; errors?: unknown } | null;
      if (typeof body?.message === 'string') return body.message;
      if (body?.errors && typeof body.errors === 'object') {
        const messages = Object.values(body.errors as Record<string, unknown>)
          .flatMap((value) => Array.isArray(value) ? value : [value])
          .find((value): value is string => typeof value === 'string');
        if (messages) return messages;
      }
      if (error.status === 409) return 'Cette action est impossible : le compte est peut-être associé à un historique.';
      if (error.status === 0) return 'Impossible de joindre l’API. Vérifiez la connexion puis réessayez.';
      return `La requête a échoué (${error.status}). Vérifiez les informations puis réessayez.`;
    }
    return 'Une erreur inattendue est survenue.';
  }

  private emptyForm(): UserForm {
    return { firstName: '', lastName: '', email: '', password: '', roleIds: [] };
  }
}