import { test } from "node:test";
import assert from "node:assert/strict";
import { hoursCheck, priceShown, timeForms } from "./functional.ts";

test("time forms match 24-hour and 12-hour writing", () => {
  for (const s of ["07:00", "7:00 am", "7 am", "7am", "7.00 a.m."]) assert.ok(timeForms("07:00").test(s), s);
  for (const s of ["21:00", "9:00 pm", "9 pm", "9PM"]) assert.ok(timeForms("21:00").test(s), s);
  for (const s of ["23:30", "11:30 pm", "11.30 p.m."]) assert.ok(timeForms("23:30").test(s), s);
  assert.ok(!timeForms("21:00").test("9 am"));
  assert.ok(!timeForms("23:30").test("11 pm"));
});

test("prices need a currency marker", () => {
  assert.ok(priceShown("scaling ₹1,500", 1500));
  assert.ok(priceShown("rs. 1500 per visit", 1500));
  assert.ok(priceShown("from ₹ 12,000", 12000));
  assert.ok(!priceShown("1500 patients", 1500));
  assert.ok(!priceShown("₹15000", 1500));
});

const day = (open: string | null, close: string | null) => ({ closed: !open, open, close });
const week = (o: Record<string, ReturnType<typeof day>>) => ({ monday: day("09:00", "19:00"), tuesday: day("09:00", "19:00"), wednesday: day("09:00", "19:00"), thursday: day("09:00", "19:00"), friday: day("09:00", "19:00"), saturday: day("09:00", "14:00"), sunday: day(null, null), ...o });

test("hours need every time and every closed day", () => {
  assert.equal(hoursCheck(week({}), "mon–fri 9 am – 7 pm, sat 9 am – 2 pm, sunday closed").verdict, "yes");
  assert.equal(hoursCheck(week({}), "mon–fri 9 am – 7 pm, sunday closed").verdict, "partial");
  assert.equal(hoursCheck(week({ monday: day(null, null) }), "tue–fri 9 am – 7 pm, sat 9 am – 2 pm, closed sunday").verdict, "partial");
  assert.equal(hoursCheck(week({ monday: day(null, null) }), "tue–fri 9 am – 7 pm, sat 9 am – 2 pm. monday: closed. sunday: closed").verdict, "yes");
});
