"use client";

import type { InputHTMLAttributes } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatInvoiceType, formatDate as formatBillingDate } from "@/lib/billing";
import type {
  DashboardData,
  BillingCycle,
  Invoice,
  InvoiceCarryover,
  InvoiceItem,
  InvoiceType,
  Payment,
  Tenant,
} from "@/lib/types";

export type WorkspaceTab =
  | "overview"
  | "cycles"
  | "tenants"
  | "meters"
  | "invoices"
  | "payments"
  | "reports"
  | "settings";

export type UploadResult = {
  url: string;
  publicId?: string;
  assetId?: string;
  version?: number;
  width?: number;
  height?: number;
};

export const statusText: Record<Invoice["status"], string> = {
  draft: "ร่าง",
  issued: "รอชำระ",
  partial: "จ่ายบางส่วน",
  paid: "จ่ายครบ",
  overdue: "เกินกำหนด",
  void: "ยกเลิก",
};

export const statusClass: Record<Invoice["status"], string> = {
  draft: "bg-muted text-muted-foreground",
  issued: "bg-[var(--tone-info-soft)] text-[var(--tone-info)]",
  partial: "bg-[var(--tone-warn-soft)] text-[var(--tone-warn)]",
  paid: "bg-[var(--tone-ok-soft)] text-[var(--tone-ok)]",
  overdue: "bg-[var(--tone-danger-soft)] text-[var(--tone-danger)]",
  void: "bg-muted text-muted-foreground",
};

export const methodText: Record<Payment["method"], string> = {
  cash: "เงินสด",
  bank_transfer: "โอนธนาคาร",
  promptpay: "พร้อมเพย์",
  other: "อื่น ๆ",
};

export const cycleStatusText: Record<BillingCycle["status"], string> = {
  draft: "ร่าง",
  open: "เปิดใช้งาน",
  closed: "ปิดแล้ว",
};

export const cycleStatusClass: Record<BillingCycle["status"], string> = {
  draft: "bg-muted text-muted-foreground",
  open: "bg-[var(--tone-ok-soft)] text-[var(--tone-ok)]",
  closed: "bg-muted text-muted-foreground",
};

export function tabHref(tab: WorkspaceTab) {
  return tab === "overview" ? "/" : `/?tab=${tab}`;
}

export type FormSource = HTMLFormElement | FormData;

export function field(form: FormSource, name: string) {
  const formData = form instanceof FormData ? form : new FormData(form);
  return String(formData.get(name) ?? "").trim();
}

export function amountField(form: FormSource, name: string) {
  return Number(field(form, name).replace(/,/g, "")) || 0;
}

export type FuelTripFormRow = {
  id: string;
  date: string;
  label: string;
  quantity: string;
  unitPrice: string;
};

export type FuelTripPayloadItem = {
  date: string;
  label: string;
  quantity: number;
  unitPrice: number;
};

export type FuelCarryoverFormRow = {
  id: string;
  sourceInvoiceId?: string;
  sourceInvoiceNo?: string;
  label: string;
  periodLabel: string;
  quantity: string;
  unitPrice: string;
  amount: string;
};

export type FuelCarryoverPayloadItem = {
  sourceInvoiceId?: string;
  sourceInvoiceNo?: string;
  label: string;
  periodLabel: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  includedInTotal: boolean;
};

export type InvoiceEditFormRow = {
  id: string;
  itemId?: string;
  type: InvoiceType;
  description: string;
  quantity: string;
  unitPrice: string;
  meterReadingId?: string;
  serviceDate?: string;
  tripLabel?: string;
  displayOrder?: number;
};

export type InvoiceEditPayloadItem = {
  itemId?: string;
  type: InvoiceType;
  description: string;
  quantity: number;
  unitPrice: number;
  meterReadingId?: string;
  serviceDate?: string;
  tripLabel?: string;
  displayOrder?: number;
};

export const editableInvoiceTypes: InvoiceType[] = [
  "rent",
  "electricity",
  "fuel_transport",
  "other",
];

export const sampleTenantsForDemo: Tenant[] = [
  {
    id: "tenant-bnt",
    code: "BNT",
    name: "บริษัท บีเอ็นที เอ็กซ์เพรส จำกัด (สำนักงานใหญ่)",
    contactName: "",
    taxId: "0505562019812",
    phone: "",
    email: "",
    billingAddress:
      "เลขที่ 8 หมู่ที่ 4 ตำบลหนองป่าครั่ง\nอำเภอเมืองเชียงใหม่ จังหวัดเชียงใหม่ 50000",
    vatEnabled: true,
    status: "active",
  },
  {
    id: "tenant-lazada",
    code: "LAZADA",
    name: "บริษัท ลาซาด้า เอ็กซ์เพรส จำกัด (สำนักงานใหญ่)",
    contactName: "",
    taxId: "0-1055-58080-77-8",
    phone: "",
    email: "",
    billingAddress:
      "689 อาคารภิรัช ชั้นที่ 29 ห้องเลขที่ 2904-2906 ซ.สุขุมวิท 35\nถ.สุขุมวิท แขวงคลองตันเหนือ เขตวัฒนา กรุงเทพมหานคร 10110",
    vatEnabled: true,
    status: "active",
  },
  {
    id: "tenant-flash",
    code: "FLASH",
    name: "บริษัท แฟลช เอ็กซ์เพรส จำกัด สำนักงานใหญ่",
    contactName: "",
    taxId: "0105560159254",
    phone: "",
    email: "",
    billingAddress:
      "เลขที่ 161 อาคารยูนิลีเวอร์ เฮ้าส์ ชั้นที่ 7 และ 8 ถนนพระรามเก้า\nแขวงห้วยขวาง เขตห้วยขวาง กรุงเทพมหานคร 10310",
    vatEnabled: true,
    status: "active",
  },
  {
    id: "tenant-taifah",
    code: "TAIFAH",
    name: "หจก. ใต้ฟ้าปิโตรเลียม",
    contactName: "",
    taxId: "",
    phone: "",
    email: "",
    billingAddress: "",
    vatEnabled: true,
    status: "active",
  },
  {
    id: "tenant-daopaisaan",
    code: "DAOPAISAAN",
    name: "ดาวไพศาล",
    contactName: "",
    taxId: "",
    phone: "",
    email: "",
    billingAddress: "",
    vatEnabled: true,
    status: "active",
  },
];

export function getDefaultFuelTransportUnitPrice(
  tenant?: Pick<Tenant, "code" | "name"> | null,
) {
  const code = tenant?.code.toUpperCase();
  const name = tenant?.name ?? "";

  if (code === "TAIFAH" || name.includes("ใต้ฟ้า")) return "0.29";
  if (code === "DAOPAISAAN" || name.includes("ดาวไพศาล")) return "0.21";
  return "0.21";
}

export function createFuelTripRow(
  defaultDate: string,
  index: number,
  unitPrice = "0.21",
): FuelTripFormRow {
  return {
    id: createId("fuel-trip"),
    date: defaultDate,
    label: `รอบวิ่ง ${index + 1}`,
    quantity: "",
    unitPrice,
  };
}

export function normalizeFuelTripRows(rows: FuelTripFormRow[]): FuelTripPayloadItem[] {
  return rows
    .map((row, index) => {
      const quantity = Number(String(row.quantity).replace(/,/g, "")) || 0;
      const unitPrice = Number(String(row.unitPrice).replace(/,/g, "")) || 0;

      return {
        date: row.date,
        label: row.label.trim() || `รอบวิ่ง ${index + 1}`,
        quantity,
        unitPrice,
      };
    });
}

export function createFuelCarryoverRow(
  index: number,
  input?: Partial<FuelCarryoverFormRow>,
): FuelCarryoverFormRow {
  const quantity = Number(String(input?.quantity ?? "0").replace(/,/g, "")) || 0;
  const unitPrice = Number(String(input?.unitPrice ?? "0").replace(/,/g, "")) || 0;
  const amount =
    Number(String(input?.amount ?? "").replace(/,/g, "")) ||
    quantity * unitPrice;

  return {
    id: createId("fuel-carryover"),
    sourceInvoiceId: input?.sourceInvoiceId,
    sourceInvoiceNo: input?.sourceInvoiceNo,
    label: input?.label?.trim() || `ยอดค้าง ${index + 1}`,
    periodLabel: input?.periodLabel?.trim() || "",
    quantity: input?.quantity ?? "",
    unitPrice: input?.unitPrice ?? "",
    amount: amount ? String(amount) : "",
  };
}

export function normalizeFuelCarryoverRows(
  rows: FuelCarryoverFormRow[],
  includedInTotal: boolean,
): FuelCarryoverPayloadItem[] {
  return rows.map((row, index) => {
    const quantity = Math.max(Math.round(Number(row.quantity) || 0), 0);
    const unitPrice = Number(String(row.unitPrice).replace(/,/g, "")) || 0;
    const typedAmount = Number(String(row.amount).replace(/,/g, "")) || 0;
    const amount = typedAmount || quantity * unitPrice;

    return {
      sourceInvoiceId: row.sourceInvoiceId,
      sourceInvoiceNo: row.sourceInvoiceNo,
      label: row.label.trim() || `ยอดค้าง ${index + 1}`,
      periodLabel: row.periodLabel.trim(),
      quantity,
      unitPrice,
      amount,
      includedInTotal: row.sourceInvoiceId ? false : includedInTotal,
    };
  }).filter((row) => row.amount > 0);
}

export function resolveFuelItemDisplayLabel(
  item: Pick<InvoiceItem, "description" | "tripLabel">,
): string {
  const tripLabel = item.tripLabel?.trim() ?? "";
  const description = item.description?.trim() ?? "";

  if (!tripLabel) return description;
  if (!description) return tripLabel;
  if (description === tripLabel) return tripLabel;
  if (
    description === `ค่าขนส่งน้ำมัน ${tripLabel}` ||
    description.startsWith(`ค่าขนส่งน้ำมัน ${tripLabel} `)
  ) {
    return tripLabel;
  }

  return description;
}

export function createInvoiceEditRow(
  item?: InvoiceItem,
  defaults?: {
    type?: InvoiceType;
    serviceDate?: string;
    unitPrice?: number | string;
    quantity?: number | string;
    tripLabel?: string;
    description?: string;
  },
): InvoiceEditFormRow {
  const type =
    item?.type && editableInvoiceTypes.includes(item.type)
      ? item.type
      : defaults?.type && editableInvoiceTypes.includes(defaults.type)
        ? defaults.type
        : "other";
  const fuelLabel =
    type === "fuel_transport"
      ? item
        ? resolveFuelItemDisplayLabel(item)
        : defaults?.description ?? defaults?.tripLabel ?? ""
      : "";

  return {
    id: createId("invoice-edit-row"),
    itemId: item?.id,
    type,
    description:
      type === "fuel_transport"
        ? fuelLabel
        : item?.description ?? defaults?.description ?? "",
    quantity:
      item?.quantity !== undefined
        ? String(item.quantity)
        : defaults?.quantity !== undefined
          ? String(defaults.quantity)
          : "1",
    unitPrice:
      item?.unitPrice !== undefined
        ? String(item.unitPrice)
        : defaults?.unitPrice !== undefined
          ? String(defaults.unitPrice)
          : "0",
    meterReadingId: item?.meterReadingId,
    serviceDate:
      type === "fuel_transport"
        ? item?.serviceDate
          ? dateInputValue(item.serviceDate)
          : defaults?.serviceDate ?? ""
        : item?.serviceDate ?? defaults?.serviceDate,
    tripLabel:
      type === "fuel_transport"
        ? fuelLabel
        : item?.tripLabel ?? defaults?.tripLabel,
    displayOrder: item?.displayOrder,
  };
}

export function normalizeInvoiceEditRows(
  rows: InvoiceEditFormRow[],
): InvoiceEditPayloadItem[] {
  return rows.map((row, index) => {
    const trimmedDescription = row.description.trim();
    const trimmedDate = row.serviceDate?.trim() ?? "";
    const serviceDate = !trimmedDate
      ? undefined
      : /^\d{4}-\d{2}-\d{2}$/.test(trimmedDate)
        ? `${trimmedDate}T00:00:00.000Z`
        : trimmedDate;

    return {
      itemId: row.itemId,
      type: row.type,
      description: trimmedDescription,
      quantity:
        row.type === "fuel_transport"
          ? Number(String(row.quantity).replace(/,/g, "")) || 0
          : Math.max(Math.round(Number(row.quantity) || 1), 1),
      unitPrice: Number(String(row.unitPrice).replace(/,/g, "")) || 0,
      meterReadingId: row.meterReadingId,
      serviceDate,
      tripLabel:
        row.type === "fuel_transport" ? trimmedDescription : row.tripLabel,
      displayOrder: index,
    };
  });
}

export function invoiceEditItemsFromJson(value: string): InvoiceItem[] {
  if (!value) return [];

  try {
    const rows = JSON.parse(value) as InvoiceEditPayloadItem[];

    if (!Array.isArray(rows)) return [];

    if (rows.some((row) =>
      !row ||
      !row.description?.trim() ||
      !Number.isSafeInteger(Number(row.quantity)) ||
      Number(row.quantity) <= 0 ||
      !Number.isFinite(Number(row.unitPrice)) ||
      Number(row.unitPrice) <= 0 ||
      (row.serviceDate !== undefined && Number.isNaN(new Date(row.serviceDate).getTime()))
    )) return [];

    return rows
      .map((row): InvoiceItem | null => {
        const description = row.description?.trim();
        const quantity = Math.max(Math.round(Number(row.quantity) || 1), 1);
        const unitPrice = Number(row.unitPrice) || 0;
        const type = editableInvoiceTypes.includes(row.type) ? row.type : "other";

        if (!description || unitPrice <= 0) return null;

        return {
          id: row.itemId || createId("item"),
          type,
          description,
          quantity,
          unitPrice,
          amount: quantity * unitPrice,
          meterReadingId: row.meterReadingId,
          serviceDate: row.serviceDate,
          tripLabel: row.tripLabel,
          displayOrder: row.displayOrder,
        };
      })
      .filter((item): item is InvoiceItem => Boolean(item));
  } catch {
    return [];
  }
}

export function inferInvoiceType(items: InvoiceItem[], fallback: InvoiceType): InvoiceType {
  const uniqueTypes = new Set(items.map((item) => item.type));
  if (uniqueTypes.size === 1) return items[0]?.type ?? fallback;
  return "mixed";
}

export function fuelTripItemsFromJson(value: string): InvoiceItem[] {
  if (!value) return [];

  try {
    const rows = JSON.parse(value) as FuelTripPayloadItem[];

    if (!Array.isArray(rows) || !rows.length) return [];
    if (rows.some((row) =>
      !row ||
      !isValidFuelTripDate(row.date) ||
      !Number.isSafeInteger(Number(row.quantity)) ||
      Number(row.quantity) <= 0 ||
      !Number.isFinite(Number(row.unitPrice)) ||
      Number(row.unitPrice) <= 0
    )) return [];

    return rows
      .map((row, index): InvoiceItem => {
        const quantity = Number(row.quantity);
        const unitPrice = Number(row.unitPrice);
        const tripLabel = row.label?.trim() || `รอบวิ่ง ${index + 1}`;
        const tripDate = row.date ? formatBillingDate(row.date) : "";

        return {
          id: createId("item"),
          type: "fuel_transport",
          description: ["ค่าขนส่งน้ำมัน", tripLabel, tripDate]
            .filter(Boolean)
            .join(" "),
          quantity,
          unitPrice,
          amount: quantity * unitPrice,
          serviceDate: row.date ? new Date(`${row.date}T00:00:00`).toISOString() : undefined,
          tripLabel,
          displayOrder: index,
        };
      });
  } catch {
    return [];
  }
}

function isValidFuelTripDate(value: string) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function fuelCarryoversFromJson(value: string): InvoiceCarryover[] {
  if (!value) return [];

  try {
    const rows = JSON.parse(value) as FuelCarryoverPayloadItem[];

    if (!Array.isArray(rows)) return [];

    return rows
      .map((row, index): InvoiceCarryover | null => {
        const amount = Number(row.amount) || Number(row.quantity) * Number(row.unitPrice);
        if (amount <= 0) return null;

        return {
          id: createId("carryover"),
          sourceInvoiceId: row.sourceInvoiceId,
          sourceInvoiceNo: row.sourceInvoiceNo,
          label: row.label?.trim() || `ยอดค้าง ${index + 1}`,
          periodLabel: row.periodLabel?.trim() || "",
          quantity: Math.max(Math.round(Number(row.quantity) || 0), 0),
          unitPrice: Number(row.unitPrice) || 0,
          amount,
          includedInTotal: row.sourceInvoiceId ? false : Boolean(row.includedInTotal),
          displayOrder: index,
        };
      })
      .filter((row): row is InvoiceCarryover => Boolean(row));
  } catch {
    return [];
  }
}

export function today() {
  return dateInputValue(new Date());
}

export function dateInputValue(value: Date | string) {
  const date = typeof value === "string" ? new Date(value) : value;

  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function addMonths(value: Date, months: number) {
  const next = new Date(value);
  next.setMonth(next.getMonth() + months);
  return next;
}

export function endOfMonth(value: Date) {
  return new Date(value.getFullYear(), value.getMonth() + 1, 0);
}

export function cycleLabel(value: Date) {
  return new Intl.DateTimeFormat("th-TH", {
    month: "long",
    year: "numeric",
  }).format(value);
}

export function formatCycleShortRange(
  cycle?: Pick<BillingCycle, "periodStart" | "periodEnd" | "label"> | null,
): string {
  if (!cycle?.periodStart || !cycle?.periodEnd) {
    return cycle?.label ?? "";
  }

  const startDate = new Date(cycle.periodStart);
  const endDate = new Date(cycle.periodEnd);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return cycle.label ?? "";
  }

  const formatter = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "2-digit",
  });
  const extractParts = (date: Date) => {
    const parts = formatter.formatToParts(date);
    return {
      day: parts.find((part) => part.type === "day")?.value ?? "",
      month: parts.find((part) => part.type === "month")?.value ?? "",
      year: parts.find((part) => part.type === "year")?.value ?? "",
    };
  };

  const start = extractParts(startDate);
  const end = extractParts(endDate);

  if (start.month === end.month && start.year === end.year) {
    return `${start.day}-${end.day} ${end.month} ${end.year}`;
  }
  if (start.year === end.year) {
    return `${start.day} ${start.month} - ${end.day} ${end.month} ${end.year}`;
  }
  return `${start.day} ${start.month} ${start.year} - ${end.day} ${end.month} ${end.year}`;
}

export function composeRentDescription(
  description: string,
  rentalPeriod: string,
): string {
  const trimmedDescription = description.trim();
  const period = rentalPeriod.trim();

  if (!period) return trimmedDescription;
  if (!trimmedDescription) {
    return /^รอบ/.test(period)
      ? `ค่าเช่าพื้นที่ ${period}`
      : `ค่าเช่าพื้นที่ รอบ ${period}`;
  }
  if (trimmedDescription.includes(period)) return trimmedDescription;

  const [firstLine, ...restLines] = trimmedDescription.split("\n");
  const suffix = /^รอบ/.test(period) ? ` ${period}` : ` รอบ ${period}`;
  return [`${firstLine}${suffix}`, ...restLines].join("\n");
}

export function createId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}`;
}

export function getTenant(data: DashboardData, tenantId: string) {
  return data.tenants.find((tenant) => tenant.id === tenantId);
}

export function getUnit(data: DashboardData, unitId: string) {
  return data.units.find((unit) => unit.id === unitId);
}

export function invoiceStatusBadge(status: Invoice["status"]) {
  return (
    <Badge className={cn("rounded-sm px-2 py-1", statusClass[status])}>
      {statusText[status]}
    </Badge>
  );
}

export function invoiceTypeBadge(type: Invoice["type"]) {
  return (
    <Badge variant="outline" className="rounded-sm px-2 py-1">
      {formatInvoiceType(type)}
    </Badge>
  );
}

export function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex min-h-28 items-center justify-center rounded-xl border border-dashed border-border bg-muted/30 px-4 text-sm text-muted-foreground">
      {label}
    </div>
  );
}

export function Field({
  label,
  name,
  id,
  type = "text",
  defaultValue = "",
  placeholder = "",
  min,
  step,
  inputMode,
  required = true,
}: {
  label: string;
  name: string;
  id?: string;
  type?: string;
  defaultValue?: string;
  placeholder?: string;
  min?: string;
  step?: string;
  inputMode?: InputHTMLAttributes<HTMLInputElement>["inputMode"];
  required?: boolean;
}) {
  const inputId = id ?? name;
  return (
    <div className="grid gap-2">
      <label htmlFor={inputId} className="text-sm font-medium">
        {label}
      </label>
      <Input
        id={inputId}
        name={name}
        type={type}
        defaultValue={defaultValue}
        placeholder={placeholder}
        min={min}
        step={step}
        inputMode={inputMode}
        required={required}
      />
    </div>
  );
}

export function Info({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 truncate font-medium">{value}</p>
    </div>
  );
}

export function PrintButton({ href }: { href: string }) {
  return (
    <Button asChild size="sm" variant="outline" className="h-8">
      <a href={href} target="_blank" rel="noreferrer">
        <Printer className="size-4" />
        พิมพ์ PDF
      </a>
    </Button>
  );
}
import { Printer } from "lucide-react";
