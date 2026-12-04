import type { LocalId, NodeId } from "../ids/contract.js";
import type { CallExpression, Expression } from "../ir-hir/contract.js";
import type { TirBodyRoot, TirSyntaxOccurrence, TypedOperation, TypedPhase } from "../ir-tir/contract.js";
import { callArgumentOperation } from "../ir-tir/index.js";
import type { MirBlock, MirBody, MirOperand, MirStatement, MirTerminator } from "./contract.js";
import { admitWork } from "./verify-control.js";
import type { SourceNode, WireTexts, WorkMeter } from "./verify-control.js";

type Exit = Extract<MirTerminator, { readonly kind: "return" | "throw" }>;
type Call = Extract<MirTerminator, { readonly kind: "call" }>;
type Operator = "unary" | "left" | "right";
type Write = Extract<MirStatement, { readonly kind: "assign" }> | MirTerminator;
type Slot =
  | { readonly kind: "exit" }
  | { readonly kind: "operator"; readonly operand: Operator }
  | { readonly kind: "argument"; readonly index: number; readonly conversion: TypedOperation | null };

interface Route {
  readonly expression: Expression<TypedPhase>;
  readonly owner: NodeId;
  readonly inner: { readonly route: Route; readonly slot: Exclude<Slot, { readonly kind: "exit" }> | null } | null;
}

interface ConsumerRead {
  readonly route: Route;
  readonly slot: Slot;
}

export interface ResultDefinition { readonly local: LocalId; readonly write: Write }
export interface ResultUse {
  readonly block: MirBlock;
  readonly position: number | null;
  readonly consumer: Write;
  readonly read: ConsumerRead;
  readonly offered: MirOperand | null;
}

const operandAt = (write: Write, operand: Operator): MirOperand | null => {
  if (write.kind === "invoke") return write.operands[operand === "right" ? 1 : 0] ?? null;
  if (write.kind !== "assign") return null;
  const value = write.value;
  if (operand === "unary") return value.kind === "unary" ? value.operand : null;
  return value.kind === "binary" ? operand === "left" ? value.left : value.right : null;
};

const argumentAt = (call: Call, slot: number): MirOperand | null => {
  const argument = call.arguments[slot];
  return argument?.kind === "value" ? argument.operand : null;
};

const isWrapper = (parent: TirSyntaxOccurrence): parent is Extract<Expression<TypedPhase>,
  { readonly kind: "ParenthesizedExpression" | "NonNullExpression" | "AsExpression" | "SatisfiesExpression" | "TypeAssertionExpression" }> =>
  parent.kind === "ParenthesizedExpression" || parent.kind === "NonNullExpression" || parent.kind === "AsExpression"
    || parent.kind === "SatisfiesExpression" || parent.kind === "TypeAssertionExpression";

export function accessorResults(root: TirBodyRoot, body: MirBody["body"], nodes: ReadonlyMap<NodeId, SourceNode>,
  texts: WireTexts, meter: WorkMeter) {
  let reads: Map<NodeId, ConsumerRead[]> | null = null;
  let uses: Map<NodeId, ResultUse[]> | null = null;
  const remember = (at: NodeId, route: Route, slot: Slot): boolean => {
    if (!admitWork(meter, reads === null ? 2 : 1)) return false;
    reads ??= new Map();
    const existing = reads.get(at);
    if (!admitWork(meter, existing === undefined ? 3 : 2)) return false;
    const entry = { route, slot };
    if (existing === undefined) reads.set(at, [entry]);
    else existing.push(entry);
    return true;
  };
  const argumentSlot = (call: CallExpression<TypedPhase>, expression: Expression<TypedPhase>): Extract<Slot, { readonly kind: "argument" }> | null => {
    if (!admitWork(meter, 1)) return null;
    const payload = call.tsonic;
    if (!("application" in payload) || "layout" in payload || payload.application.kind !== "decided") return null;
    const application = payload.application.decision;
    const selectedArguments = application.arguments;
    const decision = application.callee.decision;
    for (let index = 0; index < selectedArguments.length; index += 1) {
      if (!admitWork(meter, 1)) return null;
      const argument = selectedArguments[index];
      if (argument?.kind !== "provided" || argument.expression !== expression.id) continue;
      if (!admitWork(meter, 1)) return null;
      const mapping = decision.parameters[index];
      if (mapping?.kind !== "argument" && mapping?.kind !== "converted-argument" || mapping.parameter !== index
        || mapping.component !== null || argument.parameter !== index) return null;
      if (!admitWork(meter, 1)) return null;
      const arguments_ = call.arguments;
      if ("kind" in arguments_ || arguments_.nodes[mapping.argument] !== expression) return null;
      if (mapping.kind === "argument") return { kind: "argument", index, conversion: null };
      if (!admitWork(meter, 19)) return null;
      const conversion = callArgumentOperation({ arguments: selectedArguments, parameters: decision.parameters,
        signature: decision.completion.signature }, { body, node: call.id }, index);
      return conversion === null ? null : { kind: "argument", index, conversion };
    }
    return null;
  };
  const parentSlot = (parent: TirSyntaxOccurrence, child: Expression<TypedPhase>): Exclude<Slot, { readonly kind: "exit" }> | null => {
    if (parent.kind === "CallExpression") return argumentSlot(parent, child);
    if ((parent.kind === "PrefixUnaryExpression" && parent.tsonic.role === "value" && parent.operand === child)
      || (parent.kind === "TypeOfExpression" || parent.kind === "VoidExpression") && parent.expression === child)
      return { kind: "operator", operand: "unary" };
    if (parent.kind !== "BinaryExpression" || parent.tsonic.role !== "arithmetic" && parent.tsonic.role !== "comparison") return null;
    if (parent.operatorToken.kind === "InstanceOfKeyword")
      return parent.left === child ? { kind: "operator", operand: "unary" } : null;
    return parent.left === child ? { kind: "operator", operand: "left" }
      : parent.right === child ? { kind: "operator", operand: "right" } : null;
  };
  const prepare = (source: Expression<TypedPhase>): boolean => {
    if (!admitWork(meter, 1)) return false;
    let current: Route = { expression: source, owner: source.id, inner: null };
    for (;;) {
      if (!admitWork(meter, 1)) return false;
      const child = current.expression;
      if (child === root) return remember(child.id, current, { kind: "exit" });
      const parentId = child.parent;
      const parent = parentId === null ? undefined : nodes.get(parentId)?.node;
      if (parent === undefined) return true;
      if ((parent.kind === "ReturnStatement" || parent.kind === "ThrowStatement") && parent.expression === child)
        return remember(parent.id, current, { kind: "exit" });
      if (!admitWork(meter, 1)) return false;
      if (isWrapper(parent)) {
        if (parent.expression !== child) return true;
        if (!admitWork(meter, 2)) return false;
        current = { expression: parent, owner: current.owner, inner: { route: current, slot: null } };
        continue;
      }
      const slot = parentSlot(parent, child);
      if (slot === null) return !meter.exhausted;
      if (!remember(parent.id, current, slot) || !admitWork(meter, 2)) return false;
      if (parent.kind === "CallExpression" || parent.kind === "PrefixUnaryExpression" || parent.kind === "TypeOfExpression"
        || parent.kind === "VoidExpression" || parent.kind === "BinaryExpression") {
        current = { expression: parent, owner: current.owner, inner: { route: current, slot } };
        continue;
      }
      return true;
    }
  };
  const record = (block: MirBlock, position: number | null, consumer: Write, kind: Slot["kind"]): boolean => {
    if (reads === null) return true;
    if (!admitWork(meter, 1)) return false;
    if (consumer.tir.body !== body) return true;
    const expected = reads.get(consumer.tir.node);
    if (expected === undefined) return true;
    for (let index = 0; index < expected.length; index += 1) {
      if (!admitWork(meter, 1)) return false;
      const use = expected[index];
      if (use === undefined || use.slot.kind !== kind) continue;
      if (!admitWork(meter, uses === null ? 3 : 2)) return false;
      const offered = use.slot.kind === "operator" ? operandAt(consumer, use.slot.operand)
        : use.slot.kind === "argument" ? consumer.kind === "call" ? argumentAt(consumer, use.slot.index) : null
          : consumer.kind === "return" ? consumer.value : consumer.kind === "throw" ? consumer.operand : null;
      uses ??= new Map();
      const before = uses.get(use.route.owner);
      if (!admitWork(meter, before === undefined ? 3 : 2)) return false;
      const actual = { block, position, consumer, offered, read: use };
      if (before === undefined) uses.set(use.route.owner, [actual]);
      else before.push(actual);
    }
    return true;
  };
  const exit = (block: MirBlock, exit: Exit): boolean => record(block, null, exit, "exit");
  const forSource = (source: Expression<TypedPhase>): readonly ResultUse[] | null =>
    uses !== null && admitWork(meter, 1) ? uses.get(source.id) ?? null : null;
  const sameOperand = (first: MirOperand, second: MirOperand): boolean => first.kind === "place"
    ? second.kind === "place" && first.place === second.place
    : second.kind === "constant" && first.constant === second.constant;
  const moveOf = (block: MirBlock, source: Expression<TypedPhase>, value: MirOperand): Extract<MirStatement, { readonly kind: "assign" }> | null => {
    if (!admitWork(meter, 1)) return null;
    let selected: Extract<MirStatement, { readonly kind: "assign" }> | null = null;
    const statements = block.statements;
    for (let position = 0; position < statements.length; position += 1) {
      if (!admitWork(meter, 1)) return null;
      const row = statements[position];
      if (row?.kind !== "assign" || row.tir.body !== body || row.tir.node !== source.id) continue;
      if (!admitWork(meter, 1) || selected !== null || row.value.kind !== "use" || !sameOperand(row.value.operand, value)) return null;
      selected = row;
    }
    return selected;
  };
  const matches = (use: ResultUse, selected: MirOperand, reaching: (operand: MirOperand) => ResultDefinition | null,
    demandDefinition: (consumer: Write, producer: ResultDefinition) => boolean,
    demandSelection: (consumer: Write) => boolean): boolean => {
    if (!admitWork(meter, 1)) return false;
    let offered = use.offered;
    let route = use.read.route;
    let consumer = use.consumer;
    let visited: Set<Write> | null = null;
    const advance = (definition: ResultDefinition): boolean => {
      if (!admitWork(meter, visited === null ? 2 : 1)) return false;
      visited ??= new Set();
      if (visited.has(definition.write) || !demandDefinition(consumer, definition)) return false;
      visited.add(definition.write);
      consumer = definition.write;
      return true;
    };
    const copy = (definition: ResultDefinition | null): boolean => {
      const write = definition?.write;
      if (write?.kind !== "assign" || write.value.kind !== "use" || definition === null || !advance(definition)) return false;
      offered = write.value.operand;
      return true;
    };
    const follow = (node: Expression<TypedPhase>, read: (write: Write) => MirOperand | null): boolean => {
      for (;;) {
        if (offered === null || !admitWork(meter, 2)) return false;
        const definition = reaching(offered);
        const write = definition?.write;
        if (write?.kind === "assign" && write.value.kind === "use") {
          if (!copy(definition)) return false;
          continue;
        }
        if (definition === null || write === undefined || write.tir.body !== body || write.tir.node !== node.id
          || write.origin.module !== node.origin.module || write.origin.start !== node.origin.start
          || write.origin.length !== node.origin.length) return false;
        const operand = read(write);
        if (operand === null || !advance(definition)) return false;
        offered = operand;
        return true;
      }
    };
    const convert = (node: Expression<TypedPhase>, operation: TypedOperation): boolean =>
      follow(node, write => {
        let selectedOperation: TypedOperation | undefined;
        let input: MirOperand | undefined;
        if (write.kind === "assign" && write.value.kind === "convert") {
          selectedOperation = write.value.operation;
          input = write.value.operand;
        } else if (write.kind === "invoke" && write.operands.length === 1) {
          selectedOperation = write.operation;
          input = write.operands[0];
        }
        if (input === undefined || selectedOperation === undefined) return null;
        const actual = texts.operation(selectedOperation);
        const expected = texts.operation(operation);
        return admitWork(meter, actual.length + expected.length) && actual === expected ? input : null;
      });
    const initial = use.read.slot;
    if (initial.kind === "argument" && initial.conversion !== null) {
      if (!admitWork(meter, 1)) return false;
      const node = nodes.get(consumer.tir.node)?.node;
      if (node?.kind !== "CallExpression" || !convert(node, initial.conversion)) return false;
    }
    for (;;) {
      if (!admitWork(meter, 2)) return false;
      const source = route.expression;
      const payload = source.tsonic;
      const conversion = payload !== null && "conversion" in payload ? payload.conversion : null;
      if ((conversion?.kind === "convert" || conversion?.kind === "backed-convert") && !convert(source, conversion.operation)) return false;
      const inner = route.inner;
      if (inner === null) break;
      const slot = inner.slot;
      if (slot?.kind === "operator" && !follow(source, write => operandAt(write, slot.operand))) return false;
      if (slot?.kind === "argument") {
        if (!follow(source, write => write.kind === "call" && write.callee.kind !== "accessor" ? argumentAt(write, slot.index) : null)
          || slot.conversion !== null && !convert(source, slot.conversion)) return false;
      }
      route = inner.route;
    }
    while (offered !== null && admitWork(meter, 2)) {
      const definition = reaching(offered);
      if (sameOperand(offered, selected)) return demandSelection(consumer)
        && (definition === null || demandDefinition(consumer, definition));
      if (!copy(definition)) return false;
    }
    return false;
  };
  return { prepare, record, exit, forSource, matches, moveOf };
}
