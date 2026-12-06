import { requirePresent } from "../diag/index.js";
import type { TyId } from "../ids/contract.js";
import type { NodeHeader } from "../ir-hir/contract.js";
import { mirInvocationFailureOf } from "../ir-mir/index.js";
import type { MirOperand, MirUnwind } from "../ir-mir/contract.js";
import type { TypedOperation } from "../ir-tir/contract.js";
import { unwindToHandler } from "./bindings.js";
import type { Lowering } from "./model.js";
import { callerDefect, failure, siteOf, workNode } from "./model.js";
import { held, pushOperand, saveBeforeControl, temporary } from "./operands.js";
import { emitStatement, enterBlock, newBlock, terminate } from "./state.js";

export function writeOperation(lowering: Lowering, node: NodeHeader, selected: TypedOperation, right: MirOperand, left: MirOperand | null,
  to: TyId | null, remainingSource: NodeHeader | null): boolean {
  const { state, body } = lowering;
  const site = siteOf(body, node);
  if (selected.decision.operation.kind === "array-extent" && selected.decision.operation.holding === "in-place" && right.kind !== "place")
    return callerDefect("an in-place array extent must read its actual retained place", node.origin);
  const execution = selected.decision.execution;
  const fails = mirInvocationFailureOf(selected);
  if (execution.kind === "pure" && fails === null) {
    const result = temporary(lowering, selected.decision.result, site);
    if (result === null) return false;
    if (!emitStatement(state, { ...site, kind: "assign", place: result,
      value: to !== null ? { kind: "convert", operation: selected, operand: right, to }
        : left === null ? { kind: "unary", operation: selected, operand: right }
        : { kind: "binary", operation: selected, left, right }, step: null })) return false;
    pushOperand(lowering, held(result, selected.decision.result, site));
    return true;
  }
  if (fails === null) return callerDefect("array initialization cannot execute as an ordinary operation", node.origin);
  if (!saveBeforeControl(lowering, execution.kind === "invocation" && execution.writesStorage, fails !== "none")) return false;
  const result = temporary(lowering, selected.decision.result, site);
  if (result === null) return false;
  const resume = remainingSource ?? workNode(requirePresent(lowering.work.at(-1), failure("a value was evaluated with nothing to consume it", node.origin)));
  const next = newBlock(state, siteOf(body, resume));
  if (next === null) return false;
  const unwind: MirUnwind | null = fails === "none" ? { kind: "none" } : fails === "abort" ? { kind: "abort" } : unwindToHandler(lowering, node);
  if (unwind === null) return false;
  terminate(state, { ...site, kind: "invoke", operation: selected, operands: left === null ? [right] : [left, right],
    destination: result, next, unwind, step: null });
  enterBlock(state, next);
  pushOperand(lowering, held(result, selected.decision.result, site));
  return true;
}
