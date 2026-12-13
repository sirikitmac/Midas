import test from "node:test";
import assert from "node:assert/strict";
import { cn, formatInt, formatManilaFullDate, peso, shortMonthYear, shortTime, signedPeso } from "./format";

test("formatInt adds deterministic comma grouping", () => {
  assert.equal(formatInt(0), "0");
  assert.equal(formatInt(37), "37");
  assert.equal(formatInt(1284), "1,284");
  assert.equal(formatInt(18204), "18,204");
  assert.equal(formatInt(18462500), "18,462,500");
  assert.equal(formatInt(-4200), "-4,200");
});

test("peso and signedPeso format centavos deterministically", () => {
  assert.deepEqual(peso(3248075), { whole: "32,480", cents: "75", text: "₱32,480.75" });
  assert.deepEqual(peso(0), { whole: "0", cents: "00", text: "₱0.00" });
  assert.equal(signedPeso(500000), "+₱5,000.00");
  assert.equal(signedPeso(-120000), "−₱1,200.00");
  assert.equal(signedPeso(0), "₱0.00");
});

test("shortTime formats ISO timestamps in Asia/Manila (UTC+8) with ASCII spaces", () => {
  assert.equal(shortTime("2026-11-29T20:01:12+08:00"), "Nov 29, 8:01 PM");
  assert.equal(shortTime("2026-11-29T03:14:51+08:00"), "Nov 29, 3:14 AM");
  assert.equal(shortTime("2026-11-29T00:05:00+08:00"), "Nov 29, 12:05 AM");
  assert.equal(shortTime("2026-11-29T12:00:00+08:00"), "Nov 29, 12:00 PM");
  assert.equal(shortTime("2026-11-29T12:01:00Z"), "Nov 29, 8:01 PM");
});

test("shortMonthYear formats ISO dates without timezone drift", () => {
  assert.equal(shortMonthYear("2026-03-02"), "Mar 2026");
  assert.equal(shortMonthYear("2026-01-01"), "Jan 2026");
  assert.equal(shortMonthYear("2026-12-31"), "Dec 2026");
});

test("formatManilaFullDate formats UTC dates in Asia/Manila", () => {
  // 2026-12-12T20:00:00Z is Sunday, 13 December 2026 04:00 in Asia/Manila
  assert.equal(formatManilaFullDate(new Date("2026-12-12T20:00:00Z")), "Sunday, 13 December");
});

test("cn joins truthy class names", () => {
  assert.equal(cn("a", false, null, undefined, "b"), "a b");
});
