import type { ModuleId, NodeId, NodeRef, SourceNodeRef } from "../ids/contract.js";
import type { CheckedPhase, HirFieldBindingCapture, HirMemoryFieldCapture, HirMemoryLayoutCapture, HirNode, HirObservationCapture, HirRecordBindingCapture,
  HirSite, HirStoragePlace, TypeNode } from "./contract.js";
import type { HirBindingRequest, HirSourceNode } from "./verify-bindings.js";
import { compareMemberKeys } from "../ir-types/index.js";
import type { HirInventory, HirNodeEntry, HirReport } from "./verify-syntax.js";
import { hirCoreData } from "./visit-data.js";
import { unparenthesizedExpression } from "./walk.js";
import { walkHirData } from "./verify-syntax.js";

function isMarkerType(kind: HirNode["kind"]): boolean {
  switch (kind) {
    case "AnyKeyword":
    case "BigIntKeyword":
    case "BooleanKeyword":
    case "IntrinsicKeyword":
    case "NeverKeyword":
    case "NumberKeyword":
    case "ObjectKeyword":
    case "StringKeyword":
    case "SymbolKeyword":
    case "UndefinedKeyword":
    case "UnknownKeyword":
    case "VoidKeyword":
    case "UnionType":
    case "IntersectionType":
    case "ConditionalType":
    case "TypeOperator":
    case "InferType":
    case "ArrayType":
    case "IndexedAccessType":
    case "TypeReference":
    case "LiteralType":
    case "ThisType":
    case "TypePredicate":
    case "TypeQuery":
    case "MappedType":
    case "TypeLiteral":
    case "TupleType":
    case "NamedTupleMember":
    case "OptionalType":
    case "RestType":
    case "ParenthesizedType":
    case "FunctionType":
    case "ConstructorType":
    case "TemplateLiteralType":
    case "TemplateLiteralTypeSpan":
    case "JSDocTypeExpression":
    case "JSDocNonNullableType":
    case "JSDocNullableType":
    case "JSDocAllType":
    case "JSDocVariadicType":
    case "JSDocOptionalType":
    case "JSDocSignature":
    case "JSDocNameReference":
    case "ImportType":
    case "JSDocTypeLiteral":
      return true;
    default:
      kind satisfies Exclude<HirNode["kind"], TypeNode<CheckedPhase>["kind"]>;
      return false;
  }
}

export interface HirCaptureReaders {
  readonly nodeOf: (reference: SourceNodeRef) => HirSourceNode | null;
}

interface PlaceEntry {
  readonly owner: PlaceVertex;
  readonly place: HirStoragePlace;
  receiverViolation: boolean;
}

interface PlaceVertex {
  readonly entry: HirNodeEntry;
  readonly targets: Map<HirNode, PlaceVertex>;
  readonly places: PlaceEntry[];
}

interface PlaceVisit {
  readonly vertex: PlaceVertex;
  readonly leaving: boolean;
  readonly next: PlaceVisit | null;
}

export function verifyHirPlaces(inventory: HirInventory, report: HirReport): void {
  const entries: PlaceEntry[] = [];
  const byNode = new Map<HirNode, HirStoragePlace[]>();
  const add = (node: HirNode, place: HirStoragePlace): void => {
    const previous = byNode.get(node);
    if (previous === undefined) byNode.set(node, [place]);
    else previous.push(place);
  };
  for (const node of inventory.nodes) {
    const metadata = node.tsonic;
    if (metadata === null) continue;
    const value = "value" in metadata ? metadata.value : metadata;
    const place = "place" in value ? value.place : null;
    if (place !== null && place.kind === "available" && place.value !== null) add(node, place.value);
    if (node.kind === "BinaryExpression" && node.tsonic.role === "assignment" && node.tsonic.target.kind === "available")
      add(unparenthesizedExpression(node.left), node.tsonic.target.value);
    if ((node.kind === "PrefixUnaryExpression" || node.kind === "PostfixUnaryExpression") &&
      node.tsonic.role === "update" && node.tsonic.target.kind === "available") add(unparenthesizedExpression(node.operand), node.tsonic.target.value);
  }
  const known = new Map<HirNode, PlaceVertex>();
  for (const entry of inventory.entries) {
    const places = byNode.get(entry.node);
    if (places === undefined) continue;
    const owner: PlaceVertex = { entry, targets: new Map(), places: [] };
    known.set(entry.node, owner);
    for (const place of places) {
      const value: PlaceEntry = { owner, place, receiverViolation: false };
      entries.push(value);
      owner.places.push(value);
    }
  }
  for (const receiver of inventory.receivers) for (const entry of known.get(receiver.access.node)?.places ?? []) {
    if (entry.place.base.kind !== "place") continue;
    const target = inventory.entriesById.get(entry.place.base.node);
    if (target === undefined || target.ordinal < receiver.expression.ordinal || target.ordinal >= receiver.expression.end)
      entry.receiverViolation = true;
  }
  for (const entry of entries) {
    const node = entry.owner.entry.node;
    const site: HirSite = { kind: "node", node: entry.owner.entry.source };
    if (entry.place.base.kind === "root") {
      if (entry.place.base.resolution.kind === "intrinsic-value")
        report("intrinsic-value-use", site, "an intrinsic value is not a storage root");
      if (node.kind === "PropertyAccessExpression" || node.kind === "ElementAccessExpression")
        report("place-access-base-in-receiver", site, "access base place must lie inside its actual receiver subtree");
      continue;
    }
    if (entry.place.base.kind === "receiver") {
      const actual = inventory.entriesById.get(entry.place.base.node);
      const step = entry.place.step;
      const argument = node.kind === "ElementAccessExpression" ? inventory.entriesById.get(node.argumentExpression.id) : undefined;
      const matchingStep = node.kind === "PropertyAccessExpression" && step?.kind === "member"
        || node.kind === "ElementAccessExpression" && argument?.node === node.argumentExpression && argument.body === entry.owner.entry.body
        && ("key" in node.tsonic ? step?.kind === "member" && compareMemberKeys(step.key, node.tsonic.key) === 0
          : step?.kind === "index" && step.expression === node.argumentExpression.id);
      if (entry.owner.entry.body === null || node.kind !== "PropertyAccessExpression" && node.kind !== "ElementAccessExpression"
        || actual?.node !== node.expression || actual.body !== entry.owner.entry.body || !matchingStep)
        report("place-access-base-in-receiver", site, "member receiver must be the actual expression in the same body");
      continue;
    }
    const target = inventory.nodesById.get(entry.place.base.node);
    const targetPlace = target === undefined ? undefined : known.get(target);
    const owner = entry.owner.entry.body;
    if (targetPlace === undefined || owner === null || targetPlace.entry.body !== owner) {
      report("place-base-acyclic", site, "place base must name an actual place in the same body and end at a root");
    } else {
      entry.owner.targets.set(targetPlace.entry.node, targetPlace);
    }
    if (entry.receiverViolation)
      report("place-access-base-in-receiver", site, "access base place must lie inside its actual receiver subtree");
  }
  const colors = new Map<HirNode, "active" | "complete">();
  for (const root of known.values()) {
    if (colors.has(root.entry.node)) continue;
    let pending: PlaceVisit | null = { vertex: root, leaving: false, next: null };
    while (pending !== null) {
      const frame: PlaceVisit = pending;
      pending = frame.next;
      if (frame.leaving) { colors.set(frame.vertex.entry.node, "complete"); continue; }
      const previous = colors.get(frame.vertex.entry.node);
      if (previous === "complete") continue;
      if (previous === "active") {
        report("place-base-acyclic", { kind: "node", node: frame.vertex.entry.source }, "place base chain must not revisit a place");
        continue;
      }
      colors.set(frame.vertex.entry.node, "active");
      pending = { vertex: frame.vertex, leaving: true, next: pending };
      for (const vertex of frame.vertex.targets.values()) pending = { vertex, leaving: false, next: pending };
    }
  }
}

type MemoryCapture = HirMemoryLayoutCapture | HirMemoryFieldCapture;

interface CaptureEntry {
  readonly value: MemoryCapture;
  readonly site: HirSite;
}

interface MemoryVertex {
  readonly ordinal: number;
  readonly site: HirSite;
  readonly targets: Map<number, MemoryVertex>;
  kind: MemoryCapture["kind"] | null;
}

interface MemoryVisit {
  readonly node: MemoryVertex;
  readonly leaving: boolean;
  readonly next: MemoryVisit | null;
}

function sameNode(left: SourceNodeRef, right: SourceNodeRef, readers: HirCaptureReaders): boolean {
  const first = readers.nodeOf(left);
  const second = readers.nodeOf(right);
  if (first === null || second === null) return false;
  if (first.kind === "local") return second.kind === "local" && first.node === second.node;
  return second.kind === "foreign" && first.module === second.module && first.ordinal === second.ordinal;
}

function memoryAt(node: HirNode): MemoryCapture | null {
  const metadata = node.tsonic;
  if (metadata === null) return null;
  const value = "value" in metadata ? metadata.value : metadata;
  if (!("memory" in value)) return null;
  return value.memory.kind === "available" ? value.memory.value : null;
}

function memoryEdges(capture: MemoryCapture): readonly SourceNodeRef[] {
  switch (capture.kind) {
    case "data-layout": return [];
    case "value": return capture.fields.kind === "available" ? capture.fields.value : [];
    case "array": return capture.element.kind === "available" ? [capture.element.value] : [];
    case "field": return capture.fieldLayout.kind === "available" ? [capture.fieldLayout.value] : [];
  }
}

function verifyMemoryGraph(entries: readonly CaptureEntry[], readers: HirCaptureReaders, report: HirReport): void {
  const pendingEntries = [...entries];
  const readLocal = new Set<HirNode>();
  const readForeign = new Map<ModuleId, Set<NodeId>>();
  const localVertices = new Map<HirNode, MemoryVertex>();
  const foreignVertices = new Map<ModuleId, Map<NodeId, MemoryVertex>>();
  const vertices: MemoryVertex[] = [];
  const vertexFrom = <Key extends HirNode | NodeId>(arena: Map<Key, MemoryVertex>, key: Key, site: HirSite): MemoryVertex => {
    let vertex = arena.get(key);
    if (vertex === undefined) {
      vertex = { ordinal: vertices.length, site, targets: new Map(), kind: null };
      vertices.push(vertex);
      arena.set(key, vertex);
    }
    return vertex;
  };
  const vertexOf = (source: HirSourceNode, site: HirSite): MemoryVertex => {
    if (source.kind === "local") return vertexFrom(localVertices, source.node, site);
    const arena = foreignVertices.get(source.module) ?? new Map<NodeId, MemoryVertex>();
    foreignVertices.set(source.module, arena);
    return vertexFrom(arena, source.ordinal, site);
  };
  for (const entry of pendingEntries) {
    const owner = readers.nodeOf(entry.value.occurrence);
    if (owner === null) continue;
    const vertex = vertexOf(owner, entry.site);
    if (vertex.kind !== null && vertex.kind !== entry.value.kind)
      report("memory-capture-owner", entry.site, "one occurrence cannot own incompatible descriptor kinds");
    if (vertex.kind === null) vertex.kind = entry.value.kind;
    for (const reference of memoryEdges(entry.value)) {
      const node = readers.nodeOf(reference);
      const captured = node === null ? null : memoryAt(node.node);
      const occurrence = captured === null ? null : readers.nodeOf(captured.occurrence);
      if (captured === null || occurrence === null || (entry.value.kind === "value" ? captured.kind !== "field" :
        captured.kind !== "value" && captured.kind !== "array"))
        report("memory-capture-reference", entry.site, "layout edge must name the required captured descriptor kind");
      if (occurrence !== null && captured !== null) {
        const target = vertexOf(occurrence, { kind: "node", node: captured.occurrence });
        vertex.targets.set(target.ordinal, target);
      }
      if (node !== null && captured !== null) {
        let first: boolean;
        if (node.kind === "local") {
          first = !readLocal.has(node.node);
          readLocal.add(node.node);
        } else {
          const arena = readForeign.get(node.module) ?? new Set<NodeId>();
          first = !arena.has(node.ordinal);
          arena.add(node.ordinal);
          readForeign.set(node.module, arena);
        }
        if (first) {
          pendingEntries.push({ value: captured, site: { kind: "node", node: captured.occurrence } });
        }
      }
    }
  }
  const colors = new Map<number, "active" | "complete">();
  for (const root of vertices) {
    if (colors.has(root.ordinal)) continue;
    let pending: MemoryVisit | null = { node: root, leaving: false, next: null };
    while (pending !== null) {
      const frame: MemoryVisit = pending;
      pending = frame.next;
      if (frame.leaving) { colors.set(frame.node.ordinal, "complete"); continue; }
      const previous = colors.get(frame.node.ordinal);
      if (previous === "complete") continue;
      if (previous === "active") {
        report("memory-layout-acyclic", frame.node.site, "captured layout graph must be acyclic");
        continue;
      }
      colors.set(frame.node.ordinal, "active");
      pending = { node: frame.node, leaving: true, next: pending };
      pending = [...frame.node.targets.values()].reduceRight<MemoryVisit | null>((next, node) => ({ node, leaving: false, next }), pending);
    }
  }
}

function verifyObservation(observation: HirObservationCapture, node: HirNode, site: HirSite, readers: HirCaptureReaders, report: HirReport): void {
  const occurrence: SourceNodeRef = { kind: "body", value: observation.occurrence };
  if (readers.nodeOf(occurrence)?.node !== node)
    report("observation-capture-owner", site, "observation must retain its exact owning occurrence");
  if (observation.operation === "field-offset") {
    if (observation.selector === null || observation.field.kind === "available" && observation.field.value === null)
      report("observation-capture-owner", site, "field-offset observation requires its selector and selected field");
  } else if (observation.selector !== null || observation.field.kind === "available" && observation.field.value !== null)
    report("observation-capture-owner", site, "non-field observation cannot carry a field selection");
  if (observation.layout.kind === "available") {
    const layout = readers.nodeOf(observation.layout.value);
    const captured = layout === null ? null : memoryAt(layout.node);
    if (captured === null || captured.kind !== "value" && captured.kind !== "array")
      report("memory-capture-reference", site, "observation layout must name a value or array descriptor");
  }
  if (observation.field.kind === "available" && observation.field.value !== null) {
    const field = readers.nodeOf(observation.field.value);
    const captured = field === null ? null : memoryAt(field.node);
    if (captured === null || captured.kind !== "field")
      report("memory-capture-reference", site, "observation field must name a field descriptor");
  }
}

function verifyBindingOwner(occurrence: NodeRef, expressions: readonly NodeRef[], node: HirNode, site: HirSite,
  readers: HirCaptureReaders, report: HirReport): void {
  if (readers.nodeOf({ kind: "body", value: occurrence })?.node !== node)
    report("binding-capture-owner", site, "binding capture must retain its exact owning occurrence");
  for (const expression of expressions) if (expression.body !== occurrence.body)
    report("cross-owner-qualified", site, "binding capture expressions must belong to the body of their occurrence");
}

function verifyFieldBinding(binding: HirFieldBindingCapture, node: HirNode, site: HirSite, readers: HirCaptureReaders, report: HirReport): void {
  verifyBindingOwner(binding.occurrence, [binding.fieldExpression, binding.pointerExpression], node, site, readers, report);
  if (binding.field.kind === "available") {
    const field = readers.nodeOf(binding.field.value);
    const captured = field === null ? null : memoryAt(field.node);
    if (captured === null || captured.kind !== "field")
      report("memory-capture-reference", site, "field binding must name a field descriptor");
  }
}

function verifyRecordBinding(binding: HirRecordBindingCapture, node: HirNode, site: HirSite, readers: HirCaptureReaders, report: HirReport): void {
  verifyBindingOwner(binding.occurrence, [binding.layoutExpression, ...binding.fields.flatMap(entry => [entry.expression, entry.binding])],
    node, site, readers, report);
  if (binding.layout.kind === "available") {
    const layout = readers.nodeOf(binding.layout.value);
    const captured = layout === null ? null : memoryAt(layout.node);
    if (captured === null || captured.kind !== "value" && captured.kind !== "array")
      report("memory-capture-reference", site, "record binding layout must name a value or array descriptor");
  }
  for (const entry of binding.fields) {
    const child = readers.nodeOf({ kind: "body", value: entry.binding });
    const metadata = child === null ? null : child.node.tsonic;
    const selected = metadata === null ? null : metadata.core.fieldBinding;
    if (selected === null || selected.kind !== "available" || selected.value === null)
      report("core-capture-reference", site, "record binding field must name a field-binding occurrence");
  }
}

export function verifyHirCaptures(nodes: readonly HirNodeEntry[], readers: HirCaptureReaders, report: HirReport,
  bindings: HirBindingRequest[]): void {
  const entries: CaptureEntry[] = [];
  const observations: { readonly value: HirObservationCapture; readonly node: HirNode; readonly site: HirSite }[] = [];
  for (const entry of nodes) {
    const node = entry.node;
    const metadata = node.tsonic;
    if (metadata === null) continue;
    const site: HirSite = { kind: "node", node: entry.source };
    if ("resolution" in metadata && metadata.resolution.kind === "intrinsic-value" &&
      (node.kind !== "Identifier" || node.tsonic.role !== "value" || node.tsonic.value.views.read.kind !== "available"))
      report("intrinsic-value-use", site, "an intrinsic value resolution belongs to an identifier read with its actual checked type");
    if (node.kind === "ComputedPropertyName" && node.tsonic.directGlobalSymbol) {
      const { expression, tsonic: { key } } = node;
      if (key.kind !== "available" || key.value.kind !== "symbol" || expression.kind !== "PropertyAccessExpression"
        || expression.questionDotToken !== null || expression.expression.kind !== "Identifier" || expression.name.kind !== "Identifier")
        report("intrinsic-value-use", site, "a direct global symbol key must retain its literal qualified symbol access");
    }
    const value = "value" in metadata ? metadata.value : metadata;
    const memory = "memory" in value ? value.memory : null;
    if (memory !== null && memory.kind === "available" && memory.value !== null) {
      const capture = memory.value;
      const entry: CaptureEntry = { value: capture, site };
      entries.push(entry);
      if (capture.bindings.kind === "available")
        bindings.push({ kind: "occurrence", occurrence: capture.occurrence, vector: capture.bindings.value, site });
      const occurrence = readers.nodeOf(capture.occurrence);
      if (occurrence === null)
        report("memory-capture-owner", site, "capture occurrence must exist in the canonical checked-node inventory");
      if (capture.kind === "data-layout" && (occurrence?.kind !== "local" || occurrence.node !== node ||
        capture.occurrence.kind !== "item" || capture.declaration.kind !== "available" ||
        capture.occurrence.value.owner !== capture.declaration.value || metadata.core.provider.kind !== "available" ||
        metadata.core.provider.value !== capture.declaration.value))
        report("memory-capture-owner", site, "a platform layout must retain its own canonical provider declaration");
    }
    const observation = "observation" in value ? value.observation : null;
    if (observation !== null && observation.kind === "available" && observation.value !== null) {
      observations.push({ value: observation.value, node, site });
      if (observation.value.bindings.kind === "available") bindings.push({ kind: "occurrence",
        occurrence: { kind: "body", value: observation.value.occurrence }, vector: observation.value.bindings.value, site });
    }
    const coreCapture = metadata.core;
    walkHirData({ work: hirCoreData(coreCapture), node, body: null, site }, data => {
      if (data.reference.kind === "SourceNodeRef" && readers.nodeOf(data.reference.value) === null)
        report("core-capture-reference", site, "Core capture reference must retain an existing qualified source node");
    });
    for (const binding of [coreCapture.fieldBinding, coreCapture.recordBinding]) {
      if (binding.kind === "available" && binding.value !== null && binding.value.bindings.kind === "available")
        bindings.push({ kind: "occurrence", occurrence: { kind: "body", value: binding.value.occurrence }, vector: binding.value.bindings.value, site });
    }
    if (coreCapture.fieldBinding.kind === "available" && coreCapture.fieldBinding.value !== null)
      verifyFieldBinding(coreCapture.fieldBinding.value, node, site, readers, report);
    if (coreCapture.recordBinding.kind === "available" && coreCapture.recordBinding.value !== null)
      verifyRecordBinding(coreCapture.recordBinding.value, node, site, readers, report);
    if (coreCapture.markers.kind === "available") {
      const markers = coreCapture.markers.value;
      const references: SourceNodeRef[] = [];
      if (markers.struct !== null && markers.struct.fields.kind === "available")
        for (const field of markers.struct.fields.value) references.push(field.typeNode);
      if (markers.field !== null) references.push(markers.field.typeNode);
      if (markers.defaultValue !== null) references.push(markers.defaultValue.typeNode);
      for (const reference of references) {
        const target = readers.nodeOf(reference);
        if (target !== null && !isMarkerType(target.node.kind))
          report("core-capture-kind", site, "marker type reference must point to a type syntax node");
      }
    }
    if (coreCapture.argumentPassing.kind === "available" && coreCapture.argumentPassing.value !== null &&
      coreCapture.argumentPassing.value.role === "declaration" && node.kind !== "Parameter")
      report("core-capture-kind", site, "declaration passing mode belongs to a parameter declaration");
    if (coreCapture.attribute.kind === "available" && coreCapture.attribute.value !== null) {
      const attribute = coreCapture.attribute.value;
      const occurrence = readers.nodeOf(attribute.occurrence);
      if (occurrence !== null && occurrence.node.kind !== "CallExpression")
        report("core-capture-kind", site, "attribute capture occurrence must name its invocation");
      const selected = attribute.selectedMember;
      if (selected !== null) {
        const declaration = selected.selectedDeclaration;
        if (declaration !== null && !selected.declarations.some(reference => sameNode(reference, declaration, readers)))
          report("core-capture-reference", site, "attribute selected declaration must belong to its declaration group");
      }
    }
  }
  verifyMemoryGraph(entries, readers, report);
  for (const observation of observations) verifyObservation(observation.value, observation.node, observation.site, readers, report);
}
