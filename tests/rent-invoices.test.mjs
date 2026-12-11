import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import test from "node:test";
import ts from "typescript";
import { z } from "zod";

const require = createRequire(import.meta.url);
let uuidCounter = 0;

function loadDefinitions(relativePath, names, globals = {}, parentFunction) {
  const fileName = fileURLToPath(new URL(relativePath, import.meta.url));
  const source = readFileSync(fileName, "utf8");
  const ast = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true);
  const statements = parentFunction
    ? ast.statements.find((statement) =>
      ts.isFunctionDeclaration(statement) && statement.name?.text === parentFunction,
    )?.body?.statements
    : ast.statements;
  assert.ok(statements, "The requested parent function must exist");
  const selected = statements.filter((statement) => {
    if (ts.isFunctionDeclaration(statement)) return names.includes(statement.name?.text);
    if (ts.isVariableStatement(statement)) {
      return statement.declarationList.declarations.some((declaration) =>
        ts.isIdentifier(declaration.name) && names.includes(declaration.name.text),
      );
    }
    return false;
  });
  assert.equal(selected.length, names.length, "Every requested definition must exist");
  const compiled = ts.transpileModule(
    selected.map((statement) => statement.getText(ast).replace(/^export\s+/, "")).join("\n"),
    {
      fileName,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
      },
    },
  ).outputText;
  const context = vm.createContext({
    exports: {},
    require,
    FormData,
    z,
    crypto: { randomUUID: () => `rent-test-${++uuidCounter}` },
    ...globals,
  });
  vm.runInContext(`${compiled}\nthis.definitions = { ${names.join(", ")} };`, context);
  return context.definitions;
}

const billing = loadDefinitions("../src/lib/billing.ts", [
  "formatDate",
  "formatCurrency",
  "formatNumber",
  "formatInvoiceType",
  "calculateInvoiceTotals",
  "deriveInvoiceStatus",
  "nextRunningNo",
]);

const actions = loadDefinitions("../src/app/actions.ts", [
  "parseCalendarDate",
  "invoicePrefixFromDate",
  "composeRentDescription",
  "editableInvoiceItemsSchema",
  "editableInvoiceTypes",
  "isEditableInvoiceType",
  "parseEditableInvoiceItems",
]);

const utils = loadDefinitions(
  "../src/components/workspace/utils.tsx",
  [
    "editableInvoiceTypes",
    "createId",
    "today",
    "dateInputValue",
    "formatCycleShortRange",
    "composeRentDescription",
    "invoiceEditItemsFromJson",
    "fuelTripItemsFromJson",
    "fuelCarryoversFromJson",
    "field",
    "amountField",
    "inferInvoiceType",
    "getTenant",
    "getUnit",
  ],
  { formatBillingDate: billing.formatDate },
);

function hookHarness() {
  const state = [];
  let cursor = 0;
  return {
    reset() {
      cursor = 0;
    },
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
      return [
        state[index],
        (value) => {
          state[index] = typeof value === "function" ? value(state[index]) : value;
        },
      ];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = { current: initial };
      return state[index];
    },
    useMemo(callback) {
      return callback();
    },
  };
}

function elements(tree, type) {
  if (Array.isArray(tree)) return tree.flatMap((child) => elements(child, type));
  if (!tree || typeof tree !== "object") return [];
  return [
    ...(tree.type === type ? [tree] : []),
    ...elements(tree.props?.children, type),
  ];
}

function textContent(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (typeof node === "object") return textContent(node.props?.children);
  return "";
}

const uiSymbols = Object.fromEntries(
  [
    "Dialog",
    "DialogTrigger",
    "DialogContent",
    "DialogHeader",
    "DialogTitle",
    "DialogDescription",
    "Button",
    "Input",
    "Textarea",
    "Label",
    "Field",
    "Info",
    "Select",
    "SelectTrigger",
    "SelectValue",
    "SelectContent",
    "SelectItem",
    "Plus",
    "Trash2",
    "LoaderCircle",
  ].map((name) => [name, name]),
);

const fixtureData = {
  databaseConfigured: false,
  organization: {
    id: "org-1",
    name: "หจก. ศุภชัยบริการ (กำแพงเพชร)",
    taxId: "062351000120",
    address: "172 หมู่ 1 ต.นครชุม อ.เมือง จ.กำแพงเพชร 62000",
    phone: "081-8877997",
    email: "supachaiborikarn@gmail.com",
    bankAccountName: "หจก. ศุภชัยบริการ (กำแพงเพชร)",
    bankAccountNumber: "064-3-37097-2",
    bankName: "กสิกรไทย",
    bankBranch: "กำแพงเพชร",
    paymentLineId: "",
    promptpayId: "0843370972",
    vatRate: 7,
    vatEnabledDefault: true,
  },
  issuerProfiles: [
    {
      id: "issuer-1",
      name: "หจก. ศุภชัยบริการ (กำแพงเพชร)",
      taxId: "062351000120",
      address: "172 หมู่ 1 ต.นครชุม อ.เมือง จ.กำแพงเพชร 62000",
      phone: "081-8877997",
      email: "supachaiborikarn@gmail.com",
      bankAccountName: "หจก. ศุภชัยบริการ (กำแพงเพชร)",
      bankAccountNumber: "064-3-37097-2",
      bankName: "กสิกรไทย",
      bankBranch: "กำแพงเพชร",
      paymentLineId: "",
      promptpayId: "0843370972",
      vatRate: 7,
      vatEnabledDefault: true,
      active: true,
      isDefault: true,
    },
  ],
  tenants: [
    {
      id: "tenant-bnt",
      code: "BNT",
      name: "บริษัท บีเอ็นที เอ็กซ์เพรส จำกัด (สำนักงานใหญ่)",
      contactName: "",
      taxId: "0505562019812",
      phone: "",
      email: "",
      billingAddress: "เลขที่ 8 หมู่ที่ 4 ต.หนองป่าครั่ง อ.เมืองเชียงใหม่ จ.เชียงใหม่ 50000",
      vatEnabled: true,
      status: "active",
    },
  ],
  units: [
    {
      id: "unit-bnt",
      code: "BNT",
      name: "คลัง BNT",
      tenantId: "tenant-bnt",
      rentAmount: 22000,
      electricRate: 5,
      meterSerial: "",
      status: "occupied",
    },
  ],
  cycles: [
    {
      id: "cycle-nov",
      label: "พฤศจิกายน 2569",
      periodStart: "2026-11-01",
      periodEnd: "2026-11-30",
      dueDate: "2026-11-30",
      status: "open",
    },
  ],
  invoices: [],
  stripeConfigured: false,
};

test("formatCycleShortRange formats same-month, cross-month, cross-year and Bangkok ISO timestamps", () => {
  assert.equal(
    utils.formatCycleShortRange({
      label: "พฤศจิกายน 2569",
      periodStart: "2026-11-01",
      periodEnd: "2026-11-30",
    }),
    "1-30 พ.ย. 69",
  );
  assert.equal(
    utils.formatCycleShortRange({
      label: "พ.ย.-ธ.ค. 2569",
      periodStart: "2026-11-15",
      periodEnd: "2026-12-15",
    }),
    "15 พ.ย. - 15 ธ.ค. 69",
  );
  assert.equal(
    utils.formatCycleShortRange({
      label: "ข้ามปี",
      periodStart: "2026-12-15",
      periodEnd: "2027-01-14",
    }),
    "15 ธ.ค. 69 - 14 ม.ค. 70",
  );
  assert.equal(
    utils.formatCycleShortRange({
      label: "พ.ย. 69",
      periodStart: "2026-10-31T17:00:00.000Z",
      periodEnd: "2026-11-29T17:00:00.000Z",
    }),
    "1-30 พ.ย. 69",
  );
});

test("composeRentDescription combines single-line, multi-line, prefixed and duplicate periods cleanly", () => {
  assert.equal(
    utils.composeRentDescription("ค่าเช่าพื้นที่ BNT", "1-30 พย 69"),
    "ค่าเช่าพื้นที่ BNT รอบ 1-30 พย 69",
  );
  assert.equal(
    utils.composeRentDescription("ค่าเช่าพื้นที่ BNT\nรวมค่าส่วนกลาง", "1-30 พย 69"),
    "ค่าเช่าพื้นที่ BNT รอบ 1-30 พย 69\nรวมค่าส่วนกลาง",
  );
  assert.equal(
    utils.composeRentDescription("ค่าเช่าพื้นที่ BNT", "รอบ 1-30 พย 69"),
    "ค่าเช่าพื้นที่ BNT รอบ 1-30 พย 69",
  );
  assert.equal(
    utils.composeRentDescription("ค่าเช่าพื้นที่ BNT รอบ 1-30 พย 69", "1-30 พย 69"),
    "ค่าเช่าพื้นที่ BNT รอบ 1-30 พย 69",
  );
  assert.equal(
    utils.composeRentDescription("ค่าเช่าพื้นที่ BNT", ""),
    "ค่าเช่าพื้นที่ BNT",
  );
  assert.equal(
    actions.composeRentDescription("", "1-30 พย 69"),
    "ค่าเช่าพื้นที่ รอบ 1-30 พย 69",
  );
});

test("parseCalendarDate and invoicePrefixFromDate validate calendar dates in Bangkok timezone", () => {
  const valid = actions.parseCalendarDate("2026-11-30");
  assert.ok(valid && typeof valid.toISOString === "function");
  assert.equal(valid.toISOString(), "2026-11-30T00:00:00.000Z");
  assert.equal(actions.invoicePrefixFromDate(valid), "INV-256911");

  const bangkokNextDay = new Date("2026-11-30T17:30:00.000Z");
  assert.equal(actions.invoicePrefixFromDate(bangkokNextDay), "INV-256912");

  assert.equal(actions.parseCalendarDate("2026-02-30"), null);
  assert.equal(actions.parseCalendarDate("not-a-date"), null);
});

test("parseEditableInvoiceItems and invoiceEditItemsFromJson support decimal rent and reject invalid non-fuel rows", () => {
  const validPayload = JSON.stringify([
    {
      type: "rent",
      description: "ค่าเช่าพื้นที่ BNT รอบ 1-30 พย 69\nรวมค่าส่วนกลาง",
      quantity: 1,
      unitPrice: 22500.5,
      displayOrder: 0,
    },
  ]);

  const serverParsed = actions.parseEditableInvoiceItems(validPayload);
  assert.equal(serverParsed.ok, true);
  assert.equal(serverParsed.items[0].unitPrice, 22500.5);
  assert.equal(serverParsed.items[0].amount, 22500.5);
  assert.equal(
    serverParsed.items[0].description,
    "ค่าเช่าพื้นที่ BNT รอบ 1-30 พย 69\nรวมค่าส่วนกลาง",
  );

  const demoParsed = utils.invoiceEditItemsFromJson(validPayload);
  assert.equal(demoParsed.length, 1);
  assert.equal(demoParsed[0].unitPrice, 22500.5);

  const invalidRentPayload = JSON.stringify([
    { type: "rent", description: "ค่าเช่า", quantity: 1, unitPrice: 22500.5 },
    { type: "rent", description: "", quantity: 1, unitPrice: 500 },
  ]);
  assert.equal(actions.parseEditableInvoiceItems(invalidRentPayload).ok, false);
  assert.equal(utils.invoiceEditItemsFromJson(invalidRentPayload).length, 0);

  const fractionalQtyPayload = JSON.stringify([
    { type: "rent", description: "ค่าเช่า", quantity: 1.5, unitPrice: 500 },
  ]);
  assert.equal(actions.parseEditableInvoiceItems(fractionalQtyPayload).ok, false);
  assert.equal(utils.invoiceEditItemsFromJson(fractionalQtyPayload).length, 0);
});

test("RentInvoiceDialog supports issueDate, rentalPeriod, decimal rent/discount, extra items, and double-submit lock", async () => {
  const hooks = hookHarness();
  const issuerHelpers = loadDefinitions("../src/components/workspace/invoice-panel.tsx", [
    "getDefaultIssuerProfile",
    "getSelectableIssuerProfiles",
  ]);
  const { RentInvoiceDialog } = loadDefinitions(
    "../src/components/workspace/invoice-panel.tsx",
    ["RentInvoiceDialog"],
    {
      ...uiSymbols,
      ...utils,
      ...billing,
      ...issuerHelpers,
      ...hooks,
      cn: (...values) => values.filter(Boolean).join(" "),
    },
  );

  let submitCount = 0;
  let resolveSubmit;
  const props = {
    data: fixtureData,
    activeCycle: fixtureData.cycles[0],
    onSubmit: () => {
      submitCount += 1;
      return new Promise((resolve) => {
        resolveSubmit = resolve;
      });
    },
  };
  const render = () => {
    hooks.reset();
    return RentInvoiceDialog(props);
  };

  let tree = render();
  const issueInput = elements(tree, "Input").find((el) => el.props.id === "rentIssueDate");
  const periodInput = elements(tree, "Input").find((el) => el.props.id === "rentRentalPeriod");
  const amountInput = elements(tree, "Input").find((el) => el.props.id === "rentAmount");
  const discountInput = elements(tree, "Input").find((el) => el.props.id === "rentDiscount");
  assert.ok(issueInput);
  assert.equal(periodInput.props.value, "1-30 พ.ย. 69");
  assert.equal(amountInput.props.step, "0.01");
  assert.equal(discountInput.props.step, "0.01");

  issueInput.props.onChange({ target: { value: "2026-11-28" } });
  periodInput.props.onChange({ target: { value: "1-30 พย 69" } });
  amountInput.props.onChange({ target: { value: "22500.50" } });
  discountInput.props.onChange({ target: { value: "100.25" } });
  elements(render(), "Textarea")
    .find((el) => el.props.id === "rentNotes")
    .props.onChange({ target: { value: "ชำระภายในวันที่ 5 ของเดือน" } });

  elements(render(), "Button")
    .find((el) => textContent(el).includes("เพิ่มรายการ"))
    .props.onClick();

  tree = render();
  const extraDesc = elements(tree, "Textarea").find((el) =>
    el.props.id?.startsWith("rentExtraDescription-"),
  );
  const extraPrice = elements(tree, "Input").find((el) =>
    el.props.id?.startsWith("rentExtraPrice-"),
  );
  extraDesc.props.onChange({ target: { value: "ค่าบริการส่วนกลาง" } });
  extraPrice.props.onChange({ target: { value: "500.25" } });

  tree = render();
  const itemsPayload = JSON.parse(
    elements(tree, "input").find((el) => el.props.name === "itemsJson").props.value,
  );
  assert.equal(itemsPayload.length, 2);
  assert.equal(itemsPayload[0].description, "ค่าเช่าพื้นที่ BNT รอบ 1-30 พย 69");
  assert.equal(itemsPayload[0].unitPrice, 22500.5);
  assert.equal(itemsPayload[1].description, "ค่าบริการส่วนกลาง");
  assert.equal(itemsPayload[1].unitPrice, 500.25);

  // Subtotal = 22500.50 + 500.25 = 23000.75; Discount = 100.25; Taxable = 22900.50; VAT 7% = 1603.035; Total = 24503.535
  const totalSpan = elements(tree, "span").find((el) =>
    el.props.className?.includes("text-xl"),
  );
  assert.equal(totalSpan.props.children, billing.formatCurrency(24503.535));

  const submitEvent = {
    preventDefault() {},
    currentTarget: { reportValidity: () => true },
  };
  const onSubmit = elements(tree, "form")[0].props.onSubmit;
  const pending = onSubmit(submitEvent);
  await onSubmit(submitEvent);
  assert.equal(submitCount, 1);

  tree = render();
  assert.equal(elements(tree, "fieldset")[0].props.disabled, true);
  assert.equal(elements(tree, "DialogContent")[0].props.showCloseButton, false);

  resolveSubmit(true);
  await pending;
  tree = render();
  assert.equal(elements(tree, "fieldset")[0].props.disabled, false);
});

test("demo handleRentInvoiceSubmit and handleInvoiceUpdate preserve custom issueDate, decimal rent, period and notes", async () => {
  let currentData = { ...fixtureData, invoices: [] };
  const { handleRentInvoiceSubmit, handleInvoiceUpdate } = loadDefinitions(
    "../src/components/billing-workspace.tsx",
    ["handleRentInvoiceSubmit", "handleInvoiceUpdate"],
    {
      ...utils,
      ...billing,
      data: currentData,
      activeCycle: fixtureData.cycles[0],
      defaultIssuerProfile: fixtureData.issuerProfiles[0],
      setData(update) {
        currentData = update(currentData);
      },
      setActionMessage() {},
    },
    "BillingWorkspace",
  );

  const formData = new FormData();
  formData.set("unitId", "unit-bnt");
  formData.set("issuerProfileId", "issuer-1");
  formData.set("type", "rent");
  formData.set("issueDate", "2026-11-28");
  formData.set("dueDate", "2026-12-05");
  formData.set("rentalPeriod", "1-30 พย 69");
  formData.set("rentAmount", "22500.50");
  formData.set("discount", "0");
  formData.set("vatEnabled", "no");
  formData.set("notes", "โอนเข้าบัญชีบริษัท");
  formData.set(
    "itemsJson",
    JSON.stringify([
      {
        type: "rent",
        description: "ค่าเช่าพื้นที่ BNT รอบ 1-30 พย 69",
        quantity: 1,
        unitPrice: 22500.5,
        displayOrder: 0,
      },
    ]),
  );

  const formElement = new FormData();
  for (const [key, value] of formData.entries()) formElement.set(key, value);
  // utils.field/amountField support FormData directly or HTMLFormElement; mimic form object with FormData fallback via FormData instance:
  // Wait: handleRentInvoiceSubmit passes `form` to `new FormData(form)` when `form` is not FormData, wait - utils.field checks `form instanceof FormData`!
  // Let's pass a fake event where `currentTarget` is a FormData? handleRentInvoiceSubmit calls `form.reset()`, so attach `.reset()` to FormData!
  formElement.reset = () => {};
  assert.equal(
    await handleRentInvoiceSubmit({ preventDefault() {}, currentTarget: formElement }),
    true,
  );
  assert.equal(currentData.invoices.length, 1);
  const created = currentData.invoices[0];
  assert.equal(created.issueDate, "2026-11-28");
  assert.equal(created.dueDate, "2026-12-05");
  assert.equal(created.invoiceNo, "INV-256911-00001");
  assert.equal(created.total, 22500.5);
  assert.equal(created.items[0].description, "ค่าเช่าพื้นที่ BNT รอบ 1-30 พย 69");
  assert.equal(created.notes, "โอนเข้าบัญชีบริษัท");

  const editForm = new FormData();
  editForm.set("invoiceId", created.id);
  editForm.set("tenantId", "tenant-bnt");
  editForm.set("issuerProfileId", "issuer-1");
  editForm.set("issueDate", "2026-12-01");
  editForm.set("dueDate", "2026-12-10");
  editForm.set("discount", "100.50");
  editForm.set("vatEnabled", "no");
  editForm.set("notes", "แก้ไขรอบและวันออกบิล");
  editForm.set(
    "itemsJson",
    JSON.stringify([
      {
        type: "rent",
        description: "ค่าเช่าพื้นที่ BNT รอบ 1-31 ธค 69",
        quantity: 1,
        unitPrice: 22500.5,
        displayOrder: 0,
      },
    ]),
  );
  assert.equal(await handleInvoiceUpdate(editForm), true);
  assert.equal(currentData.invoices[0].issueDate, "2026-12-01");
  assert.equal(currentData.invoices[0].dueDate, "2026-12-10");
  assert.equal(currentData.invoices[0].total, 22400);
});

test("InvoiceDocument and FuelTransportInvoiceDocument render clean ink-saving layouts without PromptPay QR", () => {
  const { InvoiceDocument, FuelTransportInvoiceDocument } = loadDefinitions(
    "../src/components/invoice-document.tsx",
    [
      "formatMoney",
      "formatUnitPrice",
      "formatInvoiceDate",
      "formatMeterDate",
      "documentTitle",
      "addressLines",
      "thaiDigits",
      "thaiNumberBelowMillion",
      "thaiNumberText",
      "thaiBahtText",
      "issuerForInvoice",
      "formatCompactDate",
      "resolveFuelItemDisplayLabel",
      "InvoiceDocument",
      "FuelTransportInvoiceDocument",
      "FuelHead",
      "FuelCell",
      "PartyBlock",
      "TableHead",
      "TableCell",
      "SummaryLine",
      "SignatureBlock",
      "DocMeta",
      "MeterEvidenceBlock",
      "EvidenceImageBox",
      "EvidenceLine",
    ],
    {
      TextEncoder,
      formatInvoiceType: billing.formatInvoiceType,
      formatNumber: billing.formatNumber,
    },
  );

  const rentInvoice = {
    id: "inv-rent-1",
    tenantId: "tenant-bnt",
    cycleId: "cycle-nov",
    issuerProfileId: "issuer-1",
    invoiceNo: "INV-256911-00001",
    type: "rent",
    issueDate: "2026-11-28",
    dueDate: "2026-12-05",
    items: [
      {
        id: "item-1",
        type: "rent",
        description: "ค่าเช่าพื้นที่ BNT รอบ 1-30 พย 69",
        quantity: 1,
        unitPrice: 22500.5,
        amount: 22500.5,
      },
    ],
    subtotal: 22500.5,
    discount: 0,
    vatRate: 7,
    vatEnabled: false,
    vatAmount: 0,
    total: 22500.5,
    paid: 0,
    balance: 22500.5,
    status: "issued",
    notes: "โอนเข้าบัญชี หจก.",
    carryovers: [],
  };

  const standardTree = InvoiceDocument({
    data: fixtureData,
    invoice: rentInvoice,
    tenant: fixtureData.tenants[0],
    cycle: fixtureData.cycles[0],
    meterEvidence: [],
  });

  const serialized = JSON.stringify(standardTree);
  assert.equal(serialized.includes("bg-foreground"), false);
  assert.equal(serialized.includes("PromptPay QR Code"), false);
  assert.equal(serialized.includes("พร้อมเพย์ สแกนจ่าย"), false);
  assert.equal(elements(standardTree, "img").length, 0);
  assert.equal(serialized.includes("22,500.50"), true);
  assert.equal(serialized.includes("ค่าเช่าพื้นที่ BNT รอบ 1-30 พย 69"), true);
  assert.equal(serialized.includes("สถานะ"), false);
  assert.equal(serialized.includes("รอชำระ"), false);
  assert.equal(serialized.includes(" · พฤศจิกายน 2569"), false);
  assert.equal(serialized.includes("\"ค่าเช่า\""), false);

  const fuelTree = FuelTransportInvoiceDocument({
    data: fixtureData,
    invoice: {
      ...rentInvoice,
      id: "inv-fuel-1",
      type: "fuel_transport",
      notes: "",
      items: [
        {
          id: "fuel-1",
          type: "fuel_transport",
          description: "ค่าขนส่งน้ำมัน รอบวิ่ง 1 02/11/2569",
          quantity: 38000,
          unitPrice: 0.21,
          amount: 7980,
          serviceDate: "2026-11-01T17:00:00.000Z",
          tripLabel: "รอบวิ่ง 1",
          displayOrder: 0,
        },
        {
          id: "fuel-2",
          type: "fuel_transport",
          description: "ส่งน้ำมันปั๊มบางจาก คลองขลุง",
          quantity: 15000,
          unitPrice: 0.29,
          amount: 4350,
          serviceDate: "2026-11-06T00:00:00.000Z",
          tripLabel: "รอบวิ่ง 2",
          displayOrder: 1,
        },
      ],
    },
    tenant: fixtureData.tenants[0],
    cycle: fixtureData.cycles[0],
  });

  const serializedFuel = JSON.stringify(fuelTree);
  assert.equal(elements(fuelTree, "img").length, 0);
  assert.equal(serializedFuel.includes("PromptPay"), false);
  assert.equal(serializedFuel.includes("ยอดค้างที่รวมในยอดต้องจ่าย 0.00 บาท"), false);
  assert.equal(serializedFuel.includes("Line ID -"), false);
  assert.equal(serializedFuel.includes("ยอดค้างชำระยกมา"), false);
  assert.equal(serializedFuel.includes("รอบวิ่ง 1"), true);
  assert.equal(serializedFuel.includes("ส่งน้ำมันปั๊มบางจาก คลองขลุง"), true);
  assert.equal(serializedFuel.includes("\"children\":\"รอบวิ่ง 2\""), false);
  assert.equal(serializedFuel.includes("สถานะ"), false);
  assert.equal(serializedFuel.includes("รอชำระ"), false);
  assert.ok(serializedFuel.lastIndexOf("ผู้วางบิล") > serializedFuel.indexOf("รวมเดือนนี้"));

  const fuelWithCarryoverTree = FuelTransportInvoiceDocument({
    data: fixtureData,
    invoice: {
      ...rentInvoice,
      id: "inv-fuel-2",
      type: "fuel_transport",
      items: [
        {
          id: "fuel-1",
          type: "fuel_transport",
          description: "ค่าขนส่งน้ำมัน รอบวิ่ง 1 02/11/2569",
          quantity: 38000,
          unitPrice: 0.21,
          amount: 7980,
          serviceDate: "2026-11-01T17:00:00.000Z",
          tripLabel: "รอบวิ่ง 1",
          displayOrder: 0,
        },
      ],
      carryovers: [
        {
          id: "co-1",
          label: "ยอดค้าง มกราคม 2569",
          periodLabel: "ม.ค. 69",
          quantity: 760000,
          unitPrice: 0.17,
          amount: 129200,
          includedInTotal: true,
          displayOrder: 0,
        },
      ],
    },
    tenant: fixtureData.tenants[0],
    cycle: fixtureData.cycles[0],
  });
  assert.equal(JSON.stringify(fuelWithCarryoverTree).includes("ยอดค้างชำระยกมา"), true);
});

test("demo handleVoidInvoice voids an invoice without prompting for a reason", async () => {
  let currentData = {
    ...fixtureData,
    invoices: [
      {
        id: "inv-void-1",
        invoiceNo: "INV-256912-00001",
        status: "issued",
        balance: 22000,
      },
    ],
  };
  let actionMessage = "";
  let promptCalled = false;
  const { handleVoidInvoice } = loadDefinitions(
    "../src/components/billing-workspace.tsx",
    ["handleVoidInvoice"],
    {
      data: currentData,
      setData(update) {
        currentData = update(currentData);
      },
      setActionMessage(message) {
        actionMessage = message;
      },
      window: {
        prompt() {
          promptCalled = true;
          return "";
        },
      },
    },
    "BillingWorkspace",
  );

  const ok = await handleVoidInvoice("inv-void-1");
  assert.equal(ok, true);
  assert.equal(promptCalled, false);
  assert.equal(currentData.invoices[0].status, "void");
  assert.equal(currentData.invoices[0].balance, 0);
  assert.equal(actionMessage, "ยกเลิกใบแจ้งหนี้แล้ว");
});
