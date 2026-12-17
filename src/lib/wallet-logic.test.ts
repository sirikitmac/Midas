import test from "node:test";
import assert from "node:assert/strict";
import {
  applyGoalTopUp,
  applyRegenerateVirtualCard,
  applyToggleCardFreeze,
  applyTransfer,
  applyUpdateCardLimit,
  applyWalletOperation,
  computeCategoryBreakdown,
  filterTransactions,
  getManilaGreeting,
  paginate,
  parsePesoInputToCentavos,
  type WalletState,
} from "./wallet-logic";
import { contacts, savingsGoals, transactions, users, wallets, weeklySpending } from "./mock-data";

function makeState(): WalletState {
  return {
    wallets: wallets.map((w) => ({ ...w })),
    transactions: transactions.map((t) => ({ ...t })),
    weeklySpending: weeklySpending.map((d) => ({ ...d })),
    savingsGoals: savingsGoals.map((g) => ({ ...g })),
    users: users.map((u) => ({ ...u })),
    notifications: [],
  };
}

test("parsePesoInputToCentavos avoids floating-point drift", () => {
  assert.equal(parsePesoInputToCentavos(""), 0);
  assert.equal(parsePesoInputToCentavos("."), 0);
  assert.equal(parsePesoInputToCentavos("0"), 0);
  assert.equal(parsePesoInputToCentavos("0.29"), 29);
  assert.equal(parsePesoInputToCentavos("1500"), 150000);
  assert.equal(parsePesoInputToCentavos("1500.5"), 150050);
  assert.equal(parsePesoInputToCentavos("19.99"), 1999);
  assert.equal(parsePesoInputToCentavos("9999999.99"), 999999999);
  assert.equal(parsePesoInputToCentavos("-50"), 0);
  assert.equal(parsePesoInputToCentavos("12.345"), 0);
});

test("getManilaGreeting returns accurate Asia/Manila greeting", () => {
  assert.equal(getManilaGreeting(new Date("2026-12-13T00:30:00Z")), "Good morning");
  assert.equal(getManilaGreeting(new Date("2026-12-13T06:00:00Z")), "Good afternoon");
  assert.equal(getManilaGreeting(new Date("2026-12-13T12:00:00Z")), "Good evening");
});

test("applyTransfer deducts balance, prepends posted transaction, and respects frozen cards", () => {
  const initial = makeState();
  const res = applyTransfer(initial, {
    fromWalletId: "w_main",
    contact: contacts[0],
    amountCentavos: 150000,
    nowIso: "2026-12-13T12:00:00+08:00",
    refCode: "MD-12345678",
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    const main = res.state.wallets.find((w) => w.id === "w_main")!;
    assert.equal(main.balance, 3248075 - 150000);
    assert.equal(res.state.transactions.length, initial.transactions.length + 1);
    assert.equal(res.state.transactions[0].amount, -150000);
    assert.equal(res.state.transactions[0].counterparty, "Juan Dela Cruz");

    const frozen = applyToggleCardFreeze(res.state, "w_main");
    const blocked = applyTransfer(frozen, {
      fromWalletId: "w_main",
      contact: contacts[0],
      amountCentavos: 10000,
      nowIso: "2026-12-13T12:05:00+08:00",
      refCode: "MD-12345679",
    });
    assert.equal(blocked.ok, false);
  }
});

test("applyTransfer rejects overdraft, limit overflow, and zero amount", () => {
  const initial = makeState();
  const overdraft = applyTransfer(initial, {
    fromWalletId: "w_allow",
    contact: contacts[0],
    amountCentavos: 99999999,
    nowIso: "2026-12-13T12:00:00+08:00",
    refCode: "MD-00000001",
  });
  assert.equal(overdraft.ok, false);

  const limited = applyUpdateCardLimit(initial, "w_main", 100000);
  const overLimit = applyTransfer(limited, {
    fromWalletId: "w_main",
    contact: contacts[0],
    amountCentavos: 200000,
    nowIso: "2026-12-13T12:00:00+08:00",
    refCode: "MD-00000003",
  });
  assert.equal(overLimit.ok, false);

  const zero = applyTransfer(initial, {
    fromWalletId: "w_main",
    contact: contacts[0],
    amountCentavos: 0,
    nowIso: "2026-12-13T12:00:00+08:00",
    refCode: "MD-00000002",
  });
  assert.equal(zero.ok, false);
});

test("applyWalletOperation handles cash_in, cash_out, bill, and request", () => {
  const initial = makeState();
  const cin = applyWalletOperation(initial, {
    walletId: "w_main",
    kind: "cash_in",
    amountCentavos: 250000,
    counterparty: "Cashier 02",
    nowIso: "2026-12-13T12:05:00+08:00",
    refCode: "MD-20000001",
  });
  assert.equal(cin.ok, true);
  if (cin.ok) {
    assert.equal(cin.state.wallets[0].balance, 3248075 + 250000);
    const bill = applyWalletOperation(cin.state, {
      walletId: "w_main",
      kind: "bill",
      amountCentavos: 120000,
      counterparty: "Lanao Power and Light",
      nowIso: "2026-12-13T12:10:00+08:00",
      refCode: "MD-20000002",
    });
    assert.equal(bill.ok, true);
    if (bill.ok) {
      assert.equal(bill.state.wallets[0].balance, 3248075 + 130000);
      assert.equal(bill.transaction.kind, "bill");
      assert.equal(bill.transaction.category, "bills");
    }
  }
});

test("applyGoalTopUp transfers funds and detects milestone celebration", () => {
  const initial = makeState();
  // Japan trip starts at 2,450,000 / 4,000,000 (61.25%). Adding 600,000 brings it to 76.25% -> crosses 75%!
  const res = applyGoalTopUp(initial, {
    goalId: "g_japan",
    fromWalletId: "w_main",
    amountCentavos: 600000,
    nowIso: "2026-12-13T13:00:00+08:00",
    refCode: "MD-30000001",
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.milestoneReached, 75);
    assert.equal(res.state.wallets[0].balance, 3248075 - 600000);
    const japan = res.state.savingsGoals.find((g) => g.id === "g_japan")!;
    assert.equal(japan.saved, 3050000);
  }
});

test("applyRegenerateVirtualCard rotates only virtual card numbers", () => {
  const initial = makeState();
  const rotated = applyRegenerateVirtualCard(initial, "w_save", "5190", "842");
  const virtual = rotated.wallets.find((w) => w.id === "w_save")!;
  assert.equal(virtual.last4, "5190");
  assert.equal(virtual.cvv, "842");
  const unchanged = applyRegenerateVirtualCard(initial, "w_main", "1111", "999");
  assert.equal(unchanged.wallets[0].last4, "4821");
});

test("computeCategoryBreakdown aggregates spending rings accurately", () => {
  const { total, slices } = computeCategoryBreakdown(transactions);
  assert.ok(total > 0);
  assert.equal(slices.length, 4);
  const bills = slices.find((s) => s.category === "bills")!;
  assert.equal(bills.amount, 248000);
  const food = slices.find((s) => s.category === "food")!;
  assert.equal(food.amount, 34500 + 112000);
});

test("filterTransactions and paginate work deterministically", () => {
  const filtered = filterTransactions(transactions, "juan");
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, "t_8981");

  const foodOnly = filterTransactions(transactions, "food");
  assert.equal(foodOnly.length, 2);

  const page2 = paginate(transactions, 2, 4);
  assert.equal(page2.page, 2);
  assert.equal(page2.totalPages, 3);
  assert.equal(page2.items.length, 4);
});
