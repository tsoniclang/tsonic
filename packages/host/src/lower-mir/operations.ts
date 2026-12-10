import { requirePresent } from "../diag/index.js";
import type { PlaceId, TyId } from "../ids/contract.js";
import type { NodeHeader } from "../ir-hir/contract.js";
import { mirInvocationFailureOf } from "../ir-mir/index.js";
import type { MirOperand, MirUnwind } from "../ir-mir/contract.js";
import type { TypedOperation } from "../ir-tir/contract.js";
import type { CheckFailure } from "../ir-types/contract.js";
import { unwindToHandler } from "./bindings.js";
import type { Lowering, Work } from "./model.js";
import { callerDefect, failure, notLoweredYet, siteOf, workNode } from "./model.js";
import { exposeLocal, held, pushOperand, saveBeforeControl, temporary } from "./operands.js";
import { emitStatement, enterBlock, newBlock, terminate } from "./state.js";

export function emitPlaceCheck(lowering: Lowering, node: NodeHeader, place: PlaceId, selectedFailure: CheckFailure, continuation: NodeHeader): boolean {
  if (!saveBeforeControl(lowering, false, true)) return false;
  const { body, state } = lowering;
  const next = newBlock(state, siteOf(body, continuation));
  if (next === null) return false;
  const unwind: MirUnwind | null = selectedFailure === "abort" ? { kind: "abort" } : unwindToHandler(lowering, node);
  if (unwind === null) return false;
  terminate(state, { ...siteOf(body, node), kind: "check", place, next, unwind });
  enterBlock(state, next);
  return true;
}

export function writeOperation(lowering: Lowering, node: NodeHeader, selected: TypedOperation, right: MirOperand, left: MirOperand | null,
  to: TyId | null, remainingSource: NodeHeader | null): boolean {
  const { state, body } = lowering;
  const site = siteOf(body, node);
  if (selected.decision.operation.kind === "array-extent" && selected.decision.operation.holding === "in-place" && right.kind !== "place")
    return callerDefect("an in-place array extent must read its actual retained place", node.origin);
  const execution = selected.decision.execution;
  if (execution.kind === "pure" && mirInvocationFailureOf(selected) === null) {
    const address = selected.decision.operation.kind === "pointer-address";
    if (address && (left !== null || to !== null || right.kind !== "place"))
      return callerDefect("a native address requires its actual operand place", node.origin);
    const result = temporary(lowering, selected.decision.result, site);
    if (result === null) return false;
    if (address && right.kind === "place") {
      const place = state.places[right.place];
      if (place?.base.kind !== "local" || place.storage !== selected.decision.operands[0])
        return callerDefect("a native address requires its actual selected local storage", node.origin);
      exposeLocal(lowering, place.base.local);
    }
    if (!emitStatement(state, { ...site, kind: "assign", place: result,
      value: address && right.kind === "place" ? { kind: "address-of", place: right.place, type: selected.decision.result }
        : to !== null ? { kind: "convert", operation: selected, operand: right, to }
        : left === null ? { kind: "unary", operation: selected, operand: right }
        : { kind: "binary", operation: selected, left, right }, step: null })) return false;
    pushOperand(lowering, held(result, selected.decision.result, site));
    return true;
  }
  return writeInvocation(lowering, node, selected, left === null ? [right] : [left, right], remainingSource);
}

export function writeInvocation(lowering: Lowering, node: NodeHeader, selected: TypedOperation, operands: readonly MirOperand[],
  remainingSource: NodeHeader | null): boolean {
  const { state, body } = lowering;
  const { execution } = selected.decision;
  const fails = mirInvocationFailureOf(selected);
  if (fails === null) return callerDefect("array initialization cannot execute as an ordinary operation", node.origin);
  const site = siteOf(body, node);
  if (!saveBeforeControl(lowering, execution.kind === "invocation" && execution.writesStorage, fails !== "none")) return false;
  const type = lowering.typeOf(selected.decision.result);
  const returnsVoid = type.kind === "intrinsic" && type.intrinsic === "void";
  const result = returnsVoid ? null : temporary(lowering, selected.decision.result, site);
  if (!returnsVoid && result === null) return false;
  const nextWork = requirePresent(lowering.work.at(-1), failure("a value was evaluated with nothing to consume it", node.origin));
  if (returnsVoid) checkVoidConsumer(lowering, nextWork, selected.decision.result, node);
  const resume = remainingSource ?? workNode(nextWork);
  const next = newBlock(state, siteOf(body, resume));
  if (next === null) return false;
  const unwind: MirUnwind | null = fails === "none" ? { kind: "none" } : fails === "abort" ? { kind: "abort" } : unwindToHandler(lowering, node);
  if (unwind === null) return false;
  terminate(state, { ...site, kind: "invoke", operation: selected, operands,
    destination: result, next, unwind, step: null });
  enterBlock(state, next);
  if (result === null) finishVoidConsumer(lowering, nextWork);
  else pushOperand(lowering, held(result, selected.decision.result, site));
  return true;
}

export function checkVoidConsumer(lowering: Lowering, next: Work, result: TyId, node: NodeHeader, role: "call" | "suspension" = "call"): void {
  if (next.kind !== "discard"
    && (next.kind !== "complete" || next.node.kind === "ThrowStatement" || lowering.body.completion !== result))
    notLoweredYet(`a void ${role} with a value consumer`, node.origin);
}

export function finishVoidConsumer(lowering: Lowering, next: Work): void {
  lowering.work.pop();
  if (next.kind === "complete") lowering.work.push({ ...next, result: "void" });
}
