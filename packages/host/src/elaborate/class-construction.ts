import type { Result, UnitRequest } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { DefId, Origin, TyId } from "../ids/contract.js";
import type { ClassConstructionDecision } from "../ir-infer/contract.js";
import type { TirArgument, TirClassConstruction, TirClassConstructionStep, TirClassReceiver } from "../ir-tir/contract.js";
import { visitConstructionPlacements } from "../ir-tir/index.js";
import type { ArtifactBindings, BindingVector } from "../ir-types/contract.js";
import { admitTypePublicationStep, refuseTypeConstruction } from "../ir-types/index.js";
import type { ElaborateDeps } from "./contract.js";

export function inheritedFieldOf<State>(deps: ElaborateDeps<State>, source: DefId, base: TyId, field: DefId, origin: Origin, unit: UnitRequest):
  DefId | null | undefined | Extract<Result<never>, { readonly kind: "refused" }> {
  type Refusal = Extract<Result<never>, { readonly kind: "refused" }>;
  const admit = (work: number, records = 0): Refusal | null => {
    const stop = admitTypePublicationStep(deps.typeWork, work, records);
    return stop === null ? null : refuseTypeConstruction(deps.typeWork, stop, origin, unit);
  };
  const fetch = admit(1);
  if (fetch !== null) return fetch;
  const term = deps.typeOf(base);
  if (term.kind !== "declared" || term.facet !== "instance" || term.extent !== null) return undefined;
  const lookups = admit(3 + source.length + term.definition.length + field.length, 1);
  if (lookups !== null) return lookups;
  const own = deps.classDescriptionOf(source, "instance");
  const inherited = deps.classDescriptionOf(term.definition, "instance");
  if (own === null || inherited === null) return undefined;
  const selected = own.recipe.header(unit, { access: "read", read: field });
  if (selected.kind === "refused") return selected;
  if (selected.value?.kind !== "property") return undefined;
  const original = inherited.recipe.header(unit, selected.value.key);
  if (original.kind === "refused") return original;
  if (original.value === null) return admit(1);
  if (original.value.kind !== "property") return undefined;
  const read = admit(3);
  if (read !== null) return read;
  const origins = original.value.readOrigins;
  const prior = origins.length === 1 ? origins[0] : undefined;
  if (prior?.kind !== "declared") return undefined;
  const identity = prior.declaration;
  return admit(1 + identity.length) ?? identity;
}

export function prepareClassConstruction<State>(
  deps: ElaborateDeps<State>, decision: ClassConstructionDecision, enclosing: ArtifactBindings, receiver: TirClassReceiver,
  targetBindings: ArtifactBindings, arguments_: readonly TirArgument[], origin: Origin, unit: UnitRequest,
): Result<TirClassConstruction> {
  const admit = (work: number, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const entered = admit(1, 3);
  if (entered !== null) return refuseTypeConstruction(deps.typeWork, entered, origin, unit);
  const steps: TirClassConstructionStep[] = [];
  const target = decision.target.bindings;
  const bindingsOf = (bindings: BindingVector | null): ArtifactBindings => bindings === null ? enclosing
    : bindings === target ? targetBindings : { kind: "instantiated", bindings };
  const result = visitConstructionPlacements(decision, decision.execution.kind === "base-initialization" ? receiver.declaration : null, {
    nodeOf: deps.nodeOf,
    admit,
    field: (owner, node, initializer, root, bindings) => {
      const proof = admit(1 + owner.length + initializer.length, bindings === null || bindings === target ? 3 : 4);
      if (proof !== null) return proof;
      const checked = deps.bodyOf(initializer);
      if (checked?.owner !== owner || checked.body !== initializer || checked.root !== root) return false;
      steps.push({ kind: "initialize-field", declaration: { owner, node }, initializer: { body: initializer, bindings: bindingsOf(bindings) } });
      return null;
    },
    constructorBody: (owner, body, root, bindings) => {
      const proof = admit(1 + body.length, 3);
      if (proof !== null) return proof;
      const checked = deps.bodyOf(body);
      if (checked?.owner !== owner || checked.body !== body || checked.root !== root) return false;
      let provided = 0;
      for (let position = 0; position < arguments_.length; position += 1) {
        const row = admit(1);
        if (row !== null) return row;
        const argument = arguments_[position];
        if (argument === undefined || argument.parameter !== position) return false;
        if (argument.kind === "provided") {
          if (provided !== position) return false;
          provided += 1;
        }
      }
      steps.push({ kind: "invoke-constructor", execution: { instance: { body, bindings: bindingsOf(bindings) }, provided } });
      return null;
    },
  });
  if (result === false) return throwInvariant({ owner: "elaborate", query: null, origin,
    message: "A construction requires the actual checked ordered field initializers and executable constructor placement." });
  if (result !== null) return refuseTypeConstruction(deps.typeWork, result, origin, unit);
  return { kind: "ok", diagnostics: [], value: { decision, receiver, arguments: arguments_, steps } };
}
