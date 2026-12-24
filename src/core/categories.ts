import type { CategoryId } from "./types";

export interface Category {
  id: CategoryId;
  name: string;
  /** Extra words stored with every screenshot in this category, so searching for any of them finds it. */
  words: string;
}

export const CATEGORIES: Category[] = [
  { id: "money", name: "Money", words: "money payment receipt bill finance bank" },
  { id: "travel", name: "Travel", words: "travel trip ticket journey" },
  { id: "shopping", name: "Shopping", words: "shopping product buy" },
  { id: "chats", name: "Chats", words: "chat message conversation" },
  { id: "social", name: "Social", words: "social post" },
  { id: "food", name: "Food", words: "food recipe" },
  { id: "reading", name: "Reading", words: "reading article" },
  { id: "code", name: "Code and errors", words: "code programming error" },
  { id: "places", name: "Places", words: "map place location" },
  { id: "events", name: "Events", words: "event schedule" },
  { id: "documents", name: "Documents", words: "document" },
  { id: "logins", name: "Codes and logins", words: "login password code" },
  { id: "health", name: "Health", words: "health medical" },
  { id: "media", name: "Music and video", words: "music video" },
  { id: "games", name: "Games", words: "game" },
  { id: "other", name: "Everything else", words: "" },
];

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export function category(id: CategoryId): Category {
  return BY_ID.get(id) ?? BY_ID.get("other")!;
}

/** Evidence for each category. A number after a colon is its weight; the default is 1. */
const EVIDENCE: Partial<Record<CategoryId, string>> = {
  money:
    "paid:2, payment:2, payment successful:4, transaction:2, transaction id:3, upi:3, upi transaction id:4, utr:3, debited:3, credited:3, invoice:3, " +
    "tax invoice:4, receipt:3, subtotal:2, grand total:2, gst:2, gstin:3, amount:1, balance:2, available balance:3, bank:1, account number:2, ifsc:3, " +
    "statement:2, due date:2, bill:2, refund:2, cashback:1, salary:2, payslip:4, emi:2, loan:2, invoice number:3, nifty:3, sensex:3, portfolio:1, mutual fund:3, google pay:3, phonepe:3, paytm:3",
  travel:
    "boarding pass:5, boarding:3, flight:3, gate:2, terminal:2, departure:2, arrival:2, pnr:4, seat:1, coach:2, berth:3, train:2, platform:1, airline:3, airport:3, " +
    "airlines:3, passenger:2, passengers:2, itinerary:3, hotel:2, check in:2, check out:2, booking id:2, booking confirmed:3, reservation:2, irctc:4, economy:1, luggage:2, baggage:3, nights:2, guests:1, tatkal:3, journey:2, visa:1, your trip:2, driver:1",
  shopping:
    "add to cart:4, add to bag:4, buy now:4, cart:2, wishlist:3, in stock:3, out of stock:3, mrp:3, size:1, sizes:1, free delivery:3, delivery by:2, off:1, sale:1, " +
    "discount:1, coupon:2, ratings:2, sold by:3, product details:3, colour:1, order placed:3, out for delivery:3, shipped:2, tracking:1, return policy:2, uk 9:2, best seller:2, deal:1, checkout:2, your order:2",
  chats:
    "last seen:4, online:2, typing:3, message:1, type a message:5, delivered:1, read:0.3, forwarded:3, voice call:2, missed call:2, video call:2, you deleted this message:4, end to end encrypted:4, " +
    "imessage:4, text message:3, replied to you:2, group:0.5, participants:1, haha:1, lol:1, bro:1, ok bro:1, see you:1",
  social:
    "followers:2, following:1, retweet:3, repost:2, reposts:3, liked by:3, view all comments:4, likes:2, tweet:3, upvote:3, upvotes:3, subreddit:3, for you:2, add a comment:3, " +
    "add a caption:2, story:1, reel:2, reels:2, replies:2, quote:0.5, bookmarks:2, post your reply:5, views:1, comments:1, connections:2",
  food:
    "recipe:4, ingredients:4, tbsp:3, tsp:3, cup:1, cups:2, preheat:4, oven:3, bake:3, simmer:3, stir:2, chop:2, garlic:2, onion:2, butter:1, flour:2, salt:1, sugar:1, serves:2, servings:2, prep time:4, cook time:4, " +
    "menu:1, restaurant:2, cuisine:2, biryani:2, pizza:2, burger:2, paneer:2, masala:2, dosa:2, coffee:1, calories:1, veg:1, starters:2, desserts:2, cook:2, minced:2",
  reading:
    "min read:4, published:2, author:2, chapter:3, by:0.2, article:2, newsletter:3, subscribe:1, breaking:2, news:2, reuters:3, according to:2, page:0.5, paragraph:1, reporter:2, editorial:2, opinion:1, wikipedia:3, from wikipedia:4, highlights:1, research:1, study:0.7",
  code:
    "error:2, exception:4, undefined:3, null:2, function:2, const:3, return:1, import:2, npm:3, stack trace:4, traceback:5, syntaxerror:5, typeerror:5, warning:1, terminal:2, git:3, commit:3, github:2, localhost:4, " +
    "json:2, api:2, public:0.5, class:0.7, void:3, async:3, await:3, python:2, javascript:3, compile:3, build failed:4, failed:1, debug:2, console:2, module not found:5, code:0.7, crash:2, shader:2, blueprint:1, stacktrace:4, nullpointerexception:5",
  places:
    "directions:3, km:1, min drive:3, open now:3, closes:2, opens at:2, reviews:1, maps:3, start:0.7, route:3, via:1, nearby:2, street:1, landmark:2, pin code:1, pincode:1, get directions:4, plus code:4, eta:2, fastest route:5, traffic:2, address:2, street view:4",
  events:
    "event:2, events:2, rsvp:4, venue:4, doors open:4, register:1, registration:2, starts at:2, calendar:2, invite:2, invited:3, join us:3, concert:3, festival:2, workshop:3, webinar:4, meetup:4, meeting:2, zoom:2, agenda:3, entry:1, wedding:3, ceremony:3, " +
    "reception:2, live at:3, save the date:5, exam:2, timetable:3, schedule:2, show time:3, showtime:3, line up:2, lineup:3, tickets:1",
  documents:
    "certificate:3, agreement:3, hereby:4, undersigned:4, form:1, application form:3, date of birth:3, government of india:4, licence:2, license:1, passport:3, aadhaar:4, pan:1, permanent account number:5, identity:2, signature:2, terms and conditions:1, pdf:1, " +
    "policy number:3, roll number:3, marks:1, admit card:4, father's name:4, resume:2, curriculum vitae:4, experience:0.7, education:1, valid till:2, registration no:3, dear sir:3, sincerely:2",
  logins:
    "otp:4, one time password:5, verification code:5, password:3, passcode:4, username:2, sign in:1, login:1, log in:1, wifi:2, wi fi:2, ssid:4, network name:3, do not share:3, authenticator:4, two factor:4, 2fa:4, backup codes:5, recovery phrase:5, " +
    "seed phrase:5, recovery codes:5, security code:3, forgot password:2, pin:0.7, scan to connect:4, license key:4, product key:4, api key:4",
  health:
    "prescription:4, tablet:2, tablets:3, dosage:4, dose:2, mg:1, doctor:2, dr:1, patient:3, clinic:3, hospital:3, blood:2, haemoglobin:4, hemoglobin:4, cholesterol:4, glucose:3, blood pressure:4, bpm:2, heart rate:3, steps:2, workout:3, calories burned:4, " +
    "appointment:2, symptoms:3, diagnosis:4, reference range:4, lab:1, sleep:1, after food:3, before food:3, reps:3, sets:2, kcal:2",
  media:
    "now playing:4, playlist:4, album:2, artist:2, lyrics:3, spotify:4, song:2, songs:3, episode:2, season:2, trailer:3, watch now:3, subscribe:1, subscribers:3, netflix:4, imdb:4, imdb rating:4, cast:1, director:2, youtube:2, podcast:3, up next:3, shuffle:3, watchlist:3, " +
    "starring:3, runtime:2, play:0.5, listen:1, movie:2, film:1, track:1",
  games:
    "level:1, score:1, high score:4, game over:5, victory:3, defeat:3, xp:3, coins:2, inventory:3, respawn:4, quest:3, leaderboard:4, kills:3, k/d:4, match:0.7, player:1, players:1, steam:2, achievement:2, achievements:2, new game:3, press start:4, health bar:2, wave:1, boss:2, save game:3, you died:5, loadout:4",
};

const APP_CATEGORY: Record<string, CategoryId> = {
  whatsapp: "chats", telegram: "chats", messenger: "chats", messages: "chats", discord: "chats", slack: "chats", signal: "chats",
  instagram: "social", x: "social", twitter: "social", facebook: "social", reddit: "social", linkedin: "social", threads: "social", snapchat: "social", pinterest: "social",
  "google pay": "money", phonepe: "money", paytm: "money", amazon: "shopping", flipkart: "shopping", myntra: "shopping", meesho: "shopping", ajio: "shopping",
  swiggy: "food", zomato: "food", "google maps": "places", maps: "places", uber: "travel", ola: "travel", irctc: "travel",
  youtube: "media", spotify: "media", netflix: "media", github: "code", steam: "games",
};

export function categoryForApp(app: string | null): CategoryId | null {
  return app ? (APP_CATEGORY[app.toLowerCase()] ?? null) : null;
}

export interface Evidence {
  category: CategoryId;
  weight: number;
}

/** Phrase to evidence, with phrases keyed the way tokenized text is joined. */
export const EVIDENCE_BY_PHRASE = new Map<string, Evidence[]>();
export let LONGEST_EVIDENCE = 1;

for (const [id, list] of Object.entries(EVIDENCE)) {
  for (const item of list.split(",")) {
    const [phrase = "", weight] = item.trim().split(":");
    const key = phrase.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    LONGEST_EVIDENCE = Math.max(LONGEST_EVIDENCE, key.split(" ").length);
    const list = EVIDENCE_BY_PHRASE.get(key) ?? [];
    list.push({ category: id as CategoryId, weight: Number(weight ?? 1) });
    EVIDENCE_BY_PHRASE.set(key, list);
  }
}
