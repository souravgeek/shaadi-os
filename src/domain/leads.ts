import { LEAD_STATUSES, type Lead, type LeadStatus, type Vendor } from "./types";

export const LEAD_LABELS: Record<LeadStatus, string> = {
  sent: "Sent",
  seen: "Seen",
  called: "Called",
  quote_shared: "Quote shared",
  site_visit: "Site visit scheduled",
  shortlisted: "Shortlisted",
  booked: "Booked",
  lost: "Lost",
};

const order = (s: LeadStatus) => (LEAD_STATUSES as readonly string[]).indexOf(s);

/** Forward-only (skipping allowed); "lost" from any open state; nothing leaves booked/lost. */
export function canTransitionLead(from: LeadStatus, to: LeadStatus): boolean {
  if (from === "booked" || from === "lost") return false;
  if (to === "lost") return true;
  return order(to) > order(from);
}

export function isOpen(l: Lead) {
  return l.status !== "booked" && l.status !== "lost";
}

/** SLA: vendor must reach "called" (or later) before slaDueAt. */
export function slaBreached(lead: Lead, now: string): boolean {
  if (!isOpen(lead)) return false;
  if (order(lead.status) >= order("called")) {
    const reached = lead.history.find((h) => h.to !== "lost" && order(h.to) >= order("called"));
    return reached ? reached.at > lead.slaDueAt : false;
  }
  return now > lead.slaDueAt;
}

export function slaDue(createdAt: string, hours: number): string {
  return new Date(new Date(createdAt).getTime() + hours * 3_600_000).toISOString();
}

export class LeadError extends Error {
  constructor(public code: "no_consent" | "unverified" | "duplicate" | "unavailable" | "illegal_transition", message: string) {
    super(message);
  }
}

/** Validation for "Share my contact with this vendor". */
export function validateNewLead(opts: {
  consent: boolean;
  vendor: Vendor;
  existingLeads: Lead[];
  weddingId: string;
  date?: string;
  requireVerified: boolean;
}) {
  if (!opts.consent) throw new LeadError("no_consent", "Consent is required to share your contact");
  if (opts.requireVerified && !opts.vendor.verified)
    throw new LeadError("unverified", "This vendor is pending verification and cannot receive leads yet");
  if (opts.existingLeads.some((l) => l.weddingId === opts.weddingId && l.vendorId === opts.vendor.id && isOpen(l)))
    throw new LeadError("duplicate", "You already have an open request with this vendor");
  if (opts.date && opts.vendor.blockedDates.includes(opts.date))
    throw new LeadError("unavailable", "The vendor has blocked this date");
}

/** Mask a phone number for vendors until they accept the lead (privacy). */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length < 4 ? "••••" : `+91 ••••• •${digits.slice(-4)}`;
}
