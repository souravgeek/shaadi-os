import { ALL, defaultGrants, managedRoles, protectedReason, requires, type Grants, type Policy } from "@/domain/permissions";
import { BadRequest } from "./errors";
import { audit, mutate, nowISO, readDB } from "./store";

export function rolePolicy(): Policy {
  return readDB().rolePolicy ?? { revision: 0, grants: defaultGrants() };
}

export function saveRolePolicy(input: Pick<Policy, "grants" | "revision">): Policy {
  const grants = input?.grants;
  if (!grants || Object.keys(grants).length !== managedRoles.length)
    throw new BadRequest("Choose permissions for each editable role.");
  const clean = {} as Grants;
  for (const role of managedRoles) {
    const selected = grants[role];
    if (!Array.isArray(selected) || selected.length > ALL.length || new Set(selected).size !== selected.length ||
      selected.some(cap => !ALL.includes(cap) || protectedReason(role, cap) || requires[cap]?.some(required => !selected.includes(required))))
      throw new BadRequest("Invalid permission or missing prerequisite for " + role + ".");
    clean[role] = ALL.filter(c => selected.includes(c));
  }
  return mutate(db => {
    const previous = db.rolePolicy ?? { revision: 0, grants: defaultGrants() };
    if (input.revision !== previous.revision) throw new BadRequest("Another admin changed permissions. Reload before saving.");
    const changes = managedRoles.flatMap(role => ALL.filter(c => previous.grants[role].includes(c) !== clean[role].includes(c))
      .map(c => role + (clean[role].includes(c) ? " +" : " −") + c));
    if (!changes.length) return previous;
    const next = { grants: clean, revision: previous.revision + 1, updatedAt: nowISO() };
    db.rolePolicy = next;
    audit(db, { actor: "admin", action: "permissions_changed", entity: "role_policy", entityId: String(next.revision), detail: changes.join(", ") });
    return next;
  });
}
