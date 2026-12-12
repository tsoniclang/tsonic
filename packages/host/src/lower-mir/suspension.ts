import { requirePresent } from "../diag/index.js";
import { intrinsicAwaitRouteOf } from "../ir-infer/index.js";
import type { Expression, NodeHeader } from "../ir-hir/contract.js";
import type { TypedPhase, TypedValue } from "../ir-tir/contract.js";
import { rawValueTypeOf } from "../ir-tir/index.js";
import { unwindToHandler } from "./bindings.js";
import { finishReturn } from "./control.js";
import type { Lowering, Work } from "./model.js";
import { callerDefect, failure, notLoweredYet, siteOf, workNode } from "./model.js";
import { checkVoidConsumer, finishVoidConsumer } from "./operations.js";
import { held, popOperand, pushOperand, saveBeforeControl, temporary } from "./operands.js";
import { buildDetachedBlock, enterBlock, newBlock, terminate } from "./state.js";

type Suspension = Extract<Expression<TypedPhase>, { readonly kind: "AwaitExpression" | "YieldExpression" }>;

export function enterSuspension(lowering: Lowering, node: Suspension,
  prepareValue: (lowering: Lowering, payload: TypedValue, node: NodeHeader) => void): boolean {
  const phase = node.tsonic;
  const outcome = phase.protocol;
  const result = rawValueTypeOf(phase);
  if (node.kind === "AwaitExpression") {
    if (!lowering.body.asynchronous || outcome.kind !== "decided" || outcome.decision.kind !== "await")
      return callerDefect("an await requires its own selected protocol in an asynchronous body", node.origin);
    const protocol = outcome.decision;
    if (result !== protocol.value) return callerDefect("an await destination must retain its selected result carrier", node.origin);
    const step = protocol.steps[0];
    if (protocol.steps.length === 0) return callerDefect("an await requires a positively selected step", node.origin);
    if (protocol.steps.length !== 1 || step?.role !== "await" || step.callee !== null)
      return notLoweredYet("an await protocol with separate selected calls or operations", node.origin);
    const operation = step.operation.decision;
    const route = intrinsicAwaitRouteOf(operation);
    if (route === null && (operation.execution.kind !== "invocation" || operation.execution.failure !== "unwind"))
      return notLoweredYet("an await protocol with separate selected calls or operations", node.origin);
    const input = operation.operands[0];
    if (operation.result !== result || operation.operands.length !== 1 || input === undefined)
      return callerDefect("a suspension step must retain its selected operand, result and unwind", node.origin);
    prepareValue(lowering, phase, node);
    lowering.work.push({ kind: "suspend", form: "await", route: route ?? "invocation", node, result, input }, { kind: "expression", node: node.expression });
    return true;
  }
  if (!lowering.body.generator || outcome.kind !== "decided") return callerDefect("a yield requires its selected generator protocol", node.origin);
  const protocol = outcome.decision;
  if (node.asteriskToken !== null) return notLoweredYet("the selected execution of a delegated iterator", node.origin);
  if (protocol.kind !== "yield" || protocol.asynchronous !== lowering.body.asynchronous
    || protocol.value !== lowering.body.yielded || protocol.completion !== lowering.body.completion || protocol.sent !== lowering.body.sent
    || protocol.sent !== null && protocol.sent !== result)
    return callerDefect("a yield must retain its generator's yielded, resumed and completion channels", node.origin);
  if (protocol.steps.length !== 0) return notLoweredYet("a yield protocol with separate selected operations", node.origin);
  prepareValue(lowering, phase, node);
  if (protocol.sent === null && lowering.work.at(-1)?.kind !== "discard")
    return callerDefect("a consumed yield result requires its selected sent channel", node.origin);
  const operand = node.expression;
  lowering.work.push({ kind: "suspend", form: operand === null ? "yield-empty" : "yield", node, result, input: protocol.value });
  if (operand !== null) lowering.work.push({ kind: "expression", node: operand });
  return true;
}

export function finishSuspension(lowering: Lowering, work: Extract<Work, { readonly kind: "suspend" }>): boolean {
  const { node, form, result, input } = work;
  const source = form === "yield-empty" ? null : popOperand(lowering, failure("a suspension requires its evaluated operand", node.origin));
  if (source !== null && input !== null && input !== source.storage)
    return callerDefect("a suspension step must retain its selected operand, result and unwind", node.origin);
  if (!saveBeforeControl(lowering, true, true)) return false;
  const site = siteOf(lowering.body, node);
  const resultType = lowering.typeOf(result);
  const voidResult = resultType.kind === "intrinsic" && resultType.intrinsic === "void";
  const destination = voidResult ? null : temporary(lowering, result, site);
  if (!voidResult && destination === null) return false;
  const consumer = requirePresent(lowering.work.at(-1), failure("a suspension requires its actual continuation", node.origin));
  if (voidResult) checkVoidConsumer(lowering, consumer, result, node, "suspension");
  const resume = newBlock(lowering.state, siteOf(lowering.body, workNode(consumer)));
  if (resume === null) return false;
  const unwind = unwindToHandler(lowering, node);
  if (unwind === null) return false;
  const step = { protocol: 0, step: 0 };
  if (form === "await") {
    const handle = requirePresent(source ?? undefined, failure("an await requires its evaluated handle", node.origin));
    terminate(lowering.state, { ...site, kind: "await", route: work.route, operand: handle.operand, destination, resume, unwind, step });
  } else {
    const completion = lowering.body.completion;
    const type = lowering.typeOf(completion);
    const bare = type.kind === "intrinsic" && type.intrinsic === "void";
    const returned = bare ? null : temporary(lowering, completion, site);
    if (!bare && returned === null) return false;
    const target = newBlock(lowering.state, site);
    if (target === null) return false;
    if (!buildDetachedBlock(lowering.state, target, () => finishReturn(lowering, node,
      returned === null ? null : held(returned, completion, site)))) return false;
    terminate(lowering.state, { ...site, kind: "yield", operand: source?.operand ?? null, destination, resume, return: { target, destination: returned }, unwind, step });
  }
  enterBlock(lowering.state, resume);
  if (destination === null) finishVoidConsumer(lowering, consumer);
  else pushOperand(lowering, held(destination, result, site));
  return true;
}
