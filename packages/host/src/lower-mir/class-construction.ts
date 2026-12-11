import { requirePresent } from "../diag/index.js";
import type { CallExpression, NewExpression, NodeHeader } from "../ir-hir/contract.js";
import type { TyId } from "../ids/contract.js";
import type { ParameterPropertyPlacement } from "../ir-hir/contract.js";
import { unparenthesizedExpression } from "../ir-hir/index.js";
import type { MirUnwind } from "../ir-mir/contract.js";
import type { TirClassConstruction, TypedPhase } from "../ir-tir/contract.js";
import { sameInstance } from "../ir-types/index.js";
import { readStructuralProperty, unwindToHandler } from "./bindings.js";
import { collectCallArguments, scheduleCallArguments } from "./calls.js";
import type { Lowering, Work } from "./model.js";
import { callerDefect, failure, localFromSource, notLoweredYet, siteOf } from "./model.js";
import { held, holdReceiver, popOperand, pushOperand, saveBeforeControl, temporary } from "./operands.js";
import { emitStatement, enterBlock, newBlock, newPlace, placeOfLocal, terminate } from "./state.js";

function allocateReference(lowering: Lowering, node: NodeHeader, formation: "class" | "literal", storage: TyId, failure: "unwind" | "abort") {
  const site = siteOf(lowering.body, node);
  const receiver = temporary(lowering, storage, site);
  if (receiver === null) return null;
  const next = newBlock(lowering.state, site);
  if (next === null) return null;
  const unwind: MirUnwind | null = failure === "abort" ? { kind: "abort" } : unwindToHandler(lowering, node);
  if (unwind === null) return null;
  terminate(lowering.state, { ...site, kind: "allocate-reference", formation, destination: receiver, next, unwind });
  enterBlock(lowering.state, next);
  return receiver;
}

type ObjectField = Extract<Work, { readonly kind: "object-field" }>;

export function beginObject(lowering: Lowering, node: ObjectField["node"]): boolean {
  const value = node.tsonic;
  if (value.role !== "value" || value.construction.kind !== "decided") return callerDefect("an object requires its allocation decision", node.origin);
  const { decision } = value.construction.decision;
  if (decision.operation.kind !== "object-construction" || decision.execution.kind !== "object-initialization")
    return callerDefect("an object initializer requires its selected allocation failure and field order", node.origin);
  if (!saveBeforeControl(lowering, false, true)) return false;
  const receiver = allocateReference(lowering, node, "literal", decision.result, decision.operation.allocationFailure);
  if (receiver === null) return false;
  return objectField(lowering, { kind: "object-field", node, receiver, position: 0, field: 0, store: false });
}

export function objectField(lowering: Lowering, work: ObjectField): boolean {
  const { node, receiver } = work;
  if (node.tsonic.role !== "value" || node.tsonic.construction.kind !== "decided") return callerDefect("an object field has no selected construction", node.origin);
  const { decision } = node.tsonic.construction.decision;
  if (decision.operation.kind !== "object-construction") return callerDefect("an object field must belong to its construction", node.origin);
  let position = work.position;
  while (node.properties.nodes[position]?.kind === "MethodDeclaration") ++position;
  if (position === node.properties.nodes.length) {
    if (work.field !== decision.operation.fields.length) return callerDefect("an object retains its selected data fields", node.origin);
    pushOperand(lowering, held(receiver, decision.result, siteOf(lowering.body, node)));
    return true;
  }
  const part = node.properties.nodes[position];
  const field = decision.operation.fields[work.field];
  if (part?.kind === "SpreadAssignment" && field?.kind === "spread" && field.source.node === part.id) {
    if (!work.store) {
      lowering.work.push({ ...work, position, store: true }, { kind: "expression", node: part.expression });
      return true;
    }
    const value = popOperand(lowering, failure("a property spread has no evaluated source", part.origin));
    if (value.storage !== decision.operands[work.field]) return callerDefect("a spread needs its original source storage", part.origin);
    const source = holdReceiver(lowering, value);
    if (source === null) return false;
    const site = siteOf(lowering.body, part);
    for (const property of field.properties) {
      const result = temporary(lowering, property.storage, site);
      if (result === null || !readStructuralProperty(lowering, part, property.name, source, result)
        || !emitStatement(lowering.state, { ...site, kind: "initialize-property", receiver, slot: { kind: "property", name: property.name, directPart: null },
          operand: { kind: "place", place: result } })) return false;
    }
    lowering.work.push({ ...work, position: position + 1, field: work.field + 1, store: false });
    return true;
  }
  if ((part?.kind !== "PropertyAssignment" && part?.kind !== "ShorthandPropertyAssignment") || field?.source.node !== part.id || field.kind === "spread")
    return callerDefect("an object field initialization requires its actual authored property", node.origin);
  const operand = part.kind === "PropertyAssignment" ? part.initializer : part.name.kind === "Identifier" ? part.name
    : callerDefect("a shorthand initializer requires its original value identifier", part.origin);
  if (!work.store) {
    lowering.work.push({ ...work, position, store: true }, { kind: "expression", node: operand });
    return true;
  }
  const value = popOperand(lowering, failure("an object field has no evaluated initializer", part.origin));
  if (value.storage !== decision.operands[work.field]) return callerDefect("an object field requires its selected storage", part.origin);
  if (!emitStatement(lowering.state, { ...siteOf(lowering.body, operand), kind: "initialize-property", receiver,
    slot: field.kind === "property" ? { kind: field.kind, name: field.name, directPart: position } : { kind: field.kind, declaration: field.declaration },
    operand: value.operand })) return false;
  lowering.work.push({ ...work, position: position + 1, field: work.field + 1, store: false });
  return true;
}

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
    const physical = lowering.body.receiver;
    if (execution.kind !== "base-initialization" || node.expression.kind !== "SuperKeyword" || lowering.receiver === null
      || physical?.storage !== plan.receiver.storage || physical.role === "object-method" || physical.declaration.owner !== plan.receiver.declaration.owner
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
    receiver = allocateReference(lowering, node, "class", plan.receiver.storage, execution.failure);
    if (receiver === null) return false;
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
        || ready.receiver === undefined || ready.captures.length !== 0 || ready.params.length !== 0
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
