import type { NodeId, NodeRef, SigId, TyId } from "../ids/contract.js";
import type { AppliedAccessorSelection, ReadyMemberSelection } from "../ir-infer/contract.js";
import type { BindingVector, MemberInventory } from "../ir-types/contract.js";
import { compareIndexSignatures } from "../ir-types/index.js";
import { chargeWork } from "../dataflow/index.js";
import type { TypeReferenceRewrite } from "./canonical-types.js";
import type { TirSpecializationMembers } from "./contract.js";
import { prepareAccessorEvidence } from "./instantiate-phase.js";
import type { PhaseProject } from "./instantiate-phase.js";
import type { ProjectionInventory, ProjectionResult } from "./program-values.js";
import type { InstantiationStop } from "./work.js";
import {
  copiedProjection, inventoryFields, inventoryRecord, inventorySignature, inventoryType, orderProjection, prepareBindingsProjection,
  projectRead, projectRecord, projectRows,
} from "./program-values.js";

type IndexRow = { -readonly [Field in keyof MemberInventory["indexes"][number]]: MemberInventory["indexes"][number][Field] };
type ConstructorRow = { -readonly [Field in keyof MemberInventory["constructors"][number]]: MemberInventory["constructors"][number][Field] };
type OwnedMemberInventory = Pick<MemberInventory, "members" | "accessors" | "completeness"> & {
  receiver: TyId;
  indexes: IndexRow[];
  calls: SigId[];
  constructs: SigId[];
  constructors: ConstructorRow[];
};

type ReferencePhase =
  | { readonly kind: "collect" }
  | { readonly kind: "remap"; readonly image: TypeReferenceRewrite };

function orderIndexes(scan: ProjectionInventory, values: IndexRow[]): ProjectionResult<IndexRow[]> {
  return orderProjection(scan, values, (left, right) => {
    const owner = left.origin.kind === "body" ? left.origin.value.body : left.origin.value.owner;
    const other = right.origin.kind === "body" ? right.origin.value.body : right.origin.value.owner;
    const stop = chargeWork(scan.meter.account, owner.length + other.length);
    return stop === null ? copiedProjection(compareIndexSignatures(left, right)) : { kind: "refused", stop };
  });
}

function orderSignatures(scan: ProjectionInventory, values: SigId[]): ProjectionResult<SigId[]> {
  return orderProjection(scan, values, (left, right) => copiedProjection(left - right));
}

function orderConstructors(scan: ProjectionInventory, values: ConstructorRow[]): ProjectionResult<ConstructorRow[]> {
  return orderProjection(scan, values, (left, right) => copiedProjection(left.signature - right.signature));
}

function copyMemberInventory(scan: ProjectionInventory, value: MemberInventory, phase: ReferencePhase): ProjectionResult<OwnedMemberInventory> {
  const ready = <Value>(rows: ProjectionResult<Value[]>, order: (scan: ProjectionInventory, values: Value[]) => ProjectionResult<Value[]>):
    ProjectionResult<Value[]> => rows.kind === "refused" || phase.kind === "collect" ? rows : order(scan, rows.value);
  const type = (value: TyId): ProjectionResult<TyId> => {
    if (phase.kind === "remap") return copiedProjection(phase.image.type(value));
    const stop = inventoryType(scan, value);
    return stop === null ? copiedProjection(value) : { kind: "refused", stop };
  };
  const signature = (value: SigId): ProjectionResult<SigId> => {
    if (phase.kind === "remap") return copiedProjection(phase.image.signature(value));
    const stop = inventorySignature(scan, value);
    return stop === null ? copiedProjection(value) : { kind: "refused", stop };
  };
  return projectRecord(scan, 8, () => {
    const indexes = ready(projectRows(scan, value.indexes, read => projectRecord(scan, 3, () => {
      const { origin, readonly, key } = read();
      const selected = type(key);
      return selected.kind === "refused" ? selected : copiedProjection({ origin, readonly, key: selected.value });
    })), orderIndexes);
    if (indexes.kind === "refused") return indexes;
    const signatures = (source: MemberInventory["calls"]) =>
      ready(projectRows(scan, source, read => projectRead(scan, () => signature(read()))), orderSignatures);
    const calls = signatures(value.calls);
    if (calls.kind === "refused") return calls;
    const constructs = signatures(value.constructs);
    if (constructs.kind === "refused") return constructs;
    const constructors = ready(projectRows(scan, value.constructors, read => projectRecord(scan, 3, () => {
      const { signature: source, declaration, body } = read();
      const selected = signature(source);
      return selected.kind === "refused" ? selected : copiedProjection({ signature: selected.value, declaration, body });
    })), orderConstructors);
    if (constructors.kind === "refused") return constructors;
    const { members, accessors, completeness } = value;
    const receiver = type(value.receiver);
    if (receiver.kind === "refused") return receiver;
    return copiedProjection({ receiver: receiver.value, members, accessors, completeness, indexes: indexes.value,
      calls: calls.value, constructs: constructs.value, constructors: constructors.value });
  });
}

function orderInventory(scan: ProjectionInventory, value: OwnedMemberInventory): InstantiationStop | null {
  const indexes = orderIndexes(scan, value.indexes);
  if (indexes.kind === "refused") return indexes.stop;
  value.indexes = indexes.value;
  const calls = orderSignatures(scan, value.calls);
  if (calls.kind === "refused") return calls.stop;
  value.calls = calls.value;
  const constructs = orderSignatures(scan, value.constructs);
  if (constructs.kind === "refused") return constructs.stop;
  value.constructs = constructs.value;
  const constructors = orderConstructors(scan, value.constructors);
  if (constructors.kind === "refused") return constructors.stop;
  value.constructors = constructors.value;
  return null;
}

export function projectMemberInventory(scan: ProjectionInventory, image: TypeReferenceRewrite, value: MemberInventory): ProjectionResult<MemberInventory> {
  return copyMemberInventory(scan, value, { kind: "remap", image });
}

type PreparedMember = { readonly occurrence: NodeRef } & (
  | { readonly kind: "accessors"; readonly inventory: OwnedMemberInventory | null; readonly accessors: PhaseProject<AppliedAccessorSelection> }
  | { readonly kind: "inherited-field"; readonly inventory: OwnedMemberInventory; readonly inheritedField: PhaseProject<BindingVector> });

type OwnedReadyMember = { readonly occurrence: NodeRef } & (
  | { readonly inventory: OwnedMemberInventory; readonly accessors?: never; readonly inheritedField?: never }
  | { readonly inventory: OwnedMemberInventory | null; readonly accessors: AppliedAccessorSelection; readonly inheritedField?: never }
  | { readonly inventory: OwnedMemberInventory; readonly accessors?: never; readonly inheritedField: BindingVector });
type Inventories = Map<NodeId, PreparedMember | OwnedReadyMember>;

export function prepareSpecializedMembers(scan: ProjectionInventory, values: TirSpecializationMembers): ProjectionResult<Inventories> {
  return projectRecord(scan, 1, () => {
    const owned: Inventories = new Map();
    const entries = values.entries();
    const size = values.size;
    for (let position = 0; position < size; position += 1) {
      const item = projectRecord(scan, 0, () => {
        const entry = entries.next();
        if (entry.done) throw new TypeError("Specialization needs its actual member evidence rows.");
        const [node, row] = entry.value;
        if (owned.has(node)) throw new TypeError("Specialization needs distinct member evidence rows.");
        const received = row.inventory;
        const inventory = received === null ? copiedProjection(null) : copyMemberInventory(scan, received, { kind: "collect" });
        if (inventory.kind === "refused") return inventory;
        const original = row.accessors;
        const inherited = row.inheritedField;
        if (original !== undefined) {
          const accessors = prepareAccessorEvidence(scan, original);
          if (accessors.kind === "refused") return accessors;
          owned.set(node, { kind: "accessors", occurrence: row.occurrence, inventory: inventory.value, accessors: accessors.value });
        } else if (inventory.value === null) {
          throw new TypeError("A specialized member without a receiver inventory must retain its accessor evidence.");
        } else if (inherited !== undefined) {
          const field = prepareBindingsProjection(scan, inherited);
          if (field.kind === "refused") return field;
          owned.set(node, { kind: "inherited-field", occurrence: row.occurrence, inventory: inventory.value, inheritedField: field.value });
        } else owned.set(node, { occurrence: row.occurrence, inventory: inventory.value });
        return inventory;
      });
      if (item.kind === "refused") return item;
    }
    return copiedProjection(owned);
  });
}

export function finishSpecializedMembers(scan: ProjectionInventory, values: Inventories, image: TypeReferenceRewrite):
  ProjectionResult<TirSpecializationMembers> {
  for (const [node, row] of values) {
    const value = row.inventory;
    if (value !== null) {
      const work = inventoryFields(scan, 1 + value.indexes.length + value.calls.length + value.constructs.length + value.constructors.length);
      if (work !== null) return { kind: "refused", stop: work };
      value.receiver = image.type(value.receiver);
      for (const row of value.indexes) row.key = image.type(row.key);
      for (const [position, signature] of value.calls.entries()) value.calls[position] = image.signature(signature);
      for (const [position, signature] of value.constructs.entries()) value.constructs[position] = image.signature(signature);
      for (const row of value.constructors) row.signature = image.signature(row.signature);
      const stop = orderInventory(scan, value);
      if (stop !== null) return { kind: "refused", stop };
    }
    if ("kind" in row) {
      const retain = inventoryRecord(scan, 1);
      if (retain !== null) return { kind: "refused", stop: retain };
      values.set(node, row.kind === "accessors" ? { occurrence: row.occurrence, inventory: value, accessors: row.accessors(image) }
        : { occurrence: row.occurrence, inventory: row.inventory, inheritedField: row.inheritedField(image) });
    }
  }
  const ready = (row: PreparedMember | ReadyMemberSelection): ReadyMemberSelection => {
    if ("kind" in row) throw new TypeError("A specialized member requires its completed evidence row.");
    return row;
  };
  return projectRecord(scan, 3, () => copiedProjection({ size: values.size, get: node => {
    const row = values.get(node);
    return row === undefined ? undefined : ready(row);
  }, entries: function* (): IterableIterator<readonly [NodeId, ReadyMemberSelection]> {
    for (const [node, row] of values) yield [node, ready(row)];
  } }));
}
