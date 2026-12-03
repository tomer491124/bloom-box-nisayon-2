// Bloom & Box – create-order
// Takes the cart and the customer's details, works out every price from the
// database (never from what the browser sends), and saves the order.
// Card payment is not connected yet: orders are saved as "awaiting_payment".

const URL_ = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ALLOWED_ORIGINS = ["https://tomer491124.github.io", "http://localhost:8830"];

// the build-a-box price list (same as the shop page)
const GIFT = {
  sizes: { s: { name: "קטנה", price: 49, slots: 3 }, m: { name: "בינונית", price: 79, slots: 5 }, l: { name: "גדולה", price: 119, slots: 7 } } as Record<string, { name: string; price: number; slots: number }>,
  colors: { "#1F3A2E": "ירוק יער", "#2a2622": "שחור", "#FFFDF9": "לבן", "#E8A3A8": "ורוד", "#d8c3a5": "חול" } as Record<string, string>,
  flowers: { none: ["בלי פרחים", [0, 0, 0]], red: ["ורדים אדומים", [89, 149, 219]], white: ["ורדים לבנים", [89, 149, 219]], pink: ["ורדים ורודים", [89, 149, 219]], peony: ["אדמוניות", [119, 189, 269]], season: ["מיקס עונתי", [69, 119, 169]] } as Record<string, [string, number[]]>,
  extras: { pralines: ["פרלינים בלגיים", 45], bar: ["טבלת שוקולד", 25], macarons: ["מקרונים", 49], "red-wine": ["יין אדום", 89], "white-wine": ["יין לבן", 85], candle: ["נר ריחני", 59], honey: ["צנצנת דבש", 35] } as Record<string, [string, number]>,
  cards: { classic: ["כרטיס מודפס", 0], gold: ["כרטיס מוטבע", 12], none: ["בלי כרטיס", 0] } as Record<string, [string, number]>,
};
// printed card: free for everyone. handwritten: HANDWRITTEN_FEE once per order under BONUS_FROM.
// from BONUS_FROM the customer picks a free handwritten card or a small gift. delivery is free from FREE_FROM.
const DELIVERY_FEE = 35, FREE_FROM = 500, BONUS_FROM = 350, HANDWRITTEN_FEE = 10;

const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
  "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});
const reply = (origin: string | null, status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json; charset=utf-8" } });
const fail = (origin: string | null, msg: string, field?: string) => reply(origin, 400, { error: msg, field });

const db = (path: string, init: RequestInit = {}) =>
  fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", ...(init.headers || {}) } });

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, max) : "");
const phoneOf = (v: unknown) => { const d = str(v, 30).replace(/[^\d+]/g, "").replace(/^\+972/, "0"); return /^0\d{8,9}$/.test(d) ? d : null; };
const israelToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date());

async function sha256(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(origin) });
  if (req.method !== "POST") return reply(origin, 405, { error: "method" });
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return reply(origin, 403, { error: "origin" });

  const raw = await req.text();
  if (raw.length > 20000) return fail(origin, "ההזמנה גדולה מדי.");
  let b: Record<string, any>;
  try { b = JSON.parse(raw); } catch { return fail(origin, "הבקשה לא תקינה."); }
  if (b.website) return reply(origin, 200, { number: 0, total: 0 });   // honeypot field: bots fill it, people don't see it

  // ---- customer ----
  const name = str(b.name, 80);
  if (name.length < 2) return fail(origin, "צריך למלא שם מלא.", "name");
  const phone = phoneOf(b.phone);
  if (!phone) return fail(origin, "מספר הטלפון לא נראה תקין. למשל 050-1234567.", "phone");
  const email = str(b.email, 120);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(origin, "כתובת האימייל לא נראית תקינה.", "email");
  const method = b.method === "pickup" ? "pickup" : b.method === "delivery" ? "delivery" : null;
  if (!method) return fail(origin, "צריך לבחור משלוח או איסוף.", "method");
  const city = str(b.city, 60), street = str(b.street, 120);
  if (method === "delivery" && (city.length < 2 || street.length < 3)) return fail(origin, "למשלוח צריך עיר וכתובת.", city.length < 2 ? "city" : "street");
  const recipient_name = str(b.recipient_name, 80) || null;
  const rp = str(b.recipient_phone, 30);
  const recipient_phone = rp ? phoneOf(rp) : null;
  if (rp && !recipient_phone) return fail(origin, "הטלפון של מקבל המתנה לא נראה תקין.", "recipient_phone");
  const date = str(b.date, 10);
  const today = israelToday();
  const max = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date < today || date > max) return fail(origin, "צריך לבחור תאריך מהיום ועד חודשיים קדימה.", "date");
  if (new Date(date + "T12:00:00Z").getUTCDay() === 6) return fail(origin, "בשבת אין משלוחים ואיסופים. בחרו יום אחר.", "date");
  const notes = str(b.notes, 400) || null;

  // ---- items: every price comes from here, not from the browser ----
  if (!Array.isArray(b.items) || !b.items.length) return fail(origin, "הסל ריק.");
  if (b.items.length > 20) return fail(origin, "אפשר עד 20 פריטים בהזמנה אחת.");
  const ids = [...new Set(b.items.filter((i: any) => i && i.type === "product").map((i: any) => str(i.id, 40)))].filter((id) => /^[a-z0-9-]+$/.test(id as string));
  const products: Record<string, any> = {};
  if (ids.length) {
    const r = await db(`products?select=id,name,price,sizes,size_default,is_visible&id=in.(${ids.join(",")})`);
    if (!r.ok) return reply(origin, 500, { error: "לא הצלחנו לבדוק את המוצרים. נסו שוב בעוד רגע." });
    for (const p of await r.json()) products[p.id] = p;
  }
  const lines: any[] = [];
  for (const it of b.items) {
    const qty = Math.trunc(Number(it && it.qty));
    if (!(qty >= 1 && qty <= 9)) return fail(origin, "כמות לא תקינה.");
    const card = str(it.card, 200);
    if (it.type === "product") {
      const p = products[str(it.id, 40)];
      if (!p || !p.is_visible) return fail(origin, "אחד המוצרים בסל כבר לא זמין. הסירו אותו ונסו שוב.");
      const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : [{ name: "רגיל", price: p.price }];
      const si = Number.isInteger(it.size) && it.size >= 0 && it.size < sizes.length ? it.size : (p.size_default || 0);
      const unit = Math.trunc(Number(sizes[si].price));
      lines.push({ type: "product", id: p.id, name: p.name, size: sizes.length > 1 ? sizes[si].name : null, qty, unit, line: unit * qty, card: card || null });
    } else if (it.type === "build") {
      const s = GIFT.sizes[it.size], f = GIFT.flowers[it.flower], c = GIFT.cards[it.cardType || "classic"];
      const color = GIFT.colors[it.color];
      const extras: string[] = Array.isArray(it.extras) ? [...new Set(it.extras.map((x: unknown) => str(x, 20)))] as string[] : [];
      if (!s || !f || !c || !color || extras.some((x) => !GIFT.extras[x])) return fail(origin, "המארז שהרכבתם לא תקין. הרכיבו אותו מחדש.");
      if (extras.length > s.slots) return fail(origin, "יותר מדי פריטים לגודל הקופסה.");
      if (it.flower === "none" && !extras.length) return fail(origin, "מארז ריק: בחרו פרחים או פריט אחד לפחות.");
      const si = { s: 0, m: 1, l: 2 }[it.size as "s" | "m" | "l"];
      const unit = s.price + f[1][si] + extras.reduce((t, x) => t + GIFT.extras[x][1], 0) + c[1];
      lines.push({
        type: "build", name: "מארז שהרכבתם", qty, unit, line: unit * qty, card: it.cardType === "none" ? null : (card || null),
        detail: [`קופסה ${s.name}, ${color}`, f[0], ...extras.map((x) => GIFT.extras[x][0]), c[0]].join(" · "),
      });
    } else return fail(origin, "פריט לא מוכר בסל.");
  }
  const subtotal = lines.reduce((t, l) => t + l.line, 0);
  const delivery_fee = method === "pickup" || subtotal >= FREE_FROM ? 0 : DELIVERY_FEE;
  // does the order have any card at all? (a greeting on a product, or a card in a built box)
  const hasCard = lines.some((l) => l.card) || b.items.some((i: any) => i && i.type === "build" && (i.cardType || "classic") !== "none");
  let bonus: string | null = null, bonus_card: string | null = null, card_style = "printed", card_fee = 0;
  if (subtotal >= BONUS_FROM) {
    // from 350: a free handwritten card, or a small gift from us (then the cards are printed)
    bonus = b.bonus === "gift" ? "gift" : b.bonus === "card" ? "card" : null;
    if (bonus === "card") { card_style = "handwritten"; bonus_card = str(b.bonus_card, 200) || null; }
  } else if (hasCard && b.card_style === "handwritten") {
    card_style = "handwritten"; card_fee = HANDWRITTEN_FEE;   // once per order
  }
  const total = subtotal + delivery_fee + card_fee;

  // ---- a little protection from floods: at most 5 orders per address in 10 minutes ----
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  const ip_hash = ip ? (await sha256("bb-orders:" + ip)).slice(0, 32) : null;
  if (ip_hash) {
    const since = new Date(Date.now() - 10 * 60e3).toISOString();
    const r = await db(`orders?select=id&ip_hash=eq.${ip_hash}&created_at=gte.${since}`, { headers: { Prefer: "count=exact", Range: "0-0" } });
    const n = Number((r.headers.get("content-range") || "*/0").split("/")[1]);
    if (n >= 5) return reply(origin, 429, { error: "נשלחו הרבה הזמנות בזמן קצר. נסו שוב בעוד כמה דקות." });
  }

  const row = {
    customer_name: name, customer_phone: phone, customer_email: email || null, method,
    recipient_name, recipient_phone, city: method === "delivery" ? city : null, street: method === "delivery" ? street : null,
    delivery_date: date, notes, items: lines, subtotal, delivery_fee, total, bonus, bonus_card, card_style, card_fee, ip_hash,
  };
  const r = await db("orders?select=number,total,status,bonus,card_style", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(row) });
  if (!r.ok) { console.error("insert failed", r.status, await r.text()); return reply(origin, 500, { error: "לא הצלחנו לשמור את ההזמנה. נסו שוב בעוד רגע." }); }
  const [o] = await r.json();
  return reply(origin, 200, { number: o.number, total: o.total, status: o.status, bonus: o.bonus, card_style: o.card_style });
});
