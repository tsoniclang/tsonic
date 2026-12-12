import type { Diagnostic, Result } from "../diag/contract.js";
import { requirePresent, resourceLimitDiagnostic } from "../diag/index.js";
import type { BodyId, DefId, LocalId, LocalRef, PlaceId, TyId } from "../ids/contract.js";
import type { BinaryExpression, Expression, NodeHeader, ParameterDeclaration, Statement } from "../ir-hir/contract.js";
import { shortCircuitOperatorOf, unparenthesizedExpression } from "../ir-hir/index.js";
import type { MirBody, MirConstantValue, MirLocalRole, MirOperand, MirRvalue, MirUnwind } from "../ir-mir/contract.js";
import { localOwnershipOfMir } from "../ir-mir/index.js";
import type { MemberSelection, TirBody, TirEnumResolution, TirLocal, TypedBinary, TypedMember, TypedOperation, TypedPhase, TypedUnary, TypedValue } from "../ir-tir/contract.js";
import { layoutObservationOf, rawValueTypeOf as rawType } from "../ir-tir/index.js";
import type { ConstantReference, LiteralValue } from "../ir-types/contract.js";
import { fixedFormalCount, isNativeIntegerPrimitive, sameInstance } from "../ir-types/index.js";
import type { InternalBodyInput, LowerMirDeps } from "./contract.js";
import type { CheckedWrite, ControlScope, Discard, Evaluated, FieldReceiver, FieldWrite, Lowering, MemberAccess, PropertyAccess, PropertyChain, PropertyRead, Work } from "./model.js";
import { callerDefect, checkDemand, executingValue, failure, localFromSource, notLoweredYet, siteOf, workNode } from "./model.js";
import { exposeLocal, held, holdReceiver, observePendingRead, popOperand, projectSumMember, pushOperand, readPlace, saveBeforeControl, saveBeforeStore, saveRead, temporary, tupleElementPlace } from "./operands.js";
import { breaks, continues, endCleanup, endConditionalFalse, endConditionalTrue, endDo, endElse, endFor, endHandler, endIterator, endLabel, endProtected, endSelected, endShortCircuit, endThen, endWhile, enterConditional, enterDo, enterFor, enterIf, enterIteration, enterProtected, enterShortCircuit, enterSwitch, enterWhile, finishCondition, finishReturn, finishSwitchTest, loopCondition, nextFor, nextSwitchClause, scheduleCondition } from "./control.js";
import { conditionStep, shortCircuitSelection } from "./condition.js";
import { argumentPlace, enterCall, enterNativeConstruction, finishCall, finishCallSpread, beginCallRest, holdCallOperand } from "./calls.js";
import { applyAccessor, enterAccessor, finishAccessorReceiver, finishAccessorSet } from "./accessors.js";
import { beginLocalScope, declareLocal, declarations, endLocalScope, enterLocalBlock, executePlacedBlock, finishPatternValue, initializeAbsence, initializeLocal, initializePlace, internalBodyOf, nextDeclaration, prepareFunctionLocals, unwindToHandler } from "./bindings.js";
import { enterSuspension, finishSuspension } from "./suspension.js";
import { emitPlaceCheck, writeInvocation, writeOperation } from "./operations.js";
import { addEntry, constantOperand, createState, emitStatement, enterBlock, finishBody, newBlock, newFieldPlace, newLocal, newPlace, placeOfLocal, placeOfStatic, terminate } from "./state.js";
import { placeCheckAvailable, placeCheckStamp } from "./state.js";
import { beginNativeArray, nativeArray } from "./array-initialization.js";
import { beginConstruction, beginObject, finishConstruction, initializeReceiverParameters, objectField } from "./class-construction.js";

// The lowering of one typed body into its MIR graph.
//
// Nothing is selected here. Whether an operation is a statement or a control point, how a control point fails and
// whether it writes existing storage are read from the decision the node carries; a parameter's local is the body's
// own cell or the caller's storage as its row's passing mode says.
//
// The walk. A stack of pending work and a stack of evaluated operands; no native recursion in proportion to the
// nesting of the source. A node's operands are evaluated left to right, each once, and the operation is emitted
// when all of them are on the operand stack.
//
// Sites. Every record names a node of the typed body. A block names the node whose evaluation it starts; a storage
// marker names the node whose value its slot holds; an operation, and the temporary it writes, name the node of the
// operation; a return names the return statement.
//
// An operand read in place. The operand of a local is its own place, with no copy, while no record emitted between
// its evaluation and its use can write that local. A local that is not handed out is written only by a record that
// names it. A local that is handed out can also be written by a control point whose decision says it writes existing
// storage: before such a control point every operand already evaluated from a handed-out local is saved into a
// temporary, so that the value used is the one read at its authored position.
//
// Refusal. The size limit is the state's: a primitive that answers null or false has refused. Every step tests that
// answer before it makes the next record and the walk ends at the first refusal with the one diagnostic. No record
// is made after a refusal.
//
export function lowerBody(deps: LowerMirDeps, body: TirBody, internal: readonly InternalBodyInput[], provided: readonly number[]): Result<MirBody> {
  // The caller sets the limit; a value that is not a count is the caller's defect, as for the MIR verifier's limit.
  const maximumRecords = deps.limits.maximumRecords;
  if (!Number.isSafeInteger(maximumRecords) || maximumRecords < 0 || Object.is(maximumRecords, -0))
    throw new TypeError("lower-mir: maximumRecords must be a safe nonnegative count");
  const root = body.root;
  if (body.bindings.kind !== "instantiated")
    return callerDefect("LowerMir requires the selected complete body instance, not its parametric template", root.origin);
  const lowering: Lowering = { state: createState(body.body, body.bindings, body.completion, deps.limits), typeOf: deps.typeOf,
    signatureOf: deps.signatureOf, fieldInitializerOf: deps.fieldInitializerOf, nativeFieldOf: deps.nativeFieldOf,
    refusal: null, internal, internalOf: null, body, work: [], operands: [],
    exposed: new Set(), reads: new Map(), sharedReads: new Set(), selections: new Map(), localOf: new Map(), labels: new Map(), preservedLocals: new Set(), receiver: null,
    outerLocals: new Map(), scope: null, protection: null, receiverFields: null };
  const mir = enter(lowering, root) && walk(lowering) ? finish(lowering, provided) : null;
  return mir === null ? lowering.refusal ?? { kind: "refused", diagnostics: [sizeLimit(deps, body)] } : { kind: "ok", value: mir, diagnostics: [] };
}

/**
 * The one diagnostic lowering originates (§7 part 7): the shared resource-limit diagnostic, for the limit named here
 * (its only spelling), at the body's origin, against the query unit Pipeline gave.
 */
function sizeLimit(deps: LowerMirDeps, body: TirBody): Diagnostic {
  return resourceLimitDiagnostic({ owner: "lower-mir", limit: "lower-mir.maximumRecords", maximum: deps.limits.maximumRecords,
    site: { kind: "source", origin: body.root.origin }, unit: deps.unit });
}

function executionParameterLocal(header: ParameterDeclaration<TypedPhase>, body: BodyId): LocalRef {
  const local = header.tsonic.local;
  if (local === null || local.body !== body)
    return callerDefect("a parameter requires its actual executing body local and passing", header.origin);
  return local;
}

/** The locals present on entry, the first block and the entry. False: refused. */
function enter(lowering: Lowering, root: TirBody["root"]): boolean {
  const { state, body } = lowering;
  if (root.kind === "SourceFile" && body.params.length !== 0)
    return callerDefect("a module initializer has callable parameters", root.origin);
  if (body.captures.length > state.limits.maximumRecords - state.records) return false;
  const capturedLocals = body.captures.length === 0 ? null : captureIndex(body, root);
  const classReceiver = body.receiver;
  if (classReceiver !== undefined) {
    if (root.kind === "SourceFile" || lowering.signatureOf(body.signature).receiver !== null)
      return callerDefect("a class receiver belongs to a body without an authored receiver formal", root.origin);
    const local = newLocal(state, classReceiver.storage, { kind: "receiver" }, "by-value", null, root.origin);
    if (local === null) return false;
    lowering.receiver = local;
  }
  let parameters = 0;
  for (const header of body.params) {
    const row = header.tsonic;
    const parameterLocal = executionParameterLocal(header, body.body);
    if (row.passing === null)
      return callerDefect("a parameter requires its actual executing body local and passing", header.origin);
    if (row.role === "rest" && (row.passing !== "by-value" || row.initializer !== null || header.initializer.kind !== "none"
      || lowering.typeOf(row.storage).kind !== "array")) return notLoweredYet("a parameter of role rest", root.origin);
    if (header.initializer.kind !== "none" && row.initializer === null)
      return notLoweredYet("a parameter initializer without its placed execution", header.origin);
    if (row.role === "this" && lowering.receiver !== null) return callerDefect("two selected receiver parameter rows", root.origin);
    const role: MirLocalRole = row.role === "this" ? { kind: "receiver" } : { kind: "parameter", index: parameters };
    const local = newLocal(state, row.storage, role, row.passing,
      parameterLocal, header.origin);
    if (local === null) return false;
    if (row.role !== "this") parameters += 1;
    else lowering.receiver = local;
    lowering.localOf.set(parameterLocal.local, local);
    if (row.receiverField !== undefined) {
      if (classReceiver === undefined || row.role === "this" || row.role === "rest")
        return callerDefect("a parameter property requires its own constructor formal and physical receiver", header.origin);
      (lowering.receiverFields ??= []).push(header);
    }
    // The local of a row not passed by value or moved is the caller's storage: handed out from entry.
    if (localOwnershipOfMir(row.passing) === "external") lowering.preservedLocals.add(local);
  }
  if (capturedLocals !== null) for (const [index, capture] of body.captures.entries()) {
    const source = requirePresent(capturedLocals.get(index), failure("a validated capture has no actual local slot", root.origin));
    const local = newLocal(state, source.storage, { kind: "capture", index }, capture.capture, capture.local, root.origin);
    if (local === null) return false;
    lowering.localOf.set(source.id, local);
    let outer = lowering.outerLocals.get(capture.local.body);
    if (outer === undefined) { outer = new Map(); lowering.outerLocals.set(capture.local.body, outer); }
    outer.set(capture.local.local, local);
    if (localOwnershipOfMir(capture.capture) !== "body") lowering.preservedLocals.add(local);
  }
  const first = newBlock(state, siteOf(body, root));
  if (first === null) return false;
  enterBlock(state, first);
  if (!initializeReceiverParameters(lowering, "entry")) return false;
  if (!prepareFunctionLocals(lowering)) return false;
  if (root.kind === "SourceFile") lowering.work.push({ kind: "module", node: root, position: 0 });
  else if (root.kind === "Block") lowering.work.push({ kind: "statement", node: root });
  else lowering.work.push({ kind: "complete", node: root, result: "value" }, { kind: "expression", node: root });
  return true;
}

function captureIndex(body: TirBody, root: NodeHeader): ReadonlyMap<number, TirLocal> {
  const rows = new Map<BodyId, Map<LocalId, number>>();
  const locals = new Map<number, TirLocal>();
  for (const [index, capture] of body.captures.entries()) {
    if (capture.local.body === body.body) return callerDefect("a capture names its own body", root.origin);
    if (capture.capture === null)
      return callerDefect("an undecided capture in a selected body", root.origin);
    let selected = rows.get(capture.local.body);
    if (selected === undefined) { selected = new Map(); rows.set(capture.local.body, selected); }
    if (selected.has(capture.local.local)) return callerDefect("a duplicate qualified capture", root.origin);
    selected.set(capture.local.local, index);
  }
  for (const local of body.locals) {
    if (local.role !== "capture") continue;
    const from = local.capturedFrom;
    if (from === null) return callerDefect("a captured local without its qualified source", root.origin);
    const index = rows.get(from.body)?.get(from.local);
    if (index === undefined) return callerDefect("a captured local absent from the capture rows", root.origin);
    if (locals.has(index)) return callerDefect("two local slots for one capture", root.origin);
    locals.set(index, local);
  }
  if (locals.size !== body.captures.length) return callerDefect("a capture without its actual local slot", root.origin);
  return locals;
}

/** Runs the pending work to its end. False: refused. */
function walk(lowering: Lowering): boolean {
  for (let next = lowering.work.pop(); next !== undefined; next = lowering.work.pop()) {
    const done = next.kind === "module" ? moduleStatement(lowering, next)
      : next.kind === "statement" ? statement(lowering, next.node)
      : next.kind === "expression" ? expression(lowering, next.node)
      : next.kind === "condition-branch" || next.kind === "condition-leaf" || next.kind === "condition-right"
        || next.kind === "condition-restore" ? conditionStep(lowering, next)
      : next.kind === "condition-finish" ? finishCondition(lowering, next)
        : next.kind === "conditional" ? enterConditional(lowering, next.node)
          : next.kind === "short-circuit" ? enterShortCircuit(lowering, next.node, null)
            : next.kind === "short-circuit-end" ? endShortCircuit(lowering, next)
          : next.kind === "conditional-true" ? endConditionalTrue(lowering, next)
            : next.kind === "conditional-false" ? endConditionalFalse(lowering, next)
              : next.kind === "selected-end" ? endSelected(lowering, next)
        : next.kind === "declaration" ? declareLocal(lowering, next.node, next.lexical)
          : next.kind === "class-initialization" ? classInitialization(lowering, next)
          : next.kind === "class-static" ? classStatic(lowering, next)
          : next.kind === "declarations" ? nextDeclaration(lowering, next)
          : next.kind === "pattern-value" ? finishPatternValue(lowering, next.node)
          : next.kind === "tuple-value" ? tupleValue(lowering, next)
          : next.kind === "object-field" ? objectField(lowering, next)
          : next.kind === "template-part" ? formatTemplatePart(lowering, next)
          : next.kind === "native-array" ? nativeArray(lowering, next)
          : next.kind === "scope-end" ? endLocalScope(lowering, next.node, next.scope)
        : next.kind === "argument-place" ? argumentPlace(lowering, next.node, false, next.location, next.passing)
        : next.kind === "receiver-place" ? argumentPlace(lowering, next.node, true)
        : next.kind === "call" ? finishCall(lowering, next)
        : next.kind === "hold-call-operand" ? holdCallOperand(lowering, next.node)
        : next.kind === "accessor-receiver" ? finishAccessorReceiver(lowering, next)
        : next.kind === "accessor-apply" ? applyAccessor(lowering, next.node, next.member, next.write, next.receiver)
        : next.kind === "property-chain-segment" ? propertyRead(lowering, next.node, next.chain)
        : next.kind === "property-chain-guard" ? guardPropertyRead(lowering, next)
        : next.kind === "property-chain-end" ? finishPropertyChain(lowering, next.chain)
        : next.kind === "accessor-set" ? finishAccessorSet(lowering, next)
        : next.kind === "construct" ? finishConstruction(lowering, next)
        : next.kind === "call-rest" ? beginCallRest(lowering, next)
        : next.kind === "call-spread" ? finishCallSpread(lowering, next)
        : next.kind === "field-read" ? fieldRead(lowering, next)
        : next.kind === "field-write" ? fieldWrite(lowering, next)
        : next.kind === "index-receiver" ? indexReceiver(lowering, next)
        : next.kind === "index-key" ? indexKey(lowering, next)
        : next.kind === "literal-result" ? pushLiteral(lowering, next.node, next.storage, next.value)
        : next.kind === "category" ? categoryChoice(lowering, next)
        : next.kind === "suspend" ? finishSuspension(lowering, next)
        : next.kind === "operation" ? operation(lowering, next)
          : next.kind === "narrow" ? narrow(lowering, next.node, next.narrowing)
            : next.kind === "label-end" ? endLabel(lowering, next.node, next.scope)
              : next.kind === "for" ? enterFor(lowering, next)
                : next.kind === "iteration" ? enterIteration(lowering, next.node)
                : next.kind === "iterator-end" ? endIterator(lowering, next.scope)
                : next.kind === "for-end" ? endFor(lowering, next)
                  : next.kind === "for-next" ? nextFor(lowering, next)
                    : next.kind === "discard" ? discard(lowering, next)
                      : next.kind === "store" ? store(lowering, next)
                        : next.kind === "if" ? enterIf(lowering, next.node)
                          : next.kind === "switch" ? enterSwitch(lowering, next.node)
                            : next.kind === "switch-test" ? finishSwitchTest(lowering, next)
                            : next.kind === "switch-clause" ? nextSwitchClause(lowering, next)
                          : next.kind === "if-then-end" ? endThen(lowering, next)
                            : next.kind === "if-else-end" ? endElse(lowering, next)
                              : next.kind === "protected-end" ? endProtected(lowering, next)
                                : next.kind === "handler-end" ? endHandler(lowering, next)
                                  : next.kind === "cleanup-end" ? endCleanup(lowering, next)
                              : next.kind === "while-condition" || next.kind === "for-condition" || next.kind === "do-condition" ? loopCondition(lowering, next)
                                : next.kind === "while-end" ? endWhile(lowering, next)
                                  : next.kind === "do-end" ? endDo(lowering, next) : complete(lowering, next);
    if (!done) return false;
  }
  return true;
}

function moduleStatement(lowering: Lowering, pending: Extract<Work, { readonly kind: "module" }>): boolean {
  if (pending.position === pending.node.statements.nodes.length) return true;
  const slot = requirePresent(pending.node.statements.nodes[pending.position], failure("a module statement list has a hole", pending.node.origin));
  lowering.work.push({ ...pending, position: pending.position + 1 });
  if (slot.kind !== "ready-statement") return true;
  const node = slot.node;
  if (node.kind !== "FunctionDeclaration" && node.kind !== "ImportDeclaration" && node.kind !== "ExportDeclaration")
    lowering.work.push({ kind: "statement", node });
  return true;
}

function classInitialization(lowering: Lowering, pending: Extract<Work, { readonly kind: "class-initialization" }>): boolean {
  const slots = pending.node.members.nodes;
  if (lowering.state.current === null) return true;
  if (pending.position === slots.length) {
    if (pending.statics !== null)
      lowering.work.push({ kind: "class-static", node: pending.node, position: 0, statics: pending.statics });
    return true;
  }
  const member = requirePresent(slots[pending.position], failure("a class member list has a hole", pending.node.origin));
  let statics = pending.statics;
  if (member.kind === "ClassStaticBlockDeclaration" || member.kind === "PropertyDeclaration"
    && member.tsonic.placement === "static" && member.tsonic.initializer !== null) (statics ??= []).push(member);
  lowering.work.push({ ...pending, position: pending.position + 1, statics });
  if (member.kind === "PropertyDeclaration" || member.kind === "MethodDeclaration" || member.kind === "GetAccessor" || member.kind === "SetAccessor") {
    const name = member.name;
    if (name.kind === "ComputedPropertyName" && name.tsonic.kind === "computed")
      lowering.work.push({ kind: "discard", node: name, read: null }, { kind: "expression", node: name.expression });
  }
  return true;
}

function classStatic(lowering: Lowering, pending: Extract<Work, { readonly kind: "class-static" }>): boolean {
  if (lowering.state.current === null || pending.position === pending.statics.length) return true;
  const member = requirePresent(pending.statics[pending.position], failure("a class static step list has a hole", pending.node.origin));
  lowering.work.push({ ...pending, position: pending.position + 1 });
  if (member.kind === "ClassStaticBlockDeclaration")
    return executePlacedBlock(lowering, member, member.tsonic.template.body);
  const phase = member.tsonic;
  if (phase.placement !== "static" || phase.initializer === null)
    return callerDefect("a class static step must retain its actual initializer", member.origin);
  const destination = placeOfStatic(lowering.state, phase.definition, phase.storage, member.origin);
  return destination !== null && initializePlace(lowering, member, destination, phase.storage, phase.initializer);
}

/** Ends a body whose last block is still open, and assembles the graph. Null: refused. */
function finish(lowering: Lowering, entries: readonly number[]): MirBody | null {
  const { state, body } = lowering;
  if (state.current !== null) {
    const end = body.reachesEnd;
    const at = siteOf(body, body.root);
    if (end === false) terminate(state, { ...at, kind: "unreachable" });
    else {
      const completion = lowering.typeOf(body.completion);
      if (completion.kind === "intrinsic" && completion.intrinsic === "void") terminate(state, { ...at, kind: "return", value: null });
      else {
        if (end !== true) return callerDefect("the end of a body that completes with a value is reached", body.root.origin);
        const value = constantOperand(state, body.completion, { kind: "literal", value: { kind: "absence" } });
        if (value === null) return null;
        terminate(state, { ...at, kind: "return", value });
      }
    }
  }
  if (!omittedEntries(lowering, entries)) return null;
  if (lowering.outerLocals.size !== 0 && state.blocks.some(({ terminator }) =>
    terminator?.kind === "call" && terminator.callee.kind === "indirect")) {
    for (const captures of lowering.outerLocals.values()) for (const local of captures.values()) {
      const slot = state.locals[local];
      if (slot === undefined) return callerDefect("an indirect call requires each actual capture slot", body.root.origin);
      if ((slot.mode === "captured-location" || lowering.typeOf(slot.storage).kind === "declared") && placeOfLocal(state, local) === null)
        return null;
    }
  }
  return finishBody(state);
}

function omittedEntries(lowering: Lowering, entries: readonly number[]): boolean {
  const { state, body } = lowering;
  const signature = lowering.signatureOf(body.signature);
  let provided = fixedFormalCount(signature);
  let next = requirePresent(state.blocks[0], failure("a completed body has no initial block", body.root.origin)).id;
  if (entries.length === 0) return callerDefect("a selected body requires at least one offered entry", body.root.origin);
  let positionInEntries = 0;
  if (Object.is(entries[0], provided)) {
    addEntry(state, { provided, block: next });
    positionInEntries += 1;
  }
  for (let position = body.params.length - 1; position >= 0 && positionInEntries < entries.length; position -= 1) {
    const header = requirePresent(body.params[position], failure("a parameter vector has a hole", body.root.origin));
    const row = header.tsonic;
    if (row.role === "this" || row.role === "rest") continue;
    const parameterLocal = executionParameterLocal(header, body.body);
    provided -= 1;
    const formal = requirePresent(signature.parameters[provided], failure("a parameter has no selected formal", header.origin));
    if (!formal.acceptsOmission) break;
    const site = siteOf(body, header);
    const entry = newBlock(state, site);
    if (entry === null) return false;
    enterBlock(state, entry);
    const local = requirePresent(lowering.localOf.get(parameterLocal.local), failure("an omitted parameter has no selected storage", header.origin));
    if (row.initializer !== null) {
      if (!initializeLocal(lowering, header, local, row.storage, row.initializer)) return false;
    } else {
      const destination = placeOfLocal(state, local);
      if (destination === null) return false;
      if (!initializeAbsence(lowering, header, destination, row.storage)) return false;
    }
    terminate(state, { ...site, kind: "goto", target: next });
    if (Object.is(entries[positionInEntries], provided)) {
      addEntry(state, { provided, block: entry });
      positionInEntries += 1;
    }
    next = entry;
  }
  return positionInEntries === entries.length || callerDefect("required entries must be unique, admissible and in decreasing provided order", body.root.origin);
}

function statement(lowering: Lowering, node: Statement<TypedPhase>): boolean {
  // No block is open after a return: what follows it in the same statement list is reached on no path.
  if (lowering.state.current === null) return true;
  switch (node.kind) {
    case "LabeledStatement": {
      const target = node.tsonic.target;
      if (target.body !== lowering.body.body) return callerDefect("a label targets another body", node.origin);
      if (lowering.labels.has(target.node)) {
        lowering.work.push({ kind: "statement", node: node.statement });
        return true;
      }
      const scope: Extract<ControlScope, { readonly kind: "label" }> = { kind: "label", node, exit: null, continuation: null,
        locals: lowering.scope, protection: lowering.protection };
      lowering.labels.set(target.node, scope);
      lowering.work.push({ kind: "label-end", node, scope }, { kind: "statement", node: node.statement });
      return true;
    }
    case "BreakStatement": return breaks(lowering, node);
    case "ContinueStatement": return continues(lowering, node);
    case "DoStatement": return enterDo(lowering, node);
    case "ForStatement": {
      const initializer = node.initializer;
      if (initializer?.kind === "MissingDeclaration") return callerDefect("a missing declaration in for initialization", node.origin);
      const headerScope = initializer?.kind === "VariableDeclarationList" && (initializer.flags.includes("Let") || initializer.flags.includes("Const"))
        ? beginLocalScope(lowering) : null;
      lowering.work.push({ kind: "for", node, headerScope });
      if (initializer?.kind === "VariableDeclarationList") return declarations(lowering, initializer);
      if (initializer !== null) lowering.work.push({ kind: "discard", node, read: null }, { kind: "expression", node: initializer });
      return true;
    }
    case "IfStatement": return scheduleCondition(lowering, node.expression, { kind: "if", node });
    case "ForInStatement": case "ForOfStatement":
      if (node.tsonic.role === "protocol") return notLoweredYet("a selected executable iterator protocol", node.origin);
      lowering.work.push({ kind: "iteration", node }, { kind: "expression", node: node.expression });
      return true;
    case "SwitchStatement":
      lowering.work.push({ kind: "switch", node }, { kind: "expression", node: node.expression });
      return true;
    case "WhileStatement": return enterWhile(lowering, node);
    case "EmptyStatement": case "TypeAliasDeclaration": case "InterfaceDeclaration": case "EnumDeclaration": return true;
    case "ClassDeclaration": lowering.work.push({ kind: "class-initialization", node, position: 0, statics: null }); return true;
    case "ExpressionStatement":
      if (unusedNativeCodeValue(node.expression)) return true;
      lowering.work.push({ kind: "discard", node, read: null }, { kind: "expression", node: node.expression });
      return true;
    case "VariableStatement": return declarations(lowering, node.declarationList);
    case "Block": return enterLocalBlock(lowering, node);
    case "ReturnStatement":
      if (node.expression === null) return finishReturn(lowering, node, null);
      lowering.work.push({ kind: "complete", node, result: "value" }, { kind: "expression", node: node.expression });
      return true;
    case "ThrowStatement":
      lowering.work.push({ kind: "complete", node, result: "value" }, { kind: "expression", node: node.expression });
      return true;
    case "TryStatement": return enterProtected(lowering, node);
    default:
      return notLoweredYet(`the statement ${node.kind}`, node.origin);
  }
}

function unusedNativeCodeValue(expression: Expression<TypedPhase>): boolean {
  let source = expression;
  while (source.kind === "ParenthesizedExpression") {
    const { tsonic } = source;
    if (!("conversion" in tsonic) || tsonic.conversion.kind !== "identity" || tsonic.narrowing !== null || tsonic.demand.kind !== "always") return false;
    source = source.expression;
  }
  if (source.kind !== "ArrowFunction" && source.kind !== "FunctionExpression") return false;
  const { tsonic } = source;
  return tsonic.conversion.kind === "identity" && tsonic.narrowing === null && tsonic.demand.kind === "always"
    && tsonic.closure.kind === "decided" && tsonic.closure.decision.execution.kind === "pure"
    && tsonic.closure.decision.captures.length === 0;
}

/** What every value node states beside its own form, including the selected conversion after its source evaluation. */
function value(lowering: Lowering, payload: TypedValue, node: NodeHeader): void {
  switch (payload.conversion.kind) {
    case "identity": break;
    case "convert":
    case "backed-convert":
      lowering.work.push({ kind: "operation", node, operation: payload.conversion.operation, form: "convert", to: payload.convertedType, operand: node.id });
      break;
    case "deferred": return callerDefect("a deferred conversion", node.origin);
  }
  if (payload.narrowing !== null && payload.narrowing.kind !== "identity") lowering.work.push({ kind: "narrow", node, narrowing: payload.narrowing });
  checkDemand(lowering, payload, node);
}

function enumOperand(lowering: Lowering, node: NodeHeader, payload: TypedValue, resolution: TirEnumResolution): boolean {
  return namedConstantOperand(lowering, node, payload, { context: "enum-member",
    member: resolution.declaration.owner, bindings: resolution.bindings });
}

function namedConstantOperand(lowering: Lowering, node: NodeHeader, payload: TypedValue, reference: ConstantReference): boolean {
  value(lowering, payload, node);
  return pushConstant(lowering, node, rawType(payload), { kind: "constant", reference });
}

function layoutOperand(lowering: Lowering, node: NodeHeader, payload: TypedValue): boolean {
  value(lowering, payload, node);
  const storage = rawType(payload);
  const site = siteOf(lowering.body, node);
  const operand = constantOperand(lowering.state, storage, { kind: "observation", at: site.tir });
  if (operand === null) return false;
  pushOperand(lowering, { kind: "plain", operand, pendingRead: false, storage, site });
  return true;
}

function literal(lowering: Lowering, node: NodeHeader, payload: TypedValue, selected: LiteralValue): boolean {
  let storage = rawType(payload);
  const conversion = payload.conversion;
  const next = lowering.work.at(-1);
  const argument = conversion.kind === "identity" && next?.kind === "operation" && next.form === "convert" && next.operand === node.id ? next : null;
  const plan = conversion.kind === "convert" ? conversion.operation : argument?.operation ?? null;
  const converted = argument?.to ?? payload.convertedType;
  const operation = plan?.decision.operation;
  if ((selected.kind === "number" || selected.kind === "bigint") && payload.narrowing === null && plan !== null
    && operation?.kind === "conversion" && operation.embedding.kind === "conversion" && operation.embedding.conversion === "literal-fit") {
    const target = lowering.typeOf(converted);
    if (target.kind === "primitive" && isNativeIntegerPrimitive(target.primitive)) {
      const { decision, permissionScope } = plan;
      if (decision.execution.kind !== "pure" || operation.embedding.check.kind !== "none" || permissionScope !== null
        || operation.from !== storage || operation.to !== converted
        || decision.result !== converted || decision.operands.length !== 1 || decision.operands[0] !== storage)
        return callerDefect("an integer literal must retain its actual pure materialization", node.origin);
      if (argument !== null) lowering.work.pop();
      checkDemand(lowering, payload, node);
      storage = converted;
    } else value(lowering, payload, node);
  } else value(lowering, payload, node);
  const consumer = lowering.work.at(-1);
  if (consumer?.kind === "category") {
    lowering.work.pop();
    return pushLiteral(lowering, consumer.node, consumer.storage, { kind: "string",
      value: selected.kind === "absence" ? "object" : consumer.present });
  }
  if (consumer?.kind === "discard") {
    lowering.work.pop();
    return true;
  }
  return pushLiteral(lowering, node, storage, selected);
}

function pushLiteral(lowering: Lowering, node: NodeHeader, storage: TyId, selected: LiteralValue): boolean {
  return pushConstant(lowering, node, storage, { kind: "literal", value: selected });
}

function pushConstant(lowering: Lowering, node: NodeHeader, storage: TyId, selected: MirConstantValue): boolean {
  const operand = constantOperand(lowering.state, storage, selected);
  if (operand === null) return false;
  pushOperand(lowering, { kind: "plain", operand, pendingRead: false, storage, site: siteOf(lowering.body, node) });
  return true;
}

function directStaticValue(node: Expression<TypedPhase>) {
  if (node.kind !== "Identifier" || node.tsonic.role !== "value") return null;
  const value = node.tsonic;
  const resolution = value.resolution;
  return resolution.kind === "static" && resolution.aliases.length === 0 && value.demand.kind === "always"
    && value.conversion.kind === "identity" && value.type === value.convertedType && value.narrowing === null
    ? { definition: resolution.declaration.owner, storage: value.type } : null;
}

function expression(lowering: Lowering, node: Expression<TypedPhase>): boolean {
  const { state, body } = lowering;
  switch (node.kind) {
    case "ArrowFunction": case "FunctionExpression": {
      const phase = node.tsonic;
      if (!("closure" in phase) || phase.closure.kind === "deferred")
        return notLoweredYet("the actual selected callable creation", node.origin);
      const template = phase.callable.template;
      if (phase.closure.kind === "allocated-reference") {
        const { operation } = phase.closure;
        const { instance } = operation.decision.operation;
        if (template?.body !== instance.body || instance.bindings.kind !== "instantiated" || rawType(phase) !== operation.decision.result)
          return callerDefect("an allocated closure must retain its actual native body and carrier", node.origin);
        value(lowering, phase, node);
        const inputs = operation.decision.operands;
        const operands: MirOperand[] = [];
        if (operation.decision.operation.binding === "receiver") {
          if (lowering.receiver === null || body.receiver === undefined
            || operation.decision.operands[0] !== body.receiver.storage)
            return callerDefect("a receiver-bound callable requires its actual lexical class receiver", node.origin);
          const place = placeOfLocal(state, lowering.receiver);
          if (place === null) return false;
          operands.push({ kind: "place", place });
        }
        if (inputs.length > operands.length) {
          const child = internalBodyOf(lowering, node, instance.body);
          if (!sameInstance(child.instance, instance) || child.captures.length !== inputs.length - operands.length)
            return callerDefect("a managed callable requires its actual captured body instance", node.origin);
          for (const capture of child.captures) {
            const local = localFromSource(lowering, capture.local);
            if (capture.capture === null || local === undefined || state.locals[local]?.storage !== inputs[operands.length])
              return callerDefect("a managed callable requires its selected capture storage", node.origin);
            const place = placeOfLocal(state, local);
            if (place === null) return false;
            if (capture.capture === "captured-location") exposeLocal(lowering, local);
            operands.push({ kind: "place", place });
          }
        }
        return writeInvocation(lowering, node, operation, operands, null);
      }
      const decision = phase.closure.decision;
      if (decision.captures.length !== 0 || decision.execution.kind !== "pure" || template?.dependence !== "parametric")
        return notLoweredYet("the actual selected callable storage and creation effects", node.origin);
      if (rawType(phase) !== decision.carrier || lowering.typeOf(decision.carrier).kind !== "callable")
        return callerDefect("a native closure must retain its actual selected code carrier", node.origin);
      value(lowering, phase, node);
      const site = siteOf(body, node);
      const place = temporary(lowering, decision.carrier, site);
      if (place === null || !emitStatement(state, { ...site, kind: "assign", place,
        value: { kind: "closure", instance: { body: template.body, bindings: { kind: "parametric" } }, captures: [] }, step: null })) return false;
      pushOperand(lowering, held(place, decision.carrier, site));
      return true;
    }
    case "ObjectLiteralExpression":
      if (node.tsonic.role !== "value") return notLoweredYet("an object assignment pattern", node.origin);
      value(lowering, node.tsonic, node);
      return beginObject(lowering, node);
    case "ArrayLiteralExpression": {
      const phase = node.tsonic;
      if (phase.role !== "value" || phase.construction.kind !== "decided")
        return callerDefect("an array literal requires its actual selected construction", node.origin);
      value(lowering, phase, node);
      if (phase.construction.decision.decision.operation.kind === "exact-array-construction")
        return beginNativeArray(lowering, node, phase.construction.decision.decision, node.elements.nodes.length,
          position => node.elements.nodes[position], false);
      return tupleValue(lowering, { kind: "tuple-value", node, operation: phase.construction.decision, position: 0 });
    }
    case "TemplateExpression": {
      value(lowering, node.tsonic, node);
      const choice = node.tsonic.operation;
      if (choice.kind !== "decided") return callerDefect("a runtime template requires its selected operation", node.origin);
      const selected = choice.decision;
      const execution = selected.decision.execution;
      const first = node.templateSpans.nodes[0];
      if (selected.decision.operation.kind !== "string-interpolation" || execution.kind !== "invocation"
        || execution.failure !== "unwind" && execution.failure !== "abort" || first === undefined
        || selected.decision.operands.length !== node.templateSpans.nodes.length)
        return callerDefect("a runtime template requires the selected formatting of its actual substitutions", node.origin);
      if (!saveBeforeControl(lowering, false, true)) return false;
      const head = constantOperand(state, selected.decision.result, { kind: "literal", value: { kind: "string", value: node.head.text } });
      if (head === null) return false;
      if (state.current === null) return callerDefect("a runtime template needs its open block", node.origin);
      const start = state.current.id;
      const next = newBlock(state, siteOf(body, first.expression));
      if (next === null) return false;
      const unwind = execution.failure === "abort" ? { kind: "abort" } satisfies MirUnwind : unwindToHandler(lowering, node);
      if (unwind === null) return false;
      terminate(state, { ...siteOf(body, node), kind: "interpolate", stage: "start", head: head.constant, destination: null, next, unwind });
      enterBlock(state, next);
      lowering.work.push({ kind: "template-part", node, start, selected, failure: execution.failure, position: 0 }, { kind: "expression", node: first.expression });
      return true;
    }
    case "ConditionalExpression": {
      const selection = node.tsonic.selection;
      if (selection.kind !== "conditional" || selection.control !== node.condition.id
        || selection.whenTrue !== node.whenTrue.id || selection.whenFalse !== node.whenFalse.id)
        return callerDefect("a conditional selection differs from its actual operands", node.origin);
      value(lowering, node.tsonic, node);
      return scheduleCondition(lowering, node.condition, { kind: "conditional", node });
    }
    case "ThisKeyword": {
      const payload = node.tsonic;
      if (payload.role !== "receiver") return callerDefect("a receiver expression without its selected receiver", node.origin);
      value(lowering, payload, node);
      const local = lowering.receiver;
      if (local === null) return notLoweredYet("a receiver without its selected receiver row", node.origin);
      const place = placeOfLocal(state, local);
      if (place === null) return false;
      pushOperand(lowering, { kind: "local-read", operand: { kind: "place", place }, root: place, local, pendingRead: true, storage: rawType(payload), site: siteOf(body, node) });
      return true;
    }
    case "TrueKeyword":
    case "FalseKeyword":
    case "NullKeyword": {
      const payload = node.tsonic;
      if (payload.role !== "value") return notLoweredYet(`a keyword literal of role ${payload.role}`, node.origin);
      return literal(lowering, node, payload, node.kind === "NullKeyword" ? { kind: "absence" }
        : { kind: "boolean", value: node.kind === "TrueKeyword" });
    }
    case "StringLiteral":
    case "NoSubstitutionTemplateLiteral": {
      const payload = node.tsonic;
      if (payload.role !== "value") return notLoweredYet(`a string literal of role ${payload.role}`, node.origin);
      return literal(lowering, node, payload, { kind: "string", value: payload.value });
    }
    case "NumericLiteral": {
      const payload = node.tsonic;
      if (payload.role !== "value") return notLoweredYet(`a numeric literal of role ${payload.role}`, node.origin);
      return literal(lowering, node, payload, { kind: "number", token: node.text, value: payload.value });
    }
    case "BigIntLiteral": {
      const payload = node.tsonic;
      if (payload.role !== "value") return notLoweredYet(`a bigint literal of role ${payload.role}`, node.origin);
      return literal(lowering, node, payload, { kind: "bigint", token: node.text, value: payload.value });
    }
    case "Identifier": {
      const payload = node.tsonic;
      if (payload.role !== "value") return notLoweredYet(`an identifier of role ${payload.role}`, node.origin);
      const resolution = payload.resolution;
      if (resolution.kind === "intrinsic-value") {
        const type = lowering.typeOf(rawType(payload));
        if (type.kind !== "intrinsic" || type.intrinsic !== "absence")
          return callerDefect("an intrinsic undefined read must retain its native absence type", node.origin);
        return literal(lowering, node, payload, { kind: "absence" });
      }
      if (resolution.kind === "enum-member") return enumOperand(lowering, node, payload, resolution);
      if (resolution.kind === "initializer-constant")
        return namedConstantOperand(lowering, node, payload, { context: "compile-time", initializer: resolution.initializer });
      value(lowering, payload, node);
      if (resolution.kind === "static") return staticRead(lowering, node, resolution.declaration.owner, rawType(payload));
      if (resolution.kind === "error") return callerDefect("an error resolution", node.origin);
      if (resolution.kind !== "local") return notLoweredYet(`a name resolved to a ${resolution.kind}`, node.origin);
      const local = localFromSource(lowering, resolution.local);
      if (local === undefined) return notLoweredYet("a local that is not a parameter of the body", node.origin);
      const place = placeOfLocal(state, local);
      if (place === null) return false;
      pushOperand(lowering, { kind: "local-read", operand: { kind: "place", place }, root: place, local, pendingRead: true, storage: rawType(payload), site: siteOf(body, node) });
      return true;
    }
    case "ElementAccessExpression": {
      const payload = node.tsonic;
      if ("selection" in payload && payload.role === "value") {
        if (node.flags.includes("OptionalChain") || node.questionDotToken !== null)
          return notLoweredYet("an optional element read without its selected evaluation", node.origin);
        value(lowering, payload, node);
        return memberRead(lowering, node, payload, null);
      }
      if (!("index" in payload) || payload.role !== "value" || node.questionDotToken !== null)
        return notLoweredYet("an element read without its selected native index", node.origin);
      const storage = rawType(payload);
      if (payload.index.read !== storage || payload.index.write !== null || (payload.index.carrier !== "tuple" && payload.index.writeCheck !== null))
        return callerDefect("an indexed read differs from its selected storage", node.origin);
      value(lowering, payload, node);
      return enterIndex(lowering, { kind: "index-receiver", node, decision: payload.index, storage, assignment: null });
    }
    case "PropertyAccessExpression": return propertyRead(lowering, node, null);
    case "ParenthesizedExpression":
    case "NonNullExpression":
    case "AsExpression":
    case "SatisfiesExpression":
    case "TypeAssertionExpression":
      value(lowering, executingValue(node.tsonic, node.origin), node);
      lowering.work.push({ kind: "expression", node: node.expression });
      return true;
    case "BinaryExpression": {
      const payload = node.tsonic;
      if (payload.role === "assignment") return assignment(lowering, node, payload);
      if (payload.role === "short-circuit") {
        shortCircuitSelection(node);
        value(lowering, payload, node);
        lowering.work.push({ kind: "short-circuit", node }, { kind: "expression", node: node.left });
        return true;
      }
      if (payload.role === "sequence") {
        value(lowering, payload, node);
        lowering.work.push({ kind: "expression", node: node.right }, { kind: "discard", node: node.left, read: null }, { kind: "expression", node: node.left });
        return true;
      }
      value(lowering, payload, node);
      if (payload.operation.kind !== "decided") return callerDefect("a deferred operation", node.origin);
      const selected = payload.operation.decision;
      const operation = selected.decision.operation;
      if (operation.kind === "class-test") {
        if (payload.role !== "comparison" || node.operatorToken.kind !== "InstanceOfKeyword"
          || operation.qualifier.body !== lowering.body.body || operation.qualifier.node !== node.right.id
          || node.right.tsonic === null || !("role" in node.right.tsonic) || node.right.tsonic.role !== "declaration-name-expression"
          || selected.decision.execution.kind !== "pure" || selected.decision.operands.length !== 1 || selected.permissionScope !== null)
          return callerDefect("a native class test must retain its one value operand and its original class qualifier", node.origin);
        lowering.work.push({ kind: "operation", node, operation: selected, form: "unary" }, { kind: "expression", node: node.left });
        return true;
      }
      if (node.operatorToken.kind === "InstanceOfKeyword")
        return callerDefect("an authored class predicate has no selected native class test", node.origin);
      // The operation is emitted when both operands are evaluated, the left one first.
      lowering.work.push({ kind: "operation", node, operation: selected, form: "binary" },
        { kind: "expression", node: node.right }, { kind: "expression", node: node.left });
      return true;
    }
    case "PrefixUnaryExpression": {
      const payload = node.tsonic;
      if (payload.role === "update") return update(lowering, node, node.operand, payload, false);
      if (payload.role === "signed-literal") return literal(lowering, node, payload, payload.literal);
      if (payload.role !== "value") return notLoweredYet(`a prefix expression of role ${payload.role}`, node.origin);
      return unary(lowering, node, node.operand, payload);
    }
    case "PostfixUnaryExpression": return update(lowering, node, node.operand, node.tsonic, true);
    case "TypeOfExpression":
    case "VoidExpression": return unary(lowering, node, node.expression, node.tsonic);
    case "AwaitExpression": case "YieldExpression": return enterSuspension(lowering, node, value);
    case "NewExpression": {
      value(lowering, node.tsonic, node);
      return "classConstruction" in node.tsonic ? beginConstruction(lowering, node, node.tsonic.classConstruction)
        : enterNativeConstruction(lowering, node, node.tsonic);
    }
    case "CallExpression": {
      const selected = node.tsonic;
      if ("nativeDefault" in selected) {
        const { decision, permissionScope } = selected.nativeDefault;
        if (decision.operation.kind !== "native-default" || decision.execution.kind !== "pure" || decision.operands.length !== 0
          || permissionScope !== null || decision.result !== rawType(selected) || "kind" in node.arguments || node.arguments.nodes.length !== 0)
          return callerDefect("a native default retains one selected carrier and no runtime operands", node.origin);
        value(lowering, selected, node);
        if (lowering.work.at(-1)?.kind === "discard") { lowering.work.pop(); return true; }
        return pushConstant(lowering, node, decision.result, { kind: "native-default" });
      }
      if ("classConstruction" in selected) {
        value(lowering, selected, node);
        return beginConstruction(lowering, node, selected.classConstruction);
      }
      if ("stringSearch" in selected) {
        const operation = selected.stringSearch;
        const search = operation.decision.operation;
        const callee = unparenthesizedExpression<TypedPhase>(node.expression);
        const arguments_ = node.arguments;
        if (search.kind !== "string-search" || callee.kind !== "PropertyAccessExpression" || callee.questionDotToken !== null
          || callee.tsonic.role !== "value" || callee.tsonic.selection.kind !== "decided"
          || callee.tsonic.selection.decision.decision.primary !== search.declaration.owner || node.questionDotToken !== null
          || "kind" in arguments_ || arguments_.nodes.length < 1 || arguments_.nodes.length > 2
          || operation.decision.operands.length !== 1 + arguments_.nodes.length)
          return callerDefect("a string search requires its actual typed method and operands", node.origin);
        value(lowering, selected, node);
        lowering.work.push({ kind: "operation", node, operation, form: "invoke" });
        for (let position = arguments_.nodes.length - 1; position >= 0; --position) {
          const operand = arguments_.nodes[position];
          if (operand === undefined || operand.kind === "SpreadElement")
            return callerDefect("a string search has only its actual value arguments", node.origin);
          if (position === 1) lowering.work.push({ kind: "hold-call-operand", node: operand });
          lowering.work.push({ kind: "expression", node: operand });
        }
        if (selected.receiverCheck !== undefined) lowering.work.push({ kind: "narrow", node, narrowing: selected.receiverCheck });
        if (selected.receiverCheck !== undefined || arguments_.nodes.length === 2)
          lowering.work.push({ kind: "hold-call-operand", node: callee.expression });
        lowering.work.push({ kind: "expression", node: callee.expression });
        return true;
      }
      if (!("application" in selected)) return callerDefect("a nonexecuting declaration name in an executable call", node.origin);
      if ("layout" in selected) {
        const observation = layoutObservationOf(node);
        return observation === null ? notLoweredYet("a layout descriptor used as a runtime value", node.origin)
          : layoutOperand(lowering, node, observation);
      }
      value(lowering, selected, node);
      return enterCall(lowering, node, selected);
    }
    default:
      return notLoweredYet(`the expression ${node.kind}`, node.origin);
  }
}


function formatTemplatePart(lowering: Lowering, pending: Extract<Work, { readonly kind: "template-part" }>): boolean {
  const { body, state } = lowering;
  const { node, position, start, selected } = pending;
  const spans = node.templateSpans.nodes;
  const part = requirePresent(spans[position], failure("a runtime template lost its substitution", node.origin));
  const evaluated = popOperand(lowering, failure("a runtime template lost its evaluated operand", part.origin));
  if (evaluated.storage !== selected.decision.operands[position])
    return callerDefect("a runtime template requires the selected substitution carrier", part.origin);
  if (!saveBeforeControl(lowering, false, true)) return false;
  const result = selected.decision.result;
  const tail = constantOperand(state, result, { kind: "literal", value: { kind: "string", value: part.literal.text } });
  if (tail === null) return false;
  const following = spans[position + 1];
  const site = siteOf(body, node);
  const destination = following === undefined ? temporary(lowering, result, site) : null;
  if (following === undefined && destination === null) return false;
  const resume = following?.expression ?? workNode(requirePresent(lowering.work.at(-1), failure("an interpolation result needs its consumer", node.origin)));
  const next = newBlock(state, siteOf(body, resume));
  if (next === null) return false;
  const unwind = pending.failure === "abort" ? { kind: "abort" } satisfies MirUnwind : unwindToHandler(lowering, node);
  if (unwind === null) return false;
  terminate(state, { ...site, kind: "interpolate", stage: "part", start, operand: evaluated.operand, tail: tail.constant, destination, next, unwind });
  enterBlock(state, next);
  if (following !== undefined)
    lowering.work.push({ ...pending, position: position + 1 }, { kind: "expression", node: following.expression });
  else if (destination !== null) pushOperand(lowering, held(destination, result, site));
  return true;
}

function tupleValue(lowering: Lowering, pending: Extract<Work, { readonly kind: "tuple-value" }>): boolean {
  const { node, position } = pending;
  const { decision } = pending.operation;
  if (decision.operation.kind !== "array-construction" || decision.execution.kind !== "pure"
    || decision.operands.length !== node.elements.nodes.length || decision.operation.parts.length !== node.elements.nodes.length)
    return callerDefect("a tuple literal requires its actual pure ordered construction", node.origin);
  if (position < node.elements.nodes.length) {
    const element = node.elements.nodes[position];
    const part = decision.operation.parts[position];
    if (element === undefined || part?.part !== position || part.source.body !== lowering.body.body || part.source.node !== element.id)
      return callerDefect("a tuple slot requires its actual typed operand in source order", node.origin);
    lowering.work.push({ ...pending, position: position + 1 }, { kind: "expression", node: element });
    return true;
  }
  const type = lowering.typeOf(decision.result);
  if (type.kind !== "tuple" || type.elements.length < position)
    return callerDefect("a tuple literal must build its actual selected product storage", node.origin);
  const elements: MirOperand[] = [];
  for (let index = position - 1; index >= 0; index -= 1) {
    const part = popOperand(lowering, failure("a tuple slot is missing its evaluated value", node.origin));
    const slot = type.elements[index];
    if (slot?.kind !== "required" && slot?.kind !== "optional" || part.storage !== slot.type || decision.operands[index] !== slot.type)
      return callerDefect("a tuple construction operand must retain its initialized slot type", node.origin);
    elements[index] = part.operand;
  }
  for (let index = position; index < type.elements.length; index += 1) {
    const slot = type.elements[index];
    if (slot?.kind !== "optional") return callerDefect("an omitted tuple slot requires selected optional storage", node.origin);
    const absent = constantOperand(lowering.state, slot.type, { kind: "literal", value: { kind: "absence" } });
    if (absent === null) return false;
    elements.push(absent);
  }
  const site = siteOf(lowering.body, node);
  const place = temporary(lowering, decision.result, site);
  if (place === null || !emitStatement(lowering.state, { ...site, kind: "assign", place,
    value: { kind: "aggregate", type: decision.result, aggregate: { kind: "tuple", elements } }, step: null })) return false;
  pushOperand(lowering, held(place, decision.result, site));
  return true;
}

function unary(lowering: Lowering, node: NodeHeader & { readonly kind: "PrefixUnaryExpression" | "TypeOfExpression" | "VoidExpression" },
  operand: Expression<TypedPhase>, payload: TypedUnary): boolean {
  value(lowering, payload, node);
  if (payload.operation.kind !== "decided") return callerDefect("a deferred operation", node.origin);
  const operation = payload.operation.decision;
  const { decision } = operation;
  const selected = decision.operation;
  if (node.kind === "TypeOfExpression" || node.kind === "VoidExpression") {
    if (node.kind === "TypeOfExpression") {
      if (selected.kind !== "runtime-category" || decision.execution.kind !== "pure" || decision.operands.length !== 1
        || operation.permissionScope !== null)
        return callerDefect("typeof without its selected runtime category", node.origin);
    } else if (selected.kind !== "discard" || decision.execution.kind !== "pure")
      return callerDefect("void without its selected discard operation", node.origin);
    if (lowering.work.at(-1)?.kind !== "discard") {
      if (selected.kind === "runtime-category" && selected.present === "union")
        lowering.work.push({ kind: "operation", node, operation, form: "unary" });
      else if (selected.kind === "runtime-category" && selected.testAbsence)
        lowering.work.push({ kind: "category", node, storage: decision.result, present: selected.present });
      else lowering.work.push({ kind: "literal-result", node, storage: decision.result,
        value: selected.kind === "runtime-category" ? { kind: "string", value: selected.present } : { kind: "absence" } },
        { kind: "discard", node, read: null });
    }
  } else lowering.work.push({ kind: "operation", node, operation, form: "unary" });
  lowering.work.push({ kind: "expression", node: operand });
  return true;
}

function transparentLocation(expression: Expression<TypedPhase>): Expression<TypedPhase> | null {
  while (expression.kind === "ParenthesizedExpression") {
    const selected = executingValue(expression.tsonic, expression.origin);
    if (selected.conversion.kind !== "identity" || selected.narrowing !== null) return null;
    expression = expression.expression;
  }
  return expression;
}

function assignmentTarget(expression: Expression<TypedPhase>): Expression<TypedPhase> {
  return transparentLocation(expression) ?? callerDefect("an assignment target has a value conversion or narrowing", expression.origin);
}

function update(lowering: Lowering, node: NodeHeader, operand: Expression<TypedPhase>,
  payload: TypedUnary & { readonly storage: TyId }, postfix: boolean): boolean {
  const leaf = assignmentTarget(operand);
  if ((leaf.kind === "PropertyAccessExpression" || leaf.kind === "ElementAccessExpression") && "selection" in leaf.tsonic
    && leaf.tsonic.role === "assignment-target" && leaf.tsonic.access.kind === "read-write"
    && leaf.tsonic.access.narrowing === null && leaf.tsonic.access.read === payload.storage
    && leaf.tsonic.access.storage === payload.storage && leaf.tsonic.selection.kind === "decided"
    && payload.operation.kind === "decided") {
    const member = leaf.tsonic.selection.decision;
    const calculation = payload.operation.decision;
    if (member.decision.location.kind !== "accessor" && member.decision.location.kind !== "structural-property")
      return enterFieldWrite(lowering, leaf, member, payload.storage, payload.storage,
        { operation: "update", node, value: payload, calculation, postfix });
    if (leaf.questionDotToken !== null) return callerDefect("an accessor update cannot have an optional target", leaf.origin);
    value(lowering, payload, node);
    return enterAccessor(lowering, leaf, member, { kind: "update", node, calculation, postfix });
  }
  const target = leaf.kind === "Identifier" ? leaf.tsonic : null;
  if (target?.role !== "assignment-target" || target.access.kind !== "read-write"
    || target.access.narrowing !== null || target.access.storage !== payload.storage || target.access.read !== payload.storage
    || payload.operation.kind !== "decided") return callerDefect("an update without a selected direct read-write root", node.origin);
  let local: LocalId | null = null;
  let place: PlaceId | null;
  if (target.resolution.kind === "static" && target.resolution.aliases.length === 0) {
    place = placeOfStatic(lowering.state, target.resolution.declaration.owner, payload.storage, leaf.origin);
  } else if (target.resolution.kind === "local") {
    const placed = localFromSource(lowering, target.resolution.local);
    if (placed === undefined) return callerDefect("an update local not placed in the body", node.origin);
    local = placed;
    place = placeOfLocal(lowering.state, local);
  } else return notLoweredYet("an update without its direct local or static storage", leaf.origin);
  if (place === null) return false;
  const result = postfix ? "old" : "new";
  return scheduleUpdate(lowering, leaf, payload, payload.storage, payload.operation.decision,
    { kind: "store", node, local, place, result, checked: null, storageRoot: place });
}

function scheduleUpdate(lowering: Lowering, target: NodeHeader, payload: TypedUnary, storage: TyId, calculation: TypedOperation,
  write: Extract<Work, { readonly kind: "store" }>): boolean {
  const { node, local, place, storageRoot, result } = write;
  value(lowering, payload, node);
  const site = siteOf(lowering.body, target);
  if (result === "old" || local === null || place !== storageRoot) {
    const old = readPlace(lowering, place, storage, site);
    if (old === null) return false;
    if (result === "old") pushOperand(lowering, { ...old, site: siteOf(lowering.body, node) });
    pushOperand(lowering, old);
  } else pushOperand(lowering, { kind: "local-read", operand: { kind: "place", place }, root: place, local, storage, pendingRead: true, site });
  lowering.work.push(write, { kind: "operation", node, operation: calculation, form: "unary" });
  return true;
}

function assignment(lowering: Lowering, node: BinaryExpression<TypedPhase>, payload: Extract<TypedBinary, { readonly role: "assignment" }>): boolean {
  const logical = shortCircuitOperatorOf(node.operatorToken.kind, "assignment");
  const selection = payload.selection;
  if (selection === null ? logical !== null : selection.kind === "conditional" || selection.kind !== logical
    || selection.control !== node.left.id || selection.right !== node.right.id || payload.calculation !== null)
    return callerDefect("a conditional assignment differs from its actual selected control", node.origin);
  const target = assignmentTarget(node.left);
  if (target.kind !== "Identifier" && target.kind !== "PropertyAccessExpression" && target.kind !== "ElementAccessExpression")
    return notLoweredYet(`an assignment target of kind ${target.kind}`, target.origin);
  const selected = target.tsonic;
  if (selected.role !== "assignment-target") return callerDefect("an assignment without a selected target", target.origin);
  if (selected.access.storage !== payload.storage) return callerDefect("an assignment with inconsistent selected storage", target.origin);
  const calculated = payload.calculation;
  if (calculated !== null && calculated.kind !== "decided") return callerDefect("a deferred assignment operation", node.origin);
  const calculation = calculated === null ? null : calculated.decision;
  if ((calculation !== null || selection !== null) && selected.access.kind !== "read-write")
    return callerDefect(selection === null ? "a calculated assignment without a selected read" : "a conditional assignment without a selected read", target.origin);
  if (selected.access.kind === "read-write" && selected.access.narrowing !== null) return notLoweredYet("a narrowed assignment read", target.origin);
  const read = selected.access.kind === "read-write" ? selected.access.read : selected.access.storage;
  if (target.kind === "ElementAccessExpression" && "index" in selected) {
    if (target.questionDotToken !== null) return notLoweredYet("an element assignment without its selected native index", target.origin);
    const { index } = selected;
    if (index.write !== payload.storage || index.read !== (selected.access.kind === "write" ? null : read)
      || (index.carrier !== "tuple" && index.writeCheck === null))
      return callerDefect("an index assignment differs from its actual selected access", target.origin);
    return enterIndex(lowering, { kind: "index-receiver", node: target, decision: index, storage: payload.storage, assignment: node });
  }
  if (target.kind === "PropertyAccessExpression" || target.kind === "ElementAccessExpression") {
    if (!("selection" in selected) || selected.selection.kind !== "decided")
      return callerDefect("a field assignment requires its actual selected member", target.origin);
    const member = selected.selection.decision;
    const location = member.decision.location;
    if ((location.kind === "accessor" || location.kind === "structural-property") && target.questionDotToken === null) {
      value(lowering, payload, node);
      return enterAccessor(lowering, target, member, { kind: "assignment", node, calculation, conditional: selection !== null });
    }
    return enterFieldWrite(lowering, target, member, payload.storage, selected.access.kind === "read-write" ? read : null,
      { operation: "assignment", node, read, value: payload, conditional: selection !== null, calculation });
  }
  if (!("resolution" in selected)) return callerDefect("a name assignment requires its selected resolution", target.origin);
  if (selected.resolution.kind === "error") return callerDefect("an error resolution", target.origin);
  let local: LocalId | null = null;
  let place: PlaceId | null;
  if (selected.resolution.kind === "static") {
    if (selection !== null || selected.resolution.aliases.length !== 0 || (selected.access.kind === "write") !== (payload.calculation === null))
      return notLoweredYet("a static assignment without its direct selected access", target.origin);
    place = placeOfStatic(lowering.state, selected.resolution.declaration.owner, selected.access.storage, target.origin);
  } else if (selected.resolution.kind === "local") {
    const placed = localFromSource(lowering, selected.resolution.local);
    if (placed === undefined) return notLoweredYet("an assignment to a local not placed in the body", target.origin);
    local = placed;
    place = placeOfLocal(lowering.state, placed);
  } else return notLoweredYet(`an assignment resolved to a ${selected.resolution.kind}`, target.origin);
  if (place === null) return false;
  return scheduleAssignment(lowering, node, target, place, local, payload, read, calculation, selection !== null);
}

function scheduleAssignment(lowering: Lowering, node: BinaryExpression<TypedPhase>, target: NodeHeader, place: PlaceId, local: LocalId | null,
  payload: TypedValue, read: TyId, calculation: TypedOperation | null, conditional: boolean, checked: CheckedWrite | null = null, storageRoot: PlaceId = place): boolean {
  value(lowering, payload, node);
  const write: Extract<Work, { readonly kind: "store" }> = { kind: "store", node, local, place, result: "new", checked, storageRoot };
  if (calculation !== null || conditional) {
    const actual = readPlace(lowering, place, read, siteOf(lowering.body, target));
    if (actual === null) return false;
    pushOperand(lowering, actual);
    if (conditional) return enterShortCircuit(lowering, node, write);
  }
  lowering.work.push(write);
  if (calculation !== null) {
    lowering.work.push({ kind: "operation", node, operation: calculation, form: "binary" });
  }
  lowering.work.push({ kind: "expression", node: node.right });
  return true;
}

function store(lowering: Lowering, pending: Extract<Work, { readonly kind: "store" }>): boolean {
  let right = popOperand(lowering, failure("an assignment completed without its value", pending.node.origin));
  let discard = false;
  if (pending.result === "new" && right.kind === "shared-field") {
    discard = lowering.work.at(-1)?.kind === "discard";
    if (!discard) {
      const saved = saveRead(lowering, right);
      if (saved === null) return false;
      right = saved;
    }
  }
  const checked = pending.checked;
  if (checked !== null) {
    if (checked.stamp === null || !placeCheckAvailable(lowering.state, checked.stamp)) {
      if (right.pendingRead && right.operand.kind === "place") {
        const saved = right.anchor === undefined ? readPlace(lowering, right.operand.place, right.storage, right.site) : saveRead(lowering, right);
        if (saved === null) return false;
        right = saved;
      }
      if (!emitPlaceCheck(lowering, checked.target, checked.place, checked.failure, pending.node)) return false;
    }
    if (!saveBeforeControl(lowering, true, true)) return false;
  }
  if (!saveBeforeStore(lowering, pending.storageRoot, pending.local)) return false;
  if (!emitStatement(lowering.state, { ...siteOf(lowering.body, pending.node), kind: "assign", place: pending.place,
    value: { kind: "use", operand: right.operand }, step: null })) return false;
  if (discard) lowering.work.pop();
  else if (pending.result === "new") {
    const result: {
      readonly storage: TyId; readonly pendingRead: false; readonly site: ReturnType<typeof siteOf>;
    } = { storage: right.storage, pendingRead: false, site: siteOf(lowering.body, pending.node) };
    pushOperand(lowering, right.kind === "local-read"
      ? { ...result, kind: "local-read", operand: right.operand, root: right.root, local: right.local }
      : { ...result, kind: "plain", operand: right.operand });
  }
  return true;
}

function categoryChoice(lowering: Lowering, { node, storage, present: label }: Extract<Work, { kind: "category" }>): boolean {
  const { operand } = popOperand(lowering, failure("typeof requires its evaluated operand", node.origin));
  const { state } = lowering;
  const site = siteOf(lowering.body, node);
  const destination = temporary(lowering, storage, site);
  if (destination === null) return false;
  const absent = newBlock(state, site);
  if (absent === null) return false;
  const present = newBlock(state, site);
  if (present === null) return false;
  const exit = newBlock(state, site);
  if (exit === null) return false;
  terminate(state, { ...site, kind: "absence-test", operand, absent, present });
  for (const block of [absent, present]) {
    enterBlock(state, block);
    const text = constantOperand(state, storage, { kind: "literal", value: { kind: "string", value: block === absent ? "object" : label } });
    if (text === null || !emitStatement(state, { ...site, kind: "assign", place: destination, step: null,
      value: { kind: "use", operand: text } })) return false;
    terminate(state, { ...site, kind: "goto", target: exit });
  }
  enterBlock(state, exit);
  pushOperand(lowering, held(destination, storage, site));
  return true;
}

function operation(lowering: Lowering, pendingOperation: Extract<Work, { readonly kind: "operation" }>): boolean {
  const { node, operation: selected } = pendingOperation;
  if (pendingOperation.form === "invoke") {
    const types = selected.decision.operands;
    const operands: MirOperand[] = [];
    for (let position = types.length - 1; position >= 0; --position) {
      const actual = popOperand(lowering, failure("a selected invocation lacks its actual evaluated operand", node.origin));
      if (actual.storage !== types[position]) return callerDefect("a selected invocation has a different operand carrier", node.origin);
      operands.push(actual.operand);
    }
    return writeInvocation(lowering, node, selected, operands.reverse(), null);
  }
  const right = popOperand(lowering, failure("an operation was reached without its final operand", node.origin));
  const law = selected.decision.operation;
  if (pendingOperation.form === "unary" && law.kind === "floating-arithmetic") {
    const storage = selected.decision.result;
    if ((law.operator !== "+" && law.operator !== "-") || law.widening !== null || right.storage !== storage)
      return callerDefect("a floating update requires its own carrier and selected unit arithmetic", node.origin);
    const one = constantOperand(lowering.state, storage, { kind: "literal", value: {
      kind: "number", token: "1", value: { numerator: 1n, denominator: 1n, negativeZero: false },
    } });
    if (one === null) return false;
    return writeOperation(lowering, node, { ...selected, decision: { ...selected.decision, operands: [storage, storage] } },
      one, right.operand, null, null);
  }
  const left = pendingOperation.form === "binary" ? popOperand(lowering, failure("an operation was reached without its left operand", node.origin)) : null;
  return writeOperation(lowering, node, selected, right.operand, left?.operand ?? null, pendingOperation.form === "convert" ? pendingOperation.to : null, null);
}

function narrow(lowering: Lowering, node: NodeHeader, decision: Extract<Work, { readonly kind: "narrow" }>["narrowing"]): boolean {
  let raw = popOperand(lowering, failure("a narrowing was reached without its value", node.origin));
  const { state, body } = lowering;
  const site = siteOf(body, node);
  const consumer = lowering.work.at(-1);
  if (decision.kind === "guarded-read") {
    if (raw.kind !== "local-read" || raw.operand.kind !== "place" || raw.storage !== decision.source || decision.predicate.body !== body.body)
      return callerDefect("a guarded read must retain the same source local and predicate", node.origin);
    if (lowering.preservedLocals.has(raw.local))
      return notLoweredYet("a present value whose guarded cell is exposed to writes", node.origin);
    const source = lowering.typeOf(decision.source);
    if (source.kind === "union" || source.kind === "optional" && source.value !== decision.result && lowering.typeOf(source.value).kind === "union")
      return projectSumMember(lowering, raw.operand, decision.source, decision.result, site);
    const place = newPlace(state, { kind: "checked", place: raw.operand.place, projection: { kind: "refined" }, tir: site.tir }, decision.result, node.origin);
    if (place === null) return false;
    pushOperand(lowering, { ...raw, operand: { kind: "place", place }, storage: decision.result, site });
    return true;
  }
  if (raw.kind === "shared-field" && consumer?.kind !== "discard") {
    const saved = saveRead(lowering, raw);
    if (saved === null) return false;
    raw = saved;
  }
  if (!saveBeforeControl(lowering, false, true)) return false;
  let parent: PlaceId;
  if (raw.operand.kind === "place") parent = raw.operand.place;
  else {
    const saved = temporary(lowering, raw.storage, site);
    if (saved === null) return false;
    if (!emitStatement(state, { ...site, kind: "assign", place: saved, value: { kind: "use", operand: raw.operand }, step: null })) return false;
    parent = saved;
  }
  const checked = newPlace(state, { kind: "checked", place: parent, projection: { kind: "refined" }, tir: site.tir }, decision.result, node.origin);
  if (checked === null) return false;
  const pending = requirePresent(consumer, failure("a narrowed value was evaluated with nothing to consume it", node.origin));
  const next = newBlock(state, siteOf(body, workNode(pending)));
  if (next === null) return false;
  const unwind: MirUnwind | null = decision.failure === "abort" ? { kind: "abort" } : unwindToHandler(lowering, node);
  if (unwind === null) return false;
  terminate(state, { ...site, kind: "check", place: checked, next, unwind });
  enterBlock(state, next);
  const refined = { operand: { kind: "place", place: checked } satisfies MirOperand, pendingRead: false, storage: decision.result, site };
  pushOperand(lowering, raw.kind === "local-read"
    ? { ...refined, kind: "local-read", root: raw.root, local: raw.local }
    : { ...refined, kind: "plain" });
  return true;
}

function scheduleFieldKey(lowering: Lowering, access: MemberAccess, pending: Extract<Work, { readonly kind: "field-read" | "field-write" }>): void {
  lowering.work.push(pending);
  if (access.kind === "ElementAccessExpression") {
    const key = access.argumentExpression;
    lowering.work.push({ kind: "discard", node: key, read: null }, { kind: "expression", node: key });
  }
}

function propertyRead(lowering: Lowering, node: PropertyAccess, chain: PropertyChain | null): boolean {
  const payload = node.tsonic;
  const optional = node.flags.includes("OptionalChain");
  if (payload.role === "number-constant" && !optional) {
    value(lowering, payload, node);
    return pushConstant(lowering, node, rawType(payload), { kind: "number-constant", constant: payload.constant });
  }
  if (payload.role === "enum-member" && !optional) return enumOperand(lowering, node, payload, payload.resolution);
  if (payload.role !== "value" && payload.role !== "array-extent" && payload.role !== "string-extent")
    return notLoweredYet(`a property access of role ${payload.role}`, node.origin);
  if (!optional && (chain !== null || node.questionDotToken !== null))
    return callerDefect("a property guard and its segments belong to an actual chain", node.origin);
  value(lowering, payload, node);
  if (optional && chain === null) {
    chain = { node, result: rawType(payload), branches: null };
    lowering.work.push({ kind: "property-chain-end", node, chain });
  }
  if (payload.role === "value") return memberRead(lowering, node, payload, chain);
  const selected = payload.operation.kind === "decided" ? payload.operation.decision : null;
  const selection = selected?.decision.operation;
  if (selected === null || selection?.kind !== payload.role)
    return callerDefect("a native extent has no actual selected read", node.origin);
  const pending = { kind: "operation", node, operation: selected, form: "unary" } satisfies PropertyRead;
  if (chain !== null) {
    if (payload.receiverCheck !== undefined)
      return callerDefect("a chained native extent cannot manufacture another receiver check", node.origin);
    schedulePropertyReceiver(lowering, node, chain, pending);
    return true;
  }
  const direct = selection.kind === "array-extent" && selection.holding === "in-place" ? directStaticValue(node.expression) : null;
  lowering.work.push(pending);
  if (payload.receiverCheck !== undefined) lowering.work.push({ kind: "narrow", node, narrowing: payload.receiverCheck });
  if (direct === null) lowering.work.push({ kind: "expression", node: node.expression });
  else {
    const place = placeOfStatic(lowering.state, direct.definition, direct.storage, node.expression.origin);
    if (place === null) return false;
    pushOperand(lowering, held(place, direct.storage, siteOf(lowering.body, node.expression)));
  }
  return true;
}

function schedulePropertyReceiver(lowering: Lowering, node: PropertyAccess, chain: PropertyChain, read: PropertyRead): void {
  lowering.work.push(node.questionDotToken === null ? read : { kind: "property-chain-guard", node, chain, read });
  const receiver = node.expression;
  lowering.work.push(receiver.kind === "PropertyAccessExpression" && receiver.flags.includes("OptionalChain")
    ? { kind: "property-chain-segment", node: receiver, chain } : { kind: "expression", node: receiver });
}

function memberRead(lowering: Lowering, node: MemberAccess, payload: Extract<TypedMember, { readonly role: "value" }>, chain: PropertyChain | null): boolean {
  if (payload.selection.kind !== "decided") return callerDefect("a deferred member read", node.origin);
  const member = payload.selection.decision;
  const access = member.decision.location;
  if (chain !== null && (node.kind !== "PropertyAccessExpression" || payload.receiverCheck !== undefined
    || access.kind === "static" || access.kind === "accessor" && access.receiver === "static"))
    return callerDefect("a chained read needs its actual selected instance member", node.origin);
  if (access.kind === "accessor" || access.kind === "structural-property") {
    if (chain !== null && node.kind === "PropertyAccessExpression") {
      schedulePropertyReceiver(lowering, node, chain, { kind: "accessor-receiver", node, member, write: null });
      return true;
    }
    return enterAccessor(lowering, node, member, null);
  }
  if (access.kind === "method") return callerDefect("a selected method designator is not a value operand", node.origin);
  if (access.kind === "data" && access.check.kind !== "none") return notLoweredYet("a selected checked field read", node.origin);
  const storage = member.decision.read;
  if (storage === null || chain === null && storage !== rawType(payload))
    return callerDefect("a field read inconsistent with its selected storage", node.origin);
  if (access.kind === "static")
    return scheduleStaticMember(lowering, node, access.qualifier, { kind: "field-read", node, member, storage,
      receiver: { kind: "static", definition: access.field.owner } });
  const receiver = node.expression;
  const direct = access.receiver === "in-place" && chain === null ? directStaticValue(receiver) : null;
  const staticRoot = direct === null ? null : placeOfStatic(lowering.state, direct.definition, direct.storage, receiver.origin);
  if (direct !== null && staticRoot === null) return false;
  const pending: Extract<Work, { readonly kind: "field-read" }> = { kind: "field-read", node, member, storage,
    receiver: access.receiver === "in-place" ? { kind: "in-place", staticRoot } : { kind: "by-reference" } };
  if (chain !== null && node.kind === "PropertyAccessExpression") {
    schedulePropertyReceiver(lowering, node, chain, pending);
    return true;
  }
  if (staticRoot !== null && node.kind === "PropertyAccessExpression") return fieldRead(lowering, pending);
  scheduleFieldKey(lowering, node, pending);
  if (staticRoot === null) lowering.work.push({ kind: "expression", node: receiver });
  return true;
}

function guardPropertyRead(lowering: Lowering, { node, chain, read }: Extract<Work, { readonly kind: "property-chain-guard" }>): boolean {
  const subject = popOperand(lowering, failure("a property guard has no evaluated receiver", node.origin));
  const type = lowering.typeOf(subject.storage);
  const storage = type.kind === "optional" ? type.value : subject.storage;
  if (read.kind === "operation") {
    if (read.operation.decision.operands[0] !== storage)
      return callerDefect("a guarded extent must use the actual present receiver", node.origin);
  } else if (type.kind !== "optional" && type.kind !== "shape"
    && (type.kind !== "declared" || type.facet !== "instance" || type.extent !== null))
    return callerDefect("a guarded member must use its optional or reference receiver", node.origin);
  if (!saveBeforeControl(lowering, true, true)) return false;
  const heldSubject = holdReceiver(lowering, subject);
  if (heldSubject === null) return false;
  const site = siteOf(lowering.body, node);
  const end = siteOf(lowering.body, chain.node);
  const existing = chain.branches;
  const destination = existing === null ? temporary(lowering, chain.result, end) : existing.destination;
  if (destination === null) return false;
  const absent = existing === null ? newBlock(lowering.state, end) : existing.absent;
  if (absent === null) return false;
  const present = newBlock(lowering.state, site);
  if (present === null) return false;
  const exit = existing === null ? newBlock(lowering.state, end) : existing.exit;
  if (exit === null) return false;
  terminate(lowering.state, { ...site, kind: "absence-test", operand: { kind: "place", place: heldSubject }, absent, present });
  if (existing === null) {
    chain.branches = { destination, absent, exit };
    enterBlock(lowering.state, absent);
    if (!initializeAbsence(lowering, chain.node, destination, chain.result)) return false;
    terminate(lowering.state, { ...end, kind: "goto", target: exit });
  }
  enterBlock(lowering.state, present);
  const receiver = type.kind === "optional"
    ? newPlace(lowering.state, { kind: "checked", place: heldSubject, projection: { kind: "refined" }, tir: site.tir }, type.value, site.origin)
    : heldSubject;
  if (receiver === null) return false;
  if (read.kind === "field-read") return fieldRead(lowering, read, receiver);
  if (read.kind === "accessor-receiver") return applyAccessor(lowering, node, read.member, null, receiver);
  pushOperand(lowering, held(receiver, storage, site));
  return operation(lowering, read);
}

function finishPropertyChain(lowering: Lowering, { node, result, branches }: PropertyChain): boolean {
  if (branches === null) return callerDefect("a property chain contains no actual guard", node.origin);
  const { destination, exit } = branches;
  const selected = popOperand(lowering, failure("a property chain has no present value", node.origin));
  const site = siteOf(lowering.body, node);
  const from = selected.storage;
  let assignment: MirRvalue;
  if (from === result) assignment = { kind: "use", operand: selected.operand };
  else {
    const term = lowering.typeOf(result);
    if (term.kind !== "optional" || term.value !== from)
      return callerDefect("a property chain result retains the selected present type", node.origin);
    assignment = { kind: "convert", to: result, operand: selected.operand, operation: {
      permissionScope: null, decision: { kind: "selected", operands: [from], result, execution: { kind: "pure" },
        operation: { kind: "conversion", from, to: result, embedding: { kind: "conversion", conversion: "optional-injection", check: { kind: "none" } } },
      },
    } };
  }
  if (!emitStatement(lowering.state, { ...site, kind: "assign", place: destination, value: assignment, step: null })) return false;
  terminate(lowering.state, { ...site, kind: "goto", target: exit });
  enterBlock(lowering.state, exit);
  pushOperand(lowering, held(destination, result, site));
  return true;
}

function scheduleStaticMember(lowering: Lowering, access: MemberAccess, qualifier: "name" | "evaluate",
  pending: Extract<Work, { readonly kind: "field-read" | "field-write" }>): boolean {
  if (qualifier === "name" && access.kind === "PropertyAccessExpression")
    return pending.kind === "field-read" ? fieldRead(lowering, pending) : fieldWrite(lowering, pending);
  scheduleFieldKey(lowering, access, pending);
  if (qualifier === "evaluate") {
    const receiver = access.expression;
    lowering.work.push({ kind: "discard", node: receiver, read: null }, { kind: "expression", node: receiver });
  }
  return true;
}

function staticRead(lowering: Lowering, node: NodeHeader, definition: DefId, storage: TyId): boolean {
  const place = placeOfStatic(lowering.state, definition, storage, node.origin);
  if (place === null) return false;
  const site = siteOf(lowering.body, node);
  const saved = temporary(lowering, storage, site);
  if (saved === null || !emitStatement(lowering.state, { ...site, kind: "assign", place: saved,
    value: { kind: "use", operand: { kind: "place", place } }, step: null })) return false;
  pushOperand(lowering, held(saved, storage, site));
  return true;
}

function fieldPlace(lowering: Lowering, node: MemberAccess, member: Extract<Work, { readonly kind: "field-read" }>["member"], storage: TyId,
  receiver: Exclude<FieldReceiver, { readonly kind: "static" }>, access: "read" | "write" | "read-write",
  evaluated: PlaceId | null = null): { readonly place: PlaceId; readonly base: PlaceId; readonly source: Evaluated | null; readonly deferred: CheckedWrite | null } | null {
  const staticRoot = receiver.kind === "in-place" ? receiver.staticRoot : null;
  let source: Evaluated | null = null;
  let base: PlaceId;
  if (evaluated !== null) base = evaluated;
  else if (receiver.kind === "by-reference") {
    const value = popOperand(lowering, failure("a field access was reached without its receiver", node.origin));
    const holder = value.kind === "local-read" && value.local === lowering.receiver
      ? value.root : holdReceiver(lowering, value);
    if (holder === null) return null;
    base = holder;
  } else if (staticRoot !== null) base = staticRoot;
  else {
    source = popOperand(lowering, failure("a field access was reached without its receiver", node.origin));
    if (source.kind === "shared-field" && access === "read") {
      source = saveRead(lowering, source);
      if (source === null) return null;
    }
    if (source.operand.kind !== "place") return callerDefect("an in-place field read requires an evaluated storage place", node.origin);
    base = source.operand.place;
  }
  const site = siteOf(lowering.body, node);
  const check = "receiverCheck" in node.tsonic ? node.tsonic.receiverCheck : undefined;
  let deferred: CheckedWrite | null = null;
  if (check !== undefined) {
    if (lowering.state.places[base]?.storage !== check.source) return callerDefect("a field dereference requires its actual optional receiver", node.origin);
    const view = newPlace(lowering.state, { kind: "checked", projection: { kind: "refined" }, place: base, tir: site.tir }, check.result, node.origin);
    if (view === null) return null;
    if (access === "write") deferred = { target: node, place: view, failure: check.failure, stamp: null };
    else if (!emitPlaceCheck(lowering, node, view, check.failure, node)) return null;
    base = view;
  }
  const place = newFieldPlace(lowering.state, base, member, storage, site, lowering.nativeFieldOf);
  return place === null ? null : { place, base, source, deferred };
}

function enterFieldWrite(lowering: Lowering, target: MemberAccess, member: MemberSelection,
  storage: TyId, read: TyId | null, write: FieldWrite): boolean {
  const location = member.decision.location;
  if (target.questionDotToken !== null || location.kind === "accessor" || location.kind === "structural-property" || location.kind === "method"
    || location.kind === "data" && location.check.kind !== "none" || member.getter !== null || member.setter !== null)
    return notLoweredYet("a field assignment without a selected direct storage location", target.origin);
  if (member.decision.write !== storage || read !== null && member.decision.read !== read)
    return callerDefect("a field assignment differs from its actual selected field type", target.origin);
  if (location.kind === "static")
    return scheduleStaticMember(lowering, target, location.qualifier, { ...write, kind: "field-write", target, member, storage,
      receiver: { kind: "static", definition: location.field.owner } });
  const direct = location.receiver === "in-place" ? directStaticValue(target.expression) : null;
  const staticRoot = direct === null ? null : placeOfStatic(lowering.state, direct.definition, direct.storage, target.expression.origin);
  if (direct !== null && staticRoot === null) return false;
  const pending: Extract<Work, { readonly kind: "field-write" }> = { ...write, kind: "field-write", target, member, storage,
    receiver: location.receiver === "in-place" ? { kind: "in-place", staticRoot } : { kind: "by-reference" } };
  if (staticRoot !== null && target.kind === "PropertyAccessExpression") return fieldWrite(lowering, pending);
  scheduleFieldKey(lowering, target, pending);
  if (staticRoot === null) lowering.work.push({ kind: "expression", node: target.expression });
  return true;
}

function fieldWrite(lowering: Lowering, pending: Extract<Work, { readonly kind: "field-write" }>): boolean {
  const { state } = lowering;
  if (pending.receiver.kind === "static") {
    const place = placeOfStatic(state, pending.receiver.definition, pending.storage, pending.target.origin);
    return place !== null && scheduleFieldWrite(lowering, pending, place, null, null, place);
  }
  const access = pending.target.tsonic;
  if (access.role !== "assignment-target") return callerDefect("a field store requires its selected target", pending.target.origin);
  const selected = fieldPlace(lowering, pending.target, pending.member, pending.storage, pending.receiver, access.access.kind);
  if (selected === null) return false;
  let local: LocalId | null = null;
  let checked = selected.deferred;
  let storageRoot = selected.place;
  if (pending.receiver.kind === "in-place") {
    const parent = state.places[selected.base]?.base;
    if (parent?.kind === "local" || parent?.kind === "static") {
      storageRoot = selected.base;
      local = parent.kind === "local" ? parent.local : null;
    } else if (parent?.kind === "checked" && parent.projection.kind === "refined") {
      const root = state.places[parent.place]?.base;
      const target = pending.target;
      const check = "receiverCheck" in target.tsonic ? target.tsonic.receiverCheck : null;
      if (root?.kind !== "local" || parent.tir.node !== target.id || check == null)
        return notLoweredYet("an in-place field assignment without its directly narrowed local", pending.target.origin);
      local = root.local;
      storageRoot = parent.place;
      checked ??= { target, place: selected.base, failure: check.failure,
        stamp: placeCheckStamp(state, lowering.preservedLocals, local, "mutable-storage") };
    } else return notLoweredYet("an in-place field assignment through enclosing projections", pending.target.origin);
  }
  return scheduleFieldWrite(lowering, pending, selected.place, local, checked, storageRoot);
}

function scheduleFieldWrite(lowering: Lowering, pending: Extract<Work, { readonly kind: "field-write" }>, place: PlaceId,
  local: LocalId | null, checked: CheckedWrite | null, storageRoot: PlaceId): boolean {
  const { node, target, value: payload } = pending;
  if (pending.operation === "assignment")
    return scheduleAssignment(lowering, pending.node, target, place, local, payload, pending.read, pending.calculation,
      pending.conditional, checked, storageRoot);
  return scheduleUpdate(lowering, target, pending.value, pending.storage, pending.calculation,
    { kind: "store", node, local, place, result: pending.postfix ? "old" : "new", checked, storageRoot });
}

function fieldRead(lowering: Lowering, { node, member, storage, receiver }: Extract<Work, { readonly kind: "field-read" }>,
  evaluated: PlaceId | null = null): boolean {
  if (receiver.kind === "static") return staticRead(lowering, node, receiver.definition, storage);
  const selected = fieldPlace(lowering, node, member, storage, receiver, "read", evaluated);
  if (selected === null) return false;
  const { place, base, source } = selected;
  const result = { operand: { kind: "place", place } satisfies MirOperand, pendingRead: true, storage, site: siteOf(lowering.body, node) };
  pushOperand(lowering, receiver.kind === "by-reference" || receiver.staticRoot !== null ? { ...result, kind: "shared-field", root: base }
    : source?.kind === "local-read" ? { ...result, kind: "local-read", root: source.root, local: source.local }
      : { ...result, kind: "plain" });
  return true;
}

function enterIndex(lowering: Lowering, pending: Extract<Work, { readonly kind: "index-receiver" }>): boolean {
  const { node, decision } = pending;
  if (decision.carrier === "tuple" || decision.holding === "in-place") {
    const receiver = transparentLocation(node.expression);
    if (receiver?.kind === "Identifier" && receiver.tsonic.role === "value" && receiver.tsonic.resolution.kind === "static") {
      const direct = directStaticValue(receiver);
      if (direct === null || direct.storage !== decision.receiver)
        return notLoweredYet("an in-place index without its actual static place", receiver.origin);
      const base = placeOfStatic(lowering.state, direct.definition, direct.storage, receiver.origin);
      return base !== null && enterIndexKey(lowering, pending, base, null);
    }
  }
  lowering.work.push(pending, { kind: "expression", node: node.expression });
  return true;
}

function enterIndexKey(lowering: Lowering, pending: Extract<Work, { readonly kind: "index-receiver" }>, base: PlaceId, source: Evaluated | null): boolean {
  lowering.work.push({ ...pending, kind: "index-key", base, source }, { kind: "expression", node: pending.node.argumentExpression });
  return true;
}

function indexReceiver(lowering: Lowering, pending: Extract<Work, { readonly kind: "index-receiver" }>): boolean {
  const { node, decision } = pending;
  const actual = popOperand(lowering, failure("an index completed without its evaluated receiver", node.origin));
  if (actual.storage !== decision.receiver) return callerDefect("an index receiver differs from its selected storage", node.origin);
  let base: PlaceId | null;
  if (decision.carrier !== "tuple" && decision.holding === "by-reference") base = holdReceiver(lowering, actual);
  else {
    if (actual.operand.kind !== "place") return callerDefect("an in-place index requires its actual storage", node.origin);
    const storage = lowering.state.places[actual.operand.place]?.base;
    if (decision.carrier !== "tuple" && storage?.kind !== "local" && storage?.kind !== "static")
      return notLoweredYet("an in-place index with enclosing projected storage", node.origin);
    base = actual.operand.place;
  }
  return base !== null && enterIndexKey(lowering, pending, base, actual);
}

function indexKey(lowering: Lowering, { node, decision, assignment, storage, base, source }: Extract<Work, { readonly kind: "index-key" }>): boolean {
  const { body, state } = lowering;
  const actual = popOperand(lowering, failure("an index completed without its evaluated key", node.origin));
  if (actual.storage !== decision.key) return callerDefect("an index key differs from its selected operand", node.origin);
  const site = siteOf(body, node);
  if (decision.carrier === "tuple") {
    const place = tupleElementPlace(lowering, base, decision.ordinal, storage, site);
    if (place === null) return false;
    const root = source != null && source.kind !== "plain" ? source.root : base;
    const backing = state.places[root]?.base;
    const local = source?.kind === "shared-field" || backing?.kind !== "local" ? null : backing.local;
    if (assignment === null) {
      const payload = { pendingRead: true, operand: { kind: "place", place } satisfies MirOperand, storage, site };
      pushOperand(lowering, local === null ? { ...payload, kind: "shared-field", root } : { ...payload, kind: "local-read", root, local });
      return true;
    }
    const payload = assignment.tsonic;
    if (payload.role !== "assignment" || payload.calculation?.kind === "deferred")
      return callerDefect("a tuple slot store has no actual selected assignment", assignment.origin);
    return scheduleAssignment(lowering, assignment, node, place, local, payload, decision.read ?? storage,
      payload.calculation?.decision ?? null, payload.selection !== null, null, root);
  }
  let operand: MirOperand = actual.operand;
  if (operand.kind === "place") {
    const held = holdReceiver(lowering, actual);
    if (held === null) return false;
    operand = { kind: "place", place: held };
  }
  const place = newPlace(state, { kind: "checked", place: base, projection: { kind: "index", operand }, tir: site.tir }, storage, node.origin);
  if (place === null) return false;
  if (assignment === null) {
    const consumer = requirePresent(lowering.work.at(-1), failure("an indexed read has no executing consumer", node.origin));
    if (!emitPlaceCheck(lowering, node, place, decision.failure, workNode(consumer))) return false;
    const payload = { pendingRead: true, operand: { kind: "place", place } satisfies MirOperand, storage, site };
    const backing = state.places[base]?.base;
    pushOperand(lowering, decision.holding === "in-place" && backing?.kind === "local"
      ? { ...payload, kind: "local-read", root: base, local: backing.local } : { ...payload, kind: "shared-field", root: base });
    return true;
  }
  const payload = assignment.tsonic;
  if (payload.role !== "assignment" || payload.calculation?.kind === "deferred")
    return callerDefect("an index store has no actual selected assignment", assignment.origin);
  const early = decision.read !== null || decision.writeCheck === "before-value";
  if (early && !emitPlaceCheck(lowering, node, place, decision.failure, assignment.right)) return false;
  const backing = state.places[base]?.base;
  const local = backing?.kind === "local" ? backing.local : null;
  const stamp = early ? placeCheckStamp(state, lowering.preservedLocals, local,
    decision.carrier === "fixed-array" ? "fixed-local-extent" : "mutable-storage") : null;
  return scheduleAssignment(lowering, assignment, node, place, decision.holding === "in-place" ? local : null, payload, decision.read ?? storage,
    payload.calculation?.decision ?? null, payload.selection !== null, { target: node, place, failure: decision.failure, stamp },
    decision.holding === "in-place" ? base : place);
}

function discard(lowering: Lowering, pending: Discard): boolean {
  return observePendingRead(lowering, popOperand(lowering, failure("an expression completed without its value", pending.node.origin)), pending.read);
}

function complete(lowering: Lowering, { node, result: transport }: Extract<Work, { readonly kind: "complete" }>): boolean {
  if (transport === "void") return finishReturn(lowering, node, null);
  const result = popOperand(lowering, failure("a completion was reached without its value", node.origin));
  const site = siteOf(lowering.body, node);
  if (node.kind === "ThrowStatement") {
    const unwind = unwindToHandler(lowering, node);
    if (unwind === null) return false;
    terminate(lowering.state, { ...site, kind: "throw", operand: result.operand, unwind });
  } else return finishReturn(lowering, node, result);
  return true;
}
