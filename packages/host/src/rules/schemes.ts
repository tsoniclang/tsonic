import type { ErrorValue, Result } from "../diag/contract.js";
import { hostDiagnosticCode, resourceLimitDiagnostic } from "../diag/index.js";
import { checkedPromiseCompletionOf } from "../ir-hir/index.js";
import { scalarEmbeddingOf } from "../ir-infer/index.js";
import type { DefId, GroupId, NodeRef, Origin, TyId } from "../ids/contract.js";
import type {
  AccessorArmRequest, AtomicContribution, BoundMemberStorage, BoundMethodCallee, ContributionKey, ContributionOutcome, DetectedFlowContribution, EmbeddingDecision, FlowConstraint, FlowContributionScheme, InferenceValue,
  ArrayIndexDecision, ExtentConstraint, IndexContributionScheme, IndexDecision, IndexInput, IndexedIterationDecision, IterationInput, MemberContributionScheme, MemberDecision, MemberInput, MemberRuleAnswer,
  ProtocolContributionScheme, ReachedProtocolInput, NarrowedRefinement, OperationDecision, OperatorContributionScheme, RuleOutcome, RuleTable, RuleWork, VariableBound,
  ConstraintDecision, NominalViewRequest, PropertyChainRole, PropertyKeyIterationDecision, StringIterationDecision, StringSearchConstraint,
} from "../ir-infer/contract.js";
import type { CategoryEvidence, CheckedMemberSelector, MemberInventoryEntry, MemberInventoryRequest, MemberKey, MemberOrigin, MemberTypeAccess, MemberTypeRequest,
  SourceObjectFieldPresence, TypeEvidence, TypePublicationStop, TypeTerm } from "../ir-types/contract.js";
import { admitTypePublicationStep, compareAdmittedMemberKeys, compareMemberKeys, hasLexicalTypeDependency, internType, internTypeGraph, isNativeBinaryFloatPrimitive, isNativeIntegerPrimitive, memberTypeRequestData,
  nativeArrayExtentOf, nativeCarrierHoldingOf, nativeCarrierOf, nativeCoalescingResultOf, nativeStringUnionBaseOf, optionalValueDomainOf, readSignature, readType, refuseTypeConstruction, sameAdmittedMemberOrigin, substitute, viewTypes } from "../ir-types/index.js";
import type { RulesDeps } from "./contract.js";
import { decideEmbedding, incompatibleFlow, pauseNominalView, nominalViewTarget } from "./embed.js";
import { at as where, callerDefect, notDecidedYet } from "./frontier.js";
import { decideOperator, refuseOperator } from "./operators.js";
import { mergeErrors, validateValue } from "./errors.js";
import { MemberSuspension } from "./member-pause.js";
import type { MemberAccessOrigins, MemberDestination, MemberOwner, MemberPhase, MemberStep, ReachedAccessorGetter } from "./member-pause.js";

export function variableOf(deps: RulesDeps, type: TyId, occurrence: NodeRef, group: GroupId | null): number | null {
  const term = readType(deps.types, type);
  if (term.kind !== "open") return null;
  if (group !== null && term.group !== group)
    return callerDefect(`an open type of group ${term.group} in a constraint of group ${group} at ${where(occurrence)}`, null);
  return term.variable;
}

function positions(deps: RulesDeps, evidence: readonly InferenceValue[], types: readonly TyId[], occurrence: NodeRef): readonly InferenceValue[] {
  if (evidence.length !== types.length)
    return callerDefect(`${evidence.length} evidence entries for the ${types.length} type positions of the constraint at ${where(occurrence)}`, null);
  const position = types.findIndex((type, index) => evidence[index]?.value.type !== type);
  if (position >= 0)
    return callerDefect(`the evidence of type position ${position} is not the constraint's type there, at ${where(occurrence)}`, null);
  for (const value of evidence) validateValue(deps, value);
  return evidence;
}

function ok<Value>(value: Value): Result<Value> {
  return { kind: "ok", value, diagnostics: [] };
}

function one(key: ContributionKey, reads: readonly number[], bounds: readonly number[], reference: AtomicContribution["constraint"]): Result<readonly AtomicContribution[]> {
  return ok([{ key, reads, bounds, constraint: reference }]);
}

export function decideProtocol(deps: RulesDeps, input: ReachedProtocolInput, work: RuleWork): Result<RuleOutcome<OperationDecision>> {
  const before = admitTypePublicationStep(work.typeWork, 9);
  if (before !== null) return refuseTypeConstruction(work.typeWork, before, input.context.origin, work.unit);
  if (input.kind === "await") {
    const { source, context, subject, thrown } = input;
    const proof = admitTypePublicationStep(work.typeWork, 8);
    if (proof !== null) return refuseTypeConstruction(work.typeWork, proof, context.origin, work.unit);
    const fact = source.tsonic.protocol;
    const failure = readType(deps.types, thrown);
    if (source.id !== context.occurrence.node || fact.kind !== "available" || fact.value.kind !== "await"
      || fact.value.subject !== source.expression.id || subject?.component.kind !== "body"
      || subject.component.value.body !== context.occurrence.body || subject.component.value.node !== fact.value.subject
      || !input.asynchronous || input.operands.length !== 0 || input.yielded !== null || input.sent !== null || input.completion !== null
      || failure.kind !== "intrinsic" || failure.intrinsic !== "unknown")
      return callerDefect("an await requires its own completed checked source, solved operand and thrown channel", context.origin);
    const route = fact.value.route;
    if (route.kind === "thenable") return notDecidedYet("the selected structural then method and fulfilment callback", context.origin);
    let result = subject.type;
    if (route.kind === "native-promise") {
      const projected = checkedPromiseCompletionOf(route, subject.type, viewTypes(deps.types), count => admitTypePublicationStep(work.typeWork, count));
      if (projected.kind === "resource-stop") return refuseTypeConstruction(work.typeWork, projected.stop, context.origin, work.unit);
      if (projected.value === null) return callerDefect("the solved await operand must apply the selected promise declaration", context.origin);
      result = projected.value;
    }
    const retained = admitTypePublicationStep(work.typeWork, 16, 9);
    if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, context.origin, work.unit);
    const operands = [subject.type];
    return ok({ kind: "decided", decision: { kind: "selected", operation: { kind: "protocol", protocol: "await",
      asynchronous: true, value: result, completion: result, yielded: null, sent: null, thrown,
      steps: [{ role: "await", operation: { kind: "await", route: route.kind }, operands, result }] },
      operands, result, execution: { kind: "suspension" } } });
  }
  if (input.kind !== "yield") return notDecidedYet("the selected " + input.kind + " protocol", input.context.origin);
  const { subject, operands, yielded, completion, sent, thrown, asynchronous } = input;
  if (asynchronous) return notDecidedYet("the selected asynchronous yield operand and its completion", input.context.origin);
  if (yielded === null || completion === null || sent === null || operands.length !== 0)
    return callerDefect("a direct yield must retain the actual yielded, completed and resumed channels", input.context.origin);
  const unknown = readType(deps.types, thrown);
  const empty = subject === null ? readType(deps.types, yielded) : null;
  if (unknown.kind !== "intrinsic" || unknown.intrinsic !== "unknown" || (subject === null
    ? empty?.kind !== "intrinsic" || empty.intrinsic !== "absence" : subject.type !== yielded))
    return notDecidedYet("a direct yield without its selected operand transport and thrown channel", input.context.origin);
  const retain = admitTypePublicationStep(work.typeWork, 11, 7);
  if (retain !== null) return refuseTypeConstruction(work.typeWork, retain, input.context.origin, work.unit);
  return ok({ kind: "decided", decision: { kind: "selected", operation: { kind: "protocol", protocol: "yield", asynchronous,
    value: yielded, yielded, completion, sent, thrown, steps: [] },
    operands: subject === null ? [] : [subject.type], result: sent, execution: { kind: "suspension" } } });
}

export function protocolScheme(deps: RulesDeps): ProtocolContributionScheme {
  return {
    enumerate: input => {
      const { constraint, group, reference } = input;
      const { occurrence, subject, result } = constraint;
      if (constraint.operands.length !== 0 || (constraint.protocol !== "yield" && constraint.protocol !== "await"
        && (constraint.protocol !== "iterate" || constraint.asynchronous || subject === null)))
        return callerDefect("a protocol contribution must retain its selected operands and result", null);
      const evidence = positions(deps, input.evidence, constraint.protocol === "yield" ? subject === null ? [] : [subject]
        : subject === null ? [result] : [subject, result], occurrence);
      if (constraint.protocol === "await") {
        const output = variableOf(deps, result, occurrence, group);
        if (!constraint.asynchronous || subject === null || output === null)
          return callerDefect("a reached await requires its operand and owned result variable", null);
        const read = variableOf(deps, subject, occurrence, group);
        return input.remainingContributions === 0 ? ok([]) : one({ node: occurrence, candidate: null, role: { kind: "protocol" } },
          read === null ? [] : [read], [output], reference);
      }
      if (constraint.protocol === "yield" && variableOf(deps, result, occurrence, group) !== null
        || evidence.some(value => variableOf(deps, value.value.type, occurrence, group) !== null))
        return callerDefect("protocol selection uses completed checker types, not open variables", null);
      if (input.remainingContributions === 0) return ok([]);
      return one({ node: occurrence, candidate: null, role: { kind: "protocol" } }, [], [], reference);
    },
    evaluate: (input, selection) => {
      const evidence = mergeErrors(input.evidence);
      if (input.constraint.protocol === "await") {
        const { contribution, constraint } = input;
        const variable = variableOf(deps, constraint.result, constraint.occurrence, null);
        if (variable === null) return callerDefect("an await must publish to its actual result variable", null);
        if ("causes" in selection) return ok(selectionError(internType(deps.types, { kind: "error" }), evidence ?? selection,
          constraint.occurrence, contribution.key, variable));
        if (!("kind" in selection) || selection.kind !== "decided" || evidence !== null
          || selection.decision.operation.kind !== "protocol" || selection.decision.operation.protocol !== "await"
          || selection.decision.execution.kind !== "suspension") return callerDefect("an await needs its selected suspension", null);
        const decision = selection.decision;
        return ok({ bounds: [bound(contribution.key, variable, "producer", {
          value: resultEvidence(deps, decision.result, constraint.occurrence, []), error: null })],
          decision: { kind: "protocol", operation: decision }, selectedCandidate: null });
      }
      if ("causes" in selection)
        return ok({ bounds: [], decision: { kind: "error", error: evidence ?? selection }, selectedCandidate: null });
      if ("kind" in selection) {
        if (evidence !== null || input.constraint.protocol !== "yield" || selection.kind !== "decided"
          || selection.decision.operation.kind !== "protocol" || selection.decision.operation.protocol !== "yield"
          || selection.decision.execution.kind !== "suspension" || selection.decision.result !== input.constraint.result)
          return callerDefect("a direct yield must retain its own completed protocol decision", null);
        return ok({ bounds: [], decision: { kind: "protocol", operation: selection.decision }, selectedCandidate: null });
      }
      if (evidence !== null || selection.receiver !== input.constraint.subject)
        return callerDefect("iterator decisions require their completed successful subject", null);
      return ok({ bounds: [], decision: { kind: "iteration", iteration: selection }, selectedCandidate: null });
    },
  };
}

function resultCategory(operands: readonly TypeEvidence[]): CategoryEvidence {
  const first = operands[0]?.category;
  if (first === undefined || first.kind !== "known") return { kind: "dynamic" };
  const category = first.category;
  return operands.every(operand => operand.category.kind === "known" && operand.category.category === category) ? first : { kind: "dynamic" };
}

function resultEvidence(deps: RulesDeps, type: TyId, occurrence: NodeRef, operands: readonly TypeEvidence[]): TypeEvidence {
  const selected = readType(deps.types, type);
  if (selected.kind === "string")
    return { type, component: { kind: "body", value: occurrence }, category: { kind: "known", category: "string" },
      numeric: null, sum: null, nominal: null, pointer: null };
  const category: CategoryEvidence = selected.kind === "primitive" && selected.primitive === "bool"
    ? { kind: "known", category: "boolean" } : resultCategory(operands);
  return {
    type, component: { kind: "body", value: occurrence }, category,
    numeric: { producer: occurrence, kind: "operation", category, authored: null },
    sum: null, nominal: null, pointer: null,
  };
}

function bound(key: ContributionKey, variable: number, kind: VariableBound["kind"], value: InferenceValue): VariableBound {
  return { contribution: key, variable, kind, value: value.value, error: value.error };
}

export function decideIndex(deps: RulesDeps, input: IndexInput, work: RuleWork): IndexDecision | Extract<Result<never>, { readonly kind: "refused" }> {
  const selected = selectIndex(deps, input, work);
  if (!("carrier" in selected)) return selected;
  if (selectedIndexResult(selected) !== input.result)
    return notDecidedYet("an indexed view other than its selected array storage", input.context.origin);
  return selected;
}

function selectedIndexResult(index: IndexDecision): TyId {
  const result = index.read ?? index.write;
  return result ?? callerDefect("a selected native index must reach its element storage", null);
}

function selectIndex(deps: RulesDeps, input: Omit<IndexInput, "result">, work: RuleWork): IndexDecision | Extract<Result<never>, { readonly kind: "refused" }> {
  const receiverType = input.receiver.type;
  const keyType = input.key.type;
  const { access, context: { origin } } = input;
  const receiver = readType(deps.types, receiverType);
  if (receiver.kind === "tuple") {
    const admission = admitTypePublicationStep(work.typeWork, 9, 1);
    if (admission !== null) return refuseTypeConstruction(work.typeWork, admission, origin, work.unit);
    if (nativeCarrierHoldingOf(deps.selectedNativeFacts.carrierHolding, "tuple") !== "in-place")
      return notDecidedYet("fixed tuple indexing without a selected inline product", origin);
    const { numeric, component } = input.key;
    if (numeric?.kind !== "literal" || component.kind !== "body" || numeric.producer.body !== component.value.body
      || numeric.producer.node !== component.value.node || numeric.authored?.kind !== "number")
      return notDecidedYet("a tuple index without an evaluated fixed ordinal", origin);
    const { numerator, denominator } = numeric.authored.value;
    if (denominator !== 1n || numerator < 0n || numerator >= BigInt(receiver.elements.length))
      return notDecidedYet("a tuple index outside its fixed slots", origin);
    const ordinal = Number(numerator);
    for (let position = 0; position < ordinal; position++) {
      const step = admitTypePublicationStep(work.typeWork);
      if (step !== null) return refuseTypeConstruction(work.typeWork, step, origin, work.unit);
      const prefix = receiver.elements[position];
      if (prefix?.kind !== "required" && prefix?.kind !== "optional")
        return notDecidedYet("a tuple index past a variable-length slot", origin);
    }
    const slot = receiver.elements[ordinal];
    if (slot === undefined || (slot.kind !== "required" && slot.kind !== "optional") || (receiver.readonly && access !== "read"))
      return notDecidedYet("a tuple index without selected fixed slot storage", origin);
    return { carrier: "tuple", ordinal, receiver: receiverType, key: keyType,
      read: access === "write" ? null : slot.type, write: access === "read" ? null : slot.type };
  }
  if (receiver.kind !== "array" && receiver.kind !== "fixed-array")
    return notDecidedYet("the selected indexing law of a non-array receiver", origin);
  return selectArrayIndex(deps, receiver, receiverType, keyType, access, origin);
}

function selectArrayIndex(deps: RulesDeps, receiver: Extract<TypeTerm, { readonly kind: "array" | "fixed-array" }>,
  receiverType: TyId, keyType: TyId, access: MemberTypeAccess, origin: Origin | null): ArrayIndexDecision {
  const key = readType(deps.types, keyType);
  if (key.kind !== "primitive" || !isNativeIntegerPrimitive(key.primitive))
    return notDecidedYet("an array index without a selected native integer", origin);
  if (access !== "read" && receiver.kind === "array" && receiver.readonly)
    return notDecidedYet("an indexed view other than its selected array storage", origin);
  const holding = nativeCarrierHoldingOf(deps.selectedNativeFacts.carrierHolding, receiver.kind);
  if (holding === null) return notDecidedYet("an index without its actual selected receiver holding", origin);
  return { carrier: receiver.kind, holding, receiver: receiverType, key: keyType,
    read: access === "write" ? null : receiver.element, write: access === "read" ? null : receiver.element,
    failure: receiver.kind === "array" ? deps.selectedNativeFacts.arrayIndexFailure : deps.selectedNativeFacts.fixedArrayIndexFailure,
    writeCheck: access === "read" ? null : deps.selectedNativeFacts.destinationCheck };
}

export function decideIndexedIteration(deps: RulesDeps, input: IterationInput, work: RuleWork): Result<IndexedIterationDecision> {
  const stop = admitTypePublicationStep(work.typeWork, 9);
  if (stop !== null) return refuseTypeConstruction(work.typeWork, stop, input.origin, work.unit);
  const { occurrence, origin, subject, checked, receiver } = input;
  const mechanism = checked.mechanism;
  if (subject.body !== occurrence.body || subject.node !== checked.subject || receiver !== checked.iterable)
    return callerDefect("an indexed iteration requires its actual checked receiver occurrence and type", origin);
  if (mechanism.kind !== "array-like-index" || mechanism.source !== receiver || mechanism.indexedElement !== checked.element)
    return notDecidedYet("the actual checked native indexed iteration mechanism", origin);
  const carrier = readType(deps.types, receiver);
  if (carrier.kind !== "array" && carrier.kind !== "fixed-array" || carrier.element !== checked.element)
    return notDecidedYet("a selected indexed iteration without its actual native array carrier and element", origin);
  return indexedTraversal(deps, receiver, carrier, origin, work);
}

function indexedTraversal(deps: RulesDeps, receiver: TyId, carrier: Extract<TypeTerm, { readonly kind: "array" | "fixed-array" }>,
  origin: Origin, work: RuleWork): Result<IndexedIterationDecision> {
  const facts = deps.selectedNativeFacts;
  const laws = admitTypePublicationStep(work.typeWork, facts.arrayExtents.length + facts.carrierHolding.length + 5, 1);
  if (laws !== null) return refuseTypeConstruction(work.typeWork, laws, origin, work.unit);
  const extent = nativeArrayExtentOf(facts.arrayExtents, carrier.kind);
  if (extent === null) return notDecidedYet("an indexed iteration without a selected native extent", origin);
  const table = viewTypes(deps.types);
  const type = internTypeGraph({ types: deps.types, work: work.typeWork }, {
    typeBase: table.terms.length, signatureBase: table.signatures.length, terms: [{ kind: "primitive", primitive: extent }], signatures: [],
  });
  if (type.kind !== "complete") return refuseTypeConstruction(work.typeWork, type, origin, work.unit);
  const cursor = type.value.types[0];
  if (cursor === undefined) return callerDefect("an indexed iteration must retain its actual native extent carrier", origin);
  const plan = admitTypePublicationStep(work.typeWork, 8, 5);
  if (plan !== null) return refuseTypeConstruction(work.typeWork, plan, origin, work.unit);
  return ok({ index: selectArrayIndex(deps, carrier, receiver, cursor, "read", origin),
    advance: { kind: "selected", operation: { kind: "native-operator", operator: "+", carrier: extent },
      operands: [cursor, cursor], result: cursor, execution: { kind: "pure" } } });
}

export function decidePropertyKeyIteration(deps: RulesDeps, input: IterationInput, work: RuleWork): Result<PropertyKeyIterationDecision> {
  const { occurrence, origin, subject, checked, receiver } = input;
  const header = admitTypePublicationStep(work.typeWork, 11);
  if (header !== null) return refuseTypeConstruction(work.typeWork, header, origin, work.unit);
  if (subject.body !== occurrence.body || subject.node !== checked.subject || receiver !== checked.iterable
    || checked.mechanism.kind !== "property-key-enumeration")
    return callerDefect("a property-key traversal requires its actual checked receiver and key selection", origin);
  const storage = readType(deps.types, receiver);
  if (storage.kind !== "shape" || storage.calls.length !== 0 || storage.constructs.length !== 0 || storage.indexes.length !== 0
    || readType(deps.types, checked.element).kind !== "string")
    return notDecidedYet("property-key enumeration without a closed structural receiver and a string key", origin);
  const shape = admitTypePublicationStep(work.typeWork, deps.selectedNativeFacts.carrierHolding.length + 3, 3);
  if (shape !== null) return refuseTypeConstruction(work.typeWork, shape, origin, work.unit);
  if (nativeCarrierHoldingOf(deps.selectedNativeFacts.carrierHolding, "array") !== "by-reference")
    return notDecidedYet("a selected reference-backed key sequence", origin);
  const table = viewTypes(deps.types);
  const carrier: Extract<TypeTerm, { readonly kind: "array" }> = { kind: "array", element: checked.element, readonly: true };
  const array = internTypeGraph({ types: deps.types, work: work.typeWork }, {
    typeBase: table.terms.length, signatureBase: table.signatures.length, terms: [carrier], signatures: [],
  });
  if (array.kind !== "complete") return refuseTypeConstruction(work.typeWork, array, origin, work.unit);
  const sequence = array.value.types[0];
  if (sequence === undefined) return callerDefect("a property-key traversal retains its selected key sequence type", origin);
  const traversal = indexedTraversal(deps, sequence, carrier, origin, work);
  if (traversal.kind === "refused") return traversal;
  const decision = admitTypePublicationStep(work.typeWork, 5, 5);
  if (decision !== null) return refuseTypeConstruction(work.typeWork, decision, origin, work.unit);
  return ok({ ...traversal.value, keys: { kind: "selected", operation: { kind: "property-key-view" },
    operands: [receiver], result: sequence, execution: { kind: "pure" } } });
}

export function decideStringIteration(deps: RulesDeps, input: IterationInput, work: RuleWork): Result<StringIterationDecision> {
  const started = admitTypePublicationStep(work.typeWork, 9);
  if (started !== null) return refuseTypeConstruction(work.typeWork, started, input.origin, work.unit);
  const { occurrence, origin, subject, checked, receiver } = input;
  const mechanism = checked.mechanism;
  if (subject.body !== occurrence.body || subject.node !== checked.subject || receiver !== checked.iterable)
    return callerDefect("a string iteration requires its actual checked receiver occurrence and type", origin);
  if (mechanism.kind !== "string-code-points" || mechanism.source !== receiver || deps.selectedNativeFacts.stringIteration !== "utf16-code-points")
    return notDecidedYet("the actual checked native code-point iteration mechanism", origin);
  const table = viewTypes(deps.types);
  let stopped: TypePublicationStop | null = null;
  const read = (type: TyId) => {
    stopped ??= admitTypePublicationStep(work.typeWork);
    return stopped === null ? table.terms[type] : null;
  };
  const selected = nativeCarrierOf(table, receiver, read);
  if (stopped !== null) return refuseTypeConstruction(work.typeWork, stopped, origin, work.unit);
  const storage = selected.kind === "needs-selected-association" ? read(selected.type) : null;
  const element = read(checked.element);
  if (stopped !== null) return refuseTypeConstruction(work.typeWork, stopped, origin, work.unit);
  if (storage?.kind !== "string" || element?.kind !== "string")
    return notDecidedYet("native code-point iteration without its actual primitive string and element", origin);
  const types = internTypeGraph({ types: deps.types, work: work.typeWork }, {
    typeBase: table.terms.length, signatureBase: table.signatures.length,
    terms: [{ kind: "primitive", primitive: "int32" }, { kind: "primitive", primitive: "bool" }], signatures: [],
  });
  if (types.kind !== "complete") return refuseTypeConstruction(work.typeWork, types, origin, work.unit);
  const [cursor, condition] = types.value.types;
  if (cursor === undefined || condition === undefined) return callerDefect("a native string cursor retains its selected storage and test", origin);
  const plan = admitTypePublicationStep(work.typeWork, 13, 17);
  if (plan !== null) return refuseTypeConstruction(work.typeWork, plan, origin, work.unit);
  return ok({
    test: { kind: "selected", operation: { kind: "utf16-string-iteration", step: "test" },
      operands: [receiver, cursor], result: condition, execution: { kind: "pure" } },
    width: { kind: "selected", operation: { kind: "utf16-string-iteration", step: "width" },
      operands: [receiver, cursor], result: cursor, execution: { kind: "pure" } },
    value: { kind: "selected", operation: { kind: "utf16-string-iteration", step: "value" },
      operands: [receiver, cursor, cursor], result: checked.element,
      execution: { kind: "invocation", writesStorage: false, failure: deps.selectedNativeFacts.allocationFailure === "abort" ? "abort" : "unwind" } },
    advance: { kind: "selected", operation: { kind: "native-operator", operator: "+", carrier: "int32" },
      operands: [cursor, cursor], result: cursor, execution: { kind: "pure" } },
  });
}

export function indexScheme(deps: RulesDeps): IndexContributionScheme {
  return {
    enumerate: ({ constraint, group, reference }) => {
      const reads = new Set<number>();
      for (const type of [constraint.receiver, constraint.key]) {
        const variable = variableOf(deps, type, constraint.occurrence, group);
        if (variable !== null) reads.add(variable);
      }
      const result = variableOf(deps, constraint.result, constraint.occurrence, group);
      return one({ node: constraint.occurrence, candidate: null, role: { kind: "index" } },
        [...reads].sort((left, right) => left - right), result === null ? [] : [result], reference);
    },
    evaluate: ({ constraint, evidence, reads, origin, contribution }, work) => {
      const operands = positions(deps, evidence, [constraint.receiver, constraint.key, constraint.result], constraint.occurrence);
      const resolve = (value: InferenceValue | undefined): InferenceValue => {
        if (value === undefined) return callerDefect("an index requires both actual operand positions", origin);
        const variable = variableOf(deps, value.value.type, constraint.occurrence, null);
        if (variable === null) return value;
        const final = reads.find(read => read.variable === variable);
        if (final === undefined) return callerDefect("an index requires the final value of each declared read", origin);
        validateValue(deps, final);
        return { value: { ...final.value, component: value.value.component }, error: final.error };
      };
      const receiver = resolve(operands[0]);
      const key = resolve(operands[1]);
      const variable = variableOf(deps, constraint.result, constraint.occurrence, null);
      const error = mergeErrors([receiver, key]);
      if (error !== null) return ok(selectionError(internType(deps.types, { kind: "error" }), error,
        constraint.occurrence, contribution.key, variable));
      const input = { context: { occurrence: contribution.key.node, bindings: constraint.bindings, origin },
        receiver: receiver.value, key: key.value, access: constraint.access };
      const index = variable === null ? decideIndex(deps, { ...input, result: constraint.result }, work) : selectIndex(deps, input, work);
      if (!("carrier" in index)) return index;
      return ok({ bounds: variable === null ? [] : [bound(contribution.key, variable, "producer", {
        value: resultEvidence(deps, selectedIndexResult(index), constraint.occurrence, []), error: null,
      })], decision: { kind: "index", index }, selectedCandidate: null });
    },
  };
}

function selectInterpolation(deps: RulesDeps, operands: readonly TypeEvidence[], work: RuleWork, origin: () => Origin): OperationDecision | TypePublicationStop {
  const header = admitTypePublicationStep(work.typeWork, 2, 4);
  if (header !== null) return header;
  const table = viewTypes(deps.types);
  const types: TyId[] = [];
  let stopped: TypePublicationStop | null = null;
  const read = (type: TyId) => (stopped ??= admitTypePublicationStep(work.typeWork)) === null ? readType(deps.types, type) : null;
  for (let index = 0; index < operands.length; index++) {
    const step = admitTypePublicationStep(work.typeWork, 1, 1);
    if (step !== null) return step;
    const operand = operands[index];
    if (operand === undefined) return callerDefect("an interpolation needs each selected substitution", origin());
    const carrier = nativeCarrierOf(table, operand.type, read);
    if (stopped !== null) return stopped;
    if (carrier.kind === "needs-selected-association") {
      const term = read(carrier.type);
      if (stopped !== null) return stopped;
      const text = term?.kind === "union" ? nativeStringUnionBaseOf(term, null, id => readType(deps.types, id),
        steps => (stopped ??= admitTypePublicationStep(work.typeWork, steps)) === null) : null;
      if (stopped !== null) return stopped;
      if (term?.kind !== "string" && text === null && !(term?.kind === "intrinsic" && (term.intrinsic === "bigint" || term.intrinsic === "absence"))) {
        const payload = term?.kind === "optional" ? nativeCarrierOf(table, term.value, read) : null;
        if (stopped !== null) return stopped;
        if (payload?.kind !== "primitive" && !(payload?.kind === "needs-selected-association" && read(payload.type)?.kind === "string")) {
          if (stopped !== null) return stopped;
          return notDecidedYet("the selected formatter of a non-scalar interpolation operand", origin());
        }
      }
    }
    types.push(operand.type);
  }
  return { kind: "selected", operation: { kind: "string-interpolation" }, operands: types, result: internType(deps.types, { kind: "string" }),
    execution: { kind: "invocation", writesStorage: false, failure: deps.selectedNativeFacts.allocationFailure === "abort" ? "abort" : "unwind" } };
}

function selectExtent(deps: RulesDeps, constraint: ExtentConstraint, operands: readonly TypeEvidence[],
  work: RuleWork, origin: () => Origin): OperationDecision | TypePublicationStop | Extract<Result<never>, { readonly kind: "refused" }> {
  const selected = operands[0];
  if (operands.length !== 1 || selected === undefined) return callerDefect("a native extent requires its actual sole receiver", null);
  if (constraint.operator === "string-extent") {
    const read = admitTypePublicationStep(work.typeWork, 2);
    if (read !== null) return read;
  }
  const storage = readType(deps.types, selected.type);
  let present = selected.type;
  let receiver = storage;
  if (storage.kind === "optional") {
    const paid = admitTypePublicationStep(work.typeWork);
    if (paid !== null) return paid;
    present = storage.value;
    receiver = readType(deps.types, present);
  }
  if (constraint.operator === "string-extent") {
    if (receiver.kind !== "string" && (receiver.kind !== "literal" || receiver.value.kind !== "string"))
      return notDecidedYet("an extent without its actual native string receiver", null);
    const extent = deps.selectedNativeFacts.stringExtent;
    if (extent === null) {
      const room = admitTypePublicationStep(work.typeWork, 1, 8);
      if (room !== null) return room;
      const code = hostDiagnosticCode("TSONIC_STRING_EXTENT");
      return { kind: "refused", diagnostics: [{ code: { kind: "host", name: code, rendered: code }, severity: "error",
        site: { kind: "source", origin: origin() }, source: "rules", evidence: [], arguments: [], related: [], fix: null,
        message: "The selected target does not supply a native UTF-16 string extent." }] };
    }
    const retain = admitTypePublicationStep(work.typeWork, 2, 3);
    if (retain !== null) return retain;
    return { kind: "selected", operation: { kind: "string-extent", declaration: constraint.declaration },
      operands: [present], result: internType(deps.types, { kind: "primitive", primitive: extent.result }), execution: { kind: "pure" } };
  }
  if (receiver.kind !== "array" && receiver.kind !== "fixed-array")
    return notDecidedYet("an extent without its actual native array receiver", null);
  const result = nativeArrayExtentOf(deps.selectedNativeFacts.arrayExtents, receiver.kind);
  const holding = nativeCarrierHoldingOf(deps.selectedNativeFacts.carrierHolding, receiver.kind);
  if (result === null || holding === null) return notDecidedYet("the actual selected native array extent and holding laws", null);
  return { kind: "selected", operation: { kind: "array-extent", declaration: constraint.declaration, holding },
    operands: [present], result: internType(deps.types, { kind: "primitive", primitive: result }), execution: { kind: "pure" } };
}

function selectStringSearch(deps: RulesDeps, constraint: StringSearchConstraint, operands: readonly TypeEvidence[],
  work: RuleWork, origin: () => Origin): OperationDecision | TypePublicationStop | Extract<Result<never>, { readonly kind: "refused" }> {
  const paid = admitTypePublicationStep(work.typeWork, 2 + operands.length, 3);
  if (paid !== null) return paid;
  const [receiver, needle, start] = operands;
  if (receiver === undefined || needle === undefined || operands.length > 3
    || deps.selectedNativeFacts.stringSearch !== "ordinal-utf16")
    return callerDefect("a string search requires the selected native law and actual operands", origin());
  let stopped: TypePublicationStop | null = null;
  const read = (type: TyId): TypeTerm | null => (stopped ??= admitTypePublicationStep(work.typeWork)) === null ? readType(deps.types, type) : null;
  const table = viewTypes(deps.types);
  const isString = (type: TyId): boolean => {
    const selected = nativeCarrierOf(table, type, read);
    return selected.kind === "needs-selected-association" && read(selected.type)?.kind === "string";
  };
  const storage = read(receiver.type);
  if (stopped !== null) return stopped;
  const present = storage?.kind === "optional" ? storage.value : receiver.type;
  if (!isString(present) || !isString(needle.type))
    return stopped ?? notDecidedYet("ordinal search on an actual native string with a native string needle", origin());
  const types = [present, needle.type];
  if (start !== undefined) {
    const storage = read(start.type);
    if (stopped !== null) return stopped;
    if (storage?.kind !== "intrinsic" || storage.intrinsic !== "absence") {
      const selected = nativeCarrierOf(table, storage?.kind === "optional" ? storage.value : start.type, read);
      if (stopped !== null) return stopped;
      if (selected.kind !== "primitive" || !isNativeIntegerPrimitive(selected.primitive) && !isNativeBinaryFloatPrimitive(selected.primitive))
        return notDecidedYet("the actual native numeric or absent position of ordinal string search", origin());
    }
    types.push(start.type);
  }
  return { kind: "selected", operation: { kind: "string-search", declaration: constraint.declaration }, operands: types,
    result: internType(deps.types, { kind: "primitive", primitive: "int32" }),
    execution: { kind: "invocation", writesStorage: false, failure: deps.selectedNativeFacts.absentAccessFailure } };
}

export function operatorScheme(deps: RulesDeps): OperatorContributionScheme {
  return {
    enumerate: input => {
      const value = input.constraint;
      const reads = new Set<number>();
      for (const operand of value.operands) {
        const variable = variableOf(deps, operand, value.occurrence, input.group);
        if (variable !== null) reads.add(variable);
      }
      const result = variableOf(deps, value.result, value.occurrence, input.group);
      return one({ node: value.occurrence, candidate: null, role: { kind: "operator" } }, [...reads].sort((left, right) => left - right),
        result === null ? [] : [result], input.reference);
    },
    evaluate: (input, work) => {
      const value = input.constraint;
      const final = new Map(input.reads.map(variable => [variable.variable, variable]));
      const operands = positions(deps, input.evidence, [...value.operands, value.result], value.occurrence).slice(0, value.operands.length).map(evidence => {
        const variable = variableOf(deps, evidence.value.type, value.occurrence, null);
        if (variable === null) return evidence;
        const resolved = final.get(variable);
        if (resolved === undefined) return callerDefect("an operator requires the actual final value of every declared variable read", null);
        return { value: { ...resolved.value, component: evidence.value.component }, error: resolved.error };
      });
      const variable = variableOf(deps, value.result, value.occurrence, null);
      const error = mergeErrors(operands);
      if (error !== null) return ok({
        bounds: variable === null ? [] : [bound(input.contribution.key, variable, "producer",
          { value: { type: internType(deps.types, { kind: "error" }), component: { kind: "body", value: value.occurrence },
            category: { kind: "dynamic" }, numeric: null, sum: null, nominal: null, pointer: null }, error })],
        decision: { kind: "error", error }, selectedCandidate: null,
      });
      const evidence = operands.map(operand => operand.value);
      if (value.operator === "conditional" || value.operator === "coalesce") {
        const paid = admitTypePublicationStep(work.typeWork, 1, 6);
        if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, input.origin(), work.unit);
        const [first, second, third] = evidence;
        if (first === undefined || second === undefined || variable === null)
          return callerDefect("a selection requires its actual guard, arms and result position", input.origin());
        let result: TyId;
        let category: CategoryEvidence;
        let decision: ConstraintDecision;
        if (value.operator === "conditional") {
          if (evidence.length !== 3 || third === undefined)
            return callerDefect("a conditional requires its actual three operand roles", input.origin());
          const control = readType(deps.types, first.type);
          if (!(control.kind === "primitive" && control.primitive === "bool" || control.kind === "literal" && control.value.kind === "boolean"))
            return notDecidedYet("a conditional expression without its Boolean control", input.origin());
          result = second.type;
          if (second.type !== third.type) {
            let stop: TypePublicationStop | null = null;
            const table = viewTypes(deps.types);
            const typeOf = (type: TyId) => (stop ??= admitTypePublicationStep(work.typeWork)) === null ? readType(deps.types, type) : null;
            const left = nativeCarrierOf(table, second.type, typeOf);
            if (stop !== null) return refuseTypeConstruction(work.typeWork, stop, input.origin(), work.unit);
            const right = nativeCarrierOf(table, third.type, typeOf);
            if (stop !== null) return refuseTypeConstruction(work.typeWork, stop, input.origin(), work.unit);
            if (left.kind === "resource-stop" || right.kind === "resource-stop")
              return callerDefect("a conditional carrier must retain the original publication stop", input.origin());
            const common = left.type === right.type && left.kind !== "primitive" ? typeOf(left.type) : null;
            if (stop !== null) return refuseTypeConstruction(work.typeWork, stop, input.origin(), work.unit);
            if (left.type !== right.type || left.kind !== "primitive" && common?.kind !== "string"
              && !(common?.kind === "intrinsic" && common.intrinsic === "bigint")) {
              const choice = value.checkedResult === null ? null : typeOf(value.checkedResult);
              if (stop !== null) return refuseTypeConstruction(work.typeWork, stop, input.origin(), work.unit);
              const textMember = (type: TyId) => {
                if (type === value.checkedResult) return true;
                const term = typeOf(type);
                return term?.kind === "union" && nativeStringUnionBaseOf(term, null, id => readType(deps.types, id),
                  steps => (stop ??= admitTypePublicationStep(work.typeWork, steps)) === null) === value.checkedResult;
              };
              const text = choice?.kind === "string" && textMember(left.type) && textMember(right.type);
              if (stop !== null) return refuseTypeConstruction(work.typeWork, stop, input.origin(), work.unit);
              if (value.checkedResult === null || choice?.kind !== "union" && !text)
                return notDecidedYet("a conditional expression without a common native result carrier", input.origin());
              result = value.checkedResult;
            } else {
              result = left.type;
            }
            if (result === left.type && left.kind !== "primitive" && value.checkedResult !== null) {
              const checked = typeOf(value.checkedResult);
              if (stop !== null) return refuseTypeConstruction(work.typeWork, stop, input.origin(), work.unit);
              if (checked?.kind === "union") {
                const storage = nativeStringUnionBaseOf(checked, null, id => readType(deps.types, id),
                  steps => (stop ??= admitTypePublicationStep(work.typeWork, steps)) === null);
                if (stop !== null) return refuseTypeConstruction(work.typeWork, stop, input.origin(), work.unit);
                if (storage === result) result = value.checkedResult;
              }
            }
          }
          category = resultCategory([second, third]);
          decision = { kind: "selection", result };
        } else {
          if (evidence.length !== 2) return callerDefect("a coalescence requires its actual two operand roles", input.origin());
          let stop: TypePublicationStop | null = null;
          const selected = nativeCoalescingResultOf(first.type, second.type, type =>
            (stop ??= admitTypePublicationStep(work.typeWork)) === null ? readType(deps.types, type) : null,
          (steps, records) => (stop ??= admitTypePublicationStep(work.typeWork, steps, records)) === null);
          if (stop !== null) return refuseTypeConstruction(work.typeWork, stop, input.origin(), work.unit);
          if (selected.kind !== "selected" && selected.kind !== "literal-fit")
            return notDecidedYet("a coalescence without its native optional carrier and selected compatible fallback", input.origin());
          result = selected.result;
          decision = { kind: "coalesce", result, disposition: selected.disposition, literalInputs: selected.kind === "literal-fit" ? selected.inputs : null };
          category = selected.disposition === "left" ? first.category : selected.disposition === "right" ? second.category : resultCategory([first, second]);
        }
        return ok({ bounds: [bound(input.contribution.key, variable, "producer", { error: null, value: {
          type: result, component: { kind: "body", value: value.occurrence }, category,
          numeric: null, sum: null, nominal: null, pointer: null,
        } })], decision, selectedCandidate: null });
      }
      const operation = value.operator === "array-extent" || value.operator === "string-extent" ? selectExtent(deps, value, evidence, work, input.origin)
        : value.operator === "string-search" ? selectStringSearch(deps, value, evidence, work, input.origin)
        : value.operator === "interpolate" ? selectInterpolation(deps, evidence, work, input.origin)
        : decideOperator(deps, value.operator, evidence, value.occurrence, null, input.qualification, work);
      if (operation.kind === "refused") return operation;
      if (operation.kind === "operator-refusal") return refuseOperator(operation.reason, input.origin, work);
      if (operation.kind !== "selected") return refuseTypeConstruction(work.typeWork, operation, input.origin(), work.unit);
      const outcome = value.operator === "array-extent" || value.operator === "string-extent"
        ? propertyChainResult(deps, value.chain, operation.result, work) : operation.result;
      if (typeof outcome !== "number") return refuseTypeConstruction(work.typeWork, outcome, input.origin(), work.unit);
      if (variable === null && value.result !== outcome)
        return notDecidedYet(`an operator ${value.operator} whose result type is not the decided one, at ${where(value.occurrence)}`, null);
      const key = input.contribution.key;
      return ok({
        bounds: variable === null ? [] : [bound(key, variable, "producer",
          { value: resultEvidence(deps, outcome, value.occurrence, evidence), error: null })],
        decision: { kind: "op", operation },
        selectedCandidate: null,
      });
    },
  };
}

export function narrowOptionalRead(deps: RulesDeps, source: TyId, checked: TyId, presence: SourceObjectFieldPresence | null,
  work: RuleWork): NarrowedRefinement | TypePublicationStop | null {
  if (source === checked) return null;
  if (presence?.storage !== source || presence.present !== checked) {
    const storage = readType(deps.types, source);
    if (storage.kind !== "optional") return null;
    const payload = readType(deps.types, storage.value);
    if (payload.kind === "array" || payload.kind === "fixed-array") {
      if (storage.value !== checked || nativeCarrierHoldingOf(deps.selectedNativeFacts.carrierHolding, payload.kind) !== "by-reference") return null;
    } else {
      let stop: TypePublicationStop | null = null;
      const domain = optionalValueDomainOf(storage, type => type === storage.value ? payload : readType(deps.types, type),
        (steps, records) => (stop ??= admitTypePublicationStep(work.typeWork, steps, records)) === null);
      if (stop !== null) return stop;
      if (domain.kind !== "optional-value" || domain.present !== checked) return null;
    }
  }
  return { kind: "narrowed", source, result: checked, failure: deps.selectedNativeFacts.absentAccessFailure };
}

function hasDeclaredOrigin(origins: readonly MemberOrigin[], declaration: DefId,
  admit: (work: number) => TypePublicationStop | null): boolean | TypePublicationStop {
  for (let position = 0; position < origins.length; position += 1) {
    const read = admit(1);
    if (read !== null) return read;
    const origin = origins[position];
    if (origin?.kind !== "declared") continue;
    const actual = origin.declaration;
    const key = admit(1 + declaration.length + actual.length);
    if (key !== null) return key;
    if (actual === declaration) return true;
  }
  return false;
}

function pauseAccessor(owner: MemberOwner, member: MemberAccessOrigins,
  occurrence: NodeRef, operand: NodeRef, receiver: TyId, access: AccessorArmRequest["access"], role: AccessorArmRequest["role"],
  origin: Origin, getter: ReachedAccessorGetter | null,
  destination: Extract<MemberDestination, { readonly kind: "contribution" }>, work: RuleWork): MemberStep {
  const paid = admitTypePublicationStep(work.typeWork, 2, 8);
  if (paid !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, paid, origin, work.unit) };
  const origins = role === "getter" ? member.readOrigins : member.writeOrigins;
  return MemberSuspension.pause(owner, { kind: "accessor", member, getter,
    request: { occurrence, operand, receiver, access, role, key: member.key, origins, origin } }, destination, origin);
}

function propertyChainResult(deps: RulesDeps, chain: PropertyChainRole, selected: TyId, work: RuleWork): TyId | TypePublicationStop {
  if (chain !== "result" && chain !== "guarded-result") return selected;
  const paid = admitTypePublicationStep(work.typeWork, 2);
  if (paid !== null) return paid;
  const term = readType(deps.types, selected);
  if (term.kind === "optional" || term.kind === "intrinsic" && term.intrinsic === "absence") return selected;
  const table = viewTypes(deps.types);
  const result = internTypeGraph({ types: deps.types, work: work.typeWork }, {
    typeBase: table.terms.length, signatureBase: table.signatures.length,
    terms: [{ kind: "optional", value: selected }], signatures: [],
  });
  return result.kind === "complete" ? result.value.types[0] ?? callerDefect("a property chain result must retain its selected payload", null) : result;
}

function resumeAccessor(deps: RulesDeps, owner: MemberOwner, phase: Extract<MemberPhase, { readonly kind: "accessor" }>,
  destination: MemberDestination, answers: readonly MemberRuleAnswer[], work: RuleWork): MemberStep {
  const { request } = phase;
  const paid = admitTypePublicationStep(work.typeWork);
  if (paid !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, paid, request.origin, work.unit) };
  const answer = answers[0];
  if (destination.kind === "member" || answers.length !== 1 || answer?.kind !== "accessorArm")
    return callerDefect("an accessor must resume with its own completed qualified endpoint", request.origin);
  const { arm, error } = answer;
  const { qualified, origin: completed } = arm;
  if (qualified.selection !== request || completed.position.kind !== "result" || completed.request !== qualified.unit
    || qualified.unit.query !== "declaredSignatureOf")
    return callerDefect("an accessor must resume with its own completed qualified endpoint", request.origin);
  if (error !== null)
    return finishMember(deps, destination, { kind: "error", causes: [{ kind: "unit", unit: completed }] });
  const signatureWork = admitTypePublicationStep(work.typeWork, 5);
  if (signatureWork !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, signatureWork, request.origin, work.unit) };
  const { signature } = arm;
  const { endpoint, request: signatureRequest } = qualified;
  if (signature.kind !== "call" || readSignature(deps.types, signature.id) !== signature || signature.declaration !== endpoint.declaration
    || signatureRequest.definition !== endpoint.declaration || signatureRequest.endpoint !== endpoint.role
    || signatureRequest.bindings.kind !== "instantiated")
    return callerDefect("an accessor arm needs its actual applied declared signature", request.origin);
  const parameters = signature.parameters;
  if (parameters.length !== (request.role === "getter" ? 0 : 1))
    return callerDefect("an accessor arm needs its actual getter or setter formal list", request.origin);
  if (destination.kind === "iterator-read") {
    const keep = admitTypePublicationStep(work.typeWork, 7, 3);
    if (keep !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, keep, request.origin, work.unit) };
    const { input, inventory } = destination;
    if (!("result" in request) || request.result !== input.subject || request.occurrence !== input.occurrence
      || arm.receiver !== input.receiver || arm.signatureId !== signature.id || signature.result !== input.original.type)
      return callerDefect("an iterator read requires its own completed zero-argument getter", request.origin);
    return { kind: "done", value: ok({ kind: "iterator-read", value: { kind: "getter", input, inventory, ordinal: request.ordinal, getter: arm } }) };
  }
  const sourceWork = admitTypePublicationStep(work.typeWork, 1,
    request.role === "getter" && request.access === "read-write" ? 1 : 0);
  if (sourceWork !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, sourceWork, request.origin, work.unit) };
  let read = phase.getter?.read ?? null;
  if (request.role === "getter") {
    const result = signature.result;
    if (request.access === "read-write") {
      const { occurrence, operand, receiver, access, origin } = request;
      return pauseAccessor(owner, phase.member, occurrence, operand, receiver, access, "setter", origin,
        { arm, read: result }, destination, work);
    }
    read = result;
  }
  const getter = request.role === "getter" ? arm : phase.getter?.arm ?? null;
  const setter = request.role === "setter" ? arm : null;
  const formal = setter === null ? undefined : parameters[0];
  if (setter !== null && (formal?.kind !== "required" || formal.initializer !== null || formal.acceptsOmission))
    return callerDefect("a setter needs its actual required value formal", request.origin);
  const write = formal?.type ?? null;
  const valueType = read ?? write;
  if (valueType === null || (getter !== null) !== (request.access !== "write") || (setter !== null) !== (request.access !== "read"))
    return callerDefect("an accessor must complete exactly its reached roles", request.origin);
  const primary = getter?.qualified.endpoint ?? endpoint;
  const bindings = (getter ?? arm).qualified.request.bindings;
  if (bindings.kind !== "instantiated")
    return callerDefect("an accessor must retain its receiver-applied scope", request.origin);
  const variable = variableOf(deps, destination.result, destination.occurrence, null);
  const expressionType = propertyChainResult(deps, destination.chain, valueType, work);
  if (typeof expressionType !== "number") return { kind: "done", value: refuseTypeConstruction(work.typeWork, expressionType, request.origin, work.unit) };
  if (variable === null && (destination.result !== expressionType || (request.access === "read-write" && write !== destination.result)))
    return notDecidedYet("an accessor whose selected value type differs from the actual closed access", request.origin);
  const retained = admitTypePublicationStep(work.typeWork, 4, variable === null ? 10 : 16);
  if (retained !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, retained, request.origin, work.unit) };
  const member: MemberDecision = { key: phase.member.key, origins: phase.member.origins,
    selectedDeclarations: getter !== null && setter !== null && primary.declaration !== setter.qualified.endpoint.declaration
      ? [primary.declaration, setter.qualified.endpoint.declaration] : [primary.declaration],
    primary: primary.declaration, bindings: bindings.bindings, read, write, getter: getter?.qualified.endpoint ?? null,
    setter: setter?.qualified.endpoint ?? null, location: qualified.receiver === "static"
      ? { kind: "accessor", receiver: "static", qualifier: qualified.qualifier }
      : { kind: "accessor", receiver: qualified.receiver } };
  return { kind: "done", value: ok({ kind: "accessor", accessors: { getter, setter }, value: {
    bounds: variable === null ? [] : [bound(destination.key, variable, "producer",
      { value: resultEvidence(deps, expressionType, destination.occurrence, []), error: null })],
    decision: { kind: "member", member, refinement: null }, selectedCandidate: null,
  } }) };
}

function resumeMember(deps: RulesDeps, owner: MemberOwner, paused: MemberSuspension, answers: readonly MemberRuleAnswer[], work: RuleWork): MemberStep {
  const { phase, origin, destination } = MemberSuspension.consume(owner, paused);
  return answerMember(deps, owner, phase, origin, destination, answers, work);
}

function answerMember(deps: RulesDeps, owner: MemberOwner, phase: MemberPhase | {
  readonly kind: "iterator-inventory"; readonly request: TyId; readonly key: { readonly kind: "text"; readonly value: "done" | "value" };
}, origin: Origin, destination: MemberDestination, answers: readonly MemberRuleAnswer[], work: RuleWork): MemberStep {
  if (phase.kind === "accessor") return resumeAccessor(deps, owner, phase, destination, answers, work);
  const admit = (read = 1, records = 0) => admitTypePublicationStep(work.typeWork, read, records);
  if (phase.kind === "method-inventory" || phase.kind === "method-type" || destination.kind === "iterator-read") {
    const stop = admit();
    if (stop !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, stop, origin, work.unit) };
  }
  const answer = answers[0];
  if (phase.kind === "inventory" || phase.kind === "method-inventory" || phase.kind === "iterator-inventory") {
    const request = phase.kind === "inventory" ? phase.receiver : phase.request;
    const receiver = typeof request === "number" ? request : request.receiver;
    if (answers.length !== 1 || answer?.kind !== "membersOf" || answer.request !== request || answer.value.receiver !== receiver)
      return callerDefect("a member read must resume with its actual receiver inventory", origin);
    const inventory = answer.value;
    if (inventory.completeness.kind !== "complete")
      return notDecidedYet("a read through an open member inventory", origin);
    let lower = 0;
    let upper = inventory.members.length;
    while (lower < upper) {
      if (phase.kind !== "inventory" || typeof phase.selection !== "string") {
        const row = admit();
        if (row !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, row, origin, work.unit) };
      }
      const middle = lower + Math.floor((upper - lower) / 2);
      const member = inventory.members[middle];
      if (member === undefined) return callerDefect("a receiver inventory must retain every canonical member", origin);
      const key = member.key;
      const comparison = phase.kind !== "inventory" || typeof phase.selection !== "string" || key.kind === "number" || phase.key.kind === "number"
        ? compareAdmittedMemberKeys(key, phase.key, units => admitTypePublicationStep(work.typeWork, units) === null)
        : compareMemberKeys(key, phase.key);
      if (comparison === null) {
        const stop = admitTypePublicationStep(work.typeWork, 0);
        if (stop === null) return callerDefect("an unadmitted member key must retain its original stop", origin);
        return { kind: "done", value: refuseTypeConstruction(work.typeWork, stop, origin, work.unit) };
      }
      if (comparison < 0) lower = middle + 1;
      else if (comparison > 0) upper = middle;
      else {
        if (phase.kind === "iterator-inventory") {
          if (destination.kind !== "iterator-read" || destination.inventory !== inventory)
            return callerDefect("an iterator result needs the completed inventory of its actual alternative", origin);
          const paid = admit(5);
          if (paid !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, paid, origin, work.unit) };
          const { input } = destination;
          const origins = member.readOrigins;
          const found = hasDeclaredOrigin(origins, input.original.declaration.owner, admit);
          if (typeof found !== "boolean") return { kind: "done", value: refuseTypeConstruction(work.typeWork, found, origin, work.unit) };
          const kind = member.kind;
          if (!found || kind !== "property" && kind !== "accessor")
            return callerDefect("an iterator result needs the actual readable declaration of its selected member", origin);
          const retain = admit(4, 8);
          if (retain !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, retain, origin, work.unit) };
          if (kind === "accessor") return MemberSuspension.pause(owner, { kind: "accessor", member, getter: null,
            request: { occurrence: input.occurrence, result: input.subject, ordinal: middle, receiver, access: "read", role: "getter",
              key, origins, origin } }, destination, origin);
          return MemberSuspension.pause(owner, { kind: "type", request: { receiver, member: middle, access: "read" },
            inventory: member, storage: null }, destination, origin);
        }
        if (phase.kind === "method-inventory") {
          const { method } = phase;
          if (member.kind !== "method" || member.optional)
            return callerDefect("a method designator requires its actual required method inventory entry", origin);
          const found = hasDeclaredOrigin(member.readOrigins, method.declaration, admit);
          if (typeof found !== "boolean") return { kind: "done", value: refuseTypeConstruction(work.typeWork, found, origin, work.unit) };
          if (!found) return callerDefect("a method designator must retain its original callable declaration", origin);
          const retain = admit(2, 8);
          if (retain !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, retain, origin, work.unit) };
          if (typeof request !== "number") {
            const selector = request.member;
            const key = admit(checkedMemberKeyWork(selector.occurrence.body, selector.receiver.body, selector.declaration, request.access));
            if (key !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, key, origin, work.unit) };
          }
          return MemberSuspension.pause(owner, { kind: "method-type",
            request: typeof request === "number" ? { receiver: inventory.receiver, member: middle, access: "read" } : request,
            inventory: member, method },
          destination, origin);
        }
        if (typeof phase.selection !== "string") {
          const stop = admit(5);
          if (stop !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, stop, origin, work.unit) };
          const { mapped } = phase.selection;
          const same = (origins: readonly MemberOrigin[]): boolean => origins.length === 1 && origins[0] !== undefined
            && sameAdmittedMemberOrigin(mapped, origins[0], units => admit(units) === null);
          const matches = member.kind === "property" && compareAdmittedMemberKeys(mapped.key, key, units => admit(units) === null) === 0
            && same(member.origins) && (phase.access === "write" || same(member.readOrigins))
            && (phase.access === "read" || !member.readonly && same(member.writeOrigins));
          if (!matches) {
            const stopped = admit(0);
            if (stopped !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, stopped, origin, work.unit) };
            return callerDefect("a structural property needs the selected mapped key, owner and reached access on this receiver", origin);
          }
          const retain = admit(2, 7);
          if (retain !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, retain, origin, work.unit) };
          return MemberSuspension.pause(owner, { kind: "type", request: { receiver, member: middle, access: phase.access },
            inventory: member, storage: phase.selection }, destination, origin);
        }
        if (member.kind === "accessor") {
          const header = admit();
          if (header !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, header, origin, work.unit) };
          const { receiverEvidence, storage, access, receiver } = phase;
          const operand = receiverEvidence.component;
          if (destination.kind !== "contribution" || operand.kind !== "body" || storage !== null)
            return callerDefect("an accessor needs its exact non-storage checked receiver and contribution", origin);
          return pauseAccessor(owner, member, destination.occurrence, operand.value, receiver, access,
            access === "write" ? "setter" : "getter", origin, null, destination, work);
        }
        if (member.kind !== "property") return notDecidedYet("a method member access without its selected designator", origin);
        const storage = phase.storage;
        const initialization = storage !== null && "field" in storage ? storage.field.initialization : undefined;
        if (initialization !== undefined) {
          const paid = admit(4, 8);
          if (paid !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, paid, origin, work.unit) };
          const original = hasDeclaredOrigin(member.readOrigins, phase.selection, admit);
          if (typeof original !== "boolean") return { kind: "done", value: refuseTypeConstruction(work.typeWork, original, origin, work.unit) };
          if (storage === null || phase.access === "read" || !member.readonly || !original
            || (phase.access === "write") !== (initialization.read === null))
            return callerDefect("a readonly initialization requires the actual checked constructor write and member", origin);
          return finishStoredMember(deps, member, storage, phase.access, initialization.read, initialization.write, destination, origin, work);
        }
        if (phase.access !== "write" && !member.readOrigins.some(actual => actual.kind === "declared" && actual.declaration === phase.selection))
          return callerDefect("a member read must retain its original readable declaration", origin);
        if (phase.access !== "read" && !member.writeOrigins.some(actual => actual.kind === "declared" && actual.declaration === phase.selection))
          return callerDefect("a member write must retain its original writable declaration", origin);
        if (destination.kind === "contribution" && destination.inferredField !== undefined) {
          const { part, type, error } = destination.inferredField;
          const paid = admit(4 + part.definition.length, 5);
          if (paid !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, paid, origin, work.unit) };
          if (part.part.kind !== "field" || part.definition !== phase.selection || storage === null
            || !("staticField" in storage ? storage.staticField.field.owner === part.definition
              : "field" in storage && storage.field.container === "nominal" && storage.field.field === part.definition))
            return callerDefect("an inferred field requires its actual checked property and receiver", origin);
          if (error !== null) return finishMember(deps, destination, error);
          const applied = substitute(deps.types, [type], storage.bindings, deps.typeExpansion, work.typeWork);
          if (applied.kind === "resource-limit") {
            if (applied.dimension === "work" || applied.dimension === "created-records")
              return { kind: "done", value: refuseTypeConstruction(work.typeWork, applied, origin, work.unit) };
            return { kind: "done", value: { kind: "refused", diagnostics: [resourceLimitDiagnostic({
              owner: "rules", limit: `type expansion ${applied.dimension}`, maximum: applied.maximum,
              site: { kind: "source", origin }, unit: { request: work.unit, position: { kind: "result" } },
            })] } };
          }
          const field = applied.value[0];
          if (field === undefined) return callerDefect("an inferred field must retain its actual applied storage", origin);
          return finishStoredMember(deps, member, storage, phase.access, phase.access === "write" ? null : field,
            phase.access === "read" ? null : field, destination, origin, work);
        }
        return MemberSuspension.pause(owner, { kind: "type", request: { receiver: inventory.receiver, member: middle, access: phase.access },
          inventory: member, storage: phase.storage }, destination, origin);
      }
    }
    return callerDefect("the original member key is missing from its complete receiver inventory", origin);
  }
  const { access, member } = phase.request;
  if (answers.length !== 1 || answer?.kind !== "memberTypeOf")
    return callerDefect("a member read must resume with its actual selected member type", origin);
  if (typeof member === "number" && (answer.request.receiver !== phase.request.receiver || answer.request.member !== member
    || answer.request.access !== access || answer.value.access !== access))
    return callerDefect("a member read must resume with its actual selected member type", origin);
  const expected = memberTypeRequestData(phase.request);
  if (typeof member !== "number") {
    const actual = memberTypeRequestData(answer.request);
    if (actual.length !== expected.length || expected.some((part, index) => actual[index] !== part) || answer.value.access !== access)
      return callerDefect("a member read must resume with its actual qualified selected member type", origin);
  }
  const key = answer.origin.request.key;
  if (answer.origin.position.kind !== "result" || answer.origin.request.query !== "memberTypeOf" || !Array.isArray(key)
    || key.length !== expected.length || expected.some((part, index) => key[index] !== part))
    return callerDefect("a member type requires its actual completed result position", origin);
  const read = answer.value.access === "write" ? null : answer.value.read;
  const write = answer.value.access === "read" ? null : answer.value.write;
  if (access !== "write" && read === null)
    return callerDefect("a selected readable member requires its actual read type", origin);
  if (access !== "read" && write === null)
    return callerDefect("a selected writable member requires its actual write type", origin);
  const selected = access === "write" ? write : read;
  if (selected === null) return callerDefect("a selected member must retain its reached type", origin);
  const term = readType(deps.types, selected);
  if ((term.kind === "error") !== (answer.error !== null))
    return callerDefect("a member access must retain the cause of its own actual type answer", origin);
  if (answer.error !== null)
    return finishMember(deps, destination, { kind: "error", causes: [{ kind: "unit", unit: answer.origin }] });
  if (destination.kind === "iterator-read") {
    const paid = admit(4, 3);
    if (paid !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, paid, origin, work.unit) };
    if (phase.kind !== "type" || access !== "read" || typeof member !== "number" || answer.request !== phase.request || read !== destination.input.original.type)
      return callerDefect("an iterator property read requires the actual type answer of its reached result member", origin);
    return { kind: "done", value: ok({ kind: "iterator-read", value: { kind: "property", input: destination.input,
      inventory: destination.inventory, ordinal: member, answer } }) };
  }
  if (phase.kind === "checked-type")
    return notDecidedYet("the actual selected native receiver representation of this member access", origin);
  if (phase.kind === "method-type") {
    if (read === null || write !== null)
      return callerDefect("a method designator requires its actual bound callable type, not storage", origin);
    const { method } = phase;
    const offer = method.offer;
    if (offer.kind === "available" && offer.value.advertised.role === "api-body"
      && offer.value.advertisedSignature !== offer.value.advertised.signature && method.bindings.methodBindings.length === 0
      && term.kind === "callable" && term.calls.length === 1 && term.calls[0] === offer.value.advertised.signature && term.constructs.length === 0) {
      const paid = admit(4 + method.declaration.length, 3);
      if (paid !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, paid, origin, work.unit) };
      const signature = readSignature(deps.types, offer.value.advertisedSignature);
      if (signature.kind !== "call" || signature.declaration !== method.declaration || offer.value.advertised.declaration !== method.declaration)
        return callerDefect("a placed method designator requires its own selected declaration", origin);
      const table = viewTypes(deps.types);
      const applied = internTypeGraph({ types: deps.types, work: work.typeWork }, {
        typeBase: table.terms.length, signatureBase: table.signatures.length,
        terms: [{ kind: "callable", calls: [signature.id], constructs: [] }], signatures: [],
      });
      if (applied.kind !== "complete") return { kind: "done", value: refuseTypeConstruction(work.typeWork, applied, origin, work.unit) };
      const value = applied.value.types[0];
      if (value === undefined) return callerDefect("a placed method must retain its actual callable type", origin);
      return finishMethodDesignator(deps, destination, method, phase.inventory, value, readType(deps.types, value), origin, work);
    }
    return finishMethodDesignator(deps, destination, method, phase.inventory, read, term, origin, work);
  }
  const { inventory, storage } = phase;
  if (storage === null)
    return notDecidedYet("the actual selected native receiver representation of this member access", origin);
  if ("mapped" in storage) {
    const retain = admit(6, 6);
    if (retain !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, retain, origin, work.unit) };
    return finishMemberDecision(deps, { key: inventory.key, origins: inventory.origins, selectedDeclarations: [], primary: null,
      bindings: storage.bindings, read, write, getter: null, setter: null, location: { kind: "structural-property" } },
      access, selected, destination, null, origin, work);
  }
  return finishStoredMember(deps, inventory, storage, access, read, write, destination, origin, work);
}

function finishStoredMember(deps: RulesDeps, inventory: MemberInventoryEntry, storage: BoundMemberStorage, access: MemberTypeAccess,
  read: TyId | null, write: TyId | null, destination: MemberDestination, origin: Origin, work: RuleWork): MemberStep {
  const selected = access === "write" ? write : read;
  if (selected === null || inventory.optional && (readType(deps.types, selected).kind !== "optional"
    || access !== "read" && (!("field" in storage) || storage.field.container !== "nominal" || write !== selected)))
    return notDecidedYet("the actual selected native receiver representation of this member access", origin);
  if (destination.kind === "iterator-read") return callerDefect("an iterator read cannot use a stored member result", origin);
  const staticField = "staticField" in storage ? storage.staticField : null;
  const definition = "staticField" in storage ? storage.staticField.field.owner
    : "nativeField" in storage ? storage.nativeField : storage.field.field;
  const decision: MemberDecision = { key: inventory.key, origins: inventory.origins,
    selectedDeclarations: [definition], primary: definition, bindings: storage.bindings,
    read, write, getter: null, setter: null,
    location: "field" in storage && storage.field.container === "structural" && deps.selectedNativeFacts.declaredStructuralMember === "property" ? { kind: "structural-property" }
      : staticField === null ? { kind: "data", receiver: "nativeField" in storage ? storage.holding : "by-reference", check: { kind: "none" } }
      : { kind: "static", field: staticField.field, qualifier: staticField.qualifier } };
  return finishMemberDecision(deps, decision, access, selected, destination, "field" in storage ? storage.field.presence : null, origin, work);
}

function finishMemberDecision(deps: RulesDeps, decision: MemberDecision, access: MemberTypeAccess, selected: TyId,
  destination: Exclude<MemberDestination, { readonly kind: "iterator-read" }>, presence: SourceObjectFieldPresence | null,
  origin: Origin, work: RuleWork): MemberStep {
  if (destination.kind === "member") return { kind: "done", value: ok({ kind: "member", value: { kind: "decided", decision } }) };
  const variable = variableOf(deps, destination.result, destination.occurrence, null);
  const refinement = destination.chain === "ordinary" && access === "read" && destination.checkedRead !== null
    ? narrowOptionalRead(deps, selected, destination.checkedRead, presence, work) : null;
  if (refinement?.kind === "resource-limit") return { kind: "done", value: refuseTypeConstruction(work.typeWork, refinement, origin, work.unit) };
  const result = propertyChainResult(deps, destination.chain, refinement === null ? selected : refinement.result, work);
  if (typeof result !== "number") return { kind: "done", value: refuseTypeConstruction(work.typeWork, result, origin, work.unit) };
  const value = resultEvidence(deps, result, destination.occurrence, []);
  return { kind: "done", value: ok({ kind: "contribution", value: {
    bounds: variable === null ? [] : [bound(destination.key, variable, "producer", { value, error: null })],
    decision: { kind: "member", member: decision, refinement }, selectedCandidate: null,
  } }) };
}

function checkedMemberKeyWork(accessBody: NodeRef["body"], receiverBody: NodeRef["body"], declaration: DefId, access: MemberTypeAccess): number {
  return 8 + "checked-selection".length + accessBody.length + receiverBody.length + declaration.length + access.length;
}

function checkedMemberRequest<Access extends MemberTypeAccess>(receiver: TyId, source: TypeEvidence["component"], occurrence: NodeRef,
  declaration: DefId, access: Access, origin: Origin, work: RuleWork, retained: number):
  (MemberTypeRequest & { readonly member: CheckedMemberSelector; readonly access: Access }) | TypePublicationStop {
  const header = admitTypePublicationStep(work.typeWork);
  if (header !== null) return header;
  if (source.kind !== "body")
    return callerDefect("a native member requires the actual qualified checked receiver operand", origin);
  const operand = source.value;
  const accessBody = occurrence.body;
  const receiverBody = operand.body;
  if (receiverBody !== accessBody) return callerDefect("a native member requires the actual qualified checked receiver operand", origin);
  const paid = admitTypePublicationStep(work.typeWork, checkedMemberKeyWork(accessBody, receiverBody, declaration, access), retained);
  if (paid !== null) return paid;
  return { receiver, access, member: { kind: "checked-selection",
    occurrence: { body: accessBody, node: occurrence.node }, receiver: { body: receiverBody, node: operand.node }, declaration, origin } };
}

function joinedPropertyRead(deps: RulesDeps, source: Extract<TypeTerm, { readonly kind: "union" }>,
  input: Omit<MemberInput, "receiver">,
  destination: Extract<MemberDestination, { readonly kind: "contribution" }>, work: RuleWork): MemberStep {
  const { context, key, origins } = input;
  const { origin } = context;
  const read = destination.checkedRead;
  const admit = (units: number) => admitTypePublicationStep(work.typeWork, units);
  const refuse = (stop: TypePublicationStop): MemberStep => ({ kind: "done", value: refuseTypeConstruction(work.typeWork, stop, origin, work.unit) });
  const header = admitTypePublicationStep(work.typeWork, 5, 2);
  if (header !== null) return refuse(header);
  if (key.kind !== "text" || read === null || deps.selectedNativeFacts.declaredStructuralMember !== "property")
    return notDecidedYet("a shared read requires its checked structural receiver and result", origin);
  const result = readType(deps.types, read);
  const declarations: DefId[] = [];
  const matches = new Map<DefId, boolean>();
  for (let index = 0; index < origins.length; index += 1) {
    const paid = admit(2);
    if (paid !== null) return refuse(paid);
    const selected = origins[index];
    if (selected?.kind !== "declared") return notDecidedYet("a common property without its original declarations", origin);
    const declaration = selected.declaration;
    const store = admitTypePublicationStep(work.typeWork, 2 + declaration.length * 2, 2);
    if (store !== null) return refuse(store);
    if (matches.has(declaration)) return callerDefect("a checked property repeats a source declaration", origin);
    matches.set(declaration, false);
    declarations.push(declaration);
  }
  let reached = 0;
  for (let position = 0; position < source.members.length; position += 1) {
    const paid = admit(2);
    if (paid !== null) return refuse(paid);
    const arm = source.members[position];
    const shape = arm === undefined ? undefined : readType(deps.types, arm);
    if (shape?.kind !== "shape") return notDecidedYet("a common member on a non-structural choice", origin);
    let found = false;
    for (let index = 0; index < shape.members.length; index += 1) {
      const row = admit(1);
      if (row !== null) return refuse(row);
      const member = shape.members[index];
      if (member === undefined) return callerDefect("a structural choice requires a dense member table", origin);
      const comparison = compareAdmittedMemberKeys(member.key, key, count => admit(count) === null);
      if (comparison === null) return refuse(admit(0) ?? callerDefect("a key refusal requires its stop", origin));
      if (comparison !== 0) continue;
      const fields = admit(5);
      if (fields !== null) return refuse(fields);
      const original = member.readOrigins[0];
      if (member.kind !== "property" || member.optional || member.read === null || original?.kind !== "declared"
        || member.readOrigins.length !== 1) return notDecidedYet("a shared property requires one required field in each case", origin);
      const declaration = original.declaration;
      const lookup = admit(1 + declaration.length);
      if (lookup !== null) return refuse(lookup);
      const matched = matches.get(declaration);
      if (matched === undefined && declarations.length !== 1)
        return callerDefect("a shared property requires every checked case origin", origin);
      if (matched === false) {
        const mark = admit(1 + declaration.length);
        if (mark !== null) return refuse(mark);
        matches.set(declaration, true);
        reached += 1;
      }
      if (member.read !== read) {
        const base = nativeStringUnionBaseOf(result, member.read, type => readType(deps.types, type), count => admit(count) === null);
        if (base === "resource-stop") return refuse(admit(0) ?? callerDefect("a string choice refusal requires its stop", origin));
        if (base === null) return notDecidedYet("a shared property without one native result", origin);
      }
      found = true;
      break;
    }
    if (!found) return callerDefect("a checked common property must exist in every case", origin);
  }
  if (reached !== declarations.length) return callerDefect("each checked property must name an actual case declaration", origin);
  const retain = admitTypePublicationStep(work.typeWork, 6, 6);
  if (retain !== null) return refuse(retain);
  return finishMemberDecision(deps, { key, origins, selectedDeclarations: declarations, primary: null, bindings: context.bindings,
    read, write: null, getter: null, setter: null, location: { kind: "structural-property" } }, "read", read, destination, null, origin, work);
}

function decideMember(deps: RulesDeps, owner: MemberOwner, input: Omit<MemberInput, "receiver">, receiver: TyId,
  receiverEvidence: TypeEvidence, storage: BoundMemberStorage | null,
  destination: MemberDestination, nativeProperty: boolean, work: RuleWork): MemberStep {
  const { access, key, origins, context } = input;
  if (access === "call") return notDecidedYet("a member call decision", context.origin);
  const origin = origins[0];
  if (origins.length === 1 && origin?.kind === "mapped") {
    const paid = admitTypePublicationStep(work.typeWork, 4, 5);
    if (paid !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, paid, context.origin, work.unit) };
    if (key.kind !== "text" || readType(deps.types, receiver).kind !== "shape" || nativeProperty || storage !== null)
      return notDecidedYet("the actual representation of the selected mapped receiver", context.origin);
    return MemberSuspension.pause(owner, { kind: "inventory", receiver, key, selection: { mapped: origin, bindings: context.bindings },
      access, storage, receiverEvidence }, destination, context.origin);
  }
  const term = readType(deps.types, receiver);
  if (access === "read" && destination.kind === "contribution" && storage === null && !nativeProperty && term.kind === "union")
    return joinedPropertyRead(deps, term, input, destination, work);
  if (origins.length !== 1 || origin?.kind !== "declared")
    return notDecidedYet("a member access without one original declared member origin", context.origin);
  if (term.kind === "open" || term.kind === "error")
    return callerDefect("member selection requires a finalized receiver whose original errors were handled", context.origin);
  if (nativeProperty) {
    const operand = receiverEvidence.component;
    if (term.kind !== "declared" && term.kind !== "intersection" || operand.kind !== "body" || operand.value.body !== context.occurrence.body
      || destination.kind !== "contribution" || storage !== null)
      return callerDefect("a selected native property needs its actual checked receiver and contribution", context.origin);
    const retained = admitTypePublicationStep(work.typeWork, 0, 1);
    if (retained !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, retained, context.origin, work.unit) };
    return pauseAccessor(owner, { key, origins, readOrigins: origins, writeOrigins: origins }, context.occurrence, operand.value,
      receiver, access, access === "write" ? "setter" : "getter", context.origin, null, destination, work);
  }
  const field = storage !== null && "field" in storage ? storage.field : undefined;
  const optional = field !== undefined && term.kind === "optional" && term.value === field.receiver;
  if (optional) {
    const paid = admitTypePublicationStep(work.typeWork);
    if (paid !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, paid, context.origin, work.unit) };
  }
  const selectedType = optional ? field.receiver : receiver;
  const selectedTerm = optional ? readType(deps.types, selectedType) : term;
  const held = selectedTerm.kind === "shape" || selectedTerm.kind === "declared" && selectedTerm.facet === "instance" && selectedTerm.definition === field?.declaration
    || term.kind === "self" && field?.kind === "class-receiver" && field.declaration === term.owner
      && receiverEvidence.component.kind === "body" && receiverEvidence.component.value.body === field.at.body
      && receiverEvidence.component.value.node === field.at.node;
  let actual = false;
  if (held && field !== undefined) {
    if (field.kind === "application-result") {
      const paid = admitTypePublicationStep(work.typeWork, 2);
      if (paid !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, paid, context.origin, work.unit) };
      const source = receiverEvidence.component;
      const root = field.parent?.occurrence ?? field.at;
      actual = term.kind === "declared" && term.extent === null && source.kind === "body"
        && source.value.body === root.body && source.value.node === root.node;
    } else actual = field.receiver === selectedType;
  }
  if (field !== undefined && (!held || !actual || field.field !== origin.declaration
    || field.occurrence.body !== context.occurrence.body || field.occurrence.node !== context.occurrence.node))
    return callerDefect("a compiler-owned object access requires its exact occurrence, receiver and field", context.origin);
  if (storage !== null && "nativeField" in storage && (term.kind !== "declared" || term.facet !== "instance"
    || term.extent !== null || storage.receiver !== receiver || storage.nativeField !== origin.declaration))
    return callerDefect("a provider field requires its actual native receiver and selected declaration", context.origin);
  if (storage !== null && "staticField" in storage) {
    const selected = storage.staticField;
    const source = receiverEvidence.component;
    if (term.kind !== "declared" || term.facet !== "value" || selected.field.owner !== origin.declaration
      || selected.carrier !== receiver || selected.occurrence.body !== context.occurrence.body || selected.occurrence.node !== context.occurrence.node
      || source.kind !== "body" || source.value.body !== selected.receiver.body || source.value.node !== selected.receiver.node)
      return callerDefect("a static field requires its exact checked class access, qualifier and declaration", context.origin);
  }
  if (term.kind === "array") {
    const request = checkedMemberRequest(receiver, receiverEvidence.component, context.occurrence, origin.declaration, access,
      context.origin, work, 11);
    if ("kind" in request) return { kind: "done", value: refuseTypeConstruction(work.typeWork, request, context.origin, work.unit) };
    return MemberSuspension.pause(owner, { kind: "checked-type", request }, destination, context.origin);
  }
  return MemberSuspension.pause(owner, { kind: "inventory", receiver: selectedType, key, selection: origin.declaration, access,
    storage, receiverEvidence },
    destination, context.origin);
}

function finishMember(deps: RulesDeps, destination: MemberDestination, error: ErrorValue): MemberStep {
  if (destination.kind === "iterator-read") return { kind: "done", value: ok({ kind: "iterator-read", value: error }) };
  if (destination.kind === "member") return { kind: "done", value: ok({ kind: "member", value: { kind: "error", error } }) };
  const { occurrence, key, result } = destination;
  return { kind: "done", value: ok({ kind: "contribution", value: selectionError(internType(deps.types, { kind: "error" }),
    error, occurrence, key, variableOf(deps, result, occurrence, null)) }) };
}

function finishMethodDesignator(deps: RulesDeps, destination: MemberDestination, method: BoundMethodCallee,
  selection: { readonly key: MemberKey; readonly origins: readonly MemberOrigin[] }, read: TyId, term: TypeTerm, origin: Origin, work: RuleWork): MemberStep {
  if (destination.kind !== "contribution" || term.kind !== "callable")
    return callerDefect("a method designator requires its actual bound callable type, not storage", origin);
  const variable = variableOf(deps, destination.result, destination.occurrence, null);
  if (variable === null && destination.result !== read)
    return callerDefect("a closed method designator must agree with its actual bound callable type", origin);
  const retain = admitTypePublicationStep(work.typeWork, 4, variable === null ? 10 : 14);
  if (retain !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, retain, origin, work.unit) };
  const member: MemberDecision = { key: selection.key, origins: selection.origins,
    selectedDeclarations: [method.declaration], primary: method.declaration, bindings: method.bindings,
    read, write: null, getter: null, setter: null, location: { kind: "method", call: method.call } };
  return { kind: "done", value: ok({ kind: "contribution", value: {
    bounds: variable === null ? [] : [{ contribution: destination.key, variable, kind: "producer", error: null,
      value: { type: read, component: { kind: "body", value: destination.occurrence },
        category: { kind: "dynamic" }, numeric: null, sum: null, nominal: null, pointer: null } }],
    decision: { kind: "member", member, refinement: null }, selectedCandidate: null,
  } }) };
}

function selectionError(type: TyId, error: NonNullable<InferenceValue["error"]>, occurrence: NodeRef,
  key: ContributionKey, variable: number | null): ContributionOutcome {
  const value: InferenceValue = { error, value: { type, component: { kind: "body", value: occurrence },
    category: { kind: "dynamic" }, numeric: null, sum: null, nominal: null, pointer: null } };
  return { bounds: variable === null ? [] : [bound(key, variable, "producer", value)],
    decision: { kind: "error", error }, selectedCandidate: null };
}

export function memberRules(deps: RulesDeps): Pick<RuleTable<MemberSuspension>, "member" | "resumeMember" | "iteratorMember"> & {
  readonly scheme: MemberContributionScheme<MemberSuspension>;
} {
  const owner: MemberOwner = { kind: "member-rules" };
  return { member: (input, storage, work) => decideMember(deps, owner, input, input.receiver.type, input.receiver, storage, { kind: "member" }, false, work),
    iteratorMember: (input, answer, work) => {
      const paid = admitTypePublicationStep(work.typeWork, 4, 4);
      if (paid !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, paid, input.origin, work.unit) };
      return answerMember(deps, owner, { kind: "iterator-inventory", request: input.receiver, key: { kind: "text", value: input.subject.member } },
        input.origin, { kind: "iterator-read", input, inventory: answer.value }, [answer], work);
    },
    resumeMember: (paused, answers, work) => resumeMember(deps, owner, paused, answers, work), scheme: memberScheme(deps, owner) };
}

function memberScheme(deps: RulesDeps, owner: MemberOwner): MemberContributionScheme<MemberSuspension> {
  return {
    enumerate: input => {
      const { constraint, group, reference } = input;
      const receiver = variableOf(deps, constraint.receiver, constraint.occurrence, group);
      const result = variableOf(deps, constraint.result, constraint.occurrence, group);
      return one({ node: constraint.occurrence, candidate: null, role: { kind: "member" } },
        receiver === null ? [] : [receiver], result === null ? [] : [result], reference);
    },
    evaluate: (input, work) => {
      const { constraint, method } = input;
      if (method !== null) {
        const stop = admitTypePublicationStep(work.typeWork, 2);
        if (stop !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, stop, input.origin, work.unit) };
      }
      const [receiver] = positions(deps, input.evidence, [constraint.receiver, constraint.result], constraint.occurrence);
      if (receiver === undefined) return callerDefect("a member read requires its actual receiver evidence", null);
      const variable = variableOf(deps, receiver.value.type, constraint.occurrence, null);
      const selected = variable === null ? receiver : input.reads.find(value => value.variable === variable);
      if (selected === undefined) return callerDefect("a member read requires the actual value of its receiver variable", null);
      validateValue(deps, selected);
      if (selected.error !== null) return { kind: "done", value: ok({ kind: "contribution", value:
        selectionError(selected.value.type, selected.error, constraint.occurrence, input.contribution.key,
          variableOf(deps, constraint.result, constraint.occurrence, null)) }) };
      if (method !== null) {
        if (constraint.access !== "call" || constraint.occurrence.body !== method.call.body || constraint.occurrence.node === method.call.node
          || input.storage !== null || input.checkedRead !== null)
          return callerDefect("a method designator requires its actual enclosing call and non-storage role", input.origin);
        const selection = hasDeclaredOrigin(constraint.origins, method.declaration, units => admitTypePublicationStep(work.typeWork, units));
        if (typeof selection !== "boolean") return { kind: "done", value: refuseTypeConstruction(work.typeWork, selection, input.origin, work.unit) };
        if (!selection) return callerDefect("a method designator must retain its original checked declaration", input.origin);
        if (method.designatorRead !== null) {
          const retain = admitTypePublicationStep(work.typeWork, 1, 1);
          if (retain !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, retain, input.origin, work.unit) };
          return finishMethodDesignator(deps, { kind: "contribution", occurrence: constraint.occurrence, key: input.contribution.key,
            result: constraint.result, checkedRead: null, chain: "ordinary" }, method, constraint, method.designatorRead, readType(deps.types, method.designatorRead), input.origin, work);
        }
        const retain = admitTypePublicationStep(work.typeWork, 1, 8);
        if (retain !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, retain, input.origin, work.unit) };
        let request: MemberInventoryRequest = selected.value.type;
        if (readType(deps.types, request).kind === "array") {
          const qualified = checkedMemberRequest(request, receiver.value.component, constraint.occurrence, method.declaration,
            "read", input.origin, work, 4);
          if ("kind" in qualified) return { kind: "done", value: refuseTypeConstruction(work.typeWork, qualified, input.origin, work.unit) };
          request = qualified;
        }
        return MemberSuspension.pause(owner, { kind: "method-inventory", request, key: constraint.key, method },
          { kind: "contribution", occurrence: constraint.occurrence, key: input.contribution.key, result: constraint.result,
            checkedRead: null, chain: "ordinary" }, input.origin);
      }
      let subject = selected.value.type;
      if (constraint.chain === "guard" || constraint.chain === "guarded-result") {
        const paid = admitTypePublicationStep(work.typeWork, 2);
        if (paid !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, paid, input.origin, work.unit) };
        const type = readType(deps.types, subject);
        if (constraint.access !== "read")
          return notDecidedYet("an optional member read without the selected optional receiver carrier", input.origin);
        if (type.kind === "optional") subject = type.value;
        else if (type.kind === "shape") {
          const holdings = deps.selectedNativeFacts.carrierHolding;
          const room = admitTypePublicationStep(work.typeWork, holdings.length);
          if (room !== null) return { kind: "done", value: refuseTypeConstruction(work.typeWork, room, input.origin, work.unit) };
          if (nativeCarrierHoldingOf(holdings, "shape") !== "by-reference")
            return notDecidedYet("an optional member read without the selected optional receiver carrier", input.origin);
        } else if (type.kind !== "declared" || type.facet !== "instance" || type.extent !== null || input.requiredReference !== subject)
          return notDecidedYet("an optional member read without the selected optional receiver carrier", input.origin);
      }
      return decideMember(deps, owner, {
        context: { occurrence: constraint.occurrence, bindings: constraint.bindings, origin: input.origin },
        key: constraint.key, origins: constraint.origins, access: constraint.access }, subject, receiver.value, input.storage,
      { kind: "contribution", occurrence: constraint.occurrence, key: input.contribution.key, result: constraint.result,
        checkedRead: input.checkedRead, chain: constraint.chain,
        ...(constraint.inferredField === undefined ? {} : { inferredField: constraint.inferredField }) }, input.nativeProperty, work);
    },
  };
}

function detectedFlow(deps: RulesDeps, flow: FlowConstraint, from: TyId, to: TyId, origin: Origin,
  reason: Extract<EmbeddingDecision, { readonly kind: "refused" }>["reason"], work: RuleWork): Result<DetectedFlowContribution> {
  const identityRecords = 4;
  const diagnosticRecords = 11;
  const outcomeRecords = 8;
  const room = admitTypePublicationStep(work.typeWork, 3, identityRecords + diagnosticRecords + outcomeRecords);
  if (room !== null) return refuseTypeConstruction(work.typeWork, room, origin, work.unit);
  const { error, emission } = incompatibleFlow(deps, from, to, flow.role, flow.occurrence, origin, reason, work.unit);
  return { kind: "ok", value: { bounds: [], selectedCandidate: null, emission, decision: {
    kind: "error", error,
  } }, diagnostics: [emission.diagnostic] };
}

export function flowScheme(deps: RulesDeps): FlowContributionScheme {
  return {
    enumerate: input => {
      const value = input.constraint;
      const from = variableOf(deps, value.from, value.occurrence, input.group);
      const to = variableOf(deps, value.to, value.occurrence, input.group);
      if (value.role === "assignment" || value.role === "member-write" || value.role === "selection" && to !== null) {
        const reads = [from, to].filter((variable): variable is number => variable !== null);
        return one({ node: value.occurrence, candidate: null, role: { kind: "flow" } },
          [...new Set(reads)].sort((left, right) => left - right), [], input.reference);
      }
      if (from !== null && to === null && value.role !== "argument") {
        const variable = input.variables[from];
        if (variable === undefined || variable.id !== from)
          return callerDefect("a flow requires its actual qualified source variable", null);
        if (variable.kind !== "literal" && (variable.kind !== "local" || variable.local !== null))
          return one({ node: value.occurrence, candidate: null, role: { kind: "flow" } }, [], [from], input.reference);
      }
      return one({ node: value.occurrence, candidate: null, role: { kind: "flow" } },
        from === null ? [] : [from], to === null || from === to ? [] : [to], input.reference);
    },
    evaluate: (input, work) => {
      const value = input.constraint;
      const [fromEvidence, toEvidence] = positions(deps, input.evidence, [value.from, value.to], value.occurrence);
      const from = variableOf(deps, value.from, value.occurrence, null);
      const to = variableOf(deps, value.to, value.occurrence, null);
      const key = input.contribution.key;
      if (from !== null && to === null && input.contribution.bounds[0] === from && toEvidence !== undefined)
        return ok({ bounds: [bound(key, from, "demand", toEvidence)], decision: null, selectedCandidate: null });
      const source = from === null ? fromEvidence : input.reads.find(variable => variable.variable === from);
      if (source === undefined || fromEvidence === undefined || toEvidence === undefined)
        return callerDefect("a flow requires its actual finalized source and destination evidence", null);
      const fixedDestination = value.role === "assignment" || value.role === "member-write" || value.role === "selection";
      if (to !== null && !fixedDestination) {
        if (from === to) return ok({ bounds: [], decision: source.error === null
          ? { kind: "flow", embedding: { kind: "identity" } } : { kind: "error", error: source.error }, selectedCandidate: null });
        return ok({ bounds: [bound(key, to, "producer", source)], decision: null, selectedCandidate: null });
      }
      const destination = to === null ? toEvidence : input.reads.find(variable => variable.variable === to);
      if (destination === undefined) return callerDefect("a value fit requires its actual finalized destination", null);
      validateValue(deps, destination);
      const error = mergeErrors([source, destination]);
      if (error !== null) return ok({ bounds: [], decision: { kind: "error", error }, selectedCandidate: null });
      const fromType = source.value.type;
      const toType = destination.value.type;
      const { classBindings, methodBindings, capturedBindings, selfBindings } = value.bindings;
      if (fromType !== toType && classBindings.length + methodBindings.length + capturedBindings.length + selfBindings.length !== 0) {
        const room = admitTypePublicationStep(work.typeWork, 1, 1);
        if (room !== null) return refuseTypeConstruction(work.typeWork, room, input.origin, work.unit);
        const support = hasLexicalTypeDependency(deps.types, [fromType, toType], input.scopeOf(), work.typeWork);
        if (support.kind !== "complete") return refuseTypeConstruction(work.typeWork, support, input.origin, work.unit);
        if (support.value) {
          if (input.qualification !== null)
            return notDecidedYet("a binding-dependent reference destination", input.origin);
          const retained = admitTypePublicationStep(work.typeWork, 3, 10);
          if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, input.origin, work.unit);
          return ok({ bounds: [], selectedCandidate: null, decision: { kind: "deferred", deferred: { result: toType,
            invocation: { rule: "embed", input: {
              context: { occurrence: value.occurrence, origin: input.origin, bindings: value.bindings },
              role: value.role, from: { ...source.value, component: fromEvidence.value.component },
              to: { ...destination.value, component: toEvidence.value.component },
            } },
          } } });
        }
      }
      const ordinary = (): Result<ContributionOutcome | DetectedFlowContribution> => {
        const embedding = decideEmbedding(deps, { ...source.value, component: fromEvidence.value.component },
          { ...destination.value, component: toEvidence.value.component }, value.role, value.occurrence, input.origin, work, input.qualification);
        if (embedding.kind === "refused") return embedding;
        if (embedding.value.kind === "refused")
          return detectedFlow(deps, value, fromType, toType, input.origin, embedding.value.reason, work);
        return ok({ bounds: [], decision: { kind: "flow", embedding: embedding.value }, selectedCandidate: null });
      };
      const possible = nominalViewTarget(deps, fromType, toType, work);
      if (possible === null) return ordinary();
      if (typeof possible !== "number") return refuseTypeConstruction(work.typeWork, possible, input.origin, work.unit);
      const paid = admitTypePublicationStep(work.typeWork, 1, 3);
      if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, input.origin, work.unit);
      const request: NominalViewRequest = { kind: "flow", occurrence: value.occurrence, constraint: value, source: fromType, destination: possible };
      return pauseNominalView(request, input.origin, work, status => {
        if (status === "unavailable") return ordinary();
        if (status === "incompatible") return detectedFlow(deps, value, fromType, toType, input.origin, "incompatible-domain", work);
        const retained = admitTypePublicationStep(work.typeWork, 1, 6);
        if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, input.origin, work.unit);
        return ok({ bounds: [], decision: { kind: "flow", embedding: possible === toType
          ? scalarEmbeddingOf("nominal-reference-view", "value")
          : { kind: "native-sum", injection: { from: fromType, to: toType, alternative: possible, fit: "nominal-reference-view" } } },
          selectedCandidate: null });
      });
    },
  };
}
