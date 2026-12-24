import type { Entity, SensitiveKind } from "./types";

const TLDS = "com|in|org|net|io|dev|app|co|ai|me|gg|tv|edu|gov|info|xyz|shop|store|link|page|site|tech|uk|us|de|fr|eu|so|to|ly|be";
const LINK = new RegExp(`\\b(?:https?:\\/\\/[^\\s<>"']+|(?:www\\.)?(?:[a-z0-9-]+\\.)+(?:${TLDS})(?:\\/[^\\s<>"']*)?)(?![\\w@])`, "gi");
const EMAIL = /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g;
const UPI = /\b[\w.-]{2,}@(?:ok(?:axis|hdfcbank|icici|sbi)|ybl|ibl|axl|paytm|pt\w{2,5}|upi|apl|yapl|fbl|sbi|icici|hdfcbank|axisbank|kotak|airtel|jio|freecharge)\b/gi;
const PHONE = /(?<![\d.\-/])(?:\+\d{1,3}[\s-]?)?(?:\(\d{2,4}\)[\s-]?)?\d{3,5}[\s-]?\d{3,5}(?:[\s-]?\d{3,4})?(?![\d\-/])/g;
const AMOUNT = /(?:₹|\$|€|£|\b(?:rs\.?|inr|usd|eur|gbp)\s?)\s?\d[\d,]*(?:\.\d{1,2})?/gi;
const CODE_CONTEXT = /\b(?:otp|one[- ]time|verification|security|login|passcode|auth(?:entication)?)\b.{0,60}?\b(\d{4,8}|[A-Z]-\d{4,8}|\d{3}[ -]\d{3})\b|\b(\d{4,8}|\d{3}[ -]\d{3})\b.{0,40}?\b(?:is your|otp|one[- ]time|verification code)\b/is;

const digits = (s: string) => s.replace(/\D/g, "");

/** Check digit used by payment cards. */
export function luhn(num: string): boolean {
  let sum = 0;
  for (let i = 0; i < num.length; i++) {
    let d = Number(num[num.length - 1 - i]);
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
    sum += d;
  }
  return num.length > 0 && sum % 10 === 0;
}

const D = ["0123456789", "1234067895", "2340178956", "3401289567", "4012395678", "5987604321", "6598710432", "7659821043", "8765932104", "9876543210"];
const P = ["0123456789", "1576283094", "5803796142", "8916043527", "9453126870", "4286573901", "2793806415", "7046913258"];

/** Check digit used by Aadhaar numbers. */
export function verhoeff(num: string): boolean {
  let c = 0;
  for (let i = 0; i < num.length; i++) c = Number(D[c]![Number(P[i % 8]![Number(num[num.length - 1 - i])])]);
  return num.length > 0 && c === 0;
}

function hasCardNumber(text: string): boolean {
  for (const m of text.matchAll(/(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g)) {
    const n = digits(m[0]);
    if (n.length >= 13 && n.length <= 19 && /^(4|5[1-5]|2[2-7]|3[47]|6)/.test(n) && luhn(n)) return true;
  }
  return false;
}

export function findCode(text: string): string | null {
  const m = CODE_CONTEXT.exec(text);
  return m ? (m[1] ?? m[2] ?? null) : null;
}

export function extractEntities(text: string): Entity[] {
  const out = new Map<string, Entity>();
  const add = (kind: Entity["kind"], value: string) => {
    const v = value.trim().replace(/[.,;:)\]]+$/, "");
    if (v) out.set(`${kind}:${v.toLowerCase()}`, { kind, value: v });
  };

  let rest = text;
  const pull = (re: RegExp, kind: Entity["kind"], ok: (s: string) => boolean = () => true) => {
    rest = rest.replace(re, (m) => (ok(m) ? (add(kind, m), " ") : m));
  };
  pull(UPI, "upi");
  pull(EMAIL, "email");
  pull(LINK, "link", (s) => /^https?:|^www\./i.test(s) || /[a-z]{2,}\.[a-z]/i.test(s));
  pull(AMOUNT, "amount");
  const code = findCode(rest);
  if (code) add("code", code);
  for (const m of rest.matchAll(PHONE)) {
    const n = digits(m[0]);
    const indian = /^(?:91)?[6-9]\d{9}$|^1800\d{6,7}$/.test(n);
    if (indian || (/^\+|\(/.test(m[0].trim()) && n.length >= 10 && n.length <= 13)) add("phone", m[0]);
  }
  return [...out.values()].slice(0, 24);
}

/**
 * Whether a screenshot shows something that could hurt if someone else saw it. Errs on the side of flagging:
 * the only effect is a blurred preview and a suggestion to use the vault.
 */
export function findSensitive(text: string): SensitiveKind | null {
  if (/\b(?:recovery|seed|secret|backup)\s+(?:phrase|words|codes?)\b|\bmnemonic\b/i.test(text)) return "recovery";
  if (hasCardNumber(text) || /\bcvv\b\D{0,6}\d{3,4}\b/i.test(text)) return "card";
  for (const m of text.matchAll(/(?<!\d)[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?!\d)/g)) if (verhoeff(digits(m[0]))) return "id";
  if (/\b[A-Z]{3}[ABCFGHLJPTK][A-Z]\d{4}[A-Z]\b/.test(text)) return "id";
  if (/\b(?:password|passcode|passwd|pwd|pin)\b\s*(?:is|:|=|-)\s*\S{4,}/i.test(text)) return "password";
  if (findCode(text)) return "code";
  return null;
}
