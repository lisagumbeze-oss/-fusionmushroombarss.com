import { cookies } from 'next/headers';

export type AdminRole = 'owner' | 'manager' | 'support' | 'staff' | 'readonly';

export type AdminPermission =
  | 'orders:email_customer'
  | 'orders:override_recipient'
  | 'orders:confirm_payment'
  | 'orders:bulk_email';

const ROLE_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  owner: [
    'orders:email_customer',
    'orders:override_recipient',
    'orders:confirm_payment',
    'orders:bulk_email',
  ],
  manager: ['orders:email_customer', 'orders:confirm_payment', 'orders:bulk_email'],
  support: ['orders:email_customer'],
  staff: [],
  readonly: [],
};

export interface AdminContext {
  authenticated: boolean;
  userId: string;
  email: string;
  role: AdminRole;
  permissions: AdminPermission[];
}

export function isAdminOrderUpdatesEnabled(): boolean {
  return process.env.ADMIN_ORDER_UPDATES_ENABLED !== 'false';
}

export function isBulkOrderEmailsEnabled(): boolean {
  return process.env.ADMIN_ORDER_UPDATES_BULK_ENABLED === 'true';
}

export function getPermissionsForRole(role: AdminRole): AdminPermission[] {
  return ROLE_PERMISSIONS[role] || [];
}

export function hasPermission(role: AdminRole, permission: AdminPermission): boolean {
  return getPermissionsForRole(role).includes(permission);
}

/**
 * Resolves the authenticated admin context from cookies (and optional test header in non-prod).
 * Enforces server-side authentication and role-based permissions.
 */
export async function getAdminContext(request?: Request): Promise<AdminContext> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get('admin_session');
  const authenticated = sessionCookie?.value === 'true';

  if (!authenticated) {
    return {
      authenticated: false,
      userId: 'anonymous',
      email: '',
      role: 'readonly',
      permissions: [],
    };
  }

  const rawRole = (
    cookieStore.get('admin_role')?.value ||
    (process.env.NODE_ENV !== 'production' ? request?.headers.get('x-admin-role') : null) ||
    process.env.ADMIN_DEFAULT_ROLE ||
    'owner'
  ).toLowerCase() as AdminRole;

  const validRoles: AdminRole[] = ['owner', 'manager', 'support', 'staff', 'readonly'];
  const role: AdminRole = validRoles.includes(rawRole) ? rawRole : 'owner';

  const adminEmail =
    cookieStore.get('admin_email')?.value ||
    process.env.ADMIN_EMAIL ||
    process.env.RESEND_TO_EMAIL ||
    'sales@fusionmushroombarss.com';

  const userId =
    cookieStore.get('admin_user_id')?.value ||
    `admin:${adminEmail.toLowerCase()}`;

  return {
    authenticated: true,
    userId,
    email: adminEmail,
    role,
    permissions: getPermissionsForRole(role),
  };
}

export async function requireAdminPermission(
  permission: AdminPermission,
  request?: Request
): Promise<{ ok: true; admin: AdminContext } | { ok: false; status: number; error: string }> {
  if (!isAdminOrderUpdatesEnabled()) {
    return {
      ok: false,
      status: 403,
      error: 'Admin order update emails are currently disabled by feature flag.',
    };
  }

  const admin = await getAdminContext(request);
  if (!admin.authenticated) {
    return { ok: false, status: 401, error: 'Unauthorized: admin session required.' };
  }

  if (!hasPermission(admin.role, permission)) {
    return {
      ok: false,
      status: 403,
      error: `Forbidden: role "${admin.role}" lacks required permission "${permission}".`,
    };
  }

  return { ok: true, admin };
}
