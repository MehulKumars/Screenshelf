/** App names by Android package or by the name phone makers put in screenshot filenames. */
const PACKAGES: Record<string, string> = {
  "com.whatsapp": "WhatsApp", "com.whatsapp.w4b": "WhatsApp", "org.telegram.messenger": "Telegram", "com.instagram.android": "Instagram",
  "com.twitter.android": "X", "com.facebook.katana": "Facebook", "com.facebook.orca": "Messenger", "com.snapchat.android": "Snapchat",
  "com.reddit.frontpage": "Reddit", "com.linkedin.android": "LinkedIn", "com.discord": "Discord", "com.google.android.youtube": "YouTube",
  "com.android.chrome": "Chrome", "com.google.android.gm": "Gmail", "com.google.android.apps.maps": "Google Maps",
  "com.google.android.apps.nbu.paisa.user": "Google Pay", "com.phonepe.app": "PhonePe", "net.one97.paytm": "Paytm",
  "in.amazon.mshop.android.shopping": "Amazon", "com.amazon.mshop.android.shopping": "Amazon", "com.flipkart.android": "Flipkart",
  "com.myntra.android": "Myntra", "in.swiggy.android": "Swiggy", "com.application.zomato": "Zomato", "com.spotify.music": "Spotify",
  "com.netflix.mediaclient": "Netflix", "com.ubercab": "Uber", "com.olacabs.customer": "Ola", "cris.org.in.prs.ima": "IRCTC",
  "com.pinterest": "Pinterest", "com.slack": "Slack", "com.openai.chatgpt": "ChatGPT", "com.anthropic.claude": "Claude",
  "com.google.android.apps.messaging": "Messages", "com.github.android": "GitHub", "com.valvesoftware.android.steam.community": "Steam",
};

/**
 * When a screenshot was taken, from names like "Screenshot_20260812-101500" and "Screenshot_2026-08-12-10-15-00". Files
 * moved over from an old phone often lose their real date and would otherwise all appear to be from the day they were copied.
 */
export function dateFromFilename(filename: string, now = Date.now()): number | null {
  const m = /screenshot[_ -]?(20\d\d)-?(\d\d)-?(\d\d)[_ -]?(\d\d)-?(\d\d)-?(\d\d)/i.exec(filename);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number) as [number, number, number, number, number, number];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || s > 59) return null;
  const t = new Date(y, mo - 1, d, h, mi, s).getTime();
  return t > now + 86_400_000 ? null : t;
}

/**
 * The name to save a screenshot under so that it is recognised as one, with its own date, wherever it ends up. A name that
 * already does that is kept, because it can also say which app it was taken in.
 */
export function screenshotName(filename: string, takenAt: number, extension: string): string {
  if (/^screenshot/i.test(filename)) {
    const stem = filename.replace(/\.\w+$/, "").replace(/[/\\:]/g, "-");
    if (dateFromFilename(stem) !== null) return `${stem}.${extension}`;
  }
  const d = new Date(takenAt);
  const two = (n: number) => String(n).padStart(2, "0");
  return `Screenshot_${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.${extension}`;
}

const NOT_AN_APP = /^(?:\d+|one ui home|system ui|launcher|home|gallery|screenshot|edit|edited|copy)$/i;

/**
 * Many Android phones put the app in the filename: "Screenshot_20260812-101500_WhatsApp.jpg" (Samsung) or
 * "Screenshot_2026-08-12-10-15-00-123_com.whatsapp.jpg" (Xiaomi). iPhones and older Pixels do not.
 */
export function appFromFilename(filename: string): string | null {
  const stem = filename.replace(/\.(?:png|jpe?g|webp|heic)$/i, "");
  const m = /^screenshot[_ -]?[\d_\- ]{8,}[_.-]([\p{L}][\p{L}\p{N}. &+-]*)$/iu.exec(stem);
  if (!m) return null;
  const raw = m[1]!.trim();
  const known = PACKAGES[raw.toLowerCase()];
  if (known) return known;
  if (/^[a-z][\w]*(\.[\w]+)+$/.test(raw)) return null; // A package we do not know a proper name for.
  return NOT_AN_APP.test(raw) || raw.length > 30 ? null : raw;
}
