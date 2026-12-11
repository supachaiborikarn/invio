"use client";

import { useState, useMemo, useRef, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Copy,
  LoaderCircle,
  Mail,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { DashboardData, Invoice, InvoiceStatus, InvoiceType } from "@/lib/types";
import {
  formatCurrency,
  formatDate,
  formatInvoiceType,
  formatNumber,
} from "@/lib/billing";
import {
  EmptyState,
  Info,
  Field,
  PrintButton,
  getTenant,
  getUnit,
  invoiceStatusBadge,
  invoiceTypeBadge,
  dateInputValue,
  today,
  formatCycleShortRange,
  composeRentDescription,
  createId,
  editableInvoiceTypes,
  createFuelCarryoverRow,
  createFuelTripRow,
  getDefaultFuelTransportUnitPrice,
  normalizeFuelCarryoverRows,
  normalizeFuelTripRows,
  createInvoiceEditRow,
  normalizeInvoiceEditRows,
  FuelCarryoverFormRow,
  FuelTripFormRow,
  InvoiceEditFormRow,
} from "./utils";

export function InvoicePanel({
  data,
  cycleId,
  onUpdateInvoice,
  onSendInvoice,
  onSendReminder,
  onVoidInvoice,
  onRentSubmit,
  onFuelTransportSubmit,
}: {
  data: DashboardData;
  cycleId: string;
  onUpdateInvoice: (formData: FormData) => Promise<boolean>;
  onSendInvoice: (invoiceId: string) => void;
  onSendReminder: (invoiceId: string) => void;
  onVoidInvoice: (invoiceId: string) => Promise<boolean>;
  onRentSubmit: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
  onFuelTransportSubmit: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
}) {
  const [rentOpen, setRentOpen] = useState(false);
  const [fuelOpen, setFuelOpen] = useState(false);
  const activeCycle = data.cycles.find((c) => c.id === cycleId) || null;

  const handleRentSubmitInternal = async (e: FormEvent<HTMLFormElement>) => {
    const ok = await onRentSubmit(e);
    if (ok) {
      setRentOpen(false);
    }
    return ok;
  };

  const handleFuelSubmitInternal = async (e: FormEvent<HTMLFormElement>) => {
    const ok = await onFuelTransportSubmit(e);
    if (ok) {
      setFuelOpen(false);
    }
    return ok;
  };

  return (
    <section className="grid gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="text-sm font-semibold text-muted-foreground">เอกสารเรียกเก็บเงินประจำรอบบิล</h3>
        {activeCycle && activeCycle.status !== "closed" && (
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Dialog open={rentOpen} onOpenChange={setRentOpen}>
              <DialogTrigger asChild>
                <Button type="button" variant="outline" size="sm" onClick={() => setRentOpen(true)}>
                  <Plus className="size-4" />
                  ใบค่าเช่า
                </Button>
              </DialogTrigger>
              {rentOpen ? <RentInvoiceDialog
                data={data}
                activeCycle={activeCycle}
                onSubmit={handleRentSubmitInternal}
              /> : null}
            </Dialog>
            <Dialog open={fuelOpen} onOpenChange={setFuelOpen}>
              <DialogTrigger asChild>
                <Button type="button" size="sm" onClick={() => setFuelOpen(true)}>
                  <Plus className="size-4" />
                  ใบขนส่งน้ำมัน
                </Button>
              </DialogTrigger>
              {fuelOpen ? <FuelTransportInvoiceDialog
                data={data}
                activeCycle={activeCycle}
                onSubmit={handleFuelSubmitInternal}
              /> : null}
            </Dialog>
          </div>
        )}
      </div>

      <InvoiceList
        data={data}
        cycleId={cycleId}
        onUpdateInvoice={onUpdateInvoice}
        onSendInvoice={onSendInvoice}
        onSendReminder={onSendReminder}
        onVoidInvoice={onVoidInvoice}
      />
    </section>
  );
}

export function InvoiceList({
  data,
  cycleId,
  compact,
  onUpdateInvoice,
  onSendInvoice,
  onSendReminder,
  onVoidInvoice,
}: {
  data: DashboardData;
  cycleId?: string;
  compact?: boolean;
  onUpdateInvoice?: (formData: FormData) => Promise<boolean>;
  onSendInvoice?: (invoiceId: string) => void;
  onSendReminder?: (invoiceId: string) => void;
  onVoidInvoice?: (invoiceId: string) => Promise<boolean>;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<InvoiceStatus | "all">("all");
  const sourceInvoices = useMemo(
    () => cycleId
      ? data.invoices.filter((invoice) => invoice.cycleId === cycleId)
      : data.invoices,
    [data.invoices, cycleId],
  );
  const invoices = useMemo(() => {
    if (compact) return sourceInvoices.slice(0, 5);
    const query = search.trim().toLocaleLowerCase("th");
    return sourceInvoices.filter((invoice) => {
      const tenant = getTenant(data, invoice.tenantId);
      const matchesQuery = !query || [invoice.invoiceNo, tenant?.name, tenant?.code]
        .filter(Boolean).join(" ").toLocaleLowerCase("th").includes(query);
      return matchesQuery && (status === "all" || invoice.status === status);
    });
  }, [sourceInvoices, data, compact, search, status]);

  if (!sourceInvoices.length) return <EmptyState label="ยังไม่มีใบแจ้งหนี้" />;

  if (compact) {
    return (
      <section className="grid gap-3">
        {invoices.map((invoice) => {
          const tenant = getTenant(data, invoice.tenantId);

          return (
            <Card key={invoice.id} className="rounded-2xl border border-border/70 shadow-xs">
              <CardContent className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-muted-foreground">
                      {invoice.invoiceNo}
                    </span>
                    {invoiceTypeBadge(invoice.type)}
                    {invoiceStatusBadge(invoice.status)}
                  </div>
                  <p className="mt-1 truncate text-sm text-foreground">
                    {tenant?.name ?? "-"} · ครบกำหนด {formatDate(invoice.dueDate)}
                  </p>
                </div>
                <div className="grid gap-1 text-sm sm:min-w-44 sm:text-right font-mono text-[var(--font-mono)]">
                  <span className="font-semibold text-foreground">
                    {formatCurrency(invoice.total)}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    ค้าง {formatCurrency(invoice.balance)}
                  </span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>
    );
  }

  return (
    <section className="grid gap-3">
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <div className="relative min-w-0">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="ค้นหาเลขที่ใบแจ้งหนี้หรือผู้ถูกเรียกเก็บ"
            placeholder="ค้นหาเลขที่ใบแจ้งหนี้หรือชื่อลูกค้า"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9"
            type="search"
          />
        </div>
        <Select value={status} onValueChange={(value) => setStatus(value as InvoiceStatus | "all")}>
          <SelectTrigger className="w-full" aria-label="กรองสถานะใบแจ้งหนี้">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">ทุกสถานะ</SelectItem>
            <SelectItem value="draft">ร่าง</SelectItem>
            <SelectItem value="issued">รอชำระ</SelectItem>
            <SelectItem value="partial">ชำระบางส่วน</SelectItem>
            <SelectItem value="overdue">เกินกำหนด</SelectItem>
            <SelectItem value="paid">ชำระครบ</SelectItem>
            <SelectItem value="void">ยกเลิก</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        แสดง {invoices.length} จาก {sourceInvoices.length} ใบ
      </p>
      {!invoices.length ? <EmptyState label="ไม่พบใบแจ้งหนี้ที่ตรงกับการค้นหา" /> : null}
      {invoices.length > 0 ? <div className="hidden overflow-hidden rounded-2xl border border-border/70 bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>เลขที่</TableHead>
              <TableHead>ผู้เช่า</TableHead>
              <TableHead>ประเภท</TableHead>
              <TableHead>วันที่ออก</TableHead>
              <TableHead>กำหนดชำระ</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead className="text-right">ยอดรวม</TableHead>
              <TableHead className="text-right">ค้างชำระ</TableHead>
              <TableHead className="w-48"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="font-sans">
            {invoices.map((invoice) => {
              const tenant = getTenant(data, invoice.tenantId);

              return (
                <TableRow key={invoice.id}>
                  <TableCell className="font-mono text-xs">
                    {invoice.invoiceNo}
                  </TableCell>
                  <TableCell className="font-medium">{tenant?.name ?? "-"}</TableCell>
                  <TableCell>{invoiceTypeBadge(invoice.type)}</TableCell>
                  <TableCell>{formatDate(invoice.issueDate)}</TableCell>
                  <TableCell>{formatDate(invoice.dueDate)}</TableCell>
                  <TableCell>{invoiceStatusBadge(invoice.status)}</TableCell>
                  <TableCell className="text-right font-semibold font-mono text-[var(--font-mono)]">
                    {formatCurrency(invoice.total)}
                  </TableCell>
                  <TableCell className="text-right font-semibold font-mono text-[var(--font-mono)] text-destructive">
                    {formatCurrency(invoice.balance)}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {onUpdateInvoice && invoice.status !== "void" ? (
                        <InvoiceEditButton
                          data={data}
                          invoice={invoice}
                          onUpdateInvoice={onUpdateInvoice}
                        />
                      ) : null}
                      <PrintButton href={`/print/invoice/${invoice.id}`} />
                      {onSendInvoice ? (
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => onSendInvoice(invoice.id)}
                          title="ส่งอีเมล"
                          className="h-8 w-8"
                        >
                          <Mail className="size-4" />
                        </Button>
                      ) : null}
                      {onSendReminder &&
                      invoice.balance > 0 &&
                      invoice.status !== "void" ? (
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => onSendReminder(invoice.id)}
                          title="ส่งเตือนชำระ"
                          className="h-8 w-8 text-amber-500 hover:text-amber-600 hover:bg-amber-50"
                        >
                          <AlertCircle className="size-4" />
                        </Button>
                      ) : null}
                      {onVoidInvoice && invoice.status !== "void" ? (
                        <VoidInvoiceButton
                          invoice={invoice}
                          onVoidInvoice={onVoidInvoice}
                        />
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div> : null}

      <div className="grid gap-3 md:hidden">
        {invoices.map((invoice) => {
          const tenant = getTenant(data, invoice.tenantId);

          return (
            <Card key={invoice.id} className="rounded-2xl border border-border/70 shadow-xs">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <CardTitle className="truncate text-base font-semibold">
                      {invoice.invoiceNo}
                    </CardTitle>
                    <CardDescription className="text-xs text-muted-foreground mt-0.5">{tenant?.name ?? "-"}</CardDescription>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    {invoiceTypeBadge(invoice.type)}
                    {invoiceStatusBadge(invoice.status)}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="grid gap-3">
                <p className="text-xs text-muted-foreground">
                  ออกบิล {formatDate(invoice.issueDate)} · ครบกำหนด {formatDate(invoice.dueDate)}
                </p>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <Info label="ยอดรวม" value={formatCurrency(invoice.total)} className="font-mono text-[var(--font-mono)]" />
                  <Info label="ค้างชำระ" value={formatCurrency(invoice.balance)} className="font-mono text-[var(--font-mono)]" />
                </div>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-border/50">
                  <Button asChild variant="outline" size="sm">
                    <a href={`/print/invoice/${invoice.id}`}>
                      <Printer className="size-4" />
                      พิมพ์
                    </a>
                  </Button>
                  {onUpdateInvoice && invoice.status !== "void" ? (
                    <InvoiceEditButton
                      data={data}
                      invoice={invoice}
                      onUpdateInvoice={onUpdateInvoice}
                      buttonVariant="outline"
                    />
                  ) : null}
                  {onSendInvoice ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onSendInvoice(invoice.id)}
                    >
                      <Mail className="size-4" />
                      ส่งอีเมล
                    </Button>
                  ) : null}
                  {onSendReminder &&
                  invoice.balance > 0 &&
                  invoice.status !== "void" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-amber-200 text-amber-600 hover:bg-amber-50"
                      onClick={() => onSendReminder(invoice.id)}
                    >
                      ส่งเตือน
                    </Button>
                  ) : null}
                  {onVoidInvoice && invoice.status !== "void" ? (
                    <VoidInvoiceButton
                      invoice={invoice}
                      onVoidInvoice={onVoidInvoice}
                      buttonVariant="outline"
                    />
                  ) : null}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

function getDefaultIssuerProfile(data: DashboardData) {
  return (
    data.issuerProfiles.find((profile) => profile.isDefault && profile.active) ??
    data.issuerProfiles.find((profile) => profile.active) ??
    data.issuerProfiles[0]
  );
}

function getSelectableIssuerProfiles(data: DashboardData, currentIssuerProfileId?: string) {
  return data.issuerProfiles.filter(
    (profile) => profile.active || profile.id === currentIssuerProfileId,
  );
}

function VoidInvoiceButton({
  invoice,
  onVoidInvoice,
  buttonVariant = "ghost",
}: {
  invoice: Invoice;
  onVoidInvoice: (invoiceId: string) => Promise<boolean>;
  buttonVariant?: "ghost" | "outline";
}) {
  const [open, setOpen] = useState(false);
  const [voiding, setVoiding] = useState(false);

  const handleVoid = async () => {
    if (voiding) return;
    setVoiding(true);
    try {
      const ok = await onVoidInvoice(invoice.id);
      if (ok) {
        setOpen(false);
      }
    } finally {
      setVoiding(false);
    }
  };

  const isOutline = buttonVariant === "outline";

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!voiding) setOpen(nextOpen); }}>
      <DialogTrigger asChild>
        {isOutline ? (
          <Button
            variant="outline"
            size="sm"
            className="border-destructive/30 text-destructive hover:bg-destructive/10"
            onClick={() => setOpen(true)}
          >
            ยกเลิก
          </Button>
        ) : (
          <Button
            size="icon"
            variant="ghost"
            onClick={() => setOpen(true)}
            className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
            title="ยกเลิก"
          >
            <AlertCircle className="size-4" />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent
        className="sm:max-w-md"
        showCloseButton={!voiding}
        onEscapeKeyDown={(event) => { if (voiding) event.preventDefault(); }}
        onPointerDownOutside={(event) => { if (voiding) event.preventDefault(); }}
      >
        <DialogHeader>
          <DialogTitle className="text-destructive font-bold">ยืนยันการยกเลิกใบแจ้งหนี้</DialogTitle>
          <DialogDescription className="leading-relaxed text-sm">
            คุณแน่ใจหรือไม่ว่าต้องการยกเลิกใบแจ้งหนี้เลขที่ <strong>{invoice.invoiceNo}</strong>? การยกเลิกใบแจ้งหนี้จะเซ็ตยอดค้างเป็น 0 และไม่สามารถเปลี่ยนสถานะกลับคืนมาได้อีก
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2 pt-3 border-t border-border/50">
          <Button variant="outline" size="sm" disabled={voiding} onClick={() => setOpen(false)}>ย้อนกลับ</Button>
          <Button variant="destructive" size="sm" disabled={voiding} onClick={handleVoid}>
            {voiding ? <><LoaderCircle className="size-4 animate-spin" /> กำลังยกเลิก…</> : "ยืนยันยกเลิก"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function InvoiceEditButton({
  data,
  invoice,
  onUpdateInvoice,
  buttonVariant = "ghost",
}: {
  data: DashboardData;
  invoice: Invoice;
  onUpdateInvoice: (formData: FormData) => Promise<boolean>;
  buttonVariant?: "ghost" | "outline";
}) {
  const [open, setOpen] = useState(false);
  const isOutline = buttonVariant === "outline";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button
        type="button"
        size={isOutline ? "sm" : "icon"}
        variant={buttonVariant}
        title="แก้ไขใบแจ้งหนี้"
        onClick={() => setOpen(true)}
        className={cn(!isOutline && "h-8 w-8")}
      >
        <Pencil className="size-4" />
        {isOutline ? "แก้ไข" : <span className="sr-only">แก้ไข</span>}
      </Button>
      {open ? <InvoiceEditDialog
        data={data}
        invoice={invoice}
        onSaved={() => setOpen(false)}
        onUpdateInvoice={onUpdateInvoice}
      /> : null}
    </Dialog>
  );
}

function InvoiceEditDialog({
  data,
  invoice,
  onSaved,
  onUpdateInvoice,
}: {
  data: DashboardData;
  invoice: Invoice;
  onSaved: () => void;
  onUpdateInvoice: (formData: FormData) => Promise<boolean>;
}) {
  const [tenantId, setTenantId] = useState(invoice.tenantId);
  const [issuerProfileId, setIssuerProfileId] = useState(
    invoice.issuerProfileId ?? getDefaultIssuerProfile(data)?.id ?? "",
  );
  const [vatEnabled, setVatEnabled] = useState(invoice.vatEnabled ? "yes" : "no");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const saveLock = useRef(false);
  const [fuelQuantity, setFuelQuantity] = useState(
    String(invoice.items.find((item) => item.type === "fuel_transport")?.quantity ?? ""),
  );
  const [fuelPrice, setFuelPrice] = useState(
    String(invoice.items.find((item) => item.type === "fuel_transport")?.unitPrice ?? ""),
  );
  const [rows, setRows] = useState<InvoiceEditFormRow[]>(() =>
    invoice.items.length
      ? invoice.items.map((item) => createInvoiceEditRow(item))
      : [createInvoiceEditRow()],
  );
  const [carryoverMode, setCarryoverMode] = useState<"include" | "display">(
    invoice.carryovers.some((row) => row.includedInTotal && !row.sourceInvoiceId) ? "include" : "display",
  );
  const [carryoverRows, setCarryoverRows] = useState<FuelCarryoverFormRow[]>(() =>
    invoice.carryovers.map((row, index) =>
      createFuelCarryoverRow(index, {
        sourceInvoiceId: row.sourceInvoiceId,
        sourceInvoiceNo: row.sourceInvoiceNo,
        label: row.label,
        periodLabel: row.periodLabel,
        quantity: row.quantity ? String(row.quantity) : "",
        unitPrice: row.unitPrice ? String(row.unitPrice) : "",
        amount: String(row.amount),
      }),
    ),
  );
  const issuerOptions = getSelectableIssuerProfiles(data, issuerProfileId);
  
  const normalizedRows = useMemo(() => normalizeInvoiceEditRows(rows), [rows]);
  const itemsJson = JSON.stringify(normalizedRows);
  const carryoversJson = JSON.stringify(
    normalizeFuelCarryoverRows(carryoverRows, carryoverMode === "include"),
  );
  const subtotal = normalizedRows.reduce(
    (sum, row) => sum + row.quantity * row.unitPrice,
    0,
  );

  function updateRow(
    rowId: string,
    key: keyof Omit<
      InvoiceEditFormRow,
      "id" | "itemId" | "meterReadingId" | "tripLabel" | "displayOrder"
    >,
    value: string,
  ) {
    setRows((current) =>
      current.map((row) => {
        if (row.id !== rowId) return row;
        if (key === "description" && row.type === "fuel_transport") {
          return { ...row, description: value, tripLabel: value };
        }
        if (key === "type" && value === "fuel_transport") {
          return {
            ...row,
            type: value,
            tripLabel: row.description.trim(),
            serviceDate: row.serviceDate || dateInputValue(invoice.issueDate),
          };
        }
        return { ...row, [key]: value };
      }),
    );
  }

  function addRow() {
    const isFuelInvoice =
      invoice.type === "fuel_transport" ||
      rows.every((row) => row.type === "fuel_transport");

    if (isFuelInvoice) {
      const lastRow = rows.at(-1);
      const lastDate =
        rows.reduce(
          (latest, row) =>
            row.serviceDate && row.serviceDate > latest ? row.serviceDate : latest,
          "",
        ) || dateInputValue(invoice.issueDate);

      setRows((current) => [
        ...current,
        createInvoiceEditRow(undefined, {
          type: "fuel_transport",
          serviceDate: lastDate,
          quantity: lastRow?.quantity || "",
          unitPrice:
            lastRow?.unitPrice ||
            getDefaultFuelTransportUnitPrice(getTenant(data, tenantId)),
          description: "",
        }),
      ]);
      return;
    }

    setRows((current) => [...current, createInvoiceEditRow()]);
  }

  function removeRow(rowId: string) {
    setRows((current) =>
      current.length > 1 ? current.filter((row) => row.id !== rowId) : current,
    );
  }

  function updateCarryoverRow(
    rowId: string,
    key: keyof Omit<FuelCarryoverFormRow, "id" | "sourceInvoiceId" | "sourceInvoiceNo">,
    value: string,
  ) {
    setCarryoverRows((current) =>
      current.map((row) =>
        row.id === rowId ? { ...row, [key]: value } : row,
      ),
    );
  }

  function addCarryoverRow() {
    setCarryoverRows((current) => [
      ...current,
      createFuelCarryoverRow(current.length),
    ]);
  }

  function removeCarryoverRow(rowId: string) {
    setCarryoverRows((current) => current.filter((row) => row.id !== rowId));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saveLock.current) return;
    if (!rows.every((row) => row.description.trim() && Number.isInteger(Number(row.quantity))
      && Number(row.quantity) > 0 && Number.isFinite(Number(row.unitPrice)) && Number(row.unitPrice) > 0)) {
      setSaveError("กรอกรายละเอียด จำนวน และราคาของทุกรายการให้ครบ");
      return;
    }
    const formData = new FormData(event.currentTarget);
    saveLock.current = true;
    setSaving(true);
    setSaveError("");
    try {
      const ok = await onUpdateInvoice(formData);
      if (ok) onSaved();
      else setSaveError("ยังบันทึกไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง");
    } catch {
      setSaveError("บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }

  return (
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-5xl" showCloseButton={!saving}
      onEscapeKeyDown={(event) => { if (saving) event.preventDefault(); }}
      onPointerDownOutside={(event) => { if (saving) event.preventDefault(); }}>
      <DialogHeader>
        <DialogTitle>แก้ไขใบแจ้งหนี้ {invoice.invoiceNo}</DialogTitle>
        <DialogDescription>แก้ผู้ถูกเรียกเก็บ รายการ ยอด และวันครบกำหนด</DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="grid gap-4" aria-busy={saving}>
        <input type="hidden" name="invoiceId" value={invoice.id} />
        <input type="hidden" name="itemsJson" value={itemsJson} />
        <input type="hidden" name="carryoversJson" value={carryoversJson} />
        <fieldset disabled={saving} className="grid min-w-0 gap-4">
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid min-w-0 gap-2">
              <Label>ผู้ถูกเรียกเก็บ</Label>
              <Select name="tenantId" value={tenantId} onValueChange={setTenantId}>
                <SelectTrigger className="w-full min-w-0 [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:truncate">
                  <SelectValue placeholder="เลือกผู้ถูกเรียกเก็บ" />
                </SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-3rem)]">
                  {data.tenants.map((tenant) => (
                    <SelectItem key={tenant.id} value={tenant.id}>
                      <span className="block max-w-[32rem] truncate">
                        {tenant.code} · {tenant.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid min-w-0 gap-2">
              <Label>หัวเอกสาร</Label>
              <Select
                name="issuerProfileId"
                value={issuerProfileId}
                onValueChange={setIssuerProfileId}
              >
                <SelectTrigger className="w-full min-w-0 [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:truncate">
                  <SelectValue placeholder="เลือกหัวเอกสาร" />
                </SelectTrigger>
                <SelectContent>
                  {issuerOptions.map((profile) => (
                    <SelectItem key={profile.id} value={profile.id}>
                      {profile.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field
              id={`editInvoiceIssueDate-${invoice.id}`}
              label="วันที่ออกบิล"
              name="issueDate"
              type="date"
              defaultValue={dateInputValue(invoice.issueDate)}
            />
            <Field
              id={`editInvoiceDueDate-${invoice.id}`}
              label="กำหนดชำระ"
              name="dueDate"
              type="date"
              defaultValue={dateInputValue(invoice.dueDate)}
            />
            <Field
              id={`editInvoiceDiscount-${invoice.id}`}
              label="ส่วนลด"
              name="discount"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              defaultValue={String(invoice.discount)}
            />
            <div className="grid gap-2">
              <Label>VAT</Label>
              <Select
                name="vatEnabled"
                value={vatEnabled}
                onValueChange={setVatEnabled}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">คิด VAT</SelectItem>
                  <SelectItem value="no">ไม่คิด VAT</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Label>รายการในใบแจ้งหนี้</Label>
            <Button type="button" variant="outline" size="sm" onClick={addRow}>
              <Plus className="size-4" />
              เพิ่มรายการ
            </Button>
          </div>
          {rows.some((row) => row.type === "fuel_transport") ? (
            <div className="grid gap-3 rounded-2xl border border-border/70 bg-muted/40 p-3">
              <p className="text-sm font-medium">ใช้ค่าเดียวกันกับทุกเที่ยวขนส่งน้ำมัน</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="grid gap-2">
                  <Label htmlFor="editSharedFuelQuantity">จำนวนลิตรต่อเที่ยว</Label>
                  <div className="flex min-w-0 gap-2">
                    <Input id="editSharedFuelQuantity" inputMode="numeric" value={fuelQuantity} onChange={(event) => setFuelQuantity(event.target.value)} className="min-w-0" />
                    <Button type="button" variant="outline" disabled={!Number.isInteger(Number(fuelQuantity)) || Number(fuelQuantity) <= 0} onClick={() => setRows((current) => current.map((row) => row.type === "fuel_transport" ? { ...row, quantity: fuelQuantity } : row))}>ใช้ทุกเที่ยว</Button>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="editSharedFuelPrice">บาทต่อลิตร</Label>
                  <div className="flex min-w-0 gap-2">
                    <Input id="editSharedFuelPrice" inputMode="decimal" value={fuelPrice} onChange={(event) => setFuelPrice(event.target.value)} className="min-w-0" />
                    <Button type="button" variant="outline" disabled={!Number.isFinite(Number(fuelPrice)) || Number(fuelPrice) <= 0} onClick={() => setRows((current) => current.map((row) => row.type === "fuel_transport" ? { ...row, unitPrice: fuelPrice } : row))}>ใช้ทุกเที่ยว</Button>
                  </div>
                </div>
              </div>
            </div>
          ) : null}
          <div className="grid gap-3">
            {rows.map((row, index) => (
              <div
                key={row.id}
                className={cn(
                  "grid min-w-0 gap-3 rounded-2xl border border-border/70 p-3",
                  row.type === "fuel_transport"
                    ? "lg:grid-cols-[9rem_9.5rem_minmax(0,1fr)_6rem_8rem_2.5rem]"
                    : "lg:grid-cols-[9rem_minmax(0,1fr)_6rem_9rem_2.5rem]",
                )}
              >
                <div className="grid gap-2">
                  <Label>ประเภท</Label>
                  <Select
                    value={row.type}
                    onValueChange={(value) =>
                      updateRow(row.id, "type", value as InvoiceType)
                    }
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {editableInvoiceTypes.map((type) => (
                        <SelectItem key={type} value={type}>
                          {formatInvoiceType(type)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {row.type === "fuel_transport" ? (
                  <div className="grid gap-2">
                    <Label htmlFor={`editInvoiceServiceDate-${row.id}`}>
                      วันที่วิ่ง
                    </Label>
                    <Input
                      id={`editInvoiceServiceDate-${row.id}`}
                      type="date"
                      value={row.serviceDate ?? ""}
                      onChange={(event) =>
                        updateRow(row.id, "serviceDate", event.target.value)
                      }
                    />
                  </div>
                ) : null}
                <div className="grid min-w-0 gap-2">
                  <Label htmlFor={`editInvoiceDescription-${row.id}`}>
                    {row.type === "fuel_transport" ? "รายละเอียด / รอบวิ่ง" : "รายละเอียด"}
                  </Label>
                  <Textarea
                    id={`editInvoiceDescription-${row.id}`}
                    required
                    rows={2}
                    className="min-h-[2.75rem]"
                    value={row.description}
                    placeholder={`รายการ ${index + 1}`}
                    onChange={(event) =>
                      updateRow(row.id, "description", event.target.value)
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor={`editInvoiceQuantity-${row.id}`}>จำนวน</Label>
                  <Input
                    id={`editInvoiceQuantity-${row.id}`}
                    type="number"
                    required
                    min="1"
                    step="1"
                    value={row.quantity}
                    onChange={(event) =>
                      updateRow(row.id, "quantity", event.target.value)
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor={`editInvoicePrice-${row.id}`}>ราคา/หน่วย</Label>
                  <Input
                    id={`editInvoicePrice-${row.id}`}
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    value={row.unitPrice}
                    onChange={(event) =>
                      updateRow(row.id, "unitPrice", event.target.value)
                    }
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="mt-6 size-9 text-destructive"
                  disabled={rows.length === 1}
                  onClick={() => removeRow(row.id)}
                >
                  <Trash2 className="size-4" />
                  <span className="sr-only">ลบรายการ</span>
                </Button>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2 text-sm font-semibold">
            <span className="text-muted-foreground font-normal">รวมก่อน VAT</span>
            <span className="font-mono text-foreground">{formatCurrency(subtotal)}</span>
          </div>
        </div>

        {invoice.type === "fuel_transport" || invoice.carryovers.length ? (
          <div className="grid gap-3 rounded-2xl border border-border/70 p-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <Label>ยอดค้างเก่า</Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  ยอดจากใบเดิมแสดงไว้อ้างอิงและชำระตามใบเดิม ยอดค้างที่เพิ่มเองเลือกนำมารวมได้
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={addCarryoverRow}>
                <Plus className="size-4" />
                เพิ่มยอดค้าง
              </Button>
            </div>
            <div className="grid max-w-xs gap-2">
              <Label>การคิดยอดค้าง</Label>
              <Select value={carryoverMode} onValueChange={(value) => setCarryoverMode(value as "include" | "display")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="include">รวมยอดที่เพิ่มเอง</SelectItem>
                  <SelectItem value="display">แสดงอ้างอิง</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {carryoverRows.length ? (
              <div className="grid gap-2">
                {carryoverRows.map((row, index) => (
                  <div key={row.id} className="grid gap-2 rounded-md border border-border/80 p-2 lg:grid-cols-[minmax(0,1fr)_9rem_7rem_7rem_7rem_2.5rem]">
                    <Input value={row.label} placeholder={`ยอดค้าง ${index + 1}`} onChange={(event) => updateCarryoverRow(row.id, "label", event.target.value)} />
                    <Input value={row.periodLabel} placeholder="เดือน" onChange={(event) => updateCarryoverRow(row.id, "periodLabel", event.target.value)} />
                    <Input type="number" min="0" step="1" value={row.quantity} placeholder="ลิตร" onChange={(event) => updateCarryoverRow(row.id, "quantity", event.target.value)} />
                    <Input type="number" min="0" step="0.01" value={row.unitPrice} placeholder="บาท/ลิตร" onChange={(event) => updateCarryoverRow(row.id, "unitPrice", event.target.value)} />
                    <Input type="number" min="0" step="0.01" value={row.amount} placeholder="ยอดเงิน" onChange={(event) => updateCarryoverRow(row.id, "amount", event.target.value)} />
                    <Button type="button" variant="ghost" size="icon" className="size-9 text-destructive" onClick={() => removeCarryoverRow(row.id)}>
                      <Trash2 className="size-4" />
                      <span className="sr-only">ลบยอดค้าง</span>
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">ไม่มียอดค้างเก่าในใบนี้</p>
            )}
          </div>
        ) : null}

        <div className="grid gap-2">
          <Label htmlFor={`editInvoiceNotes-${invoice.id}`}>หมายเหตุ</Label>
          <Textarea
            id={`editInvoiceNotes-${invoice.id}`}
            name="notes"
            defaultValue={invoice.notes ?? ""}
            rows={3}
          />
        </div>
        {saveError ? <p role="alert" className="text-sm text-destructive">{saveError}</p> : null}
        <Button type="submit" className="w-full" disabled={saving}>{saving ? <><LoaderCircle className="size-4 animate-spin" /> กำลังบันทึก…</> : "บันทึกการแก้ไข"}</Button>
        </fieldset>
      </form>
    </DialogContent>
  );
}

function RentInvoiceDialog({
  data,
  activeCycle,
  onSubmit,
}: {
  data: DashboardData;
  activeCycle: DashboardData["cycles"][number];
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
}) {
  const initialUnit = data.units[0];
  const initialTenant = initialUnit ? getTenant(data, initialUnit.tenantId) : undefined;
  const [unitId, setUnitId] = useState(initialUnit?.id ?? "");
  const [issuerProfileId, setIssuerProfileId] = useState(
    getDefaultIssuerProfile(data)?.id ?? "",
  );
  const [issueDate, setIssueDate] = useState(() => today());
  const [dueDate, setDueDate] = useState(() => dateInputValue(activeCycle.dueDate));
  const [rentalPeriod, setRentalPeriod] = useState(() =>
    formatCycleShortRange(activeCycle),
  );
  const [rentAmount, setRentAmount] = useState(() =>
    String(initialUnit?.rentAmount ?? 0),
  );
  const [discount, setDiscount] = useState("0");
  const [vatEnabled, setVatEnabled] = useState(
    initialTenant?.vatEnabled ?? true ? "yes" : "no",
  );
  const [description, setDescription] = useState(() =>
    initialUnit ? `ค่าเช่าพื้นที่ ${initialUnit.code}` : "",
  );
  const [descriptionDirty, setDescriptionDirty] = useState(false);
  const [extraItems, setExtraItems] = useState<
    Array<{ id: string; description: string; quantity: string; unitPrice: string }>
  >([]);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const submissionLock = useRef(false);

  const unit = getUnit(data, unitId);
  const tenant = unit ? getTenant(data, unit.tenantId) : undefined;
  const issuerOptions = getSelectableIssuerProfiles(data, issuerProfileId);

  const composedPrimaryDescription = composeRentDescription(
    description,
    rentalPeriod,
  );
  const primaryPrice = Number(String(rentAmount).replace(/,/g, "")) || 0;
  const discountAmount = Math.max(
    Number(String(discount).replace(/,/g, "")) || 0,
    0,
  );
  const normalizedItems = useMemo(
    () => [
      {
        type: "rent" as const,
        description: composedPrimaryDescription,
        quantity: 1,
        unitPrice: primaryPrice,
        displayOrder: 0,
      },
      ...extraItems.map((row, index) => ({
        type: "rent" as const,
        description: row.description.trim(),
        quantity: Number(String(row.quantity).replace(/,/g, "")) || 0,
        unitPrice: Number(String(row.unitPrice).replace(/,/g, "")) || 0,
        displayOrder: index + 1,
      })),
    ],
    [composedPrimaryDescription, primaryPrice, extraItems],
  );
  const itemsJson = JSON.stringify(normalizedItems);
  const subtotal = normalizedItems.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0,
  );
  const vatRate =
    data.issuerProfiles.find((profile) => profile.id === issuerProfileId)?.vatRate ??
    data.organization.vatRate;
  const taxable = Math.max(subtotal - discountAmount, 0);
  const vatAmount = vatEnabled === "yes" ? (taxable * vatRate) / 100 : 0;
  const grandTotal = taxable + vatAmount;

  const handleUnitChange = (nextUnitId: string) => {
    const nextUnit = getUnit(data, nextUnitId);
    const nextTenant = nextUnit ? getTenant(data, nextUnit.tenantId) : undefined;
    setUnitId(nextUnitId);
    setRentAmount(String(nextUnit?.rentAmount ?? 0));
    setVatEnabled(nextTenant?.vatEnabled ?? true ? "yes" : "no");
    if (!descriptionDirty) {
      setDescription(nextUnit ? `ค่าเช่าพื้นที่ ${nextUnit.code}` : "");
    }
  };

  const addExtraItem = () => {
    setExtraItems((current) => [
      ...current,
      { id: createId("rent-extra"), description: "", quantity: "1", unitPrice: "" },
    ]);
  };

  const updateExtraItem = (
    rowId: string,
    key: "description" | "quantity" | "unitPrice",
    value: string,
  ) => {
    setExtraItems((current) =>
      current.map((row) => (row.id === rowId ? { ...row, [key]: value } : row)),
    );
  };

  const removeExtraItem = (rowId: string) => {
    setExtraItems((current) => current.filter((row) => row.id !== rowId));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submissionLock.current) return;

    const parsedDiscount = Number(String(discount).replace(/,/g, ""));
    const validExtraItems = extraItems.every(
      (row) =>
        row.description.trim() &&
        Number.isInteger(Number(row.quantity)) &&
        Number(row.quantity) > 0 &&
        Number.isFinite(Number(row.unitPrice)) &&
        Number(row.unitPrice) > 0,
    );

    if (
      !unitId ||
      !tenant?.id ||
      !issuerProfileId ||
      !issueDate ||
      !dueDate ||
      !composedPrimaryDescription ||
      !Number.isFinite(primaryPrice) ||
      primaryPrice <= 0 ||
      !Number.isFinite(parsedDiscount) ||
      parsedDiscount < 0 ||
      !validExtraItems ||
      (typeof event.currentTarget.reportValidity === "function" &&
        !event.currentTarget.reportValidity())
    ) {
      setSubmitError("กรอกข้อมูลพื้นที่ วันที่ รอบค่าเช่า รายละเอียด และยอดเงินให้ครบถ้วน");
      return;
    }

    submissionLock.current = true;
    setSubmitting(true);
    setSubmitError("");
    try {
      const ok = await onSubmit(event);
      if (!ok) {
        setSubmitError("ยังบันทึกไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง");
      }
    } catch {
      setSubmitError("บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      submissionLock.current = false;
      setSubmitting(false);
    }
  };

  return (
    <DialogContent
      className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl"
      showCloseButton={!submitting}
      onEscapeKeyDown={(event) => {
        if (submitting) event.preventDefault();
      }}
      onPointerDownOutside={(event) => {
        if (submitting) event.preventDefault();
      }}
    >
      <DialogHeader>
        <DialogTitle>ออกใบแจ้งหนี้ค่าเช่า</DialogTitle>
        <DialogDescription>กำหนดวันที่ออกบิล รอบค่าเช่า รายละเอียด และยอดเงิน (รองรับทศนิยม)</DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="grid gap-4" aria-busy={submitting}>
        <input type="hidden" name="billingCycleId" value={activeCycle.id} />
        <input type="hidden" name="tenantId" value={unit?.tenantId ?? ""} />
        <input type="hidden" name="type" value="rent" />
        <input type="hidden" name="quantity" value="1" />
        <input type="hidden" name="description" value={composedPrimaryDescription} />
        <input type="hidden" name="itemsJson" value={itemsJson} />
        <fieldset disabled={submitting} className="grid min-w-0 gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid min-w-0 gap-2">
              <Label>พื้นที่</Label>
              <Select name="unitId" value={unitId} onValueChange={handleUnitChange}>
                <SelectTrigger className="w-full min-w-0 [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:truncate">
                  <SelectValue placeholder="เลือกพื้นที่" />
                </SelectTrigger>
                <SelectContent className="max-w-[calc(100vw-3rem)]">
                  {data.units.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      <span className="block max-w-[32rem] truncate">
                        {item.code} · {getTenant(data, item.tenantId)?.name ?? "-"}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid min-w-0 gap-2">
              <Label>หัวเอกสาร</Label>
              <Select
                name="issuerProfileId"
                value={issuerProfileId}
                onValueChange={setIssuerProfileId}
              >
                <SelectTrigger className="w-full min-w-0 [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:truncate">
                  <SelectValue placeholder="เลือกหัวเอกสาร" />
                </SelectTrigger>
                <SelectContent>
                  {issuerOptions.map((profile) => (
                    <SelectItem key={profile.id} value={profile.id}>
                      {profile.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="rentIssueDate">วันที่ออกบิล</Label>
              <Input
                id="rentIssueDate"
                name="issueDate"
                type="date"
                required
                value={issueDate}
                onChange={(event) => setIssueDate(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="rentDueDate">กำหนดชำระ</Label>
              <Input
                id="rentDueDate"
                name="dueDate"
                type="date"
                required
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="rentRentalPeriod">รอบค่าเช่า</Label>
            <Input
              id="rentRentalPeriod"
              name="rentalPeriod"
              value={rentalPeriod}
              placeholder="เช่น 1-30 พย 69"
              onChange={(event) => setRentalPeriod(event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              ระบบจะนำรอบค่าเช่านี้ไปต่อท้ายในรายละเอียดรายการบนใบแจ้งหนี้ให้อัตโนมัติ
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="grid gap-2">
              <Label htmlFor="rentAmount">ค่าเช่า (บาท)</Label>
              <Input
                id="rentAmount"
                name="rentAmount"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                required
                value={rentAmount}
                onChange={(event) => setRentAmount(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="rentDiscount">ส่วนลด (บาท)</Label>
              <Input
                id="rentDiscount"
                name="discount"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                required
                value={discount}
                onChange={(event) => setDiscount(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label>VAT</Label>
              <Select
                name="vatEnabled"
                value={vatEnabled}
                onValueChange={setVatEnabled}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="yes">คิด VAT {formatNumber(vatRate)}%</SelectItem>
                  <SelectItem value="no">ไม่คิด VAT</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="rentDescription">รายละเอียดค่าเช่า</Label>
            <Textarea
              id="rentDescription"
              rows={3}
              required
              value={description}
              placeholder="ระบุรายละเอียดค่าเช่าหรือข้อความเพิ่มเติม (ขึ้นบรรทัดใหม่ได้)"
              onChange={(event) => {
                setDescriptionDirty(true);
                setDescription(event.target.value);
              }}
            />
            <p className="text-xs text-muted-foreground">
              ข้อความที่จะแสดงในรายการ: <span className="font-medium text-foreground">{composedPrimaryDescription || "-"}</span>
            </p>
          </div>

          <div className="grid gap-3 rounded-2xl border border-border/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Label>รายการเพิ่มเติม</Label>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  เพิ่มรายการย่อยอื่น ๆ ในใบแจ้งหนี้ใบเดียวกันได้ (ไม่บังคับ)
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={addExtraItem}>
                <Plus className="size-4" />
                เพิ่มรายการ
              </Button>
            </div>
            {extraItems.length ? (
              <div className="grid gap-3">
                {extraItems.map((row, index) => (
                  <div
                    key={row.id}
                    className="grid min-w-0 gap-3 rounded-xl border border-border/70 p-3 sm:grid-cols-[minmax(0,1fr)_5.5rem_8rem_2.5rem]"
                  >
                    <div className="grid min-w-0 gap-1.5">
                      <Label htmlFor={`rentExtraDescription-${row.id}`}>รายละเอียด</Label>
                      <Textarea
                        id={`rentExtraDescription-${row.id}`}
                        rows={2}
                        className="min-h-[2.75rem]"
                        required
                        value={row.description}
                        placeholder={`รายการเพิ่มเติม ${index + 1}`}
                        onChange={(event) =>
                          updateExtraItem(row.id, "description", event.target.value)
                        }
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor={`rentExtraQuantity-${row.id}`}>จำนวน</Label>
                      <Input
                        id={`rentExtraQuantity-${row.id}`}
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={row.quantity}
                        onChange={(event) =>
                          updateExtraItem(row.id, "quantity", event.target.value)
                        }
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label htmlFor={`rentExtraPrice-${row.id}`}>ราคา/หน่วย</Label>
                      <Input
                        id={`rentExtraPrice-${row.id}`}
                        type="number"
                        min="0.01"
                        step="0.01"
                        inputMode="decimal"
                        required
                        value={row.unitPrice}
                        onChange={(event) =>
                          updateExtraItem(row.id, "unitPrice", event.target.value)
                        }
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="mt-6 size-9 text-destructive"
                      onClick={() => removeExtraItem(row.id)}
                    >
                      <Trash2 className="size-4" />
                      <span className="sr-only">ลบรายการเพิ่มเติม</span>
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="rentNotes">หมายเหตุเพิ่มเติม (ไม่บังคับ)</Label>
            <Textarea
              id="rentNotes"
              name="notes"
              rows={2}
              value={notes}
              placeholder="เช่น เงื่อนไขการชำระเงิน หรือรายละเอียดเพิ่มเติมท้ายใบแจ้งหนี้"
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>

          <div className="grid gap-2 rounded-2xl bg-muted/40 p-4" aria-live="polite" aria-atomic="true">
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <Info label="รวมก่อน VAT" value={formatCurrency(subtotal)} className="font-mono text-[var(--font-mono)]" />
              {discountAmount > 0 ? (
                <Info label="ส่วนลด" value={formatCurrency(discountAmount)} className="font-mono text-[var(--font-mono)]" />
              ) : null}
              <Info label={`VAT ${formatNumber(vatRate)}%`} value={formatCurrency(vatAmount)} className="font-mono text-[var(--font-mono)]" />
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border/70 pt-3">
              <span className="text-sm font-medium">ยอดรวมทั้งสิ้น</span>
              <span className="text-xl font-semibold tracking-tight text-primary tabular-nums">
                {formatCurrency(grandTotal)}
              </span>
            </div>
          </div>

          {submitError ? (
            <p className="text-sm text-destructive" role="alert">
              {submitError}
            </p>
          ) : null}

          <Button
            type="submit"
            disabled={!unitId || !issuerProfileId || submitting}
            className="w-full"
          >
            {submitting ? (
              <>
                <LoaderCircle className="size-4 animate-spin" /> กำลังบันทึก…
              </>
            ) : (
              "ออกใบแจ้งหนี้"
            )}
          </Button>
        </fieldset>
      </form>
    </DialogContent>
  );
}

function FuelTransportInvoiceDialog({
  data,
  activeCycle,
  onSubmit,
}: {
  data: DashboardData;
  activeCycle: DashboardData["cycles"][number];
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
}) {
  const initialTenantId = data.tenants[0]?.id ?? "";
  const [tenantId, setTenantId] = useState(initialTenantId);
  const defaultIssuer = getDefaultIssuerProfile(data);
  const [issuerProfileId, setIssuerProfileId] = useState(defaultIssuer?.id ?? "");
  const [carryoverMode, setCarryoverMode] = useState<"include" | "display">("display");
  const defaultTripDate = activeCycle.periodStart.slice(0, 10);
  const [tripRows, setTripRows] = useState<FuelTripFormRow[]>(() => [
    createFuelTripRow(
      defaultTripDate,
      0,
      getDefaultFuelTransportUnitPrice(getTenant(data, initialTenantId)),
    ),
  ]);
  const [sameQuantity, setSameQuantity] = useState(false);
  const [samePrice, setSamePrice] = useState(false);
  const [sharedQuantity, setSharedQuantity] = useState("");
  const [sharedPrice, setSharedPrice] = useState(
    getDefaultFuelTransportUnitPrice(getTenant(data, initialTenantId)),
  );
  const [sharedSnapshot, setSharedSnapshot] = useState<FuelTripFormRow[] | null>(null);
  const [tripsToAdd, setTripsToAdd] = useState("1");
  const [discount, setDiscount] = useState("0");
  const [vatEnabled, setVatEnabled] = useState(
    getTenant(data, initialTenantId)?.vatEnabled ?? true ? "yes" : "no",
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const submissionLock = useRef(false);
  const createAutoCarryovers = (nextTenantId: string) =>
    data.invoices
      .filter(
        (invoice) =>
          invoice.tenantId === nextTenantId &&
          invoice.type === "fuel_transport" &&
          invoice.balance > 0 &&
          invoice.status !== "void",
      )
      .map((invoice, index) =>
        createFuelCarryoverRow(index, {
          sourceInvoiceId: invoice.id,
          sourceInvoiceNo: invoice.invoiceNo,
          label: `ยอดค้าง ${invoice.invoiceNo}`,
          periodLabel:
            data.cycles.find((cycle) => cycle.id === invoice.cycleId)?.label ??
            invoice.invoiceNo,
          amount: String(invoice.balance),
        }),
      );
  const [carryoverRows, setCarryoverRows] = useState<FuelCarryoverFormRow[]>(() =>
    createAutoCarryovers(data.tenants[0]?.id ?? ""),
  );
  const tenant = getTenant(data, tenantId);
  const defaultFuelUnitPrice = getDefaultFuelTransportUnitPrice(tenant);
  const normalizedTrips = useMemo(
    () => normalizeFuelTripRows(tripRows),
    [tripRows],
  );
  const normalizedCarryovers = useMemo(
    () => normalizeFuelCarryoverRows(carryoverRows, carryoverMode === "include").map((row) =>
      row.sourceInvoiceId ? { ...row, includedInTotal: false } : row,
    ),
    [carryoverRows, carryoverMode],
  );
  const tripSubtotal = normalizedTrips.reduce(
    (sum, row) => sum + row.quantity * row.unitPrice,
    0,
  );
  const carryoverTotal = normalizedCarryovers.reduce(
    (sum, row) => sum + row.amount,
    0,
  );
  const includedCarryoverTotal = normalizedCarryovers
    .filter((row) => row.includedInTotal)
    .reduce((sum, row) => sum + row.amount, 0);
  const totalLiters = normalizedTrips.reduce((sum, row) => sum + row.quantity, 0);
  const vatRate = data.issuerProfiles.find((profile) => profile.id === issuerProfileId)?.vatRate
    ?? data.organization.vatRate;
  const taxable = Math.max(tripSubtotal - Math.max(Number(discount) || 0, 0), 0);
  const vatAmount = vatEnabled === "yes" ? taxable * vatRate / 100 : 0;
  const grandTotal = taxable + vatAmount + includedCarryoverTotal;
  const validTrips = tripRows.every((row) =>
    row.date && row.quantity.trim() && Number.isInteger(Number(row.quantity))
    && Number(row.quantity) > 0 && row.unitPrice.trim()
    && Number.isFinite(Number(row.unitPrice)) && Number(row.unitPrice) > 0,
  );
  const addCount = Number(tripsToAdd);
  const validAddCount = Number.isInteger(addCount) && addCount >= 1 && addCount <= 31;
  const itemsJson = JSON.stringify(normalizedTrips);
  const carryoversJson = JSON.stringify(normalizedCarryovers);

  const updateTenant = (nextTenantId: string) => {
    const currentDefaultUnitPrice = getDefaultFuelTransportUnitPrice(
      getTenant(data, tenantId),
    );
    const nextDefaultUnitPrice = getDefaultFuelTransportUnitPrice(
      getTenant(data, nextTenantId),
    );

    setTenantId(nextTenantId);
    setVatEnabled(getTenant(data, nextTenantId)?.vatEnabled ?? true ? "yes" : "no");
    setSharedSnapshot(null);
    const nextSharedPrice = sharedPrice === "" || sharedPrice === currentDefaultUnitPrice
      ? nextDefaultUnitPrice : sharedPrice;
    setSharedPrice(nextSharedPrice);
    setTripRows((current) =>
      current.map((row) =>
        samePrice
          ? { ...row, unitPrice: nextSharedPrice }
          : row.unitPrice === "" || row.unitPrice === currentDefaultUnitPrice
          ? { ...row, unitPrice: nextDefaultUnitPrice }
          : row,
      ),
    );
    setCarryoverRows(createAutoCarryovers(nextTenantId));
  };

  const updateTripRow = (
    rowId: string,
    key: keyof Omit<FuelTripFormRow, "id">,
    value: string,
  ) => {
    setTripRows((current) =>
      current.map((row) =>
        row.id === rowId ? { ...row, [key]: value } : row,
      ),
    );
  };

  const nextTripIndex = (rows: FuelTripFormRow[]) => Math.max(
    rows.length,
    ...rows.map((row) => Number(/^รอบวิ่ง (\d+)$/.exec(row.label)?.[1]) || 0),
  );

  const addTripRows = () => {
    if (!validAddCount) return;
    setTripRows((current) => {
      const last = current.at(-1);
      const latestDate = current.reduce((latest, row) => row.date > latest ? row.date : latest, "") || defaultTripDate;
      const nextIndex = nextTripIndex(current);
      const added = Array.from({ length: addCount }, (_, index) => ({
        ...createFuelTripRow(latestDate, nextIndex + index, samePrice ? sharedPrice : last?.unitPrice || defaultFuelUnitPrice),
        quantity: sameQuantity ? sharedQuantity : last?.quantity ?? "",
      }));
      return [...current, ...added];
    });
  };

  const copyTripRow = (rowId: string) => {
    setTripRows((current) => {
      const index = current.findIndex((row) => row.id === rowId);
      if (index < 0) return current;
      const source = current[index];
      const copied = {
        ...createFuelTripRow(source.date, nextTripIndex(current), samePrice ? sharedPrice : source.unitPrice),
        quantity: sameQuantity ? sharedQuantity : source.quantity,
      };
      return [...current.slice(0, index + 1), copied, ...current.slice(index + 1)];
    });
  };

  const toggleSharedValue = (key: "quantity" | "unitPrice", enabled: boolean) => {
    if (enabled && !sharedSnapshot) setSharedSnapshot(tripRows.map((row) => ({ ...row })));
    const value = key === "quantity" ? sharedQuantity || tripRows[0]?.quantity || "" : sharedPrice;
    if (key === "quantity") {
      setSameQuantity(enabled);
      if (enabled) setSharedQuantity(value);
    } else {
      setSamePrice(enabled);
    }
    if (enabled) setTripRows((current) => current.map((row) => ({ ...row, [key]: value })));
  };

  const updateSharedValue = (key: "quantity" | "unitPrice", value: string) => {
    if (key === "quantity") setSharedQuantity(value);
    else setSharedPrice(value);
    setTripRows((current) => current.map((row) => ({ ...row, [key]: value })));
  };

  const restoreSharedValues = () => {
    if (!sharedSnapshot) return;
    setTripRows((current) => current.map((row) => {
      const previous = sharedSnapshot.find((snapshot) => snapshot.id === row.id);
      return previous ? { ...row, quantity: previous.quantity, unitPrice: previous.unitPrice } : row;
    }));
    setSameQuantity(false);
    setSamePrice(false);
    setSharedSnapshot(null);
  };

  const sortTripsByDate = () => {
    setTripRows((current) =>
      [...current].sort((a, b) => {
        const dateSort = a.date.localeCompare(b.date);
        if (dateSort) return dateSort;
        return a.label.localeCompare(b.label, "th", { numeric: true });
      }),
    );
  };

  const moveTripRow = (rowId: string, direction: -1 | 1) => {
    setTripRows((current) => {
      const index = current.findIndex((row) => row.id === rowId);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      const [row] = next.splice(index, 1);
      next.splice(nextIndex, 0, row);
      return next;
    });
  };

  const removeTripRow = (rowId: string) => {
    setTripRows((current) =>
      current.length > 1 ? current.filter((row) => row.id !== rowId) : current,
    );
  };

  const updateCarryoverRow = (
    rowId: string,
    key: keyof Omit<FuelCarryoverFormRow, "id" | "sourceInvoiceId" | "sourceInvoiceNo">,
    value: string,
  ) => {
    setCarryoverRows((current) =>
      current.map((row) =>
        row.id === rowId ? { ...row, [key]: value } : row,
      ),
    );
  };

  const addCarryoverRow = () => {
    setCarryoverRows((current) => [
      ...current,
      createFuelCarryoverRow(current.length),
    ]);
  };

  const removeCarryoverRow = (rowId: string) => {
    setCarryoverRows((current) => current.filter((row) => row.id !== rowId));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submissionLock.current) return;
    if (!validTrips || !event.currentTarget.reportValidity()) {
      setSubmitError("กรอกวันที่ จำนวนลิตร และบาทต่อลิตรให้ครบทุกเที่ยว");
      return;
    }
    submissionLock.current = true;
    setSubmitting(true);
    setSubmitError("");
    try {
      const ok = await onSubmit(event);
      if (!ok) setSubmitError("ยังบันทึกไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง");
    } catch {
      setSubmitError("บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally {
      submissionLock.current = false;
      setSubmitting(false);
    }
  };

  return (
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-5xl" showCloseButton={!submitting}
      onEscapeKeyDown={(event) => { if (submitting) event.preventDefault(); }}
      onPointerDownOutside={(event) => { if (submitting) event.preventDefault(); }}>
      <DialogHeader>
        <DialogTitle>ออกใบแจ้งหนี้ค่าขนส่งน้ำมัน</DialogTitle>
        <DialogDescription>ตั้งค่าร่วมกันทุกเที่ยว หรือกรอกแยกแต่ละเที่ยว แล้วตรวจยอดก่อนออกใบแจ้งหนี้</DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="grid gap-4" aria-busy={submitting}>
        <input type="hidden" name="billingCycleId" value={activeCycle.id} />
        <input type="hidden" name="type" value="fuel_transport" />
        <input type="hidden" name="itemsJson" value={itemsJson} />
        <input type="hidden" name="carryoversJson" value={carryoversJson} />
        <fieldset disabled={submitting} className="grid min-w-0 gap-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid min-w-0 gap-2">
            <Label>ผู้ถูกเรียกเก็บ</Label>
            <Select name="tenantId" value={tenantId} onValueChange={updateTenant}>
              <SelectTrigger className="w-full min-w-0 [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:truncate">
                <SelectValue placeholder="เลือกผู้ถูกเรียกเก็บ" />
              </SelectTrigger>
              <SelectContent className="max-w-[calc(100vw-3rem)]">
                {data.tenants.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    <span className="block max-w-[32rem] truncate">
                      {item.code} · {item.name}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid min-w-0 gap-2">
            <Label>หัวเอกสาร</Label>
            <Select
              name="issuerProfileId"
              value={issuerProfileId}
              onValueChange={setIssuerProfileId}
            >
              <SelectTrigger className="w-full min-w-0 [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:truncate">
                <SelectValue placeholder="เลือกหัวเอกสาร" />
              </SelectTrigger>
              <SelectContent>
                {getSelectableIssuerProfiles(data, issuerProfileId).map((profile) => (
                  <SelectItem key={profile.id} value={profile.id}>
                    {profile.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Field
            id="fuelIssueDate"
            label="วันที่ออกบิล"
            name="issueDate"
            type="date"
            defaultValue={today()}
          />
          <Field
            id="fuelDueDate"
            label="กำหนดชำระ"
            name="dueDate"
            type="date"
            defaultValue={dateInputValue(activeCycle.dueDate)}
          />
        </div>
        <div className="grid gap-3 rounded-2xl border border-border/70 bg-muted/40 p-4">
          <div>
            <h4 className="text-sm font-semibold">ตั้งค่าครั้งเดียวทุกเที่ยว</h4>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">ใช้กับเที่ยวที่มีอยู่และเที่ยวที่เพิ่มใหม่ ปิดตัวเลือกเพื่อแก้แต่ละเที่ยวแยกกัน</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-3 rounded-xl bg-background/80 p-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={sameQuantity} onChange={(event) => toggleSharedValue("quantity", event.target.checked)} className="size-4 accent-primary" />
                จำนวนลิตรเท่ากันทุกเที่ยว
              </label>
              {sameQuantity ? <div className="grid gap-2">
                <Label htmlFor="sharedFuelQuantity">จำนวนลิตรต่อเที่ยว</Label>
                <Input id="sharedFuelQuantity" type="number" min="1" step="1" required value={sharedQuantity} onChange={(event) => updateSharedValue("quantity", event.target.value)} inputMode="numeric" placeholder="เช่น 30000" />
              </div> : null}
            </div>
            <div className="grid gap-3 rounded-xl bg-background/80 p-3">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={samePrice} onChange={(event) => toggleSharedValue("unitPrice", event.target.checked)} className="size-4 accent-primary" />
                ราคาเท่ากันทุกเที่ยว
              </label>
              {samePrice ? <div className="grid gap-2">
                <Label htmlFor="sharedFuelPrice">บาทต่อลิตรทุกเที่ยว</Label>
                <Input id="sharedFuelPrice" type="number" min="0.01" step="0.01" required value={sharedPrice} onChange={(event) => updateSharedValue("unitPrice", event.target.value)} inputMode="decimal" />
              </div> : null}
            </div>
          </div>
          {sharedSnapshot ? <div className="grid gap-1 sm:flex sm:items-center sm:justify-between sm:gap-3">
            <p className="text-xs text-muted-foreground">คืนค่าลิตรและราคาของเที่ยวที่มีอยู่ก่อนเปิดใช้ร่วมกันได้</p>
            <Button type="button" variant="ghost" size="sm" onClick={restoreSharedValues} className="justify-self-start">
              <Undo2 className="size-4" /> คืนค่าเดิม
            </Button>
          </div> : null}
        </div>

        <div className="grid gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label>รายการรายวัน <span className="text-muted-foreground">{tripRows.length} เที่ยว</span></Label>
            <Button type="button" variant="ghost" size="sm" onClick={sortTripsByDate} className="shrink-0">เรียงตามวันที่</Button>
          </div>
          <div className="grid gap-3">
            {tripRows.map((row, index) => (
              <div
                key={row.id}
                className="grid min-w-0 gap-3 rounded-2xl border border-border/70 p-3 sm:grid-cols-2 lg:grid-cols-[9rem_minmax(0,1fr)_7rem_7rem_7rem_8.5rem]"
              >
                <div className="grid gap-2">
                  <Label htmlFor={`fuelTripDate-${row.id}`}>วันที่วิ่ง</Label>
                  <Input
                    id={`fuelTripDate-${row.id}`}
                    type="date"
                    required
                    value={row.date}
                    onChange={(event) =>
                      updateTripRow(row.id, "date", event.target.value)
                    }
                  />
                </div>
                <div className="grid min-w-0 gap-2">
                  <Label htmlFor={`fuelTripLabel-${row.id}`}>รอบวิ่ง</Label>
                  <Input
                    id={`fuelTripLabel-${row.id}`}
                    value={row.label}
                    placeholder={`รอบวิ่ง ${index + 1}`}
                    onChange={(event) =>
                      updateTripRow(row.id, "label", event.target.value)
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor={`fuelTripQuantity-${row.id}`}>จำนวนลิตร</Label>
                  <Input
                    id={`fuelTripQuantity-${row.id}`}
                    type="number"
                    min="1"
                    step="1"
                    required
                    readOnly={sameQuantity}
                    inputMode="numeric"
                    className={cn(sameQuantity && "bg-muted/50 text-muted-foreground")}
                    value={row.quantity}
                    onChange={(event) =>
                      updateTripRow(row.id, "quantity", event.target.value)
                    }
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor={`fuelTripPrice-${row.id}`}>บาทต่อลิตร</Label>
                  <Input
                    id={`fuelTripPrice-${row.id}`}
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    readOnly={samePrice}
                    inputMode="decimal"
                    className={cn(samePrice && "bg-muted/50 text-muted-foreground")}
                    value={row.unitPrice}
                    onChange={(event) =>
                      updateTripRow(row.id, "unitPrice", event.target.value)
                    }
                  />
                </div>
                <Info
                  label="ยอด"
                  value={formatCurrency((Number(row.quantity) || 0) * (Number(row.unitPrice) || 0))}
                  className="pt-1 font-mono text-[var(--font-mono)]"
                />
                <div className="flex items-end gap-1 lg:pt-6">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    title="คัดลอกเที่ยว"
                    onClick={() => copyTripRow(row.id)}
                  >
                    <Copy className="size-4" />
                    <span className="sr-only">คัดลอกเที่ยว {index + 1}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    disabled={index === 0}
                    onClick={() => moveTripRow(row.id, -1)}
                  >
                    <ArrowUp className="size-4" />
                    <span className="sr-only">เลื่อนขึ้น</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    disabled={index === tripRows.length - 1}
                    onClick={() => moveTripRow(row.id, 1)}
                  >
                    <ArrowDown className="size-4" />
                    <span className="sr-only">เลื่อนลง</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-8 text-destructive"
                    disabled={tripRows.length === 1}
                    onClick={() => removeTripRow(row.id)}
                  >
                    <Trash2 className="size-4" />
                    <span className="sr-only">ลบรายการ</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <div className="grid gap-2 rounded-xl bg-muted/40 p-3 sm:grid-cols-[minmax(0,1fr)_6rem_auto] sm:items-end">
            <p className="text-xs leading-relaxed text-muted-foreground">เที่ยวใหม่ใช้วันที่ล่าสุดและค่าลิตร/ราคาของเที่ยวก่อนหน้า</p>
            <div className="grid gap-2">
              <Label htmlFor="fuelTripsToAdd">จำนวนเที่ยว (1–31)</Label>
              <Input id="fuelTripsToAdd" type="text" inputMode="numeric" maxLength={2} value={tripsToAdd} onChange={(event) => setTripsToAdd(event.target.value)} />
            </div>
            <Button type="button" variant="outline" onClick={addTripRows} disabled={!validAddCount} className="w-full">
              <Plus className="size-4" /> เพิ่ม {validAddCount ? addCount : ""} เที่ยว
            </Button>
          </div>
        </div>

        <div className="grid gap-3 rounded-2xl border border-border/70 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Label>ยอดค้างเก่า</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                ยอดจากใบเดิมแสดงไว้อ้างอิงและชำระตามใบเดิม ยอดค้างที่เพิ่มเองเลือกนำมารวมได้
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={addCarryoverRow}>
              <Plus className="size-4" />
              เพิ่มยอดค้าง
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-[16rem_1fr]">
            <div className="grid gap-2">
              <Label>การคิดยอดค้าง</Label>
              <Select
                value={carryoverMode}
                onValueChange={(value) => setCarryoverMode(value as "include" | "display")}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="include">รวมยอดที่เพิ่มเอง</SelectItem>
                  <SelectItem value="display">แสดงอ้างอิง</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              <Info label="ยอดค้างเก่า" value={formatCurrency(carryoverTotal)} className="font-mono text-[var(--font-mono)]" />
              <Info label="นำไปรวมยอด" value={formatCurrency(includedCarryoverTotal)} className="font-mono text-[var(--font-mono)]" />
              <Info label="ยอดก่อน VAT" value={formatCurrency(tripSubtotal)} className="font-mono text-[var(--font-mono)]" />
            </div>
          </div>
          {carryoverRows.length ? (
            <div className="grid gap-2">
              {carryoverRows.map((row, index) => (
                <div
                  key={row.id}
                  className="grid min-w-0 gap-2 rounded-xl border border-border/70 p-3 lg:grid-cols-[minmax(0,1fr)_9rem_7rem_7rem_7rem_2.5rem]"
                >
                  <Input
                    value={row.label}
                    placeholder={`ยอดค้าง ${index + 1}`}
                    onChange={(event) => updateCarryoverRow(row.id, "label", event.target.value)}
                  />
                  <Input
                    value={row.periodLabel}
                    placeholder="เดือน"
                    onChange={(event) => updateCarryoverRow(row.id, "periodLabel", event.target.value)}
                  />
                  <Input
                    type="number"
                    min="0"
                    step="1"
                    value={row.quantity}
                    placeholder="ลิตร"
                    onChange={(event) => updateCarryoverRow(row.id, "quantity", event.target.value)}
                  />
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={row.unitPrice}
                    placeholder="บาท/ลิตร"
                    onChange={(event) => updateCarryoverRow(row.id, "unitPrice", event.target.value)}
                  />
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    value={row.amount}
                    placeholder="ยอดเงิน"
                    onChange={(event) => updateCarryoverRow(row.id, "amount", event.target.value)}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-9 text-destructive"
                    onClick={() => removeCarryoverRow(row.id)}
                  >
                    <Trash2 className="size-4" />
                    <span className="sr-only">ลบยอดค้าง</span>
                  </Button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">ไม่มีใบค่าน้ำมันเก่าที่ยังค้าง</p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="fuelDiscount">ส่วนลด</Label>
            <Input id="fuelDiscount" name="discount" type="number" min="0" step="0.01" required value={discount} onChange={(event) => setDiscount(event.target.value)} inputMode="decimal" />
          </div>
          <div className="grid gap-2">
            <Label>VAT</Label>
            <Select
              name="vatEnabled"
              value={vatEnabled}
              onValueChange={setVatEnabled}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="yes">คิด VAT {formatNumber(vatRate)}%</SelectItem>
                <SelectItem value="no">ไม่คิด VAT</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <Field
          label="รายละเอียด"
          name="description"
          defaultValue={`ค่าขนส่งน้ำมัน ${activeCycle.label}`}
        />
        <div className="grid gap-3 rounded-2xl bg-muted/40 p-4" aria-live="polite" aria-atomic="true">
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <Info label="จำนวนเที่ยว" value={`${tripRows.length} เที่ยว`} />
            <Info label="ลิตรรวม" value={`${formatNumber(totalLiters)} ลิตร`} />
            <Info label="ก่อน VAT / ส่วนลด" value={formatCurrency(tripSubtotal)} />
            <Info label={`VAT ${formatNumber(vatRate)}%`} value={formatCurrency(vatAmount)} />
          </div>
          <div className="grid grid-cols-2 gap-3 border-t border-border/70 pt-3 text-sm">
            <Info label="ส่วนลด" value={formatCurrency(Math.max(Number(discount) || 0, 0))} />
            <Info label="ยอดค้างที่นำมารวม" value={formatCurrency(includedCarryoverTotal)} />
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-border/70 pt-3">
            <span className="text-sm font-medium">ยอดสุทธิ</span>
            <span className="text-xl font-semibold tracking-tight text-primary tabular-nums">{formatCurrency(grandTotal)}</span>
          </div>
        </div>
        {submitError ? <p className="text-sm text-destructive" role="alert">{submitError}</p> : null}
        <Button type="submit" disabled={!data.tenants.length || !issuerProfileId || submitting} className="w-full">
          {submitting ? <><LoaderCircle className="size-4 animate-spin" /> กำลังบันทึก…</> : "ออกใบแจ้งหนี้"}
        </Button>
        </fieldset>
      </form>
    </DialogContent>
  );
}
