import { CITIES, VENDOR_CATEGORIES } from "./config";
import { validPincode } from "./pincode";
import { PRICE_UNIT_LABEL } from "./vendors";

export const stages = ["Business", "Coverage", "Packages", "Portfolio", "Review"];
export const categories = VENDOR_CATEGORIES.map(({ id, singular, priceUnit }) => ({ id, label: singular, unit: PRICE_UNIT_LABEL[priceUnit] }));
export const cities = CITIES.map(({ id, label }) => ({ id, label }));
export const specialties: Record<string, string[]> = {
  venue: ["Indoor hall", "Outdoor lawn", "Poolside", "Guest rooms", "Outside catering", "Parking"],
  caterer: ["Vegetarian", "Non-vegetarian", "Jain", "Halal", "Live counters", "Tasting"],
  photographer: ["Candid", "Traditional", "Cinematic film", "Drone", "Albums", "Same-day edit"],
  decorator: ["Florals", "Lighting", "Mandaps", "Stage design", "Sustainable decor"],
  makeup: ["Bridal", "Family", "Airbrush", "Hair styling", "Draping", "Paid trial"],
  guest_stay: ["Room blocks", "Breakfast", "Shuttle", "Early check-in"],
  mehendi: ["Bridal", "Arabic", "Portraits", "Guest artists"],
  officiant: ["Hindu ceremonies", "Nikah", "Multilingual", "Interfaith ceremonies"],
  dj_sound: ["DJ", "Dance floor", "Live sound", "Lighting", "Sangeet"],
  planner: ["Full planning", "Day-of coordination", "Destination weddings", "Guest logistics"],
};
export const capacityLabel = (category: string) => category === "venue" ? "Maximum guests" : category === "caterer" ? "Maximum plates per event" : category === "guest_stay" ? "Available rooms" : "";
export const emptyPackage = () => ({ name: "", price: "", includes: "" });
export type Offer = ReturnType<typeof emptyPackage>;
export function emptyProfile() {
  return {
    business: "", category: "", city: "", pincode: "", capacity: "", about: "", portfolio: "",
    contact: "", phone: "", email: "", travel: "", custom: "",
    areas: [] as string[], specialties: [] as string[], blockedDates: [] as string[],
    packages: [emptyPackage()], quoteOnly: false,
  };
}
export type Profile = ReturnType<typeof emptyProfile>;
export type ListingProfile = Omit<Profile, "email" | "contact" | "pincode" | "blockedDates">;

// Incomplete drafts are allowed, but browser data must have the expected shape.
// Contact details come only from the account or the last submitted application.
export function restoreDraft(base: Profile, data: unknown): Profile | null {
  if (!data || typeof data !== "object") return null;
  const draft = data as Partial<Profile>;
  const profile = { ...base };
  for (const field of ["business", "category", "city", "pincode", "capacity", "about", "portfolio", "travel", "custom"] as const) {
    const value = draft[field];
    if (typeof value !== "string") return null;
    profile[field] = value;
  }
  if (profile.category && !categories.some(c => c.id === profile.category)) return null;
  for (const field of ["areas", "specialties", "blockedDates"] as const) {
    const values = draft[field];
    if (!Array.isArray(values) || values.length > 30 || !values.every(v => typeof v === "string")) return null;
    profile[field] = values;
  }
  const offers = draft.packages;
  if (typeof draft.quoteOnly !== "boolean" || !Array.isArray(offers) || offers.length > 3 ||
      !offers.every(o => typeof o?.name === "string" && typeof o.price === "string" && typeof o.includes === "string")) return null;
  return { ...profile, packages: offers, quoteOnly: draft.quoteOnly };
}

export type Application = {
  id: string; revision: number; submittedAt: string; profile: Profile;
  status: "pending" | "changes" | "approved"; feedback: string;
};
export const statusLabel = { pending: "Under review", changes: "Changes requested", approved: "Published" };
export function startingPrice(p: ListingProfile) {
  const prices = p.packages.map(o => Number(o.price)).filter(n => n > 0);
  return p.quoteOnly || !prices.length ? undefined : Math.min(...prices);
}

export function safePortfolio(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.includes(".") && !url.username && !url.password;
  } catch { return false; }
}

export function validateStage(p: Profile, step: number): string {
  const validCity = (city: string) => cities.some(c => c.id === city);
  if (step === 0) {
    if (p.business.trim().length < 2 || p.business.length > 80) return "Enter a business name of 2 to 80 characters.";
    if (!categories.some(c => c.id === p.category)) return "Choose your main service.";
    if (p.custom.length > 100 || p.specialties.some(s => !specialties[p.category]?.includes(s))) return "Check your specialities.";
  }
  if (step === 1) {
    if (!validCity(p.city)) return "Choose your base city.";
    if (!validPincode(p.pincode)) return "Enter a six-digit business pincode.";
    if (p.areas.some(c => c === p.city || !validCity(c))) return "Check your additional service areas.";
    if (p.travel.length > 140) return "Keep your travel policy under 140 characters.";
    if (capacityLabel(p.category) && !/^[1-9]\d{0,5}$/.test(p.capacity)) return "Enter a capacity between 1 and 999,999.";
    if (p.blockedDates.length > 30 || p.blockedDates.some(d => !/^\d{4}-\d\d-\d\d$/.test(d) || !Number.isFinite(Date.parse(d)) || new Date(d).toISOString().slice(0,10) !== d)) return "Use up to 30 valid unavailable dates.";
  }
  if (step === 2 && !p.quoteOnly) {
    if (!p.packages.length || p.packages.length > 3) return "Add one to three packages or choose custom quotes.";
    if (new Set(p.packages.map(o => o.name.trim().toLowerCase())).size !== p.packages.length) return "Give each package a different name.";
    for (const [i, o] of p.packages.entries()) {
      if (!o.name.trim() || o.name.length > 60) return `Give package ${i+1} a name of up to 60 characters.`;
      if (!/^[1-9]\d{0,8}$/.test(o.price)) return `Enter a positive price in whole rupees for package ${i+1}.`;
      if (o.includes.trim().length < 5 || o.includes.length > 350) return `Describe what package ${i+1} includes in 5 to 350 characters.`;
    }
  }
  if (step === 3) {
    if (p.about.trim().length < 30 || p.about.length > 600) return "Describe your work in 30 to 600 characters.";
    if (p.portfolio && (p.portfolio.length > 350 || !safePortfolio(p.portfolio))) return "Use a complete https:// portfolio link.";
    if (p.contact.trim().length < 2 || p.contact.length > 80) return "Enter the name of the person managing this listing.";
    if (!/^(?:\+?91)?[6-9]\d{9}$/.test(p.phone.replace(/[\s()-]/g, "")) || p.phone.length > 24) return "Use a valid 10-digit Indian mobile number.";
    if (p.email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) return "Enter an email address for application queries.";
  }
  return "";
}
