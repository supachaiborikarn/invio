/* eslint-disable @next/next/no-img-element */

import type { ReactNode } from "react";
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
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

function formatMeterDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";

  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "numeric",
    year: "2-digit",
  }).format(date);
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
    timeZone: "Asia/Bangkok",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function resolveFuelItemDisplayLabel(item: {
  description: string;
  tripLabel?: string;
}) {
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
        unitPrice: formatMoney(item.unitPrice),
        amount: formatMoney(item.amount),
        evidence,
      };
    },
  );
  const blankRows = Array.from({
    length: Math.max((meterEvidence.length ? 4 : 6) - invoiceRows.length, 0),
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

  return (
    <article className="mx-auto w-full max-w-[210mm] bg-white p-3 text-[14px] leading-snug text-black print:max-w-none print:p-0 print:text-[13.5px] print:leading-snug print:text-black">
      <section className="mx-auto flex min-h-[297mm] w-[198mm] max-w-full flex-col bg-white px-6 py-6 print:min-h-[282mm] print:w-full print:px-0 print:py-0">
        <header className="grid gap-4 border-b-2 border-black pb-4 print:pb-3 sm:grid-cols-[minmax(0,1fr)_76mm]">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-neutral-700 print:text-[12.5px] print:text-black">
              เอกสารเรียกเก็บเงิน
            </p>
            <h1 className="mt-1 text-[32px] font-bold leading-tight text-black print:text-[30px]">
              {documentTitle(invoice)}
            </h1>
            <p className="mt-1.5 text-[15px] font-medium text-neutral-700 print:text-[14px] print:text-black">
              {formatInvoiceType(invoice.type)}
              {cycle?.label ? ` · ${cycle.label}` : ""}
            </p>
          </div>
          <div className="grid gap-1.5 rounded-sm border-[1.5px] border-black bg-white px-3.5 py-2.5 print:px-3 print:py-2">
            <DocMeta label="เลขที่เอกสาร" value={invoice.invoiceNo} size="invoice" />
            <DocMeta label="วันที่ออก" value={formatInvoiceDate(invoice.issueDate)} size="invoice" />
            <DocMeta label="ครบกำหนด" value={formatInvoiceDate(invoice.dueDate)} size="invoice" />
            <DocMeta label="สถานะ" value={invoiceStatusText(invoice.status)} size="invoice" />
          </div>
        </header>

        <section className="mt-4 grid gap-3 print:mt-3.5 sm:grid-cols-2">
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

        <table className="mt-4 w-full table-fixed border-collapse text-[14.5px] print:mt-3.5 print:text-[14px]">
          <colgroup>
            <col className="w-[8%]" />
            <col className="w-[49%]" />
            <col className="w-[11%]" />
            <col className="w-[15%]" />
            <col className="w-[17%]" />
          </colgroup>
          <thead>
            <tr className="bg-white text-black">
              <TableHead>ลำดับ</TableHead>
              <TableHead>รายการ</TableHead>
              <TableHead align="right">จำนวน</TableHead>
              <TableHead align="right">ราคา/หน่วย</TableHead>
              <TableHead align="right">จำนวนเงิน</TableHead>
            </tr>
          </thead>
          <tbody>
            {invoiceRows.map((row) => (
              <tr key={row.key} className="h-10 align-top print:h-9">
                <TableCell align="center">{row.no}</TableCell>
                <TableCell>
                  <p className="whitespace-pre-line break-words font-semibold leading-snug text-black">
                    {row.description}
                  </p>
                  {row.evidence ? (
                    <p className="mt-1 text-[12.5px] text-neutral-700 print:text-[12px] print:text-black">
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
              <tr key={`blank-${index}`} className="h-9 print:h-8">
                <TableCell>&nbsp;</TableCell>
                <TableCell>&nbsp;</TableCell>
                <TableCell>&nbsp;</TableCell>
                <TableCell>&nbsp;</TableCell>
                <TableCell>&nbsp;</TableCell>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="mt-4 grid gap-4 print:mt-3.5 sm:grid-cols-[minmax(0,1fr)_82mm]">
          <div className="grid content-start gap-3">
            <div className="rounded-sm border-[1.5px] border-black bg-white p-3.5 print:p-3">
              <p className="text-[13px] font-medium text-neutral-700 print:text-[12.5px] print:text-black">
                จำนวนเงินทั้งสิ้น
              </p>
              <p className="mt-1 text-[18px] font-bold leading-snug text-black print:text-[17px]">
                {thaiBahtText(invoice.total)}
              </p>
            </div>
            <div className="rounded-sm border border-neutral-800 bg-white p-3.5 print:border-black print:p-3">
              <p className="text-[14.5px] font-bold text-black print:text-[14px]">ชำระเงิน</p>
              <div className="mt-2 grid gap-1 text-[13.5px] leading-snug text-neutral-800 print:text-[13px] print:text-black">
                <p>อ้างอิงเลขที่เอกสาร {invoice.invoiceNo}</p>
                {paymentLines.length ? (
                  paymentLines.map((line) => (
                    <p
                      key={line}
                      className={line.startsWith("เลขที่บัญชี") ? "font-semibold text-black" : undefined}
                    >
                      {line}
                    </p>
                  ))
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
          <div className="grid content-start self-start rounded-sm border-[1.5px] border-black bg-white">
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
          <section className="mt-4 rounded-sm border border-neutral-800 bg-white p-3.5 text-[13.5px] print:mt-3 print:border-black print:p-2.5 print:text-[13px]">
            <p className="font-bold text-black">หมายเหตุ</p>
            <p className="mt-1 whitespace-pre-line text-neutral-800 print:text-black">
              {invoice.notes}
            </p>
          </section>
        ) : null}

        {meterEvidence.length ? (
          <section className="mt-5 grid gap-3 print:mt-3 print:gap-2">
            <div className="flex items-center justify-between gap-3 border-b border-black pb-2 print:pb-1">
              <h2 className="text-[15px] font-bold text-black print:text-[14px]">
                หลักฐานรูปมิเตอร์
              </h2>
              <p className="text-[12.5px] text-neutral-700 print:text-[12px] print:text-black">
                รูปเดือนก่อนและเดือนปัจจุบัน
              </p>
            </div>
            {meterEvidence.map((evidence) => (
              <MeterEvidenceBlock key={evidence.id} evidence={evidence} />
            ))}
          </section>
        ) : null}

        <section className="mt-auto grid grid-cols-2 gap-12 pt-10 text-center text-[14px] font-semibold text-black print:pt-8 print:text-[13.5px]">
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
  const referenceCarryoverTotal = Math.max(
    carryoverTotal - includedCarryoverTotal,
    0,
  );
  const litersTotal = sortedItems.reduce((sum, item) => sum + item.quantity, 0);
  const currentMonthLabel = cycle?.label ?? formatInvoiceDate(invoice.issueDate);
  const detailRows = sortedItems;
  const isDense = detailRows.length + invoice.carryovers.length > 16;
  const contactValue = [issuer.phone, issuer.email].filter(Boolean).join(" / ");
  const paymentLines = [
    issuer.bankAccountNumber ? `เลขที่บัญชี ${issuer.bankAccountNumber}` : "",
    issuer.bankAccountName ? `ชื่อบัญชี ${issuer.bankAccountName}` : "",
    issuer.bankName ? `ธนาคาร ${issuer.bankName}` : "",
    issuer.bankBranch ? `สาขา ${issuer.bankBranch}` : "",
    issuer.paymentLineId ? `แจ้งโอน Line ID: ${issuer.paymentLineId}` : "",
  ].filter(Boolean);
  const hasNotesOrRefCarryover =
    Boolean(invoice.notes?.trim()) || referenceCarryoverTotal > 0;

  return (
    <article
      className={`mx-auto w-full max-w-[210mm] bg-white p-3 text-black print:max-w-none print:p-0 print:text-black ${
        isDense
          ? "text-[12px] leading-snug print:text-[11.5px]"
          : "text-[14px] leading-snug print:text-[13.5px]"
      }`}
    >
      <style>
        {"@media print { @page { size: A4 portrait; margin: 6mm; } }"}
      </style>
      <section
        className={`mx-auto flex min-h-[297mm] w-[198mm] max-w-full flex-col bg-white px-6 py-5 print:min-h-[282mm] print:w-full print:px-0 print:py-0 ${
          isDense ? "gap-2.5 print:gap-2" : "gap-4 print:gap-3.5"
        }`}
      >
        <header
          className={`grid gap-4 border-b-2 border-black sm:grid-cols-[minmax(0,1fr)_74mm] ${
            isDense ? "pb-2.5 print:pb-2" : "pb-3.5 print:pb-3"
          }`}
        >
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-neutral-700 print:text-[12.5px] print:text-black">
              เอกสารเรียกเก็บเงิน
            </p>
            <h1
              className={
                isDense
                  ? "mt-0.5 text-[24px] font-bold leading-tight text-black print:text-[23px]"
                  : "mt-1 text-[28px] font-bold leading-tight text-black print:text-[26px]"
              }
            >
              ใบแจ้งหนี้ค่าขนส่งน้ำมัน
            </h1>
            <p
              className={
                isDense
                  ? "mt-0.5 text-[14px] font-semibold text-neutral-800 print:text-[13px] print:text-black"
                  : "mt-1 text-[15px] font-semibold text-neutral-800 print:text-[14px] print:text-black"
              }
            >
              ประจำเดือน {currentMonthLabel}
            </p>
          </div>
          <div className="grid content-start gap-1.5 rounded-sm border-[1.5px] border-black bg-white px-3.5 py-2.5 print:px-3 print:py-2">
            <DocMeta label="เลขที่เอกสาร" value={invoice.invoiceNo} size="invoice" />
            <DocMeta label="วันที่ออก" value={formatInvoiceDate(invoice.issueDate)} size="invoice" />
            <DocMeta label="ครบกำหนด" value={formatInvoiceDate(invoice.dueDate)} size="invoice" />
            <DocMeta label="สถานะ" value={invoiceStatusText(invoice.status)} size="invoice" />
          </div>
        </header>

        <section className={`grid sm:grid-cols-2 ${isDense ? "gap-2.5" : "gap-3"}`}>
          <PartyBlock
            title="ผู้วางบิล"
            name={issuer.name}
            compact={isDense}
            lines={[
              ...issuerLines,
              issuer.taxId ? `เลขประจำตัวผู้เสียภาษี ${issuer.taxId}` : "",
              issuer.phone ? `โทร. ${issuer.phone}` : "",
              issuer.email ? `อีเมล ${issuer.email}` : "",
            ]}
          />
          <PartyBlock
            title="ลูกค้า / ผู้รับใบแจ้งหนี้"
            name={tenant.name}
            compact={isDense}
            lines={[
              ...tenantLines,
              tenant.taxId ? `เลขประจำตัวผู้เสียภาษี ${tenant.taxId}` : "",
              tenant.contactName ? `ผู้ติดต่อ ${tenant.contactName}` : "",
              tenant.phone ? `โทร. ${tenant.phone}` : "",
              tenant.email ? `อีเมล ${tenant.email}` : "",
            ]}
          />
        </section>

        <section className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <h2
              className={
                isDense
                  ? "text-[13px] font-bold text-black"
                  : "text-[14.5px] font-bold text-black"
              }
            >
              รายการขนส่งน้ำมัน ({detailRows.length} เที่ยว)
            </h2>
          </div>
          <table
            className={`w-full table-fixed border-collapse ${
              isDense
                ? "text-[11.5px] print:text-[11px]"
                : "text-[13.5px] print:text-[13px]"
            }`}
          >
            <colgroup>
              <col className="w-[7%]" />
              <col className="w-[15%]" />
              <col className="w-[38%]" />
              <col className="w-[14%]" />
              <col className="w-[11%]" />
              <col className="w-[15%]" />
            </colgroup>
            <thead>
              <tr className="bg-white text-black">
                <FuelHead align="center" compact={isDense}>ลำดับ</FuelHead>
                <FuelHead compact={isDense}>วันที่</FuelHead>
                <FuelHead compact={isDense}>รายการ</FuelHead>
                <FuelHead align="right" compact={isDense}>จำนวน (ลิตร)</FuelHead>
                <FuelHead align="right" compact={isDense}>บาท/ลิตร</FuelHead>
                <FuelHead align="right" compact={isDense}>จำนวนเงิน</FuelHead>
              </tr>
            </thead>
            <tbody>
              {detailRows.map((item, index) => (
                <tr key={item.id}>
                  <FuelCell align="center" compact={isDense}>
                    {index + 1}
                  </FuelCell>
                  <FuelCell compact={isDense} className="tabular-nums">
                    {formatCompactDate(item.serviceDate)}
                  </FuelCell>
                  <FuelCell compact={isDense}>
                    <span className="whitespace-pre-line break-words font-medium text-black">
                      {resolveFuelItemDisplayLabel(item)}
                    </span>
                  </FuelCell>
                  <FuelCell align="right" compact={isDense} className="tabular-nums">
                    {formatNumber(item.quantity)}
                  </FuelCell>
                  <FuelCell align="right" compact={isDense} className="tabular-nums">
                    {formatUnitPrice(item.unitPrice)}
                  </FuelCell>
                  <FuelCell align="right" strong compact={isDense} className="tabular-nums">
                    {formatMoney(item.amount)}
                  </FuelCell>
                </tr>
              ))}
              <tr>
                <FuelCell compact={isDense}>&nbsp;</FuelCell>
                <FuelCell compact={isDense}>&nbsp;</FuelCell>
                <FuelCell strong compact={isDense}>รวมเดือนนี้</FuelCell>
                <FuelCell align="right" strong compact={isDense} className="tabular-nums">
                  {formatNumber(litersTotal)}
                </FuelCell>
                <FuelCell compact={isDense}>&nbsp;</FuelCell>
                <FuelCell align="right" strong compact={isDense} className="tabular-nums">
                  {formatMoney(invoice.subtotal)}
                </FuelCell>
              </tr>
            </tbody>
          </table>
        </section>

        {invoice.carryovers.length > 0 ? (
          <section className="grid gap-1.5">
            <h2
              className={
                isDense
                  ? "text-[12.5px] font-bold text-black"
                  : "text-[14px] font-bold text-black"
              }
            >
              ยอดค้างชำระยกมา
            </h2>
            <table
              className={`w-full table-fixed border-collapse ${
                isDense
                  ? "text-[11.5px] print:text-[11px]"
                  : "text-[13px] print:text-[12.5px]"
              }`}
            >
              <colgroup>
                <col className="w-[40%]" />
                <col className="w-[15%]" />
                <col className="w-[13%]" />
                <col className="w-[16%]" />
                <col className="w-[16%]" />
              </colgroup>
              <thead>
                <tr className="bg-white text-black">
                  <FuelHead compact={isDense}>รอบเดือน / รายการ</FuelHead>
                  <FuelHead align="right" compact={isDense}>ลิตร</FuelHead>
                  <FuelHead align="right" compact={isDense}>บาท/ลิตร</FuelHead>
                  <FuelHead compact={isDense}>การคิดยอด</FuelHead>
                  <FuelHead align="right" compact={isDense}>จำนวนเงิน</FuelHead>
                </tr>
              </thead>
              <tbody>
                {invoice.carryovers.map((row) => (
                  <tr key={row.id}>
                    <FuelCell strong compact={isDense}>
                      {row.periodLabel || row.label}
                    </FuelCell>
                    <FuelCell align="right" compact={isDense} className="tabular-nums">
                      {row.quantity ? formatNumber(row.quantity) : "-"}
                    </FuelCell>
                    <FuelCell align="right" compact={isDense} className="tabular-nums">
                      {row.unitPrice ? formatUnitPrice(row.unitPrice) : "-"}
                    </FuelCell>
                    <FuelCell compact={isDense}>
                      {row.includedInTotal ? "รวมในยอดนี้" : "แสดงอ้างอิง"}
                    </FuelCell>
                    <FuelCell align="right" strong compact={isDense} className="tabular-nums">
                      {formatMoney(row.amount)}
                    </FuelCell>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : null}

        <section className="grid gap-4 print:break-inside-avoid sm:grid-cols-[minmax(0,1fr)_82mm]">
          <div className="grid content-start gap-2.5">
            <div
              className={`rounded-sm border-[1.5px] border-black bg-white ${
                isDense ? "p-2.5 print:p-2" : "p-3 print:p-2.5"
              }`}
            >
              <p className="text-[12.5px] font-medium text-neutral-700 print:text-[12px] print:text-black">
                จำนวนเงินทั้งสิ้น
              </p>
              <p
                className={`mt-1 font-bold leading-snug text-black ${
                  isDense ? "text-[14.5px]" : "text-[17px] print:text-[16px]"
                }`}
              >
                {thaiBahtText(invoice.total)}
              </p>
            </div>
            <div
              className={`rounded-sm border border-neutral-800 bg-white print:border-black ${
                isDense ? "p-2.5 print:p-2" : "p-3 print:p-2.5"
              }`}
            >
              <p
                className={
                  isDense
                    ? "text-[13px] font-bold text-black"
                    : "text-[14.5px] font-bold text-black print:text-[14px]"
                }
              >
                ชำระเงิน
              </p>
              <div
                className={`mt-1.5 grid gap-0.5 leading-snug text-neutral-800 print:text-black ${
                  isDense
                    ? "text-[12px] print:text-[11.5px]"
                    : "text-[13.5px] print:text-[13px]"
                }`}
              >
                <p>อ้างอิงเลขที่เอกสาร {invoice.invoiceNo}</p>
                {paymentLines.length ? (
                  paymentLines.map((line) => (
                    <p
                      key={line}
                      className={
                        line.startsWith("เลขที่บัญชี")
                          ? isDense
                            ? "text-[13.5px] font-bold text-black"
                            : "text-[15px] font-bold text-black"
                          : undefined
                      }
                    >
                      {line}
                    </p>
                  ))
                ) : (
                  <p>
                    ช่องทางออนไลน์{" "}
                    {data.stripeConfigured ? "PromptPay ผ่านลิงก์ผู้เช่า" : "ลิงก์ผู้เช่า"}
                  </p>
                )}
                {contactValue ? <p>ติดต่อ {contactValue}</p> : null}
              </div>
            </div>
            {hasNotesOrRefCarryover ? (
              <div
                className={`rounded-sm border border-neutral-800 bg-white print:border-black ${
                  isDense
                    ? "p-2.5 text-[12px] print:p-2 print:text-[11.5px]"
                    : "p-3 text-[13.5px] print:p-2.5 print:text-[13px]"
                }`}
              >
                <p className="font-bold text-black">หมายเหตุ</p>
                <div className="mt-1 space-y-1 whitespace-pre-line text-neutral-800 print:text-black">
                  {invoice.notes?.trim() ? <p>{invoice.notes}</p> : null}
                  {referenceCarryoverTotal > 0 ? (
                    <p>
                      ยอดค้างชำระแสดงอ้างอิง (ไม่รวมในยอดบิลนี้){" "}
                      {formatMoney(referenceCarryoverTotal)} บาท
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          <div className="grid content-start self-start rounded-sm border-[1.5px] border-black bg-white">
            <SummaryLine
              label="ค่าขนส่งเดือนนี้"
              value={invoice.subtotal}
              compact={isDense}
            />
            {invoice.discount > 0 ? (
              <SummaryLine
                label="ส่วนลด"
                value={invoice.discount * -1}
                compact={isDense}
              />
            ) : null}
            {invoice.vatEnabled || invoice.vatAmount > 0 ? (
              <SummaryLine
                label={`ภาษีมูลค่าเพิ่ม ${invoice.vatRate}%`}
                value={invoice.vatAmount}
                compact={isDense}
              />
            ) : null}
            {includedCarryoverTotal > 0 ? (
              <SummaryLine
                label="ยอดค้างเก่ารวมในบิล"
                value={includedCarryoverTotal}
                compact={isDense}
              />
            ) : null}
            <SummaryLine
              label="ยอดต้องจ่ายสุทธิ"
              value={invoice.total}
              strong
              compact={isDense}
            />
            {invoice.paid > 0 ? (
              <>
                <SummaryLine
                  label="ชำระแล้ว"
                  value={invoice.paid * -1}
                  compact={isDense}
                />
                <SummaryLine
                  label="ยอดค้างชำระ"
                  value={invoice.balance}
                  strong
                  compact={isDense}
                />
              </>
            ) : null}
          </div>
        </section>

        <section
          className={`mt-auto grid grid-cols-2 gap-12 text-center font-semibold text-black print:break-inside-avoid ${
            isDense
              ? "pt-4 text-[12.5px] print:pt-3 print:text-[12px]"
              : "pt-8 text-[14px] print:pt-6 print:text-[13.5px]"
          }`}
        >
          <SignatureBlock label="ผู้รับใบแจ้งหนี้" compact={isDense} />
          <SignatureBlock label="ผู้วางบิล" compact={isDense} />
        </section>

        <footer
          className={`flex items-center justify-between gap-3 border-t border-neutral-300 pt-2 text-neutral-700 print:border-black/40 print:text-black ${
            isDense ? "text-[11px]" : "text-[12px]"
          }`}
        >
          <p>กรุณาระบุเลขที่เอกสาร {invoice.invoiceNo} เมื่อชำระเงิน</p>
          <p className="text-right tabular-nums">
            วันที่พิมพ์ {formatCompactDate(new Date().toISOString())}
          </p>
        </footer>
      </section>
    </article>
  );
}

function FuelHead({
  children,
  align = "left",
  compact = false,
}: {
  children: ReactNode;
  align?: "left" | "right" | "center";
  compact?: boolean;
}) {
  const alignment =
    align === "right"
      ? "text-right"
      : align === "center"
        ? "text-center"
        : "text-left";

  return (
    <th
      className={`border-x border-y-2 border-black bg-white font-bold text-black ${
        compact
          ? "px-1.5 py-1 print:px-1.5 print:py-1"
          : "px-2.5 py-2 print:px-2 print:py-1.5"
      } ${alignment}`}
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
  compact = false,
}: {
  children: ReactNode;
  align?: "left" | "right" | "center";
  className?: string;
  strong?: boolean;
  compact?: boolean;
}) {
  const alignment =
    align === "right" ? "text-right" : align === "center" ? "text-center" : "";

  return (
    <td
      className={`border border-neutral-800 align-middle print:border-black ${
        compact
          ? "px-1.5 py-0.5 print:px-1.5 print:py-0.5"
          : "px-2.5 py-1.5 print:px-2 print:py-1"
      } ${strong ? "font-bold text-black" : ""} ${alignment} ${className}`}
    >
      {children}
    </td>
  );
}

function PartyBlock({
  title,
  name,
  lines,
  compact = false,
}: {
  title: string;
  name: string;
  lines: string[];
  compact?: boolean;
}) {
  const filteredLines = lines.filter(Boolean);
  return (
    <div
      className={`min-w-0 rounded-sm border border-neutral-800 bg-white print:border-black ${
        compact ? "p-2.5 print:p-2" : "p-3.5 print:p-3"
      }`}
    >
      <p
        className={`border-b border-neutral-300 pb-1 font-bold text-neutral-700 print:border-black/40 print:text-black ${
          compact ? "text-[12px] print:text-[11.5px]" : "text-[13px] print:text-[12.5px]"
        }`}
      >
        {title}
      </p>
      <h2
        className={`mt-1.5 font-bold leading-snug text-black ${
          compact ? "text-[15.5px] print:text-[15px]" : "text-[17px] print:text-[16px]"
        }`}
      >
        {name || "-"}
      </h2>
      {filteredLines.length ? (
        <div
          className={`mt-1 space-y-0.5 leading-snug text-neutral-800 print:text-black ${
            compact ? "text-[12px] print:text-[11.5px]" : "text-[13.5px] print:text-[13px]"
          }`}
        >
          {filteredLines.map((line, index) => (
            <p key={`${line}-${index}`}>{line}</p>
          ))}
        </div>
      ) : null}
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
      className={`border-x border-y-2 border-black bg-white px-2.5 py-2.5 text-[14px] font-bold text-black print:px-2 print:py-2 print:text-[13.5px] ${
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
    align === "right" ? "text-right tabular-nums" : align === "center" ? "text-center tabular-nums" : "";

  return (
    <td
      className={`border border-neutral-800 px-2.5 py-2 print:border-black print:px-2 print:py-1.5 ${
        strong ? "font-bold text-black" : ""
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
  compact = false,
}: {
  label: string;
  value: number;
  strong?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={`grid grid-cols-[minmax(0,1fr)_36mm] border-b border-neutral-800 bg-white last:border-b-0 print:border-black ${
        strong
          ? compact
            ? "border-t-[1.5px] border-t-black text-[14px] font-bold print:text-[13.5px]"
            : "border-t-[1.5px] border-t-black text-[15.5px] font-bold print:text-[15px]"
          : compact
            ? "text-[12.5px] font-medium print:text-[12px]"
            : "text-[14px] font-medium print:text-[13.5px]"
      }`}
    >
      <div
        className={
          compact
            ? "px-2.5 py-1.5 text-black print:px-2 print:py-1"
            : "px-3 py-2 text-black print:px-2.5 print:py-1.5"
        }
      >
        {label}
      </div>
      <div
        className={`border-l border-neutral-800 text-right tabular-nums text-black print:border-black ${
          compact
            ? "px-2.5 py-1.5 print:px-2 print:py-1"
            : "px-3 py-2 print:px-2.5 print:py-1.5"
        }`}
      >
        {formatMoney(value)}
      </div>
    </div>
  );
}

function SignatureBlock({
  label,
  compact = false,
}: {
  label: string;
  compact?: boolean;
}) {
  return (
    <div>
      <div
        className={`mx-auto w-44 border-b border-black print:w-36 ${
          compact ? "mb-1.5 h-7 print:h-6" : "mb-2 h-10 print:h-8"
        }`}
      />
      <p>{label}</p>
      <p
        className={`mt-1 font-normal text-neutral-700 print:text-black ${
          compact ? "text-[11.5px] print:text-[11px]" : "text-[13px] print:text-[12.5px]"
        }`}
      >
        วันที่ ................................
      </p>
    </div>
  );
}

function DocMeta({
  label,
  value,
  large = false,
  size,
}: {
  label: string;
  value: string;
  large?: boolean;
  size?: "default" | "large" | "invoice";
}) {
  const resolvedSize = size ?? (large ? "large" : "default");
  const containerClass =
    resolvedSize === "invoice"
      ? "gap-3 pb-1.5"
      : resolvedSize === "large"
        ? "gap-4 pb-1.5"
        : "gap-3 pb-1 print:gap-2";
  const labelClass =
    resolvedSize === "invoice"
      ? "whitespace-nowrap text-[13px] font-medium text-neutral-700 print:text-[12.5px] print:text-black"
      : resolvedSize === "large"
        ? "text-[11.5px] font-medium text-muted-foreground print:text-black"
        : "text-[10px] font-medium text-muted-foreground print:text-[9.5px] print:text-black";
  const valueClass =
    resolvedSize === "invoice"
      ? "whitespace-nowrap text-right text-[14px] font-bold tabular-nums text-black print:text-[13.5px]"
      : resolvedSize === "large"
        ? "text-right text-[12.5px] font-semibold"
        : "text-right text-[11px] font-semibold print:text-[10.5px]";

  return (
    <div
      className={`flex items-start justify-between border-b border-border last:border-0 last:pb-0 print:border-black ${containerClass}`}
    >
      <dt className={labelClass}>
        {label}
      </dt>
      <dd className={valueClass}>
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
    <div className="grid gap-3 rounded-sm border border-neutral-800 bg-white p-3 print:break-inside-avoid print:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_36mm] print:gap-2 print:border-black print:p-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_44mm]">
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
      <div className="grid content-start gap-2 rounded-sm border border-neutral-800 bg-white p-3 text-[12.5px] print:gap-1.5 print:border-black print:bg-white print:p-2 print:text-[12px]">
        <p className="font-bold text-black">{evidence.unitCode || evidence.unitName}</p>
        {evidence.meterSerial ? (
          <p className="text-neutral-700 print:text-black">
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
          <p className="rounded-sm border border-black bg-white px-2 py-1 font-medium text-black print:px-1.5 print:py-1">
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
      <div className="flex items-center justify-between gap-3 text-[12.5px] print:text-[12px]">
        <p className="font-bold text-black">{title}</p>
        <p className="text-neutral-700 print:text-black">{date}</p>
      </div>
      <div className="mt-2 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-sm border border-dashed border-neutral-800 bg-white print:mt-1 print:h-[50mm] print:aspect-auto print:border-black print:bg-white">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={`รูปมิเตอร์${title}`}
            className="h-full w-full object-cover"
          />
        ) : (
          <p className="px-3 text-center text-[12.5px] text-neutral-700 print:text-[12px] print:text-black">
            เว้นไว้สำหรับรูปมิเตอร์จริง
          </p>
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-[12.5px] print:mt-1 print:text-[12px]">
        <span className="text-neutral-700 print:text-black">เลขมิเตอร์</span>
        <span className="font-bold tabular-nums text-black">{formatNumber(reading)}</span>
      </div>
    </div>
  );
}

function EvidenceLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-neutral-300 pt-2 print:gap-2 print:border-black print:pt-1.5">
      <span className="text-neutral-700 print:text-black">{label}</span>
      <span className="font-bold tabular-nums text-black">{value}</span>
    </div>
  );
}
