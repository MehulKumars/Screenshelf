import { tokenize } from "./text";

/**
 * Hand-written groups for things people actually screenshot, where general word similarity falls short.
 * Any entry finds the others. A star marks words that are too common to look for: searching "order" finds food and
 * parcels, but searching "food" should not find every screen that says "order". Includes everyday Hindi and Hinglish.
 */
const GROUPS = `
flight, boarding pass, airline, airport, departure*, gate, pnr, e ticket, indigo, air india, vistara, boarding, seat*
train, irctc, pnr, railway, coach*, berth, platform, tatkal, express*, seat*
bus, redbus, abhibus, boarding point, seat*
hotel, booking*, reservation*, check in, check out, airbnb, oyo, stay*, room*, resort, hostel
cab, taxi, uber, ola, rapido, ride, driver*, trip*, auto*
trip, travel, itinerary, vacation, holiday, tour, flight, hotel, ghumne
map, maps, directions, route*, location*, address*, navigate, distance*, km, rasta, jagah, place*
payment, paid*, transaction, upi, gpay, google pay, phonepe, paytm, transfer*, debited, credited, utr, paisa, paise, money, amount*
receipt, bill, invoice, order total, paid*, gst, tax invoice, subtotal, refund, bil
bank, account, balance*, statement*, ifsc, neft, imps, credited, debited, passbook
card, credit card, debit card, visa, mastercard, rupay, cvv, expiry*
salary, payslip, ctc, payroll, offer letter, stipend, tankhwah
refund, return*, cancelled, reversed, money back
subscription, renewal, plan*, premium*, billed, monthly*, yearly*
stock, stocks, shares*, nifty, sensex, portfolio, zerodha, groww, mutual fund, sip, invest
crypto, bitcoin, wallet, ethereum, binance, coin*
rent, house, flat*, apartment, landlord, tenant, bhk, sq ft, makaan, kiraya, property*, deposit*, lease*
recharge, prepaid, data pack, validity, jio, airtel, vi
password, passcode, login*, credentials*, username*, pin*, passkey, sign in*
wifi, wi fi, network*, router, ssid, hotspot, wifi password
otp, verification code, one time password, security code, 2fa*, authenticator
recovery, seed phrase, recovery phrase, backup codes, mnemonic, secret key
aadhaar, aadhar, uidai, pan card, passport, licence, license, driving licence, voter id, identity*, id card
recipe, ingredients, cook, bake, tbsp, tsp, preheat, simmer, khana, dish*, cooking*, method*
food, restaurant, menu*, swiggy, zomato, order*, khana, dinner, lunch, delivery*, pizza, biryani, cafe
coffee, cafe, latte, espresso, chai, tea
grocery, blinkit, zepto, instamart, vegetables, sabzi, bigbasket, kirana
shopping, cart*, buy*, price*, amazon, flipkart, myntra, wishlist, add to cart, discount*, offer*, sale*, kharidna
shoes, sneakers, footwear, nike, adidas, puma, trainers, joote, jute, uk size, size chart
clothes, shirt, tshirt, jeans, dress*, kurta, hoodie, jacket, outfit, fashion*, kapde, saree
phone, mobile*, smartphone, iphone, samsung, pixel, oneplus, xiaomi
laptop, macbook, notebook, thinkpad, computer*, pc, gpu, cpu*, ram*, ssd*
furniture, sofa, chair*, table*, desk*, bed*, ikea, interior, decor
delivery, tracking, shipped, courier, parcel, out for delivery, delivered*, shipment, consignment, order*
coupon, promo code, discount*, voucher, offer code, cashback, off*
chat, message*, whatsapp, telegram, conversation*, dm*, reply*, texted, msg*, baat
email, mail*, gmail, inbox, subject*, outlook
contact, phone number, mobile number, call*, number*
meme, funny, joke, lol, lmao, humor, humour, mazak
tweet, twitter, x*, post*, thread, repost
instagram, insta, reel, story*, post*, dm*
quote, quotes, motivation, inspiration*, saying, shayari
article, news, blog, read*, headline*, khabar, story*
book, books, novel, author*, chapter*, reading*, kindle, kitaab
movie, film, netflix, prime video, imdb, watchlist, series*, show*, trailer, picture*
song, music, spotify, playlist, album, artist, lyrics, gaana, gana
video, youtube, channel*, watch*, subscribe, stream
game, gaming, steam, level*, score*, unreal, unity, godot, playstation, xbox, khel
code, programming, function*, github, snippet, developer*, script, terminal, coding
error, exception, bug, crash, failed*, stack trace, traceback, warning*, issue*, galti
error, not found, 404, 500, undefined, null*, denied
design, ui, ux, figma, layout*, inspiration*, colour*, color*, palette, font*, typography
prompt, ai*, chatgpt, claude, gemini, midjourney
job, hiring, vacancy, linkedin, resume, interview, internship, naukri, career, cv*
meeting, zoom, google meet, teams*, calendar, agenda, invite*
event, concert, tickets, venue*, bookmyshow, show*, entry*, doors open, festival
movie ticket, bookmyshow, screen*, seats*, show time, pvr, inox
exam, syllabus, admit card, hall ticket, result*, marks*, grade, roll number, timetable, padhai
notes, lecture, study*, homework, assignment, class*, course*
doctor, appointment, clinic, hospital, dr, consultation, dawai, daktar
medicine, prescription, tablet*, dosage, pharmacy, mg, pharmeasy, 1mg, dawa, dawai
report, blood test, lab, haemoglobin, hemoglobin, cholesterol, test results*, diagnosis
fitness, workout, gym, steps*, calories, exercise*, running*, reps, sets*, kasrat
weather, temperature*, rain, forecast, humidity, mausam, barish
cricket, ipl, score*, wicket, overs, match*, runs*
football, goal*, match*, premier league, score*
birthday, party, invitation, wishes, shaadi, wedding, janamdin
cat, kitten, dog, puppy, pet, billi, kutta
car, bike, vehicle*, scooter, gaadi, petrol, mileage
insurance, policy*, premium*, claim*, coverage*, lic
warranty, serial number, guarantee, service centre*, support*
document, pdf, form*, certificate, agreement*, contract*, letter*, kagaz
address, pin code, pincode, landmark, street*, house number, pata
`;

const byPhrase = new Map<string, Set<string>>();
let longest = 1;

for (const line of GROUPS.trim().split("\n")) {
  const entries = line.split(",").map((t) => t.trim());
  const targets = entries.filter((t) => !t.endsWith("*"));
  for (const t of entries.map((e) => e.replace("*", ""))) {
    longest = Math.max(longest, t.split(" ").length);
    const set = byPhrase.get(t) ?? new Set<string>();
    for (const other of targets) if (other !== t) set.add(other);
    byPhrase.set(t, set);
  }
}

/** Longest known phrase, in words. */
export const MAX_PHRASE = longest;

/** Singular forms worth trying when looking a word up. */
export function singulars(word: string): string[] {
  const out = [word];
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) out.push(word.slice(0, -1));
  if (word.length > 4 && word.endsWith("es")) out.push(word.slice(0, -2));
  if (word.length > 4 && word.endsWith("ies")) out.push(word.slice(0, -3) + "y");
  return out;
}

export function isConcept(phrase: string): boolean {
  return singulars(phrase).some((p) => byPhrase.has(p));
}

/** Terms that belong with this word or phrase. */
export function conceptsFor(phrase: string): string[] {
  const out = new Set<string>();
  const forms = [...singulars(phrase), phrase + "s"];
  for (const form of forms) for (const t of byPhrase.get(form) ?? []) out.add(t);
  for (const form of forms) out.delete(form);
  return [...out].filter((t) => tokenize(t).join("").length > 1);
}
