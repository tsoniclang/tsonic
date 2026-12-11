import { requirePresent } from "../diag/index.js";
import type { PlaceId } from "../ids/contract.js";
import type { NodeHeader } from "../ir-hir/contract.js";
import { unparenthesizedExpression } from "../ir-hir/index.js";
import type { MirCallArgument, MirCallee } from "../ir-mir/contract.js";
import type { MemberSelection, TypedPhase } from "../ir-tir/contract.js";
import { unwindToHandler } from "./bindings.js";
import { enterShortCircuit } from "./control.js";
import type { AccessorWrite, Lowering, MemberAccess, Work } from "./model.js";
import { callerDefect, failure, siteOf, workNode } from "./model.js";
import { classQualifierEffects, held, holdReceiver, popOperand, pushOperand, saveBeforeControl, temporary } from "./operands.js";
import { enterBlock, newBlock, terminate } from "./state.js";

function emitAccessor(lowering: Lowering, node: MemberAccess, member: MemberSelection,
  role: "getter" | "setter", receiver: PlaceId | null, arguments_: readonly MirCallArgument[], destination: PlaceId | null,
  continuation: NodeHeader): boolean {
  const application = member[role];
  const endpoint = member.decision[role];
  const key = member.decision.key;
  const callee: MirCallee | null = member.decision.location.kind === "structural-property"
    ? key.kind === "text" && receiver !== null && endpoint === null && application === null
      ? { kind: "structural-property", role, name: key.value } : null
    : application !== null && endpoint !== null ? { kind: "accessor", role, endpoint, application } : null;
  if (callee === null) return callerDefect("an accessor requires its actual selected invocation arm", node.origin);
  return emitMemberCall(lowering, node, callee, receiver, arguments_, destination, continuation);
}

export function readStructuralProperty(lowering: Lowering, node: NodeHeader, name: string, receiver: PlaceId, destination: PlaceId): boolean {
  return emitMemberCall(lowering, node, { kind: "structural-property", role: "getter", name }, receiver, [], destination, node);
}

function emitMemberCall(lowering: Lowering, node: NodeHeader, callee: MirCallee, receiver: PlaceId | null,
  arguments_: readonly MirCallArgument[], destination: PlaceId | null, continuation: NodeHeader): boolean {
  if (!saveBeforeControl(lowering, true, true)) return false;
  const next = newBlock(lowering.state, siteOf(lowering.body, continuation));
  if (next === null) return false;
  const unwind = unwindToHandler(lowering, node);
  if (unwind === null) return false;
  terminate(lowering.state, { ...siteOf(lowering.body, node), kind: "call",
    callee, receiver: receiver === null ? null : { kind: "place", place: receiver },
    arguments: arguments_, destination, next, unwind, step: null });
  enterBlock(lowering.state, next);
  return true;
}

export function enterAccessor(lowering: Lowering, node: MemberAccess, member: MemberSelection, write: AccessorWrite | null): boolean {
  const location = member.decision.location;
  if (location.kind !== "accessor" && location.kind !== "structural-property") return callerDefect("an accessor must retain its reached member decision", node.origin);
  if (location.kind === "structural-property" || location.receiver !== "static") {
    lowering.work.push({ kind: "accessor-receiver", node, member, write }, { kind: "expression", node: node.expression });
    return true;
  }
  const { qualifier } = location;
  if (qualifier.node !== node.expression.id) return callerDefect("a static accessor needs its selected class qualifier", node.origin);
  lowering.work.push({ kind: "accessor-apply", node, member, write, receiver: null });
  if (node.kind === "ElementAccessExpression") {
    const key = node.argumentExpression;
    lowering.work.push({ kind: "discard", node: key, read: null }, { kind: "expression", node: key });
  }
  if (qualifier.sequenceTerminal !== null) {
    const effects = classQualifierEffects(node.expression, qualifier.sequenceTerminal);
    for (let position = effects.length - 1; position >= 0; position -= 1) {
      const operand = requirePresent(effects[position], failure("a class qualifier sequence is sparse", node.origin));
      lowering.work.push({ kind: "discard", node: operand, read: null }, { kind: "expression", node: operand });
    }
  }
  return true;
}

export function finishAccessorReceiver(lowering: Lowering, pending: Extract<Work, { readonly kind: "accessor-receiver" }>): boolean {
  const { node, member, write } = pending;
  const subject = popOperand(lowering, failure("an accessor completed without its evaluated receiver", node.origin));
  const original = unparenthesizedExpression<TypedPhase>(node.expression);
  const inPlace = member.decision.location.kind === "accessor" && member.decision.location.receiver === "in-place";
  const receiver = (inPlace || original.kind === "ThisKeyword") && subject.operand.kind === "place"
    ? subject.operand.place : holdReceiver(lowering, subject);
  if (receiver === null) return false;
  if (node.kind === "ElementAccessExpression") {
    const key = node.argumentExpression;
    lowering.work.push({ kind: "accessor-apply", node, member, write, receiver },
      { kind: "discard", node: key, read: null }, { kind: "expression", node: key });
    return true;
  }
  return applyAccessor(lowering, node, member, write, receiver);
}

export function applyAccessor(lowering: Lowering, node: MemberAccess, member: MemberSelection, write: AccessorWrite | null,
  receiver: PlaceId | null): boolean {
  const site = siteOf(lowering.body, node);
  if (write === null) {
    const next = requirePresent(lowering.work.at(-1), failure("a getter has no consumer", node.origin));
    const type = requirePresent(member.decision.read ?? undefined, failure("a getter has no selected result", node.origin));
    const discard = next.kind === "discard";
    const result = discard ? null : temporary(lowering, type, site);
    if (!discard && result === null || !emitAccessor(lowering, node, member, "getter", receiver, [], result, workNode(next))) return false;
    if (result !== null) pushOperand(lowering, held(result, type, site));
    else lowering.work.pop();
    return true;
  }
  const { node: origin, calculation } = write;
  const conditional = write.kind === "assignment" && write.conditional;
  const postfix = write.kind === "update" && write.postfix;
  const finish: Extract<Work, { readonly kind: "accessor-set" }> = { kind: "accessor-set", node: origin,
    target: node, receiver, member, result: postfix ? "old" : "new" };
  if (calculation !== null || conditional) {
    const type = requirePresent(member.decision.read ?? undefined, failure("an update getter has no selected result", node.origin));
    const result = temporary(lowering, type, site);
    if (result === null || !emitAccessor(lowering, node, member, "getter", receiver, [], result, origin)) return false;
    const old = held(result, type, site);
    if (postfix && lowering.work.at(-1)?.kind !== "discard") pushOperand(lowering, { ...old, site: siteOf(lowering.body, origin) });
    pushOperand(lowering, old);
    if (write.kind === "assignment" && conditional) return enterShortCircuit(lowering, write.node, finish);
  }
  lowering.work.push(finish);
  if (calculation !== null) lowering.work.push({ kind: "operation", node: origin, operation: calculation,
    form: write.kind === "update" ? "unary" : "binary" });
  if (write.kind === "assignment") lowering.work.push({ kind: "expression", node: write.node.right });
  return true;
}

export function finishAccessorSet(lowering: Lowering, pending: Extract<Work, { readonly kind: "accessor-set" }>): boolean {
  const { node, target, receiver, member } = pending;
  const written = popOperand(lowering, failure("a setter completed without its assigned value", node.origin));
  if (written.storage !== member.decision.write) return callerDefect("a setter requires its actual converted assigned value", node.origin);
  const next = requirePresent(lowering.work.at(-1), failure("a setter has no continuation", node.origin));
  let retained = written;
  if (next.kind !== "discard" && pending.result === "new" && written.pendingRead) {
    const saved = holdReceiver(lowering, written);
    if (saved === null) return false;
    retained = held(saved, written.storage, written.site);
  }
  const arguments_: MirCallArgument[] = [{ kind: "value", passing: "by-value", operand: retained.operand }];
  if (!emitAccessor(lowering, target, member, "setter", receiver, arguments_, null, workNode(next))) return false;
  if (next.kind === "discard") lowering.work.pop();
  else if (pending.result === "new") pushOperand(lowering, retained);
  return true;
}
