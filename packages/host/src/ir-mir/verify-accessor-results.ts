import type { LocalId, NodeId } from "../ids/contract.js";
import type { Expression } from "../ir-hir/contract.js";
import type { TirBodyRoot, TypedOperation, TypedPhase } from "../ir-tir/contract.js";
import type { MirBlock, MirBody, MirOperand, MirStatement, MirTerminator } from "./contract.js";
import { admitWork } from "./verify-control.js";
import type { SourceNode, WireTexts, WorkMeter } from "./verify-control.js";

type Exit = Extract<MirTerminator, { readonly kind: "return" | "throw" }>;
type Write = Extract<MirStatement, { readonly kind: "assign" }> | MirTerminator;
export interface ResultDefinition { readonly local: LocalId; readonly write: Write }
export interface ResultUse {
  readonly expression: Expression<TypedPhase>;
  readonly block: MirBlock;
  readonly exit: Exit;
}

export function accessorResults(root: TirBodyRoot, body: MirBody["body"], nodes: ReadonlyMap<NodeId, SourceNode>,
  texts: WireTexts, meter: WorkMeter) {
  let uses: Map<NodeId, ResultUse[]> | null = null;
  const exit = (block: MirBlock, exit: Exit): boolean => {
    if (!admitWork(meter, 1)) return false;
    if (exit.tir.body !== body) return true;
    const at = nodes.get(exit.tir.node)?.node;
    if (at === undefined) return true;
    if (!admitWork(meter, 1)) return false;
    const expression = at.kind === "ReturnStatement" || at.kind === "ThrowStatement" ? at.expression
      : at === root && root.kind !== "Block" && root.kind !== "SourceFile" ? root : null;
    if (expression === null) return true;
    let source = expression;
    while (source.kind === "ParenthesizedExpression") {
      if (!admitWork(meter, 1)) return false;
      source = source.expression;
    }
    if (source.kind !== "PropertyAccessExpression" && source.kind !== "ElementAccessExpression"
      && source.kind !== "BinaryExpression" && source.kind !== "PrefixUnaryExpression" && source.kind !== "PostfixUnaryExpression") return true;
    if (!admitWork(meter, uses === null ? 2 : 1)) return false;
    uses ??= new Map();
    const before = uses.get(source.id);
    if (!admitWork(meter, before === undefined ? 3 : 2)) return false;
    const actual = { expression, block, exit };
    if (before === undefined) uses.set(source.id, [actual]);
    else before.push(actual);
    return true;
  };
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
    let offered = use.exit.kind === "return" ? use.exit.value : use.exit.operand;
    let source = use.expression;
    let consumer: Write = use.exit;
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
    for (;;) {
      if (!admitWork(meter, 2)) return false;
      const payload = source.tsonic;
      const conversion = payload !== null && "conversion" in payload ? payload.conversion : null;
      if (conversion?.kind === "convert" || conversion?.kind === "backed-convert") {
        let selectedOperation: TypedOperation | undefined;
        let input: MirOperand | undefined;
        for (;;) {
          if (offered === null || !admitWork(meter, 2)) return false;
          const definition = reaching(offered);
          const write = definition?.write;
          if (write?.kind === "assign" && write.value.kind === "use") {
            if (!copy(definition)) return false;
            continue;
          }
          if (definition === null || write === undefined || write.tir.body !== body || write.tir.node !== source.id
            || write.origin.module !== source.origin.module || write.origin.start !== source.origin.start
            || write.origin.length !== source.origin.length) return false;
          if (write.kind === "assign" && write.value.kind === "convert") {
            selectedOperation = write.value.operation;
            input = write.value.operand;
          } else if (write.kind === "invoke" && write.operands.length === 1) {
            selectedOperation = write.operation;
            input = write.operands[0];
          }
          if (input === undefined || selectedOperation === undefined) return false;
          const actual = texts.operation(selectedOperation);
          const expected = texts.operation(conversion.operation);
          if (!admitWork(meter, actual.length + expected.length) || actual !== expected || !advance(definition)) return false;
          offered = input;
          break;
        }
      }
      if (source.kind !== "ParenthesizedExpression") break;
      source = source.expression;
    }
    while (offered !== null && admitWork(meter, 2)) {
      const definition = reaching(offered);
      if (sameOperand(offered, selected)) return demandSelection(consumer)
        && (definition === null || demandDefinition(consumer, definition));
      if (!copy(definition)) return false;
    }
    return false;
  };
  return { exit, forSource, matches, moveOf };
}
