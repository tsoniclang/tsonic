import type { Result } from "../diag/contract.js";
import { hostDiagnosticCode, resourceLimitDiagnostic } from "../diag/index.js";
import type { TyId } from "../ids/contract.js";
import type { ClassDispatchCorrespondence, ClassDispatchCorrespondenceInput, ClassDispatchSlot, RuleWork } from "../ir-infer/contract.js";
import type { MemberInventoryEntry, TypePublicationStop, TypeTransform } from "../ir-types/contract.js";
import { admitTypePublicationStep, compareAdmittedMemberKeys, projectSelectedSignature, refuseTypeConstruction, verifyBindings, viewTypes } from "../ir-types/index.js";
import type { RulesDeps } from "./contract.js";

type DispatchExpansionLimit = { readonly kind: "expansion-limit";
  readonly limit: Extract<TypeTransform<never>, { readonly kind: "resource-limit" }> };

export function correspondImplementation(deps: RulesDeps, input: ClassDispatchCorrespondenceInput, work: RuleWork): Result<ClassDispatchCorrespondence> {
  const origin = input.context.origin;
  const limit = (stop: TypePublicationStop) => refuseTypeConstruction(work.typeWork, stop, origin, work.unit);
  const admit = (count = 1, records = 0) => admitTypePublicationStep(work.typeWork, count, records);
  const start = admit();
  if (start !== null) return limit(start);
  const { reached, advertised, implementation, relation, role } = input;
  const refuse = (): Result<never> => {
    const code = hostDiagnosticCode("TSONIC_NO_APPLICABLE_NATIVE_CANDIDATE");
    return { kind: "refused", diagnostics: [{
      code: { kind: "host", name: code, rendered: code }, severity: "error", site: { kind: "source", origin },
      source: "rules", evidence: [], message: `The reached class ${role} does not implement the selected native slot.`,
      arguments: [], related: [], fix: null,
    }] };
  };
  if (implementation.inventory.receiver !== reached) return refuse();
  const heritage = relation.heritage;
  const table = viewTypes(deps.types);
  const instance = (id: TyId) => {
    const type = table.terms[id];
    return type?.kind === "declared" && type.facet === "instance" && type.extent === null ? type : null;
  };
  let current = reached;
  let seenAdvertisedReceiver = false;
  let implementationOwner = false;
  let seenAdvertisedOwner = false;
  let implementsInterface = false;
  for (let position = 0; ; position += 1) {
    const row = admit();
    if (row !== null) return limit(row);
    const selected = instance(current);
    if (selected === null) return refuse();
    implementationOwner ||= (relation.kind === "interface" || !seenAdvertisedReceiver) && current === implementation.declaringInstance;
    seenAdvertisedReceiver ||= current === advertised.inventory.receiver;
    seenAdvertisedOwner ||= seenAdvertisedReceiver && current === advertised.declaringInstance;
    if (relation.kind === "interface" && current === relation.selection.instance) {
      const selectedInterface = relation.selection;
      const paid = admit(4 + selected.definition.length + selectedInterface.declaration.owner.length);
      if (paid !== null) return limit(paid);
      implementsInterface = selectedInterface.declaration.owner === selected.definition
        && selectedInterface.destination === advertised.inventory.receiver;
    }
    if (position === heritage.length) break;
    const next = heritage[position];
    if (next === undefined || next.instance !== current || next.base === current) return refuse();
    const owner = admit(next.declaration.owner.length + selected.definition.length);
    if (owner !== null) return limit(owner);
    if (next.declaration.owner !== selected.definition) return refuse();
    current = next.base;
  }
  if (relation.kind === "interface") {
    if (!implementsInterface || !implementationOwner || advertised.endpoint.role !== "api-signature"
      || advertised.endpoint.body !== null || deps.selectedNativeFacts.interfaceReferenceView !== "preserve-reference") return refuse();
  } else if (!seenAdvertisedReceiver || !seenAdvertisedOwner
    || !implementationOwner && implementation.declaringInstance !== advertised.declaringInstance) return refuse();

  const slot = (ready: ClassDispatchSlot): MemberInventoryEntry | TypePublicationStop | DispatchExpansionLimit | null => {
    const paid = admit(2);
    if (paid !== null) return paid;
    const { inventory, member, declaringInstance, endpoint, placement } = ready;
    if (inventory.completeness.kind !== "complete" || !Number.isSafeInteger(member) || member < 0 || Object.is(member, -0))
      return null;
    const selected = inventory.members[member];
    const owner = instance(declaringInstance);
    const original = table.signatures[endpoint.signature];
    const { request, signature } = placement;
    if (selected?.kind !== (role === "method" ? "method" : "accessor") || selected.optional || owner === null
      || request?.definition !== endpoint.declaration || request.endpoint !== endpoint.role || request.bindings.kind !== "instantiated"
      || !Number.isSafeInteger(request.ordinal) || request.ordinal < 0 || Object.is(request.ordinal, -0)
      || original === undefined || original.kind !== "call" || original.declaration !== endpoint.declaration
      || signature.kind !== "call" || signature.declaration !== endpoint.declaration || table.signatures[signature.id] !== signature)
      return null;
    let found = false;
    const origins = role === "setter" ? selected.writeOrigins : selected.readOrigins;
    for (let position = 0; position < origins.length; position += 1) {
      const read = admit();
      if (read !== null) return read;
      const occurrence = origins[position];
      if (occurrence?.kind !== "declared") continue;
      const key = admit(occurrence.declaration.length + endpoint.declaration.length);
      if (key !== null) return key;
      if (occurrence.declaration === endpoint.declaration) { found = true; break; }
    }
    if (!found) return null;
    if (role !== "method") {
      const correspondence = admit();
      if (correspondence !== null) return correspondence;
      const arms = inventory.accessors;
      let corresponding = false;
      for (let position = 0; position < arms.length; position += 1) {
        const read = admit();
        if (read !== null) return read;
        const row = arms[position];
        if (row === undefined) return null;
        const occurrence = row.origin;
        if (occurrence.kind !== "declared") continue;
        const name = row[role];
        if (name === null) continue;
        const identity = admit(occurrence.declaration.length + name.length + 2 * endpoint.declaration.length);
        if (identity !== null) return identity;
        if (occurrence.declaration === endpoint.declaration && name === endpoint.declaration) {
          corresponding = true;
          break;
        }
      }
      if (!corresponding) return null;
    }
    const bindings = request.bindings.bindings;
    if (bindings.classBindings.length !== owner.arguments.length) return null;
    for (let position = 0; position < owner.arguments.length; position += 1) {
      const read = admit(2);
      if (read !== null) return read;
      const binding = bindings.classBindings[position];
      if (binding?.kind !== "bound" || binding.type !== owner.arguments[position]) return null;
    }
    for (let position = 0; position < bindings.capturedBindings.length; position += 1) {
      const read = admit();
      if (read !== null) return read;
      if (bindings.capturedBindings[position]?.kind !== "bound") return null;
    }
    for (let position = 0; position + 1 < bindings.selfBindings.length; position += 1) {
      const read = admit();
      if (read !== null) return read;
      if (bindings.selfBindings[position]?.kind !== "bound") return null;
    }
    const selfRead = admit();
    if (selfRead !== null) return selfRead;
    const self = bindings.selfBindings.at(-1);
    if (self?.kind !== "bound" || self.owner !== owner.definition || self.type !== declaringInstance) return null;
    const reserve = admit(1, 2);
    if (reserve !== null) return reserve;
    const complete = verifyBindings([{ vector: bindings, scope: ready.scope }], table.terms.length, admit);
    if (complete.kind === "resource-stop") return complete.stop;
    if (complete.violations.length !== 0) return null;
    const project = (count: number, records: number): { readonly kind: "refused"; readonly stop: TypePublicationStop } | null => {
      const stopped = admit(count, records);
      return stopped === null ? null : { kind: "refused", stop: stopped };
    };
    const exact = projectSelectedSignature(deps.types, original.id, bindings, deps.typeExpansion,
      { work: count => project(count, 0), retain: count => project(0, count) });
    if (exact.kind === "refused") return exact.stop;
    if (exact.kind === "resource-limit") return { kind: "expansion-limit", limit: exact };
    return exact.value === signature.id ? selected : null;
  };

  const advertisedSlot = slot(advertised);
  if (advertisedSlot === null) return refuse();
  if ("dimension" in advertisedSlot) return limit(advertisedSlot);
  const expansion = (stopped: DispatchExpansionLimit): Result<never> =>
    ({ kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "rules", limit: `type expansion ${stopped.limit.dimension}`,
      maximum: stopped.limit.maximum, site: { kind: "source", origin }, unit: { request: work.unit, position: { kind: "result" } } })] });
  if (advertisedSlot.kind === "expansion-limit") return expansion(advertisedSlot);
  const implementationSlot = implementation === advertised ? advertisedSlot : slot(implementation);
  if (implementationSlot === null) return refuse();
  if ("dimension" in implementationSlot) return limit(implementationSlot);
  if (implementationSlot.kind === "expansion-limit") return expansion(implementationSlot);
  let stopped: TypePublicationStop | null = null;
  const sameSlot = compareAdmittedMemberKeys(advertisedSlot.key, implementationSlot.key,
    count => (stopped ??= admit(count)) === null);
  if (stopped !== null) return limit(stopped);
  const expected = advertised.placement.signature;
  const actual = implementation.placement.signature;
  const { endpoint, placement } = implementation;
  if (sameSlot !== 0 || endpoint.role !== "api-body" || endpoint.body === null || placement.request === null
    || expected.result !== actual.result || expected.parameters.length !== actual.parameters.length)
    return refuse();
  for (let position = 0; position < expected.parameters.length; position += 1) {
    const formal = admit(2);
    if (formal !== null) return limit(formal);
    const source = expected.parameters[position];
    const target = actual.parameters[position];
    if (source === undefined || target === undefined || source.type !== target.type || source.passing !== target.passing
      || source.kind !== target.kind || source.acceptsOmission !== target.acceptsOmission)
      return refuse();
  }
  const result = admit(1, 2);
  return result === null ? { kind: "ok", diagnostics: [], value: {
    reached, advertised: advertised.placement, implementation: placement,
    body: { body: endpoint.body, bindings: placement.request.bindings },
  } } : limit(result);
}
