import type { DefId, Origin, TyId } from "../ids/contract.js";
import type { HirNode } from "../ir-hir/contract.js";
import { checkedClassBaseSourceOf, checkedClassInterfaceSourcesOf } from "../ir-hir/index.js";
import type { BindingVector } from "../ir-types/contract.js";
import { prepareClassBindings, projectBindingValues, rigidBindings, sameNominalInstanceOwner, viewTypes, visitNominalInstanceDeclarations } from "../ir-types/index.js";
import type { TirBody, TirReadyReadAdmission, TirSemanticVerifierInput } from "./contract.js";

type Refused<Stop> = { readonly kind: "refused"; readonly stop: Stop };
type Blocker<Stop> = Refused<Stop> | { readonly kind: "invalid" };

export function verifyInterfaceView<Stop extends object>(input: TirSemanticVerifierInput, body: TirBody,
  from: TyId, to: TyId, origin: Origin, admit: TirReadyReadAdmission<Stop>): Stop | boolean {
  const work = (units = 1): Stop | null => admit({ kind: "source-field-proof", work: units, records: 0 });
  const pay = (units = 1, records = 0): Refused<Stop> | null => {
    const stop = admit({ kind: "source-field-proof", work: units, records });
    return stop === null ? null : { kind: "refused", stop };
  };
  const unwrap = (result: Blocker<Stop>): Stop | false => result.kind === "invalid" ? false : result.stop;
  const start = pay(3, 1);
  if (start !== null) return start.stop;
  const invalid: Blocker<never> = { kind: "invalid" };
  const projection = input.bindingProjection;
  if (from === to || input.selectedNativeFacts.interfaceReferenceView !== "preserve-reference"
    || projection === undefined || viewTypes(projection.interner) !== input.types) return false;
  const destination = input.types.terms[to];
  if (destination === undefined) return false;
  const readOwner = (owner: DefId): Blocker<Stop> | { readonly kind: "complete"; readonly value: HirNode } => {
    const stop = admit({ kind: "source-declaration", definition: owner });
    if (stop !== null) return { kind: "refused", stop };
    const source = input.declarationSourceOf(owner);
    if (source?.kind !== "item" || source.value.owner !== owner) return invalid;
    const admitted = admit({ kind: "static-item", declaration: source.value });
    if (admitted !== null) return { kind: "refused", stop: admitted };
    const actual = input.nodeOf(source);
    return actual?.id === source.value.node ? { kind: "complete", value: actual } : invalid;
  };
  const target = visitNominalInstanceDeclarations(destination, pay, owner => {
    const fragment = readOwner(owner);
    if (fragment.kind !== "complete") return fragment;
    if (fragment.value.kind !== "InterfaceDeclaration") return false;
    const actual = fragment.value.tsonic.definition;
    return pay(actual.length) ?? (actual === owner);
  });
  if (typeof target !== "boolean") return unwrap(target);
  if (!target) return false;
  const setup = pay(2, 3);
  if (setup !== null) return unwrap(setup);
  const scope = input.declarationOf(body.owner)?.scope;
  if (scope === undefined) return false;
  let caller: BindingVector;
  if (body.bindings.kind === "instantiated") caller = body.bindings.bindings;
  else {
    const bindings = scope.classParameters.length + scope.methodParameters.length + scope.capturedParameters.length + scope.selfOwners.length;
    const keep = pay(bindings, 5 + bindings);
    if (keep !== null) return unwrap(keep);
    caller = rigidBindings(scope);
  }
  const current = { scope };
  const bindingsOf = prepareClassBindings<Blocker<Stop>>(caller, () => current.scope, pay, () => invalid);
  const visited = new Set<DefId>();
  const applied = (type: TyId, bindings: BindingVector): Blocker<Stop> | { readonly kind: "image"; readonly type: TyId | null } => {
    const keep = pay(1, 5);
    if (keep !== null) return keep;
    const result = projectBindingValues(projection.interner, { types: [type], signatures: [], bindings: [] },
      bindings, projection.limits, { work: count => pay(count), retain: count => pay(0, count) });
    if (result.kind === "refused") return result;
    if (result.kind === "resource-limit") {
      const stop = admit({ kind: "binding-projection-limit", body: body.body, origin, limit: result });
      if (stop === null) throw new TypeError("An interface projection limit must retain its actual verification refusal.");
      return { kind: "refused", stop };
    }
    return { kind: "image", type: result.value.types[0] ?? null };
  };
  let instance = from;
  for (;;) {
    const row = work();
    if (row !== null) return row;
    const term = input.types.terms[instance];
    if (term?.kind !== "declared" || term.facet !== "instance" || term.extent !== null) return false;
    const owner = term.definition;
    const remember = pay(owner.length + 1, 1);
    if (remember !== null) return unwrap(remember);
    if (visited.has(owner)) return false;
    visited.add(owner);
    const actual = readOwner(owner);
    if (actual.kind !== "complete") return unwrap(actual);
    const declaration = actual.value;
    if ((declaration.kind !== "ClassDeclaration" && declaration.kind !== "ClassExpression") || declaration.tsonic.definition !== owner)
      return false;
    const scopeRead = work();
    if (scopeRead !== null) return scopeRead;
    const declared = input.declarationOf(owner)?.scope;
    if (declared === undefined) return false;
    current.scope = declared;
    const bindings = bindingsOf(instance, owner, term.arguments);
    if ("kind" in bindings) return unwrap(bindings);
    const match = checkedClassInterfaceSourcesOf<Blocker<Stop> | { readonly kind: "match" }>(declaration, {
      admit: pay,
      invalid: () => invalid,
      visit: (_clause, operand) => {
        const selected = pay();
        if (selected !== null) return selected;
        const phase = operand.tsonic;
        if (phase.role !== "heritage" || phase.type.kind !== "available") return null;
        const same = sameNominalInstanceOwner(input.types.terms[phase.type.value], destination, pay);
        if (typeof same !== "boolean") return same;
        if (!same) return null;
        const image = applied(phase.type.value, bindings);
        return image.kind !== "image" ? image : image.type === to ? { kind: "match" } : null;
      },
    });
    if (match !== null) return match.kind === "match" ? true : unwrap(match);
    const base = checkedClassBaseSourceOf(declaration, {
      admit: pay,
      invalid: () => invalid,
      check: () => null,
      root: () => invalid,
      base: (_clause, operand) => {
        const selected = pay();
        if (selected !== null) return selected;
        const phase = operand.tsonic;
        return phase.role === "heritage" && phase.type.kind === "available" ? applied(phase.type.value, bindings) : invalid;
      },
    });
    if (base.kind !== "image") return unwrap(base);
    if (base.type === null) return false;
    instance = base.type;
  }
}
