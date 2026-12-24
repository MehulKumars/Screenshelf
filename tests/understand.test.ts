import { describe, expect, it } from "vitest";
import { appFromFilename, dateFromFilename, screenshotName } from "@/core/apps";
import { extractEntities, findSensitive, luhn, verhoeff } from "@/core/entities";
import { cleanLines, restoreRupees } from "@/core/lines";
import { groupSame, hashDistance, lookalikes } from "@/core/similar";
import { tokenize } from "@/core/text";
import { chooseTitle } from "@/core/understand";
import type { OcrLine } from "@/core/types";
import { fixtures, read } from "./fixtures";

const byId = Object.fromEntries(fixtures.map((f) => [f.id, read(f)]));

describe("categories", () => {
  it.each([
    ["boarding-pass", "travel"], ["train-ticket", "travel"], ["sneakers", "shopping"], ["laptop", "shopping"], ["chat-goa", "chats"], ["payment", "money"],
    ["electricity-bill", "money"], ["recipe", "food"], ["food-order", "food"], ["otp", "logins"], ["wifi", "logins"], ["type-error", "code"], ["shader-error", "code"],
    ["article", "reading"], ["map", "places"], ["post", "social"], ["concert", "events"], ["meeting", "events"], ["blood-test", "health"], ["workout", "health"],
    ["song", "media"], ["victory", "games"],
  ])("%s is %s", (id, category) => expect(byId[id]!.category).toBe(category));
});

describe("titles", () => {
  it.each([
    ["boarding-pass", "Boarding pass"], ["sneakers", "Court Low Sneakers"], ["article", "Why old maps get the coastline wrong"], ["recipe", "Paneer butter masala"],
    ["chat-goa", "Rohan Bhalla"], ["concert", "MONSOON STATIC"], ["cat", "Cat"], ["hindi-notice", "सोसाइटी की बैठक"],
  ])("%s", (id, title) => expect(byId[id]!.title).toBe(title));

  // Android's reader draws boxes tight around the ink, so heights differ within one headline.
  const line = (t: string, y: number, h: number, w = 0.5): OcrLine => ({ t, x: 0.06, y, w, h, c: 0.9, wx: [] });
  it("joins a wrapped headline when its lines have different letter heights", () => {
    const rest = [line("Amount due", 0.3, 0.011, 0.2), line("Yamuna Power Limited", 0.24, 0.0145, 0.3), line("Account number", 0.34, 0.011, 0.2), line("Pay before the due date to avoid a late fee.", 0.4, 0.0145, 0.6)];
    expect(chooseTitle([line("Your electricity bill for", 0.13, 0.0285, 0.62), line("November", 0.166, 0.022, 0.27), ...rest], "")).toBe("Your electricity bill for November");
    expect(chooseTitle([line("Milestone review with", 0.13, 0.022, 0.6), line("publisher", 0.163, 0.0285, 0.27), ...rest], "")).toBe("Milestone review with publisher");
  });
  it("stops at the smaller line when every box is a full line high", () => {
    const lines = [line("Your electricity bill for", 0.0851, 0.0359, 0.7), line("November", 0.1264, 0.0359, 0.3), line("Yamuna Power Limited", 0.1861, 0.0218, 0.4), line("Amount due", 0.2613, 0.0218, 0.2)];
    expect(chooseTitle(lines, "")).toBe("Your electricity bill for November");
  });
  it("does not swallow the smaller line under a headline", () => {
    const lines = [line("Milestone review", 0.13, 0.022, 0.5), line("Tuesday, 29 December", 0.16, 0.019, 0.4), line("Agenda", 0.3, 0.014, 0.2), line("Trailer schedule", 0.34, 0.011, 0.3)];
    expect(chooseTitle(lines, "")).toBe("Milestone review");
  });

  it("never puts a secret in a title or tag", () => {
    expect(byId.recovery!.title).toBe("Recovery phrase");
    expect(byId.recovery!.tags).toEqual([]);
    expect(byId.wifi!.title).toBe("Password");
    expect(byId.wifi!.tags.join()).not.toContain("marigold");
  });
  it("does not tag things with words from the small print", () => {
    expect(byId["electricity-bill"]!.tags).toContain("electricity");
    expect(byId["electricity-bill"]!.tags).not.toContain("avoid");
  });
  it("leaves out the clock and battery", () => {
    for (const u of Object.values(byId)) expect(u.text).not.toMatch(/5G 82%/);
  });
});

describe("private screenshots", () => {
  it.each([
    ["4111 1111 1111 1111", "card"], ["Card 5500-0000-0000-0004 exp 09/28", "card"], ["Password: hunter22", "password"], ["Your OTP is 482913", "code"],
    ["G-482913 is your verification code", "code"], ["Write down your recovery phrase", "recovery"], ["Permanent Account Number ABCPE1234F", "id"],
  ])("%s", (t, kind) => expect(findSensitive(t)).toBe(kind));

  it.each(["Order 4111 1111 1111 1112 shipped", "Forgot password?", "Meeting in 2026 at 1730", "UPI transaction ID 634918820457", "Tracking 1234 5678 9012"])(
    "%s is fine", (t) => expect(findSensitive(t)).toBeNull());

  it("checks check digits", () => {
    expect(luhn("4111111111111111")).toBe(true);
    expect(luhn("4111111111111112")).toBe(false);
    expect(verhoeff("2363")).toBe(true);
    expect(verhoeff("2364")).toBe(false);
  });
});

describe("details", () => {
  const kinds = (t: string) => extractEntities(t).map((e) => `${e.kind} ${e.value}`);
  it("pulls out links, addresses, numbers and amounts", () => {
    expect(kinds("Visit https://example.com/a?b=1, or mail hi@example.com")).toEqual(["email hi@example.com", "link https://example.com/a?b=1"]);
    expect(kinds("Call +91 98111 04527 now")).toEqual(["phone +91 98111 04527"]);
    expect(kinds("Toll free 1800 555 0142")).toEqual(["phone 1800 555 0142"]);
    expect(kinds("Total ₹1,24,990.00 or Rs. 500")).toEqual(["amount ₹1,24,990.00", "amount Rs. 500"]);
    expect(kinds("pay rohan@okaxis")).toEqual(["upi rohan@okaxis"]);
  });
  it("does not mistake ordinary text for them", () => {
    expect(kinds("index.tsx line 42. Version 1.2.3 on 2026-12-24 at 10.30")).toEqual([]);
    expect(kinds("PNR 284 610 7735")).toEqual([]);
  });
});

describe("app names from filenames", () => {
  it.each([
    ["Screenshot_20260812-101500_WhatsApp.jpg", "WhatsApp"], ["Screenshot_2026-08-12-10-15-00-123_com.whatsapp.jpg", "WhatsApp"], ["Screenshot_20260812-101500.png", null],
    ["Screenshot_20260812_101500_Google Pay.jpg", "Google Pay"], ["Screenshot_2026-08-12-10-15-00-123_com.unknown.thing.jpg", null], ["Screenshot_20260812-101500_One UI Home.jpg", null],
    ["IMG_0042.PNG", null],
  ])("%s", (f, app) => expect(appFromFilename(f)).toBe(app));
});

describe("dates from filenames", () => {
  const at = new Date(2026, 7, 12, 10, 15, 0).getTime();
  it.each([
    ["Screenshot_20260812-101500_WhatsApp.jpg", at], ["Screenshot_2026-08-12-10-15-00-123_com.whatsapp.jpg", at], ["Screenshot_20260812_101500.png", at],
    ["Screenshot 2026-08-12 101500.png", at], ["Screenshot_20261399-101500.png", null], ["Screenshot (12).png", null], ["IMG_20260812_101500.jpg", null], ["Screenshot_20990101-000000.png", null],
  ])("%s", (f, t) => expect(dateFromFilename(f, at + 1000)).toBe(t));

  it("saves under a name that says when it was taken", () => {
    const t = new Date(2026, 7, 12, 10, 15, 0).getTime();
    expect(screenshotName("Screenshot_20260812-101500_Gmail.png", 0, "jpg")).toBe("Screenshot_20260812-101500_Gmail.jpg");
    for (const name of ["", "IMG_4411.png", "Screenshot (4).png"]) {
      const saved = screenshotName(name, t, "png");
      expect(saved).toBe("Screenshot_20260812-101500.png");
      expect(dateFromFilename(saved, t + 1000)).toBe(t);
    }
  });
});

describe("recogniser clean-up", () => {
  const line = (t: string, x: number, y: number, w: number, c?: number): OcrLine => ({ t, x, y, w, h: 0.02, c });
  it("drops repeats, pieces and doubtful lines", () => {
    const out = cleanLines([line("Order total 815", 0.1, 0.5, 0.6), line("Order total", 0.1, 0.5, 0.4), line("Order tota1 815", 0.1, 0.501, 0.6), line("zx", 0.1, 0.7, 0.1, 0.1)], 1080, 2400);
    expect(out.map((l) => l.t)).toEqual(["Order total 815"]);
  });
  it("reads across rows, then down", () => {
    const out = cleanLines([line("b", 0.6, 0.301, 0.2), line("c", 0.1, 0.4, 0.2), line("a", 0.1, 0.3, 0.2)], 1080, 2400);
    expect(out.map((l) => l.t)).toEqual(["a", "b", "c"]);
  });
  it("keeps a time that is part of the content", () => {
    expect(cleanLines([line("9:41", 0.05, 0.015, 0.1), line("7:55", 0.05, 0.5, 0.1)], 1080, 2400).map((l) => l.t)).toEqual(["7:55"]);
  });
  it("keeps Hindi words whole", () => expect(tokenize("पानी की समस्या")).toEqual(["पानी", "की", "समस्या"]));
});

describe("rupee signs", () => {
  // What the two readers really returned for a food order, a product and a payment.
  const one = (latin: string, hindi: string) => restoreRupees([{ t: latin, x: 0.7, y: 0.5, w: 0.2, h: 0.02, c: 0.9, wx: [0.7, 0.2] }], [{ t: hindi, x: 0.8, y: 0.51 }])[0]!.t;
  it.each([["7815", "₹815", "₹815"], ["T320", "₹320", "₹320"], ["7240", "\u09b9240", "₹240"], ["165", "₹165", "₹165"], ["{4,299", "₹4,299", "₹4,299"], ["790", "₹9\u09e6", "₹90"], ["38,000", "₹3\u09ea,\u09e6\u09e6\u09e6", "₹38,000"]])("%s with %s is %s", (latin, hindi, right) => expect(one(latin, hindi)).toBe(right));
  it("leaves numbers alone when the readers disagree", () => {
    expect(one("6,999", "\u0938999")).toBe("6,999");
    expect(one("2026", "\u09b926")).toBe("2026");
    expect(one("999", "\u0938999")).toBe("999");
    expect(one("₹4,299", "₹4,299")).toBe("₹4,299");
  });
  it("changes only the word that was looked at", () => {
    const line = { t: "Total 7815 paid", x: 0.1, y: 0.5, w: 0.8, h: 0.02, c: 0.9, wx: [0.1, 0.2, 0.4, 0.2, 0.7, 0.2] };
    expect(restoreRupees([line], [{ t: "₹815", x: 0.5, y: 0.51 }])[0]!.t).toBe("Total ₹815 paid");
    expect(restoreRupees([line], [{ t: "₹815", x: 0.5, y: 0.9 }])[0]).toBe(line);
  });
});

describe("duplicates", () => {
  it("measures distance", () => {
    expect(hashDistance("0000000000000000", "0000000000000007")).toBe(3);
    expect(hashDistance("ffffffffffffffff", "0000000000000000")).toBe(64);
  });
  it("needs the text to agree as well as the picture", () => {
    const h = "a1b2c3d4e5f60718";
    const pairs = lookalikes([{ id: 1, hash: h }, { id: 2, hash: h }, { id: 3, hash: h }, { id: 4, hash: "0000000000000000" }]);
    expect(pairs).toHaveLength(3);
    expect(groupSame(pairs, new Map([[1, "hello there rohan"], [2, "see you tomorrow meera"], [3, "hello there rohan"]]))).toEqual([[1, 3]]);
  });
});
