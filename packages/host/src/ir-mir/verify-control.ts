import type { Violation } from "../diag/contract.js";
import type { BlockId, BodyId, DefId, NodeId, NodeRef, Origin, PlaceId, TyId } from "../ids/contract.js";
import { encodeKey } from "../ids/index.js";
import type { BinaryExpression, ElementAccessExpression, Expression, HirCallableEndpoint, PropertyAccessExpression } from "../ir-hir/contract.js";
import { callableEndpointKey, hasOverloadEndpoints, isCallableFamilyPair, selectedEndpointRoleFaults } from "../ir-hir/index.js";
import type { ApplicationDecision, InferenceDeclaration, IteratorCallDecision, ParameterMapping } from "../ir-infer/contract.js";
import type { BodyInstance } from "../ir-types/contract.js";
import type { ChapterSyntaxSlots, MemberSelection, ResolvedCallee, TirAccessorApplication, TirBody, TirChapterSyntax, TirClassConstruction, TirFormal, TirIndirectCallee, TirProtocol, TirProtocolStep, TirSelectedArguments, TirSyntaxOccurrence, TirVirtualCallee, TypedOperation, TypedPhase } from "../ir-tir/contract.js";
import { callArgumentOperation, chapterSyntaxSlots, classConstructionOf, indexChapterSyntax, layoutObservationOf, rawValueTypeOf, tirBodySyntaxOf, tupleArrayElementOperation } from "../ir-tir/index.js";
import { admitWireText, wireText } from "./text.js";
import type { DecisionWires } from "./text-decisions.js";
import type { MirBlock, MirBody, MirControlEdgeKind, MirControlProjection, MirExecutionEdge, MirExecutionPoint, MirFixedControlEdge, MirRule, MirSite, MirTerminator, MirUnwind, MirVerificationContext, MirViolationSite, VisitMirControlEdges } from "./contract.js";
import type { MirRvalue, MirStatement } from "./contract.js";
import { hasUnwindKind, prepareExecutionGraph } from "./completion.js";
import type { CleanupDeparture } from "./verify-departure.js";
import { verifyRequiredDepartures } from "./verify-departure.js";

interface EndpointFamily {
  readonly overloaded: boolean;
  readonly members: ReadonlySet<string>;
}

export type ControlEdge = MirFixedControlEdge | MirExecutionEdge;

export type ControlInventory = readonly (readonly ControlEdge[] | undefined)[];

export function controlAt(control: ControlInventory, position: number): readonly ControlEdge[] {
  const row = control[position];
  if (row === undefined) throw new TypeError("A verified block requires its retained control edges.");
  return row;
}

export function edgePosition(edge: ControlEdge): number {
  return "point" in edge ? edge.point : edge.target;
}

export interface ControlFlow {
  readonly qualified: boolean;
  readonly fixed: ControlInventory;
  readonly length: number;
  readonly entries: readonly number[];
  readonly blockAt: (position: number) => MirBlock | undefined;
  readonly edgesAt: (position: number) => readonly ControlEdge[];
}

export function ordinaryControl(body: MirBody, control: ControlInventory): ControlFlow {
  return { qualified: false, fixed: control, length: body.blocks.length, entries: body.entries.map(entry => entry.block),
    blockAt: position => body.blocks[position], edgesAt: position => controlAt(control, position) };
}

function qualifiedControl(fixed: ControlInventory, points: readonly MirExecutionPoint[], roots: readonly number[]): ControlFlow {
  return { qualified: true, fixed, length: points.length, entries: roots,
    blockAt: position => points[position]?.block,
    edgesAt: position => {
      const point = points[position];
      if (point === undefined) throw new TypeError("A qualified MIR point requires its complete successor row.");
      return point.edges;
    } };
}

export function readContinuation(control: ControlFlow, position: number): number {
  const edge = control.edgesAt(position)[0];
  if (edge === undefined) throw new TypeError("A continuing terminator requires its retained successor.");
  return edgePosition(edge);
}

function visitUnwindEdge<Stop>(unwind: MirUnwind, projection: MirControlProjection<Stop>): Stop | null {
  const unwindKind = unwind.kind;
  if (unwindKind !== "handler" && unwindKind !== "carry") return null;
  const kind = unwindKind === "carry" ? "carry" : "unwind";
  const stop = projection.admit(kind);
  if (stop !== null) return stop;
  if (projection.kind === "targets") return projection.visit(unwind.target);
  if (projection.kind === "topology") return projection.visit(kind, unwind.target);
  return projection.visit(kind, unwind.target, unwindKind === "handler" ? unwind.exception : null);
}

function visitAdmittedEdge<Stop>(projection: MirControlProjection<Stop>, kind: Exclude<MirControlEdgeKind, "unwind">,
  target: BlockId, write: { readonly destination: PlaceId | null } | null): Stop | null {
  if (projection.kind === "targets") return projection.visit(target);
  if (projection.kind === "topology") return projection.visit(kind, target);
  return projection.visit(kind, target, write === null ? null : write.destination);
}

export const visitControlEdges: VisitMirControlEdges = (terminator, projection) => {
  switch (terminator.kind) {
    case "goto": case "cleanup-enter": case "cleanup-discard": {
      const stop = projection.admit("normal");
      if (stop !== null) return stop;
      return visitAdmittedEdge(projection, "normal", terminator.kind === "cleanup-enter" ? terminator.entry : terminator.target, null);
    }
    case "switch": {
      const targets = terminator.targets;
      for (let index = 0; index < targets.length; index += 1) {
        const stop = projection.admit("normal");
        if (stop !== null) return stop;
        const target = targets[index];
        if (target === undefined) throw new TypeError("A MIR switch requires its actual indexed successor.");
        const visited = visitAdmittedEdge(projection, "normal", target.target, null);
        if (visited !== null) return visited;
      }
      const stop = projection.admit("normal");
      if (stop !== null) return stop;
      return visitAdmittedEdge(projection, "normal", terminator.otherwise, null);
    }
    case "check": case "call": case "invoke": case "class-allocate": {
      const stop = projection.admit("normal");
      if (stop !== null) return stop;
      return visitAdmittedEdge(projection, "normal", terminator.next, terminator.kind === "check" ? null : terminator)
        ?? visitUnwindEdge(terminator.unwind, projection);
    }
    case "indexed-test": {
      const value = projection.admit("normal");
      if (value !== null) return value;
      const next = visitAdmittedEdge(projection, "normal", terminator.next, null);
      if (next !== null) return next;
      const done = projection.admit("normal");
      if (done !== null) return done;
      return visitAdmittedEdge(projection, "normal", terminator.done, null);
    }
    case "array-start": {
      const stop = projection.admit("normal");
      if (stop !== null) return stop;
      return visitAdmittedEdge(projection, "normal", terminator.next, null)
        ?? visitUnwindEdge(terminator.extentFailure, projection) ?? visitUnwindEdge(terminator.allocationFailure, projection);
    }
    case "await": case "yield": case "delegate": {
      const stop = projection.admit("resume");
      if (stop !== null) return stop;
      const resume = visitAdmittedEdge(projection, "resume", terminator.resume, terminator);
      if (resume !== null) return resume;
      if (terminator.kind !== "await") {
        const endStop = projection.admit("suspension-return");
        if (endStop !== null) return endStop;
        const returned = terminator.return;
        const end = visitAdmittedEdge(projection, "suspension-return", returned.target, returned);
        if (end !== null) return end;
      }
      return visitUnwindEdge(terminator.unwind, projection);
    }
    case "throw": case "unwind-propagate": return visitUnwindEdge(terminator.unwind, projection);
    case "cleanup-resume": case "return": case "unreachable": return null;
  }
};

/** A block with its position in the body. */
export interface OrderedBlock {
  readonly position: number;
  readonly block: MirBlock;
}

/**
 * The blocks reachable from `roots` along control edges, in reverse postorder of one depth-first walk: a block comes
 * after the source of each of its edges that is not a back edge of that walk. Roots are taken in the order given; a
 * position that holds no block is skipped.
 */
export function reversePostorder(control: ControlFlow, roots: readonly number[]): readonly OrderedBlock[] {
  const postorder: OrderedBlock[] = [];
  const reached = new Uint8Array(control.length);
  for (const root of roots) {
    const start = densePosition(root, reached.length) ? control.blockAt(root) : undefined;
    if (start === undefined || reached[root] === 1) continue;
    reached[root] = 1;
    const frames: SearchFrame[] = [{ position: root, block: start, edges: control.edgesAt(root), next: 0 }];
    for (let frame = frames.at(-1); frame !== undefined; frame = frames.at(-1)) {
      const candidate = frame.edges[frame.next];
      if (candidate === undefined) {
        postorder.push({ position: frame.position, block: frame.block });
        frames.pop();
        continue;
      }
      frame.next += 1;
      const target = edgePosition(candidate);
      const block = densePosition(target, reached.length) ? control.blockAt(target) : undefined;
      if (block === undefined || reached[target] === 1) continue;
      reached[target] = 1;
      frames.push({ position: target, block, edges: control.edgesAt(target), next: 0 });
    }
  }
  return postorder.reverse();
}

/** One block on the path of the depth-first walk, with the edge it looks at next. */
interface SearchFrame {
  readonly position: number;
  readonly block: MirBlock;
  readonly edges: readonly ControlEdge[];
  next: number;
}

/**
 * The number a table holds at a position, or `outside` for a position the table does not have. The verifier's tables
 * are sized by the body's rows, so a position outside one comes only from a record that names a row the body does
 * not have; that defect is reported by the rule that owns the reference.
 */
export function read(table: ArrayLike<number>, position: number, outside: number): number {
  const value = table[position];
  return value === undefined ? outside : value;
}

export function densePosition(value: number, length: number): boolean {
  return Number.isSafeInteger(value) && !Object.is(value, -0) && value >= 0 && value < length;
}

export function verifyEdges(body: MirBody, meter: WorkMeter): {
  readonly control: ControlInventory;
  readonly ordinary: ControlFlow;
  readonly completion: boolean;
  readonly violations: readonly Violation<MirRule, MirViolationSite>[];
} | null {
  if (!admitWork(meter, 1)) return null;
  const violations: Violation<MirRule, MirViolationSite>[] = [];
  const control: (readonly ControlEdge[] | undefined)[] = [];
  let completion = false;
  const entry = body.blocks[0];
  if (entry === undefined || !Object.is(entry.id, 0)) violations.push({ rule: "entry-block-zero",
    site: { kind: "body", body: body.body }, detail: [] });
  const blocks = body.blocks;
  for (let position = 0; position < blocks.length; position += 1) {
    if (!admitWork(meter, 1)) return null;
    const block = blocks[position];
    if (block === undefined) continue;
    const site: MirViolationSite = { kind: "instruction", body: body.body, block: block.id, statement: null };
    const terminator = block.terminator;
    const row: ControlEdge[] = [];
    const stopped = visitControlEdges(terminator, { kind: "edges",
      admit: () => admitWork(meter, 1) ? null : meter,
      visit: (kind, target, destination) => { row.push({ kind, target, destination }); return null; } });
    if (stopped !== null) return null;
    completion ||= isCompletionControl(terminator);
    control[position] = row;
    for (const edge of row) {
      if (!admitWork(meter, 1)) return null;
      const target = densePosition(edge.target, blocks.length) ? blocks[edge.target] : undefined;
      if (target === undefined || !Object.is(target.id, edge.target)) violations.push({ rule: "edge-target-resolves", site,
        detail: [{ kind: "text", value: edge.kind }, { kind: "number", value: edge.target }] });
    }
    if (terminator.kind !== "switch") continue;
    const selected = new Set<string>();
    let previous: number | null = null;
    const targets = terminator.targets;
    for (let index = 0; index < targets.length; index += 1) {
      if (!admitWork(meter, 1)) return null;
      const target = targets[index];
      if (target === undefined) throw new TypeError("A MIR switch requires its actual indexed successor.");
      const key = encodeKey(target.constant);
      if (selected.has(key)) violations.push({ rule: "switch-target-unique", site,
        detail: [{ kind: "number", value: target.constant }] });
      selected.add(key);
      if (previous !== null && !(previous < target.constant)) violations.push({ rule: "switch-targets-order", site,
        detail: [{ kind: "number", value: previous }, { kind: "number", value: target.constant }] });
      previous = target.constant;
    }
  }
  if (!admitWork(meter, body.entries.length)) return null;
  return { control, ordinary: ordinaryControl(body, control), completion, violations };
}

export function isCompletionControl(terminator: MirTerminator): boolean {
  return terminator.kind === "cleanup-enter" || terminator.kind === "cleanup-resume" || terminator.kind === "cleanup-discard"
    || terminator.kind === "unwind-propagate" || hasUnwindKind(terminator, "carry");
}

export function verifyCompletionControl(body: MirBody, control: ControlInventory, nodes: ReadonlyMap<NodeId, SourceNode>, meter: WorkMeter):
  { readonly kind: "complete"; readonly control: ControlFlow } | { readonly kind: "invalid"; readonly violation: Violation<MirRule, MirViolationSite> }
  | { readonly kind: "resource-stop" } {
  const invalid = (block: BlockId, reason: string): { readonly kind: "invalid"; readonly violation: Violation<MirRule, MirViolationSite> } =>
    ({ kind: "invalid", violation: { rule: "cleanup-control-exact", site: { kind: "instruction", body: body.body, block, statement: null },
      detail: [{ kind: "text", value: reason }] } });
  const admit = (work: number, retained: number): "stop" | null => {
    chargeWork(meter, work + retained);
    return meter.exhausted ? "stop" : null;
  };
  if (admit(1, 3) !== null) return { kind: "resource-stop" };
  const entries = new Map<NodeId, BlockId>();
  const departures = new Map<BlockId, CleanupDeparture>();
  const roots: BlockId[] = [];
  for (let position = 0; position < body.entries.length; position += 1) {
    if (admit(1, 1) !== null) return { kind: "resource-stop" };
    const row = body.entries[position];
    if (row === undefined) continue;
    roots.push(row.block);
  }
  for (let position = 0; position < body.blocks.length; position += 1) {
    if (admit(1, 0) !== null) return { kind: "resource-stop" };
    const block = body.blocks[position];
    if (block === undefined) continue;
    const terminator = block.terminator;
    if (terminator.kind !== "cleanup-enter" && terminator.kind !== "cleanup-resume" && terminator.kind !== "cleanup-discard") continue;
    if (admit(5, 0) !== null) return { kind: "resource-stop" };
    const target = body.blocks[terminator.entry];
    const node = target?.tir.body === body.body ? nodes.get(target.tir.node)?.node : undefined;
    const owner = node?.parent === null || node?.parent === undefined ? undefined : nodes.get(node.parent)?.node;
    if (target?.id !== terminator.entry || node?.kind !== "Block" || owner?.kind !== "TryStatement" || owner.finallyBlock !== node)
      return invalid(block.id, "source-cleanup-entry");
    if (terminator.tir.body !== body.body) return invalid(block.id, "cleanup-source-owner");
    if (terminator.kind === "cleanup-resume") {
      if (terminator.tir.node !== owner.id) return invalid(block.id, "source-cleanup-resume");
    } else {
      if (admit(1, 0) !== null) return { kind: "resource-stop" };
      let site = nodes.get(terminator.tir.node)?.node;
      while (site !== undefined && site.id !== owner.id && site.parent !== owner.id && site.parent !== null) {
        if (admit(1, 0) !== null) return { kind: "resource-stop" };
        site = nodes.get(site.parent)?.node;
      }
      const isProtected = site === owner || site === owner.tryBlock || site === owner.catchClause;
      if (terminator.kind === "cleanup-enter" ? !isProtected : site !== node) return invalid(block.id, "cleanup-source-region");
    }
    const entry = entries.get(node.id);
    if (entry !== undefined && entry !== target.id) return invalid(block.id, "duplicate-source-entry");
    if (entry === undefined) {
      if (admit(1, 1) !== null) return { kind: "resource-stop" };
      entries.set(node.id, target.id);
    }
    if (terminator.kind !== "cleanup-resume") {
      if (admit(2, 0) !== null) return { kind: "resource-stop" };
      const continuation = terminator.kind === "cleanup-enter" ? terminator.continuation : terminator.target;
      const destination = body.blocks[continuation];
      if (destination?.tir.body !== body.body || destination.tir.node !== terminator.tir.node)
        return invalid(block.id, "cleanup-continuation-source");
      const previous = departures.get(continuation);
      if (previous !== undefined) {
        if (previous.kind !== "cleanup-enter" || terminator.kind !== "cleanup-enter" || previous.entry !== target.id
          || previous.source !== terminator.tir.node) return invalid(block.id, "cleanup-continuation-source");
        continue;
      }
      if (admit(1, 2) !== null) return { kind: "resource-stop" };
      departures.set(continuation, { from: block.id, entry: target.id, source: terminator.tir.node, owner, kind: terminator.kind });
    }
  }
  const result = prepareExecutionGraph(body, roots, block => controlAt(control, block), admit);
  if (result.kind === "resource-stop") return { kind: "resource-stop" };
  if (result.kind === "invalid") return invalid(result.block, result.reason);
  const departure = verifyRequiredDepartures(body.body, result.points, result.roots, id => nodes.get(id)?.node, entries, departures, admit);
  if (departure === "stop") return { kind: "resource-stop" };
  if (departure !== null) return invalid(departure.block, departure.reason);
  return { kind: "complete", control: qualifiedControl(control, result.points, result.roots) };
}

export interface SourceNode {
  readonly node: TirSyntaxOccurrence;
  readonly iteratorOperand?: Expression<TypedPhase>;
  readonly suspensionOperand?: Expression<TypedPhase> | null;
  readonly bindingOrdinal: number | null;
  readonly operations: ReadonlySet<string>;
  readonly callees: ReadonlySet<string>;
  readonly protocols: readonly TirProtocol[];
  /** Per protocol of the node, per step: the text of its selected operation and of its callee, if it has one. */
  readonly steps: readonly (readonly SourceStep[])[];
  readonly bodies: ReadonlySet<BodyId>;
}

export interface FallbackRegion {
  readonly selection: BinaryExpression<TypedPhase>;
  readonly outer: FallbackRegion | null;
}

/** The account of one body's verification (`MirVerificationLimits`). A pass stops reading once it is exhausted. */
export interface WorkMeter {
  spent: number;
  readonly maximum: number;
  exhausted: boolean;
}

export function chargeWork(meter: WorkMeter, units: number): void {
  if (meter.exhausted) return;
  if (units > meter.maximum - meter.spent) {
    meter.exhausted = true;
    return;
  }
  meter.spent += units;
}

export function admitWork(meter: WorkMeter, units: number): boolean {
  chargeWork(meter, units);
  return !meter.exhausted;
}

export interface SourceStep {
  readonly role: TirProtocolStep["role"];
  readonly operation: string;
  readonly callee: string | null;
}

/** The text of a selected callee or operation, computed once per record and shared by every rule that compares it. */
export interface WireTexts {
  readonly callee: (selected: ResolvedCallee) => string;
  readonly indirectCallee: (selected: TirIndirectCallee, admit: (work: number) => boolean) => string | null;
  readonly virtualCallee: (selected: TirVirtualCallee, admit: (work: number) => boolean) => string | null;
  readonly accessor: (selected: TirAccessorApplication, admit: (work: number) => boolean) => string | null;
  readonly iterator: (selected: IteratorCallDecision, admit: (work: number) => boolean) => string | null;
  readonly endpoint: (selected: HirCallableEndpoint, admit: (work: number) => boolean) => string | null;
  readonly operation: (selected: TypedOperation) => string;
}

export function createWireTexts(wires: DecisionWires): WireTexts {
  const callees = new Map<ResolvedCallee, string>();
  const operations = new Map<TypedOperation, string>();
  return {
    indirectCallee: (selected, admit) => admitWireText(wires.indirectCalleeWire, selected, admit),
    virtualCallee: (selected, admit) => admitWireText(wires.virtualCalleeWire, selected, admit),
    accessor: (selected, admit) => admitWireText(wires.accessorWire, selected, admit),
    iterator: (selected, admit) => admitWireText(wires.iteratorCallWire, selected, admit),
    endpoint: (selected, admit) => admitWireText(wires.endpointWire, selected, admit),
    callee: selected => {
      let text = callees.get(selected);
      if (text === undefined) { text = wireText(wires.calleeWire, selected); callees.set(selected, text); }
      return text;
    },
    operation: selected => {
      let text = operations.get(selected);
      if (text === undefined) { text = wireText(wires.operationWire, selected); operations.set(selected, text); }
      return text;
    },
  };
}

export function findSourceNode(nodes: ReadonlyMap<NodeId, SourceNode>, identity: NodeId): SourceNode | undefined {
  return Number.isSafeInteger(identity) && !Object.is(identity, -0) && identity >= 0 ? nodes.get(identity) : undefined;
}

const mirOccurrenceSlots: ChapterSyntaxSlots = function* (subject) {
  const { kind } = subject.node;
  const callable = kind === "FunctionDeclaration" || kind === "FunctionExpression" || kind === "ArrowFunction"
    || kind === "Constructor" || kind === "MethodDeclaration" || kind === "GetAccessor" || kind === "SetAccessor";
  const initializer = kind === "PropertyDeclaration" || kind === "PropertySignature" || kind === "EnumMember"
    || kind === "VariableDeclaration" && "declaration" in subject.node.tsonic || kind === "Parameter";
  for (const slot of chapterSyntaxSlots(subject)) {
    const field = slot.fields[0];
    if (field === "parameters" && callable || field === "initializer" && initializer
      || field === "body" && (callable || kind === "ClassStaticBlockDeclaration" || kind === "ModuleDeclaration")) continue;
    yield slot;
  }
};

export type MirAccessorSyntax = PropertyAccessExpression<TypedPhase> | ElementAccessExpression<TypedPhase>;
export type SelectedOperandSource = MirAccessorSyntax | BinaryExpression<TypedPhase>;
export type MirArgumentTransfers = ReadonlyMap<NodeId, TirSelectedArguments>;
export function argumentRequiresTransferProof(mapping: ParameterMapping | undefined):
  mapping is Extract<ParameterMapping, { readonly kind: "sum-argument" | "converted-argument" }> {
  return mapping?.kind === "sum-argument" || mapping?.kind === "converted-argument"
    && (mapping.conversion.kind === "interface-view" || mapping.conversion.kind === "callable");
}

export function extentReceiver(expression: Expression<TypedPhase>, meter: WorkMeter): Expression<TypedPhase> | null {
  while (expression.kind === "ParenthesizedExpression" || expression.kind === "NonNullExpression"
    || expression.kind === "SatisfiesExpression" || expression.kind === "AsExpression" || expression.kind === "TypeAssertionExpression") {
    if (!admitWork(meter, 1)) return null;
    const value = expression.tsonic;
    if ("role" in value || value.conversion.kind !== "identity" || value.narrowing !== null) break;
    expression = expression.expression;
  }
  return expression;
}

export function selectedStaticField(node: TirSyntaxOccurrence): DefId | null {
  if (node.kind !== "PropertyAccessExpression") return null;
  const phase = node.tsonic;
  if (phase.role !== "value" && phase.role !== "assignment-target" || phase.selection.kind !== "decided") return null;
  const location = phase.selection.decision.decision.location;
  return location.kind === "static" ? location.field.owner : null;
}

export function selectedStaticRead(node: TirSyntaxOccurrence): DefId | null {
  if (node.kind === "Identifier" && node.tsonic.role === "value" && node.tsonic.resolution.kind === "static")
    return node.tsonic.resolution.declaration.owner;
  return node.kind === "PropertyAccessExpression" && node.tsonic.role === "value" ? selectedStaticField(node) : null;
}

function retainCallResult(saved: Set<NodeId> | null, node: NodeId, meter: WorkMeter): Set<NodeId> | null {
  if (!admitWork(meter, saved === null ? 2 : 1)) return null;
  const results = saved ?? new Set<NodeId>();
  results.add(node);
  return results;
}

export function sourceNodes(source: TirBody, texts: WireTexts, meter: WorkMeter, discoverArgumentTransfers: boolean):
  { readonly nodes: ReadonlyMap<NodeId, SourceNode>; readonly cleanup: boolean;
    readonly sources: readonly SelectedOperandSource[] | null; readonly argumentTransfers: MirArgumentTransfers | null;
    readonly fallbackRegions: ReadonlyMap<NodeId, FallbackRegion> | null;
    readonly callableReads: ((node: NodeId) => boolean) | null;
    readonly savedCallResults: ((node: NodeId) => boolean) | null } | null {
  if (!admitWork(meter, 1)) return null;
  function* roots(): Generator<TirChapterSyntax> {
    if (!admitWork(meter, 1)) return;
    yield tirBodySyntaxOf(source.root);
    const params = source.params;
    for (let position = 0; position < params.length; position += 1) {
      if (!admitWork(meter, 1)) return;
      const node = params[position];
      if (node === undefined) throw new TypeError("The selected source requires its actual indexed formal.");
      yield { kind: "formal", node };
    }
  }
  const nodes = new Map<NodeId, SourceNode>();
  let bindingEdge: { readonly node: TirSyntaxOccurrence; readonly ordinal: number } | null = null;
  const slots: ChapterSyntaxSlots = function* (subject) {
    if (subject.node.kind !== "ArrayBindingPattern") { yield* mirOccurrenceSlots(subject); return; }
    for (const slot of mirOccurrenceSlots(subject)) {
      const [field, vector, ordinal] = slot.fields;
      if (slot.kind !== "syntax" || field !== "elements" || vector !== "nodes" || typeof ordinal !== "number") {
        yield slot;
        continue;
      }
      yield { ...slot, read: () => {
        const child = slot.read();
        if (child?.kind === "ordinary" && child.node.kind === "BindingElement") bindingEdge = { node: child.node, ordinal };
        return child;
      } };
    }
  };
  const bindingOrdinal = (node: TirSyntaxOccurrence): number | null => {
    const edge = bindingEdge;
    bindingEdge = null;
    return edge?.node === node ? edge.ordinal : null;
  };
  let cleanup = false;
  let fallbackRegions: Map<NodeId, FallbackRegion> | null = null;
  let sources: SelectedOperandSource[] | null = null;
  let callableReads: Set<NodeId> | null = null;
  let savedCallResults: Set<NodeId> | null = null;
  let argumentTransfers: Map<NodeId, TirSelectedArguments> | null = null;
  const retainArgumentTransfers = (at: NodeId, transport: TirSelectedArguments): boolean => {
    for (let position = 0; position < transport.parameters.length; position += 1) {
      if (!admitWork(meter, 1)) return false;
      const mapping = transport.parameters[position];
      if (!argumentRequiresTransferProof(mapping)) continue;
      if (!admitWork(meter, argumentTransfers === null ? 2 : 1)) return false;
      (argumentTransfers ??= new Map()).set(at, transport);
      break;
    }
    return true;
  };
  for (const subject of indexChapterSyntax(roots(), slots, () => admitWork(meter, 1))) {
    if (subject.kind === "checked") continue;
    if (!admitWork(meter, 1)) return null;
    const node = subject.node;
    cleanup ||= node.kind === "TryStatement" && node.finallyBlock !== null;
    let region: FallbackRegion | null = null;
    if (fallbackRegions !== null) {
      if (!admitWork(meter, 1)) return null;
      region = fallbackRegions.get(node.id) ?? null;
      if (region === null && node.parent !== null) {
        if (!admitWork(meter, 1)) return null;
        region = fallbackRegions.get(node.parent) ?? null;
        if (region !== null) {
          if (!admitWork(meter, 1)) return null;
          fallbackRegions.set(node.id, region);
        }
      }
    }
    if (node.kind === "BinaryExpression" && node.tsonic.role === "short-circuit" && node.tsonic.selection.kind === "coalesce"
      && node.tsonic.selection.disposition === "dynamic") {
      if (!admitWork(meter, 2)) return null;
      const left = node.left.tsonic;
      if (left !== null && "convertedType" in left) {
        if (!admitWork(meter, fallbackRegions === null ? 4 : 3)) return null;
        (fallbackRegions ??= new Map()).set(node.right.id, { selection: node, outer: region });
        if (!admitWork(meter, sources === null ? 2 : 1)) return null;
        (sources ??= []).push(node);
      }
    }
    let payload: TirSyntaxOccurrence["tsonic"];
    if (node.kind === "PropertyAccessExpression" || node.kind === "ElementAccessExpression") {
      const value = node.tsonic;
      payload = value;
      if ("selection" in value && (value.role === "value" || value.role === "assignment-target") && value.selection.kind === "decided"
        && value.selection.decision.decision.location.kind === "accessor") {
        if (!admitWork(meter, sources === null ? 2 : 1)) return null;
        (sources ??= []).push(node);
      }
    } else payload = node.tsonic;
    if (nodes.has(node.id)) throw new TypeError("The selected source roots contain conflicting syntax occurrences.");
    const operations = new Set<string>();
    const callees = new Set<string>();
    const protocols: TirProtocol[] = [];
    const bodies = new Set<BodyId>();
    const operation = (selected: TypedOperation): void => { operations.add(texts.operation(selected)); };
    if (payload !== null) {
      if (node.kind === "ForOfStatement" && node.tsonic.role === "indexed") {
        if (!admitWork(meter, 1)) return null;
        operation(node.tsonic.advance);
      }
      if ("operation" in payload && payload.operation !== null && payload.operation.kind === "decided") operation(payload.operation.decision);
      if (node.kind === "PropertyAccessExpression" && node.tsonic.role === "string-extent") {
        if (!admitWork(meter, 1)) return null;
        const receiver = extentReceiver(node.expression, meter);
        if (receiver === null) return null;
        if (receiver.kind === "CallExpression") {
          savedCallResults = retainCallResult(savedCallResults, receiver.id, meter);
          if (savedCallResults === null) return null;
        }
        if (selectedStaticRead(receiver) !== null) {
          if (!admitWork(meter, callableReads === null ? 2 : 1)) return null;
          (callableReads ??= new Set()).add(receiver.id);
        }
      }
      if ("calculation" in payload && payload.calculation !== null && payload.calculation.kind === "decided") operation(payload.calculation.decision);
      if ("construction" in payload && payload.construction.kind === "decided") operation(payload.construction.decision);
      // Both arms of a conversion carry the operation that performs it: the conversion identity, or the core or
      // library operation that backs it.
      if ("conversion" in payload && (payload.conversion.kind === "convert" || payload.conversion.kind === "backed-convert"))
        operation(payload.conversion.operation);
      if (node.kind !== "NewExpression" && "application" in payload && payload.application !== null && payload.application.kind === "decided"
        && "callee" in payload.application.decision) {
        const selected = payload.application.decision;
        if (discoverArgumentTransfers && node.kind === "CallExpression") {
          if (!admitWork(meter, 1)) return null;
          const { parameters, completion } = selected.callee.decision;
          if (!retainArgumentTransfers(node.id, { arguments: selected.arguments, parameters, signature: completion.signature })) return null;
        }
        if (!("kind" in selected)) callees.add(texts.callee(selected.callee));
        const bound = !("kind" in selected) && selected.receiver !== null && "kind" in selected.receiver;
        if ((bound || "kind" in selected && selected.kind === "indirect") && (node.kind === "CallExpression" || node.kind === "TaggedTemplateExpression")) {
          if (!admitWork(meter, 1)) return null;
          let operand = node.kind === "CallExpression" ? node.expression : node.tag;
          while (operand.kind === "ParenthesizedExpression") {
            if (!admitWork(meter, 1)) return null;
            operand = operand.expression;
          }
          if (bound && operand.kind === "PropertyAccessExpression") {
            if (!admitWork(meter, 1)) return null;
            const receiver = extentReceiver(operand.expression, meter);
            if (receiver === null) return null;
            operand = receiver;
          }
          if (operand.kind === "Identifier" && operand.tsonic.role === "value" && operand.tsonic.resolution.kind === "local") {
            if (!admitWork(meter, callableReads === null ? 2 : 1)) return null;
            (callableReads ??= new Set()).add(operand.id);
          } else if (operand.kind === "CallExpression" && "application" in operand.tsonic
            && operand.tsonic.application.kind === "decided") {
            savedCallResults = retainCallResult(savedCallResults, operand.id, meter);
            if (savedCallResults === null) return null;
          }
        }
        const mapping = selected.callee.decision.parameters.at(-1);
        const rest = mapping?.kind === "array-rest" ? selected.arguments[mapping.parameter] : undefined;
        if (mapping?.kind === "array-rest" && rest?.kind === "rest") {
          let authored = 0;
          for (let position = 0; position < mapping.plan.operation.parts.length; position += 1) {
            if (!admitWork(meter, 1)) return null;
            const part = mapping.plan.operation.parts[position];
            if (part?.kind !== "element" || part.component === null || part.embedding.kind !== "conversion") continue;
            let actual = rest.parts[authored];
            while (actual !== undefined && actual.expression !== part.source.node) {
              if (!admitWork(meter, 1)) return null;
              actual = rest.parts[++authored];
            }
            const from = actual?.kind === "spread" ? actual.tuple?.[part.component] : undefined;
            const to = mapping.plan.operands[position];
            if (from === undefined || to === undefined) continue;
            const converted = tupleArrayElementOperation(part, from, to);
            if (converted !== null) operation(converted);
          }
        }
      }
      if (discoverArgumentTransfers && (node.kind === "NewExpression" || node.kind === "CallExpression" && "classConstruction" in payload)) {
        if (!admitWork(meter, 1)) return null;
        const plan = classConstructionOf(node);
        const selected = plan?.decision.target;
        if (plan !== null && selected?.kind === "declared" &&
          !retainArgumentTransfers(node.id, { arguments: plan.arguments, parameters: selected.parameters, signature: selected.signature })) return null;
      }
      if ("protocol" in payload && payload.protocol.kind === "decided") protocols.push(payload.protocol.decision);
      if ("protocols" in payload) {
        const offered = payload.protocols;
        for (let position = 0; position < offered.length; position += 1) {
          if (!admitWork(meter, 1)) return null;
          const protocol = offered[position];
          if (protocol !== undefined && protocol.kind === "decided") protocols.push(protocol.decision);
        }
      }
      // The bodies a node executes by a call of its own: the initializer of the binding, parameter or storage it
      // declares. A template is the body of a closure or a declaration, which a call of an internal body never runs.
      if ("initializer" in payload && payload.initializer !== null) bodies.add(payload.initializer);
      if (node.kind === "ClassStaticBlockDeclaration") bodies.add(node.tsonic.template.body);
    }
    const steps: SourceStep[][] = [];
    for (const protocol of protocols) {
      const row: SourceStep[] = [];
      const selected = protocol.steps;
      for (let position = 0; position < selected.length; position += 1) {
        if (!admitWork(meter, 1)) return null;
        const step = selected[position];
        if (step === undefined) throw new TypeError("The selected source protocol requires its actual indexed step.");
        const operationText = texts.operation(step.operation);
        const calleeText = step.callee === null ? null : texts.callee(step.callee);
        operations.add(operationText);
        if (calleeText !== null) callees.add(calleeText);
        row.push({ role: step.role, operation: operationText, callee: calleeText });
      }
      steps.push(row);
    }
    const entry: SourceNode & { suspensionOperand?: Expression<TypedPhase> | null; iteratorOperand?: Expression<TypedPhase> } = {
      node, bindingOrdinal: bindingOrdinal(node), operations, callees, protocols, steps, bodies,
    };
    if (node.kind === "YieldExpression" && !admitWork(meter, 1)) return null;
    if (node.kind === "ForOfStatement" && node.tsonic.role === "iterator") {
      if (!admitWork(meter, 2)) return null;
      const source = extentReceiver(node.expression, meter);
      if (source === null) return null;
      entry.iteratorOperand = source;
      if (source.kind === "CallExpression") {
        savedCallResults = retainCallResult(savedCallResults, source.id, meter);
        if (savedCallResults === null) return null;
      } else if (source.kind === "Identifier" && source.tsonic.role === "value" && source.tsonic.resolution.kind === "local"
        || selectedStaticRead(source) !== null) {
        if (!admitWork(meter, callableReads === null ? 2 : 1)) return null;
        (callableReads ??= new Set()).add(source.id);
      }
    }
    if (node.kind === "AwaitExpression" || node.kind === "YieldExpression" && node.asteriskToken === null) {
      if (!admitWork(meter, 2)) return null;
      const expression = node.expression;
      if (expression === null) entry.suspensionOperand = null;
      else {
        const operand = extentReceiver(expression, meter);
        if (operand === null) return null;
        entry.suspensionOperand = operand;
        if (operand.kind === "CallExpression") {
          const payload = operand.tsonic;
          if ("convertedType" in payload && payload.conversion.kind === "identity" && payload.narrowing === null) {
            savedCallResults = retainCallResult(savedCallResults, operand.id, meter);
            if (savedCallResults === null) return null;
          }
        }
      }
    }
    nodes.set(node.id, entry);
  }
  if (meter.exhausted) return null;
  const retained = callableReads;
  if (retained !== null && !admitWork(meter, 1)) return null;
  const returned = savedCallResults;
  if (returned !== null && !admitWork(meter, 1)) return null;
  return { nodes, cleanup, sources, argumentTransfers, fallbackRegions, callableReads: retained === null ? null : node => retained.has(node),
    savedCallResults: returned === null ? null : node => returned.has(node) };
}

export function validOrigin(origin: Origin): boolean {
  return Number.isSafeInteger(origin.start) && !Object.is(origin.start, -0) && origin.start >= 0
    && Number.isSafeInteger(origin.length) && !Object.is(origin.length, -0) && origin.length >= 0
    && Number.isSafeInteger(origin.start + origin.length);
}

export function isPhysicalFieldSelection(location: MemberSelection["decision"]["location"]["kind"], hasAccessor: boolean,
  use: "place" | "aggregate"): boolean {
  return !hasAccessor && (location === "data" || use === "place" && location === "static");
}

export function verifySelections(
  body: MirBody, context: MirVerificationContext, nodes: ReadonlyMap<NodeId, SourceNode>, texts: WireTexts,
  internalBody: (instance: BodyInstance) => TirBody | undefined, meter: WorkMeter, control: ControlInventory,
): readonly Violation<MirRule, MirViolationSite>[] {
  const violations: Violation<MirRule, MirViolationSite>[] = [];
  const report = (rule: MirRule, site: MirViolationSite): void => { violations.push({ rule, site, detail: [] }); };
  type ResultTransfer = {
    producer: { readonly block: BlockId; readonly destination: PlaceId; readonly from: TyId; readonly to: TyId; readonly site: MirSite } | null;
    projection: { readonly assignment: Extract<MirStatement, { readonly kind: "assign" }>; readonly position: number } | null;
  };
  let transfers: Map<BlockId, ResultTransfer> | null = null;
  const transferAt = (block: BlockId): ResultTransfer | null => {
    if (!admitWork(meter, 1)) return null;
    const known = transfers?.get(block);
    if (known !== undefined) return known;
    if (!admitWork(meter, transfers === null ? 4 : 3)) return null;
    const row: ResultTransfer = { producer: null, projection: null };
    (transfers ??= new Map()).set(block, row);
    return row;
  };
  const resultTransfers = (): ReadonlyMap<BlockId, ResultTransfer> | null => transfers;
  let classCalls: Map<NodeId, MirBlock> | null = null;
  interface ConstructionChain {
    readonly plan: TirClassConstruction;
    allocation: MirBlock | null;
    readonly actions: Map<number, MirBlock>;
  }
  let constructionChains: Map<NodeId, ConstructionChain> | null = null;
  const constructions = (): ReadonlyMap<NodeId, ConstructionChain> | null => constructionChains;
  const constructionChain = (node: NodeId, plan: TirClassConstruction): ConstructionChain => {
    const cache = constructionChains ??= new Map();
    const prior = cache.get(node);
    if (prior !== undefined) return prior;
    const chain = { plan, allocation: null, actions: new Map<number, MirBlock>() };
    cache.set(node, chain);
    return chain;
  };
  const knownNode = (node: NodeId): boolean => findSourceNode(nodes, node) !== undefined;
  const parameterDefaults = new Set<BodyId>();
  let entryFields: TirFormal[] | null = null;
  let derivedFields: TirFormal[] | null = null;
  for (const parameter of context.source.params) {
    if (parameter.tsonic.initializer !== null) parameterDefaults.add(parameter.tsonic.initializer);
    if (!("receiverField" in parameter.tsonic)) continue;
    if (!admitWork(meter, 1)) return violations;
    if (parameter.tsonic.receiverField === "entry") (entryFields ??= []).push(parameter);
    else if (parameter.tsonic.receiverField === "after-base") (derivedFields ??= []).push(parameter);
  }
  let formalStores = 0;
  let verifiedFormalStores = 0;
  let verifiedFieldBlocks: Set<BlockId> | null = null;
  const parameterFieldPrefix = (block: MirBlock | undefined, fields: readonly TirFormal[], site: MirViolationSite): boolean => {
    if (!admitWork(meter, 1)) return false;
    if (block === undefined || verifiedFieldBlocks?.has(block.id) === true) { report("operation-selected", site); return true; }
    (verifiedFieldBlocks ??= new Set()).add(block.id);
    for (let position = 0; position < fields.length; position += 1) {
      if (!admitWork(meter, 2)) return false;
      const formal = fields[position];
      const statement = block.statements[position];
      const base = statement?.kind === "assign" ? body.places[statement.place]?.base : undefined;
      if (formal === undefined || statement?.tir.node !== formal.id || statement.tir.body !== body.body
        || base?.kind !== "place" || base.projection.kind !== "initialization-field" || base.projection.placement !== "formal"
        || base.projection.field.owner !== formal.tsonic.declaration || base.projection.field.node !== formal.id) {
        report("operation-selected", { kind: "instruction", body: body.body, block: block.id, statement: position });
      } else verifiedFormalStores += 1;
    }
    return true;
  };
  const reference = (node: NodeRef, site: MirViolationSite): SourceNode | undefined => {
    if (node.body !== context.source.body) { report("cross-owner-qualified", site); return undefined; }
    const selected = findSourceNode(nodes, node.node);
    if (selected === undefined) report("tir-node-resolves", site);
    return selected;
  };
  const at = (instruction: MirSite, site: MirViolationSite): SourceNode | undefined => {
    if (!validOrigin(instruction.origin) || instruction.origin.module !== context.source.root.origin.module) report("origin-valid", site);
    return reference(instruction.tir, site);
  };
  const declarations = new Map<DefId, InferenceDeclaration | null>();
  const readDeclaration = (value: DefId): InferenceDeclaration | null => {
    const retained = declarations.get(value);
    if (retained !== undefined) return retained;
    const declaration = context.declarationOf(value);
    declarations.set(value, declaration);
    return declaration;
  };
  const definition = (value: DefId, site: MirViolationSite): void => {
    if (readDeclaration(value) === null) report("definition-resolves", site);
  };
  const families = new Map<DefId, EndpointFamily | null>();
  // Whether the two endpoints of a selection are members of the selected declaration's endpoint family with valid
  // roles. An unresolved declaration has no family to judge and is reported as unresolved by `definition`.
  const validSelection = (decision: ApplicationDecision): boolean => {
    const owner = decision.advertised.declaration;
    let family = families.get(owner);
    if (family === undefined) {
      const declaration = readDeclaration(owner);
      family = declaration === null ? null : { overloaded: hasOverloadEndpoints(declaration.endpoints),
        members: new Set(declaration.endpoints.map(endpoint => callableEndpointKey(endpoint))) };
      families.set(owner, family);
    }
    const separated = decision.advertised.declaration !== decision.api.declaration;
    if (family === null) return true;
    let implementation = false;
    if (separated) {
      if (!admitWork(meter, 1)) return false;
      const header = readDeclaration(owner);
      const api = readDeclaration(decision.api.declaration);
      implementation = header === null || api === null || isCallableFamilyPair(decision.advertised, header.family, decision.api, api.family)
        && api.endpoints.some(endpoint => callableEndpointKey(endpoint) === callableEndpointKey(decision.api));
    } else implementation = family.members.has(callableEndpointKey(decision.api));
    return family.members.has(callableEndpointKey(decision.advertised)) &&
      implementation &&
      selectedEndpointRoleFaults(family.overloaded, decision.advertised, decision.api) === 0;
  };
  const member = (selection: MemberSelection, site: MirViolationSite): void => {
    for (const selected of selection.decision.selectedDeclarations) definition(selected, site);
    if (selection.decision.primary !== null) definition(selection.decision.primary, site);
  };
  type ConversionSite = Extract<MirRvalue, { kind: "convert" }> | Extract<MirTerminator, { kind: "invoke" }>;
  const projectedConversion = (selected: TypedOperation, node: TirSyntaxOccurrence, producer: ConversionSite, offered: string): boolean => {
    if (node.kind !== "CallExpression" && node.kind !== "NewExpression") return false;
    if (node.kind === "CallExpression" && !("application" in node.tsonic) && !("classConstruction" in node.tsonic)) return false;
    if (!admitWork(meter, 1)) return false;
    const identity = selected.decision.operation;
    const call = node.kind === "CallExpression" && "application" in node.tsonic ? node.tsonic.application : null;
    const plan = call === null ? classConstructionOf(node) : null;
    if (identity.kind !== "native-sum-injection" && (identity.kind !== "conversion" || identity.embedding.kind !== "conversion")
      || call?.kind !== "decided" && plan?.decision.target.kind !== "declared") return false;
    if (!admitWork(meter, 2)) return false;
    const selector = identity.kind === "conversion" && identity.embedding.kind === "conversion" ? identity.embedding.proof.steps[0]?.to.path[0] : null;
    const parameter = identity.kind === "native-sum-injection" ? identity.parameter : selector?.kind === "parameter" ? selector.index : null;
    if (parameter === null) return false;
    const from = identity.kind === "native-sum-injection" ? identity.injection.from : identity.from;
    if (!admitWork(meter, 3)) return false;
    const selectedArguments = call?.kind === "decided"
      ? { arguments: call.decision.arguments, parameters: call.decision.callee.decision.parameters,
        signature: call.decision.callee.decision.completion.signature }
      : plan?.decision.target.kind === "declared"
        ? { arguments: plan.arguments, parameters: plan.decision.target.parameters, signature: plan.decision.target.signature } : null;
    if (selectedArguments === null) return false;
    const mapped = selectedArguments.parameters[parameter];
    const arguments_ = node.arguments;
    const syntax = (mapped?.kind === "converted-argument" || mapped?.kind === "sum-argument") && arguments_ !== null && !("kind" in arguments_)
      ? arguments_.nodes[mapped.argument] : undefined;
    if (mapped?.kind !== "converted-argument" && mapped?.kind !== "sum-argument" || syntax === undefined) return false;
    if (producer.kind === "invoke" && !admitWork(meter, 2)) return false;
    const operand = producer.kind === "invoke" ? producer.operands[0] : producer.operand;
    if (operand === undefined) return false;
    const place = operand.kind === "place" ? body.places[operand.place] : undefined;
    if (mapped.component === null) {
      if (syntax.kind === "SpreadElement" || (operand.kind === "constant" ? body.constants[operand.constant]?.type : place?.storage) !== from) return false;
      if (syntax.kind === "Identifier" && syntax.tsonic.role === "value" && syntax.tsonic.resolution.kind === "local") {
        const qualified = place?.base.kind === "local" ? body.locals[place.base.local]?.source : undefined;
        const expected = syntax.tsonic.resolution.local;
        if (qualified?.body !== expected.body || qualified.local !== expected.local) return false;
      }
    } else if (syntax.kind !== "SpreadElement" || place?.base.kind !== "place" || place.base.tir.body !== body.body
      || place.base.tir.node !== syntax.id || place.base.projection.kind !== "element"
      || place.base.projection.index !== mapped.component || place.storage !== from) return false;
    const required = callArgumentOperation(selectedArguments, { body: body.body, node: node.id }, parameter);
    return required !== null && offered === texts.operation(required);
  };
  const operation = (selected: TypedOperation, source: SourceNode | undefined, site: MirViolationSite, producer: ConversionSite | null = null): void => {
    // One finding per operation occurrence: it differs from its source, or one of its call steps is not a valid selection.
    let selection = false;
    if (source !== undefined) {
      const offered = texts.operation(selected);
      selection = !source.operations.has(offered) && (producer === null || !projectedConversion(selected, source.node, producer, offered));
      if (meter.exhausted) return;
    }
    if (selected.decision.operation.kind === "native-sum-projection") selection = true;
    if (selection) report("operation-selected", site);
    if (selected.permissionScope !== null && !knownNode(selected.permissionScope)) report("tir-node-resolves", site);
    const identity = selected.decision.operation;
    if (identity.kind === "library" || identity.kind === "core") definition(identity.declaration, site);
    if (identity.kind === "array-extent" || identity.kind === "string-extent") definition(identity.declaration.owner, site);
    if (identity.kind === "class-test") {
      definition(identity.target.owner, site);
      if (identity.qualifier.body !== body.body || !knownNode(identity.qualifier.node)) report("tir-node-resolves", site);
    }
    if (identity.kind === "protocol") for (const step of identity.steps) {
      if (step.operation.kind === "core") definition(step.operation.declaration, site);
      if (step.operation.kind === "call") {
        definition(step.operation.application.api.declaration, site);
        definition(step.operation.application.advertised.declaration, site);
        if (!selection && !validSelection(step.operation.application)) {
          selection = true;
          report("operation-selected", site);
        }
      }
    }
  };
  const callee = (selected: ResolvedCallee, source: SourceNode | undefined, site: MirViolationSite): void => {
    // One finding per callee occurrence: it differs from its source, or it is not a valid selection of its family.
    if (source !== undefined && !source.callees.has(texts.callee(selected)) || !validSelection(selected.decision))
      report("operation-selected", site);
    definition(selected.decision.api.declaration, site);
    definition(selected.decision.advertised.declaration, site);
  };
  for (const constant of body.constants) {
    if (constant === undefined) continue;
    const site: MirViolationSite = { kind: "constant", body: body.body, constant: constant.id };
    if (constant.value.kind !== "observation") continue;
    chargeWork(meter, 1);
    if (meter.exhausted) return [];
    const source = reference(constant.value.at, site);
    if (source === undefined) continue;
    const observation = layoutObservationOf(source.node);
    if (observation === null || !Object.is(rawValueTypeOf(observation), constant.type)) report("observation-source-exact", site);
  }
  for (const place of body.places) {
    if (place === undefined || place.base.kind !== "place" && place.base.kind !== "checked") continue;
    const site: MirViolationSite = { kind: "place", body: body.body, place: place.id };
    // Every projected place names the node of the typed body whose access it implements.
    reference(place.base.tir, site);
    if (place.base.projection.kind === "field") member(place.base.projection.member, site);
    else if (place.base.projection.kind === "initialization-field") definition(place.base.projection.field.owner, site);
  }
  for (const block of body.blocks) {
    if (block === undefined) continue;
    at(block, { kind: "block", body: body.body, block: block.id });
    for (const [position, statement] of block.statements.entries()) {
      const site: MirViolationSite = { kind: "instruction", body: body.body, block: block.id, statement: position };
      const source = at(statement, site);
      if (statement.kind !== "assign") continue;
      const value = statement.value;
      if (entryFields !== null || derivedFields !== null) {
        if (!admitWork(meter, 1)) return violations;
        const base = body.places[statement.place]?.base;
        if (base?.kind === "place" && base.projection.kind === "initialization-field" && base.projection.placement === "formal")
          formalStores += 1;
      }
      if (value.kind === "convert" && value.operation.decision.operation.kind === "native-sum-projection") {
        const row = transferAt(block.id);
        if (row === null) return violations;
        if (row.projection !== null) report("operation-selected", site);
        else {
          if (!admitWork(meter, 1)) return violations;
          row.projection = { assignment: statement, position };
        }
      } else if (value.kind === "unary" || value.kind === "binary" || value.kind === "convert")
        operation(value.operation, source, site, value.kind === "convert" ? value : null);
      if (meter.exhausted) return violations;
      if (value.kind === "aggregate" && (value.aggregate.kind === "object" || value.aggregate.kind === "record")) {
        const fields = value.aggregate.fields;
        for (let fieldIndex = 0; fieldIndex < fields.length; fieldIndex += 1) {
          if (!admitWork(meter, 1)) return violations;
          const field = fields[fieldIndex];
          if (field === undefined) {
            report("operation-selected", site);
            continue;
          }
          const selection = field.member;
          const { location, getter, setter } = selection.decision;
          if (!isPhysicalFieldSelection(location.kind, getter !== null || setter !== null
            || selection.getter !== null || selection.setter !== null, "aggregate")) report("operation-selected", site);
          member(selection, site);
        }
      }
      if (value.kind === "closure" && source !== undefined) {
        if (source.node.kind !== "ArrowFunction" && source.node.kind !== "FunctionExpression") report("operation-selected", site);
        else {
          // The captured locals of the typed closure are the ones its outcome names: the rows of its decision, or the saved
          // evidence of the deferred closure rule. They are read where they stand, by position.
          const selected = source.node.tsonic;
          const outcome = selected.closure;
          const named = outcome.kind === "decided" ? outcome.decision.captures
            : outcome.deferred.invocation.rule === "closure" ? outcome.deferred.invocation.input.captures : null;
          if (outcome.kind === "decided" && outcome.decision.captures.length === 0) {
            if (!admitWork(meter, 2)) return violations;
            if (outcome.decision.execution.kind !== "pure" || context.selectedNativeFacts.captureFreeCallableCreation !== "native-value"
              || selected.callable.template?.dependence !== "parametric" || value.instance.bindings.kind !== "parametric")
              report("operation-selected", site);
          }
          if (selected.callable.template === null || value.instance.body !== selected.callable.template.body
            || named === null || named.length !== value.captures.length) report("capture-location-exact", site);
          for (const [index, capture] of value.captures.entries()) {
            const expected = named?.[index]?.local;
            if (expected === undefined || expected.body !== capture.local.body || !Object.is(expected.local, capture.local.local)) report("capture-location-exact", site);
            const selectedMode = outcome.kind === "decided" ? outcome.decision.captures[index]?.capture : null;
            if (selectedMode !== undefined && capture.capture !== selectedMode) report("local-storage-exact", site);
            else if (capture.capture === null && body.bindings.kind !== "parametric") report("local-storage-exact", site);
          }
        }
      }
    }
    const site: MirViolationSite = { kind: "instruction", body: body.body, block: block.id, statement: null };
    const source = at(block.terminator, site);
    if (derivedFields !== null && block.terminator.kind === "goto" && source?.node.kind === "CallExpression") {
      if (!admitWork(meter, 1)) return violations;
      const plan = classConstructionOf(source.node);
      if (plan?.decision.execution.kind === "base-initialization" && plan.steps.length === 0
        && !parameterFieldPrefix(body.blocks[block.terminator.target], derivedFields, site)) return violations;
    }
    if (block.terminator.kind === "invoke") operation(block.terminator.operation, source, site, block.terminator);
    if (block.terminator.kind === "class-allocate" && source !== undefined) {
      if (!admitWork(meter, 1)) return violations;
      const plan = classConstructionOf(source.node);
      if (plan !== null && plan.steps.length !== 0) constructionChain(source.node.id, plan).allocation = block;
    }
    if (block.terminator.kind === "call") {
      // An internal body is executed only where the typed body places it: at the node that names that body, or, for
      // the default of a parameter of this body, in the entry that omits the parameter.
      if (block.terminator.callee.kind === "construction") {
        if (!admitWork(meter, 3)) return violations;
        const call = block.terminator;
        const selected = block.terminator.callee;
        const plan = classConstructionOf(source?.node);
        const step = plan !== null && densePosition(selected.placement, plan.steps.length) ? plan.steps[selected.placement] : undefined;
        if (source === undefined || plan === null || step === undefined || call.step !== null) {
          report("operation-selected", site);
          continue;
        }
        const expectedInstance = step.kind === "initialize-field" ? step.initializer : step.execution.instance;
        const provided = step.kind === "initialize-field" ? 0 : step.execution.provided;
        const target = internalBody(selected.execution.instance);
        if (meter.exhausted) return violations;
        const expected = internalBody(expectedInstance);
        if (meter.exhausted) return violations;
        if (target === undefined || target !== expected || target.captures.length !== 0 || selected.execution.provided !== provided) {
          report("operation-selected", site);
        } else if (step.kind === "invoke-constructor") {
          const result = context.types.terms[target.completion];
          if (plan.decision.target.kind !== "declared" || target.signature !== plan.decision.target.signature
            || target.classReceiver?.storage !== plan.decision.target.instance || result?.kind !== "intrinsic" || result.intrinsic !== "void")
            report("operation-selected", site);
        } else {
          if (!admitWork(meter, 3)) return violations;
          const destination = call.destination === null ? undefined : body.places[call.destination];
          const base = destination?.base;
          const signature = context.types.signatures[target.signature];
          if (target.owner !== step.declaration.owner || target.classReceiver === undefined || signature?.result !== target.completion
            || signature.receiver !== null || signature.parameters.length !== 0 || base?.kind !== "place"
            || base.projection.kind !== "initialization-field" || base.projection.placement !== selected.placement
            || base.projection.field.owner !== step.declaration.owner || base.projection.field.node !== step.declaration.node
            || base.tir.body !== call.tir.body || base.tir.node !== call.tir.node || destination?.storage !== target.completion
            || call.receiver?.kind !== "place" || base.place !== call.receiver.place)
            report("operation-selected", site);
        }
        const chain = constructionChain(source.node.id, plan);
        if (chain.actions.has(selected.placement)) report("operation-selected", site);
        else chain.actions.set(selected.placement, block);
      } else if (block.terminator.callee.kind === "indirect") {
        if (!admitWork(meter, 2)) return violations;
        const call = block.terminator;
        const resolution = block.terminator.callee.resolution;
        const syntax = source?.node;
        const operand = syntax?.kind === "CallExpression" ? syntax.expression : syntax?.kind === "TaggedTemplateExpression" ? syntax.tag : null;
        const application = (syntax?.kind === "CallExpression" || syntax?.kind === "TaggedTemplateExpression") && "application" in syntax.tsonic
          && syntax.tsonic.application.kind === "decided" ? syntax.tsonic.application.decision : null;
        let exact = application !== null && "kind" in application && application.kind === "indirect" && operand?.id === resolution.operand;
        if (exact && application !== null && "kind" in application && application.kind === "indirect" && application.callee !== resolution) {
          const admitted = (work: number) => admitWork(meter, work);
          const expected = texts.indirectCallee(application.callee, admitted);
          if (expected === null) return violations;
          const actual = texts.indirectCallee(resolution, admitted);
          if (actual === null || !admitted(expected.length + actual.length)) return violations;
          exact = actual === expected;
        }
        if (!exact || !validSelection(resolution.decision) || call.step !== null) report("operation-selected", site);
        if (call.receiver !== null) report("call-receiver-exact", site);
        definition(resolution.decision.api.declaration, site);
        definition(resolution.decision.advertised.declaration, site);
      } else if (block.terminator.callee.kind === "virtual") {
        if (!admitWork(meter, 1)) return violations;
        const call = block.terminator;
        const slot = block.terminator.callee.slot;
        const syntax = source?.node;
        const application = syntax?.kind === "CallExpression" && "application" in syntax.tsonic
          && syntax.tsonic.application.kind === "decided" ? syntax.tsonic.application.decision : null;
        let exact = application !== null && "kind" in application && application.kind === "virtual";
        if (application !== null && "kind" in application && application.kind === "virtual" && application.callee !== slot) {
          const admitted = (work: number) => admitWork(meter, work);
          const expected = texts.virtualCallee(application.callee, admitted);
          if (expected === null) return violations;
          const actual = texts.virtualCallee(slot, admitted);
          if (actual === null || !admitted(expected.length + actual.length)) return violations;
          exact = actual === expected;
        }
        if (!exact || !validSelection(slot.decision) || call.step !== null) report("operation-selected", site);
        if (call.receiver?.kind !== "place") report("call-receiver-exact", site);
        definition(slot.decision.api.declaration, site);
        definition(slot.decision.advertised.declaration, site);
      } else if (block.terminator.callee.kind === "iterator") {
        const admit = (units: number) => admitWork(meter, units);
        if (!admit(7)) return violations;
        const call = block.terminator;
        const selected = block.terminator.callee;
        const role = selected.role;
        const syntax = source?.node;
        const calls = syntax?.kind === "ForOfStatement" && syntax.tsonic.role === "iterator" ? syntax.tsonic.calls : null;
        let expected: IteratorCallDecision | null = null;
        if (calls !== null && typeof role === "string") expected = role === "close" ? calls.close?.call ?? null : calls[role];
        else if (calls !== null && typeof role !== "string") {
          if (!admit(4)) return violations;
          const reads = calls.reads;
          const { arm, member } = role;
          let start = 0;
          let end = reads.length;
          while (start < end) {
            if (!admit(3)) return violations;
            const middle = start + Math.floor((end - start) / 2);
            const read = reads[middle];
            if (read === undefined) break;
            const ordinal = read.arm;
            if (Object.is(ordinal, arm) && read.member === member) {
              if (!admit(1)) return violations;
              expected = read.getter;
              break;
            }
            if (ordinal < arm || ordinal === arm && member === "value") start = middle + 1;
            else end = middle;
          }
        }
        const actual = selected.selection;
        let exact = expected !== null && call.step === null;
        if (expected !== null && expected !== actual) {
          const expectedKey = texts.iterator(expected, admit);
          if (expectedKey === null) return violations;
          const actualKey = texts.iterator(actual, admit);
          if (actualKey === null || !admit(expectedKey.length + actualKey.length)) return violations;
          exact &&= expectedKey === actualKey;
        }
        if (!exact) report("operation-selected", site);
        definition(actual.endpoint.declaration, site);
      } else if (block.terminator.callee.kind === "accessor") {
        if (!admitWork(meter, 2)) return violations;
        const call = block.terminator;
        const selected = block.terminator.callee;
        const syntax = source?.node;
        const payload = syntax?.kind === "PropertyAccessExpression" || syntax?.kind === "ElementAccessExpression" ? syntax.tsonic : null;
        const member = payload !== null && "selection" in payload && (payload.role === "value" || payload.role === "assignment-target")
          && payload.selection.kind === "decided" ? payload.selection.decision : null;
        const expected = member?.[selected.role];
        const endpoint = member?.decision[selected.role];
        let exact = expected != null && endpoint != null && member?.decision.location.kind === "accessor";
        if (exact && endpoint != null && expected != null) {
          const admitted = (work: number) => admitWork(meter, work);
          if (endpoint !== selected.endpoint) {
            const actualKey = texts.endpoint(selected.endpoint, admitted);
            const expectedKey = texts.endpoint(endpoint, admitted);
            if (actualKey === null || expectedKey === null || !admitted(actualKey.length + expectedKey.length)) return violations;
            exact = actualKey === expectedKey;
          }
          if (exact && expected !== selected.application) {
            const actualKey = texts.accessor(selected.application, admitted);
            const expectedKey = texts.accessor(expected, admitted);
            if (actualKey === null || expectedKey === null || !admitted(actualKey.length + expectedKey.length)) return violations;
            exact = actualKey === expectedKey;
          }
        }
        if (!exact || call.step !== null) report("operation-selected", site);
        if (call.receiver?.kind !== "place") report("call-receiver-exact", site);
        definition(selected.endpoint.declaration, site);
      } else if (block.terminator.callee.kind !== "body") {
        const syntax = source?.node;
        if (syntax?.kind === "CallExpression" && "application" in syntax.tsonic && syntax.tsonic.application.kind === "decided"
          && ("kind" in syntax.tsonic.application.decision || syntax.tsonic.application.decision.receiver !== null || block.terminator.receiver !== null)) {
          if (!admitWork(meter, 1)) return violations;
          const applied = syntax.tsonic.application.decision;
          if ("kind" in applied || (applied.receiver !== null && "kind" in applied.receiver
            ? block.terminator.callee.kind !== "direct" || block.terminator.callee.resolution.activation !== null || block.terminator.receiver?.kind !== "place"
            : block.terminator.receiver !== null))
            report("call-receiver-exact", site);
        }
        callee(block.terminator.callee.resolution, source, site);
        const call = block.terminator;
        const resolution = call.callee.kind === "direct" ? call.callee.resolution : null;
        const forwarding = resolution?.forwarding;
        if (resolution !== null && forwarding !== undefined) {
          if (!admitWork(meter, 1)) return violations;
          if (context.selectedNativeFacts.nonOptionalSumProjection !== "known-arm" || call.step !== null) report("operation-selected", site);
          if (call.destination !== null) {
            const normal = control[block.id]?.[0];
            if (normal?.kind !== "normal" || normal.destination !== call.destination) report("operation-selected", site);
            else {
              const row = transferAt(normal.target);
              if (row === null) return violations;
              if (row.producer !== null) report("operation-selected", site);
              else {
                if (!admitWork(meter, 1)) return violations;
                row.producer = { block: block.id, destination: call.destination, from: forwarding.physical, to: resolution.decision.result, site: call };
              }
            }
          }
        }
      } else {
        const selected = block.terminator.callee;
        if (source !== undefined && !source.bodies.has(selected.instance.body)
          && !parameterDefaults.has(selected.instance.body)) report("operation-selected", site);
        const target = internalBody(selected.instance);
        if (meter.exhausted) return violations;
        const authored = source?.node;
        if (authored?.kind === "ClassStaticBlockDeclaration" || authored?.kind === "PropertyDeclaration") {
          if (!admitWork(meter, 1)) return violations;
          (classCalls ??= new Map()).set(authored.id, block);
          const expected = authored.kind === "ClassStaticBlockDeclaration" ? authored.tsonic.template.body
            : authored.tsonic.placement === "static" ? authored.tsonic.initializer : null;
          const root = authored.kind === "ClassStaticBlockDeclaration" ? authored.body : authored.initializer;
          if (expected !== selected.instance.body || target === undefined || target.root !== root
            || block.terminator.receiver !== null || target.params.length !== 0) report("operation-selected", site);
        }
        if (target === undefined || target.captures.length !== selected.captures.length) report("capture-location-exact", site);
        const receiver = block.terminator.receiver;
        if (target?.classReceiver !== undefined || receiver !== null) {
          if (!admitWork(meter, 2)) return violations;
          const expected = target?.classReceiver;
          const actual = context.source.classReceiver;
          const place = receiver?.kind === "place" ? body.places[receiver.place] : undefined;
          const local = place?.base.kind === "local" ? body.locals[place.base.local] : undefined;
          if (expected === undefined || actual?.storage !== expected.storage || local?.role.kind !== "receiver"
            || local.storage !== expected.storage || actual.declaration.owner !== expected.declaration.owner
            || actual.declaration.node !== expected.declaration.node)
            report("call-receiver-exact", site);
        }
        for (const [index, capture] of selected.captures.entries()) {
          const expected = target?.captures[index];
          if (expected === undefined || expected.local.body !== capture.local.body || expected.local.local !== capture.local.local)
            report("capture-location-exact", site);
          if (expected !== undefined && expected.capture !== capture.capture
            || capture.capture === null && body.bindings.kind !== "parametric") report("local-storage-exact", site);
        }
      }
    }
  }
  const realized = resultTransfers();
  if (realized !== null) {
    for (const [target, row] of realized) {
      if (!admitWork(meter, 2)) return violations;
      const { producer, projection } = row;
      const site: MirViolationSite = { kind: "instruction", body: body.body, block: target, statement: projection?.position ?? null };
      const assignment = projection?.assignment;
      const value = assignment?.value;
      if (producer === null || projection === null || assignment === undefined || value?.kind !== "convert") {
        report("operation-selected", site);
        continue;
      }
      if (!admitWork(meter, 12)) return violations;
      const physical = body.places[producer.destination]?.base;
      const projected = body.places[assignment.place]?.base;
      const begin = body.blocks[target]?.statements[0];
      const { decision, permissionScope } = value.operation;
      const identity = decision.operation;
      if (projection.position !== 1 || assignment.step !== null || assignment.tir.body !== producer.site.tir.body
        || assignment.tir.node !== producer.site.tir.node || physical?.kind !== "local" || projected?.kind !== "local"
        || body.locals[physical.local]?.role.kind !== "temporary" || body.locals[projected.local]?.role.kind !== "temporary"
        || physical.local === projected.local || begin?.kind !== "storage-live" || begin.local !== projected.local
        || value.operand.kind !== "place" || value.operand.place !== producer.destination || value.to !== producer.to
        || identity.kind !== "native-sum-projection" || identity.from !== producer.from || identity.to !== producer.to
        || decision.kind !== "selected" || decision.operands.length !== 1 || decision.operands[0] !== producer.from
        || decision.result !== producer.to || decision.execution.kind !== "pure" || permissionScope !== null)
        report("operation-selected", site);
    }
    for (let position = 0; position < control.length; position += 1) {
      if (!admitWork(meter, 2)) return violations;
      const terminator = body.blocks[position]?.terminator;
      if (terminator?.kind === "cleanup-enter" && realized.has(terminator.continuation))
        report("operation-selected", { kind: "instruction", body: body.body, block: terminator.continuation, statement: null });
      const edges = control[position];
      if (edges === undefined) continue;
      for (let edgePosition = 0; edgePosition < edges.length; edgePosition += 1) {
        if (!admitWork(meter, 2)) return violations;
        const edge = edges[edgePosition];
        if (edge === undefined) continue;
        const producer = realized.get(edge.target)?.producer;
        if (producer != null && (producer.block !== position || edgePosition !== 0))
          report("operation-selected", { kind: "instruction", body: body.body, block: edge.target, statement: null });
      }
    }
    for (let position = 0; position < body.entries.length; position += 1) {
      if (!admitWork(meter, 2)) return violations;
      const entry = body.entries[position];
      if (entry !== undefined && realized.has(entry.block))
        report("operation-selected", { kind: "instruction", body: body.body, block: entry.block, statement: null });
    }
  }
  const chains = constructions();
  if (chains !== null) for (const chain of chains.values()) {
    if (!admitWork(meter, 1)) return violations;
    const allocation = chain.allocation;
    const anchor = allocation ?? chain.actions.values().next().value;
    if (anchor === undefined) continue;
    const site: MirViolationSite = { kind: "instruction", body: body.body, block: anchor.id, statement: null };
    if ((allocation !== null) !== (chain.plan.decision.execution.kind === "allocation")
      || chain.actions.size !== chain.plan.steps.length) { report("operation-selected", site); continue; }
    let previous: BlockId | null = allocation?.terminator.kind === "class-allocate" ? allocation.terminator.next : null;
    const receiver = allocation?.terminator.kind === "class-allocate" ? allocation.terminator.destination : null;
    for (let position = 0; position < chain.plan.steps.length; position += 1) {
      if (!admitWork(meter, 1)) return violations;
      const action = chain.actions.get(position);
      if (action?.terminator.kind !== "call" || previous !== null && (previous !== action.id || action.statements.length !== 0)
        || receiver !== null && (action.terminator.receiver?.kind !== "place" || action.terminator.receiver.place !== receiver)) {
        report("operation-selected", site);
        break;
      }
      previous = action.terminator.next;
    }
    if (derivedFields !== null && chain.plan.decision.execution.kind === "base-initialization"
      && previous !== null && !parameterFieldPrefix(body.blocks[previous], derivedFields, site)) return violations;
  }
  if (entryFields !== null && !parameterFieldPrefix(body.blocks[0], entryFields, { kind: "body", body: body.body })) return violations;
  if (formalStores !== verifiedFormalStores) report("operation-selected", { kind: "body", body: body.body });
  if (classCalls !== null && context.source.root.kind === "SourceFile") {
    const root = context.source.root;
    for (let statement = 0; statement < root.statements.nodes.length; statement += 1) {
      if (!admitWork(meter, 1)) return violations;
      const slot = root.statements.nodes[statement];
      if (slot?.kind !== "ready-statement" || slot.node.kind !== "ClassDeclaration") continue;
      let previous: MirBlock | null = null;
      let missing = false;
      const members = slot.node.members.nodes;
      for (let position = 0; position < members.length; position += 1) {
        if (!admitWork(meter, 1)) return violations;
        const member = members[position];
        if (member?.kind !== "ClassStaticBlockDeclaration" &&
          (member?.kind !== "PropertyDeclaration" || member.tsonic.placement !== "static" || member.tsonic.initializer === null)) continue;
        const current = classCalls.get(member.id);
        if (current === undefined) { missing = true; continue; }
        if (previous !== null && (previous.terminator.kind !== "call" || previous.terminator.next !== current.id))
          report("operation-selected", { kind: "instruction", body: body.body, block: current.id, statement: null });
        previous = current;
      }
      if (missing && previous !== null)
        report("operation-selected", { kind: "instruction", body: body.body, block: previous.id, statement: null });
    }
  }
  return violations;
}
