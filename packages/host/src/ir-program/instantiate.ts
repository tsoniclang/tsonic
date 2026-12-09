import type { ArtifactBindings, TypeExpansionLimits, TypeInterner, TypeTransform } from "../ir-types/contract.js";
import type { SpecializeTir, TirSpecializationMembers, TirSpecializationStop } from "./contract.js";
import { requirePresent, throwInvariant } from "../diag/index.js";
import type { InvariantFailure } from "../diag/contract.js";
import { readSignature, substitute, substituteSignature } from "../ir-types/index.js";
import type { InstantiationAllocationStop, InstantiationMeter, InstantiationStop } from "./work.js";
import type { TypeReferenceRewrite } from "./canonical-types.js";
import type { SyntaxCopyResult } from "../ir-hir/contract.js";
import type { TirBody } from "../ir-tir/contract.js";
import { createBindingLookup, createProjectionInventory, drainProjectionInventory, inventoryRecord } from "./program-values.js";
import { chargeInstantiationWork, ProgramWork } from "./work.js";
import type { ProjectionInventory, SpecializationReplay } from "./program-values.js";
import { programTypeWork } from "./specialization-work.js";
import { inventoryTirBody } from "./instantiate-tir.js";
import type { ArtifactPlacement } from "./instantiate-tir.js";
import { inventoryBodySyntax } from "./instantiate-syntax.js";
import type { SpecializationDefaults } from "./instantiate-syntax.js";
import { rewriteBodySyntax } from "./canonical-syntax.js";
import { typedSyntaxPhaseCopy } from "./canonical-phase.js";
import { finishSpecializedMembers, prepareSpecializedMembers } from "./member-image.js";

type SpecializationProjection = SpecializationReplay & {
  readonly defaults: SpecializationDefaults;
  readonly members: TirSpecializationMembers | null;
  selectedMembers: TirSpecializationMembers | null;
};

function prepareBody(scan: ProjectionInventory, template: TirBody, bindings: ArtifactBindings, placement: ArtifactPlacement,
  replay: SpecializationProjection): { readonly kind: "complete"; readonly project: (rewrite: TypeReferenceRewrite) =>
    SyntaxCopyResult<TirBody, InstantiationStop> } | InstantiationStop {
  const environment = inventoryRecord(scan, 2);
  if (environment !== null) return environment;
  const body = inventoryTirBody(scan, template);
  if (body.kind !== "complete") return body;
  const prepared = body.value;
  const syntax = inventoryBodySyntax(scan, prepared.roots, typedSyntaxPhaseCopy(scan, "Instantiation.root", bindings), replay.defaults);
  if (syntax.kind !== "complete") return syntax;
  return {
    kind: "complete",
    project: rewrite => {
      const selected = rewriteBodySyntax(rewrite, prepared.roots, syntax.value);
      return selected.kind === "refused" ? selected : { kind: "copied",
        value: prepared.project(rewrite, selected.value.root, selected.value.params, bindings, placement) };
    },
  };
}

function expansionStop<Value>(result: TypeTransform<Value> & { readonly kind: "resource-limit" }): Extract<TirSpecializationStop, { readonly kind: "resource-limit" }> {
  switch (result.dimension) {
    case "depth": return { kind: "resource-limit", dimension: "type-depth", maximum: result.maximum };
    case "visits": return { kind: "resource-limit", dimension: "type-visits", maximum: result.maximum };
    case "union-members":
    case "intersection-members": return { kind: "resource-limit", dimension: result.dimension, maximum: result.maximum };
  }
}

const missingSubstitutionImage: InvariantFailure = ({
  owner: "ir-program", query: null, origin: null,
  message: "Artifact type/signature reference was not inventoried",
});

function transformed<Identity>(values: ReadonlyMap<Identity, Identity>, identity: Identity): Identity {
  return requirePresent(values.get(identity), missingSubstitutionImage);
}

function substituteReferences<Identity extends number>(
  meter: InstantiationMeter, roots: ReadonlySet<Identity>,
  apply: (roots: readonly Identity[]) => TypeTransform<readonly Identity[]> | InstantiationAllocationStop,
): { readonly kind: "complete"; readonly values: ReadonlyMap<Identity, Identity> }
  | TirSpecializationStop {
  const requested: Identity[] = [];
  for (const root of roots) {
    const work = chargeInstantiationWork(meter);
    if (work !== null) return work;
    requested.push(root);
  }
  const result = apply(requested);
  if (result.kind === "refused") return result;
  if (result.kind === "resource-limit") {
    switch (result.dimension) {
      case "depth": case "visits": case "union-members": case "intersection-members": return expansionStop(result);
      default: return result;
    }
  }
  const values = new Map<Identity, Identity>();
  for (const [position, root] of requested.entries()) values.set(root, requirePresent(result.value[position], missingSubstitutionImage));
  return { kind: "complete", values };
}

function projectBody(meter: InstantiationMeter, interner: TypeInterner, template: TirBody,
  instance: Extract<ArtifactBindings, { readonly kind: "instantiated" }>, placement: ArtifactPlacement, replay: SpecializationProjection):
  { readonly kind: "complete"; readonly value: TirBody } | TirSpecializationStop {
  const bindings = instance.bindings;
  const typeWork = programTypeWork(meter);
  const lookup = createBindingLookup(meter, bindings);
  if (lookup.kind !== "complete") return lookup;
  const scan = createProjectionInventory(meter, lookup.lookup, () => {
    throw new TypeError("Inline cycle in instantiation TypeComponent");
  }, replay);
  const projection = prepareBody(scan, template, instance, placement, replay);
  if (projection.kind !== "complete") return projection;
  const members = replay.members === null ? null : prepareSpecializedMembers(scan, replay.members);
  if (members?.kind === "refused") return members.stop;
  const inventoryStop = drainProjectionInventory(scan);
  if (inventoryStop !== null) return inventoryStop;
  const expansion: TypeExpansionLimits = meter.limits.typeExpansion;
  const types = substituteReferences(meter, scan.types, roots => substitute(interner, roots, bindings, expansion, typeWork));
  if (types.kind !== "complete") return types;
  const signatures = substituteReferences(meter, scan.signatures, roots => substituteSignature(interner, roots, bindings, expansion, "lexical", typeWork));
  if (signatures.kind !== "complete") return signatures;
  const rewrite: TypeReferenceRewrite = {
    type: value => transformed(types.values, value),
    signature: value => transformed(signatures.values, value),
  };
  for (const settle of replay.pending) {
    const step = chargeInstantiationWork(meter);
    if (step !== null) return step;
    const stopped = settle(rewrite);
    if (stopped !== null) return stopped;
  }
  const projected = projection.project(rewrite);
  if (projected.kind === "refused") return projected.stop;
  if (members !== null) {
    const ready = finishSpecializedMembers(scan, members.value, rewrite);
    if (ready.kind === "refused") return ready.stop;
    replay.selectedMembers = ready.value;
  }
  return { kind: "complete", value: projected.value };
}

const wrongSpecialization: InvariantFailure = { owner: "ir-program", query: null, origin: null,
  message: "A selected Typed projection needs its actual substitution-ready template and placed signature." };

export const specializeTir: SpecializeTir = (template, instance, placement, types, resources, evidence) => {
  const meter = ProgramWork.state(resources);
  const initial = chargeInstantiationWork(meter);
  if (initial !== null) return initial;
  if (typeof evidence?.replay !== "function" || typeof evidence.embedding !== "function" || typeof evidence.checkedDefaultOf !== "function"
    || !("members" in evidence))
    return throwInvariant(wrongSpecialization);
  const original = placement.template;
  if (instance.body !== template.body || instance.bindings.kind !== "instantiated" || template.bindings.kind !== "parametric"
    || template.dependence !== "parametric" || original.signature.id !== template.signature
    || readSignature(types, template.signature) !== original.signature)
    return throwInvariant(wrongSpecialization);
  let artifactPlacement: ArtifactPlacement;
  if (placement.kind === "execution") {
    const owner = original.signature.owner;
    if (original.request !== null || original.signature.declaration !== null || owner?.kind !== "body"
      || owner.value.body !== template.body || owner.value.node !== template.root.id)
      return throwInvariant(wrongSpecialization);
    artifactPlacement = { kind: "structural" };
  } else {
    const selected = placement.selected;
    if (original.request === null || original.request.definition !== template.owner || original.request.bindings.kind !== "parametric"
      || original.signature.declaration !== template.owner || selected.request?.bindings !== instance.bindings
      || selected.request.definition !== template.owner || selected.request.endpoint !== original.request.endpoint
      || selected.request.ordinal !== original.request.ordinal || selected.signature.declaration !== template.owner
      || readSignature(types, selected.signature.id) !== selected.signature)
      return throwInvariant(wrongSpecialization);
    artifactPlacement = { kind: "selected", signature: selected.signature.id };
  }
  const defaults: SpecializationDefaults = { checkedRootOf: evidence.checkedDefaultOf, owners: null };
  const replay: SpecializationProjection = { body: instance.body, candidate: evidence.replay, embedding: evidence.embedding, pending: [], defaults,
    members: evidence.members, selectedMembers: null };
  const projected = projectBody(meter, types, template, instance.bindings, artifactPlacement, replay);
  if (projected.kind !== "complete") return projected;
  return { kind: "complete", value: projected.value, defaults: defaults.owners ?? [], members: replay.selectedMembers };
};
