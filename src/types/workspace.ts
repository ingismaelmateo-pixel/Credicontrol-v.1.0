import type { Currency, ExpenseCategory } from './finance';

export type GeneralPaymentMethod =
  | 'Efectivo'
  | 'Tarjeta de Débito'
  | 'Transferencia bancaria'
  | 'Tarjeta de Crédito'
  | 'Billetera digital';

export const GENERAL_PAYMENT_METHODS: GeneralPaymentMethod[] = [
  'Efectivo',
  'Tarjeta de Débito',
  'Transferencia bancaria',
  'Tarjeta de Crédito',
  'Billetera digital',
];

export type ExpenseRecurrence = 'Único' | 'Semanal' | 'Quincenal' | 'Mensual';

export const EXPENSE_RECURRENCES: ExpenseRecurrence[] = [
  'Único',
  'Semanal',
  'Quincenal',
  'Mensual',
];

export type GeneralExpenseStatus = 'Pagado' | 'Pendiente';

export const GENERAL_EXPENSE_STATUSES: GeneralExpenseStatus[] = ['Pagado', 'Pendiente'];

export interface GeneralExpenseRecord {
  id: string;
  ownerId: string;
  date: string; // YYYY-MM-DD
  billingPeriod: string; // YYYY-MM
  description: string;
  merchant: string;
  category: ExpenseCategory;
  amountMinor: number;
  currency: Currency;
  paymentMethod: GeneralPaymentMethod;
  cardId?: string;
  recurrence: ExpenseRecurrence;
  status: GeneralExpenseStatus;
  notes: string;
  idempotencyKey: string;
  amountUnit: 'minor';
  attachmentName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SystemUserRole = 'Administrador' | 'Usuario' | 'Invitado';

export const SYSTEM_USER_ROLES: SystemUserRole[] = ['Administrador', 'Usuario', 'Invitado'];

export type TeamUserStatus = 'Activo' | 'Pendiente' | 'Inactivo';

export const TEAM_USER_STATUSES: TeamUserStatus[] = ['Activo', 'Pendiente', 'Inactivo'];

export interface UserPermissionSet {
  canRegisterExpenses: boolean;
  canViewReports: boolean;
  canManageBudgets: boolean;
  canManageCards: boolean;
  canManageUsers: boolean;
  canExportData: boolean;
}

export const PERMISSION_DEFINITIONS: Array<{
  key: keyof UserPermissionSet;
  label: string;
  description: string;
}> = [
  {
    key: 'canRegisterExpenses',
    label: 'Registrar gastos y consumos',
    description: 'Permite crear, editar y categorizar nuevos gastos en la cuenta.',
  },
  {
    key: 'canViewReports',
    label: 'Consultar reportes y análisis',
    description: 'Acceso a reportes financieros, gráficos y evolución de gastos.',
  },
  {
    key: 'canManageBudgets',
    label: 'Gestionar presupuestos y reservas',
    description: 'Configurar topes mensuales por categoría y reservas de pago.',
  },
  {
    key: 'canManageCards',
    label: 'Administrar tarjetas y pagos',
    description: 'Registrar tarjetas, pagos bancarios y conciliación de estados.',
  },
  {
    key: 'canManageUsers',
    label: 'Administrar usuarios y roles',
    description: 'Invitar usuarios, ajustar roles y activar o desactivar accesos.',
  },
  {
    key: 'canExportData',
    label: 'Exportar reportes y respaldos',
    description: 'Descargar archivos CSV, Excel, PDF y copias de seguridad JSON.',
  },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<SystemUserRole, UserPermissionSet> = {
  Administrador: {
    canRegisterExpenses: true,
    canViewReports: true,
    canManageBudgets: true,
    canManageCards: true,
    canManageUsers: true,
    canExportData: true,
  },
  Usuario: {
    canRegisterExpenses: true,
    canViewReports: true,
    canManageBudgets: false,
    canManageCards: false,
    canManageUsers: false,
    canExportData: true,
  },
  Invitado: {
    canRegisterExpenses: false,
    canViewReports: true,
    canManageBudgets: false,
    canManageCards: false,
    canManageUsers: false,
    canExportData: false,
  },
};

export interface TeamUserRecord {
  id: string;
  ownerId: string;
  name: string;
  email: string;
  role: SystemUserRole;
  status: TeamUserStatus;
  avatarColor: string;
  avatarInitials: string;
  photoUrl?: string;
  permissions: UserPermissionSet;
  lastActiveAt: string;
  notes: string;
  isPrimaryOwner?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type UserActivityKind =
  | 'session'
  | 'profile'
  | 'expense'
  | 'permissions'
  | 'security'
  | 'status';

export interface UserActivityRecord {
  id: string;
  ownerId: string;
  actorName: string;
  actionLabel: string;
  kind: UserActivityKind;
  targetUserId?: string;
  timestampIso: string;
  createdAt?: unknown;
}
