import type { Violation } from "../diag/contract.js";
import type { BlockId, LocalId, NodeId, PlaceId, TyId } from "../ids/contract.js";
import type { NativeArrayConstructionOperation } from "../ir-infer/contract.js";
import type { TypeTable } from "../ir-types/contract.js";
import type { MirBody, MirOperand, MirRule, MirStatement, MirTerminator, MirUnwind, MirViolationSite } from "./contract.js";
import { classConstructionOf, tupleArrayElementOperation } from "../ir-tir/index.js";
import { admitWork, densePosition, edgePosition, findSourceNode, reversePostorder } from "./verify-control.js";
import type { ControlFlow, SourceNode, WireTexts, WorkMeter } from "./verify-control.js";
import type { PlaceLocation } from "./verify-storage.js";

interface Stage {
  readonly start: Extract<MirTerminator, { readonly kind: "array-start" }>;
  readonly parts: NativeArrayConstructionOperation["parts"];
  readonly operands: readonly TyId[];
}

interface ActiveStage {
  readonly stage: Stage;
  readonly nextPart: number;
  readonly parent: ActiveStage | null;
}

function agreesWithFailure(failure: NativeArrayConstructionOperation["extentFailure"], transfer: MirUnwind): boolean {
  return failure === "abort" ? transfer.kind === "abort"
    : transfer.kind === "escape" || transfer.kind === "handler" || transfer.kind === "carry";
}

function sameTransfer(first: MirUnwind, second: MirUnwind): boolean {
  if (first.kind === "handler") return second.kind === "handler" && first.target === second.target && first.exception === second.exception;
  if (first.kind === "carry") return second.kind === "carry" && first.target === second.target;
  return first.kind === second.kind;
}

export function verifyArrayInitialization(body: MirBody, nodes: ReadonlyMap<NodeId, SourceNode>, types: TypeTable,
  places: ReadonlyMap<number, PlaceLocation>, control: ControlFlow, texts: WireTexts, meter: WorkMeter): readonly Violation<MirRule, MirViolationSite>[] {
  const violations: Violation<MirRule, MirViolationSite>[] = [];
  const reject = (block: BlockId, statement: number | null, reason: string): void => {
    violations.push({ rule: "array-initialization-exact", site: { kind: "instruction", body: body.body, block, statement },
      detail: [{ kind: "text", value: reason }] });
  };
  const typeOf = (value: MirOperand): TyId | undefined => {
    if (value.kind === "place") {
      const place = densePosition(value.place, body.places.length) ? body.places[value.place] : undefined;
      return place?.id === value.place ? place.storage : undefined;
    }
    const constant = densePosition(value.constant, body.constants.length) ? body.constants[value.constant] : undefined;
    return constant?.id === value.constant ? constant.type : undefined;
  };
  if (!admitWork(meter, 3)) return [];
  const stages = new Map<BlockId, Stage>();
  const occurrences = new Set<NodeId>();
  const temporaries = new Set<LocalId>();
  let restStages: Map<NodeId, PlaceId> | null = null;
  let restPlaces: Set<PlaceId> | null = null;
  let projected: {
    readonly writers: Map<LocalId, Extract<MirStatement, { readonly kind: "assign" }> | null>;
    readonly uses: { readonly stage: Stage; readonly row: Extract<MirStatement, { readonly kind: "array-element" }>;
      readonly block: BlockId; readonly statement: number }[];
  } | null = null;
  for (let index = 0; index < body.blocks.length; index += 1) {
    if (!admitWork(meter, 1)) return [];
    const block = body.blocks[index];
    if (block === undefined || block.terminator.kind !== "array-start") continue;
    const start = block.terminator;
    const node = start.tir.body === body.body ? findSourceNode(nodes, start.tir.node)?.node : undefined;
    const construction = node?.kind === "ArrayLiteralExpression" && node.tsonic.role === "value" ? node.tsonic.construction : null;
    const application = node?.kind === "CallExpression" && "application" in node.tsonic ? node.tsonic.application : null;
    const target = classConstructionOf(node)?.decision.target;
    const mapping = target?.kind === "declared" ? target.parameters.at(-1)
      : application?.kind === "decided" ? application.decision.callee.decision.parameters.at(-1) : undefined;
    const rest = mapping?.kind === "array-rest" ? mapping : null;
    const decision = rest?.plan ?? (construction?.kind === "decided" ? construction.decision.decision : null);
    const operation = decision?.operation;
    if (decision === null || operation?.kind !== "exact-array-construction" || decision.execution.kind !== "array-initialization") {
      reject(block.id, null, "construction");
      continue;
    }
    if (!admitWork(meter, 1 + operation.parts.length)) return [];
    const place = densePosition(start.place, body.places.length) ? body.places[start.place] : undefined;
    const local = place?.id === start.place && place.base.kind === "local" ? places.get(start.place)?.root : undefined;
    const result = densePosition(decision.result, types.terms.length) ? types.terms[decision.result] : undefined;
    if (local == null || local.role.kind !== "temporary" || local.mode !== "local" || local.source !== null
      || result?.kind !== "array" || local.storage !== decision.result || place?.storage !== decision.result
      || temporaries.has(local.id) || occurrences.has(start.tir.node)) {
      reject(block.id, null, "backing");
      continue;
    }
    let rangeIndex = -1;
    for (let position = 0; position < operation.parts.length; position += 1) {
      const part = operation.parts[position];
      if (part?.kind === "spread" && rangeIndex === -1) rangeIndex = position;
      if (part?.kind === "element" && part.component !== null && projected === null) {
        if (!admitWork(meter, 3)) return [];
        projected = { writers: new Map(), uses: [] };
      }
    }
    const range = start.range;
    if (rangeIndex < 0 ? range !== null : range === null || typeOf(range) !== decision.operands[rangeIndex]
      || operation.holding === "in-place" && range.kind !== "place"
      || range.kind === "place" && places.get(range.place)?.root === local) {
      reject(block.id, null, "range");
      continue;
    }
    if (!agreesWithFailure(operation.extentFailure, start.extentFailure) || !agreesWithFailure(operation.allocationFailure, start.allocationFailure)
      || operation.extentFailure === operation.allocationFailure && !sameTransfer(start.extentFailure, start.allocationFailure)) {
      reject(block.id, null, "failure");
      continue;
    }
    const prefix = rangeIndex < 0 ? 0 : rangeIndex + 1;
    if (prefix !== 0) {
      if (!admitWork(meter, 1)) return [];
      const successor = control.fixed[index]?.[0];
      const next = successor?.kind === "normal" ? successor.target : undefined;
      const statements = next !== undefined && densePosition(next, body.blocks.length) ? body.blocks[next]?.statements : undefined;
      for (let part = 0;;) {
        const row = statements?.[part];
        if (row?.kind !== (part === rangeIndex ? "array-range" : "array-element") || row.start !== block.id || row.part !== part) {
          reject(block.id, null, "range-prefix");
          break;
        }
        part += 1;
        if (part === prefix) break;
        if (!admitWork(meter, 1)) return [];
      }
    }
    if (!admitWork(meter, 4)) return [];
    if (rest !== null) {
      if (!admitWork(meter, restStages === null ? 4 : 2)) return [];
      restStages ??= new Map();
      restPlaces ??= new Set();
      restStages.set(start.tir.node, start.place);
      restPlaces.add(start.place);
    }
    stages.set(block.id, { start, parts: operation.parts, operands: decision.operands });
    temporaries.add(local.id);
    occurrences.add(start.tir.node);
  }
  for (let index = 0; index < body.blocks.length; index += 1) {
    if (!admitWork(meter, 1)) return [];
    const block = body.blocks[index];
    if (block === undefined) continue;
    const call = block.terminator;
    if (call.kind === "call" && call.callee.kind !== "body") {
      const target = call.callee.kind === "construction" && call.tir.body === body.body
        ? classConstructionOf(findSourceNode(nodes, call.tir.node)?.node)?.decision.target : undefined;
      const mapping = call.callee.kind === "construction" ? target?.kind === "declared" ? target.parameters.at(-1) : undefined
        : call.callee.kind === "accessor" || call.callee.kind === "iterator" ? undefined
          : (call.callee.kind === "virtual" ? call.callee.slot.decision : call.callee.resolution.decision).parameters.at(-1);
      let restPosition = mapping?.kind === "array-rest" ? mapping.parameter : null;
      if (call.callee.kind === "iterator" && call.arguments.length > 0) {
        if (!admitWork(meter, 1)) return [];
        const signature = types.signatures[call.callee.selection.signature];
        if (signature?.parameters.at(-1)?.kind === "rest") restPosition = signature.parameters.length - 1;
      }
      if (restPosition !== null) {
        if (!admitWork(meter, 1)) return [];
        const actual = call.arguments[restPosition];
        const place = restStages?.get(call.tir.node);
        if (actual?.kind !== "value" || actual.passing !== "by-value" || actual.operand.kind !== "place"
          || place === undefined || actual.operand.place !== place) reject(block.id, null, "rest-backing");
      }
    }
    for (let position = 0; position < block.statements.length; position += 1) {
      if (!admitWork(meter, 1)) return [];
      const row = block.statements[position];
      if (row === undefined) continue;
      if (row.kind === "assign") {
        if (restPlaces?.has(row.place) === true) reject(block.id, position, "rest-overwrite");
        if (projected !== null) {
          if (!admitWork(meter, 1)) return [];
          const root = places.get(row.place)?.root;
          if (root?.role.kind === "temporary") {
            if (!admitWork(meter, 1)) return [];
            projected.writers.set(root.id, projected.writers.has(root.id) ? null : row);
          }
        }
        continue;
      }
      if (row.kind === "storage-live" || row.kind === "storage-dead") {
        if (temporaries.has(row.local)) reject(block.id, position, "ordinary-marker");
        continue;
      }
      const stage = stages.get(row.start);
      if (stage === undefined || row.tir.body !== body.body) {
        reject(block.id, position, "stage");
      } else if (row.kind === "array-finish") {
        if (row.tir.node !== stage.start.tir.node) reject(block.id, position, "finish-occurrence");
      } else {
        const part = densePosition(row.part, stage.parts.length) ? stage.parts[row.part] : undefined;
        if (part?.source.body !== body.body || part.source.node !== row.tir.node
          || part.kind !== (row.kind === "array-element" ? "element" : "spread")
          || row.kind === "array-element" && typeOf(row.operand) !== stage.operands[row.part]) {
          reject(block.id, position, "part");
        } else if (row.kind === "array-element" && part.kind === "element" && part.component !== null) {
          if (projected === null) throw new TypeError("A reached tuple write requires its admitted projection inventory.");
          if (!admitWork(meter, 1)) return [];
          projected.uses.push({ stage, row, block: block.id, statement: position });
        }
      }
    }
  }
  if (projected !== null) for (const { stage, row, block, statement } of projected.uses) {
    if (!admitWork(meter, 4)) return [];
    const part = stage.parts[row.part];
    const target = stage.operands[row.part];
    if (part?.kind !== "element" || part.component === null || target === undefined || row.operand.kind !== "place") {
      reject(block, statement, "tuple-element");
      continue;
    }
    let source = row.operand;
    let writer: Extract<MirStatement, { readonly kind: "assign" }> | null = null;
    const direct = body.places[source.place];
    if (direct?.base.kind === "local") {
      const local = places.get(source.place)?.root;
      writer = local === null || local === undefined ? null : projected.writers.get(local.id) ?? null;
      const saved = writer?.value;
      if (saved?.kind === "use" || saved?.kind === "convert") {
        if (saved.operand.kind === "place") source = saved.operand;
      }
    }
    const selected = body.places[source.place];
    const base = selected?.base;
    const typed = findSourceNode(nodes, part.source.node)?.node;
    const parent = base?.kind === "place" ? body.places[base.place] : undefined;
    const tuple = parent === undefined ? undefined : types.terms[parent.storage];
    const element = tuple?.kind === "tuple" ? tuple.elements[part.component] : undefined;
    let exact = base?.kind === "place" && base.tir.body === part.source.body && base.tir.node === part.source.node
      && base.projection.kind === "element" && Object.is(base.projection.index, part.component)
      && element?.kind === "required" && selected?.storage === element.type;
    if (exact && base?.kind === "place" && typed?.kind === "Identifier" && typed.tsonic.role === "value"
      && typed.tsonic.resolution.kind === "local") {
      const sourceLocal = places.get(base.place)?.root?.source;
      const actual = typed.tsonic.resolution.local;
      exact = sourceLocal?.body === actual.body && sourceLocal.local === actual.local;
    }
    if (exact && element?.kind === "required") {
      if (part.embedding.kind === "identity") {
        exact = element.type === target && (writer === null || writer.value.kind === "use" && writer.tir.body === part.source.body
          && writer.tir.node === part.source.node);
      } else if (writer?.value.kind === "convert" && writer.tir.body === stage.start.tir.body && writer.tir.node === stage.start.tir.node) {
        const expected = tupleArrayElementOperation(part, element.type, target);
        exact = expected !== null && texts.operation(expected) === texts.operation(writer.value.operation);
      } else exact = false;
    }
    if (!exact) reject(block, statement, "tuple-element");
  }
  if (violations.length !== 0) return violations;
  if (!admitWork(meter, 3 * control.length + control.entries.length)) return [];
  for (let position = 0; position < control.length; position += 1) {
    if (control.blockAt(position) !== undefined && !admitWork(meter, control.edgesAt(position).length)) return [];
  }
  const incoming = new Map<number, ActiveStage | null>();
  const visited = new Set<number>();
  for (const root of control.entries) incoming.set(root, null);
  for (const { position, block } of reversePostorder(control, control.entries)) {
    if (!admitWork(meter, 1)) return [];
    let active = incoming.get(position) ?? null;
    visited.add(position);
    for (let ordinal = 0; ordinal < block.statements.length; ordinal += 1) {
      if (!admitWork(meter, 1)) return [];
      const row = block.statements[ordinal];
      if (row?.kind !== "array-element" && row?.kind !== "array-range" && row?.kind !== "array-finish") continue;
      if (active === null || active.stage !== stages.get(row.start)) {
        reject(block.id, ordinal, "active-stage");
      } else if (row.kind === "array-finish") {
        if (active.nextPart !== active.stage.parts.length) reject(block.id, ordinal, "incomplete");
        active = active.parent;
      } else if (row.part !== active.nextPart) {
        reject(block.id, ordinal, "write-order");
      } else {
        if (!admitWork(meter, 1)) return [];
        active = { stage: active.stage, parent: active.parent, nextPart: active.nextPart + 1 };
      }
    }
    if (active !== null && block.terminator.kind === "return") reject(block.id, null, "partial-return");
    const start = stages.get(block.id);
    const edges = control.edgesAt(position);
    if (start !== undefined && !admitWork(meter, 1)) return [];
    const success = start === undefined ? active : { stage: start, parent: active, nextPart: 0 };
    for (let ordinal = 0; ordinal < edges.length; ordinal += 1) {
      if (!admitWork(meter, 1)) return [];
      const edge = edges[ordinal];
      if (edge === undefined) throw new TypeError("A MIR stage requires its actual indexed successor.");
      const target = edgePosition(edge);
      const next = edge.kind === "normal" || edge.kind === "resume" ? success : null;
      const previous = incoming.get(target);
      if (visited.has(target) && next !== null
        || previous !== undefined && previous !== next && (previous?.stage !== next?.stage
          || previous?.nextPart !== next?.nextPart || previous?.parent !== next?.parent)) {
        reject(block.id, null, "partial-join");
      } else if (previous === undefined) {
        if (!admitWork(meter, 1)) return [];
        incoming.set(target, next);
      }
    }
  }
  return violations;
}
