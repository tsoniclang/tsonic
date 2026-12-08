import type { Diagnostic } from "../diag/contract.js";
import { hostDiagnosticCode } from "../diag/index.js";
import type { DefId, LibraryExportIdentity, ModuleId, PackageId } from "../ids/contract.js";
import { decodeModuleId } from "../ids/index.js";
import type { LibraryAuthoredSummary, LibraryRoleEntry } from "../snapshot/contract.js";
import type { BindProviderLibraries, LibraryModule, SourceLibrary } from "./contract.js";
import { bindIndexedRoles } from "./roles.js";
import { admitIndexedGuarantees } from "./admit-guarantees.js";
import { catalogueIndex, checkIndexedLibraryCatalogue, compareExports, compareScopes, compareText, exportKey, moduleKey } from "./verify-catalogue.js";

function diagnostic(evidence: string, path: string | null, message: string): Diagnostic {
  const rendered = "TSONIC_PROVIDER_LIBRARY_INVALID";
  return { code: { kind: "host", name: hostDiagnosticCode(rendered), rendered }, severity: "error",
    site: path === null ? { kind: "none" } : { kind: "file", path }, source: "libraries", evidence: [evidence],
    message, arguments: [], related: [], fix: null };
}

interface ModuleEntry extends LibraryModule {
  readonly roles: LibraryRoleEntry[];
}

export const bindProviderLibraries: BindProviderLibraries = (documents, data) => {
  const owners = new Map<string, PackageId>();
  const scopes = new Map<ModuleId, ModuleEntry>();
  const sources = new Map<PackageId, ModuleEntry[]>();
  const origins = new Map<string, { readonly definition: DefId; readonly scope: ModuleEntry }>();
  for (const document of documents) {
    const { model, package: packageId } = document;
    const key = moduleKey(model.identity);
    const location = decodeModuleId(model.scope);
    const registered = owners.get(key);
    if (location.kind !== "decoded" || location.value.package !== packageId
      || registered !== undefined && registered !== packageId || scopes.has(model.scope)) return { kind: "refused", diagnostics: [
      diagnostic(key, location.kind === "decoded" ? location.value.path : null,
        "A canonical provider declaration scope requires one actual registered package and document."),
    ] };
    owners.set(key, packageId);
    const scope: ModuleEntry = { ...model, roles: [] };
    scopes.set(model.scope, scope);
    let source = sources.get(packageId);
    if (source === undefined) {
      source = [];
      sources.set(packageId, source);
    }
    source.push(scope);
    for (const origin of document.origins) {
      const originKey = exportKey(origin.identity);
      if (origins.has(originKey)) return { kind: "refused", diagnostics: [
        diagnostic(originKey, null, "A provider declaration requires one independently checked origin in its registered package."),
      ] };
      origins.set(originKey, { definition: origin.definition, scope });
    }
  }
  const catalogue: SourceLibrary[] = [];
  for (const [id, source] of sources) {
    source.sort(compareScopes);
    catalogue.push({ id, modules: source });
  }
  catalogue.sort((left, right) => compareText(left.id, right.id));
  const projected = { sources: catalogue };
  const index = catalogueIndex(projected);
  const declaredSummaries: LibraryAuthoredSummary[] = [];
  for (const input of data) {
    for (const role of input.roles) {
      if (owners.get(moduleKey(role.identity.module)) !== input.package) return { kind: "refused", diagnostics: [
        diagnostic(exportKey(role.identity), input.path, "A role must be assigned by the package that registered its actual provider module."),
      ] };
      const entry = index.get(exportKey(role.identity));
      const scope = entry == null ? undefined : scopes.get(entry.module.scope);
      if (scope === undefined) return { kind: "refused", diagnostics: [
        diagnostic(exportKey(role.identity), input.path, "The admitted provider catalogue has an invalid declaration, type or claim."),
      ] };
      scope.roles.push(role);
    }
    for (const summary of input.declaredSummaries) {
      if (owners.get(moduleKey(summary.identity.module)) !== input.package) return { kind: "refused", diagnostics: [
        diagnostic(exportKey(summary.identity), input.path, "A guarantee must be authored by the package that registered its actual provider module."),
      ] };
      declaredSummaries.push(summary);
    }
  }
  for (const entry of scopes.values()) {
    entry.roles.sort((left, right) => compareExports(left.identity, right.identity));
  }
  const violation = checkIndexedLibraryCatalogue(projected, index)[0];
  if (violation !== undefined) return { kind: "refused", diagnostics: [
    diagnostic(violation.rule, null, "The admitted provider catalogue has an invalid declaration, type or claim."),
  ] };
  for (const [key, origin] of origins) {
    if (index.get(key)?.module !== origin.scope) return { kind: "refused", diagnostics: [
      diagnostic(key, null, "A canonical provider declaration must name an export in its actual document scope."),
    ] };
  }
  const definitionOfExport = (identity: LibraryExportIdentity) => origins.get(exportKey(identity))?.definition ?? null;
  const bound = bindIndexedRoles(projected, index, definitionOfExport);
  if (bound.kind === "refused") return bound;
  return admitIndexedGuarantees(bound.value, index, declaredSummaries, definitionOfExport);
};
