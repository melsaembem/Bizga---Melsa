export const DEFAULT_MONTHLY_PLATFORM_FEE = 25000;
export const BILLING_SETTINGS_ID = "business_billing";
export const BILLING_DUE_WINDOW_DAYS = 7;

export interface BusinessBillingRecord {
  approvedAt?: string | null;
  lastPaymentDate?: string | null;
}

export type BusinessBillingMap = Record<string, BusinessBillingRecord>;

export type BillingCycleState = "paid" | "due_soon" | "overdue";

export interface BusinessBillingInfo {
  approvedAt: string | null;
  anchorDate: Date | null;
  anchorDay: number | null;
  nextDueDate: Date | null;
  lastPaymentDate: Date | null;
  daysUntilDue: number | null;
  state: BillingCycleState;
  statusLabel: string;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function getClampedMonthlyDate(baseDate: Date, monthsToAdd: number): Date {
  const rawMonth = baseDate.getMonth() + monthsToAdd;
  const targetYear = baseDate.getFullYear() + Math.floor(rawMonth / 12);
  const targetMonth = ((rawMonth % 12) + 12) % 12;
  const clampedDay = Math.min(baseDate.getDate(), daysInMonth(targetYear, targetMonth));
  return new Date(targetYear, targetMonth, clampedDay);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return next;
}

export function formatBillingDate(date: Date | string | null | undefined): string {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) && amount >= 0 ? amount : DEFAULT_MONTHLY_PLATFORM_FEE;
  return `Rp ${new Intl.NumberFormat("id-ID").format(Math.round(safe))}`;
}

export function computeBusinessBillingInfo(params: {
  approvedAt?: string | null;
  createdAt?: string | null;
  lastPaymentDate?: string | null;
  now?: Date;
}): BusinessBillingInfo {
  const now = startOfDay(params.now ?? new Date());
  const effectiveApprovedIso = params.approvedAt || params.createdAt || null;

  if (!effectiveApprovedIso) {
    return {
      approvedAt: null,
      anchorDate: null,
      anchorDay: null,
      nextDueDate: null,
      lastPaymentDate: null,
      daysUntilDue: null,
      state: "paid",
      statusLabel: "Aktif",
    };
  }

  const parsedAnchor = new Date(effectiveApprovedIso);
  if (Number.isNaN(parsedAnchor.getTime())) {
    return {
      approvedAt: null,
      anchorDate: null,
      anchorDay: null,
      nextDueDate: null,
      lastPaymentDate: null,
      daysUntilDue: null,
      state: "paid",
      statusLabel: "Aktif",
    };
  }

  const anchorDate = startOfDay(parsedAnchor);
  const anchorDay = anchorDate.getDate();

  const parsedLastPayment = params.lastPaymentDate
    ? new Date(params.lastPaymentDate)
    : null;
  const lastPaymentDate =
    parsedLastPayment && !Number.isNaN(parsedLastPayment.getTime())
      ? startOfDay(parsedLastPayment)
      : null;

  // Cycle 1 starts 1 month after first approval ("buat bulan depannya")
  let nextDueDate = getClampedMonthlyDate(anchorDate, 1);

  for (let cycle = 1; cycle <= 240; cycle++) {
    const cycleDue = getClampedMonthlyDate(anchorDate, cycle);
    const earlyWindowStart = addDays(cycleDue, -BILLING_DUE_WINDOW_DAYS);
    const isCyclePaid =
      lastPaymentDate !== null && lastPaymentDate.getTime() >= earlyWindowStart.getTime();

    if (!isCyclePaid) {
      nextDueDate = cycleDue;
      break;
    }
    nextDueDate = getClampedMonthlyDate(anchorDate, cycle + 1);
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  const daysUntilDue = Math.round(
    (nextDueDate.getTime() - now.getTime()) / msPerDay
  );

  let state: BillingCycleState = "paid";
  let statusLabel = "Lunas";

  if (daysUntilDue < 0) {
    state = "overdue";
    const overdueDays = Math.abs(daysUntilDue);
    statusLabel = `Terlambat ${overdueDays} hari`;
  } else if (daysUntilDue === 0) {
    state = "overdue";
    statusLabel = "Jatuh Tempo Hari Ini";
  } else if (daysUntilDue <= BILLING_DUE_WINDOW_DAYS) {
    state = "due_soon";
    statusLabel = `Tagihan H-${daysUntilDue}`;
  }

  return {
    approvedAt: effectiveApprovedIso,
    anchorDate,
    anchorDay,
    nextDueDate,
    lastPaymentDate,
    daysUntilDue,
    state,
    statusLabel,
  };
}
