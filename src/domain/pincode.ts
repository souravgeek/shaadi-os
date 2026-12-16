import pincodes from "@config/pincodes.json";

export interface PincodeInfo {
  pincode: string;
  area?: string;
  district?: string;
  state?: string;
  city?: string;
  lat?: number;
  lng?: number;
  source: "bundled" | "circle" | "india_post" | "unknown";
}

/** Six digits, not starting with 0 (Part C QA 32: "12345" and letters are rejected). */
export function validPincode(p: string | undefined): boolean {
  return !!p && /^[1-9][0-9]{5}$/.test(p.trim());
}

export function pincodeError(p: string | undefined): string | undefined {
  if (!p) return "Enter the six-digit pincode of the venue area";
  if (!/^\d+$/.test(p.trim())) return "A pincode has digits only";
  if (p.trim().length !== 6) return "A pincode has exactly six digits";
  if (p.trim()[0] === "0") return "Indian pincodes do not start with 0";
  return undefined;
}

/** Offline lookup: bundled areas first, then the postal circle from the first two digits. */
export function lookupPincodeLocal(p: string): PincodeInfo | undefined {
  if (!validPincode(p)) return undefined;
  const known = (pincodes.known as Record<string, Omit<PincodeInfo, "pincode" | "source">>)[p];
  if (known) return { pincode: p, ...known, source: "bundled" };
  const state = (pincodes.circles as Record<string, string>)[p.slice(0, 2)];
  return state ? { pincode: p, state, source: "circle" } : { pincode: p, source: "unknown" };
}

/** Distance between two points in km (haversine). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(s)) * 10) / 10;
}

export const DEFAULT_RADIUS_KM = 10;
