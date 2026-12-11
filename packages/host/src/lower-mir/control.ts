import type { BlockId, ConstId, PlaceId, TyId } from "../ids/contract.js";
import type { CaseClause, DefaultClause, VariableDeclaration, VariableDeclarationList } from "../ir-hir/contract.js";
import type { IteratorCallDecision } from "../ir-infer/contract.js";
import type { IteratorExecutionRole, Signature } from "../ir-types/contract.js";
import type { BinaryExpression, BreakStatement, ConditionalExpression, ContinueStatement, DoStatement, Expression, ForInOrOfStatement, ForOfStatement, ForStatement, IfStatement, LabeledStatement, NodeHeader, SwitchStatement, TryStatement, WhileStatement } from "../ir-hir/contract.js";
import type { MirCallArgument, MirOperand, MirRvalue, MirStatement, MirUnwind } from "../ir-mir/contract.js";
import type { ConversionDecision, TypedOperation, TypedPhase, TypedValue } from "../ir-tir/contract.js";
import { rawValueTypeOf as rawType } from "../ir-tir/index.js";
import type { ConditionBranches, ConditionConsumer, ConditionFinish, ConditionalDestination, ControlScope, Discard, Evaluated, HandlerScope, IteratorProtection, LocalScope, LoopContinuation, Lowering, SwitchDispatch, SwitchTarget, TryProtection, Work } from "./model.js";
import { callerDefect, executingValue, failure, notLoweredYet, siteOf } from "./model.js";
import { booleanControl, logicalCondition } from "./condition.js";
import { writeInvocation } from "./operations.js";
import { held, holdReceiver, observePendingRead, popOperand, pushOperand, readPlace, saveBeforeControl, saveRead, temporary } from "./operands.js";
import { beginLocalScope, bindIterationTuple, cleanupEntry, declareCatchLocal, declareIterationLocal, endLocalScope, leaveLocalScopes, leaveProtectedScopes, prepareCaseLocals, unwindToHandler } from "./bindings.js";
import type { ReadAnchor } from "./state.js";
import { buildDetachedBlock, constantOperand, emitBeforeTerminator, emitStatement, enterBlock, enterTryPart, markProtectedEntry, markRead, newBlock, newFieldPlace, newPlace, newTryRegion, terminate } from "./state.js";

export function finishReturn(lowering: Lowering, node: NodeHeader, result: Evaluated | null): boolean {
  let cleanup = lowering.protection;
  while (cleanup !== null && cleanup.cleanup === null) cleanup = cleanup.outer;
  if (cleanup !== null) {
    const heldResult = result?.pendingRead !== true ? result : result.kind === "plain"
      ? readPlace(lowering, result.operand.place, result.storage, result.site) : saveRead(lowering, result);
    if (result !== null && heldResult === null) return false;
    if (!leaveProtectedScopes(lowering, null, null, node, "control")) return false;
    result = heldResult;
  }
  terminate(lowering.state, { ...siteOf(lowering.body, node), kind: "return", value: result?.operand ?? null });
  return true;
}

export function enterConditional(lowering: Lowering, node: ConditionalExpression<TypedPhase>): boolean {
  const condition = popOperand(lowering, failure("a conditional completed without its control", node.origin));
  const selected = node.tsonic.selection;
  if (selected.kind !== "conditional") return callerDefect("a conditional has another selection kind", node.origin);
  const control = booleanControl(lowering, condition, node.condition);
  if (control === null) return false;
  if (selected.disposition !== "dynamic") return selectArm(lowering, node, condition, selected.disposition === "true");
  if (control.kind === "known") return selectArm(lowering, node, condition, control.value);
  const head = lowering.state.current;
  if (head === null) return callerDefect("a conditional has no executing split", node.origin);
  const site = siteOf(lowering.body, node);
  const discard = discardOf(lowering);
  const destination = conditionalDestination(lowering, node, discard, head.id, null);
  if (destination === null) return false;
  const first = newBlock(lowering.state, siteOf(lowering.body, node.whenTrue));
  if (first === null) return false;
  const otherwise = newBlock(lowering.state, siteOf(lowering.body, node.whenFalse));
  if (otherwise === null) return false;
  const switchSite = discard !== null && condition.pendingRead ? condition.site : site;
  const exit = newBlock(lowering.state, site);
  if (exit === null) return false;
  terminate(lowering.state, { ...switchSite, kind: "switch", operand: condition.operand, targets: [{ constant: control.constant, target: first }], otherwise, step: null });
  return beginConditionalArms(lowering, node, destination, first, otherwise, exit);
}

function conditionalDestination(lowering: Lowering, node: ConditionalExpression<TypedPhase>, discard: Discard | null,
  head: BlockId | ReadAnchor, before: ReadAnchor | null): ConditionalDestination | null {
  const site = siteOf(lowering.body, node);
  const storage = rawType(node.tsonic);
  if (discard !== null) return discard.read?.storage === storage ? discard
    : { ...discard, read: { before: head, site, storage, place: null } };
  const place = temporary(lowering, storage, site, before);
  return place === null ? null : { kind: "value", place };
}

function beginConditionalArms(lowering: Lowering, node: ConditionalExpression<TypedPhase>, destination: ConditionalDestination,
  first: BlockId, otherwise: BlockId, exit: BlockId): boolean {
  enterBlock(lowering.state, first);
  if (destination.kind === "discard") lowering.work.pop();
  return scheduleConditional(lowering, { kind: "conditional-true", node, destination, otherwise, exit }, true,
    destination.kind === "discard" ? destination : null);
}

function discardOf(lowering: Lowering): Discard | null {
  const consumer = lowering.work.at(-1);
  return consumer?.kind === "discard" ? consumer : null;
}

function selectArm(lowering: Lowering, node: ConditionalExpression<TypedPhase>, condition: Evaluated, taken: boolean): boolean {
  const discard = discardOf(lowering);
  if (!observePendingRead(lowering, condition, discard?.read ?? null)) return false;
  if (discard !== null) lowering.work.pop();
  return scheduleConditional(lowering, { kind: "selected-end", node, discarded: discard !== null }, taken, discard);
}

type ConditionalWork = Extract<Work, { readonly kind: "conditional-true" | "conditional-false" }>
  | { readonly kind: "selected-end"; readonly node: ConditionalExpression<TypedPhase>; readonly discarded: boolean };

function scheduleConditional(lowering: Lowering, work: ConditionalWork, taken: boolean, discard: Discard | null): boolean {
  const { node } = work;
  lowering.selections.set(node.condition.id, taken ? "true" : "false");
  lowering.work.push(work);
  if (discard !== null) lowering.work.push(discard);
  lowering.work.push({ kind: "expression", node: taken ? node.whenTrue : node.whenFalse });
  return true;
}

function assignSelected(lowering: Lowering, node: ConditionalExpression<TypedPhase> | BinaryExpression<TypedPhase>, place: PlaceId,
  value: Evaluated, before: BlockId | null = null): boolean {
  if (value.storage !== rawType(node.tsonic)) return callerDefect("a selected arm differs from its actual result storage", node.origin);
  const site = value.pendingRead ? value.site : siteOf(lowering.body, node);
  const statement: MirStatement = { ...site, kind: "assign", place, value: { kind: "use", operand: value.operand }, step: null };
  return before === null ? emitStatement(lowering.state, statement) : emitBeforeTerminator(lowering.state, before, statement);
}

function selectedResult(lowering: Lowering, node: ConditionalExpression<TypedPhase> | BinaryExpression<TypedPhase>, place: PlaceId): boolean {
  const value = popOperand(lowering, failure("a selected arm completed without its value", node.origin));
  return assignSelected(lowering, node, place, value);
}

export function endSelected(lowering: Lowering, { node, discarded }: Extract<Work, { readonly kind: "selected-end" }>): boolean {
  if (!discarded) {
    const value = popOperand(lowering, failure("a selected arm completed without its value", node.origin));
    if (value.storage !== rawType(node.tsonic)) return callerDefect("a selected arm differs from its actual result storage", node.origin);
    pushOperand(lowering, value);
  }
  lowering.selections.delete(node.kind === "ConditionalExpression" ? node.condition.id : node.left.id);
  return true;
}

type SelectedStore = Extract<Work, { readonly kind: "store" | "accessor-set" }>;

export function enterShortCircuit(lowering: Lowering, node: BinaryExpression<TypedPhase>, store: SelectedStore | null): boolean {
  const left = popOperand(lowering, failure("a short-circuit expression completed without its control", node.origin));
  const payload = node.tsonic;
  const selected = payload.role === "short-circuit" || payload.role === "assignment" ? payload.selection : null;
  if (selected === null || selected.kind === "conditional" || (payload.role === "assignment") !== (store !== null))
    return callerDefect("a short-circuit expression has another selection kind", node.origin);
  const when = selected.kind === "and" ? "true" : selected.kind === "or" ? "false" : "absent";
  const discard = discardOf(lowering);
  const takeRight = () => observePendingRead(lowering, left, discard?.read ?? null)
    && scheduleRight(lowering, node, when, { kind: "selected-end", node, discarded: discard !== null }, store, discard);
  if (selected.disposition === "right") return takeRight();
  if (selected.disposition === "left") return keepLeft(lowering, node, left);
  let constant: ConstId | null = null;
  const coalesced = selected.kind === "coalesce" ? lowering.typeOf(left.storage) : null;
  const rightOnMatch = selected.kind === "and";
  if (coalesced !== null) {
    if (coalesced.kind === "intrinsic" && coalesced.intrinsic === "absence")
      return takeRight();
    if (coalesced.kind !== "optional" && coalesced.kind !== "string" && !(coalesced.kind === "literal" && coalesced.value.kind === "string" && lowering.typeOf(coalesced.base).kind === "string"))
      return notLoweredYet("a coalescing selector without its selected absence carrier", node.origin);
  } else {
    const control = booleanControl(lowering, left, node.left);
    if (control === null) return false;
    if (control.kind === "known") return control.value === (selected.kind === "and")
      ? takeRight() : keepLeft(lowering, node, left);
    constant = control.constant;
  }
  const head = lowering.state.current;
  if (head === null) return callerDefect("a short-circuit expression has no executing split", node.origin);
  const resultType = rawType(payload);
  const present = selected.kind === "coalesce" && store === null && left.storage !== resultType;
  if (!present && left.storage !== resultType) return notLoweredYet("a selected result storage embedding", node.origin);
  const site = siteOf(lowering.body, node);
  const saved = present && discard === null ? holdReceiver(lowering, left) : null;
  if (present && discard === null && saved === null) return false;
  const place = discard === null ? temporary(lowering, resultType, site) : null;
  if (discard === null && place === null) return false;
  const guard = place !== null && !present && left.pendingRead ? { block: head.id, value: left } : null;
  const separateForward = place !== null && guard === null;
  const forward = separateForward ? newBlock(lowering.state, siteOf(lowering.body, node.left)) : null;
  if (separateForward && forward === null) return false;
  const right = newBlock(lowering.state, siteOf(lowering.body, node.right));
  if (right === null) return false;
  const exit = newBlock(lowering.state, site);
  if (exit === null) return false;
  const retained = forward ?? exit;
  const operand: MirOperand = saved !== null ? { kind: "place", place: saved }
    : place !== null && guard !== null ? { kind: "place", place } : left.operand;
  const switchSite = discard !== null && left.pendingRead ? left.site : site;
  terminate(lowering.state, constant === null ? { ...switchSite, kind: "absence-test", operand, absent: right, present: retained } : { ...switchSite, kind: "switch", operand,
    targets: [{ constant, target: rightOnMatch ? right : retained }], otherwise: rightOnMatch ? retained : right, step: null });
  if (forward !== null && place !== null) {
    enterBlock(lowering.state, forward);
    if (saved === null) {
      if (!assignSelected(lowering, node, place, left)) return false;
    } else {
      const payloadType = coalesced?.kind === "optional" ? coalesced.value : resultType;
      const payloadTerm = payloadType === resultType ? null : lowering.typeOf(payloadType);
      const textView = payloadTerm?.kind === "literal" && payloadTerm.value.kind === "string" && payloadTerm.base === resultType;
      const storage = textView ? payloadType : resultType;
      const view = newPlace(lowering.state, { kind: "checked", place: saved, projection: { kind: "refined" }, tir: site.tir }, storage, site.origin);
      if (view === null) return false;
      if (textView) {
        if (!emitStatement(lowering.state, { ...site, kind: "assign", place, step: null, value: {
          kind: "convert", operand: { kind: "place", place: view }, to: resultType,
          operation: { permissionScope: null, decision: { kind: "selected", operands: [storage], result: resultType, execution: { kind: "pure" },
            operation: { kind: "conversion", from: storage, to: resultType, embedding: { kind: "conversion", conversion: "string-reference-view", check: { kind: "none" } } } } },
        } })) return false;
      } else if (!assignSelected(lowering, node, place, held(view, storage, site))) return false;
    }
    terminate(lowering.state, { ...site, kind: "goto", target: exit });
  }
  enterBlock(lowering.state, right);
  const result = place === null ? null : { place, guard };
  return scheduleRight(lowering, node, when, { kind: "short-circuit-end", node, exit, result }, store, discard);
}

function scheduleRight(lowering: Lowering, node: BinaryExpression<TypedPhase>, when: "true" | "false" | "absent",
  end: Extract<Work, { readonly kind: "selected-end" | "short-circuit-end" }>, store: SelectedStore | null, discard: Discard | null): boolean {
  lowering.selections.set(node.left.id, when);
  if (discard !== null) lowering.work.pop();
  lowering.work.push(end);
  if (discard !== null) lowering.work.push(discard);
  if (store !== null) lowering.work.push(store);
  lowering.work.push({ kind: "expression", node: node.right });
  return true;
}

function keepLeft(lowering: Lowering, node: BinaryExpression<TypedPhase>, left: Evaluated): boolean {
  if (left.storage !== rawType(node.tsonic)) return notLoweredYet("a selected result storage embedding", node.origin);
  pushOperand(lowering, left);
  return true;
}

export function endShortCircuit(lowering: Lowering, pending: Extract<Work, { readonly kind: "short-circuit-end" }>): boolean {
  const { result } = pending;
  if (result !== null) {
    if (!selectedResult(lowering, pending.node, result.place)) return false;
    if (result.guard !== null && !assignSelected(lowering, pending.node, result.place, result.guard.value, result.guard.block))
      return false;
  }
  terminate(lowering.state, { ...siteOf(lowering.body, pending.node), kind: "goto", target: pending.exit });
  lowering.selections.delete(pending.node.left.id);
  enterBlock(lowering.state, pending.exit);
  if (result !== null) pushOperand(lowering, held(result.place, rawType(pending.node.tsonic), siteOf(lowering.body, pending.node)));
  return true;
}

export function endConditionalTrue(lowering: Lowering, pending: Extract<Work, { readonly kind: "conditional-true" }>): boolean {
  const { node, destination, otherwise, exit } = pending;
  if (destination.kind === "value" && !selectedResult(lowering, node, destination.place)) return false;
  terminate(lowering.state, { ...siteOf(lowering.body, node), kind: "goto", target: exit });
  enterBlock(lowering.state, otherwise);
  return scheduleConditional(lowering, { kind: "conditional-false", node, destination, exit }, false,
    destination.kind === "discard" ? destination : null);
}

export function endConditionalFalse(lowering: Lowering, pending: Extract<Work, { readonly kind: "conditional-false" }>): boolean {
  const { destination } = pending;
  if (destination.kind === "value" && !selectedResult(lowering, pending.node, destination.place)) return false;
  terminate(lowering.state, { ...siteOf(lowering.body, pending.node), kind: "goto", target: pending.exit });
  lowering.selections.delete(pending.node.condition.id);
  enterBlock(lowering.state, pending.exit);
  if (destination.kind === "value")
    pushOperand(lowering, held(destination.place, rawType(pending.node.tsonic), siteOf(lowering.body, pending.node)));
  return true;
}

export function scheduleCondition(lowering: Lowering, source: Expression<TypedPhase>, consumer: ConditionConsumer): boolean {
  const logical = consumer.kind === "conditional" && consumer.node.tsonic.selection.disposition !== "dynamic"
    ? null : logicalCondition(lowering, source);
  if (logical === null) {
    lowering.work.push(consumer, { kind: "expression", node: source });
    return true;
  }
  const { node } = consumer;
  const branches: ConditionBranches = consumer.kind === "if"
    ? { whenTrue: { node: consumer.node.thenStatement, block: null }, whenFalse: { node: consumer.node.elseStatement ?? node, block: null }, resultAnchor: null }
    : consumer.kind === "conditional"
    ? { whenTrue: { node: consumer.node.whenTrue, block: null }, whenFalse: { node: consumer.node.whenFalse, block: null }, resultAnchor: markRead(lowering.state) }
    : { whenTrue: { node: consumer.node.statement, block: consumer.kind === "do-condition" ? consumer.scope.continuation.head : null },
        whenFalse: { node, block: consumer.scope.exit }, resultAnchor: null };
  lowering.work.push({ kind: "condition-finish", node, consumer, branches },
    { kind: "condition-branch", node: logical, whenTrue: branches.whenTrue, whenFalse: branches.whenFalse });
  return true;
}

export function finishCondition(lowering: Lowering, { consumer, branches }: ConditionFinish): boolean {
  const first = branches.whenTrue.block;
  const otherwise = branches.whenFalse.block;
  if (consumer.kind === "if" || consumer.kind === "conditional") {
    if (first === null || otherwise === null) {
      const selected = first ?? otherwise;
      if (selected === null) return callerDefect("a condition has no reachable outcome", consumer.node.origin);
      enterBlock(lowering.state, selected);
      if (consumer.kind === "if") return scheduleIfArm(lowering, consumer.node, first !== null);
      const discard = discardOf(lowering);
      if (discard !== null) lowering.work.pop();
      return scheduleConditional(lowering, { kind: "selected-end", node: consumer.node, discarded: discard !== null }, first !== null, discard);
    }
    if (consumer.kind === "if") return scheduleThen(lowering, consumer.node, first, otherwise);
    const head = branches.resultAnchor;
    if (head === null) return callerDefect("a conditional has no executing split", consumer.node.origin);
    const destination = conditionalDestination(lowering, consumer.node, discardOf(lowering), head, head);
    if (destination === null) return false;
    const exit = newBlock(lowering.state, siteOf(lowering.body, consumer.node));
    return exit !== null && beginConditionalArms(lowering, consumer.node, destination, first, otherwise, exit);
  }
  consumer.scope.exit = otherwise;
  return finishLoopCondition(lowering, consumer, first);
}

export function enterIf(lowering: Lowering, node: IfStatement<TypedPhase>): boolean {
  const condition = popOperand(lowering, failure("an if completed without its condition", node.origin));
  const control = booleanControl(lowering, condition, node.expression);
  if (control === null) return false;
  if (control.kind === "known") {
    if (!observePendingRead(lowering, condition)) return false;
    return scheduleIfArm(lowering, node, control.value);
  }
  const then = newBlock(lowering.state, siteOf(lowering.body, node.thenStatement));
  if (then === null) return false;
  const otherwise = newBlock(lowering.state, siteOf(lowering.body, node.elseStatement ?? node));
  if (otherwise === null) return false;
  terminate(lowering.state, { ...siteOf(lowering.body, node), kind: "switch", operand: condition.operand,
    targets: [{ constant: control.constant, target: then }], otherwise, step: null });
  return scheduleThen(lowering, node, then, otherwise);
}

function scheduleIfArm(lowering: Lowering, node: IfStatement<TypedPhase>, takeThen: boolean): boolean {
  const selected = takeThen ? node.thenStatement : node.elseStatement;
  if (selected !== null) lowering.work.push({ kind: "statement", node: selected });
  return true;
}

function scheduleThen(lowering: Lowering, node: IfStatement<TypedPhase>, then: BlockId, otherwise: BlockId): boolean {
  enterBlock(lowering.state, then);
  lowering.work.push({ kind: "if-then-end", node, otherwise, exit: node.elseStatement === null ? otherwise : null },
    { kind: "statement", node: node.thenStatement });
  return true;
}

export function endThen(lowering: Lowering, pending: Extract<Work, { readonly kind: "if-then-end" }>): boolean {
  let exit = pending.exit;
  if (lowering.state.current !== null) {
    if (exit === null) exit = newBlock(lowering.state, siteOf(lowering.body, pending.node));
    if (exit === null) return false;
    terminate(lowering.state, { ...siteOf(lowering.body, pending.node), kind: "goto", target: exit });
  }
  enterBlock(lowering.state, pending.otherwise);
  if (pending.node.elseStatement !== null) lowering.work.push({ kind: "if-else-end", node: pending.node, exit },
    { kind: "statement", node: pending.node.elseStatement });
  return true;
}

export function endElse(lowering: Lowering, pending: Extract<Work, { readonly kind: "if-else-end" }>): boolean {
  let exit = pending.exit;
  if (lowering.state.current !== null) {
    if (exit === null) exit = newBlock(lowering.state, siteOf(lowering.body, pending.node));
    if (exit === null) return false;
    terminate(lowering.state, { ...siteOf(lowering.body, pending.node), kind: "goto", target: exit });
  }
  if (exit !== null) enterBlock(lowering.state, exit);
  return true;
}

export function enterProtected(lowering: Lowering, node: TryStatement<TypedPhase>): boolean {
  const clause = node.catchClause;
  const cleanup: TryProtection["cleanup"] = node.finallyBlock === null ? null : { kind: "finally", block: node.finallyBlock, entry: null };
  if (clause === null && cleanup === null) return callerDefect("a protected block requires its selected handler or cleanup", node.origin);
  const locals = lowering.scope;
  let handler: HandlerScope | null = null;
  if (clause !== null) {
    const variable = clause.variableDeclaration;
    const payloadScope = variable === null ? null : beginLocalScope(lowering);
    const exception = variable === null || payloadScope === null ? null : declareCatchLocal(lowering, payloadScope, variable);
    if (variable !== null && exception === null) return false;
    handler = { block: clause.block, locals: lowering.scope, entry: null, payloadScope, exception };
  }
  const { state } = lowering;
  const current = state.current;
  if (current === null) return callerDefect("a protected statement requires its active entrance", node.origin);
  const split = current.protectedEntry || current.statements.some(row => row.kind !== "storage-live" && row.kind !== "storage-dead");
  const entry = split ? newBlock(state, siteOf(lowering.body, node.tryBlock)) : current.id;
  if (entry === null) return false;
  const region = newTryRegion(state, entry);
  if (region === null) return false;
  const part = enterTryPart(state, entry, "try", null);
  if (part === null) return false;
  if (split) {
    terminate(state, { ...siteOf(lowering.body, node), kind: "goto", target: entry });
    enterBlock(state, entry);
  } else current.tryPart = part;
  markProtectedEntry(state);
  const scope: TryProtection = { node, region, outer: lowering.protection, locals, handler, cleanup, phase: "try", normal: null };
  lowering.work.push({ kind: "protected-end", scope }, { kind: "statement", node: node.tryBlock });
  lowering.protection = scope;
  return true;
}

function protectedNormal(lowering: Lowering, scope: TryProtection): boolean {
  const site = siteOf(lowering.body, scope.node);
  const target = scope.normal ?? newBlock(lowering.state, site);
  if (target === null) return false;
  scope.normal = target;
  if (scope.cleanup === null) terminate(lowering.state, { ...site, kind: "goto", target });
  else {
    const entry = cleanupEntry(lowering, scope.cleanup, scope.node, "control");
    if (entry === null) return false;
    terminate(lowering.state, { ...site, kind: "cleanup-enter", entry, continuation: target, transfer: "control" });
  }
  return true;
}

function afterProtected(lowering: Lowering, scope: TryProtection): boolean {
  const { state } = lowering;
  const cleanup = scope.cleanup;
  if (cleanup !== null && cleanup.entry !== null) {
    if (enterTryPart(state, scope.region.entry, "finally", null) === null) return false;
    scope.region.cleanup = cleanup.entry;
    scope.phase = "cleanup";
    enterBlock(state, cleanup.entry);
    markProtectedEntry(state);
    lowering.work.push({ kind: "cleanup-end", scope, entry: cleanup.entry }, { kind: "statement", node: cleanup.block });
  } else {
    lowering.protection = scope.outer;
    state.tryPart = scope.region.enclosing;
    if (scope.normal !== null) enterBlock(state, scope.normal);
  }
  return true;
}

export function endProtected(lowering: Lowering, { scope }: Extract<Work, { readonly kind: "protected-end" }>): boolean {
  const { handler, node } = scope;
  if (handler === null || handler.entry === null) {
    if (handler !== null && handler.payloadScope !== null && !endLocalScope(lowering, node, handler.payloadScope)) return false;
    if (scope.cleanup !== null && lowering.state.current !== null && !protectedNormal(lowering, scope)) return false;
    return afterProtected(lowering, scope);
  }
  if (lowering.state.current !== null) {
    if (!leaveLocalScopes(lowering, scope.locals, node) || !protectedNormal(lowering, scope)) return false;
  }
  if (enterTryPart(lowering.state, scope.region.entry, "catch", handler.exception) === null) return false;
  scope.region.handler = handler.entry;
  scope.phase = "catch";
  enterBlock(lowering.state, handler.entry);
  markProtectedEntry(lowering.state);
  lowering.work.push({ kind: "handler-end", scope }, { kind: "statement", node: handler.block });
  return true;
}

export function endHandler(lowering: Lowering, { scope }: Extract<Work, { readonly kind: "handler-end" }>): boolean {
  const handler = scope.handler;
  if (handler === null) return callerDefect("a catch completion requires its selected handler", scope.node.origin);
  if (handler.payloadScope !== null && !endLocalScope(lowering, scope.node, handler.payloadScope)) return false;
  if (lowering.state.current !== null && !protectedNormal(lowering, scope)) return false;
  return afterProtected(lowering, scope);
}

export function endCleanup(lowering: Lowering, { scope, entry }: Extract<Work, { readonly kind: "cleanup-end" }>): boolean {
  lowering.protection = scope.outer;
  const { state, body } = lowering;
  state.tryPart = scope.region.enclosing;
  const resumes = state.current !== null;
  if (resumes) terminate(state, { ...siteOf(body, scope.node), kind: "cleanup-resume", entry });
  const normal = scope.normal;
  if (normal !== null) {
    enterBlock(state, normal);
    if (!resumes) terminate(state, { ...siteOf(body, scope.node), kind: "unreachable" });
  }
  return true;
}

export function enterSwitch(lowering: Lowering, node: SwitchStatement<TypedPhase>): boolean {
  const subject = popOperand(lowering, failure("a switch completed without its subject", node.origin));
  const clauses = node.caseBlock.clauses.nodes;
  let first: SwitchTarget<CaseClause<TypedPhase>> | null = null;
  let ordered: SwitchTarget<CaseClause<TypedPhase>> | null = null;
  let whenTrue: SwitchTarget<CaseClause<TypedPhase>> | null = null;
  let whenFalse: SwitchTarget<CaseClause<TypedPhase>> | null = null;
  let fallback: SwitchTarget<DefaultClause<TypedPhase>> | null = null;
  for (const [position, clause] of clauses.entries()) {
    if (clause === undefined) return callerDefect("a switch clause list has a hole", node.origin);
    if (clause.kind === "DefaultClause") {
      if (fallback !== null) return callerDefect("a switch has more than one default clause", clause.origin);
      fallback = { node: clause, position };
      continue;
    }
    if (ordered !== null) continue;
    const literal = fastBooleanLabel(lowering, clause, subject);
    if (literal === null) ordered = first ?? { node: clause, position };
    else {
      const target = literal ? (whenTrue ??= { node: clause, position }) : (whenFalse ??= { node: clause, position });
      first ??= target;
    }
  }
  const hasTests = ordered === null && first !== null;
  const control = hasTests ? booleanControl(lowering, subject, node.expression) : null;
  if (hasTests && control === null) return false;
  const saved = ordered === null ? subject : switchSubject(lowering, subject);
  if (saved === null) return false;
  const site = siteOf(lowering.body, node);
  const enclosing = lowering.scope;
  if (!prepareCaseLocals(lowering, node.caseBlock)) return false;
  const scope: Extract<ControlScope, { readonly kind: "switch" }> = { kind: "switch", node, exit: null, continuation: null,
    locals: lowering.scope, protection: lowering.protection };
  const dispatch: SwitchDispatch = { node, scope, enclosing, entries: new Map() };
  lowering.labels.set(node.id, scope);
  lowering.work.push({ kind: "switch-clause", ...dispatch, position: 0 });
  if (ordered !== null)
    return scheduleSwitchTest(lowering, { kind: "switch-test", ...ordered, dispatch, subject: saved, fallback });
  const otherwise = switchTarget(lowering, dispatch, (control?.kind === "known" && control.value ? whenTrue : whenFalse) ?? fallback);
  if (otherwise === null) return false;
  const match = control?.kind === "dynamic" ? switchTarget(lowering, dispatch, whenTrue ?? fallback) : otherwise;
  if (match === null) return false;
  terminate(lowering.state, { ...site, kind: "switch", operand: subject.operand,
    targets: control?.kind === "dynamic" && match !== otherwise ? [{ constant: control.constant, target: match }] : [], otherwise, step: null });
  return true;
}

function switchTarget(lowering: Lowering, dispatch: SwitchDispatch, target: SwitchTarget | null): BlockId | null {
  const { node, scope, entries } = dispatch;
  if (target === null) {
    scope.exit ??= newBlock(lowering.state, siteOf(lowering.body, node));
    return scope.exit;
  }
  const block = newBlock(lowering.state, siteOf(lowering.body, target.node));
  if (block !== null) entries.set(target.position, block);
  return block;
}

function switchEquality(clause: CaseClause<TypedPhase>, subject: Evaluated): TypedOperation {
  const outcome = clause.tsonic.operation;
  if (outcome.kind !== "decided" || outcome.decision.decision.operands[0] !== subject.storage)
    return callerDefect("a case has no selected equality of its actual subject", clause.origin);
  return outcome.decision;
}

function fastBooleanLabel(lowering: Lowering, clause: CaseClause<TypedPhase>, subject: Evaluated): boolean | null {
  const { decision } = switchEquality(clause, subject);
  if (decision.operation.kind !== "boolean-operator" || decision.operation.operator !== "===" || decision.execution.kind !== "pure") return null;
  let test = clause.expression;
  let parentType: TyId | null = null;
  while (test.kind === "ParenthesizedExpression" || test.kind === "AsExpression"
    || test.kind === "TypeAssertionExpression" || test.kind === "SatisfiesExpression") {
    const value = executingValue(test.tsonic, test.origin);
    if (!transparentCaseValue(value)) return null;
    if (parentType !== null && parentType !== value.type)
      return callerDefect("a Boolean switch case without matching selected literal evidence", test.origin);
    parentType = value.type;
    test = test.expression;
  }
  if (test.kind !== "TrueKeyword" && test.kind !== "FalseKeyword") return null;
  const selected = test.tsonic;
  if (selected.role !== "value")
    return callerDefect("a Boolean switch case without matching selected literal evidence", test.origin);
  if (!transparentCaseValue(selected)) return null;
  if (decision.operands[1] !== selected.type || parentType !== null && parentType !== selected.type)
    return callerDefect("a Boolean switch case without matching selected literal evidence", test.origin);
  const expected = test.kind === "TrueKeyword";
  const type = lowering.typeOf(selected.type);
  const carrier = type.kind === "literal" && type.value.kind === "boolean" && type.value.value === expected
    ? lowering.typeOf(type.base) : type;
  if (carrier.kind !== "primitive" || carrier.primitive !== "bool")
    return callerDefect("a Boolean switch case without matching selected literal evidence", test.origin);
  return expected;
}

function switchSubject(lowering: Lowering, value: Evaluated): Evaluated | null {
  if (value.operand.kind === "constant") return value;
  const place = lowering.state.places[value.operand.place];
  if (value.kind === "plain" && !value.pendingRead && place?.base.kind === "local"
    && lowering.state.locals[place.base.local]?.role.kind === "temporary") return value;
  return value.anchor === undefined ? readPlace(lowering, value.operand.place, value.storage, value.site) : saveRead(lowering, value);
}

function nextSwitchTest(dispatch: SwitchDispatch, start: number): SwitchTarget<CaseClause<TypedPhase>> | null {
  const clauses = dispatch.node.caseBlock.clauses.nodes;
  for (let position = start; position < clauses.length; position += 1) {
    const node = clauses[position];
    if (node?.kind === "CaseClause") return { node, position };
  }
  return null;
}

function scheduleSwitchTest(lowering: Lowering, test: Extract<Work, { readonly kind: "switch-test" }>): boolean {
  const { node, subject } = test;
  const operation = switchEquality(node, subject);
  pushOperand(lowering, subject);
  lowering.work.push(test, { kind: "operation", node, operation, form: "binary" }, { kind: "expression", node: node.expression });
  return true;
}

export function finishSwitchTest(lowering: Lowering, test: Extract<Work, { readonly kind: "switch-test" }>): boolean {
  const { dispatch, fallback, node, position } = test;
  const result = popOperand(lowering, failure("a switch test completed without its comparison", node.origin));
  const truth = constantOperand(lowering.state, result.storage, { kind: "literal", value: { kind: "boolean", value: true } });
  if (truth === null) return false;
  const match = switchTarget(lowering, dispatch, test);
  if (match === null) return false;
  const next = nextSwitchTest(dispatch, position + 1);
  const otherwise = next === null ? switchTarget(lowering, dispatch, fallback) : newBlock(lowering.state, siteOf(lowering.body, next.node.expression));
  if (otherwise === null) return false;
  terminate(lowering.state, { ...siteOf(lowering.body, node), kind: "switch", operand: result.operand,
    targets: [{ constant: truth.constant, target: match }], otherwise, step: null });
  if (next === null) return true;
  enterBlock(lowering.state, otherwise);
  return scheduleSwitchTest(lowering, { ...test, ...next });
}

function transparentCaseValue(value: TypedValue): boolean {
  return value.conversion.kind === "identity" && value.type === value.convertedType
    && value.narrowing === null && value.demand.kind === "always";
}

export function nextSwitchClause(lowering: Lowering, pending: Extract<Work, { readonly kind: "switch-clause" }>): boolean {
  const { node, scope, enclosing, entries, position } = pending;
  const clauses = node.caseBlock.clauses.nodes;
  if (position === clauses.length) {
    if (scope.exit !== null) {
      if (lowering.state.current !== null) terminate(lowering.state, { ...siteOf(lowering.body, node), kind: "goto", target: scope.exit });
      enterBlock(lowering.state, scope.exit);
    }
    if (lowering.state.current !== null && !leaveLocalScopes(lowering, enclosing, node)) return false;
    lowering.scope = enclosing;
    lowering.labels.delete(node.id);
    return true;
  }
  const clause = clauses[position];
  if (clause === undefined) return callerDefect("a switch clause list has a hole", node.origin);
  lowering.work.push({ ...pending, position: position + 1 });
  const entry = entries.get(position);
  if (entry === undefined && lowering.state.current === null) return true;
  const site = siteOf(lowering.body, clause);
  const block = entry ?? newBlock(lowering.state, site);
  if (block === null) return false;
  if (lowering.state.current !== null) terminate(lowering.state, { ...site, kind: "goto", target: block });
  enterBlock(lowering.state, block);
  const statements = clause.statements.nodes;
  for (let index = statements.length - 1; index >= 0; index -= 1) {
    const statement = statements[index];
    if (statement === undefined) return callerDefect("a switch clause statement list has a hole", clause.origin);
    lowering.work.push({ kind: "statement", node: statement });
  }
  return true;
}

export function breaks(lowering: Lowering, node: BreakStatement<TypedPhase>): boolean {
  const target = node.tsonic.target;
  if (target.body !== lowering.body.body) return callerDefect("a break targets another body", node.origin);
  const scope = lowering.labels.get(target.node);
  if (scope === undefined) return callerDefect("a break has no active selected target", node.origin);
  if (scope.exit === null) {
    const exit = newBlock(lowering.state, siteOf(lowering.body, scope.node));
    if (exit === null) return false;
    scope.exit = exit;
  }
  if (!leaveProtectedScopes(lowering, scope.protection, scope.locals, node, "control")) return false;
  terminate(lowering.state, { ...siteOf(lowering.body, node), kind: "goto", target: scope.exit });
  return true;
}

export function endLabel(lowering: Lowering, node: LabeledStatement<TypedPhase>, scope: Extract<ControlScope, { readonly kind: "label" }>): boolean {
  if (scope.exit !== null) {
    if (lowering.state.current !== null) terminate(lowering.state, { ...siteOf(lowering.body, node), kind: "goto", target: scope.exit });
    enterBlock(lowering.state, scope.exit);
  }
  lowering.labels.delete(node.tsonic.target.node);
  return true;
}

export function continues(lowering: Lowering, node: ContinueStatement<TypedPhase>): boolean {
  const target = node.tsonic.target;
  if (target.body !== lowering.body.body) return callerDefect("a continue targets another body", node.origin);
  const scope = lowering.labels.get(target.node);
  if (scope === undefined || scope.continuation === null) return callerDefect("a continue has no active loop target", node.origin);
  const next = continuationTarget(lowering, scope.continuation);
  if (next === null) return false;
  if (!leaveProtectedScopes(lowering, scope.continuation.protection, scope.continuation.locals, node, "control")) return false;
  terminate(lowering.state, { ...siteOf(lowering.body, node), kind: "goto", target: next });
  return true;
}

export function enterFor(lowering: Lowering, { node, headerScope }: Extract<Work, { readonly kind: "for" }>): boolean {
  const { state, body } = lowering;
  const head = newBlock(state, siteOf(body, node.statement));
  if (head === null) return false;
  terminate(state, { ...siteOf(body, node), kind: "goto", target: head });
  enterBlock(state, head);
  const continuation: LoopContinuation = { head, locals: lowering.scope, protection: lowering.protection,
    update: node.incrementor === null ? null : { expression: node.incrementor, block: null } };
  const { scope, previous } = placeLoop(lowering, node, continuation);
  if (headerScope !== null) lowering.work.push({ kind: "scope-end", node, scope: headerScope });
  if (node.condition !== null) return scheduleCondition(lowering, node.condition, { kind: "for-condition", node, scope, previous });
  lowering.work.push({ kind: "for-end", node, scope, previous }, { kind: "statement", node: node.statement });
  return true;
}

export function enterIteration(lowering: Lowering, node: ForInOrOfStatement<TypedPhase>): boolean {
  const { state, body } = lowering;
  const plan = node.tsonic;
  const initializer = node.initializer;
  if (plan.role === "protocol" || node.awaitModifier !== null || initializer.kind !== "VariableDeclarationList")
    return notLoweredYet("a for-of without its selected synchronous iteration and binding", node.origin);
  const declaration = initializer.declarations.nodes[0];
  if (initializer.declarations.nodes.length !== 1 || declaration === undefined || initializer.tsonic.role !== "ordinary")
    return callerDefect("a for-of must retain one actual iteration binding", node.origin);
  if ((node.kind === "ForInStatement") !== (plan.role === "property-keys"))
    return callerDefect("property-key traversal belongs to its own for-in", node.origin);
  if (plan.role === "iterator") {
    if (node.kind !== "ForOfStatement") return callerDefect("a value iterator belongs to a for-of", node.origin);
    return enterProtocolLoop(lowering, node, initializer, declaration);
  }
  const element = plan.role === "string" ? plan.value.decision.result : plan.index.read;
  const cursorType = plan.role === "string" ? plan.advance.decision.result : plan.index.key;
  const receiverType = plan.role === "string" ? plan.test.decision.operands[0]
    : plan.role === "property-keys" ? plan.keys.decision.operands[0] : plan.index.receiver;
  const byReference = plan.role === "string" || plan.index.holding === "by-reference";
  const value = popOperand(lowering, failure("an indexed for-of has no evaluated receiver", node.origin));
  if (element === null || value.storage !== receiverType || plan.role !== "string" && plan.index.write !== null)
    return callerDefect("an indexed for-of must retain its actual receiver and read-only element", node.origin);
  const scope = beginLocalScope(lowering);
  const site = siteOf(body, node);
  let receiver: PlaceId | null;
  if (plan.role === "property-keys") {
    const lookup = plan.keys.decision;
    if (!byReference || lookup.result !== plan.index.receiver || lookup.operation.kind !== "property-key-view" || lookup.execution.kind !== "pure")
      return callerDefect("a key traversal requires its selected reference-backed sequence", node.origin);
    receiver = temporary(lowering, lookup.result, site);
    if (receiver === null || !emitStatement(state, { ...site, kind: "assign", place: receiver,
      value: { kind: "unary", operation: plan.keys, operand: value.operand }, step: null })) return false;
  } else receiver = byReference ? holdReceiver(lowering, value)
    : value.operand.kind === "place" ? value.operand.place : callerDefect("an in-place for-of must retain the actual array location", node.origin);
  if (receiver === null) return false;
  const cursor = temporary(lowering, cursorType, site);
  if (cursor === null) return false;
  const cursorBase = state.places[cursor]?.base;
  if (cursorBase?.kind !== "local") return callerDefect("an iteration cursor must have private local storage", node.origin);
  if (byReference) {
    const saved = state.places[receiver]?.base;
    if (saved?.kind !== "local" || state.locals[saved.local]?.role.kind !== "temporary")
      return callerDefect("a by-reference iteration must retain its once-evaluated receiver", node.origin);
    scope.locals.push(saved.local);
  }
  scope.locals.push(cursorBase.local);
  const zero = constantOperand(state, cursorType, { kind: "literal", value: {
    kind: "number", token: "0", value: { numerator: 0n, denominator: 1n, negativeZero: false },
  } });
  const one = plan.role === "string" ? null : constantOperand(state, cursorType, { kind: "literal", value: {
    kind: "number", token: "1", value: { numerator: 1n, denominator: 1n, negativeZero: false },
  } });
  if (zero === null || plan.role !== "string" && one === null || !emitStatement(state, { ...site, kind: "assign", place: cursor,
    value: { kind: "use", operand: zero }, step: null })) return false;
  const head = newBlock(state, site);
  if (head === null) return false;
  const next = newBlock(state, siteOf(body, declaration));
  if (next === null) return false;
  const done = newBlock(state, site);
  if (done === null) return false;
  const operand: MirOperand = { kind: "place", place: cursor };
  const indexed = plan.role !== "string" ? newPlace(state, { kind: "checked", place: receiver, projection: { kind: "index", operand }, tir: site.tir }, element, site.origin) : null;
  if (plan.role !== "string" && indexed === null) return false;
  terminate(state, { ...site, kind: "goto", target: head });
  enterBlock(state, head);
  const collection: MirOperand = { kind: "place", place: receiver };
  if (plan.role === "string") {
    const condition = temporary(lowering, plan.test.decision.result, site);
    const yes = constantOperand(state, plan.test.decision.result, { kind: "literal", value: { kind: "boolean", value: true } });
    if (condition === null || yes === null || !emitStatement(state, { ...site, kind: "assign", place: condition,
      value: { kind: "binary", operation: plan.test, left: collection, right: operand }, step: null })) return false;
    terminate(state, { ...site, kind: "switch", operand: { kind: "place", place: condition },
      targets: [{ constant: yes.constant, target: next }], otherwise: done, step: null });
  } else if (indexed !== null) terminate(state, { ...site, kind: "indexed-test", place: indexed, next, done });
  const loop = placeLoop(lowering, node, { head, update: null, locals: scope, protection: lowering.protection });
  loop.scope.exit = done;
  enterBlock(state, next);
  const bodyScope = beginLocalScope(lowering);
  let place = indexed;
  let stride: MirOperand | null = one;
  if (plan.role === "string") {
    const width = temporary(lowering, cursorType, site);
    if (width === null || !emitStatement(state, { ...site, kind: "assign", place: width,
      value: { kind: "binary", operation: plan.width, left: collection, right: operand }, step: null })) return false;
    stride = { kind: "place", place: width };
    if (!writeInvocation(lowering, node, plan.value, [collection, operand, stride], declaration)) return false;
    const produced = popOperand(lowering, failure("a native string iteration has no materialized element", node.origin));
    if (produced.storage !== element || produced.operand.kind !== "place")
      return callerDefect("a native string iteration retains the actual selected string value", node.origin);
    place = produced.operand.place;
  }
  if (place === null || stride === null || !bindIterationValue(lowering, node, initializer, declaration, bodyScope, element, place, plan.storage, plan.conversion)) return false;
  if (!emitStatement(state, { ...site, kind: "assign", place: cursor,
      value: { kind: "binary", operation: plan.advance, left: operand, right: stride }, step: null })) return false;
  lowering.work.push({ kind: "scope-end", node, scope }, { kind: "for-end", node, scope: loop.scope, previous: loop.previous },
    { kind: "scope-end", node: declaration, scope: bodyScope }, { kind: "statement", node: node.statement });
  return true;
}

function bindIterationValue(lowering: Lowering, node: ForInOrOfStatement<TypedPhase>, initializer: VariableDeclarationList<TypedPhase>,
  declaration: VariableDeclaration<TypedPhase>, bodyScope: LocalScope, element: TyId, place: PlaceId, storage: TyId, conversion: ConversionDecision): boolean {
  const lexical = initializer.flags.includes("Let") || initializer.flags.includes("Const");
  if ("role" in declaration.tsonic) {
    const pattern = declaration.name;
    if (pattern.kind !== "ArrayBindingPattern" || declaration.initializer !== null
      || conversion.kind !== "identity" || pattern.tsonic.storage !== element || storage !== element)
      return callerDefect("an iteration tuple binding must consume its actual checked element", declaration.origin);
    return bindIterationTuple(lowering, pattern, place, lexical);
  } else {
    const destination = declareIterationLocal(lowering, bodyScope, declaration, lexical);
    if (destination === null) return false;
    if (conversion.kind === "deferred") return notLoweredYet("a deferred iteration element conversion", node.origin);
    if (conversion.kind !== "identity" && conversion.operation.decision.execution.kind !== "pure")
      return notLoweredYet("an effectful iteration element conversion", node.origin);
    const accessed: MirOperand = { kind: "place", place };
    const binding: MirRvalue = conversion.kind === "identity"
      ? { kind: "use", operand: accessed }
      : { kind: "convert", operand: accessed, operation: conversion.operation, to: storage };
    return emitStatement(lowering.state, { ...siteOf(lowering.body, node), kind: "assign", place: destination, value: binding, step: null });
  }
}

function iteratorCall(lowering: Lowering, node: ForOfStatement<TypedPhase>, role: IteratorExecutionRole, selection: IteratorCallDecision,
  receiver: PlaceId, scope: LocalScope): PlaceId | null {
  const signature = lowering.signatureOf(selection.signature);
  const arguments_ = iteratorArguments(node, signature.parameters);
  if (!saveBeforeControl(lowering, true, true)) return null;
  const site = siteOf(lowering.body, node);
  const destination = temporary(lowering, signature.result, site);
  if (destination === null) return null;
  const base = lowering.state.places[destination]?.base;
  if (base?.kind !== "local") return callerDefect("an iterator call requires its own saved result", node.origin);
  scope.locals.push(base.local);
  const next = newBlock(lowering.state, site);
  if (next === null) return null;
  const unwind = unwindToHandler(lowering, node);
  if (unwind === null) return null;
  emitIteratorCall(lowering, node, role, selection, receiver, arguments_, destination, next, unwind);
  return destination;
}

function iteratorArguments(node: ForOfStatement<TypedPhase>, parameters: Signature["parameters"]): readonly MirCallArgument[] {
  const arguments_: MirCallArgument[] = [];
  for (const formal of parameters) {
    if (formal.kind === "rest") return notLoweredYet("the selected empty rest backing of an iterator method", node.origin);
    if (!formal.acceptsOmission) return callerDefect("an iterator method cannot supply a required source argument", node.origin);
    arguments_.push({ kind: "omitted" });
  }
  return arguments_;
}

function emitIteratorCall(lowering: Lowering, node: ForOfStatement<TypedPhase>, role: IteratorExecutionRole, selection: IteratorCallDecision,
  receiver: PlaceId, arguments_: readonly MirCallArgument[], destination: PlaceId | null, next: BlockId, unwind: MirUnwind): void {
  terminate(lowering.state, { ...siteOf(lowering.body, node), kind: "call", callee: { kind: "iterator", role, selection },
    receiver: { kind: "place", place: receiver }, arguments: arguments_, destination, next, unwind, step: null });
  enterBlock(lowering.state, next);
}

export function endIterator(lowering: Lowering, scope: IteratorProtection): boolean {
  const { cleanup, node } = scope;
  const { state, body } = lowering;
  if (lowering.protection !== scope) return callerDefect("iterator departure needs its own active protection", node.origin);
  const site = siteOf(body, node);
  const close = (entry: BlockId | null, pendingThrow: boolean): boolean => entry === null || buildDetachedBlock(state, entry, () => {
    const arguments_ = iteratorArguments(node, lowering.signatureOf(cleanup.close.signature).parameters);
    if (!saveBeforeControl(lowering, true, true)) return false;
    const next = newBlock(state, site);
    if (next === null) return false;
    const unwind = pendingThrow ? { kind: "handler", target: next, exception: null } satisfies MirUnwind : unwindToHandler(lowering, node);
    if (unwind === null) return false;
    emitIteratorCall(lowering, node, "close", cleanup.close, cleanup.receiver, arguments_, null, next, unwind);
    terminate(state, { ...site, kind: "cleanup-resume", entry });
    return true;
  });
  scope.phase = "cleanup";
  const completed = close(cleanup.entry, false) && close(cleanup.unwindEntry, true);
  lowering.protection = scope.outer;
  return completed;
}

function enterProtocolLoop(lowering: Lowering, node: ForOfStatement<TypedPhase>, initializer: VariableDeclarationList<TypedPhase>,
  declaration: VariableDeclaration<TypedPhase>): boolean {
  const plan = node.tsonic;
  if (plan.role !== "iterator") return callerDefect("a protocol loop requires its selected calls", node.origin);
  if (plan.calls.close?.optional === true) return notLoweredYet("the selected optional iterator close presence", node.origin);
  const [arm] = plan.results;
  if (plan.results.length !== 1 || arm === undefined) return notLoweredYet("the selected iterator result alternative control", node.origin);
  const source = popOperand(lowering, failure("an iterator has no evaluated iterable", node.origin));
  if (source.storage !== plan.calls.receiver || source.operand.kind !== "place")
    return callerDefect("iterator acquisition requires its actual iterable operand", node.origin);
  const { state } = lowering;
  const site = siteOf(lowering.body, node);
  const scope = beginLocalScope(lowering);
  const cursor = iteratorCall(lowering, node, "acquire", plan.calls.acquire, source.operand.place, scope);
  if (cursor === null) return false;
  const head = state.current?.id;
  if (head === undefined) return callerDefect("a successful iterator acquisition requires its normal successor", node.origin);
  const close: IteratorProtection | null = plan.calls.close === null ? null : {
    node, outer: lowering.protection, locals: scope, handler: null, phase: "try",
    cleanup: { kind: "iterator", close: plan.calls.close.call, receiver: cursor, entry: null, unwindEntry: null },
  };
  const loop = placeLoop(lowering, node, { head, update: null, locals: scope, protection: close ?? lowering.protection });
  const bodyScope = beginLocalScope(lowering);
  const result = iteratorCall(lowering, node, "next", plan.calls.next, cursor, bodyScope);
  if (result === null) return false;
  let read = 0;
  const memberPlace = (member: "done" | "value"): PlaceId | null => {
    const decision = plan.calls.reads[read++];
    if (decision === undefined || decision.arm !== 0 || decision.member !== member)
      return callerDefect("the result alternative must retain its selected member", node.origin);
    if (decision.kind === "getter") return iteratorCall(lowering, node, { arm: decision.arm, member }, decision.getter, result, bodyScope);
    if (decision.kind === "declared-property") return notLoweredYet("the selected declaration-only iterator result property", node.origin);
    const { field } = decision;
    const { read: storage, location } = field.decision;
    if (storage === null || location.kind !== "data" || location.receiver !== "by-reference")
      return callerDefect("an iterator result field retains its actual readable data location", node.origin);
    return newFieldPlace(state, result, field, storage, site, lowering.nativeFieldOf);
  };
  if (arm.done.kind === "read") {
    if (arm.done.optional) return notLoweredYet("an optional iterator result test", node.origin);
    const done = memberPlace("done");
    if (done === null) return false;
    const test = booleanControl(lowering, held(done, arm.done.member.type, site), node);
    if (test === null) return false;
    if (test.kind === "known" && state.places[done]?.base.kind === "place") {
      const read = readPlace(lowering, done, arm.done.member.type, site);
      if (read === null) return false;
      const saved = read.operand.kind === "place" ? state.places[read.operand.place]?.base : undefined;
      if (saved?.kind !== "local") return callerDefect("an iterator read requires its evaluated completion value", node.origin);
      bodyScope.locals.push(saved.local);
    }
    if (test.kind === "dynamic" || test.value) {
      const exit = newBlock(state, site);
      if (exit === null) return false;
      loop.scope.exit = exit;
      if (test.kind === "known") {
        if (!endLocalScope(lowering, node, bodyScope)) return false;
        terminate(state, { ...site, kind: "goto", target: exit });
        lowering.work.push({ kind: "scope-end", node, scope });
        return closeLoop(lowering, { kind: "for-end", node, scope: loop.scope, previous: loop.previous });
      }
      const completed = newBlock(state, site);
      if (completed === null) return false;
      const continuing = newBlock(state, siteOf(lowering.body, declaration));
      if (continuing === null) return false;
      terminate(state, { ...site, kind: "switch", operand: { kind: "place", place: done },
        targets: [{ constant: test.constant, target: completed }], otherwise: continuing, step: null });
      enterBlock(state, completed);
      if (!leaveLocalScopes(lowering, scope, node)) return false;
      terminate(state, { ...site, kind: "goto", target: exit });
      enterBlock(state, continuing);
    }
  }
  if (arm.value === null) return callerDefect("a continuing iterator alternative must select its actual value", node.origin);
  const value = memberPlace("value");
  if (value === null) return false;
  if (close !== null) lowering.protection = close;
  if (!bindIterationValue(lowering, node, initializer, declaration, bodyScope, arm.value.type, value, plan.storage, plan.conversion)) return false;
  lowering.work.push({ kind: "scope-end", node, scope });
  if (close !== null) lowering.work.push({ kind: "iterator-end", scope: close });
  lowering.work.push({ kind: "for-end", node, scope: loop.scope, previous: loop.previous },
    { kind: "scope-end", node: declaration, scope: bodyScope }, { kind: "statement", node: node.statement });
  return true;
}

function placeLoop(lowering: Lowering, node: ForStatement<TypedPhase> | ForInOrOfStatement<TypedPhase> | WhileStatement<TypedPhase> | DoStatement<TypedPhase>, continuation: LoopContinuation):
  { readonly scope: Extract<ControlScope, { readonly kind: "loop" }>; readonly previous: ControlScope | undefined } {
  let child: NodeHeader = node;
  for (let position = lowering.work.length - 1; position >= 0; position -= 1) {
    const pending = lowering.work[position];
    if (pending?.kind !== "label-end" || pending.node.statement !== child) break;
    pending.scope.continuation = continuation;
    child = pending.node;
  }
  const previous = lowering.labels.get(node.id);
  const scope: Extract<ControlScope, { readonly kind: "loop" }> = { kind: "loop", node, exit: null, continuation,
    locals: continuation.locals, protection: continuation.protection };
  lowering.labels.set(node.id, scope);
  return { scope, previous };
}

export function endFor(lowering: Lowering, pending: Extract<Work, { readonly kind: "for-end" }>): boolean {
  const { node, scope } = pending;
  if (lowering.state.current !== null) {
    const target = continuationTarget(lowering, scope.continuation);
    if (target === null) return false;
    terminate(lowering.state, { ...siteOf(lowering.body, node), kind: "goto", target });
  }
  const update = scope.continuation.update;
  if (update === null || update.block === null) return closeLoop(lowering, pending);
  enterBlock(lowering.state, update.block);
  const incrementor = update.expression;
  lowering.work.push({ ...pending, kind: "for-next" }, { kind: "discard", node: incrementor, read: null }, { kind: "expression", node: incrementor });
  return true;
}

function continuationTarget(lowering: Lowering, continuation: LoopContinuation): BlockId | null {
  if (continuation.update === null) return continuation.head;
  if (continuation.update.block === null) continuation.update.block = newBlock(lowering.state, siteOf(lowering.body, continuation.update.expression));
  return continuation.update.block;
}

export function nextFor(lowering: Lowering, pending: Extract<Work, { readonly kind: "for-next" }>): boolean {
  terminate(lowering.state, { ...siteOf(lowering.body, pending.node), kind: "goto", target: pending.scope.continuation.head });
  return closeLoop(lowering, pending);
}

function closeLoop(lowering: Lowering, pending: Extract<Work, { readonly kind: "for-condition" | "for-end" | "for-next" | "while-condition" | "while-end" | "do-end" | "do-condition" }>): boolean {
  const { node, scope, previous } = pending;
  if (previous === undefined) lowering.labels.delete(node.id);
  else lowering.labels.set(node.id, previous);
  if (scope.exit !== null) enterBlock(lowering.state, scope.exit);
  return true;
}

export function enterWhile(lowering: Lowering, node: WhileStatement<TypedPhase>): boolean {
  const head = newBlock(lowering.state, siteOf(lowering.body, node.expression));
  if (head === null) return false;
  terminate(lowering.state, { ...siteOf(lowering.body, node), kind: "goto", target: head });
  enterBlock(lowering.state, head);
  const { scope, previous } = placeLoop(lowering, node, { head, update: null, locals: lowering.scope, protection: lowering.protection });
  return scheduleCondition(lowering, node.expression, { kind: "while-condition", node, scope, previous });
}

export function loopCondition(lowering: Lowering, pending: Extract<Work, { readonly kind: "for-condition" | "while-condition" | "do-condition" }>): boolean {
  const condition = popOperand(lowering, failure("a loop completed without its condition", pending.node.origin));
  const control = booleanControl(lowering, condition, pending.node);
  if (control === null) return false;
  if (control.kind === "known" && !observePendingRead(lowering, condition)) return false;
  if (control.kind === "known" && !control.value) {
    if (pending.scope.exit !== null) terminate(lowering.state, { ...siteOf(lowering.body, pending.node), kind: "goto", target: pending.scope.exit });
    return closeLoop(lowering, pending);
  }
  const body = pending.kind === "do-condition" ? pending.scope.continuation.head : newBlock(lowering.state, siteOf(lowering.body, pending.node.statement));
  if (body === null) return false;
  if (control.kind === "dynamic") {
    const exit = pending.scope.exit ?? newBlock(lowering.state, siteOf(lowering.body, pending.node));
    if (exit === null) return false;
    pending.scope.exit = exit;
    terminate(lowering.state, { ...siteOf(lowering.body, pending.node), kind: "switch", operand: condition.operand,
      targets: [{ constant: control.constant, target: body }], otherwise: exit, step: null });
  } else terminate(lowering.state, { ...siteOf(lowering.body, pending.node), kind: "goto", target: body });
  return finishLoopCondition(lowering, pending, body);
}

function finishLoopCondition(lowering: Lowering, pending: Extract<ConditionConsumer, { readonly scope: ControlScope }>,
  body: BlockId | null): boolean {
  if (pending.kind === "do-condition" || body === null) return closeLoop(lowering, pending);
  enterBlock(lowering.state, body);
  if (pending.kind === "for-condition") lowering.work.push({ ...pending, kind: "for-end" }, { kind: "statement", node: pending.node.statement });
  else lowering.work.push({ ...pending, kind: "while-end" }, { kind: "statement", node: pending.node.statement });
  return true;
}

export function endWhile(lowering: Lowering, pending: Extract<Work, { readonly kind: "while-end" }>): boolean {
  if (lowering.state.current !== null) terminate(lowering.state, { ...siteOf(lowering.body, pending.node), kind: "goto", target: pending.scope.continuation.head });
  return closeLoop(lowering, pending);
}

export function enterDo(lowering: Lowering, node: DoStatement<TypedPhase>): boolean {
  const head = newBlock(lowering.state, siteOf(lowering.body, node.statement));
  if (head === null) return false;
  terminate(lowering.state, { ...siteOf(lowering.body, node), kind: "goto", target: head });
  enterBlock(lowering.state, head);
  const condition: NonNullable<LoopContinuation["update"]> = { expression: node.expression, block: null };
  const { scope, previous } = placeLoop(lowering, node, { head, update: condition, locals: lowering.scope, protection: lowering.protection });
  lowering.work.push({ kind: "do-end", node, scope, previous, condition }, { kind: "statement", node: node.statement });
  return true;
}

export function endDo(lowering: Lowering, pending: Extract<Work, { readonly kind: "do-end" }>): boolean {
  if (lowering.state.current !== null) {
    const target = continuationTarget(lowering, pending.scope.continuation);
    if (target === null) return false;
    terminate(lowering.state, { ...siteOf(lowering.body, pending.node), kind: "goto", target });
  }
  const update = pending.condition;
  if (update.block === null) return closeLoop(lowering, pending);
  enterBlock(lowering.state, update.block);
  return scheduleCondition(lowering, pending.node.expression, { kind: "do-condition", node: pending.node, scope: pending.scope,
    previous: pending.previous });
}
