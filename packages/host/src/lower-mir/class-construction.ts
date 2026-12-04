import { requirePresent } from "../diag/index.js";
import type { CallExpression, NewExpression } from "../ir-hir/contract.js";
import type { ParameterPropertyPlacement } from "../ir-hir/contract.js";
import { unparenthesizedExpression } from "../ir-hir/index.js";
import type { MirUnwind } from "../ir-mir/contract.js";
import type { TirClassConstruction, TypedPhase } from "../ir-tir/contract.js";
import { sameInstance } from "../ir-types/index.js";
import { unwindToHandler } from "./bindings.js";
import { collectCallArguments, scheduleCallArguments } from "./calls.js";
import type { Lowering, Work } from "./model.js";
import { callerDefect, failure, localFromSource, notLoweredYet, siteOf } from "./model.js";
import { held, pushOperand, saveBeforeControl, temporary } from "./operands.js";
import { emitStatement, enterBlock, newBlock, newPlace, placeOfLocal, terminate } from "./state.js";

export function initializeReceiverParameters(lowering: Lowering, phase: ParameterPropertyPlacement): boolean {
  const { state, body, receiver, receiverFields } = lowering;
  if (receiverFields === null) return true;
  if (receiver === null) return callerDefect("constructor field placement has no physical receiver", body.root.origin);
  for (const formal of receiverFields) {
    const parameter = formal.tsonic;
    if (parameter.receiverField !== phase) continue;
    const local = parameter.local === null ? undefined : localFromSource(lowering, parameter.local);
    if (local === undefined) return callerDefect("constructor field placement has no actual formal local", formal.origin);
    const target = placeOfLocal(state, receiver);
    if (target === null) return false;
    const source = placeOfLocal(state, local);
    if (source === null) return false;
    const site = siteOf(body, formal);
    const field = newPlace(state, { kind: "place", place: target, tir: site.tir, projection: {
      kind: "initialization-field", placement: "formal", field: { owner: parameter.declaration, node: formal.id },
    } }, parameter.storage, formal.origin);
    if (field === null || !emitStatement(state, { ...site, kind: "assign", place: field,
      value: { kind: "use", operand: { kind: "place", place: source } }, step: null })) return false;
  }
  return true;
}

export function beginConstruction(lowering: Lowering, node: NewExpression<TypedPhase> | CallExpression<TypedPhase>,
  plan: TirClassConstruction): boolean {
  const { execution, selection, target } = plan.decision;
  if (node.kind === "NewExpression") {
    if (execution.kind !== "allocation" || plan.decision.target.receiver !== plan.receiver.storage)
      return callerDefect("a new expression must carry its actual allocation and physical receiver", node.origin);
    const qualifier = unparenthesizedExpression<TypedPhase>(node.expression);
    if (qualifier.kind !== "Identifier" || qualifier.tsonic.role !== "value" || qualifier.tsonic.resolution.kind !== "definition"
      || qualifier.tsonic.resolution.definition !== selection.targetClass.owner)
      return notLoweredYet("allocation with an evaluated class expression", node.origin);
  } else {
    const physical = lowering.body.classReceiver;
    if (execution.kind !== "base-initialization" || node.expression.kind !== "SuperKeyword" || lowering.receiver === null
      || physical?.storage !== plan.receiver.storage || physical.declaration.owner !== plan.receiver.declaration.owner
      || physical.declaration.node !== plan.receiver.declaration.node)
      return callerDefect("a base initializer must use the executing body's physical receiver", node.origin);
  }
  const list = node.arguments;
  if (list !== null && "kind" in list) return callerDefect("a layout quotation is not a construction argument vector", node.origin);
  if (target.kind === "implicit") {
    if (plan.arguments.length !== 0 || (list?.nodes.length ?? 0) !== 0)
      return callerDefect("an implicit constructor has no authored argument transport", node.origin);
    lowering.work.push({ kind: "construct", node, plan, selected: null });
    return true;
  }
  const signature = lowering.signatureOf(target.signature);
  if (signature.kind !== "construct") return callerDefect("a selected constructor has a different signature kind", node.origin);
  const selected = { arguments: plan.arguments, parameters: target.parameters, signature: target.signature };
  lowering.work.push({ kind: "construct", node, plan, selected });
  return scheduleCallArguments(lowering, node, selected, signature, list?.nodes);
}

export function finishConstruction(lowering: Lowering, { node, plan, selected }: Extract<Work, { readonly kind: "construct" }>): boolean {
  const { state, body } = lowering;
  const site = siteOf(body, node);
  const { execution } = plan.decision;
  if (!saveBeforeControl(lowering, plan.steps.length !== 0, true)) return false;
  const arguments_ = selected === null ? [] : collectCallArguments(lowering, node, selected);
  let receiver;
  if (execution.kind === "allocation") {
    receiver = temporary(lowering, plan.receiver.storage, site);
    if (receiver === null) return false;
    const next = newBlock(state, site);
    if (next === null) return false;
    const unwind: MirUnwind | null = execution.failure === "abort" ? { kind: "abort" } : unwindToHandler(lowering, node);
    if (unwind === null) return false;
    terminate(state, { ...site, kind: "class-allocate", destination: receiver, next, unwind });
    enterBlock(state, next);
  } else {
    const local = requirePresent(lowering.receiver ?? undefined, failure("base initialization has no physical receiver", node.origin));
    receiver = placeOfLocal(state, local);
    if (receiver === null) return false;
  }
  for (let placement = 0; placement < plan.steps.length; placement += 1) {
    const step = requirePresent(plan.steps[placement], failure("a construction plan has a missing placement", node.origin));
    let destination = null;
    let execution;
    if (step.kind === "initialize-field") {
      const field = lowering.fieldInitializerOf(step.initializer);
      if (field.kind === "refused") { lowering.refusal = field; return false; }
      const ready = field.value;
      const signature = lowering.signatureOf(ready.signature);
      if (ready.owner !== step.declaration.owner || !sameInstance({ body: ready.body, bindings: ready.bindings }, step.initializer)
        || ready.classReceiver === undefined || ready.captures.length !== 0 || ready.params.length !== 0
        || signature.receiver !== null || signature.result !== ready.completion)
        return callerDefect("an instance field initializer requires its actual selected storage and lexical class receiver", node.origin);
      destination = newPlace(state, { kind: "place", place: receiver, tir: site.tir,
        projection: { kind: "initialization-field", field: step.declaration, placement } }, ready.completion, node.origin);
      if (destination === null) return false;
      execution = { instance: step.initializer, provided: 0 };
    } else execution = step.execution;
    const next = newBlock(state, site);
    if (next === null) return false;
    const unwind = unwindToHandler(lowering, node);
    if (unwind === null) return false;
    terminate(state, { ...site, kind: "call", callee: { kind: "construction", placement, execution },
      receiver: { kind: "place", place: receiver }, arguments: step.kind === "initialize-field" ? [] : arguments_, destination, next, unwind, step: null });
    enterBlock(state, next);
  }
  if (execution.kind === "allocation") pushOperand(lowering, held(receiver, plan.receiver.storage, site));
  else {
    if (plan.steps.length === 0 && lowering.receiverFields?.some(formal => formal.tsonic.receiverField === "after-base") === true) {
      const next = newBlock(state, site);
      if (next === null) return false;
      terminate(state, { ...site, kind: "goto", target: next });
      enterBlock(state, next);
    }
    if (!initializeReceiverParameters(lowering, "after-base")) return false;
    const consumer = lowering.work.pop();
    if (consumer?.kind === "complete" && consumer.node.kind !== "ThrowStatement" && body.completion === execution.completion)
      lowering.work.push({ ...consumer, result: "void" });
    else if (consumer?.kind !== "discard") return callerDefect("a base initializer has no value result", node.origin);
  }
  return true;
}
