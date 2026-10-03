/* eslint-disable @next/next/no-img-element */

import type { ReactNode } from "react";
import * as QRCode from "qrcode";
import { formatInvoiceType, formatNumber } from "@/lib/billing";
import type { InvoiceMeterEvidence } from "@/lib/dashboard-data";
import type {
  BillingCycle,
  DashboardData,
  Invoice,
  IssuerProfile,
  Tenant,
} from "@/lib/types";

function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatUnitPrice(value: number) {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(value);
}

function formatInvoiceDate(value: string) {
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

function formatMeterDate(value: string) {
  const date = new Date(value);
  const year = String((date.getFullYear() + 543) % 100).padStart(2, "0");

  return `${date.getDate()}/${date.getMonth() + 1}/${year}`;
}

function documentTitle(invoice: Invoice) {
  if (invoice.type === "electricity") return "ใบแจ้งหนี้ค่าไฟฟ้า";
  if (invoice.type === "fuel_transport") return "ใบแจ้งหนี้ค่าขนส่งน้ำมัน";
  if (invoice.type === "rent") return "ใบแจ้งหนี้/ใบวางบิล";
  return `ใบแจ้งหนี้${formatInvoiceType(invoice.type)}`;
}

function invoiceStatusText(status: Invoice["status"]) {
  const labels: Record<Invoice["status"], string> = {
    draft: "ร่าง",
    issued: "รอชำระ",
    partial: "ชำระบางส่วน",
    paid: "ชำระแล้ว",
    overdue: "เกินกำหนด",
    void: "ยกเลิก",
  };

  return labels[status];
}

function addressLines(value: string) {
  return value
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

const thaiDigits = [
  "ศูนย์",
  "หนึ่ง",
  "สอง",
  "สาม",
  "สี่",
  "ห้า",
  "หก",
  "เจ็ด",
  "แปด",
  "เก้า",
];

function thaiNumberBelowMillion(value: number) {
  const units = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];
  const digits = String(value).split("").map(Number);

  return digits
    .map((digit, index) => {
      if (!digit) return "";

      const place = digits.length - index - 1;

      if (place === 0 && digit === 1 && digits.length > 1) return "เอ็ด";
      if (place === 1 && digit === 1) return "สิบ";
      if (place === 1 && digit === 2) return "ยี่สิบ";

      return `${thaiDigits[digit]}${units[place]}`;
    })
    .join("");
}

function thaiNumberText(value: number): string {
  if (value === 0) return thaiDigits[0];
  if (value < 1_000_000) return thaiNumberBelowMillion(value);

  const million = Math.floor(value / 1_000_000);
  const remainder = value % 1_000_000;

  return `${thaiNumberText(million)}ล้าน${
    remainder ? thaiNumberBelowMillion(remainder) : ""
  }`;
}

function thaiBahtText(value: number) {
  const satangTotal = Math.round(value * 100);
  const baht = Math.floor(satangTotal / 100);
  const satang = satangTotal % 100;

  if (satang) {
    return `${thaiNumberText(baht)}บาท${thaiNumberText(satang)}สตางค์`;
  }

  return `${thaiNumberText(baht)}บาทถ้วน`;
}

function issuerForInvoice(data: DashboardData, invoice: Invoice): IssuerProfile {
  const fallback = data.issuerProfiles.find((profile) => profile.isDefault) ??
    data.issuerProfiles[0];

  return (
    data.issuerProfiles.find((profile) => profile.id === invoice.issuerProfileId) ??
    fallback ?? {
      ...data.organization,
      active: true,
      isDefault: true,
    }
  );
}

function formatCompactDate(value?: string) {
  if (!value) return "-";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("th-TH", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function InvoiceDocument({
  data,
  invoice,
  tenant,
  cycle,
  meterEvidence,
}: {
  data: DashboardData;
  invoice: Invoice;
  tenant: Tenant;
  cycle?: BillingCycle;
  meterEvidence: InvoiceMeterEvidence[];
}) {
  if (invoice.type === "fuel_transport") {
    return (
      <FuelTransportInvoiceDocument
        data={data}
        invoice={invoice}
        tenant={tenant}
        cycle={cycle}
      />
    );
  }

  const issuer = issuerForInvoice(data, invoice);
  const lines = addressLines(tenant.billingAddress);
  const evidenceByReadingId = new Map(
    meterEvidence.map((item) => [item.id, item]),
  );
  const invoiceRows = invoice.items.map(
    (item, index): {
      key: string;
      no: number;
      description: string;
      quantity: string;
      unitPrice: string;
      amount: string;
      evidence?: InvoiceMeterEvidence;
    } => {
      const evidence = item.meterReadingId
        ? evidenceByReadingId.get(item.meterReadingId)
        : undefined;

      return {
        key: item.id,
        no: index + 1,
        description: item.description,
        quantity: formatNumber(item.quantity),
        unitPrice: formatUnitPrice(item.unitPrice),
        amount: formatMoney(item.amount),
        evidence,
      };
    },
  );
  const blankRows = Array.from({
    length: Math.max(10 - invoiceRows.length, 0),
  });
  const organizationLines = addressLines(issuer.address);
  const tenantLines = lines.length ? lines : ["-"];
  const contactValue = [issuer.phone, issuer.email]
    .filter(Boolean)
    .join(" / ");
  const paymentLines = [
    issuer.bankAccountNumber
      ? `เลขที่บัญชี ${issuer.bankAccountNumber}`
      : "",
    issuer.bankAccountName
      ? `ชื่อบัญชี ${issuer.bankAccountName}`
      : "",
    issuer.bankName
      ? `ธนาคาร ${issuer.bankName}`
      : "",
    issuer.bankBranch ? `สาขา ${issuer.bankBranch}` : "",
    issuer.paymentLineId
      ? `โอนแล้วโปรดแจ้ง Line ID: ${issuer.paymentLineId}`
      : "",
  ].filter(Boolean);

  const rawPpId = issuer.promptpayId || issuer.taxId || issuer.phone || "";
  const cleanPp = rawPpId.replace(/[^0-9]/g, "");
  const hasValidPromptPay = cleanPp.length === 10 || cleanPp.length === 13 || cleanPp.length === 15;

  const qrPayload = hasValidPromptPay ? generatePromptPayPayload(cleanPp, invoice.total) : "";
  const qrImageUrl = qrPayload ? generateQrSvgDataUrl(qrPayload) : "";

  return (
    <article className="mx-auto w-full max-w-[210mm] bg-white p-3 text-[12px] leading-snug text-foreground print:max-w-none print:p-0 print:text-[11.5px] print:leading-snug print:text-black">
      <section className="mx-auto flex min-h-[297mm] w-[198mm] max-w-full flex-col bg-white px-6 py-6 print:min-h-[285mm] print:w-full print:px-0 print:py-0">
        <header className="grid gap-4 border-b-2 border-foreground pb-4 print:border-black print:pb-3 sm:grid-cols-[minmax(0,1fr)_62mm]">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-primary print:text-black">
              เอกสารเรียกเก็บเงิน
            </p>
            <h1 className="mt-1 text-[28px] font-semibold text-foreground print:text-[26px] print:text-black">
              {documentTitle(invoice)}
            </h1>
            <p className="mt-1 text-[12px] text-muted-foreground print:text-[11px] print:text-black">
              {formatInvoiceType(invoice.type)}
              {cycle?.label ? ` · ${cycle.label}` : ""}
            </p>
          </div>
          <div className="grid gap-1 rounded-sm border border-foreground p-3 print:border-black print:p-2">
            <DocMeta label="เลขที่เอกสาร" value={invoice.invoiceNo} />
            <DocMeta label="วันที่ออก" value={formatInvoiceDate(invoice.issueDate)} />
            <DocMeta label="ครบกำหนด" value={formatInvoiceDate(invoice.dueDate)} />
            <DocMeta label="สถานะ" value={invoiceStatusText(invoice.status)} />
          </div>
        </header>

        <section className="mt-4 grid gap-3 print:mt-3 sm:grid-cols-2">
          <PartyBlock
            title="ผู้วางบิล"
            name={issuer.name}
            lines={[
              ...organizationLines,
              issuer.taxId
                ? `เลขประจำตัวผู้เสียภาษี ${issuer.taxId}`
                : "",
              issuer.phone ? `โทร. ${issuer.phone}` : "",
              issuer.email ? `อีเมล ${issuer.email}` : "",
            ]}
          />
          <PartyBlock
            title="ลูกค้า / ผู้รับใบแจ้งหนี้"
            name={tenant.name}
            lines={[
              ...tenantLines,
              tenant.taxId ? `เลขประจำตัวผู้เสียภาษี ${tenant.taxId}` : "",
              tenant.contactName ? `ผู้ติดต่อ ${tenant.contactName}` : "",
              tenant.phone ? `โทร. ${tenant.phone}` : "",
              tenant.email ? `อีเมล ${tenant.email}` : "",
            ]}
          />
        </section>

        <table className="mt-4 w-full table-fixed border-collapse text-[11px] print:mt-3 print:text-[10.5px]">
          <colgroup>
            <col className="w-[8%]" />
            <col className="w-[52%]" />
            <col className="w-[12%]" />
            <col className="w-[13%]" />
            <col className="w-[15%]" />
          </colgroup>
          <thead>
            <tr className="bg-foreground text-background print:bg-white print:text-black">
              <TableHead>ลำดับ</TableHead>
              <TableHead>รายการ</TableHead>
              <TableHead align="right">จำนวน</TableHead>
              <TableHead align="right">ราคา/หน่วย</TableHead>
              <TableHead align="right">จำนวนเงิน</TableHead>
            </tr>
          </thead>
          <tbody>
            {invoiceRows.map((row) => (
              <tr key={row.key} className="h-8 align-top print:h-6">
                <TableCell align="center">{row.no}</TableCell>
                <TableCell>
                  <p className="font-medium">{row.description}</p>
                  {row.evidence ? (
                    <p className="mt-1 text-[10px] text-muted-foreground print:text-[9.5px] print:text-black">
                      หน่วยเริ่มต้น{" "}
                      {formatMeterDate(
                        row.evidence.previousCapturedAt ??
                          cycle?.periodStart ??
                          row.evidence.capturedAt,
                      )}{" "}
                      = {formatNumber(row.evidence.previousReading)} ·
                      หน่วยสิ้นสุด {formatMeterDate(row.evidence.capturedAt)} ={" "}
                      {formatNumber(row.evidence.currentReading)}
                    </p>
                  ) : null}
                </TableCell>
                <TableCell align="right">{row.quantity}</TableCell>
                <TableCell align="right">{row.unitPrice}</TableCell>
                <TableCell align="right" strong>
                  {row.amount}
                </TableCell>
              </tr>
            ))}
            {blankRows.map((_, index) => (
              <tr key={`blank-${index}`} className="h-7 print:h-5">
                <TableCell>&nbsp;</TableCell>
                <TableCell>&nbsp;</TableCell>
                <TableCell>&nbsp;</TableCell>
                <TableCell>&nbsp;</TableCell>
                <TableCell>&nbsp;</TableCell>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="mt-4 grid gap-4 print:mt-3 sm:grid-cols-[minmax(0,1fr)_72mm]">
          <div className={`grid content-start gap-3 ${hasValidPromptPay ? "grid-cols-1 sm:grid-cols-[minmax(0,1fr)_120px] print:grid-cols-[minmax(0,1fr)_110px]" : ""}`}>
            <div className="grid content-start gap-3">
              <div className="rounded-sm border border-border bg-secondary/40 p-3 print:border-black print:bg-white print:p-2">
                <p className="text-[11px] text-muted-foreground print:text-[10.5px] print:text-black">
                  จำนวนเงินทั้งสิ้น
                </p>
                <p className="mt-1 text-base font-semibold print:text-[14px]">
                  {thaiBahtText(invoice.total)}
                </p>
              </div>
              <div className="rounded-sm border border-border p-3 print:border-black print:p-2">
                <p className="font-semibold">ชำระเงิน</p>
                <div className="mt-2 grid gap-1 text-[11px] text-muted-foreground print:text-[10.5px] print:text-black">
                  <p>อ้างอิงเลขที่เอกสาร {invoice.invoiceNo}</p>
                  {paymentLines.length ? (
                    paymentLines.map((line) => <p key={line}>{line}</p>)
                  ) : (
                    <p>
                      ช่องทางออนไลน์{" "}
                      {data.stripeConfigured ? "PromptPay ผ่านลิงก์ผู้เช่า" : "ลิงก์ผู้เช่า"}
                    </p>
                  )}
                  <p>ติดต่อ {contactValue || "-"}</p>
                </div>
              </div>
            </div>

            {hasValidPromptPay && qrImageUrl && (
              <div className="flex flex-col items-center justify-center rounded-sm border border-border p-2 bg-white print:border-black print:p-1.5 self-stretch">
                <img
                  src={qrImageUrl}
                  alt="PromptPay QR Code"
                  className="aspect-square w-[100px] h-[100px] print:w-[90px] print:h-[90px] object-contain"
                />
                <div className="mt-1 text-center select-none">
                  <p className="text-[9px] font-bold text-foreground print:text-black leading-none">พร้อมเพย์ สแกนจ่าย</p>
                  <p className="text-[8px] text-muted-foreground mt-1 print:text-black font-mono leading-none tracking-tighter">
                    {formatPromptPayDisplay(cleanPp)}
                  </p>
                </div>
              </div>
            )}
          </div>
          <div className="grid content-start rounded-sm border border-foreground print:border-black">
            <SummaryLine label="รวมเป็นเงิน" value={invoice.subtotal} />
            {invoice.discount > 0 ? (
              <SummaryLine label="ส่วนลด" value={invoice.discount * -1} />
            ) : null}
            <SummaryLine
              label={`ภาษีมูลค่าเพิ่ม ${invoice.vatRate}%`}
              value={invoice.vatAmount}
            />
            <SummaryLine label="รวมราคาทั้งสิ้น" value={invoice.total} strong />
            {invoice.paid > 0 ? (
              <SummaryLine label="ชำระแล้ว" value={invoice.paid * -1} />
            ) : null}
            <SummaryLine label="ยอดค้างชำระ" value={invoice.balance} strong />
          </div>
        </section>

        {invoice.notes ? (
          <section className="mt-4 rounded-sm border border-border p-3 text-[11px] print:mt-3 print:border-black print:p-2 print:text-[10px]">
            <p className="font-semibold">หมายเหตุ</p>
            <p className="mt-1 text-muted-foreground print:text-black">
              {invoice.notes}
            </p>
          </section>
        ) : null}

        {meterEvidence.length ? (
          <section className="mt-5 grid gap-3 print:mt-3 print:gap-2">
            <div className="flex items-center justify-between gap-3 border-b border-border pb-2 print:border-black print:pb-1">
              <h2 className="text-sm font-semibold print:text-[12.5px]">
                หลักฐานรูปมิเตอร์
              </h2>
              <p className="text-[11px] text-muted-foreground print:text-[10.5px] print:text-black">
                รูปเดือนก่อนและเดือนปัจจุบัน
              </p>
            </div>
            {meterEvidence.map((evidence) => (
              <MeterEvidenceBlock key={evidence.id} evidence={evidence} />
            ))}
          </section>
        ) : null}

        <section className="mt-auto grid grid-cols-2 gap-10 pt-12 text-center font-semibold print:pt-8 print:text-[11.5px]">
          <SignatureBlock label="ผู้รับใบแจ้งหนี้" />
          <SignatureBlock label="ผู้วางบิลเก็บเงิน" />
        </section>
      </section>
    </article>
  );
}

function FuelTransportInvoiceDocument({
  data,
  invoice,
  tenant,
  cycle,
}: {
  data: DashboardData;
  invoice: Invoice;
  tenant: Tenant;
  cycle?: BillingCycle;
}) {
  const issuer = issuerForInvoice(data, invoice);
  const issuerLines = addressLines(issuer.address);
  const tenantLines = addressLines(tenant.billingAddress);
  const sortedItems = [...invoice.items].sort((a, b) => {
    const orderSort = (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
    if (orderSort) return orderSort;
    const dateSort = (a.serviceDate ?? "").localeCompare(b.serviceDate ?? "");
    return dateSort;
  });
  const includedCarryoverTotal = invoice.carryovers
    .filter((row) => row.includedInTotal)
    .reduce((sum, row) => sum + row.amount, 0);
  const carryoverTotal = invoice.carryovers.reduce(
    (sum, row) => sum + row.amount,
    0,
  );
  const currentTotal = Math.max(invoice.total - includedCarryoverTotal, 0);
  const litersTotal = sortedItems.reduce((sum, item) => sum + item.quantity, 0);
  const rates = Array.from(new Set(sortedItems.map((item) => item.unitPrice)));
  const currentRate = rates.length === 1 ? formatUnitPrice(rates[0] ?? 0) : "-";
  const currentMonthLabel = cycle?.label ?? formatInvoiceDate(invoice.issueDate);
  const detailRows = sortedItems;
  const detailBlankRows = Array.from({
    length: 3,
  });
  const carryoverBlankRows = Array.from({
    length: Math.max(6 - invoice.carryovers.length, 0),
  });
  const rawPpId = issuer.promptpayId || issuer.taxId || issuer.phone || "";
  const cleanPp = rawPpId.replace(/[^0-9]/g, "");
  const hasValidPromptPay =
    cleanPp.length === 10 || cleanPp.length === 13 || cleanPp.length === 15;
  const qrPayload = hasValidPromptPay
    ? generatePromptPayPayload(cleanPp, invoice.total)
    : "";
  const qrImageUrl = qrPayload ? generateQrSvgDataUrl(qrPayload) : "";

  return (
    <article className="mx-auto w-full max-w-[210mm] bg-white p-3 text-[10.5px] leading-tight text-black print:max-w-none print:p-0">
      <style>
        {"@media print { @page { size: A4 portrait; margin: 5mm; } .fuel-print-sheet { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }"}
      </style>
      <section className="fuel-print-sheet mx-auto flex min-h-[287mm] w-[200mm] max-w-full flex-col gap-2 border-[1.5px] border-black bg-white p-4 print:min-h-[287mm] print:w-full print:gap-1.5 print:p-2.5">
        <header className="border-b-2 border-black pb-2">
          <div className="grid grid-cols-[minmax(0,1fr)_62mm] gap-2">
            <div className="min-w-0">
              <h1 className="text-[27px] font-bold leading-none tracking-normal">{issuer.name}</h1>
              <div className="mt-2 space-y-0.5 text-[11px] leading-snug">
                {issuerLines.map((line) => (
                  <p key={line}>{line}</p>
                ))}
                {issuer.taxId ? <p>เลขประจำตัวผู้เสียภาษี {issuer.taxId}</p> : null}
                <p>โทร {issuer.phone || "-"} {issuer.email ? `อีเมล ${issuer.email}` : ""}</p>
              </div>
            </div>
            <div className="grid content-start gap-1.5 border border-black bg-neutral-50 p-2.5">
              <DocMeta label="เลขที่เอกสาร" value={invoice.invoiceNo} large />
              <DocMeta label="วันที่ออก" value={formatInvoiceDate(invoice.issueDate)} large />
              <DocMeta label="ครบกำหนด" value={formatInvoiceDate(invoice.dueDate)} large />
              <DocMeta label="สถานะ" value={invoiceStatusText(invoice.status)} large />
            </div>
          </div>
          <div className="mt-2 text-center">
            <p className="text-[10px] font-semibold text-neutral-600">เอกสารเรียกเก็บเงิน</p>
            <h2 className="mt-1 text-[24px] font-bold leading-none">ใบแจ้งหนี้ค่าขนส่งน้ำมัน</h2>
            <p className="mx-auto mt-2 w-fit rounded-sm bg-neutral-100 px-5 py-1 text-[21px] font-bold leading-none">
              {currentMonthLabel}
            </p>
          </div>
        </header>

        <section className="grid grid-cols-[60mm_minmax(0,1fr)_58mm] gap-2">
          <div className="border border-black">
            <p className="border-b border-black bg-neutral-100 px-2 py-1 text-[10.5px] font-bold">
              ลูกค้า / ผู้รับใบแจ้งหนี้
            </p>
            <div className="flex min-h-[29mm] flex-col items-center justify-center p-2 text-center">
              <p className="max-w-full whitespace-nowrap text-[18px] font-bold leading-tight">{tenant.name}</p>
              <div className="mt-1 space-y-0.5">
                {tenantLines.length ? tenantLines.map((line) => <p key={line}>{line}</p>) : <p>-</p>}
                {tenant.taxId ? <p>เลขประจำตัวผู้เสียภาษี {tenant.taxId}</p> : null}
              </div>
            </div>
          </div>
          <div className="border border-black">
            <p className="border-b border-black bg-neutral-100 px-2 py-1 text-[10.5px] font-bold">
              ชำระเงิน
            </p>
            <div className="grid grid-cols-[minmax(0,1fr)_17mm] gap-2 p-2 leading-tight">
              <div className="min-w-0">
                <p className="whitespace-nowrap text-[16px] font-bold">บัญชี {issuer.bankAccountNumber || "-"}</p>
                <p className="mt-1 text-[13px] font-semibold">ชื่อบัญชี {issuer.bankAccountName || "-"}</p>
                <p className="text-[13px]">ธนาคาร {issuer.bankName || "-"} {issuer.bankBranch || ""}</p>
                <p className="text-[13px]">Line ID {issuer.paymentLineId || "-"}</p>
              </div>
              <div className="grid justify-items-center text-center">
                {qrImageUrl ? (
                  <img
                    src={qrImageUrl}
                    alt=""
                    className="h-[16mm] w-[16mm] border border-neutral-300 bg-white object-contain"
                  />
                ) : (
                  <div className="grid h-[16mm] w-[16mm] place-items-center border border-neutral-300 bg-white text-[8px] font-bold">
                    QR
                  </div>
                )}
                <p className="mt-1 text-[7px] font-semibold leading-none">PromptPay</p>
              </div>
            </div>
          </div>
          <div className="border-2 border-black">
            <div className="min-w-0 p-2">
              <p className="text-[13px] font-bold leading-none">ยอดต้องจ่าย</p>
              <p className="mt-2 text-[32px] font-bold leading-none tabular-nums">{formatMoney(invoice.total)}</p>
              <p className="mt-2 text-[12px] leading-tight">{thaiBahtText(invoice.total)}</p>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-[minmax(0,1fr)_58mm] gap-2">
          <div className="grid content-start gap-2">
            <table className="w-full table-fixed border-collapse text-[10px]">
              <colgroup>
                <col className="w-[33%]" />
                <col className="w-[22%]" />
                <col className="w-[18%]" />
                <col className="w-[27%]" />
              </colgroup>
              <thead>
                <tr>
                  <FuelHead>เดือน</FuelHead>
                  <FuelHead align="right">ลิตร</FuelHead>
                  <FuelHead align="right">บาท/ลิตร</FuelHead>
                  <FuelHead align="right">รวมเป็นเงิน</FuelHead>
                </tr>
              </thead>
              <tbody>
                {invoice.carryovers.map((row) => (
                  <tr key={row.id}>
                    <FuelCell strong>{row.periodLabel || row.label}</FuelCell>
                    <FuelCell align="right">{row.quantity ? formatNumber(row.quantity) : "-"}</FuelCell>
                    <FuelCell align="right">{row.unitPrice ? formatUnitPrice(row.unitPrice) : "-"}</FuelCell>
                    <FuelCell align="right" strong>{formatMoney(row.amount)}</FuelCell>
                  </tr>
                ))}
                {carryoverBlankRows.map((_, index) => (
                  <tr key={`carryover-blank-${index}`}>
                    <FuelCell>&nbsp;</FuelCell>
                    <FuelCell>&nbsp;</FuelCell>
                    <FuelCell>&nbsp;</FuelCell>
                    <FuelCell>&nbsp;</FuelCell>
                  </tr>
                ))}
                <tr>
                  <FuelCell className="h-[6.5mm] bg-neutral-100 text-[15px]" strong>{currentMonthLabel}</FuelCell>
                  <FuelCell className="h-[6.5mm] bg-neutral-100 text-[15px]" align="right">{formatNumber(litersTotal)}</FuelCell>
                  <FuelCell className="h-[6.5mm] bg-neutral-100 text-[15px]" align="right">{currentRate}</FuelCell>
                  <FuelCell className="h-[6.5mm] bg-neutral-100 text-[15px]" align="right" strong>{formatMoney(currentTotal)}</FuelCell>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid content-start gap-1.5 text-center">
            <FuelTotalBox label="ยอดค้างเก่า" value={carryoverTotal} />
            <FuelTotalBox label="ยอดเดือนนี้" value={currentTotal} />
            <FuelTotalBox label="ยอดต้องจ่าย" value={invoice.total} strong />
          </div>
        </section>

        <section className="grid grid-cols-[minmax(0,1fr)_30mm] gap-2">
          <div className="border border-black">
            <p className="border-b border-black bg-neutral-100 px-2 py-1 text-[10.5px] font-bold">
              หมายเหตุ
            </p>
            <div className="p-2 text-[13px] leading-tight">
              <p>{invoice.notes || "-"}</p>
              <p className="mt-1">
                ยอดค้างที่รวมในยอดต้องจ่าย {formatMoney(includedCarryoverTotal)} บาท
              </p>
              <p className="mt-1">
                ยอดค้างที่แสดงอ้างอิง {formatMoney(carryoverTotal - includedCarryoverTotal)} บาท
              </p>
            </div>
          </div>
          <div className="border border-black p-2 text-center">
            <div className="mx-auto mt-5 h-8 w-24 border-b border-black" />
            <p className="mt-1 font-semibold">ผู้วางบิล</p>
          </div>
        </section>

        <table className="w-full table-fixed border-collapse text-[9px]">
          <colgroup>
            <col className="w-[8%]" />
            <col className="w-[16%]" />
            <col className="w-[42%]" />
            <col className="w-[13%]" />
            <col className="w-[10%]" />
            <col className="w-[11%]" />
          </colgroup>
          <thead>
            <tr>
              <FuelHead>ลำดับ</FuelHead>
              <FuelHead>วันที่</FuelHead>
              <FuelHead>รายการ</FuelHead>
              <FuelHead align="right">ลิตร</FuelHead>
              <FuelHead align="right">บาท/ลิตร</FuelHead>
              <FuelHead align="right">เงิน</FuelHead>
            </tr>
          </thead>
          <tbody>
            {detailRows.map((item, index) => (
              <tr key={item.id}>
                <FuelCell align="center">{index + 1}</FuelCell>
                <FuelCell>{formatCompactDate(item.serviceDate)}</FuelCell>
                <FuelCell>{item.tripLabel || item.description}</FuelCell>
                <FuelCell align="right">{formatNumber(item.quantity)}</FuelCell>
                <FuelCell align="right">{formatUnitPrice(item.unitPrice)}</FuelCell>
                <FuelCell align="right" strong>{formatMoney(item.amount)}</FuelCell>
              </tr>
            ))}
            {detailBlankRows.map((_, index) => (
              <tr key={`detail-blank-${index}`}>
                <FuelCell align="center">{detailRows.length + index + 1}</FuelCell>
                <FuelCell>&nbsp;</FuelCell>
                <FuelCell>&nbsp;</FuelCell>
                <FuelCell>&nbsp;</FuelCell>
                <FuelCell>&nbsp;</FuelCell>
                <FuelCell>&nbsp;</FuelCell>
              </tr>
            ))}
            <tr>
              <FuelCell>&nbsp;</FuelCell>
              <FuelCell>&nbsp;</FuelCell>
              <FuelCell strong>รวมเดือนนี้</FuelCell>
              <FuelCell align="right" strong>{formatNumber(litersTotal)}</FuelCell>
              <FuelCell>&nbsp;</FuelCell>
              <FuelCell align="right" strong>{formatMoney(invoice.subtotal)}</FuelCell>
            </tr>
          </tbody>
        </table>

        <footer className="mt-auto grid grid-cols-[minmax(0,1fr)_44mm] gap-3 text-[9px]">
          <p>กรุณาระบุเลขที่เอกสาร {invoice.invoiceNo} เมื่อชำระเงิน</p>
          <p className="text-right">วันที่พิมพ์ {formatCompactDate(new Date().toISOString())}</p>
        </footer>
      </section>
    </article>
  );
}

function FuelHead({
  children,
  align = "left",
}: {
  children: ReactNode;
  align?: "left" | "right";
}) {
  return (
    <th
      className={`border border-black bg-neutral-100 px-1 py-1 font-bold ${
        align === "right" ? "text-right" : "text-left"
      }`}
    >
      {children}
    </th>
  );
}

function FuelCell({
  children,
  align = "left",
  className = "",
  strong,
}: {
  children: ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  strong?: boolean;
}) {
  const alignment =
    align === "right" ? "text-right" : align === "center" ? "text-center" : "";

  return (
    <td
      className={`h-[4.5mm] border border-black px-1 py-0.5 align-middle ${
        strong ? "font-bold" : ""
      } ${alignment} ${className}`}
    >
      {children}
    </td>
  );
}

function FuelTotalBox({
  label,
  value,
  strong,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div className={`min-w-0 border border-black p-2 ${strong ? "border-2 bg-neutral-100" : "bg-white"}`}>
      <p className="text-[13px] font-semibold leading-none">{label}</p>
      <p className="mt-1 text-[24px] font-bold leading-none tabular-nums">{formatMoney(value)}</p>
    </div>
  );
}

function PartyBlock({
  title,
  name,
  lines,
}: {
  title: string;
  name: string;
  lines: string[];
}) {
  return (
    <div className="min-w-0 rounded-sm border border-border p-3 print:border-black print:p-2">
      <p className="text-[11px] font-semibold text-muted-foreground print:text-[10.5px] print:text-black">
        {title}
      </p>
      <h2 className="mt-1 text-[15px] font-semibold print:text-[13px]">
        {name || "-"}
      </h2>
      <div className="mt-2 space-y-1 text-[11px] text-muted-foreground print:text-[10.5px] print:text-black">
        {lines.filter(Boolean).map((line, index) => (
          <p key={`${line}-${index}`}>{line}</p>
        ))}
      </div>
    </div>
  );
}

function TableHead({
  children,
  align = "left",
}: {
  children: ReactNode;
  align?: "left" | "right";
}) {
  return (
    <th
      className={`border border-foreground px-2 py-2 print:border-black print:px-1.5 print:py-1.5 ${
        align === "right" ? "text-right" : "text-left"
      }`}
    >
      {children}
    </th>
  );
}

function TableCell({
  children,
  align = "left",
  strong,
}: {
  children: ReactNode;
  align?: "left" | "right" | "center";
  strong?: boolean;
}) {
  const alignment =
    align === "right" ? "text-right" : align === "center" ? "text-center" : "";

  return (
    <td
      className={`border border-border px-2 py-1.5 print:border-black print:px-1.5 print:py-1 ${
        strong ? "font-semibold" : ""
      } ${alignment}`}
    >
      {children}
    </td>
  );
}

function SummaryLine({
  label,
  value,
  strong,
}: {
  label: string;
  value: number;
  strong?: boolean;
}) {
  return (
    <div
      className={`grid grid-cols-[minmax(0,1fr)_32mm] border-b border-border last:border-b-0 print:border-black ${
        strong ? "bg-secondary/60 print:bg-white" : ""
      }`}
    >
      <div className="px-3 py-2 font-semibold print:px-2 print:py-1.5">
        {label}
      </div>
      <div className="border-l border-border px-3 py-2 text-right font-semibold print:border-black print:px-2 print:py-1.5">
        {formatMoney(value)}
      </div>
    </div>
  );
}

function SignatureBlock({ label }: { label: string }) {
  return (
    <div>
      <div className="mx-auto mb-2 h-10 w-44 border-b border-foreground print:h-8 print:w-36 print:border-black" />
      <p>{label}</p>
      <p className="mt-1 text-[10px] font-normal text-muted-foreground print:text-[9.5px] print:text-black">
        วันที่ ................................
      </p>
    </div>
  );
}

function DocMeta({
  label,
  value,
  large = false,
}: {
  label: string;
  value: string;
  large?: boolean;
}) {
  return (
    <div
      className={`flex items-start justify-between border-b border-border last:border-0 last:pb-0 print:border-black ${
        large ? "gap-4 pb-1.5" : "gap-3 pb-1 print:gap-2"
      }`}
    >
      <dt
        className={`font-medium text-muted-foreground print:text-black ${
          large ? "text-[11.5px]" : "text-[10px] print:text-[9.5px]"
        }`}
      >
        {label}
      </dt>
      <dd
        className={`text-right font-semibold ${
          large ? "text-[12.5px]" : "text-[11px] print:text-[10.5px]"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

function MeterEvidenceBlock({ evidence }: { evidence: InvoiceMeterEvidence }) {
  const previousDate = formatMeterDate(
    evidence.previousCapturedAt ?? evidence.capturedAt,
  );
  const currentDate = formatMeterDate(evidence.capturedAt);

  return (
    <div className="grid gap-3 rounded-sm border border-border p-3 print:break-inside-avoid print:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_34mm] print:gap-2 print:border-black print:p-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_42mm]">
      <EvidenceImageBox
        title="เดือนก่อน"
        date={previousDate}
        reading={evidence.previousReading}
        imageUrl={evidence.previousImageUrl}
      />
      <EvidenceImageBox
        title="เดือนปัจจุบัน"
        date={currentDate}
        reading={evidence.currentReading}
        imageUrl={evidence.imageUrl}
      />
      <div className="grid content-start gap-2 rounded-sm bg-secondary/60 p-3 text-[11px] print:gap-1.5 print:border print:border-black print:bg-white print:p-2 print:text-[11px]">
        <p className="font-semibold">{evidence.unitCode || evidence.unitName}</p>
        {evidence.meterSerial ? (
          <p className="text-muted-foreground print:text-black">
            เลขมิเตอร์ {evidence.meterSerial}
          </p>
        ) : null}
        <EvidenceLine label="ก่อน" value={formatNumber(evidence.previousReading)} />
        <EvidenceLine label="หลัง" value={formatNumber(evidence.currentReading)} />
        <EvidenceLine
          label="ใช้จริง"
          value={`${formatNumber(evidence.usageUnits)} หน่วย`}
        />
        {evidence.warning ? (
          <p className="rounded-sm bg-destructive/10 px-2 py-1 text-destructive print:border print:border-black print:bg-white print:px-1.5 print:py-1 print:text-black">
            {evidence.warning}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function EvidenceImageBox({
  title,
  date,
  reading,
  imageUrl,
}: {
  title: string;
  date: string;
  reading: number;
  imageUrl?: string;
}) {
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between gap-3 text-[11px] print:text-[11px]">
        <p className="font-semibold">{title}</p>
        <p className="text-muted-foreground print:text-black">{date}</p>
      </div>
      <div className="mt-2 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-sm border border-dashed border-border bg-secondary/40 print:mt-1 print:h-[54mm] print:aspect-auto print:border-black print:bg-white">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={`รูปมิเตอร์${title}`}
            className="h-full w-full object-cover"
          />
        ) : (
          <p className="px-3 text-center text-[11px] text-muted-foreground print:text-[10.5px] print:text-black">
            เว้นไว้สำหรับรูปมิเตอร์จริง
          </p>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-[11px] print:mt-1 print:text-[11px]">
        <span className="text-muted-foreground print:text-black">เลขมิเตอร์</span>
        <span className="font-semibold">{formatNumber(reading)}</span>
      </div>
    </div>
  );
}

function EvidenceLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border pt-2 print:gap-2 print:border-black print:pt-1.5">
      <span className="text-muted-foreground print:text-black">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

function crc16xmodem(data: string, crc = 0xffff): number {
  const bytes = new TextEncoder().encode(data);
  for (let i = 0; i < bytes.length; i++) {
    crc = (crc ^ (bytes[i] << 8)) & 0xFFFF;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xFFFF;
      } else {
        crc = (crc << 1) & 0xFFFF;
      }
    }
  }
  return crc;
}

function generateQrSvgDataUrl(payload: string) {
  const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
  const margin = 2;
  const size = qr.modules.size;
  const viewBoxSize = size + margin * 2;
  const darkModules: string[] = [];

  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (qr.modules.get(row, col)) {
        darkModules.push(`M${col + margin} ${row + margin}h1v1h-1z`);
      }
    }
  }

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" shape-rendering="crispEdges">`,
    `<rect width="${viewBoxSize}" height="${viewBoxSize}" fill="#fff"/>`,
    `<path d="${darkModules.join("")}" fill="#000"/>`,
    "</svg>",
  ].join("");

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function generatePromptPayPayload(target: string, amount?: number): string {
  const cleanTarget = target.replace(/[^0-9]/g, "");
  if (!cleanTarget) return "";

  const targetType =
    cleanTarget.length >= 15
      ? "03" // e-Wallet
      : cleanTarget.length >= 13
      ? "02" // Tax ID / Citizen ID
      : "01"; // Phone number

  let formattedTarget = cleanTarget;
  if (cleanTarget.length < 13) {
    formattedTarget = ("0000000000000" + cleanTarget.replace(/^0/, "66")).slice(-13);
  }

  const f = (id: string, value: string) => {
    return [id, ("00" + value.length).slice(-2), value].join("");
  };

  const serialize = (xs: string[]) => xs.filter(Boolean).join("");

  const data = [
    f("00", "01"),
    f("01", amount ? "12" : "11"),
    f(
      "29",
      serialize([
        f("00", "A000000677010111"),
        f(targetType, formattedTarget),
      ])
    ),
    f("58", "TH"),
    f("53", "764"),
    amount ? f("54", amount.toFixed(2)) : "",
  ];

  const dataToCrc = serialize(data) + "63" + "04";
  const checksum = crc16xmodem(dataToCrc, 0xffff);
  const formattedCrc = ("0000" + checksum.toString(16).toUpperCase()).slice(-4);
  
  data.push(f("63", formattedCrc));

  return serialize(data);
}

function formatPromptPayDisplay(id: string): string {
  if (id.length === 10) {
    return `${id.slice(0, 3)}-${id.slice(3, 6)}-${id.slice(6)}`;
  }
  if (id.length === 13) {
    return `${id.slice(0, 1)}-${id.slice(1, 5)}-${id.slice(5, 10)}-${id.slice(10, 12)}-${id.slice(12)}`;
  }
  return id;
}
