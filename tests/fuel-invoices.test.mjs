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

// Exercise the actual parser/helper definitions without starting Next or touching a database.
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
    { fileName, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } },
  ).outputText;
  const context = vm.createContext({
    exports: {},
    require,
    FormData,
    z,
    crypto: { randomUUID: () => `regression-${++uuidCounter}` },
    ...globals,
  });
  vm.runInContext(`${compiled}\nthis.definitions = { ${names.join(", ")} };`, context);
  return context.definitions;
}

const billing = loadDefinitions("../src/lib/billing.ts", [
  "formatDate", "formatCurrency", "formatNumber", "formatInvoiceType", "calculateInvoiceTotals", "deriveInvoiceStatus",
]);
const actions = loadDefinitions("../src/app/actions.ts", [
  "toDateValue",
  "fuelTripItemsSchema",
  "formatFuelTripDate",
  "parseFuelTripItems",
  "fuelCarryoversSchema",
  "parseFuelCarryovers",
  "carryoverIncludedTotal",
  "addCarryoversToTotals",
  "editableInvoiceItemsSchema",
  "editableInvoiceTypes",
  "isEditableInvoiceType",
  "parseEditableInvoiceItems",
]);
const utils = loadDefinitions("../src/components/workspace/utils.tsx", [
  "editableInvoiceTypes",
  "createId",
  "normalizeFuelTripRows",
  "isValidFuelTripDate",
  "fuelTripItemsFromJson",
  "invoiceEditItemsFromJson",
  "normalizeInvoiceEditRows",
  "normalizeFuelCarryoverRows",
  "fuelCarryoversFromJson",
  "field",
  "amountField",
  "inferInvoiceType",
  "getTenant",
  "getDefaultFuelTransportUnitPrice",
  "createFuelTripRow",
  "createFuelCarryoverRow",
  "today",
  "dateInputValue",
  "resolveFuelItemDisplayLabel",
  "createInvoiceEditRow",
], { formatBillingDate: billing.formatDate });

const validTrip = { date: "2026-10-03", label: "รอบวิ่ง 1", quantity: 38000, unitPrice: 0.21 };
const formRows = [
  { id: "second", ...validTrip, label: "รอบวิ่ง 2", quantity: "38000", unitPrice: "0.21" },
  { id: "first", ...validTrip, quantity: "38000", unitPrice: "0.21" },
];

test("moving trips preserves the chosen order through normalization and server parsing", () => {
  const rows = utils.normalizeFuelTripRows(formRows);
  assert.equal(rows[0].label, "รอบวิ่ง 2");
  const result = actions.parseFuelTripItems(JSON.stringify(rows));
  assert.equal(result.ok, true);
  assert.equal(result.items[0].tripLabel, "รอบวิ่ง 2");
  assert.equal(result.items[0].displayOrder, 0);
  const demoItems = utils.fuelTripItemsFromJson(JSON.stringify(rows));
  assert.equal(demoItems[0].tripLabel, "รอบวิ่ง 2");
});

test("server rejects an incomplete trip instead of silently dropping it", () => {
  for (const invalidTrip of [
    { ...validTrip, quantity: 0 },
    { ...validTrip, unitPrice: 0 },
    { ...validTrip, quantity: -1 },
  ]) {
    const result = actions.parseFuelTripItems(JSON.stringify([validTrip, invalidTrip]));
    assert.equal(result.ok, false, JSON.stringify(invalidTrip));
  }
});

test("server rejects invalid or missing dates without throwing", () => {
  for (const date of ["", "not-a-date", "2026-02-30"]) {
    const result = actions.parseFuelTripItems(JSON.stringify([{ ...validTrip, date }]));
    assert.equal(result.ok, false, date);
  }
});

test("server rejects nonfinite rates and fractional quantities", () => {
  const inputs = [
    JSON.stringify([{ ...validTrip, quantity: 1.5 }]),
    JSON.stringify([{ ...validTrip, unitPrice: "Infinity" }]),
    '[{"date":"2026-10-03","quantity":38000,"unitPrice":1e999}]',
  ];
  for (const input of inputs) assert.equal(actions.parseFuelTripItems(input).ok, false);
});

test("demo parser rejects the entire submission when one trip is incomplete", () => {
  const result = utils.fuelTripItemsFromJson(JSON.stringify([
    validTrip,
    { ...validTrip, quantity: 0 },
  ]));
  assert.equal(result.length, 0);
});

test("editing an invoice preserves the date, trip label and display order", () => {
  const original = {
    itemId: "existing-item",
    type: "fuel_transport",
    description: "ค่าขนส่งน้ำมัน รอบวิ่ง 2",
    quantity: 38000,
    unitPrice: 0.21,
    serviceDate: "2026-10-03T00:00:00.000Z",
    tripLabel: "รอบวิ่ง 2",
    displayOrder: 1,
  };
  const [item] = utils.invoiceEditItemsFromJson(JSON.stringify([original]));
  assert.equal(item.id, original.itemId);
  assert.equal(item.serviceDate, original.serviceDate);
  assert.equal(item.tripLabel, original.tripLabel);
  assert.equal(item.displayOrder, original.displayOrder);
});

test("valid trips keep their quantities, rates and amounts", () => {
  const result = actions.parseFuelTripItems(JSON.stringify([validTrip]));
  assert.equal(result.ok, true);
  assert.equal(result.items[0].quantity, 38000);
  assert.equal(result.items[0].unitPrice, 0.21);
  assert.equal(result.items[0].amount, 7980);
});

test("editing never drops an incomplete fuel row or converts zero liters to one", () => {
  const validItem = { type: "fuel_transport", description: "ค่าขนส่งน้ำมัน", quantity: 38000, unitPrice: 0.21 };
  const invalidItem = { ...validItem, quantity: 0 };
  const value = JSON.stringify([validItem, invalidItem]);
  assert.equal(actions.parseEditableInvoiceItems(value).ok, false);
  assert.equal(utils.invoiceEditItemsFromJson(value).length, 0);
  const [normalized] = utils.normalizeInvoiceEditRows([{ ...invalidItem, id: "row", quantity: "", unitPrice: "0.21" }]);
  assert.equal(normalized.quantity, 0);
});

test("referenced unpaid invoices are shown without creating a second payable balance", () => {
  const rows = [
    { id: "reference", sourceInvoiceId: "f696d52b-cd5a-46c5-9a8f-77abed65e9b5", label: "ยอดค้างจากใบเดิม", periodLabel: "กันยายน", quantity: "", unitPrice: "", amount: "100" },
    { id: "manual", label: "ยอดค้างที่นำเข้าด้วยมือ", periodLabel: "สิงหาคม", quantity: "", unitPrice: "", amount: "40" },
  ];
  const normalized = utils.normalizeFuelCarryoverRows(rows, true);
  assert.equal(normalized[0].includedInTotal, false);
  assert.equal(normalized[1].includedInTotal, true);

  // The server also enforces this when a caller submits includedInTotal=true directly.
  const tamperedValue = JSON.stringify(normalized.map((row) => ({ ...row, includedInTotal: true })));
  const result = actions.parseFuelCarryovers(tamperedValue);
  assert.equal(result.ok, true);
  assert.equal(result.carryovers[0].includedInTotal, false);
  assert.equal(result.carryovers[1].includedInTotal, true);
  const demoRows = utils.fuelCarryoversFromJson(tamperedValue);
  assert.equal(demoRows[0].includedInTotal, false);
  assert.equal(demoRows[1].includedInTotal, true);
  const totals = actions.addCarryoversToTotals({ subtotal: 50, total: 50, balance: 50 }, result.carryovers);
  assert.equal(totals.total, 90);
  assert.equal(totals.balance, 90);
});

test("today uses the local date after midnight in Bangkok", () => {
  const originalTimezone = process.env.TZ;
  process.env.TZ = "Asia/Bangkok";
  try {
    class FixedDate extends Date {
      constructor(value) {
        super(value === undefined ? "2026-10-02T17:30:00.000Z" : value);
      }
    }
    const helpers = loadDefinitions("../src/components/workspace/utils.tsx", [
      "today",
      "dateInputValue",
    ], { Date: FixedDate });
    assert.equal(helpers.today(), "2026-10-03");
  } finally {
    if (originalTimezone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimezone;
  }
});

test("printed fuel invoices preserve the saved display order before the trip date", () => {
  const { sortedItems } = loadDefinitions("../src/components/invoice-document.tsx", ["sortedItems"], {
    invoice: {
      items: [
        { id: "second", serviceDate: "2026-10-01T00:00:00.000Z", displayOrder: 1 },
        { id: "first", serviceDate: "2026-10-03T00:00:00.000Z", displayOrder: 0 },
      ],
    },
  }, "FuelTransportInvoiceDocument");
  assert.equal(sortedItems[0].id, "first");
  assert.equal(sortedItems[1].id, "second");
});

function hookHarness() {
  const state = [];
  let cursor = 0;
  return {
    reset() { cursor = 0; },
    useState(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
      return [state[index], (value) => {
        state[index] = typeof value === "function" ? value(state[index]) : value;
      }];
    },
    useRef(initial) {
      const index = cursor++;
      if (!(index in state)) state[index] = { current: initial };
      return state[index];
    },
    useMemo(callback) { return callback(); },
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

const uiSymbols = Object.fromEntries([
  "Dialog", "DialogTrigger", "DialogContent", "DialogHeader", "DialogTitle", "DialogDescription",
  "Button", "Input", "Textarea", "Label", "Field", "Info", "Select", "SelectTrigger", "SelectValue",
  "SelectContent", "SelectItem", "InvoiceList", "RentInvoiceDialog", "FuelTransportInvoiceDialog",
  "InvoiceEditDialog", "Plus", "Pencil", "Undo2", "Copy", "ArrowUp", "ArrowDown", "Trash2", "LoaderCircle",
].map((name) => [name, name]));
const fixtureData = {
  databaseConfigured: false,
  organization: { vatRate: 7 },
  issuerProfiles: [{ id: "issuer", name: "บริษัท", active: true, isDefault: true, vatRate: 7 }],
  tenants: [{ id: "tenant", code: "CUSTOMER", name: "ลูกค้า", vatEnabled: false }],
  cycles: [
    { id: "september", status: "open", periodStart: "2026-09-01", dueDate: "2026-09-30", label: "กันยายน" },
    { id: "october", status: "open", periodStart: "2026-10-01", dueDate: "2026-10-31", label: "ตุลาคม" },
  ],
  invoices: [],
};

test("invoice creation dialogs mount only when opened and use the newly selected cycle", () => {
  const hooks = hookHarness();
  const { InvoicePanel } = loadDefinitions("../src/components/workspace/invoice-panel.tsx", ["InvoicePanel"], {
    ...uiSymbols, ...hooks,
  });
  let props = { data: fixtureData, cycleId: "september" };
  const render = () => { hooks.reset(); return InvoicePanel(props); };
  let tree = render();
  assert.equal(elements(tree, "FuelTransportInvoiceDialog").length, 0);
  assert.equal(elements(tree, "RentInvoiceDialog").length, 0);
  elements(tree, "Button")[1].props.onClick();
  tree = render();
  assert.equal(elements(tree, "FuelTransportInvoiceDialog")[0].props.activeCycle.id, "september");
  elements(tree, "Dialog")[1].props.onOpenChange(false);
  assert.equal(elements(render(), "FuelTransportInvoiceDialog").length, 0);

  const newData = { ...fixtureData, invoices: [{ id: "newly-created" }] };
  props = { data: newData, cycleId: "october" };
  tree = render();
  elements(tree, "Button")[1].props.onClick();
  const dialog = elements(render(), "FuelTransportInvoiceDialog")[0];
  assert.equal(dialog.props.activeCycle.periodStart, "2026-10-01");
  assert.equal(dialog.props.data, newData);
});

test("reopening invoice editing mounts a new form with refreshed invoice props", () => {
  const hooks = hookHarness();
  const { InvoiceEditButton } = loadDefinitions("../src/components/workspace/invoice-panel.tsx", ["InvoiceEditButton"], {
    ...uiSymbols, ...hooks, cn: (...values) => values.filter(Boolean).join(" "),
  });
  let props = { data: fixtureData, invoice: { id: "invoice", total: 50 } };
  const render = () => { hooks.reset(); return InvoiceEditButton(props); };
  assert.equal(elements(render(), "InvoiceEditDialog").length, 0);
  elements(render(), "Button")[0].props.onClick();
  elements(render(), "InvoiceEditDialog")[0].props.onSaved();
  assert.equal(elements(render(), "InvoiceEditDialog").length, 0);
  props = { ...props, invoice: { id: "invoice", total: 95 } };
  elements(render(), "Button")[0].props.onClick();
  assert.equal(elements(render(), "InvoiceEditDialog")[0].props.invoice.total, 95);
});

function fuelDialogHarness(onSubmit = async () => true) {
  const hooks = hookHarness();
  const issuerHelpers = loadDefinitions("../src/components/workspace/invoice-panel.tsx", [
    "getDefaultIssuerProfile", "getSelectableIssuerProfiles",
  ]);
  const { FuelTransportInvoiceDialog } = loadDefinitions("../src/components/workspace/invoice-panel.tsx", ["FuelTransportInvoiceDialog"], {
    ...uiSymbols, ...utils, ...billing, ...issuerHelpers, ...hooks,
    cn: (...values) => values.filter(Boolean).join(" "),
  });
  const props = { data: fixtureData, activeCycle: fixtureData.cycles[1], onSubmit };
  const render = () => { hooks.reset(); return FuelTransportInvoiceDialog(props); };
  return { render };
}

test("shared fuel quantity, adding, copying and undo use the actual dialog callbacks", () => {
  const { render } = fuelDialogHarness();
  const quantityInputs = (tree) => elements(tree, "Input").filter((element) => element.props.id?.startsWith("fuelTripQuantity-"));
  let tree = render();
  quantityInputs(tree)[0].props.onChange({ target: { value: "38000" } });
  elements(render(), "Button").find((element) => element.props.onClick?.name === "addTripRows").props.onClick();
  tree = render();
  assert.equal(quantityInputs(tree).length, 2);
  assert.equal(quantityInputs(tree)[1].props.value, "38000");
  quantityInputs(tree)[1].props.onChange({ target: { value: "76000" } });

  elements(render(), "input").find((element) => element.props.type === "checkbox").props.onChange({ target: { checked: true } });
  tree = render();
  assert.ok(quantityInputs(tree).every((element) => element.props.value === "38000" && element.props.readOnly));
  elements(tree, "Input").find((element) => element.props.id === "sharedFuelQuantity").props.onChange({ target: { value: "30000" } });
  tree = render();
  assert.ok(quantityInputs(tree).every((element) => element.props.value === "30000"));
  elements(tree, "Button").find((element) => element.props.title === "คัดลอกเที่ยว").props.onClick();
  tree = render();
  assert.equal(quantityInputs(tree).length, 3);
  assert.ok(quantityInputs(tree).every((element) => element.props.value === "30000"));
  const labels = elements(tree, "Input").filter((element) => element.props.id?.startsWith("fuelTripLabel-")).map((element) => element.props.value);
  assert.equal(new Set(labels).size, 3);
  elements(tree, "Button").find((element) => element.props.onClick?.name === "restoreSharedValues").props.onClick();
  tree = render();
  assert.deepEqual(quantityInputs(tree).map((element) => element.props.value), ["38000", "30000", "76000"]);
  assert.ok(quantityInputs(tree).every((element) => !element.props.readOnly));

  elements(tree, "input").filter((element) => element.props.type === "checkbox")[1].props.onChange({ target: { checked: true } });
  elements(render(), "Input").find((element) => element.props.id === "sharedFuelPrice").props.onChange({ target: { value: "0.29" } });
  elements(render(), "Button").find((element) => element.props.title === "คัดลอกเที่ยว").props.onClick();
  elements(render(), "Input").find((element) => element.props.id === "fuelDiscount").props.onChange({ target: { value: "100" } });
  elements(render(), "Select").find((element) => element.props.name === "vatEnabled").props.onValueChange("yes");
  tree = render();
  const payload = JSON.parse(elements(tree, "input").find((element) => element.props.name === "itemsJson").props.value);
  assert.equal(payload.length, 4);
  assert.ok(payload.every((row) => row.unitPrice === 0.29));
  assert.equal(elements(tree, "Info").find((element) => element.props.label === "ลิตรรวม").props.value, "182,000 ลิตร");
  assert.equal(elements(tree, "span").find((element) => element.props.className?.includes("text-xl")).props.children, billing.formatCurrency(56367.6));
});

test("fuel submission prevents duplicate calls and releases the form after a failed save", async () => {
  let submitCount = 0;
  let finish;
  const { render } = fuelDialogHarness(() => {
    submitCount += 1;
    return new Promise((resolve) => { finish = resolve; });
  });
  const quantity = elements(render(), "Input").find((element) => element.props.id?.startsWith("fuelTripQuantity-"));
  quantity.props.onChange({ target: { value: "38000" } });
  const event = { preventDefault() {}, currentTarget: { reportValidity: () => true } };
  const handleSubmit = elements(render(), "form")[0].props.onSubmit;
  const firstSave = handleSubmit(event);
  await handleSubmit(event);
  assert.equal(submitCount, 1);
  let tree = render();
  assert.equal(elements(tree, "fieldset")[0].props.disabled, true);
  assert.equal(elements(tree, "DialogContent")[0].props.showCloseButton, false);
  let escapePrevented = false;
  elements(tree, "DialogContent")[0].props.onEscapeKeyDown({ preventDefault() { escapePrevented = true; } });
  assert.equal(escapePrevented, true);
  finish(false);
  await firstSave;
  tree = render();
  assert.equal(elements(tree, "fieldset")[0].props.disabled, false);
  assert.equal(elements(tree, "DialogContent")[0].props.showCloseButton, true);
  assert.ok(elements(tree, "p").some((element) => element.props.role === "alert"));
  const retry = elements(tree, "form")[0].props.onSubmit(event);
  assert.equal(submitCount, 2);
  finish(true);
  await retry;
});

test("demo invoice editing recomputes manual carryovers, referenced carryovers and the paid balance", async () => {
  let currentData = {
    ...fixtureData,
    invoices: [{ id: "invoice", issuerProfileId: "issuer", type: "fuel_transport", paid: 10, dueDate: "2026-10-31", carryovers: [] }],
  };
  const { handleInvoiceUpdate } = loadDefinitions("../src/components/billing-workspace.tsx", ["handleInvoiceUpdate"], {
    ...utils, ...billing,
    data: currentData,
    defaultIssuerProfile: fixtureData.issuerProfiles[0],
    setData(update) { currentData = update(currentData); },
    setActionMessage() {},
  }, "BillingWorkspace");
  const formData = new FormData();
  formData.set("invoiceId", "invoice");
  formData.set("itemsJson", JSON.stringify([{ type: "fuel_transport", description: "ขนส่งน้ำมัน", quantity: 1, unitPrice: 50 }]));
  formData.set("carryoversJson", JSON.stringify([
    { label: "นำเข้าด้วยมือ", amount: 45, includedInTotal: true },
    { sourceInvoiceId: "f696d52b-cd5a-46c5-9a8f-77abed65e9b5", label: "ใบเดิม", amount: 100, includedInTotal: true },
  ]));
  formData.set("vatEnabled", "no");
  assert.equal(await handleInvoiceUpdate(formData), true);
  const [invoice] = currentData.invoices;
  assert.equal(invoice.total, 95);
  assert.equal(invoice.paid, 10);
  assert.equal(invoice.balance, 85);
  assert.equal(invoice.carryovers.length, 2);
  assert.equal(invoice.carryovers[0].includedInTotal, true);
  assert.equal(invoice.carryovers[1].includedInTotal, false);
});

test("resolveFuelItemDisplayLabel and edit round-trip sync description, tripLabel, serviceDate, and displayOrder", () => {
  assert.equal(
    utils.resolveFuelItemDisplayLabel({
      description: "ค่าขนส่งน้ำมัน รอบวิ่ง 1 02/11/2569",
      tripLabel: "รอบวิ่ง 1",
    }),
    "รอบวิ่ง 1",
  );
  assert.equal(
    utils.resolveFuelItemDisplayLabel({
      description: "ส่งน้ำมันปั๊มบางจาก คลองขลุง",
      tripLabel: "รอบวิ่ง 1",
    }),
    "ส่งน้ำมันปั๊มบางจาก คลองขลุง",
  );
  assert.equal(
    utils.resolveFuelItemDisplayLabel({
      description: "รายการเพิ่มใหม่",
      tripLabel: "",
    }),
    "รายการเพิ่มใหม่",
  );

  const original = {
    id: "fuel-item-1",
    type: "fuel_transport",
    description: "ค่าขนส่งน้ำมัน รอบวิ่ง 1 02/11/2569",
    quantity: 11000,
    unitPrice: 0.29,
    amount: 3190,
    serviceDate: "2026-11-02T00:00:00.000Z",
    tripLabel: "รอบวิ่ง 1",
    displayOrder: 0,
  };
  const editRow = utils.createInvoiceEditRow(original);
  assert.equal(editRow.description, "รอบวิ่ง 1");
  assert.equal(editRow.tripLabel, "รอบวิ่ง 1");
  assert.equal(editRow.serviceDate, "2026-11-02");

  editRow.description = "ส่งน้ำมันปั๊มบางจาก คลองขลุง";
  editRow.serviceDate = "2026-11-05";
  const normalized = utils.normalizeInvoiceEditRows([editRow]);
  assert.equal(normalized[0].description, "ส่งน้ำมันปั๊มบางจาก คลองขลุง");
  assert.equal(normalized[0].tripLabel, "ส่งน้ำมันปั๊มบางจาก คลองขลุง");
  assert.equal(normalized[0].serviceDate, "2026-11-05T00:00:00.000Z");
  assert.equal(normalized[0].displayOrder, 0);

  const serverParsed = actions.parseEditableInvoiceItems(JSON.stringify(normalized));
  assert.equal(serverParsed.ok, true);
  assert.equal(serverParsed.items[0].description, "ส่งน้ำมันปั๊มบางจาก คลองขลุง");
  assert.equal(serverParsed.items[0].tripLabel, "ส่งน้ำมันปั๊มบางจาก คลองขลุง");
  assert.equal(serverParsed.items[0].serviceDate, "2026-11-05T00:00:00.000Z");

  // Even if an older payload sends stale tripLabel alongside an edited description, server updates tripLabel.
  const stalePayload = actions.parseEditableInvoiceItems(
    JSON.stringify([
      {
        itemId: "fuel-item-1",
        type: "fuel_transport",
        description: "แก้ไขปลายทางใหม่",
        quantity: 11000,
        unitPrice: 0.29,
        serviceDate: "",
        tripLabel: "รอบวิ่ง 1",
      },
    ]),
  );
  assert.equal(stalePayload.ok, true);
  assert.equal(stalePayload.items[0].tripLabel, "แก้ไขปลายทางใหม่");
  assert.equal(stalePayload.items[0].serviceDate, undefined);
});

test("InvoiceEditDialog exposes serviceDate for fuel rows, syncs tripLabel, and adds fuel_transport rows", () => {
  const hooks = hookHarness();
  const issuerHelpers = loadDefinitions("../src/components/workspace/invoice-panel.tsx", [
    "getDefaultIssuerProfile",
    "getSelectableIssuerProfiles",
  ]);
  const { InvoiceEditDialog } = loadDefinitions(
    "../src/components/workspace/invoice-panel.tsx",
    ["InvoiceEditDialog"],
    {
      ...uiSymbols,
      ...utils,
      ...billing,
      ...issuerHelpers,
      ...hooks,
      cn: (...values) => values.filter(Boolean).join(" "),
    },
  );
  const fuelInvoice = {
    id: "inv-fuel-edit",
    tenantId: "tenant",
    cycleId: "october",
    issuerProfileId: "issuer",
    invoiceNo: "INV-256912-00079",
    type: "fuel_transport",
    issueDate: "2026-12-05",
    dueDate: "2026-12-15",
    vatEnabled: false,
    discount: 0,
    notes: "",
    carryovers: [],
    items: [
      {
        id: "fuel-1",
        type: "fuel_transport",
        description: "ค่าขนส่งน้ำมัน รอบวิ่ง 1 02/11/2569",
        quantity: 11000,
        unitPrice: 0.29,
        amount: 3190,
        serviceDate: "2026-11-02T00:00:00.000Z",
        tripLabel: "รอบวิ่ง 1",
        displayOrder: 0,
      },
    ],
  };

  const render = () => {
    hooks.reset();
    return InvoiceEditDialog({
      data: fixtureData,
      invoice: fuelInvoice,
      onSaved: () => {},
      onUpdateInvoice: async () => true,
    });
  };

  let tree = render();
  const dateInput = elements(tree, "Input").find((el) =>
    el.props.id?.startsWith("editInvoiceServiceDate-"),
  );
  const descTextarea = elements(tree, "Textarea").find((el) =>
    el.props.id?.startsWith("editInvoiceDescription-"),
  );
  assert.ok(dateInput);
  assert.equal(dateInput.props.value, "2026-11-02");
  assert.equal(descTextarea.props.value, "รอบวิ่ง 1");

  dateInput.props.onChange({ target: { value: "2026-11-03" } });
  descTextarea.props.onChange({ target: { value: "ส่งปั๊มปตท. นครชุม" } });

  elements(render(), "Button")
    .find((el) => el.props.onClick?.name === "addRow")
    .props.onClick();

  tree = render();
  const payload = JSON.parse(
    elements(tree, "input").find((el) => el.props.name === "itemsJson").props.value,
  );
  assert.equal(payload.length, 2);
  assert.equal(payload[0].description, "ส่งปั๊มปตท. นครชุม");
  assert.equal(payload[0].tripLabel, "ส่งปั๊มปตท. นครชุม");
  assert.equal(payload[0].serviceDate, "2026-11-03T00:00:00.000Z");
  assert.equal(payload[1].type, "fuel_transport");
  assert.equal(payload[1].serviceDate, "2026-11-03T00:00:00.000Z");
  assert.equal(payload[1].displayOrder, 1);
});
