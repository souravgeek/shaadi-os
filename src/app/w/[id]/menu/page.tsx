import { COURSES, MENU_ITEMS, MENU_TEMPLATES, BAR_OPTIONS } from "@/domain/menu";
import { MenuPlanner } from "@/components/menu/MenuPlanner";
import { Empty } from "@/components/ui";
import { inr } from "@/lib/format";
import { pageCtx } from "@/server/page";
import { menuState } from "@/server/planning";

export const dynamic = "force-dynamic";

export default async function MenuPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { allow } = await pageCtx(id);
  const showMoney = allow("budget.view");
  const s = menuState(id);
  return (
    <div className="space-y-6">
      <header className="border-b border-rule pb-4">
        <h1 className="font-serif text-3xl">Menu</h1>
        <p className="mt-1 text-sm text-muted">One menu per event. Plate counts come from RSVPs, never typed in, so they move when guests reply.</p>
      </header>
      {showMoney && <div className="sticky top-14 z-10 -mx-1 flex flex-wrap gap-x-6 gap-y-1 rounded-[6px] bg-ivory/95 px-1 py-2 text-sm backdrop-blur">
        <span>All menus: <strong className="tnum">{inr(s.total)}</strong></span>
        <span className="text-muted">Catering budget: <span className="tnum">{inr(s.cateringPlanned)}</span></span>
        {s.total > s.cateringPlanned && <span className="text-risk-600">Over the catering budget by {inr(s.total - s.cateringPlanned)}</span>}
      </div>}
      {!s.menus.length && !s.unplannedEvents.length ? (
        <Empty title="No catered events yet" why="Menus appear for events that need a caterer. Switch on an event with food to start." href={`/w/${id}/events`} cta="Go to events" />
      ) : (
        <MenuPlanner
          weddingId={id}
          menus={showMoney ? s.menus : s.menus.map(m => ({ ...m, cost: { ...m.cost, foodPerPlate: 0, food: 0, service: 0, crockery: 0, bar: 0, staff: 0, gst: 0, total: 0, perPlate: 0 } }))}
          unplanned={s.unplannedEvents.map((e) => ({ id: e.id, name: e.name }))}
          items={MENU_ITEMS}
          templates={Object.entries(MENU_TEMPLATES).map(([k, v]) => ({ id: k, label: v.label }))}
          courses={COURSES}
          bar={Object.entries(BAR_OPTIONS).map(([k, v]) => ({ id: k, label: v.label, perHead: v.perHead }))}
          priceIndex={s.priceIndex}
          canEdit={allow("menu.edit")}
          canFreeze={allow("menu.freeze")}
          canComment={allow("menu.comment")}
          showMoney={showMoney}
        />
      )}
      {showMoney && <p className="text-xs text-muted">Prices per head are editorial estimates for planning, scaled to your city. Your caterer's quote is what counts.</p>}
    </div>
  );
}
