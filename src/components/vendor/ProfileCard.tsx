import { categories, cities, safePortfolio, startingPrice, type ListingProfile } from "@/domain/vendorApplication";
import { inr } from "@/lib/format";
import { Icon } from "../Icon";

export function ProfileCard({ profile: p, preview = false, showMoney = true }: { profile: ListingProfile; preview?: boolean; showMoney?: boolean }) {
  const category = categories.find(c => c.id === p.category);
  const base = cities.find(c => c.id === p.city);
  const price = startingPrice(p);
  const tags = [...p.specialties, p.custom.trim()].filter(Boolean);
  const areas = cities.filter(c => p.areas.includes(c.id)).map(c => c.label);
  return (
    <article className="overflow-hidden rounded-[18px] border border-line bg-paper shadow-sm [overflow-wrap:anywhere]">
      <div className="relative isolate overflow-hidden bg-maroon-700 px-5 pt-5 pb-6 text-ivory">
        <svg viewBox="0 0 200 180" className="pointer-events-none absolute -right-6 -bottom-6 -z-10 w-52 text-marigold-400/45" fill="none" stroke="currentColor" aria-hidden>
          <circle cx="100" cy="92" r="51" strokeDasharray="2 4" />
          <circle cx="100" cy="92" r="38" />
          {Array.from({ length: 18 }, (_, i) => <path key={i} d="M100 92 Q79 63 100 27 Q121 63 100 92 M100 27 L100 14" transform={`rotate(${20*i} 100 92)`} />)}
          <path d="M10 180 V90 Q10 30 67 27 L100 5 L133 27 Q190 30 190 90 V180" />
        </svg>
        <div className="mb-9 flex items-center gap-2 text-xs font-medium tracking-widest text-marigold-100 uppercase">
          <Icon name="flower" size={19} />{category?.label || "Wedding partner"}
        </div>
        <h3 className="font-serif text-3xl leading-tight">{p.business.trim() || "Your business"}</h3>
        <p className="mt-2 flex items-center gap-1.5 text-sm"><Icon name="pin" size={14} />{base?.label || "Your city"}{areas.length > 0 && ` + ${areas.length} more`}</p>
      </div>
      <div className="space-y-4 p-5 text-sm">
        {showMoney && <div>
          <p className="text-xs text-muted">{p.quoteOnly ? "Pricing" : "Starting price"}</p>
          <div className="mt-1 font-serif text-xl">{p.quoteOnly ? "Custom quote" : price ? <>{inr(price)} <span className="font-sans text-sm text-muted">{category?.unit}</span></> : "Add your pricing"}</div>
        </div>}
        {tags.length > 0 && <div className="flex flex-wrap gap-1.5">{tags.map((tag, i) => <span className="chip max-w-full bg-henna-100 text-henna-600" key={i}>{tag}</span>)}</div>}
        {p.about.trim() ? <p className="whitespace-pre-line text-muted">{p.about}</p> : preview && <p className="text-muted">Your introduction and specialities will appear here as you fill in the form.</p>}
        {p.capacity && <p>{p.category === "guest_stay" ? `${p.capacity} rooms` : `Up to ${p.capacity} guests`}</p>}
        {areas.length > 0 && <p className="text-muted">Also serving {areas.join(", ")}</p>}
        {p.travel && <p className="text-muted">{p.travel}</p>}
        {!p.quoteOnly && p.packages.map((o, i) => o.name && <div key={i} className="border-t border-rule pt-3">
          <div className="flex flex-wrap justify-between gap-1 font-medium"><span>{o.name}</span>{showMoney && o.price && <span className="tnum">{inr(Number(o.price))}</span>}</div>
          <p className="mt-1 whitespace-pre-line text-muted">{o.includes}</p>
        </div>)}
        {safePortfolio(p.portfolio) && <a href={p.portfolio} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-maroon-700 underline">View portfolio <Icon name="external" size={14} /></a>}
        {p.phone && <p className="flex items-center gap-2 border-t border-rule pt-3"><Icon name="phone" />{p.phone}</p>}
      </div>
    </article>
  );
}
