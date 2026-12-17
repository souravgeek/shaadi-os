import { allows } from "@/domain/permissions";
import { notFound } from "next/navigation";
import reg from "@config/registration.json";
import { pageCtx } from "@/server/page";
import { Icon } from "@/components/Icon";

export const dynamic = "force-dynamic";

export default async function DocumentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { wedding, viewer } = await pageCtx(id);
  if (!allows(viewer, "documents.all")) notFound();
  const interfaith = new Set(wedding.traditionIds).size > 1;
  const acts = [
    ...(wedding.traditionIds.includes("muslim") ? ["muslim"] : []),
    ...(wedding.traditionIds.some((t) => ["hindu", "sikh", "jain", "buddhist"].includes(t)) ? ["hindu"] : []),
    ...(interfaith || !wedding.traditionIds.some((t) => ["hindu", "sikh", "jain", "buddhist", "muslim"].includes(t)) ? ["special"] : []),
  ] as (keyof typeof reg.acts)[];
  return (
    <div className="space-y-8">
      <header className="border-b border-rule pb-4">
        <h1 className="font-serif text-3xl">Documents</h1>
        <p className="mt-1 text-sm text-muted">The legal paperwork as a checklist, so it isn't a surprise. {wedding.state ? `Your wedding is in ${wedding.state}; ` : ""}rules and fees vary by state, so confirm with the local registrar.</p>
      </header>
      {acts.map((k) => {
        const a = reg.acts[k];
        return (
          <section key={k} className="grid gap-6 md:grid-cols-2">
            <div>
              <h2 className="font-serif text-xl">{a.title}</h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">{a.steps.map((s) => <li key={s}>{s}</li>)}</ol>
            </div>
            <div>
              <h3 className="text-sm font-semibold">What to carry</h3>
              <ul className="mt-2 space-y-1.5 text-sm">{a.documents.map((d) => <li key={d} className="flex gap-2"><Icon name="file" size={14} className="mt-0.5 shrink-0 text-muted" />{d}</li>)}</ul>
            </div>
          </section>
        );
      })}
      <section>
        <h2 className="font-serif text-xl">After the wedding</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{reg.afterWedding.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>
      <section className="rounded-[10px] border border-dashed border-line p-5 text-sm text-muted">
        <h2 className="font-serif text-lg text-ink">Document vault: coming soon</h2>
        <p className="mt-1">Uploading contracts, receipts and IDs needs secure file storage, which isn't switched on in the beta. Until then, keep originals safe and note receipt numbers in Budget.</p>
        <button className="btn-secondary mt-3" disabled title="Coming soon">Upload a document</button>
      </section>
    </div>
  );
}
