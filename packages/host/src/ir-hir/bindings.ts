import { throwInvariant } from "../diag/index.js";
import type { BodyId, DefId, NodeId, SourceNodeRef } from "../ids/contract.js";
import type { CreateModuleBindingViews, HirModuleBinding, IsModuleBindingKind, IsTypeOnlyExportStar, ResolveAdmittedModuleBinding, ResolveModuleBinding, ResolveModuleExport } from "./contract.js";
import type { HirBindingMeaning, HirBindingResolution, HirBindingViews } from "./binding-data.js";

export const isModuleBindingKind: IsModuleBindingKind = (kind, hasName) => {
  switch (kind) {
    case "ImportClause": return hasName;
    case "ImportSpecifier": case "NamespaceImport": case "ImportEqualsDeclaration": case "ExportSpecifier":
    case "NamespaceExport": case "NamespaceExportDeclaration": return true;
    default: return false;
  }
};

export const isTypeOnlyExportStar: IsTypeOnlyExportStar = node => node?.kind === "ExportDeclaration"
  && node.isTypeOnly && node.exportClause === null && node.moduleSpecifier !== null
  && node.tsonic.target.kind === "available" && node.tsonic.target.value !== null;

function fail(message: string): never {
  return throwInvariant({ owner: "ir-hir", query: null, origin: null, message });
}

function validOccurrence(occurrence: SourceNodeRef): void {
  const node = occurrence.value.node;
  if (!Number.isSafeInteger(node) || node < 0 || Object.is(node, -0))
    fail("A binding occurrence requires an actual qualified syntax identity.");
}

export const createModuleBindingViews: CreateModuleBindingViews = tables => {
  const items = new Map<DefId, Map<NodeId, HirModuleBinding>>();
  const bodies = new Map<BodyId, Map<NodeId, HirModuleBinding>>();
  for (const table of tables) for (const row of table) {
    const occurrence = row.occurrence;
    validOccurrence(occurrence);
    const entries = occurrence.kind === "item" ? items.get(occurrence.value.owner) : bodies.get(occurrence.value.body);
    if (entries === undefined) {
      const nodes = new Map([[occurrence.value.node, row]]);
      if (occurrence.kind === "item") items.set(occurrence.value.owner, nodes);
      else bodies.set(occurrence.value.body, nodes);
    } else {
      if (entries.has(occurrence.value.node)) return fail("A qualified binding occurrence must own exactly one nearest-target row.");
      entries.set(occurrence.value.node, row);
    }
  }
  return { bindingOf: occurrence => {
    validOccurrence(occurrence);
    const entries = occurrence.kind === "item" ? items.get(occurrence.value.owner) : bodies.get(occurrence.value.body);
    return entries?.get(occurrence.value.node) ?? null;
  } };
};

export function resolveModuleBindingOn<Stop extends object>(views: HirBindingViews, occurrence: SourceNodeRef, meaning: HirBindingMeaning,
  admit: (work: number, records: number) => Stop | null): HirBindingResolution | Stop {
  const setup = admit(1, 3);
  if (setup !== null) return setup;
  const items = new Map<DefId, Set<NodeId>>();
  const bodies = new Map<BodyId, Set<NodeId>>();
  const aliases: SourceNodeRef[] = [];
  let current = occurrence;
  for (;;) {
    const owner = current.kind === "item" ? current.value.owner : current.value.body;
    const read = admit(6 + owner.length, 0);
    if (read !== null) return read;
    const node = current.value.node;
    validOccurrence(current);
    const known = current.kind === "item" ? items.get(current.value.owner) : bodies.get(current.value.body);
    if (known?.has(node)) {
      const finish = admit(1, 3);
      if (finish !== null) return finish;
      return { target: { kind: "unavailable", reason: "incomplete-association", causes: [] }, aliases, cycle: current };
    }
    const retain = admit(1, known === undefined ? 4 : 2);
    if (retain !== null) return retain;
    const entry = views.bindingOf(current);
    if (entry === null) return fail("A binding hop must name an actual ready nearest-target row.");
    if (entry.occurrence.kind !== current.kind || entry.occurrence.value.node !== node ||
      (entry.occurrence.kind === "item" && current.kind === "item" && entry.occurrence.value.owner !== current.value.owner) ||
      (entry.occurrence.kind === "body" && current.kind === "body" && entry.occurrence.value.body !== current.value.body))
      return fail("A binding reader must return the exact requested qualified occurrence.");
    if (known === undefined) {
      const nodes = new Set([node]);
      if (current.kind === "item") items.set(current.value.owner, nodes);
      else bodies.set(current.value.body, nodes);
    } else known.add(node);
    aliases.push(entry.occurrence);
    const target = entry.target;
    if (target.kind === "declaration-meanings") {
      const finish = admit(1, 2);
      if (finish !== null) return finish;
      return { target: { kind: "available", value: target[meaning] }, aliases, cycle: null };
    }
    if (target.kind === "unavailable") {
      const finish = admit(1, 1);
      if (finish !== null) return finish;
      return { target, aliases, cycle: null };
    }
    if (target.value.kind !== "binding") {
      const finish = admit(1, 2);
      if (finish !== null) return finish;
      return { target: { kind: "available", value: target.value }, aliases, cycle: null };
    }
    current = target.value.occurrence;
  }
}

const resolvedView = (): null => null;
export const resolveModuleBinding: ResolveModuleBinding = (views, occurrence, meaning) => resolveModuleBindingOn<never>(views, occurrence, meaning, resolvedView);
export const resolveAdmittedModuleBinding: ResolveAdmittedModuleBinding = (views, occurrence, meaning, admit) => {
  const result = resolveModuleBindingOn(views, occurrence, meaning, (work, records) => {
    const stop = admit(work, records);
    if (stop === null) return null;
    const refusal: { readonly kind: "resource-stop"; readonly stop: typeof stop } = { kind: "resource-stop", stop };
    return refusal;
  });
  return "kind" in result ? result : { kind: "complete", value: result };
};

export const resolveModuleExport: ResolveModuleExport = (views, entry) => {
  if (entry.target.kind === "declarations") return { target: { kind: "available", value: entry.target }, aliases: [], cycle: null };
  return resolveModuleBinding(views, entry.target.occurrence, "all");
};
