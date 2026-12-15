import { CITIES, VENDOR_CATEGORIES } from "@/domain/config";
import { addDays } from "@/domain/dates";
import { between, intBetween, mulberry32, pick, type Rng } from "@/domain/rng";
import type { Vendor } from "@/domain/types";

/**
 * Deterministic synthetic vendors for the prototype cities (brief §3).
 * All names are invented combinations and do not refer to real businesses.
 */

const PREFIX = [
  "Shubh", "Rangoli", "Mehfil", "Noor", "Utsav", "Sitara", "Kesar", "Gulmohar", "Chandni", "Zafraan",
  "Moti", "Aangan", "Riwaaz", "Naqsh", "Jashn", "Rangrez", "Shehnai", "Taara", "Mogra", "Parijat",
  "Saanjh", "Roshni", "Basant", "Inayat", "Kahkashan", "Mridang", "Sajni", "Raahat", "Bandhan", "Phulwari",
];

const SUFFIX: Record<string, string[]> = {
  venue: ["Banquets", "Gardens", "Palace", "Grand", "Lawns", "Courtyard"],
  caterer: ["Rasoi", "Caterers", "Kitchens", "Dawat", "Bawarchi"],
  decorator: ["Decor Studio", "Florals", "Design House", "Tent & Decor"],
  photographer: ["Frames", "Studios", "Stories", "Lens Co."],
  officiant: ["Ji", "Sahab"],
  makeup: ["Makeovers", "Bridal Studio", "Glam"],
  mehendi: ["Mehendi Arts", "Henna Studio"],
  band_baraat: ["Band", "Dhol Group", "Baraat Co."],
  dj_sound: ["Sound & Lights", "DJ Collective", "Beats"],
  entertainment: ["Choreography", "Live Acts", "Entertainment"],
  planner: ["Weddings", "Wedding Co.", "Celebrations"],
  guest_stay: ["Residency", "Suites", "Hotel"],
  guest_travel: ["Travels", "Holidays", "Tours"],
  local_transport: ["Cabs", "Fleet", "Coaches"],
  invitations: ["Cards", "Invites", "Press"],
  attire: ["Couture", "Bridal House", "Ateliers"],
  jewellery: ["Jewellers", "Gems", "Kundan House"],
  return_gifts: ["Hampers", "Gifting", "Favours"],
  prewedding_shoot: ["Films", "Pre-wedding Co."],
  fireworks: ["Pyro FX", "Sparks"],
  security_valet: ["Security", "Valet Services"],
  insurance: ["Event Cover"],
  live_streaming: ["Live", "Stream Studio"],
};

const PANDIT_NAMES = ["Pt. Ramesh Shastri", "Pt. Vinod Mishra", "Acharya Hari Joshi", "Pt. Suresh Tripathi", "Pt. Anil Dubey", "Pt. Gopal Bhatt", "Pt. Mahesh Pandey", "Acharya Naresh Vyas", "Pt. Kailash Sharma"];
const MAULVI_NAMES = ["Qazi Abdul Rahman", "Maulana Imran Qasmi", "Qazi Saleem Ahmed", "Maulvi Farooq Ali", "Qazi Nadeem Hussain", "Maulana Arif Siddiqui", "Qazi Javed Ansari", "Maulvi Rizwan Khan", "Qazi Tariq Usmani"];

/** [min, max] base price, Delhi baseline, per the category's price unit. */
const PRICE: Record<string, [number, number]> = {
  venue: [250_000, 1_200_000],
  caterer: [1_100, 3_200],
  decorator: [150_000, 1_000_000],
  photographer: [120_000, 700_000],
  officiant: [11_000, 51_000],
  makeup: [25_000, 150_000],
  mehendi: [8_000, 60_000],
  band_baraat: [40_000, 200_000],
  dj_sound: [30_000, 200_000],
  entertainment: [50_000, 300_000],
  planner: [250_000, 1_500_000],
  guest_stay: [6_000, 25_000],
  guest_travel: [50_000, 500_000],
  local_transport: [15_000, 80_000],
  invitations: [150, 1_500],
  attire: [50_000, 500_000],
  jewellery: [100_000, 2_000_000],
  return_gifts: [300, 3_000],
  prewedding_shoot: [50_000, 300_000],
  fireworks: [30_000, 200_000],
  security_valet: [20_000, 100_000],
  insurance: [15_000, 80_000],
  live_streaming: [20_000, 100_000],
};

const COUNT: Record<string, number> = { venue: 3, caterer: 2, decorator: 2, photographer: 2, officiant: 2 };
const STYLES = ["traditional", "modern", "minimal", "royal"];
const roundTo = (n: number, step: number) => Math.max(step, Math.round(n / step) * step);

function blockedDates(r: Rng): string[] {
  // Busy in peak months (Nov–Feb), occasionally booked otherwise.
  const out: string[] = [];
  for (let d = 0; d < 400; d++) {
    const date = addDays("2026-12-01", d);
    const m = Number(date.slice(5, 7));
    const peak = m >= 11 || m <= 2;
    if (r() < (peak ? 0.28 : 0.06)) out.push(date);
  }
  return out;
}

function attrsFor(cat: string, r: Rng, cityId: string, idx: number): Record<string, unknown> {
  const destination = cityId === "udaipur" || cityId === "jaipur";
  switch (cat) {
    case "venue": {
      const kind = destination ? pick(r, ["palace", "resort", "hotel"]) : pick(r, ["banquet", "hotel", "farmhouse", "banquet"]);
      return {
        kind,
        rooms: kind === "banquet" ? 0 : intBetween(r, 20, 180),
        outsideCaterer: kind === "hotel" || kind === "palace" ? false : r() < 0.7,
        alcohol: r() < 0.7,
        parking: intBetween(r, 50, 400),
        powerBackup: true,
        curfew: pick(r, ["11:00 PM", "12:00 AM", "1:00 AM", "None"]),
        rainPlan: kind === "farmhouse" ? "German hangar on request" : "Indoor hall",
        settings: kind === "farmhouse" ? ["outdoor"] : ["indoor", "outdoor"],
      };
    }
    case "caterer":
      return {
        cuisines: [pick(r, ["North Indian", "Mughlai", "Awadhi"]), pick(r, ["South Indian", "Chinese", "Continental", "Rajasthani", "Bengali", "Hyderabadi"])],
        veg: true,
        nonVeg: r() < 0.7,
        jain: r() < 0.6,
        halal: r() < 0.55 || cityId === "hyderabad",
        liveCounters: intBetween(r, 2, 10),
        staffRatio: `1:${intBetween(r, 10, 20)}`,
        tasting: true,
        capacityMax: intBetween(r, 300, 3000),
      };
    case "photographer":
      return { drone: r() < 0.7, albums: intBetween(r, 1, 3), reels: r() < 0.8, deliveryWeeks: intBetween(r, 4, 12), teamSize: intBetween(r, 2, 8) };
    case "decorator":
      return { setupHours: intBetween(r, 4, 12), teardownHours: intBetween(r, 2, 5), eco: r() < 0.3 };
    case "officiant":
      return idx % 2 === 0
        ? { tradition: "hindu", rituals: ["Vivah", "Ganesh Pooja", "Griha Pravesh", "Muhurat consultation"], languages: ["Hindi", "Sanskrit", "English"], consultFee: intBetween(r, 5, 21) * 100 }
        : { tradition: "muslim", rituals: ["Nikah", "Milad", "Quran Khwani"], languages: ["Urdu", "Hindi", "Arabic"], consultFee: intBetween(r, 5, 21) * 100 };
    default:
      return {};
  }
}

export function generateVendors(seed = 20261215): Vendor[] {
  const r = mulberry32(seed);
  const cities = CITIES.filter((c) => c.seedVendors);
  const vendors: Vendor[] = [];
  let n = 0;
  for (const city of cities) {
    for (const cat of VENDOR_CATEGORIES) {
      const count = COUNT[cat.id] ?? 1;
      for (let i = 0; i < count; i++) {
        n++;
        let name: string;
        if (cat.id === "officiant") name = (i % 2 === 0 ? PANDIT_NAMES : MAULVI_NAMES)[cities.indexOf(city) % 9];
        else name = `${pick(r, PREFIX)} ${pick(r, SUFFIX[cat.id] ?? ["Services"])}`;
        const [pmin, pmax] = PRICE[cat.id] ?? [10_000, 100_000];
        const step = pmin < 5_000 ? 50 : 1_000;
        const tier = r();
        const priceMin = roundTo((pmin + (pmax - pmin) * tier * 0.7) * city.priceIndex, step);
        const priceMax = roundTo(priceMin * between(r, 1.4, 2.2), step);
        const verified = r() < 0.86;
        const capacityMax = cat.id === "venue" ? roundTo(between(r, 150, 1500), 50) : undefined;
        const packages =
          cat.priceUnit === "per_plate" || cat.priceUnit === "per_piece" || cat.priceUnit === "per_room_night"
            ? [
                { id: `pk${n}a`, name: "Standard", price: priceMin, inclusions: ["Base menu / item", "Standard service"] },
                { id: `pk${n}b`, name: "Premium", price: priceMax, inclusions: ["Premium selection", "Dedicated manager"] },
              ]
            : [
                { id: `pk${n}a`, name: "Essential", price: priceMin, inclusions: ["Core service for 1 event"] },
                { id: `pk${n}b`, name: "Signature", price: roundTo((priceMin + priceMax) / 2, step), inclusions: ["2 events", "Priority support"] },
                { id: `pk${n}c`, name: "Grand", price: priceMax, inclusions: ["All events", "Premium add-ons"] },
              ];
        const styles = [pick(r, STYLES), pick(r, STYLES)].filter((v, i2, a) => a.indexOf(v) === i2);
        const region = city.region;
        const serviceCities = region ? cities.filter((c) => c.region === region).map((c) => c.id) : [city.id];
        vendors.push({
          id: `v${String(n).padStart(3, "0")}`,
          categoryId: cat.id,
          name: cat.id === "officiant" ? name : `${name}`,
          city: city.id,
          serviceCities,
          verified: cat.id === "officiant" ? true : verified,
          rating: +between(r, 3.6, 4.95).toFixed(1),
          reviewCount: intBetween(r, 4, 420),
          priceMin,
          priceMax,
          priceUnit: cat.priceUnit,
          capacityMin: capacityMax ? roundTo(capacityMax * 0.25, 25) : undefined,
          capacityMax,
          styles,
          tags: [],
          featured: r() < 0.08,
          responseHours: intBetween(r, 1, 30),
          blockedDates: blockedDates(r),
          packages,
          attrs: attrsFor(cat.id, r, city.id, i),
          phone: `+9198${String(10_000_000 + Math.floor(r() * 89_999_999)).slice(0, 8)}`,
          about: `${cat.label} serving ${city.label}${region ? ` and ${region}` : ""}. Synthetic demo listing.`,
        });
      }
    }
  }
  return vendors;
}
