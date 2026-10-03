"use client";

import { useState, useMemo, useRef, type FormEvent } from "react";
import { Mail, Plus, LoaderCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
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
import { Label } from "@/components/ui/label";
import type { DashboardData, Payment } from "@/lib/types";
import { formatCurrency, formatDate } from "@/lib/billing";
import {
  EmptyState,
  Field,
  PrintButton,
  getTenant,
  methodText,
  today,
} from "./utils";

export function PaymentPanel({
  data,
  cycleId,
  onSendReceipt,
  onVoidPayment,
  onPaymentSubmit,
}: {
  data: DashboardData;
  cycleId: string;
  onSendReceipt: (paymentId: string) => void;
  onVoidPayment: (paymentId: string) => Promise<boolean>;
  onPaymentSubmit: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
}) {
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const handlePaymentSubmitInternal = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submittingRef.current) return false;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const ok = await onPaymentSubmit(e);
      if (ok) setPaymentOpen(false);
      return ok;
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const openInvoicesCount = data.invoices.filter(
    (invoice) => invoice.balance > 0 && invoice.status !== "void",
  ).length;

  return (
    <section className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-muted-foreground">บันทึกและประวัติการชำระเงิน</h3>
        <Dialog open={paymentOpen} onOpenChange={(open) => {
          if (!submittingRef.current) setPaymentOpen(open);
        }}>
          <DialogTrigger asChild>
            <Button type="button" disabled={openInvoicesCount === 0} onClick={() => setPaymentOpen(true)}>
              <Plus className="size-4" />
              บันทึกรับเงิน
            </Button>
          </DialogTrigger>
          {paymentOpen ? <PaymentDialog data={data} isSubmitting={isSubmitting} onSubmit={handlePaymentSubmitInternal} /> : null}
        </Dialog>
      </div>

      <PaymentList
        data={data}
        cycleId={cycleId}
        onSendReceipt={onSendReceipt}
        onVoidPayment={onVoidPayment}
      />
    </section>
  );
}

export function PaymentList({
  data,
  cycleId,
  compact,
  onSendReceipt,
  onVoidPayment,
}: {
  data: DashboardData;
  cycleId?: string;
  compact?: boolean;
  onSendReceipt?: (paymentId: string) => void;
  onVoidPayment?: (paymentId: string) => Promise<boolean>;
}) {
  const payments = useMemo(() => {
    const cycleInvoiceIds = new Set(
      data.invoices
        .filter((invoice) => !cycleId || invoice.cycleId === cycleId)
        .map((invoice) => invoice.id),
    );
    const sourcePayments = data.payments.filter((payment) =>
      cycleInvoiceIds.has(payment.invoiceId),
    );
    return compact ? sourcePayments.slice(0, 4) : sourcePayments;
  }, [data.payments, data.invoices, cycleId, compact]);

  if (!payments.length) return <EmptyState label="ยังไม่มีรายการชำระเงิน" />;

  return (
    <div className="grid gap-3">
      {payments.map((payment) => {
        const invoice = data.invoices.find((item) => item.id === payment.invoiceId);
        const tenant = invoice ? getTenant(data, invoice.tenantId) : undefined;

        return (
          <Card key={payment.id} className="rounded-md border border-border shadow-xs">
            <CardContent className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-xs text-muted-foreground">{payment.receiptNo}</p>
                  <Badge variant="outline" className="rounded-sm text-xs">
                    {methodText[payment.method]}
                  </Badge>
                </div>
                <p className="mt-1 truncate text-sm text-foreground">
                  {tenant?.name ?? "-"} · {invoice?.invoiceNo ?? "-"} ·{" "}
                  {formatDate(payment.paidAt)}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                <span className="font-mono font-bold text-base text-foreground sm:min-w-32 sm:text-right">
                  {formatCurrency(payment.amount)}
                </span>
                <div className="flex gap-1.5 items-center">
                  {onSendReceipt ? (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => onSendReceipt(payment.id)}
                      title="ส่งใบเสร็จ"
                      className="h-8 w-8"
                    >
                      <Mail className="size-4" />
                    </Button>
                  ) : null}
                  <PrintButton href={`/print/receipt/${payment.id}`} />
                  {onVoidPayment && payment.refundStatus === "none" ? (
                    <VoidPaymentButton
                      payment={payment}
                      onVoidPayment={onVoidPayment}
                    />
                  ) : null}
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function VoidPaymentButton({
  payment,
  onVoidPayment,
}: {
  payment: Payment;
  onVoidPayment: (paymentId: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);

  const handleVoid = async () => {
    const ok = await onVoidPayment(payment.id);
    if (ok) {
      setOpen(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          className="border-destructive/30 text-destructive hover:bg-destructive/10"
          onClick={() => setOpen(true)}
        >
          ยกเลิก
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-destructive font-bold">ยืนยันการยกเลิกรายการรับเงิน</DialogTitle>
          <DialogDescription className="leading-relaxed text-sm">
            คุณแน่ใจหรือไม่ว่าต้องการยกเลิกใบเสร็จรับเงินเลขที่ **{payment.receiptNo}**? การยกเลิกจะปรับปรุงยอดเงินคงเหลือในใบแจ้งหนี้ให้กลับมามียอดค้างตามเดิม
          </DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-2 pt-3 border-t border-border/50">
          <Button variant="outline" size="sm" onClick={() => setOpen(false)}>ย้อนกลับ</Button>
          <Button variant="destructive" size="sm" onClick={handleVoid}>ยืนยันยกเลิกรับเงิน</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PaymentDialog({
  data,
  isSubmitting,
  onSubmit,
}: {
  data: DashboardData;
  isSubmitting: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
}) {
  const openInvoices = data.invoices.filter(
    (invoice) => invoice.balance > 0 && invoice.status !== "void",
  );
  const [invoiceId, setInvoiceId] = useState(openInvoices[0]?.id ?? "");
  const [amount, setAmount] = useState(String(openInvoices[0]?.balance ?? ""));
  const [submitError, setSubmitError] = useState("");
  const invoice = data.invoices.find((item) => item.id === invoiceId);

  function selectInvoice(nextInvoiceId: string) {
    const nextInvoice = openInvoices.find((item) => item.id === nextInvoiceId);
    setInvoiceId(nextInvoiceId);
    setAmount(String(nextInvoice?.balance ?? ""));
    setSubmitError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;
    setSubmitError("");
    try {
      const ok = await onSubmit(event);
      if (!ok) setSubmitError("บันทึกไม่สำเร็จ ตรวจสอบข้อมูลแล้วลองอีกครั้ง");
    } catch {
      setSubmitError("บันทึกไม่สำเร็จ ลองอีกครั้ง");
    }
  }

  return (
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl" showCloseButton={!isSubmitting}>
      <DialogHeader>
        <DialogTitle>บันทึกชำระเงิน</DialogTitle>
        <DialogDescription>ออกเลขใบเสร็จหลังบันทึกยอดรับเงิน</DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="grid min-w-0 gap-4" aria-busy={isSubmitting}>
        <div className="grid gap-2">
          <Label htmlFor="paymentInvoice">ใบแจ้งหนี้</Label>
          <Select name="invoiceId" value={invoiceId} onValueChange={selectInvoice} disabled={isSubmitting}>
            <SelectTrigger id="paymentInvoice" className="w-full min-w-0 [&_[data-slot=select-value]]:block [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:truncate">
              <SelectValue placeholder="เลือกใบแจ้งหนี้" />
            </SelectTrigger>
            <SelectContent className="max-w-[calc(100vw-3rem)]">
              {openInvoices.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  <span className="block max-w-[32rem] truncate">
                    {item.invoiceNo} · {getTenant(data, item.tenantId)?.name ?? ""} · ค้าง {formatCurrency(item.balance)}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="paymentAmount">ยอดรับ</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-auto px-2 py-1 text-xs text-primary"
                disabled={!invoice || isSubmitting}
                onClick={() => setAmount(String(invoice?.balance ?? ""))}
              >
                รับเต็มยอด
              </Button>
            </div>
            <Input
              id="paymentAmount"
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              inputMode="decimal"
              required
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              readOnly={isSubmitting}
              aria-describedby="paymentBalance"
            />
            <p id="paymentBalance" className="text-xs text-muted-foreground">
              ยอดค้าง {formatCurrency(invoice?.balance ?? 0)} · กรอกยอดบางส่วนได้
            </p>
          </div>
          <Field label="วันที่รับ" name="paidAt" type="date" defaultValue={today()} />
          <div className="grid gap-2">
            <Label htmlFor="paymentMethod">ช่องทาง</Label>
            <Select name="method" defaultValue="bank_transfer" disabled={isSubmitting}>
              <SelectTrigger id="paymentMethod" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bank_transfer">โอนธนาคาร</SelectItem>
                <SelectItem value="promptpay">พร้อมเพย์</SelectItem>
                <SelectItem value="cash">เงินสด</SelectItem>
                <SelectItem value="other">อื่น ๆ</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Field label="เลขอ้างอิง (ถ้ามี)" name="reference" required={false} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="paymentNotes">หมายเหตุ</Label>
          <Textarea id="paymentNotes" name="notes" rows={3} readOnly={isSubmitting} />
        </div>
        {submitError ? <p role="alert" className="text-sm text-destructive">{submitError}</p> : null}
        <Button type="submit" disabled={!invoice || Number(amount) <= 0 || isSubmitting} className="w-full">
          {isSubmitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
          {isSubmitting ? "กำลังบันทึก…" : "บันทึกชำระเงิน"}
        </Button>
      </form>
    </DialogContent>
  );
}
