import type { DefId, KeyData, TyId } from "../ids/contract.js";
import { encodeKey } from "../ids/index.js";
import type { ArtifactBindings, BindingVector, BodyInstance, ConstantReference, Execution, ReachedClass, SelfBinding, TypeBinding } from "./data.js";
import type { DeclaredExecution, MemberTypeRequestData, ReadBindingVectorKey, RigidBindings, SignatureRequest, TypeTableAdmissionStop } from "./contract.js";
import type { IndexInventoryEntry, MemberKey, MemberOrigin, MemberStorageSelection } from "./data.js";
import type { IsNominalInstance, SameNominalInstanceOwner, VisitNominalInstanceDeclarations } from "./contract.js";
export { tyId as typeIdentifier, sigId as signatureIdentifier } from "../ids/index.js";

export const isNominalInstance: IsNominalInstance = term =>
  term.kind === "merged-interface" || term.kind === "declared" && term.facet === "instance" && term.extent === null;

export const visitNominalInstanceDeclarations: VisitNominalInstanceDeclarations = (term, admit, visit) => {
  const header = admit(1);
  if (header !== null) return header;
  if (term?.kind === "declared" && term.facet === "instance" && term.extent === null) {
    const paid = admit(1 + term.definition.length);
    return paid ?? visit(term.definition);
  }
  if (term?.kind !== "merged-interface" || term.definitions.length < 2) return false;
  for (let position = 0; position < term.definitions.length; position += 1) {
    const row = admit(1);
    if (row !== null) return row;
    const owner = term.definitions[position];
    if (owner === undefined) return false;
    const identity = admit(owner.length);
    if (identity !== null) return identity;
    const checked = visit(owner);
    if (checked !== true) return checked;
  }
  return true;
};

export const sameNominalInstanceOwner: SameNominalInstanceOwner = (left, right, admit) => {
  const header = admit(2);
  if (header !== null) return header;
  if (left?.kind === "declared" && left.facet === "instance" && left.extent === null
    && right.kind === "declared" && right.facet === "instance" && right.extent === null) {
    const paid = admit(left.definition.length + right.definition.length);
    return paid ?? (left.definition === right.definition);
  }
  if (left?.kind !== "merged-interface" || right.kind !== "merged-interface"
    || left.definitions.length !== right.definitions.length || left.definitions.length < 2) return false;
  for (let position = 0; position < left.definitions.length; position += 1) {
    const paid = admit(2);
    if (paid !== null) return paid;
    const first = left.definitions[position], second = right.definitions[position];
    if (first === undefined || second === undefined) return false;
    const identity = admit(first.length + second.length);
    if (identity !== null) return identity;
    if (first !== second) return false;
  }
  return true;
};

type BindingRow = readonly ["rigid", DefId] | readonly ["bound", DefId, TyId] | null;
export type BindingReader = (family: keyof BindingVector, row: BindingRow) => void;

function typeBindingData(binding: TypeBinding | undefined): BindingRow {
  if (binding === undefined) return null;
  const { kind, parameter } = binding;
  return kind === "rigid" ? [kind, parameter] : [kind, parameter, binding.type];
}

function selfBindingData(binding: SelfBinding | undefined): BindingRow {
  if (binding === undefined) return null;
  const { kind, owner } = binding;
  return kind === "rigid" ? [kind, owner] : [kind, owner, binding.type];
}

function readBindingFamily<Row, Stop extends TypeTableAdmissionStop>(rows: readonly Row[], project: (row: Row | undefined) => BindingRow,
  family: keyof BindingVector, admitRow: () => Stop | null, read: BindingReader): Stop | null {
  for (let position = 0; position < rows.length; position += 1) {
    const stop = admitRow();
    if (stop !== null) return stop;
    read(family, project(rows[position]));
  }
  return null;
}

export function readBindingRows<Stop extends TypeTableAdmissionStop>(vector: BindingVector, admitRow: () => Stop | null,
  read: BindingReader): Stop | null {
  return readBindingFamily(vector.classBindings, typeBindingData, "classBindings", admitRow, read) ??
    readBindingFamily(vector.methodBindings, typeBindingData, "methodBindings", admitRow, read) ??
    readBindingFamily(vector.capturedBindings, typeBindingData, "capturedBindings", admitRow, read) ??
    readBindingFamily(vector.selfBindings, selfBindingData, "selfBindings", admitRow, read);
}

function projectBindingVector<Stop extends TypeTableAdmissionStop>(vector: BindingVector, admitRow: () => Stop | null,
  read: BindingReader | null): readonly BindingRow[][] | Stop {
  const classBindings: BindingRow[] = [], methodBindings: BindingRow[] = [], capturedBindings: BindingRow[] = [], selfBindings: BindingRow[] = [];
  const rows = { classBindings, methodBindings, capturedBindings, selfBindings };
  const stop = readBindingRows(vector, admitRow, (family, row) => {
    read?.(family, row);
    rows[family].push(row);
  });
  return stop ?? [classBindings, methodBindings, capturedBindings, selfBindings];
}

export const bindingVectorData = (vector: BindingVector): KeyData => projectBindingVector<never>(vector, () => null, null);

export function readBindingKey<Stop extends TypeTableAdmissionStop>(vector: BindingVector, admitRow: () => Stop | null,
  read: BindingReader | null): { readonly kind: "complete"; readonly key: string } | Stop {
  const result = projectBindingVector(vector, admitRow, read);
  return "kind" in result ? result : { kind: "complete", key: encodeKey(result) };
}

export const readBindingVectorKey: ReadBindingVectorKey = (vector, admitRow) => readBindingKey(vector, admitRow, null);

export const artifactBindingsData = (bindings: ArtifactBindings): KeyData =>
  bindings.kind === "parametric" ? [bindings.kind] : [bindings.kind, bindingVectorData(bindings.bindings)];

export const bindingVectorKeyOf = (vector: BindingVector): string => encodeKey(bindingVectorData(vector));

export const artifactBindingsKeyOf = (bindings: ArtifactBindings): string => encodeKey(artifactBindingsData(bindings));

export const rigidBindings: RigidBindings = scope => ({
  classBindings: scope.classParameters.map(parameter => ({ kind: "rigid", parameter })),
  methodBindings: scope.methodParameters.map(parameter => ({ kind: "rigid", parameter })),
  capturedBindings: scope.capturedParameters.map(parameter => ({ kind: "rigid", parameter })),
  selfBindings: scope.selfOwners.map(owner => ({ kind: "rigid", owner })),
});

export const signatureRequestData = (request: SignatureRequest): readonly KeyData[] =>
  [request.definition, request.endpoint, request.ordinal, artifactBindingsData(request.bindings)];

export const signatureRequestKeyOf = (request: SignatureRequest): string => encodeKey(signatureRequestData(request));

export const memberTypeRequestData: MemberTypeRequestData = request => {
  const { receiver, member, access } = request;
  if (access !== "read" && access !== "write" && access !== "read-write")
    throw new TypeError("ir-types: a member type request requires its exact access.");
  if (typeof member === "number") return [receiver, member, access];
  if (member.kind !== "checked-selection")
    throw new TypeError("ir-types: a member type request requires its exact qualified selector.");
  return [receiver, member.kind, member.occurrence.body, member.occurrence.node,
    member.receiver.body, member.receiver.node, member.declaration, access];
};

const instanceData = (instance: BodyInstance): KeyData => [instance.body, artifactBindingsData(instance.bindings)];

export const instanceKeyOf = (instance: BodyInstance): string => encodeKey(instanceData(instance));
export const constantReferenceKeyOf = (reference: ConstantReference): string => reference.context === "enum-member"
  ? encodeKey([reference.context, reference.member, artifactBindingsData(reference.bindings)])
  : encodeKey([instanceData(reference.initializer), reference.context]);

export const sameInstanceAs = (left: BodyInstance, right: BodyInstance): boolean => instanceKeyOf(left) === instanceKeyOf(right);

const reachedClassData = (reached: ReachedClass): KeyData => [reached.type, bindingVectorData(reached.bindings)];

export const executionKeyOf = (execution: Execution): string => {
  const { instance, provided, environment } = execution;
  return encodeKey(environment === undefined ? ["execution", instanceData(instance), provided]
    : ["class-execution", instanceData(instance), provided,
      environment.receiver === null ? null : reachedClassData(environment.receiver),
      environment.formals.map(row => [row.formal, row.kind, row.kind === "class" ? reachedClassData(row.reached)
        : [instanceData(row.reached.instance), row.reached.signature, row.reached.receiver === null ? null : reachedClassData(row.reached.receiver)]])]);
};

export const declaredExecutionKeyOf = (execution: DeclaredExecution): string => {
  return encodeKey(["declared-execution", ...signatureRequestData(execution.request), execution.provided]);
};

function memberKeyData(key: MemberKey): KeyData {
  switch (key.kind) {
    case "text": return [key.kind, key.value];
    case "number": return [key.kind, key.value.numerator, key.value.denominator, key.value.negativeZero];
    case "symbol": return [key.kind, key.declaration];
    case "private": return [key.kind, key.owner, key.name];
  }
}

function memberOriginData(origin: MemberOrigin): KeyData {
  switch (origin.kind) {
    case "declared": return [origin.kind, origin.declaration];
    case "class-prototype": return [origin.kind, origin.owner];
    case "intrinsic": return [origin.kind, origin.symbol];
    case "source-member": return [origin.kind, origin.occurrence.body, origin.occurrence.node];
    case "spread": case "mapped": return [origin.kind, origin.owner.kind,
      origin.owner.kind === "body" ? origin.owner.value.body : origin.owner.value.owner,
      origin.owner.value.node, memberKeyData(origin.key)];
  }
}

export function memberStorageData(member: MemberStorageSelection): KeyData {
  return [memberKeyData(member.key), Array.from(member.origins, origin => origin === undefined ? null : memberOriginData(origin)),
    Array.from(member.selectedDeclarations, declaration => declaration === undefined ? null : declaration),
    member.primary, bindingVectorData(member.bindings)];
}

export function required<Key, Value>(values: ReadonlyMap<Key, Value>, key: Key): Value {
  const value = values.get(key);
  if (value === undefined) throw new Error("Canonical publication requires a complete arena reference.");
  return value;
}

export function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function compareIndexSignatures(left: IndexInventoryEntry, right: IndexInventoryEntry): number {
  const first = left.origin;
  const second = right.origin;
  return compareText(first.kind, second.kind)
    || compareText(first.kind === "body" ? first.value.body : first.value.owner,
      second.kind === "body" ? second.value.body : second.value.owner)
    || first.value.node - second.value.node || left.key - right.key;
}
