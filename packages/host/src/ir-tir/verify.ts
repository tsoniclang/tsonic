import type { BodyId, CandidateListId, DefId, ItemNodeRef, NodeId, NodeRef, SigId, SourceNodeRef, TyId } from "../ids/contract.js";
import { encodeBodyId, encodeKey } from "../ids/index.js";
import type { CheckedPhase, CheckedSourceObjectFields, DefaultInitializerOwner, Expression, HirApplication, HirBody, HirCandidate, HirModule, HirNode, ParameterDeclaration, ReferenceArgumentRequest } from "../ir-hir/contract.js";
import type { Diagnostic, Violation } from "../diag/contract.js";
import { checkedCatchClassViewOf, checkedClassCallQualifierOf, checkedClassStaticFieldOf, checkedClassTestOf, checkedLayoutConstructionOf, checkedLayoutGeometryOperands, checkedLayoutRoleOf, checkedMemberStorageOf, compoundAssignmentOperatorOf,
  checkedOptionalReferenceReturnOf, checkedReferenceArgumentViewOf, checkedSourceBindingFieldOf, checkedSourceObjectFieldsOf, checkedValueCallOperandOf, checkedVariableStorageOf, childrenOfSyntax, hasOverloadEndpoints, indexSyntaxTree,
  readWriteRootStorageOf, resolveAdmittedModuleBinding, resolveModuleBinding, shortCircuitOperatorOf, unparenthesizedExpression, visitCheckedInferredTupleProducts, walkSyntaxTree,
  writableRootStorageOf } from "../ir-hir/index.js";
import type { BindingScope, BindingVector, BindingVerificationInput, BodyInstance, MemberKey, ReferenceArgumentView, TypeEvidence, TypeRule, TypeTable } from "../ir-types/contract.js";
import { admitMemberKeyEncoding, bindingVectorKey, compareAdmittedMemberKeys, isNativeBinaryFloatPrimitive, isNativeIntegerPrimitive, nativeArrayExtentOf, nativeCarrierHoldingOf, nativeCarrierOf, nativeFloatingOperandsOf, nativeMixedIntegerOrderOf, nativeIntegerFloatingFlowOf,
  nativeCoalescingResultOf, nativeIntegerFlowOf, nativeOptionalIntegerLiteralFitOf, nativeStringConcatenationOf, nativeSumPayloadOf, optionalValueDomainOf, sameInstance, verifyTypes } from "../ir-types/index.js";
import type { MemberSelection, TirBindingOwnerVisit, TirBindingTarget, TirBody, TirChapterSyntax, TirMemberEvidence, TirModule, TirNode, TirNodeSite, TirOperationsOf, TirPrivateVerifierInput, TirReadyReadAdmission, TirRule, TirSemanticVerifierInput, TirSite, TirSyntaxOccurrence, TirTypedSyntax, TirVerificationResult, TirVerifierInput, TypedPhase, VerifyTir, VerifyTirModule } from "./contract.js";
import type { CallExpression, ElementAccessExpression, ForInStatement, ForOfStatement, PropertyAccessExpression } from "../ir-hir/contract.js";
import type { IndexDecision } from "../ir-infer/contract.js";
import { integerEmbeddingMatches, intrinsicAwaitRouteOf } from "../ir-infer/index.js";
import { checkedPromiseCompletionOf } from "../ir-hir/index.js";
import type { TirOccurrenceEmit, TirOccurrenceSite, TirStructure } from "./verify-occurrences.js";
import { applicationOf, collectTirSemantics, inspectTirStructure, sameLocalReference, sameSourceReference, tirStructureSyntax, typedValueOf, verifyArrayConstruction, verifyDeferredParameters, verifyInstanceReceiver, verifyNativeArrayAnnotation, verifyOccurrenceOperation, verifyOccurrenceRole, verifyOperationShape, verifyPatternBinding, verifySwitchOperations, verifyTupleAssertionProduct, verifyValueEndpoints } from "./verify-occurrences.js";
import type { TirDeclarationInventory, TirMemberInventory } from "./verify-applications.js";
import { checkedAppliedSignature, declarationEndpoints, indexMembers, verifyActivation, verifyArgumentTransport, verifyCallEndpoints, verifyDeferredAuthoredCall, verifyDeferredOverloadResult, verifyMemberDecision, verifyMemberSelection, verifyNativeMethodSignature, verifyProtocolOperation, verifyProtocolRecord, verifyReachedAccessor } from "./verify-applications.js";
import { publicationMembership, sameBindingScope, sameParameterSelection, verifyBindingSlots, verifyBodylessParameters, verifyCanonicalTemplates, verifyControlledContexts, verifyDeclarationNames, verifyNestedPublication, verifyNestedTemplates, verifyOwnBodyEvidence, verifyPublishedInstance, verifyQualifiedReferences } from "./verify-instances.js";
import { sameSyntaxFields } from "./syntax-compare.js";
import { sameSourceFileHeader } from "./syntax-compare-values.js";
import { sameTextRange1, sameVector } from "./syntax-compare-common.js";
import { checkedMemberKeyOf, sameCheckedMemberTarget } from "../ir-hir/index.js";
import { chapterSyntaxSlots, indexChapterSyntax, isLayoutOperandBody, readChapterSyntaxSlot, tirBodySyntaxOf } from "./chapter-syntax.js";
import { createTirVisitPlans } from "./visit-model.js";
import { verifyInterfaceInstance } from "./verify-interface.js";
import { verifyClassDeclaration, verifyClassReceiver } from "./verify-class.js";
import { verifyConstruction } from "./verify-construction.js";
import { verifyBodyChannels, verifyBodyEnd, verifyBoundReferenceImage } from "./bound-type-image.js";
import { hasIterationBinding, matchesIterationFit, verifyIterator } from "./verify-iterator.js";
import { forwardedOverloadOf, sameForwardedFormalResult } from "./forwarding-result.js";

export interface TirSourceInventory {
  readonly original: HirBody | undefined;
  readonly sourceNodes: Pick<ReadonlyMap<NodeId, HirNode>, "get" | "has">;
  readonly typedNodes: ReadonlyMap<NodeId, TirSyntaxOccurrence> | null;
  readonly typedOfSource: ReadonlyMap<HirNode, TirSyntaxOccurrence>;
  readonly ownNodes: readonly TirSyntaxOccurrence[];
  readonly nestedRoots: ReadonlySet<NodeId>;
}

function verifyAccessorUse<Stop extends object>(input: TirSemanticVerifierInput, inventory: TirSourceInventory, body: TirBody,
  original: HirNode | undefined, node: TirNode, selection: MemberSelection | null, evidence: TirMemberEvidence | null,
  members: TirMemberInventory | null, admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  const invalid = (): null => {
    emit("accessor-activation", node, "an accessor must retain the actual checked access, receiver and enclosing assigned-value role");
    return null;
  };
  const owner = admit({ kind: "row" });
  if (owner !== null) return owner;
  if ((node.kind !== "PropertyAccessExpression" && node.kind !== "ElementAccessExpression")
    || (original?.kind !== "PropertyAccessExpression" && original?.kind !== "ElementAccessExpression") || node.kind !== original.kind
    || selection?.decision.location.kind !== "accessor" || evidence?.accessors === undefined || evidence.inventory === null || members === null
    || node.expression.id !== original.expression.id || inventory.typedOfSource.get(original) !== node)
    return invalid();
  if (original.kind === "ElementAccessExpression") {
    const keyRead = admit({ kind: "row" });
    if (keyRead !== null) return keyRead;
    const key = checkedMemberKeyOf(original);
    if (node.kind !== "ElementAccessExpression" || inventory.typedOfSource.get(original.argumentExpression) !== node.argumentExpression
      || typedValueOf(node.argumentExpression) === null || key === null) return invalid();
    let keyStop: Stop | null = null;
    const order = compareAdmittedMemberKeys(key, selection.decision.key,
      work => (keyStop ??= admit({ kind: "source-field-proof", work, records: 0 })) === null);
    if (keyStop !== null) return keyStop;
    if (order !== 0) return invalid();
  }
  const payload = original.tsonic;
  const access = payload.role === "value" ? "read" : payload.role === "assignment-target" ? payload.access : null;
  const receiver = typedValueOf(node.expression);
  if (access === null || receiver?.convertedType !== evidence.inventory.receiver) return invalid();
  const at = { body: body.body, node: node.id };
  const operand = { body: body.body, node: original.expression.id };
  if (access !== "write") {
    const read = admit({ kind: "row" });
    if (read !== null) return read;
    const getter = verifyReachedAccessor(input, at, operand, receiver.convertedType, access, "getter", selection.decision.getter,
      selection.getter, evidence.accessors.getter, selection.decision.read, members, node, emit, admit);
    if (getter === "invalid") return null;
    if (getter !== null) return getter;
  } else if (selection.getter !== null || selection.decision.getter !== null) return invalid();
  if (access === "read")
    return selection.setter === null && selection.decision.setter === null ? null : invalid();

  if (payload.role !== "assignment-target") return invalid();
  let target: HirNode = original;
  let assignment: HirNode | undefined;
  for (;;) {
    const parent = admit({ kind: "row" });
    if (parent !== null) return parent;
    assignment = target.parent === null ? undefined : inventory.sourceNodes.get(target.parent);
    if (assignment?.kind !== "ParenthesizedExpression" || assignment.expression !== target) break;
    target = assignment;
  }
  const typedTarget = inventory.typedOfSource.get(target);
  const typed = assignment === undefined ? undefined : inventory.typedOfSource.get(assignment);
  const checkedTarget = assignment?.kind === "BinaryExpression" && assignment.tsonic.role === "assignment" && assignment.left === target
    ? assignment.tsonic.target
    : (assignment?.kind === "PrefixUnaryExpression" || assignment?.kind === "PostfixUnaryExpression")
      && assignment.tsonic.role === "update" && assignment.operand === target ? assignment.tsonic.target : null;
  if (checkedTarget === null) return invalid();
  if (checkedTarget.kind !== "available" || payload.place.kind !== "available") return invalid();
  let stopped: Stop | null = null;
  const same = sameCheckedMemberTarget(operand.node, checkedTarget.value, payload.place.value,
    work => (stopped ??= admit({ kind: "source-field-proof", work, records: 0 })) === null);
  if (stopped !== null) return stopped;
  if (!same) return invalid();
  if (assignment?.kind === "BinaryExpression") {
    if (typed?.kind !== "BinaryExpression" || typed.tsonic.role !== "assignment" || typed.left !== typedTarget
      || typed.right.id !== assignment.right.id || typed.tsonic.storage !== selection.decision.write) return invalid();
    const operator = assignment.operatorToken.kind;
    const compound = compoundAssignmentOperatorOf(operator);
    const logical = shortCircuitOperatorOf(operator, "assignment");
    const stored = typedValueOf(typed.right);
    if (compound !== null
      ? typed.tsonic.calculation?.kind !== "decided" || typed.tsonic.calculation.decision.decision.result !== typed.tsonic.storage
      : stored?.convertedType !== typed.tsonic.storage || (logical === null
        ? operator !== "EqualsToken" || typed.tsonic.selection !== null : typed.tsonic.selection?.kind !== logical
          || typed.tsonic.selection.control !== typed.left.id || typed.tsonic.selection.right !== typed.right.id)) return invalid();
  } else {
    if (access !== "read-write" || (typed?.kind !== "PostfixUnaryExpression" && typed?.kind !== "PrefixUnaryExpression")
      || typed.kind !== assignment?.kind || typed.operand !== typedTarget) return invalid();
    const update = typed.kind === "PostfixUnaryExpression" ? typed.tsonic
      : typed.tsonic.role === "update" ? typed.tsonic : null;
    if (update === null || update.storage !== selection.decision.write || update.operation.kind !== "decided") return invalid();
    const operation = update.operation.decision.decision;
    if (operation.operands.length !== 1 || operation.operands[0] !== selection.decision.read || operation.result !== update.storage)
      return invalid();
  }
  const read = admit({ kind: "row" });
  if (read !== null) return read;
  const setter = verifyReachedAccessor(input, at, operand, receiver.convertedType, access, "setter", selection.decision.setter,
    selection.setter, evidence.accessors.setter, selection.decision.write, members, node, emit, admit);
  return setter === "invalid" ? null : setter;
}

function sourceClassQualifierOf<Stop extends object>(input: TirSemanticVerifierInput, admit: TirReadyReadAdmission<Stop>) {
  let stopped: Stop | null = null;
  const read = {
    nodeOf: input.nodeOf, bindingOf: input.bindingOf, typeOf: (type: TyId) => input.types.terms[type],
    itemOf: (definition: DefId) => {
      const reference = input.declarationSourceOf(definition);
      return reference?.kind === "item" && reference.value.owner === definition ? input.nodeOf(reference) : null;
    },
    admit: (work: number, records: number) => (stopped ??= admit({ kind: "source-field-proof", work, records })) === null,
  };
  return {
    read: (call: NodeRef, method: DefId) => checkedClassCallQualifierOf(call, method, read),
    test: (at: NodeRef, original: HirNode) => checkedClassTestOf(at, { ...read,
      nodeOf: reference => {
        const source = input.nodeOf(reference);
        return reference.kind === "body" && reference.value.node === at.node && source !== original ? null : source;
      },
    }),
    stop: () => stopped,
  };
}

function sourceFieldsOf<Stop extends object>(input: TirSemanticVerifierInput, boundary: TirSourceBoundary, admit: TirReadyReadAdmission<Stop>) {
  const body = boundary.original;
  const bodyOf = (id: BodyId) => boundary.bodies.get(id) ?? null;
  let stopped: Stop | null = null;
  let missing = false;
  let reader: CheckedSourceObjectFields | null = null;
  const work = (work: number, records: number): boolean => {
    stopped ??= admit({ kind: "source-field-proof", work, records });
    return stopped === null;
  };
  const read = (reference: SourceNodeRef) => {
    if (reference.kind === "item") stopped ??= admit({ kind: "source-declaration", definition: reference.value.owner });
    if (stopped !== null) return null;
    const node = input.nodeOf(reference);
    if (node === null || node.id !== reference.value.node) { missing = true; return null; }
    return node;
  };
  const item = (definition: DefId) => {
    stopped ??= admit({ kind: "source-declaration", definition });
    if (stopped !== null) return null;
    const reference = input.declarationSourceOf(definition);
    if (reference?.kind !== "item" || reference.value.owner !== definition) { missing = true; return null; }
    const node = input.nodeOf(reference);
    if (node === null || node.id !== reference.value.node) { missing = true; return null; }
    return node;
  };
  const fields = (): CheckedSourceObjectFields | null => {
    missing = false;
    if (body === undefined) return null;
    if (reader === null) {
      if (!work(1, 3)) return null;
      reader = checkedSourceObjectFieldsOf(body, { bodyOf, nodeOf: read, itemOf: item, bindingOf: input.bindingOf,
        typeOf: type => input.types.terms[type], admit: work });
    }
    return reader;
  };
  const referenceArgument = (request: ReferenceArgumentRequest) => body === undefined ? null
    : checkedReferenceArgumentViewOf({ ...request, body }, { bodyOf, nodeOf: read, itemOf: item, bindingOf: input.bindingOf,
      typeOf: type => input.types.terms[type], admit: work });
  const staticField = (node: NodeId) => body === undefined ? null
    : checkedClassStaticFieldOf({ body: body.body, node }, { bodyOf, nodeOf: read, itemOf: item, bindingOf: input.bindingOf,
      typeOf: type => input.types.terms[type], admit: work });
  const classView = (node: HirNode) => body === undefined ? null
    : checkedCatchClassViewOf(body, node, { nodeOf: read, itemOf: item, bindingOf: input.bindingOf,
      typeOf: type => input.types.terms[type], admit: work });
  const optionalReturn = (value: HirNode, annotation: ItemNodeRef, from: TyId, to: TyId) => body === undefined ? null
    : checkedOptionalReferenceReturnOf(body, value, annotation, from, to, {
      bodyOf, nodeOf: read, itemOf: item, bindingOf: input.bindingOf,
      typeOf: type => input.types.terms[type], admit: work,
    });
  return { field: (access: PropertyAccessExpression<CheckedPhase>) => fields()?.field(access) ?? null,
    presence: (operand: HirNode, access: "read" | "write") => fields()?.presence(operand, access) ?? null,
    staticField, classView, optionalReturn, referenceArgument, work, stop: () => stopped, missing: () => missing };
}

function sameReferenceView<Stop extends object>(actual: ReferenceArgumentView, selected: ReferenceArgumentView,
  admit: TirReadyReadAdmission<Stop>): boolean | Stop {
  const header = admit({ kind: "row" });
  if (header !== null) return header;
  if (actual.caller !== selected.caller || actual.formal !== selected.formal || actual.fields.length !== selected.fields.length) return false;
  for (let position = 0; position < actual.fields.length; position += 1) {
    const paid = admit({ kind: "row" });
    if (paid !== null) return paid;
    const left = actual.fields[position];
    const right = selected.fields[position];
    if (left === undefined || right === undefined || left.parent !== right.parent || left.caller !== right.caller || left.formal !== right.formal
      || left.callerType !== right.callerType || left.formalType !== right.formalType) return false;
  }
  return true;
}

function verifyOptionalReferenceConversion<Stop extends object>(input: TirSemanticVerifierInput, inventory: TirSourceInventory,
  node: TirNode, original: HirNode | undefined, fields: ReturnType<typeof sourceFieldsOf<Stop>>,
  admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  const right = typedValueOf(node);
  if (right?.conversion.kind !== "convert") return null;
  const operation = right.conversion.operation.decision.operation;
  if (operation.kind !== "conversion" || operation.embedding.kind !== "conversion"
    || operation.embedding.conversion !== "absence" && operation.embedding.conversion !== "union-injection") return null;
  const destination = input.types.terms[operation.to];
  if (destination?.kind !== "optional") return null;
  const payload = input.types.terms[destination.value];
  if (payload?.kind !== "shape" && payload?.kind !== "declared") return null;
  const paid = admit({ kind: "row" });
  if (paid !== null) return paid;
  const authored = original?.parent == null ? undefined : inventory.sourceNodes.get(original.parent);
  const parent = authored === undefined ? undefined : inventory.typedOfSource.get(authored);
  const source = input.types.terms[operation.from];
  const { proof, conversion } = operation.embedding;
  const step = proof.steps[0];
  const body = inventory.original?.body;
  if (right.conversion.role === "return") {
    const matched = original !== undefined && authored?.kind === "ReturnStatement" && authored.expression === original
      && parent?.kind === "ReturnStatement" && parent.expression === node && body !== undefined
      && operation.embedding.check.kind === "none" && proof.conclusion === 0 && proof.steps.length === 1
      && step?.rule === conversion && step.premises.length === 0 && step.from.path.length === 0 && step.to.path.length === 0
      && sameSourceReference(step.from.root, { kind: "body", value: { body, node: node.id } })
      && (conversion === "absence" ? source?.kind === "intrinsic" && source.intrinsic === "absence" : operation.from === destination.value);
    const target = step?.to.root;
    const witness = matched && target?.kind === "item" ? fields.optionalReturn(original, target.value, operation.from, operation.to) : null;
    const stopped = fields.stop();
    if (stopped !== null) return stopped;
    if (witness?.storage !== operation.to || witness.present !== destination.value)
      emit("operation-type", node, "an optional reference return must retain the actual checked operand and result annotation");
    return null;
  }
  const target = authored?.kind === "BinaryExpression" && authored.right === original
    ? unparenthesizedExpression<CheckedPhase>(authored.left) : null;
  const witness = target === null ? null : fields.presence(target, "write");
  const stopped = fields.stop();
  if (stopped !== null) return stopped;
  if (parent?.kind !== "BinaryExpression" || parent.tsonic.role !== "assignment" || parent.right !== node || parent.id !== authored?.id
    || target === null || body === undefined || witness?.storage !== operation.to || witness.present !== destination.value
    || parent.tsonic.storage !== witness.storage
    || conversion !== "absence" || source?.kind !== "intrinsic" || source.intrinsic !== "absence" || right.conversion.role !== "assignment"
    || operation.embedding.check.kind !== "none" || proof.conclusion !== 0 || proof.steps.length !== 1
    || step?.rule !== "absence" || step.premises.length !== 0 || step.from.path.length !== 0 || step.to.path.length !== 0
    || !sameSourceReference(step.from.root, { kind: "body", value: { body, node: node.id } })
    || !sameSourceReference(step.to.root, { kind: "body", value: { body, node: target.id } }))
    emit("operation-type", node, "an absence write to an optional reference requires its actual checked destination and qualified conversion");
  return null;
}

function checkedComparisonPayload<Stop extends object>(input: TirSemanticVerifierInput, node: TirNode, original: HirNode | undefined,
  fields: ReturnType<typeof sourceFieldsOf<Stop>>): TyId | null {
  if (node.kind !== "BinaryExpression" || node.tsonic.role !== "comparison" || node.tsonic.operation.kind !== "decided"
    || original?.kind !== "BinaryExpression" || original.tsonic.role !== "comparison") return null;
  const { operands, operation } = node.tsonic.operation.decision.decision;
  if (operation.kind !== "absence-test" || operands.length !== 2) return null;
  const [leftType, rightType] = operands;
  if (leftType === undefined || rightType === undefined) return null;
  const left = input.types.terms[leftType];
  const right = input.types.terms[rightType];
  const selected = left?.kind === "optional" && right?.kind === "intrinsic" && right.intrinsic === "absence" ? 0
    : right?.kind === "optional" && left?.kind === "intrinsic" && left.intrinsic === "absence" ? 1 : null;
  if (selected === null) return null;
  const term = selected === 0 ? left : right;
  if (term?.kind !== "optional" || input.types.terms[term.value]?.kind !== "shape") return null;
  let checked = selected === 0 ? original.left : original.right;
  while (checked.kind === "ParenthesizedExpression") {
    if (!fields.work(1, 0)) return null;
    checked = checked.expression;
  }
  if (checked.kind !== "PropertyAccessExpression" && checked.kind !== "Identifier" || checked.tsonic.role !== "value"
    || checked.kind === "Identifier" && checked.tsonic.resolution.kind !== "local") return null;
  const proof = fields.presence(checked, "read");
  return proof != null && proof.storage === operands[selected] && proof.present === term.value ? proof.present : null;
}

function nativeIndexCarrier(input: TirSemanticVerifierInput, selected: IndexDecision) {
  const storage = input.types.terms[selected.receiver];
  const nativeKey = input.types.terms[selected.key];
  const holding = nativeCarrierHoldingOf(input.selectedNativeFacts.carrierHolding, selected.carrier);
  return nativeKey?.kind === "primitive" && isNativeIntegerPrimitive(nativeKey.primitive)
    && (storage?.kind === "array" || storage?.kind === "fixed-array") && selected.carrier === storage.kind
    && holding !== null && holding === selected.holding
    && selected.failure === (storage.kind === "array" ? input.selectedNativeFacts.arrayIndexFailure : input.selectedNativeFacts.fixedArrayIndexFailure)
    ? storage : null;
}

function verifyIndex(input: TirSemanticVerifierInput, node: ElementAccessExpression<TypedPhase>, original: HirNode | undefined,
  emit: TirOccurrenceEmit): void {
  const value = node.tsonic;
  if (!("index" in value)) return;
  const selected = value.index;
  const receiver = typedValueOf(node.expression);
  const key = typedValueOf(node.argumentExpression);
  const storage = nativeIndexCarrier(input, selected);
  if (original?.kind !== "ElementAccessExpression" || original.questionDotToken !== null || node.questionDotToken !== null
    || receiver?.convertedType !== selected.receiver || key?.convertedType !== selected.key || storage === null) {
    emit("access-location", node, "an indexed place must retain its actual receiver, holding, native index operand and bounds failure");
    return;
  }
  if (value.role === "value") {
    const read = original.tsonic.role === "value" ? original.tsonic.value.views.read : null;
    if (read?.kind !== "available" || value.type !== selected.read
      || selected.read !== storage.element || selected.write !== null || selected.writeCheck !== null)
      emit("access-location", node, "an indexed read must retain the actual selected element and no write");
  } else {
    const checked = checkedMemberStorageOf(original);
    const reachedRead = checked?.read == null ? null : storage.element;
    if (checked === null || (storage.kind === "array" && storage.readonly) || selected.write !== storage.element
      || selected.writeCheck !== input.selectedNativeFacts.destinationCheck
      || value.access.storage !== selected.write || selected.read !== reachedRead
      || (value.access.kind === "write" ? reachedRead !== null
        : reachedRead === null || value.access.read !== reachedRead || value.access.narrowing !== null || value.access.evidenceIndex !== null))
      emit("access-location", node, "an indexed write must retain its actual checked write and only its reached read");
  }
}

function verifyIterationIndex<Stop extends object>(input: TirSemanticVerifierInput,
  node: ForInStatement<TypedPhase> | ForOfStatement<TypedPhase>, original: HirNode | undefined, body: TirBody,
  admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  const reached = admit({ kind: "row" });
  if (reached !== null) return reached;
  const plan = node.tsonic;
  if (plan.role === "iterator") return verifyIterator(input, node, original, body, plan, admit, emit);
  const checked = original?.kind === "ForOfStatement" ? original.tsonic.iteration : null;
  if (plan.role === "protocol") {
    if (checked?.kind === "available" && checked.value.mechanism.kind === "array-like-index")
      emit("protocol-total", node, "an indexed for-of cannot substitute a protocol for its actual selected mechanism");
    if (checked?.kind === "available" && checked.value.mechanism.kind === "synchronous-iterator-protocol"
      && checked.value.mechanism.execution.kind === "selected")
      emit("protocol-total", node, "a selected iterator must retain its exact call and result roles");
    return null;
  }
  const native = input.selectedNativeFacts;
  const work = native.arrayExtents.length + native.carrierHolding.length + 11;
  for (let position = 0; position < work; position += 1) {
    const paid = admit({ kind: "row" });
    if (paid !== null) return paid;
  }
  const originalValue = checked?.kind === "available" ? checked.value : null;
  const mechanism = originalValue?.mechanism;
  const { index, storage, conversion } = plan;
  const carrier = nativeIndexCarrier(input, index);
  const cursor = input.types.terms[index.key];
  if (node.kind !== "ForOfStatement" || node.awaitModifier !== null || original?.kind !== "ForOfStatement" || original.awaitModifier !== null
    || originalValue?.subject !== node.expression.id || mechanism?.kind !== "array-like-index"
    || originalValue.iterable !== index.receiver || mechanism.source !== index.receiver
    || typedValueOf(node.expression)?.convertedType !== index.receiver
    || carrier === null || index.read !== carrier.element || index.read !== originalValue.element
    || index.read !== mechanism.indexedElement || index.write !== null || index.writeCheck !== null
    || cursor?.kind !== "primitive" || cursor.primitive !== nativeArrayExtentOf(native.arrayExtents, carrier.kind)
    || !hasIterationBinding(node, body, storage) && !hasIndexedTupleBinding(node, original, storage, index.read)) {
    emit("protocol-total", node, "an indexed for-of must retain its actual receiver, native extent, element and binding");
    return null;
  }
  for (let position = 0; position < 14; position += 1) {
    const paid = admit({ kind: "row" });
    if (paid !== null) return paid;
  }
  const advance = plan.advance;
  const step = advance.decision;
  const operation = step.operation;
  const operands = step.operands;
  if (advance.permissionScope !== null || operation.kind !== "native-operator" || operation.operator !== "+"
    || operation.carrier !== cursor.primitive || step.execution.kind !== "pure" || step.result !== index.key
    || operands.length !== 2 || operands[0] !== index.key || operands[1] !== index.key)
    emit("protocol-total", node, "an indexed for-of must advance its own selected native cursor");
  if (!matchesIterationFit(conversion, index.read, storage, body))
    emit("protocol-total", node, "an indexed for-of must convert its actual element into its selected binding");
  return null;
}

function hasIndexedTupleBinding(node: ForOfStatement<TypedPhase>, original: ForOfStatement<CheckedPhase>,
  storage: TyId, element: TyId): boolean {
  const list = node.initializer;
  const authored = original.initializer;
  if (storage !== element || list.kind !== "VariableDeclarationList" || authored.kind !== "VariableDeclarationList"
    || list.id !== authored.id || list.declarations.nodes.length !== 1 || authored.declarations.nodes.length !== 1) return false;
  const candidate = list.declarations.nodes[0];
  const source = authored.declarations.nodes[0];
  return candidate !== undefined && source !== undefined && candidate.parent === list.id && source.parent === authored.id
    && candidate.id === source.id && candidate.initializer === null && source.initializer === null
    && "role" in candidate.tsonic && !("declaration" in source.tsonic)
    && candidate.name.kind === "ArrayBindingPattern" && source.name.kind === "ArrayBindingPattern"
    && candidate.name.id === source.name.id && candidate.name.tsonic.storage === storage;
}

function verifyExtent(input: TirSemanticVerifierInput, node: PropertyAccessExpression<TypedPhase> | ElementAccessExpression<TypedPhase>,
  original: HirNode | undefined, emit: TirOccurrenceEmit): void {
  const value = node.tsonic;
  const checked = original?.kind === "PropertyAccessExpression"
    && (original.tsonic.role === "array-extent" || original.tsonic.role === "string-extent") ? original.tsonic : null;
  const role = value.role;
  const operation = (role === "array-extent" || role === "string-extent") && value.operation.kind === "decided" ? value.operation.decision : null;
  const selected = operation?.decision.operation;
  const operand = operation?.decision.operands[0];
  const carrier = operand === undefined ? undefined : input.types.terms[operand];
  const result = operation === null ? undefined : input.types.terms[operation.decision.result];
  const fail = () => emit("access-location", node, role === "string-extent" || checked?.role === "string-extent"
    ? "a string extent must retain its checked declaration, actual receiver and selected native result"
    : "an array extent must retain its checked declaration, actual receiver and selected native result");
  if ((role !== "array-extent" && role !== "string-extent") || node.kind !== "PropertyAccessExpression" || node.questionDotToken !== null
    || checked?.role !== role || selected?.kind !== role || operation === null
    || operation.permissionScope !== null || operation.decision.execution.kind !== "pure" || operation.decision.operands.length !== 1
    || checked.selectedMember.owner !== selected.declaration.owner || checked.selectedMember.node !== selected.declaration.node
    || typedValueOf(node.expression)?.convertedType !== operand || value.type !== operation.decision.result || result?.kind !== "primitive")
    return fail();
  if (selected.kind === "array-extent") {
    if ((carrier?.kind !== "array" && carrier?.kind !== "fixed-array")
      || result.primitive !== nativeArrayExtentOf(input.selectedNativeFacts.arrayExtents, carrier.kind)
      || selected.holding !== nativeCarrierHoldingOf(input.selectedNativeFacts.carrierHolding, carrier.kind)) fail();
  } else if (carrier?.kind !== "string" && (carrier?.kind !== "literal" || carrier.value.kind !== "string")
    || result.primitive !== input.selectedNativeFacts.stringExtent?.result) fail();
}

const validRange = (start: number, length: number): boolean =>
  Number.isSafeInteger(start) && !Object.is(start, -0) && start >= 0 &&
  Number.isSafeInteger(length) && !Object.is(length, -0) && length >= 0 && Number.isSafeInteger(start + length);

interface TirSourceBoundary {
  readonly original: HirBody | undefined;
  readonly bodies: Pick<ReadonlyMap<BodyId, HirBody>, "get">;
  readonly nestedRoots: ReadonlySet<NodeId>;
  readonly headers: readonly (ParameterDeclaration<CheckedPhase> | null)[];
}

interface IndexedTypeViolation {
  readonly ordinal: number;
  readonly rule: TypeRule;
}

interface MappedTypeViolation extends IndexedTypeViolation {
  readonly target: TirRule;
  readonly node: TirOccurrenceSite | null;
}

const indexTypeViolation = (
  index: Map<number, IndexedTypeViolation[]>, position: number, violation: IndexedTypeViolation,
): void => {
  const findings = index.get(position);
  if (findings === undefined) index.set(position, [violation]);
  else findings.push(violation);
};

const readSourceBoundary = (body: BodyId, source: HirModule, nodeOf: TirVerifierInput["nodeOf"]): TirSourceBoundary => {
  const sourceBodies = new Map<BodyId, HirBody>();
  for (const candidate of source.bodies) if (candidate !== undefined) sourceBodies.set(candidate.body, candidate);
  return sourceBoundary(sourceBodies.get(body), sourceBodies, nodeOf);
};

function sourceBoundary(original: HirBody | undefined, bodies: TirSourceBoundary["bodies"],
  nodeOf: TirSemanticVerifierInput["nodeOf"]): TirSourceBoundary {
  const nestedRoots = new Set<NodeId>();
  if (original !== undefined) for (const nested of original.nestedBodies) {
    const candidate = bodies.get(nested);
    if (candidate !== undefined) nestedRoots.add(candidate.root.id);
  }
  const headers: (ParameterDeclaration<CheckedPhase> | null)[] = [];
  if (original !== undefined) for (const parameter of original.params) {
    const local = original.locals[parameter.local];
    const header = local === undefined ? null : nodeOf(local.declaration);
    if (header?.kind !== "Parameter" || local?.declaration.kind !== "item"
      || local.declaration.value.owner !== parameter.declaration || header.id !== local.declaration.value.node
      || header.tsonic.parent !== original.owner) {
      headers.push(null);
      continue;
    }
    headers.push(header);
    if (header.initializer !== null) nestedRoots.add(header.initializer.id);
  }
  return { original, bodies, nestedRoots, headers };
}

function* chapterRoots(module: TirModule): Generator<TirChapterSyntax> {
  const tree = module.tree;
  yield tree.kind === "checked-root" ? { kind: "checked", node: tree.root } : { kind: "module-root", node: tree.root };
}

function sameChapterFields(subject: TirTypedSyntax, checked: HirNode): boolean {
  switch (subject.kind) {
    case "ordinary": return sameSyntaxFields(subject.node, checked)
      && (subject.node.kind !== "BindingElement" || checked.kind === "BindingElement"
        && (subject.node.initializer.kind === "none") === (checked.initializer === null));
    case "module-root": return checked.kind === "SourceFile"
      && sameVector(subject.node.flags, checked.flags, Object.is)
      && sameSourceFileHeader<TypedPhase, CheckedPhase>(subject.node, checked)
      && sameTextRange1(subject.node.statements.loc, checked.statements.loc);
    case "ready-callable": return checked.kind === "FunctionDeclaration" && checked.body !== null
      && sameVector(subject.node.flags, checked.flags, Object.is)
      && sameTextRange1(subject.node.parameters.loc, checked.parameters.loc)
      && (subject.node.name === null) === (checked.name === null)
      && (subject.node.modifiers === null) === (checked.modifiers === null)
      && (subject.node.asteriskToken === null) === (checked.asteriskToken === null)
      && (subject.node.typeParameters === null) === (checked.typeParameters === null)
      && (subject.node.type === null) === (checked.type === null)
      && (subject.node.fullSignature === null) === (checked.fullSignature === null);
    case "formal": return checked.kind === "Parameter"
      && (subject.node.initializer.kind === "none") === (checked.initializer === null)
      && sameSyntaxFields(subject.node, checked);
  }
}

function chapterNodes(module: TirModule, emit: TirOccurrenceEmit): ReadonlyMap<NodeId, TirSyntaxOccurrence> {
  const typed = new Map<NodeId, TirSyntaxOccurrence>();
  for (const subject of indexChapterSyntax(chapterRoots(module), chapterSyntaxSlots, () => true)) {
    if (subject.kind === "checked") continue;
    const node = subject.node;
    const previous = typed.get(node.id);
    if (previous !== undefined && previous !== node) emit("module-node-identity", node, "chapter has conflicting authored occurrences");
    else typed.set(node.id, node);
  }
  return typed;
}

function verifyChapterRoles<Stop extends object>(
  input: TirVerifierInput, module: TirModule, admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit,
): Stop | null {
  const original = input.source.tree;
  const rootRead = admit({ kind: "row" });
  if (rootRead !== null) return rootRead;
  const tree = module.tree;
  const moduleInstance: BodyInstance = { body: original.tsonic.body, bindings: { kind: "parametric" } };
  const moduleIdentity = admit({ kind: "artifact", instance: moduleInstance });
  if (moduleIdentity !== null) return moduleIdentity;
  const moduleBody = input.bodyOf(moduleInstance);
  if (tree.kind === "checked-root") {
    if (tree.root !== original || moduleBody !== null)
      emit("module-node-identity", tree.root, "checked module root must be the actual authored root with no required module body");
    return null;
  }
  const root = tree.root;
  if (moduleBody === null || moduleBody.root !== root || moduleBody.owner !== original.tsonic.definition
    || root.id !== original.id || root.tsonic.module !== module.module || root.tsonic.template?.body !== moduleInstance.body) {
    emit("module-node-identity", root, "ready module root must share the independently required module template");
  }
  const statements = root.statements.nodes;
  const authored = original.statements.nodes;
  if (statements.length !== authored.length || !sameChapterFields({ kind: "module-root", node: root }, original))
    emit("kind-children-shape", root, "ready module retains the actual authored header and ordered statement slots");
  for (let position = 0; position < statements.length; position += 1) {
    const row = admit({ kind: "row" });
    if (row !== null) return row;
    const statement = statements[position];
    const actual = authored[position];
    if (statement === undefined || actual === undefined || statement.node.id !== actual.id || statement.node.kind !== actual.kind) {
      emit("authored-node-ids-preserved", root, "chapter statement slot differs from the actual authored position");
      continue;
    }
    if (statement.kind === "checked-declaration" && !Object.is(statement.node, actual)) {
      emit("module-node-identity", statement.node, "checked declaration slot does not retain its actual authored occurrence");
    }
    if (statement.kind === "ready-statement" && statement.node.kind === "InterfaceDeclaration") {
      const stop = verifyInterfaceInstance(input, statement.node, actual, admit, emit);
      if (stop !== null) return stop;
    }
    if (statement.kind === "ready-statement" && statement.node.kind === "ClassDeclaration") {
      const stop = verifyClassDeclaration(input, statement.node, actual, moduleInstance.bindings, admit, emit);
      if (stop !== null) return stop;
    }
    if (actual.kind !== "FunctionDeclaration") {
      if (statement.kind === "ready-callable") emit("nested-template-identity", statement.node, "ready callable slot requires its actual authored function");
      continue;
    }
    const template = actual.tsonic.body;
    if (template === null) {
      if (statement.kind === "ready-callable") emit("nested-template-identity", statement.node, "bodyless declarations do not publish executable roles");
      continue;
    }
    const instance: BodyInstance = { body: template, bindings: { kind: "parametric" } };
    const identity = admit({ kind: "artifact", instance });
    if (identity !== null) return identity;
    const selected = input.bodyOf(instance);
    if (statement.kind === "ready-callable") {
      const callable = statement.node;
      let shared = selected !== null && selected.root === callable.body && selected.owner === actual.tsonic.definition
        && callable.tsonic.definition === actual.tsonic.definition && callable.tsonic.template?.body === template
        && selected.params.length === callable.parameters.nodes.length;
      if (selected !== null && shared) for (let index = 0; index < selected.params.length; index += 1) {
        const formal = admit({ kind: "row" });
        if (formal !== null) return formal;
        const parameter = selected.params[index];
        if (parameter === undefined || parameter !== callable.parameters.nodes[index]) { shared = false; break; }
      }
      if (!shared) {
        emit("nested-template-identity", callable, "ready callable must retain its independently required body and each actual formal pointer");
      }
    } else if (selected !== null || statement.kind !== "checked-declaration") {
      emit("nested-template-identity", statement.node, "an unopened callable role cannot replace its independently required body");
    }
  }
  return null;
}

export const verifySourcePreservation = (
  body: TirBody, source: HirModule, module: TirModule, boundary: TirSourceBoundary, emit: TirOccurrenceEmit,
): TirSourceInventory => {
  const sourceNodes = new Map<NodeId, HirNode>();
  const typedNodes = chapterNodes(module, emit);
  for (const node of indexSyntaxTree<CheckedPhase>(source.tree)) {
    sourceNodes.set(node.id, node);
  }
  return verifySourcePairing(body, source.module, sourceNodes, boundary, { module, typedNodes }, emit);
};

function verifySourcePairing(
  body: TirBody, module: HirModule["module"], sourceNodes: TirSourceInventory["sourceNodes"], boundary: TirSourceBoundary,
  chapter: { readonly module: TirModule; readonly typedNodes: ReadonlyMap<NodeId, TirSyntaxOccurrence> } | null,
  emit: TirOccurrenceEmit,
): TirSourceInventory {
  const { original, nestedRoots, headers } = boundary;
  const typedNodes = chapter?.typedNodes ?? null;
  const canonical = body.bindings.kind === "parametric" && chapter?.module.tree.kind === "ready-root" ? typedNodes : null;
  const ownNodes: TirSyntaxOccurrence[] = [];
  function* selectedRoots(): Generator<TirChapterSyntax> {
    yield tirBodySyntaxOf(body.root);
    for (const node of body.params) yield { kind: "formal", node };
  }
  for (const subject of indexChapterSyntax(selectedRoots(), chapterSyntaxSlots, () => true)) {
    if (subject.kind !== "checked") ownNodes.push(subject.node);
  }
  const bodyNodes = new Set(original === undefined ? [] : walkSyntaxTree<CheckedPhase>(original.root, []).map((node: HirNode) => node.id));
  for (const header of headers) if (header !== null)
    for (const node of walkSyntaxTree<CheckedPhase>(header, [])) bodyNodes.add(node.id);
  if (original === undefined || original.owner !== body.owner) {
    emit("body-owner", null, "body identity and owner do not retain the actual original body");
  }
  if (chapter !== null && chapter.module.module !== module || body.root.origin.module !== module ||
    canonical !== null && !isLayoutOperandBody(body.body) && canonical.get(body.root.id) !== body.root) {
    emit("module-node-identity", body.root, "body does not retain its module identity and canonical parametric subtree");
  }
  interface TransferScope { readonly breakTo: NodeId | null; readonly continueTo: NodeId | null }
  const paired: { subject: TirChapterSyntax; original: HirNode; transfers: TransferScope | undefined }[] = original === undefined
    ? [] : [{ subject: tirBodySyntaxOf(body.root), original: original.root, transfers: { breakTo: null, continueTo: null } }];
  for (const [index, parameter] of body.params.entries()) {
    const checked = headers[index];
    if (checked === undefined || checked === null)
      emit("parameter-order", parameter, "selected header has no actual checked parameter item and owning callable association");
    else paired.push({ subject: { kind: "formal", node: parameter }, original: checked, transfers: undefined });
    if (canonical !== null && canonical.get(parameter.id) !== parameter)
      emit("module-node-identity", parameter, "selected parameter is not the canonical header occurrence of its callable");
  }
  const sourceOfTyped = new Map<TirSyntaxOccurrence, HirNode>();
  const typedOfSource = new Map<HirNode, TirSyntaxOccurrence>();
  for (let pair = paired.pop(); pair !== undefined; pair = paired.pop()) {
    const subject = pair.subject;
    const checked = pair.original;
    if (subject.kind === "checked") {
      if (!Object.is(subject.node, checked)) emit("module-node-identity", subject.node, "checked chapter role does not retain its actual authored pointer");
      continue;
    }
    const node = subject.node;
    const previousSource = sourceOfTyped.get(node);
    if (previousSource !== undefined) {
      if (previousSource !== checked) emit("authored-node-ids-preserved", node, "typed node identity differs from the actual authored node at this position");
      continue;
    }
    sourceOfTyped.set(node, checked);
    const previousTyped = typedOfSource.get(checked);
    if (previousTyped !== undefined) emit("no-inserted-nodes", node, "typed syntax duplicates an actual authored arena node");
    else typedOfSource.set(checked, node);
    if (!Object.is(node.id, checked.id)) emit("authored-node-ids-preserved", node, "typed node identity differs from the actual authored node at this position");
    if (!sourceNodes.has(node.id)) emit("no-inserted-nodes", node, "typed syntax includes a node not present in the actual source arena");
    const children = Array.from(chapterSyntaxSlots(subject), readChapterSyntaxSlot).filter(child => child !== null);
    const originals = childrenOfSyntax<CheckedPhase>(checked);
    if (!sameChapterFields(subject, checked) || children.length !== originals.length) {
      emit("kind-children-shape", node, "typed syntax does not retain the authored kind, fields and child presence");
    }
    if (subject.kind === "ordinary" && pair.transfers !== undefined && (node.kind === "BreakStatement" || node.kind === "ContinueStatement")
      && checked.kind === node.kind && checked.label === null && node.label === null) {
      const target = node.tsonic.target;
      const expected = node.kind === "BreakStatement" ? pair.transfers.breakTo : pair.transfers.continueTo;
      if (target.body !== body.body || target.node !== expected)
        emit("node-reference", node, "unlabelled transfer does not target its actual enclosing control in this execution");
    }
    if (pair.transfers !== undefined && (node.kind === "LabeledStatement" || node.kind === "BreakStatement" || node.kind === "ContinueStatement")
      && (checked.kind === "LabeledStatement" || checked.kind === "BreakStatement" || checked.kind === "ContinueStatement")
      && node.kind === checked.kind && checked.label !== null && node.label !== null) {
      const sourceName = checked.label.tsonic;
      const typedName = node.label.tsonic;
      const expected = sourceName.role === "label" ? sourceName.target : null;
      const declaration = expected === null ? undefined : sourceNodes.get(expected.node);
      const target = node.tsonic.target;
      if (expected === null || expected.body !== body.body || declaration?.kind !== "LabeledStatement"
        || declaration.label.text !== checked.label.text || node.kind === "LabeledStatement" && expected.node !== checked.id
        || target.body !== expected.body || target.node !== expected.node
        || typedName.role !== "label" || typedName.target.body !== expected.body || typedName.target.node !== expected.node)
        emit("node-reference", node, "labelled control does not retain the actual qualified checked label binding");
    }
    if (!Object.is(node.parent, checked.parent)) emit("parent-reference", node, "typed node parent differs from the real authored parent");
    let sameDerivation = node.origin.derived.length === checked.origin.derived.length;
    for (let position = 0; position < node.origin.derived.length; position++) {
      const derivation = node.origin.derived[position];
      const other = checked.origin.derived[position];
      if (derivation === undefined || other === undefined || derivation.kind !== other.kind ||
        derivation.kind === "lowering" && (other.kind !== "lowering" || derivation.pass !== other.pass) ||
        derivation.kind === "expansion" && (other.kind !== "expansion" || derivation.expansion !== other.expansion)) sameDerivation = false;
    }
    if (!validRange(node.origin.start, node.origin.length) || node.origin.module !== checked.origin.module ||
      node.origin.start !== checked.origin.start || node.origin.length !== checked.origin.length ||
      !validRange(node.loc.pos, node.loc.end - node.loc.pos) || node.loc.pos !== checked.loc.pos || node.loc.end !== checked.loc.end || !sameDerivation) {
      emit("origin-range", node, "typed origin or lexical range does not retain the actual source interval");
    }
    for (let position = children.length - 1; position >= 0; position--) {
      const child = children[position];
      const sourceChild = originals[position];
      if (child !== undefined && sourceChild !== undefined) {
        let transfers = nestedRoots.has(sourceChild.id) ? undefined : pair.transfers;
        if (transfers !== undefined) {
          if ((checked.kind === "WhileStatement" || checked.kind === "DoStatement" || checked.kind === "ForStatement"
            || checked.kind === "ForInStatement" || checked.kind === "ForOfStatement") && sourceChild === checked.statement)
            transfers = { breakTo: checked.id, continueTo: checked.id };
          else if (checked.kind === "SwitchStatement" && sourceChild === checked.caseBlock)
            transfers = { breakTo: checked.id, continueTo: transfers.continueTo };
        }
        paired.push({ subject: child, original: sourceChild, transfers });
      }
      else if (child !== undefined) emit("no-inserted-nodes", child.node, "typed syntax adds an authored child position");
    }
  }
  if (original !== undefined && body.root.id !== original.root.id) {
    emit("node-in-body-range", body.root, "typed body root does not retain the actual original body subtree");
  }
  if (original !== undefined) for (const node of ownNodes) if (!bodyNodes.has(node.id)) {
    emit("node-in-body-range", node, "typed syntax contains a real or invented node outside its actual original body subtree");
  }
  return { original, sourceNodes, typedNodes, typedOfSource, ownNodes, nestedRoots };
}

export const verifyBodyRecords = (body: TirBody, original: HirBody | undefined, emit: TirOccurrenceEmit): void => {
  for (const [position, local] of body.locals.entries()) {
    if (!Object.is(local.id, position)) {
      emit("local-dense", null, "local records are not dense in their actual body order");
      continue;
    }
    const checked = original?.locals[position];
    if (checked !== undefined && (!Object.is(local.id, checked.id) || local.name !== checked.name || local.role !== checked.role ||
      local.mutable !== checked.mutable || !sameSourceReference(local.declaration, checked.declaration))) {
      emit("binding-storage", null, "local storage is not associated with its real original binding");
    }
    if (local.capturedFrom !== null && local.capturedFrom.body === body.body ||
      local.role === "capture" && local.capturedFrom === null ||
      checked !== undefined && !sameLocalReference(local.capturedFrom, checked.capturedFrom)) {
      emit("capture-qualified", null, "captured local does not retain its actual qualified outer binding");
    }
  }
  if (original !== undefined && body.locals.length !== original.locals.length) {
    emit("binding-storage", null, "local inventory does not retain the actual source binding inventory");
  }
  let parameterOrder = original === undefined || body.params.length === original.params.length;
  for (const [position, parameter] of body.params.entries()) {
    const selected = parameter.tsonic;
    const checked = original?.params[position];
    if (checked !== undefined && !sameParameterSelection(selected, checked, body.body)) parameterOrder = false;
    const local = selected.local === null ? undefined : body.locals[selected.local.local];
    if (local === undefined || local.role !== "parameter" || !Object.is(local.storage, selected.storage)) {
      emit("local-storage", null, "parameter storage does not retain its real local slot");
    }
    if (selected.role === "this" && position !== 0 || selected.role === "rest" && position !== body.params.length - 1) parameterOrder = false;
  }
  if (!parameterOrder) emit("parameter-order", null, "parameter records do not retain the actual declared formal order");
  let stable = original === undefined || body.captures.length === original.captures.length && body.nestedBodies.length === original.nestedBodies.length;
  for (const [position, capture] of body.captures.entries()) {
    const checked = original?.captures[position];
    if (capture.local.body === body.body) emit("capture-qualified", null, "capture inventory does not name a real qualified outer local");
    if (original !== undefined && (checked === undefined || !sameLocalReference(capture.local, checked))) stable = false;
  }
  for (const [position, nested] of body.nestedBodies.entries()) {
    if (original !== undefined && nested !== original.nestedBodies[position]) stable = false;
  }
  if (!stable) {
    emit("stable-order", null, "capture and nested-body inventories do not retain actual source order");
  }
  // A body created by a closure states the rows of the closure's outcome at its root: the decided rows, local, order and
  // logical capture; or, while the closure rule is saved for instantiation, the saved locals in order with no capture yet.
  // A body that no closure creates has no undecided row.
  const root = body.root;
  const outcome = root.kind === "ArrowFunction" || root.kind === "FunctionExpression" ? root.tsonic.closure : null;
  const decided = outcome?.kind === "decided" ? outcome.decision.captures : null;
  const saved = outcome?.kind === "deferred" && outcome.deferred.invocation.rule === "closure" ? outcome.deferred.invocation.input.captures : null;
  const named = decided ?? saved;
  if (named === null ? body.captures.some(row => row.capture === null)
    : body.captures.some((row, position) => {
      const stated = named[position];
      return stated === undefined || !sameLocalReference(row.local, stated.local) || row.capture !== ("capture" in stated ? stated.capture : null);
    }) || body.captures.length !== named.length) emit("capture-rows-agree", null, "body capture rows do not state the outcome of the closure that creates the body");
};

const validIndex = (value: number, length: number): boolean =>
  Number.isSafeInteger(value) && !Object.is(value, -0) && value >= 0 && value < length;

export const verifyClosedReferences = (
  root: TirOccurrenceSite, structure: TirStructure, table: TypeTable, diagnostics: readonly Diagnostic[], emit: TirOccurrenceEmit,
): void => {
  const reverse = new Map<number, number[]>();
  const invalid = new Set<number>();
  const errors = new Set<number>();
  const errorOrigins = new Set<string>();
  let bodyError = false;
  for (const diagnostic of diagnostics) if (diagnostic !== undefined && diagnostic.severity === "error" && diagnostic.site.kind === "source") {
    const origin = diagnostic.site.origin;
    errorOrigins.add(encodeKey([origin.module, origin.start, origin.length]));
    if (origin.module === root.origin.module && origin.start >= root.origin.start &&
      origin.start + origin.length <= root.origin.start + root.origin.length) bodyError = true;
  }
  const offset = table.terms.length;
  const edge = (owner: number, target: number, signature = false): void => {
    if (!validIndex(target, signature ? table.signatures.length : table.terms.length)) { invalid.add(owner); return; }
    const selected = signature ? target + offset : target;
    const incoming = reverse.get(selected) ?? [];
    incoming.push(owner);
    reverse.set(selected, incoming);
  };
  for (let position = 0; position < table.terms.length; position++) {
    const term = table.terms[position];
    if (term === undefined) { invalid.add(position); continue; }
    switch (term.kind) {
      case "open": invalid.add(position); break;
      case "error": errors.add(position); break;
      case "literal": edge(position, term.base); break;
      case "union": case "intersection": for (const child of term.members) edge(position, child); break;
      case "optional": edge(position, term.value); break;
      case "array": case "fixed-array": edge(position, term.element); break;
      case "tuple": for (const child of term.elements) if (child !== undefined) edge(position, child.type); break;
      case "shape":
        for (const member of term.members) if (member !== undefined) {
          if (member.read !== null) edge(position, member.read);
          if (member.write !== null) edge(position, member.write);
        }
        for (const index of term.indexes) if (index !== undefined) {
          edge(position, index.key); edge(position, index.read);
          if (index.write !== null) edge(position, index.write);
        }
        for (const signature of term.calls) edge(position, signature, true);
        for (const signature of term.constructs) edge(position, signature, true);
        break;
      case "callable":
        for (const signature of term.calls) edge(position, signature, true);
        for (const signature of term.constructs) edge(position, signature, true);
        break;
      case "declared": case "merged-interface": case "alias-application": case "construction-reference":
        for (const child of term.arguments) edge(position, child); break;
      case "projection": edge(position, term.source); break;
      case "primitive": case "string": case "intrinsic": case "enum": case "param": case "merged-parameter": case "self": break;
    }
  }
  for (let position = 0; position < table.signatures.length; position++) {
    const signature = table.signatures[position];
    const owner = position + offset;
    if (signature === undefined) { invalid.add(owner); continue; }
    edge(owner, signature.result);
    if (signature.receiver !== null) edge(owner, signature.receiver);
    for (const parameter of signature.parameters) if (parameter !== undefined) edge(owner, parameter.type);
    for (const parameter of signature.typeParameters) if (parameter !== undefined) {
      if (parameter.constraint !== null) edge(owner, parameter.constraint);
      if (parameter.default !== null) edge(owner, parameter.default);
    }
    if (signature.composition !== null) for (const child of signature.composition.signatures) edge(owner, child, true);
  }
  const propagate = (seeds: Set<number>): void => {
    const pending = [...seeds];
    for (let selected = pending.pop(); selected !== undefined; selected = pending.pop()) {
      for (const owner of reverse.get(selected) ?? []) if (!seeds.has(owner)) { seeds.add(owner); pending.push(owner); }
    }
  };
  propagate(invalid);
  propagate(errors);
  for (const reference of structure.scalars) {
    const actual = reference.reference;
    if (actual === null || actual.prefix !== "t" && actual.prefix !== "sig") continue;
    const signature = actual.prefix === "sig";
    const id = actual.value;
    if (!validIndex(id, signature ? table.signatures.length : table.terms.length) ||
      invalid.has(signature ? id + offset : id)) {
      emit("type-closed", reference.node, "typed reference does not reach a present closed type/signature graph");
      continue;
    }
    if (errors.has(signature ? id + offset : id)) {
      const origin = reference.node?.origin ?? root.origin;
      const reported = reference.node === null ? bodyError : errorOrigins.has(encodeKey([origin.module, origin.start, origin.length]));
      if (!reported) emit("error-diagnostic", reference.node, "error type is not accompanied by an actual error diagnostic at its source origin");
    }
  }
};

const originalApplication = (node: HirNode | undefined): HirApplication | null => {
  const phase = node?.tsonic;
  return phase !== undefined && phase !== null && "application" in phase && phase.application.kind === "available"
    ? phase.application.value : null;
};

const declarationInventory = (input: TirSemanticVerifierInput): ((definition: DefId) => TirDeclarationInventory | null) => {
  const declarations = new Map<DefId, TirDeclarationInventory | null>();
  return definition => {
    const existing = declarations.get(definition);
    if (existing !== undefined) return existing;
    const actual = input.declarationOf(definition);
    const indexed = actual === null ? null
      : { declaration: actual, endpoints: declarationEndpoints(actual), overloaded: hasOverloadEndpoints(actual.endpoints) };
    declarations.set(definition, indexed);
    return indexed;
  };
};

const verifyScalarReferences = (
  structure: TirStructure, sourceNodes: Pick<ReadonlyMap<NodeId, HirNode>, "has">,
  declarationOf: (definition: DefId) => TirDeclarationInventory | null, emit: TirOccurrenceEmit,
): void => {
  for (const reference of structure.scalars) {
    const actual = reference.reference;
    if (actual?.prefix === "n" && reference.ownerType !== "NodeRef" && reference.ownerType !== "ItemNodeRef"
      && reference.ownerType !== "AppliedClassBase" &&
      (!Number.isSafeInteger(actual.value) || actual.value < 0 || Object.is(actual.value, -0) || !sourceNodes.has(actual.value))) {
      emit("node-reference", reference.node, "node identity does not name an actual node in its module arena");
    } else if (actual?.prefix === "def" && declarationOf(actual.value) === null) {
      emit("cross-owner-qualified", reference.node, "definition reference does not name an actual declaration");
    }
  }
};

const verifyTypePayload = <Stop extends object>(
  input: TirSemanticVerifierInput, target: TirBindingTarget, structure: TirStructure,
  scopesOf: (visit: TirBindingOwnerVisit<Stop>) =>
    { readonly kind: "complete"; readonly scopes: readonly BindingScope[] | null } | { readonly kind: "resource-stop"; readonly stop: Stop },
  declarationOf: (definition: DefId) => TirDeclarationInventory | null,
  emit: TirOccurrenceEmit, appendViolation: TirOccurrenceEmit, admit: TirReadyReadAdmission<Stop>,
): Stop | null => {
  const stop = target.kind === "body" ? admit({ kind: "artifact", instance: target.instance })
    : admit({ kind: "module-scope", module: target.module });
  if (stop !== null) return stop;
  const visit: TirBindingOwnerVisit<Stop> = consume => {
    for (let position = 0; position < structure.records.length; position += 1) {
      const stop = admit({ kind: "row" });
      if (stop !== null) return stop;
      const record = structure.records[position];
      if (record?.association?.kind !== "binding") continue;
      const consumed = consume(record.bindingOwner);
      if (consumed !== null) return consumed;
    }
    return null;
  };
  const supplied = scopesOf(visit);
  if (supplied.kind === "resource-stop") return supplied.stop;
  const scopes = supplied.scopes;
  if (scopes === null) emit("binding-vector-complete", null, "binding target has no actual supplied scope inventory");
  const bindingInputs: BindingVerificationInput[] = [];
  const bindingSites: (TirOccurrenceSite | null)[] = [];
  const evidence: TypeEvidence[] = [];
  const evidenceSites: (TirOccurrenceSite | null)[] = [];
  let vectorPosition = 0;
  for (const record of structure.records) {
    if (record.association?.kind === "binding") {
      const vector = record.association.value;
      const position = vectorPosition++;
      if (scopes === null) continue;
      const scope = scopes[position];
      if (scope === undefined) emit("binding-vector-complete", record.node, "actual binding vector has no corresponding supplied scope");
      else {
        if (record.bindingOwner !== null) {
          const declaration = declarationOf(record.bindingOwner);
          if (declaration === null || !sameBindingScope(scope, declaration.declaration.scope)) {
            emit("binding-vector-complete", record.node, "binding environment does not retain its genuine declaration scope");
          }
        }
        bindingInputs.push({ vector, scope });
        bindingSites.push(record.node);
      }
    } else if (record.association?.kind === "evidence") {
      evidence.push(record.association.value);
      evidenceSites.push(record.node);
    }
  }
  if (scopes !== null) for (let position = vectorPosition; position < scopes.length; position++) {
    emit("binding-vector-complete", null, "supplied binding scope has no corresponding actual vector");
  }
  const typeViolations = verifyTypes({ table: input.types, bindings: bindingInputs, evidence, nominalOf: input.nominalOf,
    nodeExists: (reference: SourceNodeRef) => input.nodeOf(reference) !== null, localExists: input.localExists });
  const bindingViolations = new Map<number, IndexedTypeViolation[]>();
  const evidenceViolations = new Map<number, IndexedTypeViolation[]>();
  const mappedViolations: MappedTypeViolation[] = [];
  for (const [ordinal, violation] of typeViolations.entries()) {
    if (violation.site.kind === "binding") {
      indexTypeViolation(bindingViolations, violation.site.vector, { ordinal, rule: violation.rule });
    } else if (violation.site.kind === "evidence") {
      indexTypeViolation(evidenceViolations, violation.site.position, { ordinal, rule: violation.rule });
    } else mappedViolations.push({ ordinal, rule: violation.rule,
      target: violation.rule === "cross-owner-qualified" ? "cross-owner-qualified" : "type-closed", node: null });
  }
  for (const [position, node] of bindingSites.entries()) {
    for (const violation of bindingViolations.get(position) ?? []) {
      mappedViolations.push({ ...violation, target: "binding-vector-complete", node });
    }
  }
  for (const [position, node] of evidenceSites.entries()) {
    for (const violation of evidenceViolations.get(position) ?? []) {
      mappedViolations.push({ ...violation, target: "evidence-reference", node });
    }
  }
  mappedViolations.sort((left, right) => left.ordinal - right.ordinal);
  for (const violation of mappedViolations) {
    appendViolation(violation.target, violation.node, `type verifier: ${violation.rule}`);
  }
  return null;
};

export const tirOperationsOf: TirOperationsOf = (input, instance) => {
  const body = input.bodyOf(instance);
  if (body === null) throw new TypeError("The operation inventory requires its actual verified typed body.");
  const boundary = readSourceBoundary(body.body, input.source, input.nodeOf);
  const roots: TirTypedSyntax[] = body.params.map(node => ({ kind: "formal", node }));
  roots.push(tirBodySyntaxOf(body.root));
  const opens = (node: TirSyntaxOccurrence): boolean => node === body.root || !boundary.nestedRoots.has(node.id);
  const visited = indexChapterSyntax(roots, function* (entry) {
    if (opens(entry.node)) yield* chapterSyntaxSlots(entry);
  }, () => true);
  function* occurrences(): Generator<TirTypedSyntax> {
    for (const entry of visited) {
      if (entry.kind !== "checked" && entry.node.kind !== "ExcludedExpression" && opens(entry.node)) yield entry;
    }
  }
  return collectTirSemantics(occurrences(), body.body).operations.map(({ value, node }) =>
    ({ operation: value, node: { body: body.body, node: node.id }, origin: node.origin }));
};

function verifyDefaultRoot<Stop extends object>(input: TirSemanticVerifierInput, subject: DefaultInitializerOwner<TypedPhase>,
  authored: Expression<CheckedPhase>, instance: BodyInstance, owner: DefId, storage: TyId,
  demand: "unopened" | "template" | "required", admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  const slot = subject.initializer;
  const unopened = slot.kind === "checked-default" && slot.root === authored;
  let exact = unopened;
  if (demand !== "unopened") {
    const identity = admit({ kind: "artifact", instance });
    if (identity !== null) return identity;
    const ready = input.bodyOf(instance);
    if (ready === null) exact = demand === "template" && unopened;
    else {
      const actual = { body: ready.body, bindings: ready.bindings };
      const returned = admit({ kind: "artifact", instance: actual });
      if (returned !== null) return returned;
      exact = ready.owner === owner && sameInstance(actual, instance) && ready.completion === storage
        && slot.kind === "ready-default" && slot.root === ready.root;
      if (exact && demand === "required") {
        const asked = admit({ kind: "artifact", instance });
        if (asked !== null) return asked;
        const entries = input.requiredEntriesOf(instance);
        const row = admit({ kind: "row" });
        if (row !== null) return row;
        exact = entries?.length === 1 && Object.is(entries[0], 0);
      }
    }
  }
  if (!exact) emit("nested-template-identity", subject, "a default must retain its actual placed root and independently authorized execution");
  return null;
}

function verifyPlacedDefaults<Stop extends object>(input: TirSemanticVerifierInput, body: TirBody, boundary: TirSourceBoundary,
  admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  let minimum: number | undefined;
  let ordinal = 0;
  for (let position = 0; position < body.params.length; position += 1) {
    const row = admit({ kind: "row" });
    if (row !== null) return row;
    const parameter = body.params[position];
    const authored = boundary.headers[position];
    if (parameter?.tsonic.receiverField !== undefined && (body.classReceiver === undefined
      || input.types.signatures[body.signature]?.kind !== "construct"))
      emit("parameter-order", parameter, "a receiver field belongs only to its actual constructor formal");
    if (parameter === undefined || parameter.tsonic.role === "this") continue;
    const formal = ordinal++;
    if (authored === null || authored === undefined) continue;
    const placement = authored.tsonic.initializer;
    const role = parameter.initializer;
    if (placement === null || authored.initializer === null) {
      if (role.kind !== "none" || placement !== null || authored.initializer !== null)
        emit("parameter-order", parameter, "an initializer role needs its actual authored expression and placement");
      continue;
    }
    if (parameter.tsonic.initializer !== placement || boundary.bodies.get(placement)?.root !== authored.initializer) {
      emit("nested-template-identity", parameter, "formal default must match its actual placed initializer");
      continue;
    }
    if (body.bindings.kind === "instantiated") {
      if (minimum === undefined) {
        const caller = { body: body.body, bindings: body.bindings };
        const asked = admit({ kind: "artifact", instance: caller });
        if (asked !== null) return asked;
        const entries = input.requiredEntriesOf(caller);
        const read = admit({ kind: "row" });
        if (read !== null) return read;
        minimum = entries?.at(-1) ?? -1;
      }
      if (minimum < 0) {
        emit("nested-template-identity", parameter, "a selected formal needs its independently required entry inventory");
        continue;
      }
    }
    const stop = verifyDefaultRoot(input, parameter, authored.initializer, { body: placement, bindings: body.bindings },
      parameter.tsonic.declaration, parameter.tsonic.storage,
      minimum === undefined ? "template" : minimum <= formal ? "required" : "unopened", admit, emit);
    if (stop !== null) return stop;
  }
  return null;
}

function verifyLayoutArguments<Stop extends object>(node: CallExpression<TypedPhase>, original: HirNode | undefined, body: TirBody,
  input: TirSemanticVerifierInput, sourceBodies: TirSourceBoundary["bodies"], admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit,
): Stop | null {
  const capture = original?.kind === "CallExpression" ? checkedLayoutConstructionOf(original) : null;
  const args = node.arguments;
  if (original?.kind === "CallExpression" && checkedLayoutRoleOf(original) === "field-offset") {
    if (!("kind" in args) || args.kind !== "field-offset-quote") {
      emit("kind-children-shape", node, "a field-offset quotation must retain its layout and nonexecuting checked selector");
      return null;
    }
    const stopped = admit({ kind: "row" });
    if (stopped !== null) return stopped;
    const layout = args.layout;
    const checkedLayout = original.arguments.nodes[0];
    if (checkedLayout === undefined || layout.id !== checkedLayout.id)
      emit("node-reference", node, "a field-offset layout must retain its exact checked operand occurrence");
    const selectorRead = admit({ kind: "row" });
    if (selectorRead !== null) return selectorRead;
    const selector = args.selector;
    if (selector !== original.arguments.nodes[1] || !("role" in selector.tsonic) || selector.tsonic.role !== "layout-selector" ||
      selector.tsonic.call.body !== body.body || selector.tsonic.call.node !== original.id)
      emit("node-reference", node, "a field-offset selector must retain its exact nonexecuting checked occurrence");
    return null;
  }
  if ((capture !== null) !== ("kind" in args && args.kind === "layout-quote") ||
    ("kind" in args && args.kind === "field-offset-quote"))
    emit("kind-children-shape", node, "a layout quotation belongs only to its actual checked construction");
  if (capture === null || !("kind" in args) || args.kind !== "layout-quote") return null;
  const expected = checkedLayoutGeometryOperands(capture);
  if (args.operands.length !== expected.length || expected.length !== (capture.kind === "field" ? 2 : capture.kind === "array" ? 4 : 3)) {
    emit("kind-children-shape", node, "a layout quote must retain its complete checked geometry operand inventory");
    return null;
  }
  for (let position = 0; position < expected.length; position += 1) {
    const stopped = admit({ kind: "row" });
    if (stopped !== null) return stopped;
    const checked = expected[position];
    const operand = args.operands[position];
    if (checked?.kind !== "body" || operand === undefined ||
      operand.source.body !== checked.value.body || operand.source.node !== checked.value.node) {
      emit("node-reference", node, "a layout operand must retain its exact checked source occurrence");
      continue;
    }
    const instance = { body: checked.value.body, bindings: body.bindings };
    const paid = admit({ kind: "artifact", instance });
    if (paid !== null) return paid;
    const source = sourceBodies.get(instance.body);
    const ready = input.layoutOperandOf(instance);
    if (source === undefined || source.root.id !== checked.value.node || operand.root.id !== checked.value.node ||
      input.nodeOf(checked) !== source.root ||
      ready !== operand.root)
      emit("module-node-identity", node, "a layout operand must share its exact independently required ready body root");
  }
  return null;
}

function verifyLayoutBody<Stop extends object>(input: TirSemanticVerifierInput, body: TirBody,
  admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  if (!isLayoutOperandBody(body.body)) return null;
  const instance: BodyInstance = { body: body.body, bindings: body.bindings };
  const paid = admit({ kind: "artifact", instance });
  if (paid !== null) return paid;
  if (input.layoutOperandOf(instance) !== body.root)
    emit("module-node-identity", body.root, "layout body does not retain its actual independently owned geometry root");
  return null;
}

type BodyVerificationOwner<Stop extends object> =
  | { readonly kind: "chapter"; readonly input: TirVerifierInput;
    readonly membership: (selected: TirBody, emit: TirOccurrenceEmit) => Stop | null }
  | { readonly kind: "private"; readonly input: TirPrivateVerifierInput };

function checkPrivateExecution<Stop extends object>(input: TirPrivateVerifierInput, subject: TirBody,
  admit: TirReadyReadAdmission<Stop>): TirVerificationResult<TirSite, Stop> | null {
  const entry = admit({ kind: "row" });
  if (entry !== null) return { kind: "resource-stop", stop: entry };
  const execution = input.execution;
  const row = admit({ kind: "row" });
  if (row !== null) return { kind: "resource-stop", stop: row };
  const instance = execution.instance;
  const reject = (rule: TirRule, message: string): TirVerificationResult<TirSite, Stop> =>
    ({ kind: "complete", violations: [{ rule, site: { kind: "body", body: instance.body },
      detail: [{ kind: "text", value: message }] }] });
  if (execution.body !== subject)
    return reject("body-owner", "a private subject must be the exact completed Typed producer body");
  const identity = admit({ kind: "artifact", instance });
  if (identity !== null) return { kind: "resource-stop", stop: identity };
  if (input.bodyOf(instance) !== subject)
    return reject("body-owner", "a private subject must be the exact independently prepared body for its instance");
  const readChecked = admit({ kind: "row" });
  if (readChecked !== null) return { kind: "resource-stop", stop: readChecked };
  const checked = execution.checked;
  if (instance.bindings.kind !== "instantiated" || subject.bindings !== instance.bindings || subject.body !== instance.body ||
    checked.body !== instance.body ||
    checked.owner !== subject.owner || input.source.bodyOf(instance.body) !== checked)
    return reject("body-owner", "a private execution must retain its actual instantiated Checked body and environment");
  const readRoot = admit({ kind: "row" });
  if (readRoot !== null) return { kind: "resource-stop", stop: readRoot };
  const root = checked.root;
  const rootId = root.id;
  if (root.origin.module !== input.source.module || input.source.nodeAt(rootId) !== root ||
    input.nodeOf({ kind: "body", value: { body: instance.body, node: rootId } }) !== root)
    return reject("body-owner", "a private execution must retain its qualified authored root");
  const readPlacement = admit({ kind: "row" });
  if (readPlacement !== null) return { kind: "resource-stop", stop: readPlacement };
  const { request, signature } = execution.placed;
  const signatureOwner = signature.owner;
  const signatureId = signature.id;
  if (request !== null || signature.declaration !== null || signatureOwner?.kind !== "body" || signatureOwner.value.body !== instance.body ||
    signatureOwner.value.node !== rootId || input.types.signatures[signatureId] !== signature ||
    signatureId !== subject.signature || signature.result !== subject.completion || signature.receiver !== null ||
    signature.parameters.length !== 0)
    return reject("completion-endpoint", "a private execution must retain the actual completed execution-only placement");
  const readSelection = admit({ kind: "row" });
  if (readSelection !== null) return { kind: "resource-stop", stop: readSelection };
  const selection = input.selection;
  if (selection.kind === "initializer") {
    const proof = input.immutableInitializerOf?.(selection.declaration, (work, records) =>
      admit({ kind: "source-field-proof", work, records }));
    if (proof?.kind === "resource-stop") return proof;
    return proof?.value?.body === checked.body && proof.value.root === root ? null
      : reject("body-owner", "a private initializer execution must retain its actual immutable declaration and checked body");
  }
  if (!isLayoutOperandBody(instance.body))
    return reject("body-owner", "a private geometry execution must have its actual layout operand role");
  const invalidSelection = () => reject("body-owner", "a private geometry execution must be selected by the actual checked layout call");
  const propertyRead = admit({ kind: "row" });
  if (propertyRead !== null) return { kind: "resource-stop", stop: propertyRead };
  const property = input.source.nodeAt(selection.property);
  if (property === undefined || property.id !== root.parent ||
    !(property.kind === "PropertyAssignment" && property.initializer === root ||
      property.kind === "ShorthandPropertyAssignment" && property.name === root))
    return invalidSelection();
  const descriptorRead = admit({ kind: "row" });
  if (descriptorRead !== null) return { kind: "resource-stop", stop: descriptorRead };
  const descriptor = input.source.nodeAt(selection.descriptor);
  if (descriptor?.kind !== "ObjectLiteralExpression" || descriptor.id !== property.parent)
    return invalidSelection();
  const callRead = admit({ kind: "row" });
  if (callRead !== null) return { kind: "resource-stop", stop: callRead };
  const call = selection.call;
  const phase = descriptor.tsonic;
  if (phase.role !== "layout-quote") return invalidSelection();
  const authored = phase.call;
  if (authored.node !== call.node || descriptor.parent !== call.node) return invalidSelection();
  const callIdentity = admit({ kind: "source-field-proof", work: 1 + call.body.length, records: 0 });
  if (callIdentity !== null) return { kind: "resource-stop", stop: callIdentity };
  if (authored.body !== call.body) return invalidSelection();
  const node = input.nodeOf({ kind: "body", value: call });
  if (node?.kind !== "CallExpression" || node.origin.module !== input.source.module || checkedLayoutConstructionOf(node) === null)
    return invalidSelection();
  const descriptorSlot = admit({ kind: "row" });
  if (descriptorSlot !== null) return { kind: "resource-stop", stop: descriptorSlot };
  return node.arguments.nodes[0] === descriptor ? null : invalidSelection();
}

function verifyBody<Stop extends object>(owner: BodyVerificationOwner<Stop>, body: TirBody, admit: TirReadyReadAdmission<Stop>,
): TirVerificationResult<TirSite, Stop> {
  const previous = admit({ kind: "prior" });
  if (previous !== null) return { kind: "resource-stop", stop: previous };
  if (owner.kind === "private") {
    const denied = checkPrivateExecution(owner.input, body, admit);
    if (denied !== null) return denied;
  }
  const input = owner.input;
  const violations: Violation<TirRule, TirSite>[] = [];
  const emitted = new Set<string>();
  const appendViolation: TirOccurrenceEmit = (rule, node, message) => {
    const site: TirSite = node === null ? { kind: "body", body: body.body }
      : { kind: "node", module: body.root.origin.module, node: node.id };
    violations.push({ rule, site, detail: [{ kind: "text", value: message }] });
  };
  const emit: TirOccurrenceEmit = (rule, node, message) => {
    const key = encodeKey([rule, body.body, node === null ? null : node.id, message]);
    if (!emitted.has(key)) {
      emitted.add(key);
      appendViolation(rule, node, message);
    }
  };
  const boundary = owner.kind === "chapter" ? readSourceBoundary(body.body, owner.input.source, input.nodeOf)
    : sourceBoundary(owner.input.execution.checked, { get: owner.input.source.bodyOf }, input.nodeOf);
  const structure = inspectTirStructure(body, createTirVisitPlans(), boundary.nestedRoots);
  const inventory = owner.kind === "chapter" ? verifySourcePreservation(body, owner.input.source, owner.input.module, boundary, emit)
    : verifySourcePairing(body, owner.input.source.module, { get: owner.input.source.nodeAt,
      has: node => owner.input.source.nodeAt(node) !== undefined }, boundary, null, emit);
  const fields = sourceFieldsOf(input, boundary, admit);
  if (body.bindings.kind === "instantiated") for (const node of structure.nodes) {
    if (node.kind !== "ClassDeclaration") continue;
    const stop = verifyClassDeclaration(input, node, inventory.sourceNodes.get(node.id), body.bindings, admit, emit);
    if (stop !== null) return { kind: "resource-stop", stop };
  }
  for (const node of structure.excluded)
    emit("kind-children-shape", node, "An excluded source expression cannot occupy a Typed syntax slot.");
  verifyBodylessParameters(input, structure.nodes, inventory.sourceNodes, emit);
  const classQualifier = sourceClassQualifierOf(input, admit);
  const names = verifyDeclarationNames(structure.nodes, inventory.sourceNodes, classQualifier, admit, emit);
  if (names !== null) return { kind: "resource-stop", stop: names };
  const semantics = collectTirSemantics(tirStructureSyntax(structure), body.body);
  verifyBodyRecords(body, inventory.original, emit);
  if (inventory.original !== undefined) {
    const end = verifyBodyEnd(input, inventory.original, body, admit);
    if (end === false) emit("type-closed", body.root, "a callable end must retain its checked reachability and admit its implicit completion");
    else if (end !== null) return { kind: "resource-stop", stop: end };
    const channels = verifyBodyChannels(input, inventory.original, body, admit);
    if (channels === false) emit("type-closed", body.root, "a body must retain its checked suspension mode, immediate result and execution channels");
    else if (channels !== null) return { kind: "resource-stop", stop: channels };
  }
  verifyClosedReferences(body.root, structure, input.types, input.diagnostics, emit);
  verifyQualifiedReferences(input, body, structure, emit);
  const publication = owner.kind === "chapter" ? owner.membership(body, emit) : null;
  if (publication !== null) return { kind: "resource-stop", stop: publication };
  const geometry = verifyLayoutBody(input, body, admit, emit);
  if (geometry !== null) return { kind: "resource-stop", stop: geometry };
  const defaults = verifyPlacedDefaults(input, body, boundary, admit, emit);
  if (defaults !== null) return { kind: "resource-stop", stop: defaults };
  if (owner.kind === "chapter" && inventory.typedNodes !== null)
    verifyNestedPublication(owner.input, body, semantics, inventory.original, inventory.typedNodes, inventory.ownNodes, emit);
  else {
    const nested = verifyNestedTemplates<Stop>(input, body, semantics, boundary.bodies, checked => {
      const instance: BodyInstance = { body: checked, bindings: { kind: "parametric" } };
      const selected = admit({ kind: "artifact", instance });
      if (selected !== null) return { kind: "resource-stop", stop: selected };
      const ready = input.bodyOf(instance);
      const authored = boundary.bodies.get(checked);
      return { kind: "complete", value: ready?.body === checked && ready.bindings.kind === "parametric" && authored !== undefined &&
        ready.owner === authored.owner && ready.root.id === authored.root.id ? ready : undefined };
    }, null, emit);
    if (nested !== null) return { kind: "resource-stop", stop: nested };
  }
  const ownNodeIds = verifyOwnBodyEvidence(body, inventory.original, boundary.nestedRoots, boundary.headers, emit);
  verifyControlledContexts(body, inventory.original, structure, semantics, emit);
  const bindingSlots = verifyBindingSlots(body, structure, inventory.sourceNodes, boundary.bodies,
    owner.kind === "chapter" ? owner.input.module.bodies : null, input, emit, admit);
  if (bindingSlots !== null) return { kind: "resource-stop", stop: bindingSlots };
  const declarationOf = declarationInventory(input);
  verifyScalarReferences(structure, inventory.sourceNodes, declarationOf, emit);
  const classReceiver = verifyClassReceiver(input, body, inventory.original, boundary.headers, admit, emit);
  if (classReceiver !== null) return { kind: "resource-stop", stop: classReceiver };
  const instanceRead = admit({ kind: "row" });
  if (instanceRead !== null) return { kind: "resource-stop", stop: instanceRead };
  const instance: BodyInstance = { body: body.body, bindings: body.bindings };
  const target: TirBindingTarget = { kind: "body", instance };
  const types = verifyTypePayload(input, target, structure, visit => owner.kind === "chapter"
    ? owner.input.bindingScopesOf<Stop>(target, body, visit)
    : owner.input.bindingScopesOf<Stop>(instance, body, visit), declarationOf, emit, appendViolation, admit);
  if (types !== null) return { kind: "resource-stop", stop: types };
  const aliasOf = input.layoutAliasOf;
  if (aliasOf) {
    const stopped = admit({ kind: "row" });
    if (stopped !== null) return { kind: "resource-stop", stop: stopped };
  }
  const alias = aliasOf ? aliasOf(body.body) : null;
  const candidates = new Map<CandidateListId, readonly HirCandidate[]>();
  if (inventory.original !== undefined) for (const list of inventory.original.candidateLists) {
    if (list !== undefined) candidates.set(list.id, list.candidates);
  }
  let bindingProducts: Set<HirNode> | null = null;
  const bindingProduct = (original: HirNode | undefined) => original !== undefined && bindingProducts?.has(original) === true;
  const admitBindingProduct = (work: number, records: number) => admit({ kind: "source-field-proof", work, records });
  const sourceNode = (id: NodeId) => inventory.sourceNodes.get(id);
  for (const node of structure.nodes) {
    const original = sourceNode(node.id);
    if (node.kind === "BinaryExpression" && node.tsonic.role === "short-circuit" && node.operatorToken.kind === "QuestionQuestionToken") {
      const first = admit({ kind: "source-field-proof", work: 5, records: 0 });
      if (first !== null) return { kind: "resource-stop", stop: first };
      let stopped: Stop | null = null;
      const left = typedValueOf(node.left);
      const right = typedValueOf(node.right);
      const result = left === null || right === null ? null : nativeCoalescingResultOf(left.convertedType, right.convertedType,
        type => (stopped ??= admit({ kind: "source-field-proof", work: 1, records: 0 })) === null ? input.types.terms[type] : null);
      if (stopped !== null) return { kind: "resource-stop", stop: stopped };
      if (result?.kind !== "selected" || result.result !== node.tsonic.type || node.tsonic.selection.disposition !== result.disposition)
        emit("operation-type", node, "a coalescence requires the actual optional operand, compatible fallback and result");
    }
    if (node.kind === "VariableDeclaration") {
      const stop = verifyPatternBinding(node, original, sourceNode, input.types, admit, emit);
      if (stop !== null) return { kind: "resource-stop", stop };
      if (original?.kind === "VariableDeclaration" && inventory.typedOfSource.get(original) === node) {
        const stopped = visitCheckedInferredTupleProducts(original, admitBindingProduct, literal => {
          const paid = admitBindingProduct(1, bindingProducts === null ? 2 : 1);
          if (paid !== null) return paid;
          (bindingProducts ??= new Set()).add(literal);
          return null;
        });
        if (stopped !== null) return { kind: "resource-stop", stop: stopped };
      }
    }
    if (node.kind === "ArrayLiteralExpression") {
      const stop = verifyArrayConstruction(node, original, instance, input.types, input.selectedNativeFacts, bindingProduct(original), admit, emit);
      if (stop !== null) return { kind: "resource-stop", stop };
    }
    const assertion = verifyTupleAssertionProduct(node, original, input.types, admit, emit);
    if (assertion !== null) return { kind: "resource-stop", stop: assertion };
    if (node.kind === "InterfaceDeclaration") {
      const stop = verifyInterfaceInstance(input, node, original, admit, emit);
      if (stop !== null) return { kind: "resource-stop", stop };
    }
    if (node.kind === "CallExpression") {
      const layout = verifyLayoutArguments(node, original, body, input, boundary.bodies, admit, emit);
      if (layout !== null) return { kind: "resource-stop", stop: layout };
    }
    if (node.kind === "NewExpression" || node.kind === "CallExpression"
      && (node.expression.kind === "SuperKeyword" || "classConstruction" in node.tsonic)) {
      const plan = verifyConstruction(input, body, node, original, inventory.sourceNodes, admit, emit);
      if (plan !== null) return { kind: "resource-stop", stop: plan };
    }
    const arrayAnnotation = verifyNativeArrayAnnotation(node, original, input.types, admit, emit);
    if (arrayAnnotation !== null) return { kind: "resource-stop", stop: arrayAnnotation };
    const receiver = verifyInstanceReceiver(node, original, input.types, body.bindings, admit, emit);
    if (receiver !== null) return { kind: "resource-stop", stop: receiver };
    verifyOccurrenceRole(node, original, emit);
    if (node.kind === "SpreadElement" && "role" in node.tsonic) {
      const paid = admit({ kind: "row" });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const parent = original?.parent === null || original?.parent === undefined ? undefined : inventory.sourceNodes.get(original.parent);
      let owner = node.tsonic.role === "finite-call-argument" ? parent?.kind === "CallExpression" || parent?.kind === "NewExpression"
        : parent?.kind === "ArrayLiteralExpression";
      if (node.tsonic.role === "native-array-range" && (parent?.kind === "CallExpression" || parent?.kind === "NewExpression")) {
        const ready = inventory.typedOfSource.get(parent);
        if ((ready?.kind === "CallExpression" || ready?.kind === "NewExpression") && "classConstruction" in ready.tsonic) {
          const target = ready.tsonic.classConstruction.decision.target;
          owner = target.kind === "declared" && target.parameters.at(-1)?.kind === "array-rest";
        }
        const application = ready?.kind === "CallExpression" ? applicationOf(ready) : null;
        if (application?.kind === "decided") owner = application.decision.callee.decision.parameters.at(-1)?.kind === "array-rest";
        else if (application?.kind === "deferred") {
          const invocation = application.deferred.invocation;
          if (invocation.rule === "candidate") for (let position = 0; position < invocation.input.arguments.length; position += 1) {
            const paid = admit({ kind: "row" });
            if (paid !== null) return { kind: "resource-stop", stop: paid };
            const argument = invocation.input.arguments[position];
            if (argument?.kind === "spread" && argument.tuple === null && argument.occurrence.body === body.body
              && argument.occurrence.node === node.expression.id) { owner = true; break; }
          }
        }
      }
      if (original?.kind !== "SpreadElement" || original.expression.id !== node.expression.id || !owner)
        emit("authored-order-preserved", node, "a selected spread requires its actual authored operand and owner");
    }
    verifyValueEndpoints(body, node, emit);
    const qualified = checkedComparisonPayload(input, node, original, fields);
    const comparisonStop = fields.stop();
    if (comparisonStop !== null) return { kind: "resource-stop", stop: comparisonStop };
    let qualifierType: TyId | null = null;
    if (node.kind === "BinaryExpression" && node.tsonic.role === "sequence" && node.right.kind === "Identifier"
      && node.right.tsonic.role === "declaration-name-expression") {
      const paid = admit({ kind: "row" });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const checked = original?.kind === "BinaryExpression" && original.tsonic.role === "sequence" ? original.right : null;
      const read = checked?.kind === "Identifier" && checked.id === node.right.id && checked.tsonic.role === "value"
        ? checked.tsonic.value.views.read : null;
      if (read?.kind === "available") {
        const term = input.types.terms[read.value];
        if (term?.kind === "declared" && term.facet === "value") qualifierType = read.value;
      }
    }
    verifyOccurrenceOperation(node, input.types, qualified, qualifierType, emit);
    const reference = verifyOptionalReferenceConversion(input, inventory, node, original, fields, admit, emit);
    if (reference !== null) return { kind: "resource-stop", stop: reference };
    const conversion = typedValueOf(node)?.conversion;
    const decision = conversion?.kind === "convert" ? conversion.operation.decision : null;
    const operation = decision?.operation;
    if (conversion?.kind === "convert" && decision !== null && operation?.kind === "conversion" && operation.embedding.kind === "native-sum") {
      const entered = admit({ kind: "native-signature-proof", work: 11, records: 0 });
      if (entered !== null) return { kind: "resource-stop", stop: entered };
      const { from, to, embedding } = operation;
      const originalParent = original?.parent == null ? undefined : inventory.sourceNodes.get(original.parent);
      const typedParent = originalParent === undefined ? undefined : inventory.typedOfSource.get(originalParent);
      const proof = embedding.proof;
      const step = proof.steps[0];
      const completion = step?.to.root;
      const actualOwner = inventory.original?.owner;
      if (conversion.role !== "return" || original === undefined
        || originalParent?.kind !== "ReturnStatement" || originalParent.expression !== original
        || typedParent?.kind !== "ReturnStatement" || typedParent.expression !== node || to !== body.completion
        || decision.kind !== "selected" || decision.execution.kind !== "pure" || conversion.operation.permissionScope !== null
        || proof.conclusion !== 0 || proof.steps.length !== 1 || step?.rule !== "union-injection"
        || step.premises.length !== 0 || step.from.path.length !== 0 || step.to.path.length !== 0
        || !sameSourceReference(step.from.root, { kind: "body", value: { body: body.body, node: node.id } })
        || completion?.kind !== "item" || actualOwner === undefined || completion.value.owner !== actualOwner) {
        emit("conversion-carried", node, "a native sum return must retain its actual source and selected completion");
      } else {
        const paid = admit({ kind: "source-declaration", definition: actualOwner });
        if (paid !== null) return { kind: "resource-stop", stop: paid };
        const owner = input.declarationSourceOf(actualOwner);
        const declaration = owner === null ? null : input.nodeOf(owner);
        const annotation = declaration?.kind === "FunctionDeclaration" || declaration?.kind === "FunctionExpression"
          || declaration?.kind === "ArrowFunction" || declaration?.kind === "MethodDeclaration" || declaration?.kind === "GetAccessor" ? declaration.type : null;
        let stopped: Stop | null = null;
        const selected = nativeSumPayloadOf(input.types, { source: from, storage: to, advertised: null }, input.selectedNativeFacts,
          (work, records) => (stopped ??= admit({ kind: "native-signature-proof", work, records })) === null);
        if (stopped !== null) return { kind: "resource-stop", stop: stopped };
        if (annotation?.id !== completion.value.node || annotation !== input.nodeOf(completion) || selected.kind !== "selected"
          || embedding.injection.from !== from || embedding.injection.to !== to
          || selected.injection.alternative !== embedding.injection.alternative || selected.injection.fit !== embedding.injection.fit)
          emit("conversion-carried", node, "a native sum return must use the qualified annotation and selected native payload");
      }
    }
    if (node.kind === "NonNullExpression" && !("role" in node.tsonic) && node.tsonic.narrowing?.kind === "narrowed") {
      const paid = admit({ kind: "row" });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const { narrowing } = node.tsonic;
      const source = input.types.terms[narrowing.source];
      const domain = source === undefined ? null : optionalValueDomainOf(source, type => input.types.terms[type] ?? null);
      const checked = original?.kind === "NonNullExpression" ? original.tsonic.views.read : null;
      const witness = domain?.kind !== "optional-value" && original?.kind === "NonNullExpression"
        ? fields.presence(original.expression, "read") : null;
      const stopped = fields.stop();
      if (stopped !== null) return { kind: "resource-stop", stop: stopped };
      const present = domain?.kind === "optional-value" ? domain.present : witness?.storage === narrowing.source ? witness.present : null;
      if (checked?.kind !== "available" || checked.value !== narrowing.result || present !== narrowing.result
        || typedValueOf(node.expression)?.convertedType !== narrowing.source || narrowing.failure !== input.selectedNativeFacts.absentAccessFailure)
        emit("refinement-destination", node, "a non-null assertion must check its operand against its selected present carrier and failure policy");
    }
    if (node.kind === "PropertyAccessExpression" && node.tsonic.role === "value" && node.tsonic.narrowing?.kind === "narrowed") {
      const paid = admit({ kind: "row" });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const { selection, narrowing } = node.tsonic;
      const source = input.types.terms[narrowing.source];
      const domain = source === undefined ? null : optionalValueDomainOf(source, type => input.types.terms[type] ?? null);
      const read = original?.kind === "PropertyAccessExpression" && original.tsonic.role === "value" ? original.tsonic.value.views.read : null;
      const witness = domain?.kind !== "optional-value" && original?.kind === "PropertyAccessExpression" ? fields.field(original)?.presence : null;
      const stopped = fields.stop();
      if (stopped !== null) return { kind: "resource-stop", stop: stopped };
      const present = domain?.kind === "optional-value" ? domain.present : witness?.storage === narrowing.source ? witness.present : null;
      if (read?.kind !== "available" || read.value !== narrowing.result || selection.kind !== "decided"
        || selection.decision.decision.location.kind === "accessor" || selection.decision.decision.read !== narrowing.source
        || present !== narrowing.result)
        emit("refinement-destination", node, "a narrowed field requires its completed native storage and actual checked read endpoint");
    }
    if (node.kind === "Identifier" && node.tsonic.role === "value" && node.tsonic.narrowing?.kind === "narrowed") {
      const paid = admit({ kind: "row" });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const { narrowing } = node.tsonic;
      const read = original?.kind === "Identifier" && original.tsonic.role === "value" ? original.tsonic.value.views.read : null;
      const local = original?.kind === "Identifier" && original.tsonic.role === "value" && original.tsonic.resolution.kind === "local"
        ? original.tsonic.resolution.local : null;
      const witness = read?.kind === "available" && original !== undefined ? fields.presence(original, "read") : null;
      const stopped = fields.stop();
      if (stopped !== null) return { kind: "resource-stop", stop: stopped };
      if (read?.kind !== "available" || read.value !== narrowing.result || local === null || node.tsonic.resolution.kind !== "local"
        || !sameLocalReference(local, node.tsonic.resolution.local)
        || witness?.storage !== narrowing.source || witness.present !== narrowing.result
        || narrowing.failure !== input.selectedNativeFacts.absentAccessFailure)
        emit("refinement-destination", node, "a narrowed reference local requires its actual saved optional storage and checked read");
    }
    const classNarrowing = typedValueOf(node)?.narrowing;
    if (classNarrowing?.kind === "class-narrowed") {
      const paid = admit({ kind: "row" });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const view = node.kind === "Identifier" && original?.kind === "Identifier" ? fields.classView(original) : null;
      const stopped = fields.stop();
      if (stopped !== null) return { kind: "resource-stop", stop: stopped };
      if (node.kind !== "Identifier" || node.tsonic.role !== "value" || node.tsonic.resolution.kind !== "local" || view === null
        || !sameLocalReference(view.local, node.tsonic.resolution.local) || classNarrowing.source !== view.storage
        || classNarrowing.result !== view.result || classNarrowing.predicate.body !== view.predicate.body
        || classNarrowing.predicate.node !== view.predicate.node || classNarrowing.target.owner !== view.target.owner
        || classNarrowing.target.node !== view.target.node || classNarrowing.failure !== input.selectedNativeFacts.typeTestFailure)
        emit("refinement-destination", node, "a narrowed catch read requires its actual local storage and independently qualified native class view");
    }
    if ((node.kind === "PropertyAccessExpression" || node.kind === "ElementAccessExpression")
      && (node.tsonic.role === "array-extent" || node.tsonic.role === "string-extent"
        || original?.kind === "PropertyAccessExpression" && (original.tsonic.role === "array-extent" || original.tsonic.role === "string-extent"))) {
      const paid = admit({ kind: "row" });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      verifyExtent(input, node, original, emit);
    }
    if (node.kind === "ElementAccessExpression" && "index" in node.tsonic) {
      const paid = admit({ kind: "row" });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      verifyIndex(input, node, original, emit);
    }
    if (node.kind === "ForOfStatement" || node.kind === "ForInStatement") {
      const stopped = verifyIterationIndex(input, node, original, body, admit, emit);
      if (stopped !== null) return { kind: "resource-stop", stop: stopped };
    }
    if (node.kind === "SwitchStatement") verifySwitchOperations(node, input.types, emit);
    const phase = node.tsonic;
    const checked = original?.tsonic;
    const descriptor = phase !== null && "resolution" in phase && phase.resolution.kind === "layout-descriptor" ? phase.resolution : null;
    if (descriptor !== null || alias !== null && alias.read.node === node.id) {
      if (descriptor === null || alias === null || alias.read.body !== body.body || alias.read.node !== node.id ||
        node.kind !== "Identifier" || node.tsonic.role !== "value" ||
        original?.kind !== "Identifier" || original.tsonic.role !== "value" ||
        original.tsonic.value.views.read.kind !== "available" ||
        node.tsonic.type !== original.tsonic.value.views.read.value ||
        !sameSourceReference(descriptor.descriptor, alias.descriptor))
        emit("layout-call-exact", node, "a layout alias retains its actual checked immutable initializer and descriptor");
    }
    const checkedIntrinsic = checked !== undefined && checked !== null && "resolution" in checked
      && checked.resolution.kind === "intrinsic-value";
    const typedIntrinsic = phase !== null && "resolution" in phase && phase.resolution.kind === "intrinsic-value";
    if (checkedIntrinsic || typedIntrinsic) {
      const type = node.kind === "Identifier" && node.tsonic.role === "value" ? input.types.terms[node.tsonic.type] : undefined;
      if (!checkedIntrinsic || !typedIntrinsic || type?.kind !== "intrinsic" || type.intrinsic !== "absence")
        emit("intrinsic-value-use", node, "a typed intrinsic value must retain its actual checked identifier read and native absence type");
    }
    if (phase !== null && "resolution" in phase && phase.resolution.kind === "static") {
      const reference = phase.resolution;
      const original = checked !== undefined && checked !== null && "resolution" in checked ? checked.resolution : null;
      const binding = original?.kind === "binding" ? resolveModuleBinding(input, original.occurrence) : null;
      const selected = binding === null ? original : binding.target.kind === "available" ? binding.target.value : null;
      const aliases = binding?.aliases ?? [];
      const declaration = input.nodeOf({ kind: "item", value: reference.declaration });
      const checkedStorage = declaration?.kind === "VariableDeclaration" ? checkedVariableStorageOf(declaration) : null;
      let storage: TyId | null = null;
      if (node.kind === "Identifier" && node.tsonic.role === "value") storage = node.tsonic.type;
      else if (node.kind === "Identifier" && node.tsonic.role === "assignment-target" && original?.kind === "declarations"
        && checked !== null && checked !== undefined && "role" in checked && checked.role === "assignment-target" && checkedStorage !== null) {
        const access = node.tsonic.access;
        if (checked.access === "write" && access.kind === "write" && writableRootStorageOf(checked.place, original) === checkedStorage
          || checked.access === "read-write" && access.kind === "read-write" && access.read === access.storage
            && access.narrowing === null && access.evidenceIndex === null && readWriteRootStorageOf(checked.place, original) === checkedStorage)
          storage = access.storage;
      }
      const ownsStorage = storage !== null && selected?.kind === "declarations"
        && selected.definitions.length === 1 && selected.definitions[0] === reference.declaration.owner
        && declaration?.kind === "VariableDeclaration" && "declaration" in declaration.tsonic && declaration.id === reference.declaration.node
        && declaration.tsonic.declaration.kind === "definition" && declaration.tsonic.declaration.definition === reference.declaration.owner;
      if (ownsStorage) {
        const paid = admit({ kind: "static-item", declaration: reference.declaration });
        if (paid !== null) return { kind: "resource-stop", stop: paid };
      }
      if (!ownsStorage
        || input.staticStorageOf(reference.declaration) !== storage
        || reference.aliases.length !== aliases.length || reference.aliases.some((alias, index) => {
          const actual = aliases[index];
          return actual === undefined || !sameSourceReference(alias, actual);
        }))
        emit("static-reference-exact", node, "a static access must retain its actual checked declaration, binding hops and storage type");
    }
    const initializer = phase !== null && "resolution" in phase && phase.resolution.kind === "initializer-constant" ? phase.resolution : null;
    if (initializer !== null) {
      const reject = () => emit("initializer-reference-exact", node,
        "a constant read must retain its actual checked immutable initializer and resolution");
      if (owner.kind !== "private" && !isLayoutOperandBody(body.body) || node.kind !== "Identifier" ||
        node.tsonic.role !== "value" || original?.kind !== "Identifier" || original.tsonic.role !== "value") {
        reject();
      } else {
        const originalResolution = original.tsonic.resolution;
        const readBinding = originalResolution.kind === "binding" ? resolveAdmittedModuleBinding(input, originalResolution.occurrence,
          (work, records) => admit({ kind: "source-field-proof", work, records })) : null;
        if (readBinding?.kind === "resource-stop") return readBinding;
        const binding = readBinding?.value ?? null;
        const target = binding === null ? originalResolution : binding.target.kind === "available" ? binding.target.value : null;
        const aliases = binding?.aliases ?? [];
        const definition = target?.kind === "declarations" && target.definitions.length === 1 ? target.definitions[0] : undefined;
        const identity = definition === undefined ? null : admit({ kind: "source-declaration", definition });
        if (identity !== null) return { kind: "resource-stop", stop: identity };
        const item = definition === undefined ? null : input.declarationSourceOf(definition);
        if (item?.kind !== "item" || item.value.owner !== initializer.declaration.owner ||
          item.value.node !== initializer.declaration.node || initializer.aliases.length !== aliases.length) {
          reject();
        } else {
          let sameAliases = true;
          for (let position = 0; position < aliases.length; position += 1) {
            const cut = admit({ kind: "row" });
            if (cut !== null) return { kind: "resource-stop", stop: cut };
            const authored = aliases[position];
            const retained = initializer.aliases[position];
            if (authored === undefined || retained === undefined || !sameSourceReference(authored, retained)) {
              sameAliases = false;
              break;
            }
          }
          if (!sameAliases) reject();
          else {
            const proof = input.immutableInitializerOf?.(item.value, (work, records) =>
              admit({ kind: "source-field-proof", work, records }));
            if (proof?.kind === "resource-stop") return proof;
            if (proof?.value == null) reject();
            else {
              const row = admit({ kind: "row" });
              if (row !== null) return { kind: "resource-stop", stop: row };
              const offered = initializer.initializer;
              const paid = admit({ kind: "artifact", instance: offered });
              if (paid !== null) return { kind: "resource-stop", stop: paid };
              const declarationRead = admit({ kind: "source-declaration", definition: item.value.owner });
              if (declarationRead !== null) return { kind: "resource-stop", stop: declarationRead };
              const scope = input.declarationOf(item.value.owner)?.scope;
              if (proof.value.body !== offered.body || offered.bindings.kind !== "instantiated" ||
                scope === undefined || scope.classParameters.length !== 0 || scope.methodParameters.length !== 0 ||
                scope.capturedParameters.length !== 0 || scope.selfOwners.length !== 0 ||
                offered.bindings.bindings.classBindings.length !== 0 || offered.bindings.bindings.methodBindings.length !== 0 ||
                offered.bindings.bindings.capturedBindings.length !== 0 || offered.bindings.bindings.selfBindings.length !== 0)
                reject();
              else {
                const sourceRead = admit({ kind: "static-item", declaration: item.value });
                if (sourceRead !== null) return { kind: "resource-stop", stop: sourceRead };
                if (input.nodeOf(item) !== proof.value.declaration) reject();
                else {
                  const rootRead = admit({ kind: "source-field-proof", work: 1 + offered.body.length, records: 0 });
                  if (rootRead !== null) return { kind: "resource-stop", stop: rootRead };
                  if (input.nodeOf({ kind: "body", value: { body: offered.body, node: proof.value.root.id } }) !== proof.value.root)
                    reject();
                  else {
                    const typeRead = admit({ kind: "static-item", declaration: item.value });
                    if (typeRead !== null) return { kind: "resource-stop", stop: typeRead };
                    if (input.staticStorageOf(item.value) !== node.tsonic.type) reject();
                  }
                }
              }
            }
            }
        }
      }
    }
    const enumReference = phase !== null && "resolution" in phase && phase.resolution.kind === "enum-member" ? phase.resolution : null;
    const checkedRead = original?.kind === "Identifier" && original.tsonic.role === "value" ? original.tsonic.value.views.read : null;
    const checkedMember = original?.kind === "PropertyAccessExpression" && original.tsonic.role === "enum-member" ? original.tsonic : null;
    if (enumReference !== null || checkedMember !== null || checkedRead?.kind === "available" && input.types.terms[checkedRead.value]?.kind === "enum") {
      const qualified = checkedMember !== null && original?.kind === "PropertyAccessExpression" ? original.expression : null;
      const checkedQualifier = qualified?.kind === "Identifier" && qualified.tsonic.role === "enum-qualifier" ? qualified.tsonic : null;
      const originalResolution = checkedQualifier !== null ? checkedQualifier.resolution
        : checkedMember === null && checked !== undefined && checked !== null && "resolution" in checked ? checked.resolution : null;
      const binding = originalResolution?.kind === "binding" ? resolveModuleBinding(input, originalResolution.occurrence) : null;
      const selected = binding === null ? originalResolution : binding.target.kind === "available" ? binding.target.value : null;
      const aliases = binding?.aliases ?? [];
      const definition = checkedMember !== null ? checkedMember.selectedMember.owner
        : selected?.kind === "declarations" && selected.definitions.length === 1 ? selected.definitions[0] : undefined;
      let owned: ItemNodeRef | null = null;
      if (definition !== undefined) {
        const paid = admit({ kind: "source-declaration", definition });
        if (paid !== null) return { kind: "resource-stop", stop: paid };
        const declaration = input.declarationSourceOf(definition);
        if (declaration?.kind === "item" && declaration.value.owner === definition) owned = declaration.value;
      }
      const paid = owned === null ? null : admit({ kind: "static-item", declaration: owned });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const member = owned === null ? null : input.nodeOf({ kind: "item", value: owned });
      if (enumReference !== null || checkedMember !== null || member?.kind === "EnumMember") {
        let earned = false;
        let valueType = node.kind === "Identifier" && node.tsonic.role === "value" && checkedMember === null ? node.tsonic.type : null;
        if (node.kind === "PropertyAccessExpression" && node.tsonic.role === "enum-member" && checkedMember !== null
          && checkedQualifier !== null && owned !== null && checkedMember.selectedMember.node === owned.node && node.questionDotToken === null
          && node.expression.kind === "Identifier" && node.expression.tsonic.role === "enum-qualifier"
          && node.expression.tsonic.nominal === checkedQualifier.nominal && member?.kind === "EnumMember"
          && member.tsonic.parent !== null && selected?.kind === "declarations") {
          let findsNominal = false;
          for (let position = 0; position < selected.definitions.length; position += 1) {
            const cut = admit({ kind: "row" });
            if (cut !== null) return { kind: "resource-stop", stop: cut };
            if (selected.definitions[position] === checkedQualifier.nominal) { findsNominal = true; break; }
          }
          if (findsNominal) {
            const parent = member.tsonic.parent;
            const parentRead = admit({ kind: "source-declaration", definition: parent });
            if (parentRead !== null) return { kind: "resource-stop", stop: parentRead };
            const source = input.declarationSourceOf(parent);
            if (source?.kind === "item" && source.value.owner === parent) {
              const parentNodeRead = admit({ kind: "static-item", declaration: source.value });
              if (parentNodeRead !== null) return { kind: "resource-stop", stop: parentNodeRead };
              const parentNode = input.nodeOf(source);
              if (parentNode?.kind === "EnumDeclaration" && parentNode.tsonic.nominal === checkedQualifier.nominal)
                valueType = node.tsonic.type;
            }
          }
        }
        if (enumReference !== null && valueType !== null && owned !== null
          && enumReference.declaration.owner === owned.owner && enumReference.declaration.node === owned.node
          && member?.kind === "EnumMember" && member.id === owned.node && member.tsonic.declaration.kind === "definition"
          && member.tsonic.declaration.definition === owned.owner
          && enumReference.bindings.kind === "instantiated" && enumReference.aliases.length === aliases.length
          && enumReference.aliases.every((alias, index) => {
            const actual = aliases[index];
            return actual !== undefined && sameSourceReference(alias, actual);
          })) {
          const { bindings } = enumReference.bindings;
          const valueSource = member.tsonic.valueSource;
          const template: BodyInstance | null = valueSource === null ? null : { body: valueSource.body, bindings: { kind: "parametric" } };
          const stop = admit({ kind: "bindings", bindings }) ?? (template === null ? null : admit({ kind: "artifact", instance: template }));
          if (stop !== null) return { kind: "resource-stop", stop };
          const scope = input.declarationOf(owned.owner)?.scope;
          earned = bindings.classBindings.length === 0 && bindings.methodBindings.length === 0
            && bindings.capturedBindings.length === 0 && bindings.selfBindings.length === 0
            && scope !== undefined && scope.classParameters.length === 0 && scope.methodParameters.length === 0
            && scope.capturedParameters.length === 0 && scope.selfOwners.length === 0;
          if (earned) {
            if (template === null || valueSource === null) {
              const type = input.types.terms[valueType];
              earned = type?.kind === "primitive" && type.primitive === "int64";
            } else {
              const ready = input.bodyOf(template);
              earned = ready !== null && ready.body === template.body && ready.bindings.kind === "parametric"
                && ready.owner === valueSource.definition && ready.completion === valueType;
            }
          }
        }
        if (!earned) emit("enum-reference-exact", node, "an enum read must retain its actual checked member, binding hops and completed value type");
      }
    }
    if (phase !== null && "resolution" in phase && phase.resolution.kind === "error") {
      const index = phase.resolution.diagnostic;
      const diagnostic = input.diagnostics[index];
      if (!validIndex(index, input.diagnostics.length) || diagnostic === undefined || diagnostic.severity !== "error" ||
        diagnostic.site.kind !== "source" || diagnostic.site.origin.module !== node.origin.module ||
        diagnostic.site.origin.start !== node.origin.start || diagnostic.site.origin.length !== node.origin.length) {
        emit("error-diagnostic", node, "error resolution does not select an actual error diagnostic at its source origin");
      }
    }
    const application = applicationOf(node);
    if (application?.kind === "decided") {
      const signature = input.types.signatures[application.decision.callee.decision.completion.signature];
      if (signature !== undefined) {
        const call = application.decision;
        const source = inventory.sourceNodes.get(node.id);
        const original = originalApplication(source);
        const stop = verifyArgumentTransport(call, node, signature, original, inventory.sourceNodes, body, input, admit, emit);
        if (stop !== null) return { kind: "resource-stop", stop };
        let operandStop: Stop | null = null;
        const operand = source?.kind !== "CallExpression" && source?.kind !== "TaggedTemplateExpression" || original?.receiver != null ? null
          : checkedValueCallOperandOf(source, () => (operandStop ??= admit({ kind: "row" })) === null);
        if (operandStop !== null) return { kind: "resource-stop", stop: operandStop };
        const directReceiver = "kind" in call ? null : call.receiver;
        const physical = "kind" in call ? call.kind === "virtual" ? call.callee : null
          : directReceiver !== null && "kind" in directReceiver ? directReceiver : null;
        if ("kind" in call && call.kind === "indirect") {
          const typedOperand = node.kind === "CallExpression" ? node.expression : node.kind === "TaggedTemplateExpression" ? node.tag : null;
          if (typedOperand === null || operand !== call.callee.operand || typedOperand.id !== operand || signature.receiver !== null)
            emit("call-endpoints", node, "an indirect call requires its actual checked callable value operand and no receiver");
        } else if (operand !== null) {
          emit("call-endpoints", node, "a callable value operand is not a direct or virtual target");
        } else if (physical !== null) {
          const paid = admit({ kind: "row" });
          if (paid !== null) return { kind: "resource-stop", stop: paid };
          let callee = node.kind === "CallExpression" ? node.expression : null;
          while (callee?.kind === "ParenthesizedExpression") {
            const paid = admit({ kind: "row" });
            if (paid !== null) return { kind: "resource-stop", stop: paid };
            callee = callee.expression;
          }
          const member = callee?.kind === "PropertyAccessExpression" && callee.tsonic.role === "value"
            && callee.tsonic.selection.kind === "decided" ? callee.tsonic.selection.decision.decision : null;
          const receiver = callee?.kind === "PropertyAccessExpression" ? callee.expression : null;
          const sourceMatches = receiver !== null && receiver.kind !== "SuperKeyword" && receiver.id === original?.receiver
            && member?.location.kind === "method" && member.location.call.body === body.body
            && member.location.call.node === node.id && member.primary === call.callee.decision.api.declaration;
          if ("receiver" in physical) {
            const term = input.types.terms[physical.carrier];
            if (!sourceMatches || receiver.id !== physical.receiver || typedValueOf(receiver)?.convertedType !== physical.carrier
              || term?.kind !== "self" && term?.kind !== "merged-interface"
                && (term?.kind !== "declared" || term.facet !== "instance" || term.extent !== null))
              emit("call-endpoints", node, "a virtual call requires its actual physical receiver and checked method slot");
          } else {
            const inspect = admit({ kind: "native-signature-proof", work: 8, records: 0 });
            if (inspect !== null) return { kind: "resource-stop", stop: inspect };
            const applied = physical;
            const term = input.types.terms[applied.carrier];
            const bindings = call.callee.decision.implementationBindings;
            const self = bindings.selfBindings[0];
            const element = bindings.classBindings[0];
            if (!sourceMatches || receiver.id !== applied.node || typedValueOf(receiver)?.convertedType !== applied.carrier
              || term?.kind !== "array" || self?.kind !== "bound" || self.type !== applied.carrier || bindings.selfBindings.length !== 1
              || element?.kind !== "bound" || element.type !== term.element || bindings.classBindings.length !== 1
              || !("activation" in call.callee) || call.callee.activation !== null || call.callee.decision.api.role !== "api-signature")
              emit("call-endpoints", node, "a bound method requires its actual receiver, selected member and placed endpoint");
          }
        } else if (directReceiver !== null && !("kind" in directReceiver) || original?.receiver != null) {
          const actual = classQualifier.read({ body: body.body, node: node.id }, call.callee.decision.api.declaration);
          const stopped = classQualifier.stop();
          if (stopped !== null) return { kind: "resource-stop", stop: stopped };
          const callee = node.kind === "CallExpression" ? unparenthesizedExpression<TypedPhase>(node.expression) : null;
          const member = callee?.kind === "PropertyAccessExpression" && callee.tsonic.role === "value"
            && callee.tsonic.selection.kind === "decided" ? callee.tsonic.selection.decision.decision : null;
          if (actual === null || directReceiver === null || "kind" in directReceiver || actual.node !== directReceiver.node || actual.sequenceTerminal !== directReceiver.sequenceTerminal
            || signature.receiver !== null || member?.location.kind !== "method" || member.location.call.body !== body.body
            || member.location.call.node !== node.id || member.primary !== call.callee.decision.api.declaration)
            emit("call-endpoints", node, "a static call requires its actual checked qualifier and no physical receiver");
        }
        for (const mapping of call.callee.decision.parameters) {
          if (mapping.kind !== "reference-argument") continue;
          const paid = admit({ kind: "row" });
          if (paid !== null) return { kind: "resource-stop", stop: paid };
          const source = original?.arguments[mapping.argument];
          const passed = call.arguments[mapping.parameter];
          const formal = signature.parameters[mapping.parameter];
          const argument = node.kind === "CallExpression" && !("kind" in node.arguments) ? node.arguments.nodes[mapping.argument] : undefined;
          const value = argument === undefined ? null : typedValueOf(argument);
          const distinct = formal !== undefined && source?.kind === "value" && passed?.kind === "provided"
            && passed.expression === source.expression && argument?.id === source.expression && value !== null && value.conversion.kind === "identity"
            && mapping.passing === "by-value" && mapping.component === null;
          const actual = distinct ? fields.referenceArgument({ argument: { body: body.body, node: source.expression },
            caller: value.convertedType, endpoint: call.callee.decision.api, ordinal: mapping.parameter, formal }) : null;
          const stopped = fields.stop();
          if (stopped !== null) return { kind: "resource-stop", stop: stopped };
          const exact = actual === null ? false : sameReferenceView(actual, mapping.view, admit);
          if (typeof exact !== "boolean") return { kind: "resource-stop", stop: exact };
          if (!exact) emit("argument-passing", node, "a reference argument must retain its actual checked caller and formal field correspondence");
        }
      }
    }
  }
  let previousEvidence = -1;
  const nodeOrder = new Map<NodeId, number>();
  for (const [position, { syntax, role }] of structure.records.entries()) {
    const node = syntax ?? role?.node;
    if (node !== undefined) nodeOrder.set(node.id, position);
  }
  for (const evidence of body.evidence) {
    const reference = evidence.component;
    const order = reference.kind === "body" && reference.value.body === body.body ? nodeOrder.get(reference.value.node) : undefined;
    if (order !== undefined) {
      if (order < previousEvidence) emit("evidence-order", null, "evidence vector does not retain actual own-body occurrence order");
      previousEvidence = order;
    }
    if (reference.kind === "body" && reference.value.body === body.body && !ownNodeIds.has(reference.value.node)) {
      emit("evidence-reference", null, "body evidence does not select an occurrence in its actual own-body boundary");
    }
  }
  for (const application of semantics.applications) {
    const decision = application.kind === "callee" ? application.value.decision : application.value;
    const original = originalApplication(inventory.sourceNodes.get(application.node.id));
    let actualCandidates: readonly HirCandidate[] | null = null;
    if (original?.candidates.kind === "available") {
      const actual = candidates.get(original.candidates.value);
      if (actual === undefined) emit("call-endpoints", application.node, "selected application names a missing actual candidate inventory");
      else actualCandidates = actual;
    }
    let activated: TirBody | null | undefined;
    if (application.kind === "callee" && application.value.activation !== null) {
      const activation = application.value.activation;
      activated = null;
      const admissible = verifyActivation(application.value, application.node, emit, admit);
      if (admissible.kind === "resource-stop") return admissible;
      if (admissible.valid) {
        const lookup = admit({ kind: "artifact", instance: activation });
        if (lookup !== null) return { kind: "resource-stop", stop: lookup };
        const published = input.bodyOf(activation);
        if (published !== null && published.owner === decision.api.declaration) {
          const original = admit({ kind: "artifact", instance: activation });
          if (original !== null) return { kind: "resource-stop", stop: original };
          const row = admit({ kind: "row" });
          if (row !== null) return { kind: "resource-stop", stop: row };
          const actual = { body: published.body, bindings: published.bindings };
          const comparison = admit({ kind: "artifact", instance: actual });
          if (comparison !== null) return { kind: "resource-stop", stop: comparison };
          if (sameInstance(activation, actual)) activated = published;
        }
        if (activated === null && published === null && body.bindings.kind === "parametric" && (activation.bindings.kind === "parametric"
          || checkedAppliedSignature(decision, actualCandidates?.[decision.candidate]) !== null))
          activated = undefined;
        else verifyPublishedInstance(activated, application.node, emit);
      }
    }
    let resultTransport: "direct" | "forwarded" | "refused-forwarding" = "direct";
    if (application.kind === "callee" && "forwarding" in application.value) {
      resultTransport = "refused-forwarding";
      const paid = admit({ kind: "native-signature-proof", work: 5, records: 0 });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const offered = application.value.forwarding;
      const activation = application.value.activation;
      if (input.selectedNativeFacts.nonOptionalSumProjection === "known-arm" && offered !== undefined
        && activation !== null && activated != null && original?.kind === "call" && original.receiver === null) {
        const admitted = admit({ kind: "native-signature-proof", work: 2 + activation.body.length, records: 0 });
        if (admitted !== null) return { kind: "resource-stop", stop: admitted };
        const authored = input.checkedBodyOf(activation.body, admit);
        if (authored.kind !== "complete") return authored;
        const placement = input.types.signatures[activated.signature];
        const advertised = input.types.signatures[decision.advertised.signature];
        const entries = input.requiredEntriesOf(activation);
        const provided = decision.parameters.length;
        let required = false;
        if (entries !== null) for (let index = 0; index < entries.length; index += 1) {
          const row = admit({ kind: "row" });
          if (row !== null) return { kind: "resource-stop", stop: row };
          if (entries[index] === provided) { required = true; break; }
        }
        if (authored.value !== null && placement !== undefined && advertised !== undefined && required) {
          const verified = forwardedOverloadOf({ selection: decision, advertised,
            types: input.types, native: input.selectedNativeFacts,
            implementation: { checked: authored.value, selected: activated, placement, provided } }, admit);
          if (verified.kind === "resource-stop") return verified;
          const witness = verified.kind === "complete" ? verified.value : null;
          if (witness !== null && witness.result === decision.result) {
            const definition = admit({ kind: "source-declaration", definition: offered.formal });
            if (definition !== null) return { kind: "resource-stop", stop: definition };
            const comparison = admit({ kind: "native-signature-proof", work: 10 + offered.local.body.length
              + offered.read.body.length + offered.returned.body.length, records: 0 });
            if (comparison !== null) return { kind: "resource-stop", stop: comparison };
            if (sameForwardedFormalResult(offered, witness.evidence)) resultTransport = "forwarded";
          }
        }
      }
    }
    let verifiedAppliedSignature: SigId | null = null;
    const candidate = actualCandidates?.[decision.candidate];
    if (candidate?.appliedSignature.kind === "available" && candidate.appliedSignature.value !== decision.completion.signature
      && (application.kind === "application" || application.value.activation === null && original?.receiver != null)
      && application.node.kind === "CallExpression") {
      const read = admit({ kind: "row" });
      if (read !== null) return { kind: "resource-stop", stop: read };
      const call = applicationOf(application.node);
      if (call?.kind === "decided" && call.decision.callee.decision === decision) {
        const applicationDecision = call.decision;
        const receiver = "kind" in applicationDecision
          ? applicationDecision.kind === "virtual" ? applicationDecision.callee : null
          : applicationDecision.receiver !== null && "kind" in applicationDecision.receiver ? applicationDecision.receiver : null;
        if (receiver !== null) {
          const proved = verifyNativeMethodSignature(input, body, application.node, inventory.sourceNodes.get(application.node.id),
            decision, "receiver" in receiver ? receiver.receiver : receiver.node, receiver.carrier, candidate, admit);
          if (proved !== null && typeof proved !== "number") return { kind: "resource-stop", stop: proved };
          verifiedAppliedSignature = proved;
        } else if ("kind" in applicationDecision && applicationDecision.kind === "indirect" && body.bindings.kind === "instantiated") {
          const operand = application.node.expression;
          const paid = admit({ kind: "native-signature-proof", work: 3, records: 0 });
          if (paid !== null) return { kind: "resource-stop", stop: paid };
          const value = typedValueOf(operand);
          const carrier = value === null ? null : input.types.terms[value.convertedType];
          const signature = decision.completion.signature;
          const checked = checkedAppliedSignature(decision, candidate);
          if (operand.id === applicationDecision.callee.operand && carrier?.kind === "callable" && carrier.calls.length === 1
            && carrier.calls[0] === signature && checked !== null) {
            const setup = admit({ kind: "native-signature-proof", work: 1, records: 6 });
            if (setup !== null) return { kind: "resource-stop", stop: setup };
            const image = verifyBoundReferenceImage(input, body.body, application.node.origin, { types: [], signatures: [checked] },
              { types: [], signatures: [signature] }, body.lexicalBindings, admit);
            if (image !== null && image !== false) return { kind: "resource-stop", stop: image };
            if (image === null) verifiedAppliedSignature = signature;
          }
        }
      }
    }
    const endpointStop = verifyCallEndpoints(decision, application.node, input,
      { advertised: declarationOf(decision.advertised.declaration), api: declarationOf(decision.api.declaration),
        candidates: actualCandidates, authoredOffers: original?.kind === "call" ? original.authoredOffers : null, activated, verifiedAppliedSignature, resultTransport }, admit, emit);
    if (endpointStop !== null) return { kind: "resource-stop", stop: endpointStop };
  }
  for (const instance of semantics.initializers) {
    const paid = admit({ kind: "artifact", instance: instance.value });
    if (paid !== null) return { kind: "resource-stop", stop: paid };
    if (body.bindings.kind === "parametric" && instance.activation !== null) {
      const row = admit({ kind: "row" });
      if (row !== null) return { kind: "resource-stop", stop: row };
      const expected = { body: instance.value.body, bindings: instance.activation.bindings };
      const identity = admit({ kind: "artifact", instance: expected });
      if (identity !== null) return { kind: "resource-stop", stop: identity };
      if (!sameInstance(instance.value, expected)) {
        emit("omission-valid", instance.node, "a template omission must retain its actual callable binding environment");
        continue;
      }
      const formal = input.types.signatures[instance.signature]?.parameters[instance.parameter];
      const owner = formal?.declaration;
      const reached = owner === undefined || owner === null ? null : admit({ kind: "source-declaration", definition: owner });
      if (reached !== null) return { kind: "resource-stop", stop: reached };
      const reference = owner === undefined || owner === null ? null : input.declarationSourceOf(owner);
      if (reference?.kind === "item" && reference.value.owner === owner) {
        const admitted = admit({ kind: "static-item", declaration: reference.value });
        if (admitted !== null) return { kind: "resource-stop", stop: admitted };
        const actual = input.nodeOf(reference);
        if (actual?.kind === "Parameter" && actual.id === reference.value.node && actual.initializer !== null
          && actual.tsonic.initializer === instance.value.body && formal?.initializer === instance.value.body) continue;
      }
      emit("omission-valid", instance.node, "a template omission must retain its actual checked formal default");
      continue;
    }
    verifyPublishedInstance(input.bodyOf(instance.value), instance.node, emit);
  }
  for (const deferred of semantics.deferred) {
    const stop = verifyDeferredParameters(deferred.value, deferred.node, body, input.types, emit, admit);
    if (stop !== null) return { kind: "resource-stop", stop };
    if (deferred.value.invocation.rule === "authored-candidate") {
      const authored = verifyDeferredAuthoredCall(body, deferred.node, inventory.sourceNodes.get(deferred.node.id),
        deferred.value.invocation.input, deferred.value.result, input, admit, emit);
      if (authored !== null) return { kind: "resource-stop", stop: authored };
    } else if (deferred.value.invocation.rule === "overload-result") {
      const result = verifyDeferredOverloadResult(body, deferred.node, inventory.sourceNodes.get(deferred.node.id),
        deferred.value.invocation.input, deferred.value.result, inventory.sourceNodes, input, admit, emit);
      if (result !== null) return { kind: "resource-stop", stop: result };
    }
  }
  for (const operation of semantics.operations) {
    verifyOperationShape(operation.value, operation.node, emit);
    verifyProtocolOperation(operation.value, operation.node, input.types, emit);
    const decision = operation.value.decision;
    const selected = decision.operation;
    const homogeneousOrder = selected.kind === "native-operator" && (selected.operator === "<" || selected.operator === "<="
      || selected.operator === ">" || selected.operator === ">=");
    if (selected.kind === "string-operator" && selected.operator === "+") {
      let stopped: Stop | null = null;
      const pay = (work: number, records: number) => (stopped ??= admit({ kind: "source-field-proof", work, records })) === null;
      const text = nativeStringConcatenationOf(input.types, decision.operands, type => pay(1, 0) ? input.types.terms[type] : null, pay);
      if (stopped !== null) return { kind: "resource-stop", stop: stopped };
      const paid = admit({ kind: "source-field-proof", work: 4, records: 0 });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const node = operation.node;
      if (node.kind !== "BinaryExpression" || !(node.tsonic.role === "arithmetic" && node.operatorToken.kind === "PlusToken"
        || node.tsonic.role === "assignment" && node.operatorToken.kind === "PlusEqualsToken")
        || operation.value.permissionScope !== null || decision.result !== text || decision.execution.kind !== "invocation" || decision.execution.writesStorage
        || decision.execution.failure !== (input.selectedNativeFacts.allocationFailure === "abort" ? "abort" : "unwind"))
        emit("operation-type", node, "Native string concatenation retains both text operands and the selected allocation failure.");
    }
    if (selected.kind === "floating-arithmetic" || selected.kind === "mixed-integer-comparison" || homogeneousOrder) {
      let stopped: Stop | null = null;
      const term = (type: TyId) => (stopped ??= admit({ kind: "row" })) === null ? input.types.terms[type] : null;
      const first = decision.operands[0], second = decision.operands[1];
      const ready = (type: TyId | undefined): type is TyId => type !== undefined && Number.isSafeInteger(type)
        && type >= 0 && !Object.is(type, -0) && type < input.types.terms.length;
      const left = ready(first) ? nativeCarrierOf(input.types, first, term) : null;
      if (stopped !== null) return { kind: "resource-stop", stop: stopped };
      const right = homogeneousOrder && second === first ? left : ready(second) ? nativeCarrierOf(input.types, second, term) : null;
      if (stopped !== null) return { kind: "resource-stop", stop: stopped };
      if (selected.kind === "native-operator") {
        const result = term(decision.result);
        if (stopped !== null) return { kind: "resource-stop", stop: stopped };
        if (decision.operands.length !== 2 || decision.execution.kind !== "pure" || result?.kind !== "primitive" || result.primitive !== "bool"
          || !(isNativeIntegerPrimitive(selected.carrier) || isNativeBinaryFloatPrimitive(selected.carrier))
          || left?.kind !== "primitive" || right?.kind !== "primitive" || selected.carrier !== left.primitive || selected.carrier !== right.primitive)
          emit("operation-type", operation.node, "A one-carrier ordering requires that carrier on both original operands.");
      } else if (selected.kind === "mixed-integer-comparison") {
        const pair = left === null || right === null ? null : nativeMixedIntegerOrderOf(left, right, input.selectedNativeFacts,
          work => (stopped = admit({ kind: "source-field-proof", work, records: 0 })) === null);
        if (stopped !== null) return { kind: "resource-stop", stop: stopped };
        const result = term(decision.result);
        if (stopped !== null) return { kind: "resource-stop", stop: stopped };
        if (pair?.kind !== "selected" || selected.left !== pair.left || selected.right !== pair.right || result?.kind !== "primitive" || result.primitive !== "bool")
          emit("operation-type", operation.node, "Integer order requires both original native carriers in operand order and a Boolean result.");
      } else {
        const proof = left === null || right === null ? null : nativeFloatingOperandsOf(left, right, selected.operator,
          input.selectedNativeFacts, work => admit({ kind: "source-field-proof", work, records: 0 }));
        if (proof?.kind === "resource-stop") return proof;
        if (proof?.kind !== "complete" || proof.carrier !== selected.carrier || proof.type !== decision.result || proof.widening !== selected.widening)
          emit("operation-type", operation.node, "Floating arithmetic requires the actual selected law, operand transport and result carrier.");
      }
    } else if (selected.kind === "conversion" && selected.embedding.kind === "conversion" && selected.embedding.conversion === "numeric") {
      const paid = admit({ kind: "source-field-proof", work: 2, records: 0 });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const flow = nativeIntegerFlowOf(input.types.terms[selected.from], input.types.terms[selected.to], input.selectedNativeFacts,
        work => admit({ kind: "source-field-proof", work, records: 0 }));
      if (flow.kind === "resource-stop") return flow;
      if (!integerEmbeddingMatches(flow, selected.embedding.check) || decision.execution.kind !== "pure"
        || selected.embedding.proof.steps[selected.embedding.proof.conclusion]?.rule !== "numeric")
        emit("operation-type", operation.node, "A numeric embedding requires its actual integer domains and selected range check.");
    } else if (selected.kind === "conversion" && selected.embedding.kind === "conversion" && selected.embedding.conversion === "integer-to-float") {
      const paid = admit({ kind: "source-field-proof", work: 2, records: 0 });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const proof = nativeIntegerFloatingFlowOf(input.types.terms[selected.from], input.types.terms[selected.to], input.selectedNativeFacts,
        work => admit({ kind: "source-field-proof", work, records: 0 }));
      if (proof.kind === "resource-stop") return proof;
      if (proof.kind !== "fits" || selected.embedding.check.kind !== "none" || decision.execution.kind !== "pure"
        || selected.embedding.proof.steps[selected.embedding.proof.conclusion]?.rule !== selected.embedding.conversion)
        emit("operation-type", operation.node, "Integer-to-floating conversion requires the actual lossless selected interchange.");
    } else if (selected.kind === "conversion" && selected.embedding.kind === "conversion" && selected.embedding.conversion === "optional-integer-literal") {
      let stopped: Stop | null = null;
      const proof = nativeOptionalIntegerLiteralFitOf(input.types, selected.from, selected.to, input.selectedNativeFacts,
        type => input.types.terms[type],
        (work, records) => (stopped ??= admit({ kind: "source-field-proof", work, records })) === null);
      if (stopped !== null) return { kind: "resource-stop", stop: stopped };
      if (proof.kind !== "compatible" || selected.embedding.check.kind !== "none" || decision.execution.kind !== "pure"
        || selected.embedding.proof.steps[selected.embedding.proof.conclusion]?.rule !== selected.embedding.conversion)
        emit("operation-type", operation.node, "Optional integer conversion requires the actual exact literal and selected present carrier.");
    }
  }
  for (const protocol of semantics.protocols) {
    const original = inventory.sourceNodes.get(protocol.node.id)?.tsonic;
    const captured = original === undefined || original === null ? null : protocol.ordinal === null
      ? "protocol" in original ? original.protocol : null
      : "disposal" in original ? original.disposal[protocol.ordinal] : null;
    verifyProtocolRecord(protocol.value, protocol.node, captured?.kind === "available" ? captured.value : null, input.types, emit);
    if (protocol.node.kind === "AwaitExpression") {
      const paid = admit({ kind: "source-field-proof", work: 28, records: 0 });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const site = captured?.kind === "available" ? captured.value : null;
      const result = protocol.value;
      const step = result.steps[0];
      const selected = step?.operation.decision;
      const operand = protocol.node.expression;
      const type = typedValueOf(operand)?.convertedType;
      const projection = site?.kind === "await" && site.route.kind === "native-promise" && type !== undefined
        ? checkedPromiseCompletionOf(site.route, type, input.types, work => admit({ kind: "source-field-proof", work, records: 0 })) : null;
      if (projection?.kind === "resource-stop") return projection;
      const completion = site?.kind === "await" && site.route.kind === "immediate" ? type : projection?.value;
      const owner = inventory.original?.suspension;
      if (site?.kind !== "await" || site.subject !== operand.id || owner == null || owner.kind === "generator" || !body.asynchronous
        || selected === undefined || step?.role !== "await" || step.callee !== null || result.steps.length !== 1
        || intrinsicAwaitRouteOf(selected) !== site.route.kind || selected.operands[0] !== type || selected.result !== completion
        || selected.operation.kind !== "protocol" || selected.operation.thrown !== result.thrown
        || !result.asynchronous || result.sent !== null || result.value !== completion || result.completion !== completion
        || protocol.node.tsonic.type !== completion)
        emit("protocol-total", protocol.node, "an await must retain its checked mechanism, actual operand and completed native result");
    }
    if (protocol.node.kind === "YieldExpression" && protocol.node.asteriskToken === null) {
      const paid = admit({ kind: "source-field-proof", work: 12, records: 0 });
      if (paid !== null) return { kind: "resource-stop", stop: paid };
      const site = captured?.kind === "available" ? captured.value : null;
      const header = inventory.original?.suspension;
      const decision = protocol.value;
      const subject = protocol.node.expression;
      if (site?.kind !== "yield" || header == null || header.kind === "async" || header.yielded.kind !== "available"
        || header.completion.kind !== "available" || header.sent.kind !== "available" || site.subject !== (subject?.id ?? null)
        || site.yielded !== header.yielded.value.type || site.completion !== header.completion.value.type || site.sent !== header.sent.value.type
        || decision.kind !== "yield" || decision.steps.length !== 0 || decision.asynchronous !== (header.kind === "async-generator")
        || decision.asynchronous !== body.asynchronous || !body.generator
        || decision.value !== body.yielded || decision.sent !== body.sent || decision.completion !== body.completion
        || protocol.node.tsonic.type !== decision.sent || subject !== null && typedValueOf(subject)?.convertedType !== decision.value)
        emit("protocol-total", protocol.node, "a direct yield must retain its actual operand and the channels of its executing generator");
    }
  }
  let unadmittedMemberKey: Stop | null = null;
  const keyWork = (work: number) => {
    unadmittedMemberKey ??= admit({ kind: "source-field-proof", work, records: 0 });
    return unadmittedMemberKey === null;
  };
  const payNumericKey = (key: MemberKey) => key.kind !== "number" || admitMemberKeyEncoding(key, keyWork);
  const checkInheritedField = (node: TirNode, owner: DefId | undefined,
    selected: BindingVector, ready: BindingVector | undefined): Stop | null => {
    if (owner === undefined && ready === undefined) return null;
    if (owner === undefined || ready === undefined) {
      emit("binding-vector-complete", node, "An inherited field needs its independent declaring class bindings.");
      return null;
    }
    const stopped = admit({ kind: "bindings", bindings: ready })
      ?? (selected === ready ? null : admit({ kind: "bindings", bindings: selected }));
    if (stopped !== null) return stopped;
    const self = ready.selfBindings.at(-1);
    const payload = admit({ kind: "row" });
    if (payload !== null) return payload;
    const instance = self?.kind === "bound" ? input.types.terms[self.type] : undefined;
    if (self?.kind !== "bound" || self.owner !== owner || instance?.kind !== "declared"
      || instance.definition !== owner || instance.facet !== "instance" || instance.extent !== null
      || selected !== ready && bindingVectorKey(selected) !== bindingVectorKey(ready))
      emit("binding-vector-complete", node, "An inherited field must retain the actual applied declaring class bindings.");
    return null;
  };
  for (const member of structure.selectedMembers) {
    const paid = admit({ kind: "member", instance, occurrence: member.occurrence });
    if (paid !== null) return { kind: "resource-stop", stop: paid };
    const evidence = input.memberTableOf(instance, member.occurrence);
    const table = evidence?.inventory ?? null;
    let members: TirMemberInventory | null = null;
    if (table !== null) {
      members = indexMembers(table, payNumericKey);
      if (unadmittedMemberKey !== null) return { kind: "resource-stop", stop: unadmittedMemberKey };
      const node = member.node;
      const receiver = node.kind === "PropertyAccessExpression" || node.kind === "ElementAccessExpression"
        ? typedValueOf(node.expression) : null;
      if (receiver !== null && table.receiver !== receiver.convertedType) {
        emit("member-origin", node, "member inventory does not retain the actual receiver type");
      }
    }
    const original = inventory.sourceNodes.get(member.node.id);
    const { location } = member.decision;
    if (location.kind === "accessor" || evidence?.accessors !== undefined) {
      const stopped = verifyAccessorUse(input, inventory, body, original, member.node, member.selection, evidence, members, admit, emit);
      if (stopped !== null) return { kind: "resource-stop", stop: stopped };
      if (member.selection === null) verifyMemberDecision(member.decision, member.node, members, emit, payNumericKey);
      else verifyMemberSelection(member.selection, member.node, members, emit, payNumericKey);
      if (unadmittedMemberKey !== null) return { kind: "resource-stop", stop: unadmittedMemberKey };
      continue;
    }
    if (location.kind === "method") {
      const row = admit({ kind: "row" });
      if (row !== null) return { kind: "resource-stop", stop: row };
      const call = location.call.body === body.body ? inventory.sourceNodes.get(location.call.node) : undefined;
      let callee = call?.kind === "CallExpression" ? call.expression : null;
      while (callee?.kind === "ParenthesizedExpression") {
        const read = admit({ kind: "row" });
        if (read !== null) return { kind: "resource-stop", stop: read };
        callee = callee.expression;
      }
      const source = callee?.kind === "PropertyAccessExpression" && callee === original ? originalApplication(call) : null;
      const offers = source?.candidates.kind === "available" ? candidates.get(source.candidates.value) : undefined;
      let candidate: HirCandidate | undefined;
      if (offers?.length === 1) {
        const offer = admit({ kind: "row" });
        if (offer !== null) return { kind: "resource-stop", stop: offer };
        candidate = offers[0];
      }
      const { primary, read } = member.decision;
      if (member.occurrence.kind !== "selection" || callee?.kind !== "PropertyAccessExpression" || source?.kind !== "call"
        || source.receiver !== callee.expression.id || primary === null || candidate?.declaration !== primary
        || candidate.appliedSignature.kind !== "available" || source.resolvedSignature.kind !== "available"
        || source.resolvedSignature.value === null || candidate.appliedSignature.value !== source.resolvedSignature.value
        || read === null || input.types.terms[read]?.kind !== "callable")
        emit("access-location", member.node, "a method designator requires its actual enclosing call and checked candidate");
      if (member.selection === null) verifyMemberDecision(member.decision, member.node, members, emit, payNumericKey);
      else verifyMemberSelection(member.selection, member.node, members, emit, payNumericKey);
      if (unadmittedMemberKey !== null) return { kind: "resource-stop", stop: unadmittedMemberKey };
      continue;
    }
    const binding = member.node.kind === "BindingElement" ? member.node.tsonic : null;
    if (member.node.kind === "BindingElement" && binding?.role === "field-binding") {
      const element = member.node;
      const { primary, key, location } = binding.field.decision;
      const selector = element.propertyName;
      if (selector?.kind === "NumericLiteral") {
        const name = selector.tsonic;
        const agrees = name.role === "property-name" && name.key.kind === "number" && key.kind === "number"
          && compareAdmittedMemberKeys(name.key, key, keyWork) === 0;
        if (unadmittedMemberKey !== null) return { kind: "resource-stop", stop: unadmittedMemberKey };
        if (!agrees) emit("member-origin", element, "a numeric binding selector retains its actual selected member key");
      }
      let stopped: Stop | null = null;
      const read = (reference: SourceNodeRef) => input.nodeOf(reference);
      const holding = member.occurrence.kind === "selection" && original?.kind === "BindingElement"
        && inventory.original !== undefined && primary !== null
        ? checkedSourceBindingFieldOf(inventory.original, original, key, primary, {
          bodyOf: id => boundary.bodies.get(id) ?? null, nodeOf: read, bindingOf: input.bindingOf,
          itemOf: definition => {
            stopped ??= admit({ kind: "source-declaration", definition });
            if (stopped !== null) return null;
            const reference = input.declarationSourceOf(definition);
            return reference?.kind === "item" && reference.value.owner === definition ? read(reference) : null;
          }, typeOf: type => input.types.terms[type], admit: (work, records) => {
            stopped ??= admit({ kind: "source-field-proof", work, records });
            return stopped === null;
          },
        }) : null;
      if (stopped !== null) return { kind: "resource-stop", stop: stopped };
      const inherited = checkInheritedField(element, holding?.inheritedFrom, binding.field.decision.bindings, evidence?.inheritedField);
      if (inherited !== null) return { kind: "resource-stop", stop: inherited };
      if (holding === null || holding.receiver !== table?.receiver || primary !== holding.field
        || location.kind !== "data" || location.receiver !== "by-reference" || location.check.kind !== "none"
        || binding.field.getter !== null || binding.field.setter !== null)
        emit("access-location", element, "a binding field must retain its actual checked reference and selected data field");
      if (binding.initializer !== null) {
        const target = binding.declaration;
        const local = target.kind === "local" ? body.locals[target.local.local]?.declaration : null;
        const owner = target.kind === "definition" ? target.definition : local?.kind === "item" && local.value.node === element.id ? local.value.owner : null;
        const authored = original?.kind === "BindingElement" ? original.initializer : null;
        if (owner === null || authored === null || binding.initializer !== encodeBodyId({ owner, role: "initializer", ordinal: 0 })
          || boundary.bodies.get(binding.initializer)?.root !== authored) {
          emit("nested-template-identity", element, "a binding initializer needs its actual named declaration");
        } else {
          const stop = verifyDefaultRoot(input, element, authored, { body: binding.initializer, bindings: body.bindings },
            owner, binding.storage, body.bindings.kind === "parametric" ? "template" : binding.present === null ? "unopened" : "required", admit, emit);
          if (stop !== null) return { kind: "resource-stop", stop };
        }
      }
    }
    if (member.occurrence.kind === "selection" && original?.kind === "PropertyAccessExpression" && inventory.original !== undefined) {
      if (original.tsonic.role === "assignment-target" && original.tsonic.place.kind === "available"
        && original.tsonic.place.value.base.kind === "receiver") {
        const storage = checkedMemberStorageOf(original);
        const selected = member.node.kind === "PropertyAccessExpression" && member.node.tsonic.role === "assignment-target"
          ? member.node.tsonic.access : null;
        if (storage === null || selected === null || selected.kind !== original.tsonic.access
          || selected.storage !== storage.write || member.decision.write !== storage.write
          || (selected.kind === "read-write" && (selected.read !== storage.read || member.decision.read !== storage.read)))
          emit("access-location", member.node, "reference-held field assignment must retain its actual checked write and reached read types");
      }
      const { location, primary } = member.decision;
      const receiver = table === null ? undefined : input.types.terms[table.receiver];
      if (location.kind === "static" || receiver?.kind === "declared" && receiver.facet === "value") {
        const actual = fields.staticField(original.id);
        const stopped = fields.stop();
        if (stopped !== null) return { kind: "resource-stop", stop: stopped };
        if (location.kind === "static"
          ? actual === null || primary !== actual.field.owner || location.field.owner !== actual.field.owner || location.field.node !== actual.field.node
            || location.qualifier !== actual.qualifier || table?.receiver !== actual.carrier
          : actual !== null)
          emit("access-location", member.node, "class static access must retain its actual declaring field and qualifier");
      }
      const holding = location.kind === "static" ? null : fields.field(original);
      const stopped = fields.stop();
      if (stopped !== null) return { kind: "resource-stop", stop: stopped };
      const inherited = checkInheritedField(member.node, holding?.inheritedFrom, member.decision.bindings, evidence?.inheritedField);
      if (inherited !== null) return { kind: "resource-stop", stop: inherited };
      if (holding !== null) {
        let sameReceiver = table?.receiver === holding.receiver;
        if (holding.kind === "call-result") {
          const entered = admit({ kind: "source-field-proof", work: 4, records: 0 });
          if (entered !== null) return { kind: "resource-stop", stop: entered };
          const source = holding.call.body === body.body ? inventory.sourceNodes.get(holding.call.node) : undefined;
          const actual = source === undefined ? undefined : inventory.typedOfSource.get(source);
          const selected = actual?.kind === "CallExpression" ? applicationOf(actual) : null;
          const sourceReceiver = inventory.typedOfSource.get(original.expression);
          const typed = member.node.kind === "PropertyAccessExpression" ? member.node.expression : null;
          const result = selected?.kind === "decided" ? selected.decision.callee.decision.result : null;
          const typedCarrier = table === null ? undefined : input.types.terms[table.receiver];
          sameReceiver = typed !== null && typed === sourceReceiver && typedValueOf(typed)?.convertedType === table?.receiver
            && result !== null && (holding.parent !== null || result === table?.receiver)
            && typedCarrier?.kind === "declared" && typedCarrier.facet === "instance" && typedCarrier.extent === null
            && typedCarrier.definition === holding.declaration;
        } else if (!sameReceiver && table !== null && body.bindings.kind === "instantiated") {
          const paid = admit({ kind: "source-field-proof", work: 1, records: 6 });
          if (paid !== null) return { kind: "resource-stop", stop: paid };
          const image = verifyBoundReferenceImage(input, body.body, member.node.origin,
            { types: [holding.receiver], signatures: [] }, { types: [table.receiver], signatures: [] }, body.bindings.bindings, admit);
          if (image !== null && image !== false) return { kind: "resource-stop", stop: image };
          sameReceiver = image === null;
        }
        if (!sameReceiver || primary !== holding.field || location.kind !== "data"
          || location.receiver !== "by-reference" || location.check.kind !== "none")
          emit("access-location", member.node, "ordinary object parameter access must retain its actual reference-held field");
        if (holding.presence !== null && original.tsonic.role === "value") {
          const read = original.tsonic.value.views.read;
          if (read.kind === "available" && read.value === holding.presence.present) {
            const narrowing = typedValueOf(member.node)?.narrowing;
            if (narrowing?.kind !== "narrowed" || narrowing.source !== holding.presence.storage || narrowing.result !== holding.presence.present
              || narrowing.failure !== input.selectedNativeFacts.absentAccessFailure)
              emit("refinement-destination", member.node, "an optional reference payload requires its actual selected presence check");
          }
        }
      } else if (location.kind === "data" && location.receiver === "by-reference") {
        let path = fields.missing();
        if (!path && table !== null && input.types.terms[table.receiver]?.kind === "shape") {
          let receiver = original.expression;
          while (receiver.kind === "ParenthesizedExpression") {
            const read = admit({ kind: "row" });
            if (read !== null) return { kind: "resource-stop", stop: read };
            receiver = receiver.expression;
          }
          path = receiver.kind === "PropertyAccessExpression";
        }
        if (path) emit("access-location", member.node, "reference-held access requires its independently qualified source declarations");
      }
    }
    if (member.selection === null) verifyMemberDecision(member.decision, member.node, members, emit, payNumericKey);
    else verifyMemberSelection(member.selection, member.node, members, emit, payNumericKey);
    if (unadmittedMemberKey !== null) return { kind: "resource-stop", stop: unadmittedMemberKey };
  }
  return { kind: "complete", violations };
}

export const verifyTypedBody: VerifyTir = (input, admit) => {
  if ("module" in input) {
    const membership = publicationMembership(input, admit);
    const owner = { kind: "chapter", input, membership } satisfies BodyVerificationOwner<object>;
    return body => verifyBody(owner, body, admit);
  }
  const owner = { kind: "private", input } satisfies BodyVerificationOwner<object>;
  return body => verifyBody(owner, body, admit);
};

export const verifyTypedModule: VerifyTirModule = (input, module, admit) => {
  const previous = admit({ kind: "prior" });
  if (previous !== null) return { kind: "resource-stop", stop: previous };
  const violations: Violation<TirRule, TirNodeSite>[] = [];
  const emitted = new Set<string>();
  const appendViolation: TirOccurrenceEmit = (rule, node, message) => {
    const subject = node === null ? module.tree.root : node;
    violations.push({ rule, site: { kind: "node", module: subject.origin.module, node: subject.id },
      detail: [{ kind: "text", value: message }] });
  };
  const emit: TirOccurrenceEmit = (rule, node, message) => {
    const key = encodeKey([rule, node === null ? module.tree.root.id : node.id, message]);
    if (!emitted.has(key)) { emitted.add(key); appendViolation(rule, node, message); }
  };
  if (module.module !== input.module.module || module.module !== input.source.module || module.tree !== input.module.tree) {
    emit("module-node-identity", module.tree.root, "module tree does not retain its actual source and publication identity");
  }
  const required = verifyChapterRoles(input, module, admit, emit);
  if (required !== null) return { kind: "resource-stop", stop: required };
  if (module.bodies.length !== input.module.bodies.length) {
    emit("template-shared-once", null, "chapter does not retain the complete independently required body inventory");
  }
  const membership = publicationMembership(input, admit);
  const setup = admit({ kind: "retain-publication-entry" });
  if (setup !== null) return { kind: "resource-stop", stop: setup };
  const found = new Set<TirBody>();
  const stops = new Set<NodeId>();
  for (let position = 0; position < module.bodies.length; position += 1) {
    const row = admit({ kind: "row" });
    if (row !== null) return { kind: "resource-stop", stop: row };
    const body = module.bodies[position];
    if (body === undefined) throw new TypeError(`ir-tir: sparse vector at $module["bodies"][${position}]`);
    const member = membership(body, emit);
    if (member !== null) return { kind: "resource-stop", stop: member };
    const geometry = verifyLayoutBody(input, body, admit, emit);
    if (geometry !== null) return { kind: "resource-stop", stop: geometry };
    if (found.has(body)) emit("template-shared-once", null, "chapter repeats an independently required body");
    else {
      const retain = admit({ kind: "retain-publication-entry" });
      if (retain !== null) return { kind: "resource-stop", stop: retain };
      found.add(body);
    }
    stops.add(body.root.id);
  }
  const structure = inspectTirStructure(module, createTirVisitPlans(), stops);
  for (const node of structure.excluded)
    emit("kind-children-shape", node, "An excluded source expression cannot occupy a Typed syntax slot.");
  const moduleNodes = chapterNodes(module, emit);
  verifyCanonicalTemplates(input, module, moduleNodes, emit);
  const sourceNodes = new Map<NodeId, HirNode>();
  for (const node of indexSyntaxTree<CheckedPhase>(input.source.tree)) sourceNodes.set(node.id, node);
  verifyClosedReferences(module.tree.root, structure, input.types, input.diagnostics, emit);
  verifyQualifiedReferences(input, null, structure, emit);
  const declarationOf = declarationInventory(input);
  verifyScalarReferences(structure, sourceNodes, declarationOf, emit);
  const sourceNode = (id: NodeId) => sourceNodes.get(id);
  for (const node of structure.nodes) {
    const original = sourceNode(node.id);
    if (node.kind === "VariableDeclaration") {
      const stop = verifyPatternBinding(node, original, sourceNode, input.types, admit, emit);
      if (stop !== null) return { kind: "resource-stop", stop };
    }
    const arrayAnnotation = verifyNativeArrayAnnotation(node, original, input.types, admit, emit);
    if (arrayAnnotation !== null) return { kind: "resource-stop", stop: arrayAnnotation };
    const receiver = verifyInstanceReceiver(node, original, input.types, null, admit, emit);
    if (receiver !== null) return { kind: "resource-stop", stop: receiver };
    verifyOccurrenceRole(node, original, emit);
  }
  verifyBodylessParameters(input, structure.nodes, sourceNodes, emit);
  const names = verifyDeclarationNames(structure.nodes, sourceNodes, sourceClassQualifierOf(input, admit), admit, emit);
  if (names !== null) return { kind: "resource-stop", stop: names };
  const target: TirBindingTarget = { kind: "module", module: module.module };
  const types = verifyTypePayload(input, target, structure, visit => input.bindingScopesOf(target, module, visit),
    declarationOf, emit, appendViolation, admit);
  return types === null ? { kind: "complete", violations } : { kind: "resource-stop", stop: types };
};
