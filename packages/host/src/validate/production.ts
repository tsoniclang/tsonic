import type { Diagnostic, DiagnosticIdentity, ErrorValue, UnitAnswerPosition, UnitDiagnostic } from "../diag/contract.js";
import { hostDiagnosticCode, throwInvariant } from "../diag/index.js";
import type { CheckedPhase, HirNode, SyntaxChild } from "../ir-hir/contract.js";
import { iterateSyntaxChildEdges, readWriteRootStorageOf, unparenthesizedExpression } from "../ir-hir/index.js";
import { tirOperationsOf } from "../ir-tir/index.js";
import type { FormDiagnostics, FormDiagnosticSite, IndexFormDiagnostics, SafetyDiagnostics } from "./contract.js";

export const indexForms: IndexFormDiagnostics = (deps, module) => {
  const sites: FormDiagnosticSite[] = [];
  const stack: { readonly owner: HirNode; readonly children: Iterator<SyntaxChild<CheckedPhase>> }[] =
    [{ owner: module.tree, children: iterateSyntaxChildEdges(module.tree) }];
  for (let frame = stack.at(-1); frame !== undefined; frame = stack.at(-1)) {
    const next = frame.children.next();
    if (next.done) { stack.pop(); continue; }
    const { node, fields } = next.value;
    const safety = node.kind === "CallExpression" ? node.tsonic.core.safety : null;
    const invalidScope = safety?.kind === "available" && safety.value?.family === "unsafe-context"
      && safety.value.operation === "remaining-block" && !safety.value.firstDirectStatement;
    const unsupported = node.kind === "ModuleDeclaration" || node.kind === "Decorator" || node.kind === "AccessorKeyword"
      || node.kind === "DebuggerStatement" || node.kind === "ExcludedExpression"
      || deps.role === "source" && (node.kind === "DeclareKeyword" || node.kind === "ImportEqualsDeclaration"
        || node.kind === "ExportAssignment" && node.isExportEquals);
    if (unsupported || invalidScope) {
      const modifier = node.kind === "DeclareKeyword" || node.kind === "AccessorKeyword" || node.kind === "Decorator";
      if (modifier && fields[0] !== "modifiers") return throwInvariant({ owner: "validate", query: null, origin: node.origin,
        message: "A refused modifier must retain its actual owning declaration edge." });
      const cut = modifier ? frame.owner : node;
      sites.push({ kind: invalidScope ? "unsafe-scope-position"
        : node.kind === "ModuleDeclaration" && node.name.kind === "StringLiteral" ? "augmentation-frontier" : "unsupported-form",
        module: module.module, report: node, cut, scope: deps.scopeOf(cut) });
    }
    stack.push({ owner: node, children: iterateSyntaxChildEdges(node) });
  }
  return sites;
};

export const checkForms: FormDiagnostics = (deps, site, unit) => {
  if (!deps.owns(site)) return throwInvariant({ owner: "validate", query: null, origin: null,
    message: "Forms needs its actual qualified detector in this captured Query base." });
  const { report, module } = site;
  if (site.kind === "augmentation-frontier")
    return throwInvariant({ owner: "validate", query: null, origin: report.origin,
      message: "Module augmentation admission requires its actual declaration-document target and value/type inventory." });
  const invalidScope = site.kind === "unsafe-scope-position";
  const code = hostDiagnosticCode(invalidScope ? "TSONIC_UNSAFE_SCOPE_POSITION_INVALID" : "TSONIC_SOURCE_FORM_UNSUPPORTED");
  const identity: Extract<DiagnosticIdentity, { readonly kind: "host" }> = { kind: "host", code, unit: { request: unit,
    position: { kind: "module-node", module, node: report.id } } };
  const error: ErrorValue = { kind: "error", causes: [{ kind: "diagnostic", diagnostic: identity }] };
  const diagnostic: Diagnostic = { code: { kind: "host", name: code, rendered: code }, severity: "error",
    site: { kind: "source", origin: report.origin }, source: "validate", evidence: [],
    message: invalidScope ? "A block unsafe marker must be the first direct expression statement of its block."
      : "The canonical source policy does not admit this source form.",
    arguments: invalidScope ? [] : [{ kind: "text", value: report.kind === "ExcludedExpression" ? report.form : report.kind }], related: [], fix: null };
  const diagnostics: readonly [Diagnostic] = [diagnostic];
  return { kind: "ok", value: { module, node: site.cut, report: identity.unit, error, diagnostics }, diagnostics,
    emissions: [{ identity, diagnostic }], positions: [{ position: identity.unit.position, error },
      { position: { kind: "result" }, error: { kind: "error", causes: [{ kind: "unit", unit: identity.unit }] } }] };
};

export const checkSafety: SafetyDiagnostics = (deps, body, unit) => {
  const diagnostics: Diagnostic[] = [];
  const emissions: UnitDiagnostic[] = [];
  const positions: UnitAnswerPosition[] = [];
  let error: ErrorValue | null = null;
  for (const occurrence of tirOperationsOf(body, deps.source)) {
    const selected = occurrence.operation.decision.operation;
    if (selected.kind === "library" || selected.kind === "core")
      return throwInvariant({ owner: "validate", query: null, origin: occurrence.origin,
        message: "Safety requires the actual selected provider operation's permission contract." });
    if (selected.kind !== "pointer-address" && selected.kind !== "pointer-read"
      && selected.kind !== "pointer-write" && selected.kind !== "pointer-offset") continue;
    const scope = occurrence.operation.permissionScope;
    let name = "TSONIC_UNSAFE_CONTEXT_REQUIRED";
    let message = "The selected operation requires an authored unsafe context.";
    let site = occurrence.origin;
    if (scope !== null) {
      const source = deps.source.nodeOf({ kind: "body", value: { body: body.body, node: scope } });
      const phase = source?.tsonic;
      if (phase === null || phase === undefined || !("core" in phase) || phase.core.safety.kind !== "available"
        || phase.core.safety.value?.family !== "unsafe-context"
        || phase.core.safety.value.operation !== "expression" && !phase.core.safety.value.firstDirectStatement)
        return throwInvariant({ owner: "validate", query: null, origin: occurrence.origin,
          message: "A selected permission scope requires its actual authored unsafe-context association." });
      if (selected.kind !== "pointer-address") continue;
      const call = deps.source.nodeOf({ kind: "body", value: occurrence.node });
      const arguments_ = call?.kind === "CallExpression" ? call.arguments : null;
      const authored = arguments_ !== null && !("kind" in arguments_) && arguments_.nodes.length === 1 ? arguments_.nodes[0] : undefined;
      const captured = call?.kind === "CallExpression" ? call.tsonic.core.pointerOperation : null;
      const original = captured?.kind === "available" && captured.value?.family === "typed-location"
        && captured.value.operation === "address-of" ? captured.value.arguments[0] : null;
      if (authored === undefined || original?.kind !== "body" || original.value.body !== body.body || original.value.node !== authored.id)
        return throwInvariant({ owner: "validate", query: null, origin: occurrence.origin,
          message: "A selected address needs its actual qualified authored operand." });
      const target = unparenthesizedExpression<CheckedPhase>(authored);
      if (target.kind === "Identifier" && target.tsonic.role === "value" && target.tsonic.resolution.kind === "local") {
        const place = authored.kind === "ParenthesizedExpression" ? authored.tsonic.place : target.tsonic.value.place;
        if (readWriteRootStorageOf(place, target.tsonic.resolution) === occurrence.operation.decision.operands[0]) continue;
      }
      site = authored.origin;
      if (target.kind === "PropertyAccessExpression" || target.kind === "ElementAccessExpression"
        || target.kind === "Identifier" && target.tsonic.role === "value" && target.tsonic.resolution.kind !== "local") {
        name = "TSONIC_NATIVE_ADDRESS_PLACE_UNSUPPORTED";
        message = "Translation of this selected non-local address place is not supported.";
      } else {
        name = "TSONIC_NATIVE_ADDRESS_STORAGE_REQUIRED";
        message = "The selected address operation needs writable storage of its pointee type.";
      }
    }
    const code = hostDiagnosticCode(name);
    const identity: Extract<DiagnosticIdentity, { readonly kind: "host" }> = { kind: "host", code,
      unit: { request: unit, position: { kind: "source-node", node: { kind: "body", value: occurrence.node } } } };
    const failure: ErrorValue = { kind: "error", causes: [{ kind: "diagnostic", diagnostic: identity }] };
    const diagnostic: Diagnostic = { code: { kind: "host", name: code, rendered: code }, severity: "error",
      site: { kind: "source", origin: site }, source: "validate", evidence: [],
      message, arguments: [], related: [], fix: null };
    diagnostics.push(diagnostic);
    emissions.push({ identity, diagnostic });
    positions.push({ position: identity.unit.position, error: failure });
    error = { kind: "error", causes: [{ kind: "unit", unit: identity.unit }] };
  }
  positions.push({ position: { kind: "result" }, error });
  return { kind: "ok", value: error, diagnostics, emissions, positions };
};
