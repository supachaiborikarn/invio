import { readFileSync } from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";

// Exercise the actual TSX callbacks with deterministic hooks and inert UI components.
// No server action or real payment is invoked; the browser smoke check covers DOM updates.
const source = readFileSync(
  new URL("../src/components/workspace/payment-panel.tsx", import.meta.url),
  "utf8",
) + "\nexport { PaymentDialog };";
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
let current;
const context = () => ({ hooks: [], index: 0 });
function useState(initial) {
  const scope = current;
  const index = scope.index++;
  if (!(index in scope.hooks)) scope.hooks[index] = typeof initial === "function" ? initial() : initial;
  return [scope.hooks[index], (value) => {
    scope.hooks[index] = typeof value === "function" ? value(scope.hooks[index]) : value;
  }];
}
const react = {
  useState,
  useMemo: (calculate) => calculate(),
  useRef: (value) => {
    const scope = current;
    const index = scope.index++;
    if (!(index in scope.hooks)) scope.hooks[index] = { current: value };
    return scope.hooks[index];
  },
};
const jsx = (type, props) => ({ type, props });
const moduleRecord = { exports: {} };
vm.runInNewContext(compiled, {
  exports: moduleRecord.exports,
  module: moduleRecord,
  require(name) {
    if (name === "react") return react;
    if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
    if (name === "@/lib/billing") return { formatCurrency: String, formatDate: String };
    if (name === "./utils") return {
      getTenant: (data, id) => data.tenants.find((item) => item.id === id),
      today: () => "2026-10-03",
      methodText: {},
    };
    return new Proxy({}, { get: (_object, property) => String(property) });
  },
});
function render(Component, props, scope) {
  current = scope;
  scope.index = 0;
  return Component(props);
}
function nodes(root) {
  if (!root || typeof root !== "object") return [];
  return [root, ...[root.props?.children].flat(Infinity).flatMap(nodes)];
}
function find(root, type, name) {
  const node = nodes(root).find((item) => item.type === type && (!name || item.props.name === name));
  assert(node, `Missing ${type}${name ? `:${name}` : ""}`);
  return node;
}
const data = {
  invoices: [
    { id: "a", invoiceNo: "TEST-A", balance: 1200, status: "issued", tenantId: "tenant" },
    { id: "b", invoiceNo: "TEST-B", balance: 2500, status: "issued", tenantId: "tenant" },
    { id: "void", invoiceNo: "TEST-VOID", balance: 200, status: "void", tenantId: "tenant" },
  ],
  tenants: [{ id: "tenant", name: "Test tenant" }],
  payments: [],
};
const { PaymentPanel, PaymentDialog } = moduleRecord.exports;

test("selected invoice updates the amount and the full-balance shortcut restores a partial amount", () => {
  const state = context();
  const props = { data, isSubmitting: false, onSubmit: async () => true };
  let dialog = render(PaymentDialog, props, state);
  assert.equal(find(dialog, "Input", "amount").props.value, "1200");
  find(dialog, "Select", "invoiceId").props.onValueChange("b");
  dialog = render(PaymentDialog, props, state);
  assert.equal(find(dialog, "Input", "amount").props.value, "2500");
  find(dialog, "Input", "amount").props.onChange({ target: { value: "1000" } });
  dialog = render(PaymentDialog, props, state);
  assert.equal(find(dialog, "Input", "amount").props.value, "1000");
  nodes(dialog).find((node) => node.type === "Button" && node.props.children === "รับเต็มยอด").props.onClick();
  dialog = render(PaymentDialog, props, state);
  assert.equal(find(dialog, "Input", "amount").props.value, "2500");
  assert(!nodes(dialog).some((node) => node.type === "SelectItem" && node.props.value === "void"));
});

test("failed submissions show feedback while keeping the entered amount", async () => {
  for (const onSubmit of [async () => false, async () => { throw new Error("Network failure"); }]) {
    const state = context();
    const props = { data, isSubmitting: false, onSubmit };
    let dialog = render(PaymentDialog, props, state);
    find(dialog, "Input", "amount").props.onChange({ target: { value: "500" } });
    dialog = render(PaymentDialog, props, state);
    await find(dialog, "form").props.onSubmit({ preventDefault() {} });
    dialog = render(PaymentDialog, props, state);
    assert(nodes(dialog).some((node) => node.props?.role === "alert"));
    assert.equal(find(dialog, "Input", "amount").props.value, "500");
  }
});

test("one pending payment blocks a second request and dialog closing, then allows retry", async () => {
  let submitCount = 0;
  let resolveSubmit;
  const state = context();
  const props = {
    data, cycleId: "", onSendReceipt() {}, onVoidPayment: async () => true,
    onPaymentSubmit: () => {
      submitCount++;
      return new Promise((resolve) => { resolveSubmit = resolve; });
    },
  };
  let panel = render(PaymentPanel, props, state);
  find(panel, "Dialog").props.onOpenChange(true);
  panel = render(PaymentPanel, props, state);
  const handler = find(panel, PaymentDialog).props.onSubmit;
  const event = { preventDefault() {} };
  const first = handler(event);
  const second = handler(event);
  assert.equal(submitCount, 1, "Only one payment request may be in flight");
  assert.equal(await second, false);
  panel = render(PaymentPanel, props, state);
  const pendingProps = find(panel, PaymentDialog).props;
  assert.equal(pendingProps.isSubmitting, true);
  const pendingDialog = render(PaymentDialog, pendingProps, context());
  assert.equal(find(pendingDialog, "Input", "amount").props.readOnly, true);
  assert.equal(nodes(pendingDialog).find((node) => node.type === "Button" && node.props.type === "submit").props.disabled, true);
  find(panel, "Dialog").props.onOpenChange(false);
  panel = render(PaymentPanel, props, state);
  assert.equal(find(panel, "Dialog").props.open, true);
  resolveSubmit(false);
  assert.equal(await first, false);
  panel = render(PaymentPanel, props, state);
  assert.equal(find(panel, PaymentDialog).props.isSubmitting, false);
  const retry = find(panel, PaymentDialog).props.onSubmit(event);
  assert.equal(submitCount, 2);
  resolveSubmit(true);
  assert.equal(await retry, true);
  panel = render(PaymentPanel, props, state);
  assert.equal(find(panel, "Dialog").props.open, false);
  assert(!nodes(panel).some((node) => node.type === PaymentDialog));
});
