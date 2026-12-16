import { distanceKm, lookupPincodeLocal, validPincode, type PincodeInfo } from "@/domain/pincode";

/**
 * Real businesses near a pincode (Part C §25). Two providers, both server-side only:
 *  - Google Places API (New), when GOOGLE_PLACES_API_KEY is set. Only place IDs may be kept
 *    long-term, so results are fetched fresh and never stored (Google Maps Platform terms).
 *  - OpenStreetMap via Overpass otherwise (ODbL: attribution required, data may be stored).
 * Nothing about the couple (names, phones, guests) is ever sent to either.
 */
export interface PlaceResult {
  source: "google" | "osm";
  id: string;
  name: string;
  address?: string;
  phone?: string;
  website?: string;
  lat?: number;
  lng?: number;
  distanceKm?: number;
  rating?: number;
  reviews?: number;
  operational?: boolean;
  mapsUrl?: string;
}

export interface SearchOutcome { provider: "google" | "osm" | "none"; attribution: string; results: PlaceResult[]; cached?: boolean; error?: string; centre?: { lat: number; lng: number; label?: string } }

const UA = "ShaadiOS-beta/0.2 (wedding planning tool; server-side, low volume)";
const DAY = 86_400_000;
const cache = new Map<string, { at: number; value: unknown }>();
const remember = <T,>(key: string, ttl: number, value?: T): T | undefined => {
  if (value !== undefined) {
    cache.set(key, { at: Date.now(), value });
    if (cache.size > 500) cache.delete(cache.keys().next().value!);
    return value;
  }
  const hit = cache.get(key);
  return hit && Date.now() - hit.at < ttl ? (hit.value as T) : undefined;
};

/** Pincode → area, district, state and an approximate centroid. */
export async function resolvePincode(pincode: string): Promise<(PincodeInfo & { lat?: number; lng?: number }) | undefined> {
  if (!validPincode(pincode)) return undefined;
  const local = lookupPincodeLocal(pincode);
  if (local?.source === "bundled") return local;
  const hit = remember<PincodeInfo>(`pin:${pincode}`, 30 * DAY);
  if (hit) return hit;
  const info: PincodeInfo & { lat?: number; lng?: number } = { ...(local ?? { pincode, source: "unknown" }) };
  try {
    const r = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, { signal: AbortSignal.timeout(4000), headers: { "user-agent": UA } });
    const j = (await r.json()) as { Status: string; PostOffice?: { Name: string; District: string; State: string }[] }[];
    const po = j?.[0]?.PostOffice?.[0];
    if (j?.[0]?.Status === "Success" && po) Object.assign(info, { area: `${po.Name}${j[0].PostOffice!.length > 1 ? ` and ${j[0].PostOffice!.length - 1} nearby` : ""}`, district: po.District, state: po.State, source: "india_post" });
  } catch {
    /* offline or API down: keep the postal circle */
  }
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/search?postalcode=${pincode}&country=in&format=json&limit=1`, { signal: AbortSignal.timeout(4000), headers: { "user-agent": UA } });
    const j = (await r.json()) as { lat: string; lon: string }[];
    if (j?.[0]) Object.assign(info, { lat: Number(j[0].lat), lng: Number(j[0].lon) });
  } catch {
    /* no centroid: radius search not possible */
  }
  return remember(`pin:${pincode}`, 30 * DAY, info);
}

const PHRASES: Record<string, string[]> = {
  venue: ["wedding venue", "banquet hall", "marriage garden", "resort for weddings"],
  caterer: ["wedding caterer", "catering service"],
  decorator: ["wedding decorator", "tent house", "flower decorator"],
  photographer: ["wedding photographer", "photo studio"],
  makeup: ["bridal makeup artist", "bridal salon"],
  mehendi: ["mehendi artist"],
  band_baraat: ["band baja", "dhol wala", "ghodi for baraat"],
  dj_sound: ["DJ and sound", "sound and light"],
  guest_stay: ["hotel"],
  guest_travel: ["travel agent"],
  local_transport: ["car rental", "tempo traveller hire"],
  invitations: ["wedding card printer"],
  jewellery: ["jewellery shop"],
  attire: ["bridal wear", "sherwani shop"],
  return_gifts: ["gift shop"],
  entertainment: ["event entertainment", "choreographer"],
  planner: ["wedding planner"],
};

const OSM: Record<string, string[]> = {
  venue: ['nwr["amenity"~"^(events_venue|banquet_hall|marriage_hall|community_centre|conference_centre)$"]', 'nwr["name"~"banquet|marriage|wedding|lawns|vatika|palace",i]["amenity"!~"school|place_of_worship"]'],
  caterer: ['nwr["craft"="caterer"]', 'nwr["shop"="caterer"]', 'nwr["name"~"cater",i]'],
  decorator: ['nwr["shop"="florist"]', 'nwr["name"~"decor|tent house|tent",i]'],
  photographer: ['nwr["craft"="photographer"]', 'nwr["shop"="photo"]', 'nwr["name"~"photo|studio",i]["shop"!~"mobile_phone"]'],
  makeup: ['nwr["shop"="beauty"]', 'nwr["name"~"bridal|makeup|makeover",i]'],
  mehendi: ['nwr["name"~"mehendi|mehndi|henna",i]'],
  band_baraat: ['nwr["name"~"band|dhol|ghodi",i]["amenity"!~"school"]'],
  dj_sound: ['nwr["name"~"(^| )dj( |$)|sound|light",i]["shop"!~"electronics"]'],
  guest_stay: ['nwr["tourism"~"^(hotel|guest_house|apartment|hostel)$"]'],
  guest_travel: ['nwr["shop"="travel_agency"]', 'nwr["office"="travel_agent"]'],
  local_transport: ['nwr["amenity"="car_rental"]', 'nwr["name"~"travels|cabs|tempo",i]'],
  invitations: ['nwr["shop"~"^(stationery|copyshop|printing)$"]', 'nwr["craft"="printer"]', 'nwr["name"~"card|print",i]'],
  jewellery: ['nwr["shop"="jewelry"]'],
  attire: ['nwr["shop"~"^(clothes|boutique|tailor)$"]', 'nwr["craft"="tailor"]'],
  return_gifts: ['nwr["shop"="gift"]'],
};

export const SEARCHABLE = new Set(Object.keys(PHRASES));

async function google(categoryId: string, lat: number, lng: number, radiusKm: number): Promise<PlaceResult[]> {
  const key = process.env.GOOGLE_PLACES_API_KEY!;
  const out = new Map<string, PlaceResult>();
  for (const textQuery of (PHRASES[categoryId] ?? []).slice(0, 3)) {
    const r = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      signal: AbortSignal.timeout(6000),
      headers: {
        "content-type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.nationalPhoneNumber,places.websiteUri,places.businessStatus,places.googleMapsUri",
      },
      body: JSON.stringify({ textQuery, maxResultCount: 20, locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: Math.min(radiusKm, 50) * 1000 } } }),
    });
    if (!r.ok) throw new Error(`Places search failed (${r.status})`);
    const j = (await r.json()) as { places?: { id: string; displayName?: { text: string }; formattedAddress?: string; location?: { latitude: number; longitude: number }; rating?: number; userRatingCount?: number; nationalPhoneNumber?: string; websiteUri?: string; businessStatus?: string; googleMapsUri?: string }[] };
    for (const p of j.places ?? []) {
      if (out.has(p.id) || !p.displayName?.text) continue;
      const loc = p.location ? { lat: p.location.latitude, lng: p.location.longitude } : undefined;
      out.set(p.id, { source: "google", id: p.id, name: p.displayName.text, address: p.formattedAddress, phone: p.nationalPhoneNumber, website: p.websiteUri, lat: loc?.lat, lng: loc?.lng, distanceKm: loc ? distanceKm({ lat, lng }, loc) : undefined, rating: p.rating, reviews: p.userRatingCount, operational: p.businessStatus ? p.businessStatus === "OPERATIONAL" : undefined, mapsUrl: p.googleMapsUri });
    }
  }
  return [...out.values()].filter((p) => p.operational !== false && (p.distanceKm ?? 0) <= radiusKm * 1.5);
}

async function overpass(categoryId: string, lat: number, lng: number, radiusKm: number): Promise<PlaceResult[]> {
  const parts = (OSM[categoryId] ?? []).map((q) => `${q}(around:${Math.round(radiusKm * 1000)},${lat},${lng});`).join("");
  if (!parts) return [];
  const query = `[out:json][timeout:20];(${parts});out center tags 80;`;
  // Public Overpass servers are often at capacity: try mirrors in turn (or set OVERPASS_URL).
  const mirrors = (process.env.OVERPASS_URL ? [process.env.OVERPASS_URL] : []).concat(["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]);
  type Osm = { elements: { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> }[] };
  let j: Osm | undefined;
  let last = "";
  for (const url of mirrors) {
    try {
      const r = await fetch(url, { method: "POST", signal: AbortSignal.timeout(12000), headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": UA }, body: `data=${encodeURIComponent(query)}` });
      const text = await r.text();
      if (!r.ok || !text.trimStart().startsWith("{")) {
        last = `${r.status}`;
        continue;
      }
      j = JSON.parse(text) as Osm;
      break;
    } catch (e) {
      last = (e as Error).name;
    }
  }
  if (!j) throw new Error(`OpenStreetMap servers are busy (${last})`);
  const out = new Map<string, PlaceResult>();
  for (const e of j.elements ?? []) {
    const t = e.tags ?? {};
    if (!t.name) continue;
    const at = e.center ?? (e.lat !== undefined ? { lat: e.lat, lon: e.lon! } : undefined);
    const id = `${e.type}/${e.id}`;
    const address = [t["addr:housenumber"], t["addr:street"], t["addr:suburb"] ?? t["addr:city"], t["addr:postcode"]].filter(Boolean).join(", ") || undefined;
    out.set(id, { source: "osm", id, name: t.name, address, phone: t.phone ?? t["contact:phone"], website: t.website ?? t["contact:website"], lat: at?.lat, lng: at?.lon, distanceKm: at ? distanceKm({ lat, lng }, { lat: at.lat, lng: at.lon }) : undefined, mapsUrl: `https://www.openstreetmap.org/${id}` });
  }
  return [...out.values()];
}

const searchesToday = new Map<string, number>();
export const DAILY_SEARCH_LIMIT = Number(process.env.PLACES_DAILY_LIMIT ?? 60);

/** Search with a 24-hour cache, a per-wedding daily limit, and graceful failure. */
export async function searchPlaces(weddingId: string, categoryId: string, pincode: string, radiusKm: number): Promise<SearchOutcome> {
  const providerName = process.env.GOOGLE_PLACES_API_KEY ? "google" : "osm";
  const attribution = providerName === "google" ? "Results from Google Maps" : "© OpenStreetMap contributors (ODbL)";
  if (!SEARCHABLE.has(categoryId)) return { provider: "none", attribution: "", results: [], error: "Pandits, maulvis and qazis are rarely on maps. Ask family, your temple or masjid, or add one you know." };
  const centre = await resolvePincode(pincode);
  if (!centre?.lat || !centre.lng) return { provider: "none", attribution: "", results: [], error: `We couldn't place pincode ${pincode} on the map. Check it, or try a nearby pincode.` };
  const key = `${providerName}:${pincode}:${radiusKm}:${categoryId}`;
  const hit = remember<PlaceResult[]>(key, DAY);
  const centreOut = { lat: centre.lat, lng: centre.lng, label: centre.area ?? centre.district };
  if (hit) return { provider: providerName, attribution, results: hit, cached: true, centre: centreOut };
  const dayKey = `${weddingId}:${new Date().toISOString().slice(0, 10)}`;
  const used = searchesToday.get(dayKey) ?? 0;
  if (used >= DAILY_SEARCH_LIMIT) return { provider: providerName, attribution, results: [], error: "You've reached today's limit for live searches. Your shortlist and partner vendors are still here; try again tomorrow.", centre: centreOut };
  searchesToday.set(dayKey, used + 1);
  try {
    const raw = providerName === "google" ? await google(categoryId, centre.lat, centre.lng, radiusKm) : await overpass(categoryId, centre.lat, centre.lng, radiusKm);
    const ranked = raw
      .filter((p) => p.distanceKm === undefined || p.distanceKm <= radiusKm * 1.2)
      .sort((a, b) => (b.rating ?? 0) * Math.log10((b.reviews ?? 0) + 10) - (a.rating ?? 0) * Math.log10((a.reviews ?? 0) + 10) || (a.distanceKm ?? 99) - (b.distanceKm ?? 99))
      .slice(0, 40);
    // Google content must not be cached beyond the request; OSM results may be.
    if (providerName === "osm") remember(key, DAY, ranked);
    return { provider: providerName, attribution, results: ranked, centre: centreOut };
  } catch (e) {
    return { provider: providerName, attribution, results: [], error: `Live search is not responding right now (${(e as Error).message}). Your shortlist is still here.`, centre: centreOut };
  }
}

/** Fresh details for one Google place (shortlists keep only the place ID). */
export async function googlePlace(id: string): Promise<PlaceResult | undefined> {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return undefined;
  try {
    const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(id)}`, { signal: AbortSignal.timeout(5000), headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "id,displayName,formattedAddress,nationalPhoneNumber,websiteUri,rating,userRatingCount,googleMapsUri" } });
    if (!r.ok) return undefined;
    const p = (await r.json()) as { id: string; displayName?: { text: string }; formattedAddress?: string; nationalPhoneNumber?: string; websiteUri?: string; rating?: number; userRatingCount?: number; googleMapsUri?: string };
    return { source: "google", id: p.id, name: p.displayName?.text ?? "Place", address: p.formattedAddress, phone: p.nationalPhoneNumber, website: p.websiteUri, rating: p.rating, reviews: p.userRatingCount, mapsUrl: p.googleMapsUri };
  } catch {
    return undefined;
  }
}
