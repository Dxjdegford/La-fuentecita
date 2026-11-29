import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Shield,
  Trash2,
  User,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { AppUser, UserRole } from '../types/operations';
import {
  changeMyPassword,
  createManagedUser,
  deleteManagedUser,
  fetchManagedUsers,
  updateManagedUser,
} from '../services/appAuth';
import { formatShortDate } from '../utils/formatters';

interface UsersManagementViewProps {
  currentUser: AppUser;
  onNotify: (message: string) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  gerente: 'Gerente',
  operador: 'Operador',
};

export function UsersManagementView({
  currentUser,
  onNotify,
}: UsersManagementViewProps) {
  const isAdmin = currentUser.role === 'admin';
  const [users, setUsers] = useState<AppUser[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Change own password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Create / Edit User modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [formUsername, setFormUsername] = useState('');
  const [formDisplayName, setFormDisplayName] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('gerente');
  const [formPassword, setFormPassword] = useState('');
  const [isSavingUser, setIsSavingUser] = useState(false);

  // Delete confirmation state
  const [userToDelete, setUserToDelete] = useState<AppUser | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchManagedUsers();
      setUsers(list);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los usuarios del sistema.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleChangeMyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (newPassword !== confirmNewPassword) {
      setPasswordError('La confirmación de la nueva contraseña no coincide.');
      return;
    }
    setIsChangingPassword(true);
    try {
      await changeMyPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onNotify('Contraseña actualizada correctamente.');
    } catch (err) {
      setPasswordError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar tu contraseña.'
      );
    } finally {
      setIsChangingPassword(false);
    }
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setFormUsername('');
    setFormDisplayName('');
    setFormRole('gerente');
    setFormPassword('');
    setErrorMsg(null);
    setUserModalOpen(true);
  };

  const openEditModal = (u: AppUser) => {
    setEditingUser(u);
    setFormUsername(u.username);
    setFormDisplayName(u.displayName);
    setFormRole(u.role);
    setFormPassword('');
    setErrorMsg(null);
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingUser(true);
    setErrorMsg(null);
    try {
      if (editingUser) {
        await updateManagedUser(editingUser.id, {
          displayName: formDisplayName.trim(),
          role: formRole,
          active: editingUser.active,
          ...(formPassword.trim() ? { password: formPassword } : {}),
        });
        onNotify(`Usuario "@${editingUser.username}" actualizado.`);
      } else {
        await createManagedUser({
          username: formUsername.trim().toLowerCase(),
          displayName: formDisplayName.trim(),
          role: formRole,
          password: formPassword,
        });
        onNotify(`Usuario "@${formUsername.trim().toLowerCase()}" creado.`);
      }
      setUserModalOpen(false);
      await loadUsers();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Error al guardar usuario.'
      );
    } finally {
      setIsSavingUser(false);
    }
  };

  const handleToggleActive = async (u: AppUser) => {
    setErrorMsg(null);
    try {
      await updateManagedUser(u.id, {
        displayName: u.displayName,
        role: u.role,
        active: !u.active,
      });
      onNotify(
        u.active
          ? `Cuenta "@${u.username}" desactivada.`
          : `Cuenta "@${u.username}" activada.`
      );
      await loadUsers();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo cambiar el estado.'
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!userToDelete) return;
    setIsDeleting(true);
    setErrorMsg(null);
    try {
      await deleteManagedUser(userToDelete.id);
      onNotify(`Usuario "@${userToDelete.username}" eliminado.`);
      setUserToDelete(null);
      await loadUsers();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo eliminar el usuario.'
      );
      setUserToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const activeCount = users.filter((u) => u.active).length;
  const adminCount = users.filter((u) => u.role === 'admin' && u.active).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heritage text-2xl font-semibold text-[#1b1c18] sm:text-3xl">
            {isAdmin ? 'Usuarios y Accesos' : 'Mi Cuenta'}
          </h1>
          <p className="mt-1 text-sm text-[#444840]">
            {isAdmin
              ? 'Administra las cuentas de acceso al panel, contraseñas iniciales y roles de tu equipo.'
              : 'Consulta tu perfil autorizado y cambia tu contraseña personal.'}
          </p>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#334529] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#27361f] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Crear Usuario
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#a83b2e]/30 bg-[#ffdad6]/60 px-4 py-3 text-sm text-[#93000a]">
          {errorMsg}
        </div>
      )}

      {/* Tarjeta de sesión actual */}
      <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f0eee7] text-[#334529]">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <p className="text-base font-semibold text-[#1b1c18]">
                {currentUser.displayName}
              </p>
              <p className="text-xs text-[#444840]">
                Usuario: <span className="font-semibold">@{currentUser.username}</span>{' '}
                · Rol:{' '}
                <span className="font-semibold">
                  {ROLE_LABELS[currentUser.role]}
                </span>
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#476c46]">
            <CheckCircle2 className="h-4 w-4" />
            Sesión verificada
          </span>
        </div>
      </div>

      {/* Cambio de contraseña personal */}
      <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-card">
        <div className="flex items-center gap-2.5 border-b border-[#e4dec3] pb-4">
          <KeyRound className="h-5 w-5 text-[#334529]" />
          <div>
            <h2 className="font-heritage text-lg font-semibold text-[#1b1c18]">
              Cambiar mi contraseña
            </h2>
            <p className="text-xs text-[#74786f]">
              Actualiza la clave con la que inicias sesión en el panel
            </p>
          </div>
        </div>

        {currentUser.isEnvAdmin && currentUser.id === 'env_admin' ? (
          <p className="mt-4 text-xs text-[#444840]">
            Esta cuenta usa la contraseña principal definida en la configuración de secretos del servidor (`ADMIN_PASSWORD`).
          </p>
        ) : (
          <form
            onSubmit={handleChangeMyPassword}
            className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3"
          >
            {passwordError && (
              <div className="rounded-xl border border-[#a83b2e]/30 bg-[#ffdad6]/60 px-4 py-2.5 text-xs text-[#93000a] sm:col-span-3">
                {passwordError}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#1b1c18]">
                Contraseña actual
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 text-sm outline-none focus:border-[#334529]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1b1c18]">
                Nueva contraseña
              </label>
              <input
                type="password"
                required
                minLength={6}
                maxLength={128}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 text-sm outline-none focus:border-[#334529]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#1b1c18]">
                Confirmar nueva contraseña
              </label>
              <input
                type="password"
                required
                minLength={6}
                maxLength={128}
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Repite la nueva clave"
                className="mt-1.5 min-h-[42px] w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 text-sm outline-none focus:border-[#334529]"
              />
            </div>
            <div className="flex justify-end sm:col-span-3">
              <button
                type="submit"
                disabled={isChangingPassword}
                className="min-h-[42px] rounded-lg border border-[#4a5d3f] bg-[#fcfbf7] px-5 py-2 text-xs font-semibold text-[#334529] transition-colors hover:bg-[#f0eee7] disabled:opacity-60"
              >
                {isChangingPassword
                  ? 'Actualizando...'
                  : 'Actualizar contraseña'}
              </button>
            </div>
          </form>
        )}
      </div>

      {isAdmin && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
              <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
                Cuentas Registradas
              </p>
              <p className="mt-2 font-heritage text-3xl font-semibold text-[#1b1c18] tabular-nums">
                {users.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
              <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
                Cuentas Activas
              </p>
              <p className="mt-2 font-heritage text-3xl font-semibold text-[#476c46] tabular-nums">
                {activeCount}
              </p>
            </div>
            <div className="rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] p-5 elevation-card">
              <p className="text-xs font-semibold tracking-wider text-[#444840] uppercase">
                Administradores
              </p>
              <p className="mt-2 font-heritage text-3xl font-semibold text-[#1b1c18] tabular-nums">
                {adminCount}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-[#e4dec3] bg-[#fcfbf7] elevation-card">
            {isLoading ? (
              <div className="h-[200px] animate-pulse bg-[#fcfbf7]" />
            ) : users.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-[#444840]">
                Aún no hay usuarios adicionales registrados. Crea cuentas para tu equipo con «Crear Usuario».
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b-[1.5px] border-[#e4dec3] bg-[#f0eee7] text-xs font-semibold tracking-wider text-[#444840] uppercase">
                      <th className="px-5 py-3">Nombre y Usuario</th>
                      <th className="px-4 py-3">Rol</th>
                      <th className="px-4 py-3">Estado</th>
                      <th className="px-4 py-3">Último Acceso</th>
                      <th className="px-5 py-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e4dec3]/70">
                    {users.map((u) => (
                      <tr
                        key={u.id}
                        className="transition-colors hover:bg-[#f4efe6]"
                      >
                        <td className="px-5 py-3.5">
                          <div className="font-semibold text-[#1b1c18]">
                            {u.displayName}
                          </div>
                          <div className="text-xs text-[#74786f]">
                            @{u.username}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-medium text-[#1b1c18]">
                          {ROLE_LABELS[u.role]}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {u.active ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#476c46]">
                              <UserCheck className="h-3.5 w-3.5" />
                              Activo
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#a83b2e]">
                              <UserX className="h-3.5 w-3.5" />
                              Inactivo
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#444840] tabular-nums">
                          {u.lastLoginAt
                            ? formatShortDate(u.lastLoginAt.slice(0, 10))
                            : 'Sin accesos aún'}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {u.id !== currentUser.id && (
                              <button
                                type="button"
                                onClick={() => handleToggleActive(u)}
                                className="rounded-lg border border-[#d8d1c0] bg-[#faf8f3] px-2.5 py-1.5 text-xs font-semibold text-[#1b1c18] hover:bg-[#eae8e1]"
                              >
                                {u.active ? 'Desactivar' : 'Activar'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#444840] hover:bg-[#e4e2dc] hover:text-[#1b1c18]"
                              title="Editar usuario, rol o contraseña"
                              aria-label={`Editar ${u.username}`}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            {u.id !== currentUser.id && (
                              <button
                                type="button"
                                onClick={() => setUserToDelete(u)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#a83b2e] hover:bg-[#ffdad6]"
                                title="Eliminar usuario"
                                aria-label={`Eliminar ${u.username}`}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal Crear / Editar Usuario */}
      {userModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b1c18]/45 px-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-dialog">
            <div className="flex items-center justify-between">
              <h2 className="font-heritage text-xl font-semibold text-[#1b1c18]">
                {editingUser ? 'Editar Usuario' : 'Crear Nuevo Usuario'}
              </h2>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-[#444840] hover:bg-[#f0eee7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1b1c18]">
                  Nombre de usuario
                </label>
                <div className="relative mt-1">
                  <User className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#74786f]" />
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={32}
                    disabled={Boolean(editingUser)}
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="ej. carlos.caja"
                    className="w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] py-2.5 pr-3.5 pl-10 text-sm outline-none focus:border-[#334529] disabled:opacity-60"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1b1c18]">
                  Nombre completo
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={60}
                  value={formDisplayName}
                  onChange={(e) => setFormDisplayName(e.target.value)}
                  placeholder="Ej. Carlos Mendoza"
                  className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm outline-none focus:border-[#334529]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1b1c18]">
                  Rol en el sistema
                </label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value as UserRole)}
                  className="mt-1 w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] px-3.5 py-2.5 text-sm outline-none focus:border-[#334529]"
                >
                  <option value="admin">
                    Administrador (control total y gestión de usuarios)
                  </option>
                  <option value="gerente">
                    Gerente (operación, inventario, caja y datos de pago)
                  </option>
                  <option value="operador">
                    Operador (consulta y captura diaria)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1b1c18]">
                  {editingUser
                    ? 'Nueva contraseña (opcional)'
                    : 'Contraseña inicial (mínimo 6 caracteres)'}
                </label>
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#74786f]" />
                  <input
                    type="password"
                    required={!editingUser}
                    minLength={editingUser && !formPassword ? undefined : 6}
                    maxLength={128}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder={
                      editingUser
                        ? 'Dejar vacío para mantener actual'
                        : '••••••••'
                    }
                    className="w-full rounded-lg border-[1.5px] border-[#d8d1c0] bg-[#faf8f3] py-2.5 pr-3.5 pl-10 text-sm outline-none focus:border-[#334529]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="min-h-[44px] rounded-lg border border-[#4a5d3f] px-5 py-2 text-sm font-semibold text-[#334529]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSavingUser}
                  className="min-h-[44px] rounded-lg bg-[#334529] px-5 py-2 text-sm font-semibold text-white hover:bg-[#27361f] disabled:opacity-60"
                >
                  {isSavingUser ? 'Guardando...' : 'Guardar Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmar Eliminación de Usuario */}
      {userToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b1c18]/45 px-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#e4dec3] bg-[#fcfbf7] p-6 elevation-dialog">
            <h2 className="font-heritage text-xl font-semibold text-[#1b1c18]">
              ¿Eliminar usuario?
            </h2>
            <p className="mt-2 text-sm text-[#444840]">
              La cuenta de{' '}
              <span className="font-semibold text-[#1b1c18]">
                {userToDelete.displayName} (@{userToDelete.username})
              </span>{' '}
              perderá acceso inmediatamente al panel administrativo.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setUserToDelete(null)}
                disabled={isDeleting}
                className="min-h-[44px] rounded-lg border border-[#4a5d3f] px-5 py-2 text-sm font-semibold text-[#334529]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="min-h-[44px] rounded-lg bg-[#a83b2e] px-5 py-2 text-sm font-semibold text-white hover:bg-[#8d2f24] disabled:opacity-60"
              >
                {isDeleting ? 'Eliminando...' : 'Eliminar cuenta'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
