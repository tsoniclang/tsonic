import type { CheckerDiagnosticRef, Diagnostic, Result } from "../diag/contract.js";
import type { BodyId, CandidateListId, DefId, LocalId, LocalRef, NodeId, NodeRef, Origin, SourceNodeRef, TyId } from "../ids/contract.js";
import type { BindingScope, BindingVector, CategoryEvidence, LiteralValue, Signature, SignatureRequest, TypePublicationStop, TypeTerm } from "../ir-types/contract.js";
import type { BindingPattern, CallExpression, CapturedFact, ClassDeclaration, EnumMember, Expression, ForInOrOfStatement, HirApplication, HirBody, HirExecutionChannel, HirCallableEndpoint, HirCandidateList, HirIteration, HirLocal, HirNode, HirParam, HirResolution, CheckedPhase, NewExpression, TypeNode, VariableDeclaration } from "../ir-hir/contract.js";
import type { ApplicationClosure, AuthoredExecutableOffers, BoundMethodCallee, CallConstraint, CheckedConstruction, ClosureCapture, ClosureConstraint, ConditionalConstraint, Constraint, ConstraintSet, ConstructConstraint, DefaultConstraint, EqualityConstraint, ExtentConstraint, FlowConstraint, IndexConstraint, InferenceCandidateList, InferenceGroup, InferenceValue, InferenceVariable, InferredPartType, InferredSignaturePart, LiteralConstraint, LiteralConstructionConstraint, LiteralPart, MemberConstraint, ProtocolConstraint, ExpressionOperatorConstraint, WrittenOperatorConstraint } from "../ir-infer/contract.js";
import type { PropertyChainRole, StringSearchConstraint } from "../ir-infer/contract.js";
import type { ConstraintsOf, ConstraintsPaused, ConstraintsRequest, DiscoveredCandidates, GroupConstraints, InferenceInputs, InferStep, ResumeConstraintsOf, SelectionConstraintContext } from "./contract.js";
import { hostDiagnosticCode, requirePresent, resourceLimitDiagnostic } from "../diag/index.js";
import { decodeBodyId, withAdmittedIntegerWidth } from "../ids/index.js";
import { admitTypePublicationStep, findMemberByKey, fixedFormalCount, internType, internTypeGraph, isNativeBinaryFloatPrimitive, isNativeIntegerPrimitive, nativeNumericPeerOf, isNominalInstance, optionalValueDomainOf, readSignature, readType, rigidBindings,
  refuseTypeConstruction, signatureRequestKey, verifyDirectNativeSignature, viewTypes } from "../ir-types/index.js";
import { inferredPartKey, inferredPartsOf } from "../ir-infer/index.js";
import { checkedReferenceConstructionOf, ordinaryObjectRepresentation } from "../ir-hir/index.js";
import { checkedApiBodyOrdinalOf, checkedCallableBodyOf, checkedClassCallQualifierOf, checkedResultLiteralOf, checkedMemberKeyOf, checkedUnsafeScopeOf, sameCheckedMemberTarget } from "../ir-hir/index.js";
import { binaryOperatorOf, checkedBindingKeyOf, checkedCatchClassViewOf, checkedGuardedReadOf, checkedContextualTupleAssertionOf, checkedIterationOwnerOf, checkedLayoutConstructionOf, checkedLayoutRoleOf, checkedMemberStorageOf, checkedSourceObjectFieldsOf, checkedVariableStorageOf, compoundAssignmentOperatorOf, prefixOperatorOf, readWriteRootStorageOf, resolveAdmittedModuleBinding, resolveModuleBinding, shortCircuitOperatorOf, unparenthesizedExpression, visitCheckedClassKeys, visitCheckedInferredTupleProducts, writableRootStorageOf } from "../ir-hir/index.js";
import { checkedArgumentOperandOf, checkedArgumentPlacementOf, checkedNamespaceCallDesignatorOf } from "../ir-hir/index.js";
import { callerDefect, notInferredYet, validateInferenceLimits } from "./frontier.js";
import { authoredInitializerOf, bindingDefaultOf, checkedInferredDefaultFormal, checkedVoidCompletion, isLayoutOperand, layoutOperandCompletion, ownSignatureRequest } from "./own-signature.js";
import { candidateEndpoint, candidateEndpoints, endpointRequest, endpointsOf, inferredNumberInputs, unavailableCandidate } from "./candidates.js";
import { compoundStorageInitializer, immutableStorageInitializer } from "./storage-carrier.js";
import type { StorageInitializer } from "./storage-carrier.js";
import { visitBodyCaptureEvidence } from "./captures.js";
import { callCallbackContext } from "./callback-context.js";
import type { CallCallbackContext } from "./callback-context.js";

const PORT = "ConstraintsOf";
const RESUME = "ResumeConstraintsOf";
const TEMPLATE: BindingVector = { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] };

type Output = InferStep<GroupConstraints, ConstraintsRequest, ConstraintsPaused>;
type FormCutRequest = Extract<ConstraintsRequest, { readonly kind: "form-cut" }>;
type Slot = TyId | { readonly part: InferredSignaturePart };
type Refusal = Extract<Result<never>, { readonly kind: "refused" }>;

function layoutQuotation(node: HirNode) {
  if ((node.kind === "ObjectLiteralExpression" || node.kind === "ArrayLiteralExpression") && node.tsonic.role === "layout-quote")
    return node.tsonic;
  return node.kind === "ArrowFunction" && "role" in node.tsonic ? node.tsonic : null;
}

interface ParameterPosition {
  readonly parameter: HirParam;
  readonly index: number;
}
type ParameterIndex = Map<BodyId, ReadonlyMap<LocalId, ParameterPosition>>;
type DraftProperty = Omit<Extract<LiteralPart, { readonly kind: "property" }>, "type"> & { readonly type: Slot };
type DraftLiteralPart = DraftProperty
  | (Omit<Extract<LiteralPart, { readonly kind: "property-spread" }>, "type"> & { readonly type: Slot })
  | (Omit<Extract<LiteralPart, { readonly kind: "element" }>, "type"> & { readonly type: Slot })
  | (Omit<Extract<LiteralPart, { readonly kind: "spread" }>, "type"> & { readonly type: Slot });
type DraftArgument = Omit<CallConstraint["application"]["arguments"][number], "type" | "closure" | "flowTarget"> & {
  readonly type: Slot;
  readonly closure: BodyId | null;
  flowTarget: TyId | null;
};
type DraftCapture = Omit<ClosureCapture, "type"> & { readonly type: Slot };
type DraftApplication = (Omit<CallConstraint, "application"> | Omit<ConstructConstraint, "application">) & {
  readonly application: Omit<CallConstraint["application"], "callee" | "arguments" | "receiver"> & {
    readonly callee: Slot;
    readonly receiver: { readonly occurrence: NodeRef; readonly type: Slot } | null;
    readonly arguments: readonly DraftArgument[];
  };
};
type DraftConstraint =
  | Omit<FlowConstraint, "from" | "to"> & { readonly from: Slot; readonly to: Slot }
  | Omit<EqualityConstraint, "left"> & { readonly left: Slot }
  | Omit<WrittenOperatorConstraint, "operands" | "result"> & { readonly operands: readonly Slot[]; readonly result: Slot }
  | (Omit<ExpressionOperatorConstraint, "operands" | "result"> | Omit<ConditionalConstraint, "operands" | "result">) & { readonly operands: readonly Slot[]; readonly result: Slot }
  | Omit<ExtentConstraint, "operands" | "result"> & { readonly operands: readonly Slot[]; readonly result: Slot }
  | Omit<StringSearchConstraint, "operands" | "result"> & { readonly operands: readonly Slot[]; readonly result: Slot }
  | Omit<MemberConstraint, "receiver" | "result"> & { readonly receiver: Slot; readonly result: Slot }
  | Omit<IndexConstraint, "receiver" | "key"> & { readonly receiver: Slot; readonly key: Slot }
  | Omit<LiteralConstraint, "destination"> & { readonly destination: Slot }
  | Omit<LiteralConstructionConstraint, "parts"> & { readonly parts: readonly DraftLiteralPart[] }
  | Omit<ClosureConstraint, "captures" | "completion"> & { readonly captures: readonly DraftCapture[]; readonly completion: Slot }
  | DraftApplication | DefaultConstraint | ProtocolConstraint
  | Omit<ProtocolConstraint, "protocol" | "subject"> & { readonly protocol: "await"; readonly subject: Slot };

interface DraftEvidence {
  readonly type: Slot;
  readonly node: HirNode;
  readonly component: SourceNodeRef;
  readonly immutableNumber?: Extract<LiteralValue, { readonly kind: "number" }>;
}

interface Draft {
  readonly body: HirBody;
  readonly typeOf: Map<NodeId, Slot>;
  readonly scope: BindingScope;
  readonly bindings: BindingVector;
  readonly candidates: ReadonlyMap<CandidateListId, InferenceCandidateList>;
  readonly authored: DiscoveredCandidates["authored"];
  readonly variables: InferenceVariable[];
  readonly constraints: DraftConstraint[];
  readonly evidence: DraftEvidence[];
  readonly captures: DraftCapture[];
}

interface CarrierDemand {
  readonly draft: Draft;
  readonly occurrence: NodeRef;
  readonly initializer: StorageInitializer;
  readonly operand: Expression<CheckedPhase>;
  readonly type: Slot;
}

interface Generation {
  readonly deps: InferenceInputs;
  readonly group: InferenceGroup;
  readonly parts: ReadonlyMap<BodyId, readonly InferredSignaturePart[]>;
  readonly partTypes: Map<string, TyId>;
  readonly ownParts: ReadonlySet<string>;
  readonly ownDefinitions: ReadonlySet<DefId>;
  readonly signatures: ReadonlyMap<string, Signature>;
  readonly parameters: ParameterIndex;
  readonly outsideParts: ReadonlyMap<string, InferredPartType>;
  readonly selectionContexts: SelectionConstraintContext[];
  readonly directLiterals: Map<BodyId, { readonly node: NodeId; readonly type: TyId }>;
  readonly carrierDemands: CarrierDemand[];
  callbackContexts: Map<BodyId, CallCallbackContext> | null;
  callbackInputs: Map<BodyId, ApplicationClosure> | null;
  nextVariable: number;
}

interface Walk {
  readonly generation: Generation;
  readonly draft: Draft;
  readonly signature: Signature | undefined;
  readonly typeOf: Map<NodeId, Slot>;
  readonly operators: Map<NodeId, TyId>;
  readonly returnPart: InferredSignaturePart | undefined;
  bindingProducts: Set<ArrayNode> | null;
  returnedOperand: boolean;
  bareReturn: Origin | null;
}

type Frame = { readonly node: HirNode; readonly readWriteTarget: boolean; readonly caseSubject?: Expression<CheckedPhase>;
  readonly authoredCallee?: true; readonly methodCallee?: BoundMethodCallee; readonly argumentPlacement?: true;
  readonly chainContinues?: true; readonly returnPosition?: true } &
  ({ readonly kind: "enter"; readonly statementList: boolean;
    readonly nativeDefault: "none" | "owned" | "operand" | "fallback" | TyId }
    | { readonly kind: "leave"; readonly selectionTarget?: TyId; readonly inferredNumbers?: ReadonlyMap<NodeId, TyId> }
    | { readonly kind: "array-leave"; readonly header: ArrayHeader });

type ArrayNode = Extract<HirNode, { readonly kind: "ArrayLiteralExpression" }>;
type Tuple = Extract<TypeTerm, { readonly kind: "tuple" }>;
interface ArrayHeader {
  readonly kind: "array-header";
  readonly node: ArrayNode;
  readonly source: TyId;
  readonly destination: TyId | null;
  readonly tuple: { readonly source: Tuple; readonly destination: Tuple } | null;
  readonly inferredResult: TyId | null;
}

export const constraintsOf: ConstraintsOf = (deps, group) => {
  validateInferenceLimits(PORT, deps.limits, deps.graph);
  if (group.bodies.length === 0) return callerDefect(PORT, "a constraint invocation requires a nonempty group");
  const requests: ConstraintsRequest[] = [];
  const requestBodies: BodyId[] = [];
  const ownDefinitions = new Set(group.signatures.map(part => part.definition));
  const ownParts = new Set(group.signatures.map(inferredPartKey));
  const requestedParts = new Set<string>();
  const requestedSignatures = new Set<string>();
  const eligibleCandidates: DiscoveredCandidates[] = [];
  const parameters: ParameterIndex = new Map();
  const originalDiagnostics = new Set<Diagnostic>();
  const stopInspection = (stop: TypePublicationStop, origin: Origin): Output => {
    const refusal = refuseTypeConstruction(deps.typeWork, stop, origin, { query: "constraintsOf", key: group.id });
    return { kind: "done", value: originalDiagnostics.size === 0 ? refusal
      : { kind: "refused", diagnostics: [refusal.diagnostics[0], ...originalDiagnostics] } };
  };
  const pauseForCut = (cut: FormCutRequest): Output => {
    const pending: readonly [FormCutRequest] = [cut];
    return { kind: "paused", requests: pending,
      paused: { group, requestBodies: [cut.at.body], requests: pending, eligibleCandidates }, earned: [...originalDiagnostics] };
  };
  const requestPart = (body: BodyId, part: InferredSignaturePart): void => {
    const key = inferredPartKey(part);
    if (ownParts.has(key) || requestedParts.has(key)) return;
    requestedParts.add(key);
    requests.push({ kind: "inferred-part", part });
    requestBodies.push(body);
  };
  const inspectBinding = (body: BodyId, local: LocalRef): void => {
    const reference = deps.hirBody(local.body).locals[local.local]?.declaration;
    if (reference?.kind === "item" && deps.cuts.declaration(reference.value.owner) !== null) return;
    const binding = localBinding(deps, local);
    if (binding.local.role === "catch") {
      if (binding.local.checkerSlot.kind === "unavailable") collectOriginalFact(deps, binding.local.checkerSlot, originalDiagnostics);
      return;
    }
    const declared = binding.declaration.tsonic.declaredType;
    if (declared.kind === "unavailable" && declared.reason === "checker-error") {
      collectOriginalFact(deps, declared, originalDiagnostics);
      return;
    }
    if (originalDiagnostics.size !== 0) return;
    if (declared.kind !== "available")
      return notInferredYet(PORT, "the actual declaration type availability of a local", binding.declaration.origin);
    if (declared.value === null) requestPart(body, { definition: binding.definition, part: { kind: "variable" } });
  };
  const signatureRequest = (body: BodyId, request: Extract<ConstraintsRequest, { readonly kind: "declaredSignatureOf" }>): void => {
    const key = signatureRequestKey(request.request);
    if (requestedSignatures.has(key)) return;
    requestedSignatures.add(key);
    requests.push(request);
    requestBodies.push(body);
  };
  for (const reference of group.bodies) {
    const body = deps.hirBody(reference);
    if (body.body !== reference) return callerDefect(PORT, "a checked body belongs to another complete body identity");
    const identity = decodeBodyId(reference);
    const role = identity.kind === "decoded" ? identity.value.role : null;
    const owner = (originalDiagnostics.size === 0 || role === "initializer" || role === "default-argument" || role === "field-initializer")
      && role !== "layout-operand"
      ? deps.itemOf(body.owner) : null;
    const initializer = authoredInitializerOf(body, owner);
    if (initializer !== null && initializer.kind !== "EnumMember") {
      if (body.initializerDiagnostics !== undefined) {
        const stopped = collectDemandedDiagnostics(deps, body.initializerDiagnostics, originalDiagnostics);
        if (stopped !== null) return stopInspection(stopped, initializer.origin);
      }
      const read = admitTypePublicationStep(deps.typeWork, 1);
      if (read !== null) return stopInspection(read, initializer.origin);
      const annotation = initializer.type;
      const fact = annotation?.tsonic.type;
      if (annotation !== null && fact?.kind === "unavailable" && fact.reason === "checker-error") {
        const admitted = admitTypePublicationStep(deps.typeWork, fact.causes.length);
        if (admitted !== null) return stopInspection(admitted, annotation.origin);
        collectOriginalFact(deps, fact, originalDiagnostics);
      }
    }
    if (originalDiagnostics.size === 0) {
      const request = ownSignatureRequest(body, owner, PORT, ownDefinitions);
      if (request !== null) signatureRequest(reference, request);
      else if (owner !== null && ownDefinitions.has(body.owner))
        for (const part of inferredPartsOf(body.owner, owner)) requestPart(reference, part);
    }
    for (const local of body.locals)
      if (local.role === "binding") inspectBinding(reference, { body: reference, local: local.id });
    for (const capture of body.captures) {
      if (originalDiagnostics.size !== 0) break;
      const owner = deps.hirBody(capture.body);
      const selected = parametersOf(parameters, owner).get(capture.local);
      const local = owner.locals[capture.local];
      const captured = local?.declaration;
      if (captured?.kind === "item" && deps.structuralCuts.declaration(captured.value.owner))
        return pauseForCut({ kind: "form-cut", definition: captured.value.owner, at: { body: reference, node: body.root.id } });
      if (selected === undefined) {
        if (local?.role === "binding") inspectBinding(reference, capture);
        continue;
      }
      const declaration = parameterDeclaration(deps, owner, selected.parameter, local);
      const checked = declaration.tsonic.declaredType;
      if (checked.kind === "unavailable" && checked.reason === "checker-error") {
        collectOriginalFact(deps, checked, originalDiagnostics);
        continue;
      }
      if (checked.kind !== "available") return notInferredYet(PORT, "the actual captured parameter type availability", declaration.origin);
      if (checked.value !== null || selected.parameter.initializer === null) continue;
      requestPart(reference, { definition: owner.owner, part: { kind: "parameter-initializer", index: selected.index } });
    }
    const inspected = inspectCheckedExecution(deps, body, originalDiagnostics, part => requestPart(reference, part),
      request => signatureRequest(reference, { kind: "declaredSignatureOf", request }));
    if (inspected.kind === "form-cut") return pauseForCut(inspected);
    if (inspected.kind === "resource-limit") return stopInspection(inspected, body.root.origin);
    const lists = inspected.lists;
    eligibleCandidates.push(inspected);
    if (originalDiagnostics.size !== 0) continue;
    for (const list of lists) {
      if (inspected.selectedApplication?.(list) !== undefined) continue;
      for (const candidate of list.candidates) {
        if (unavailableCandidate(candidate) !== null) continue;
        const { advertised, api } = candidateEndpoints(deps, candidate);
        if (candidate.bindings.kind !== "available") return callerDefect(PORT, "a candidate must retain its actual complete bindings");
        signatureRequest(reference, { kind: "declaredSignatureOf", request: endpointRequest(deps, advertised,
          { kind: "instantiated", bindings: candidate.bindings.value }) });
        if (advertised !== api) signatureRequest(reference, { kind: "declaredSignatureOf", request: endpointRequest(deps, api,
          { kind: "instantiated", bindings: candidate.bindings.value }) });
      }
    }
  }
  if (originalDiagnostics.size !== 0) {
    const [first, ...rest] = originalDiagnostics;
    return { kind: "done", value: { kind: "refused", diagnostics: [present(first, "the actual original checker refusal"), ...rest] } };
  }
  const [first, ...rest] = requests;
  if (first === undefined) return generate(deps, group, new Map(), [], eligibleCandidates);
  const pending: readonly [ConstraintsRequest, ...ConstraintsRequest[]] = [first, ...rest];
  return { kind: "paused", requests: pending, paused: { group, requestBodies, requests: pending, eligibleCandidates }, earned: [] };
};

export const resumeConstraintsOf: ResumeConstraintsOf = (deps, paused, answers) => {
  validateInferenceLimits(RESUME, deps.limits, deps.graph);
  if (answers.length !== paused.requests.length)
    return callerDefect(RESUME, `${answers.length} answers for ${paused.requests.length} requests`);
  if (paused.requestBodies.length !== paused.requests.length)
    return callerDefect(RESUME, "every pending semantic request must retain its actual requesting body");
  const members = new Set(paused.group.bodies);
  const signatures = new Map<string, Signature>();
  const outsideParts: InferredPartType[] = [];
  for (const [index, request] of paused.requests.entries()) {
    const body = present(paused.requestBodies[index], "the actual requesting body");
    if (!members.has(body)) return callerDefect(RESUME, "a pending semantic request belongs to a body outside its actual group");
    const answer = present(answers[index], "an actual semantic request answer");
    if (request.kind === "inferred-part") {
      if (!("part" in answer) || inferredPartKey(answer.part) !== inferredPartKey(request.part))
        return callerDefect(RESUME, "an outside-part answer must retain the actual requested part identity");
      const origin = answer.origin;
      if (origin === undefined || origin.position.kind !== "inference-variable"
        || origin.request.key !== origin.position.group || origin.position.group === paused.group.id
        || !Number.isSafeInteger(origin.position.variable) || origin.position.variable < 0 || Object.is(origin.position.variable, -0))
        return callerDefect(RESUME, "an outside part requires its actual different group's finalized variable origin");
      outsideParts.push(answer);
    } else {
      if (request.kind !== "declaredSignatureOf" || !("kind" in answer) || answer.kind !== "declaredSignatureOf")
        return callerDefect(RESUME, "a signature request requires its signature answer");
      const key = signatureRequestKey(request.request);
      if (signatures.has(key)) return callerDefect(RESUME, "a complete signature request was repeated in one pause");
      if (answer.value.declaration !== request.request.definition)
        return callerDefect(RESUME, "a signature answer must retain the actual requested declaration");
      signatures.set(key, answer.value);
    }
  }
  return generate(deps, paused.group, signatures, outsideParts, paused.eligibleCandidates);
};

function ownedParts(deps: InferenceInputs, group: InferenceGroup): ReadonlyMap<BodyId, readonly InferredSignaturePart[]> {
  const parts = new Map<BodyId, InferredSignaturePart[]>();
  const members = new Set(group.bodies);
  for (const part of group.signatures) {
    const owner = deps.itemOf(part.definition);
    let target: BodyId | null;
    switch (owner.kind) {
      case "FunctionDeclaration": case "FunctionExpression": case "ArrowFunction":
      case "MethodDeclaration": case "GetAccessor": case "SetAccessor": case "Constructor": {
        if (!("body" in owner.tsonic))
          return callerDefect(PORT, "a nonexecuting field selector cannot produce an inferred part");
        if (part.part.kind === "parameter-initializer") {
          const first = owner.parameters.nodes[0];
          const receiver = first?.name.kind === "Identifier" && first.name.text === "this" ? 1 : 0;
          target = owner.parameters.nodes[part.part.index + receiver]?.tsonic.initializer ?? null;
        } else target = owner.tsonic.body;
        break;
      }
      case "VariableDeclaration": case "PropertyDeclaration": case "EnumMember":
        target = "initializer" in owner.tsonic ? owner.tsonic.initializer : null;
        break;
      default: return callerDefect(PORT, "an inferred part belongs to no actual executable declaration");
    }
    if (target === null || !members.has(target)) return callerDefect(PORT, "an inferred part has no producer execution in its group");
    const own = parts.get(target) ?? [];
    own.push(part);
    parts.set(target, own);
  }
  return parts;
}

function generate(deps: InferenceInputs, group: InferenceGroup, signatures: ReadonlyMap<string, Signature>, outsideParts: readonly InferredPartType[],
  eligibleCandidates: readonly DiscoveredCandidates[]): Output {
  const generation: Generation = { deps, group, parts: ownedParts(deps, group), partTypes: new Map(), nextVariable: 0, selectionContexts: [],
    ownParts: new Set(group.signatures.map(inferredPartKey)), ownDefinitions: new Set(group.signatures.map(part => part.definition)), signatures, parameters: new Map(),
    outsideParts: new Map(outsideParts.map(part => [inferredPartKey(part.part), part])), directLiterals: new Map(), carrierDemands: [],
    callbackContexts: null, callbackInputs: null };
  const drafts: Draft[] = [];
  for (const [position, reference] of group.bodies.entries()) {
    const body = deps.hirBody(reference);
    const discovered = present(eligibleCandidates[position], "the body's eligible candidate rows");
    const candidates = readyCandidates(generation, discovered);
    if (candidates.kind === "resource-limit") return { kind: "done", value: refuseTypeConstruction(deps.typeWork, candidates,
      body.root.origin, { query: "constraintsOf", key: group.id }) };
    const scope = deps.bindingScopeOf(body.owner);
    drafts.push({ body, scope, bindings: rigidBindings(scope), candidates: new Map(candidates.value.map(list => [list.id, list])),
      authored: discovered.authored,
      typeOf: new Map(), variables: [], constraints: [], evidence: [], captures: [] });
  }
  if (drafts.length > 1) {
    const before = admitTypePublicationStep(deps.typeWork, 1 + drafts.length, 1 + drafts.length);
    const unit = { query: "constraintsOf", key: group.id };
    const first = present(drafts[0], "the first actual generated execution").body;
    if (before !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, before, first.root.origin, unit) };
    const groupBodies = new Map(drafts.map(({ body }) => [body.body, body]));
    for (const { body } of drafts) {
      for (let position = 0; position < body.nestedBodies.length; ++position) {
        const entered = admitTypePublicationStep(deps.typeWork);
        if (entered !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, entered, body.root.origin, unit) };
        const identity = present(body.nestedBodies[position], "the actual nested execution identity");
        const lookup = admitTypePublicationStep(deps.typeWork, identity.length);
        if (lookup !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, lookup, body.root.origin, unit) };
        const child = groupBodies.get(identity);
        if (child === undefined) continue;
        const context = callCallbackContext(deps, body, child);
        if (context === null) continue;
        if ("kind" in context) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, context, child.root.origin, unit) };
        const store = admitTypePublicationStep(deps.typeWork, 1 + identity.length, generation.callbackContexts === null ? 2 : 1);
        if (store !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, store, child.root.origin, unit) };
        const contexts = generation.callbackContexts ??= new Map();
        if (contexts.has(identity)) return callerDefect(PORT, "a contextual callback must have only its one reached creator");
        contexts.set(identity, context);
      }
    }
  }
  for (const draft of drafts) {
    const { body } = draft;
    const reference = body.body;
    const own = ownSignatureRequest(body, isLayoutOperand(body) ? null : deps.itemOf(body.owner), PORT, generation.ownDefinitions);
    const owned = generation.parts.get(reference) ?? [];
    const returnPart = owned.find(part => part.part.kind === "return");
    const walk: Walk = { generation, draft, signature: own === null ? undefined : signatures.get(signatureRequestKey(own.request)),
      typeOf: draft.typeOf, operators: new Map(), returnPart, bindingProducts: null, returnedOperand: false, bareReturn: null };
    const inferReturn = returnPart !== undefined;
    const concise = body.root.kind !== "Block" && body.root.kind !== "SourceFile" && (inferReturn || own !== null);
    const inferInitializer = owned.some(part => part.part.kind === "variable" || part.part.kind === "field" || part.part.kind === "parameter-initializer"
      || part.part.kind === "enum-member-value");
    for (const part of owned) {
      const diagnostic = allocate(walk, { kind: "signature", signature: part, occurrence: refOf(walk, body.root) });
      if (diagnostic !== null) return refused(diagnostic);
    }
    const context = generation.callbackContexts?.get(reference);
    if (context !== undefined) {
      const unit = { query: "constraintsOf", key: group.id };
      const setup = admitTypePublicationStep(deps.typeWork, 1 + reference.length, generation.callbackInputs === null ? 4 : 3);
      if (setup !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, setup, body.root.origin, unit) };
      const formals: ApplicationClosure["formals"][number][] = [];
      for (const input of context.formals) {
        const paid = admitTypePublicationStep(deps.typeWork, 2, 3);
        if (paid !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, paid, body.root.origin, unit) };
        const variable = generation.nextVariable;
        const diagnostic = allocate(walk, { kind: "local", local: input.local, occurrence: refOf(walk, body.root) });
        if (diagnostic !== null) return refused(diagnostic);
        formals.push({ position: input.position, declaration: input.declaration, local: input.local,
          type: internType(deps.types, { kind: "open", group: group.id, variable }), binding: input.binding });
      }
      (generation.callbackInputs ??= new Map()).set(reference, { body: reference, captureFree: body.captures.length === 0, formals });
    }
    if (body.captures.length !== 0) {
      const refusal = captureSlots(walk, body, body.root, draft.captures, null);
      if (refusal !== undefined) return { kind: "done", value: refusal };
    }
    const pending: Frame[] = [{ kind: "enter", node: body.root, statementList: false,
      ...(concise ? { returnPosition: true } : {}),
      nativeDefault: inferInitializer || concise && inferReturn ? "owned" : "none", readWriteTarget: false }];
    for (let frame = pending.pop(); frame !== undefined; frame = pending.pop()) {
      if (frame.kind === "enter") {
        if (deps.cuts.syntax(frame.node) !== null) continue;
        const node = frame.node;
        if (moduleClass(body, node)) {
          const keys = classKeyRoots(deps, node);
          if (keys.kind !== "complete") return { kind: "done", value: refuseTypeConstruction(deps.typeWork, keys, node.origin,
            { query: "constraintsOf", key: group.id }) };
          for (let position = keys.roots.length - 1; position >= 0; --position)
            pending.push({ kind: "enter", node: present(keys.roots[position], "an admitted computed key"),
              nativeDefault: "none", readWriteTarget: false, statementList: false });
          continue;
        }
        if (!inCurrentExecution(body, node)) continue;
        const placement = checkedArgumentPlacementOf(node);
        if (placement !== null && frame.argumentPlacement !== true) {
          const code = hostDiagnosticCode("TSONIC_ARGUMENT_PLACEMENT_REQUIRED");
          return refused({ code: { kind: "host", name: code, rendered: code }, source: "infer", severity: "error",
            site: { kind: "source", origin: node.origin }, message: "A native reference marker must be used as a call argument.",
            arguments: [], evidence: [], related: [], fix: null });
        }
        const method = node.kind === "CallExpression" ? checkedMethodCallee(walk, node)
          : node.kind === "ParenthesizedExpression" ? frame.methodCallee : undefined;
        if (method !== undefined && "kind" in method) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, method, node.origin,
          { query: "constraintsOf", key: group.id }) };
        if (node.kind === "VariableDeclaration") {
          const stopped = visitCheckedInferredTupleProducts(node, (work, records) => admitTypePublicationStep(deps.typeWork, work, records), literal => {
            const paid = admitTypePublicationStep(deps.typeWork, 1, walk.bindingProducts === null ? 2 : 1);
            if (paid !== null) return paid;
            (walk.bindingProducts ??= new Set()).add(literal);
            return null;
          });
          if (stopped !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, stopped, node.origin,
            { query: "constraintsOf", key: group.id }) };
        }
        let authoredLiteral: LiteralValue | null = null;
        let checkedDefault: TyId | null = null;
        if (node.kind === "PrefixUnaryExpression" && node.tsonic.role === "value"
          && (node.operator === "PlusToken" || node.operator === "MinusToken")) {
          const admit = () => admitTypePublicationStep(deps.typeWork);
          const source = checkedResultLiteralOf(node, "signed-token", admit);
          const failed = (stop: TypePublicationStop) => refuseTypeConstruction(deps.typeWork, stop, node.origin,
            { query: "constraintsOf", key: group.id });
          if (source.kind === "resource-stop") return { kind: "done", value: failed(source.stop) };
          if (source.site === node && source.value !== null) {
            const beforeValue = admit();
            if (beforeValue !== null) return { kind: "done", value: failed(beforeValue) };
            const slot = source.value.tsonic;
            const literal = slot.role === "value" ? slot.literal : null;
            if (literal === null || literal.kind !== "number" && literal.kind !== "bigint")
              return callerDefect(PORT, "a signed number must retain its actual authored token and value");
            const { token, value } = literal;
            const minus = node.operator === "MinusToken";
            const integer = typeof value === "bigint";
            const keep = admitTypePublicationStep(deps.typeWork, 1 + token.length, minus && !integer ? 2 : 1);
            if (keep !== null) return { kind: "done", value: failed(keep) };
            let numerator = integer ? value : value.numerator;
            if (minus) {
              const reached = withAdmittedIntegerWidth(numerator, width => admitTypePublicationStep(deps.typeWork, width),
                width => admitTypePublicationStep(deps.typeWork, width));
              if (reached !== null) return { kind: "done", value: failed(reached) };
              numerator = -numerator;
            }
            const signed = (minus ? "-" : "+") + token;
            if (integer) {
              const beforeDefault = admit();
              if (beforeDefault !== null) return { kind: "done", value: failed(beforeDefault) };
              const checked = node.tsonic.value.views.read;
              if (checked.kind !== "available") return callerDefect(PORT, "a signed bigint operand retains its actual checked type");
              checkedDefault = checked.value;
              authoredLiteral = { kind: "bigint", token: signed, value: numerator };
            } else {
              authoredLiteral = { kind: "number", token: signed,
                value: minus ? { numerator, denominator: value.denominator, negativeZero: numerator === 0n } : value };
            }
          }
        } else if ((node.kind === "NumericLiteral" || node.kind === "BigIntLiteral") && node.tsonic.role === "value"
          && (typeof frame.nativeDefault === "number" || node.kind === "NumericLiteral" && (frame.nativeDefault === "owned" || frame.nativeDefault === "fallback")
            || frame.nativeDefault === "operand" && node.tsonic.value.views.contextual.kind === "available" && node.tsonic.value.views.contextual.value === null)) {
          const casePeer = frame.caseSubject;
          let keepChecked = casePeer !== undefined && deps.cuts.syntax(casePeer) !== null;
          if (casePeer !== undefined && !keepChecked) {
            const stopped = admitTypePublicationStep(deps.typeWork, 2);
            if (stopped !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, stopped, node.origin,
              { query: "constraintsOf", key: group.id }) };
            const peer = readySlotType(generation, typeAt(walk, casePeer));
            const label = node.tsonic.value.views.read;
            if (peer !== undefined && label.kind === "available") {
              const actual = readType(deps.types, peer);
              const original = readType(deps.types, label.value);
              keepChecked = original.kind === "literal" && original.base === (actual.kind === "literal" ? actual.base : peer);
            }
          }
          if (!keepChecked) {
            if (node.kind === "BigIntLiteral") {
              const stopped = admitTypePublicationStep(deps.typeWork);
              if (stopped !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, stopped, node.origin,
                { query: "constraintsOf", key: group.id }) };
              const checked = node.tsonic.value.views.read;
              if (checked.kind !== "available") return callerDefect(PORT, "an authored bigint operand must retain its original checked literal type");
              checkedDefault = checked.value;
            }
            authoredLiteral = node.tsonic.literal;
          }
        }
        if (authoredLiteral !== null) {
          const occurrence = refOf(walk, node);
          const variable = generation.nextVariable;
          const diagnostic = allocate(walk, { kind: "literal", value: authoredLiteral, occurrence });
          if (diagnostic !== null) return refused(diagnostic);
          draft.constraints.push({ kind: "default", occurrence, variable, rule: "literal-native-default", type: checkedDefault });
          const type = internType(deps.types, { kind: "open", group: group.id, variable });
          walk.typeOf.set(node.id, type);
          if (typeof frame.nativeDefault === "number" && (node.kind === "NumericLiteral" || node.kind === "BigIntLiteral" || node.kind === "PrefixUnaryExpression")) {
            const retained = retainDestinationLiteral(walk, node, frame.nativeDefault, type);
            if (retained !== true) return { kind: "done", value: retained };
          }
          if (frame.nativeDefault === "owned" && group.bodies.length > 1 && owned.some(part => part.part.kind === "variable")) {
            const stopped = admitTypePublicationStep(deps.typeWork, 1, 2);
            if (stopped !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, stopped, node.origin,
              { query: "constraintsOf", key: group.id }) };
            generation.directLiterals.set(reference, { node: node.id, type });
          }
        }
        const signedImmediate = node.kind === "PrefixUnaryExpression" && authoredLiteral !== null;
        const compound = node.kind === "BinaryExpression" && compoundAssignmentOperatorOf(node.operatorToken.kind) !== null;
        const logical = node.kind === "BinaryExpression" && shortCircuitOperatorOf(node.operatorToken.kind, "assignment") !== null;
        const coalesce = node.kind === "BinaryExpression" && node.tsonic.role === "short-circuit" && node.operatorToken.kind === "QuestionQuestionToken";
        const sequence = node.kind === "BinaryExpression" && node.tsonic.role === "sequence";
        if (frame.node.kind === "BinaryExpression" && (compound || coalesce || frame.node.tsonic.role === "arithmetic" || frame.node.tsonic.role === "comparison")
          || frame.node.kind === "PrefixUnaryExpression" && !signedImmediate || frame.node.kind === "PostfixUnaryExpression"
          || frame.node.kind === "TypeOfExpression" || frame.node.kind === "VoidExpression"
          || frame.node.kind === "ConditionalExpression" || frame.node.kind === "AwaitExpression"
          || frame.node.kind === "CallExpression" && placement === null || frame.node.kind === "NewExpression"
          || frame.node.kind === "ElementAccessExpression" && (!("key" in frame.node.tsonic) || frame.node.tsonic.role === "value")
          || frame.node.kind === "PropertyAccessExpression" && (frame.node.tsonic.role === "value"
            || frame.node.tsonic.role === "array-extent" || frame.node.tsonic.role === "string-extent")) {
          const diagnostic = allocate(walk, { kind: "local", local: null, occurrence: refOf(walk, frame.node) });
          if (diagnostic !== null) return refused(diagnostic);
          walk.operators.set(frame.node.id, internType(deps.types,
            { kind: "open", group: group.id, variable: generation.nextVariable - 1 }));
        }
        const call = node.kind === "CallExpression" && node.tsonic.application.kind === "available" ? node.tsonic.application.value : null;
        const designator = node.kind === "CallExpression" ? checkedNamespaceCallDesignatorOf(node) : null;
        const inferredNumbers = call?.candidates.kind === "available" && call.receiver === null
          ? inferredNumberInputs(deps, reference, node.id, call, draft.candidates.get(call.candidates.value)) : undefined;
        if (inferredNumbers !== undefined && "kind" in inferredNumbers)
          return { kind: "done", value: refuseTypeConstruction(deps.typeWork, inferredNumbers, node.origin, { query: "constraintsOf", key: group.id }) };
        let selectionTarget: TyId | undefined;
        let branchDefault = frame.nativeDefault;
        if (node.kind === "ConditionalExpression") {
          const contextual = node.tsonic.views.contextual;
          const target = frame.returnPosition && walk.returnPart === undefined && walk.signature !== undefined
            ? walk.signature.result : contextual.kind === "available" ? contextual.value : null;
          if (target !== null) {
            const paid = admitTypePublicationStep(deps.typeWork);
            if (paid !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, paid, node.origin,
              { query: "constraintsOf", key: group.id }) };
            const destination = readType(deps.types, target);
            if (destination.kind === "union") selectionTarget = target;
            if (destination.kind === "primitive" && isNativeIntegerPrimitive(destination.primitive)) {
              selectionTarget = target;
              branchDefault = target;
            }
          }
        }
        if (node.kind === "ArrayLiteralExpression" && node.tsonic.role !== "layout-quote") {
          const header = prepareArrayHeader(walk, node);
          if (header.kind === "refused") return { kind: "done", value: header };
          pending.push({ ...frame, kind: "array-leave", header });
        } else pending.push({ ...frame, kind: "leave", ...(selectionTarget === undefined ? {} : { selectionTarget }), ...(inferredNumbers === undefined ? {} : { inferredNumbers }) });
        const children = Array.from(childrenOf(node, frame.statementList));
        const operatorOperand = node.kind === "BinaryExpression" && (node.tsonic.role === "arithmetic" || node.tsonic.role === "comparison")
          || node.kind === "PrefixUnaryExpression" && node.operator !== "ExclamationToken" && node.tsonic.role === "value"
          || node.kind === "CaseClause";
        const nativeDefault = node.kind === "ReturnStatement" ? inferReturn ? "owned" : "none"
          : node.kind === "ParenthesizedExpression" ? frame.nativeDefault
          : operatorOperand && !signedImmediate ? "operand" : "none";
        const readWriteTarget = node.kind === "ParenthesizedExpression" && frame.readWriteTarget
          || (node.kind === "PostfixUnaryExpression" || node.kind === "PrefixUnaryExpression")
            && (node.operator === "PlusPlusToken" || node.operator === "MinusMinusToken");
        for (let index = children.length - 1; index >= 0; index -= 1) {
          const child = present(children[index], "a checked syntax child");
          if (child === designator) continue;
          const caseSubject = node.kind === "SwitchStatement" && child === node.caseBlock ? node.expression
            : node.kind === "CaseBlock" && child.kind === "CaseClause" || node.kind === "CaseClause" && child === node.expression
              || node.kind === "ParenthesizedExpression" ? frame.caseSubject : undefined;
          const authoredCallee = index === 0 && (node.kind === "CallExpression" && draft.authored?.(node.id) != null
            || node.kind === "ParenthesizedExpression" && frame.authoredCallee === true);
          const argumentPlacement = node.kind === "ParenthesizedExpression" && frame.argumentPlacement === true
            || (node.kind === "CallExpression" || node.kind === "NewExpression") && placement === null
              && child !== node.expression && child.parent === node.id;
          const returnPosition = node.kind === "ReturnStatement" || frame.returnPosition === true &&
            (node.kind === "ParenthesizedExpression" || node.kind === "ConditionalExpression" && child !== node.condition);
          const chainContinues = node.kind === "PropertyAccessExpression" && child.kind === "PropertyAccessExpression"
            && node.flags.includes("OptionalChain");
          pending.push({ kind: "enter", node: child, nativeDefault: inferredNumbers?.has(child.id) ? "owned"
            : node.kind === "ElementAccessExpression" && index === 1 ? "owned"
            : coalesce && node.kind === "BinaryExpression" && child === node.right ? "fallback"
            : node.kind === "ConditionalExpression" && (child === node.whenTrue || child === node.whenFalse) ? branchDefault
            : sequence && index === 1 && (frame.nativeDefault === "owned" || frame.nativeDefault === "operand") ? frame.nativeDefault : nativeDefault,
            statementList: isStatementListEntry(node, index),
            readWriteTarget: readWriteTarget || (compound || logical) && index === 0,
            ...(authoredCallee ? { authoredCallee: true } : {}),
            ...(argumentPlacement ? { argumentPlacement: true } : {}),
            ...(chainContinues ? { chainContinues: true } : {}),
            ...(returnPosition ? { returnPosition: true } : {}),
            ...(index === 0 && method !== undefined ? { methodCallee: method } : {}),
            ...(caseSubject === undefined ? {} : { caseSubject }) });
        }
      } else {
        const result = frame.kind === "array-leave" ? arrayConstruction(walk, frame.header)
          : leave(walk, frame.node, frame.readWriteTarget, frame.caseSubject, frame.authoredCallee === true,
            frame.methodCallee, frame.inferredNumbers, frame.chainContinues === true, frame.selectionTarget);
        if (result?.kind === "form-cut") return { kind: "paused", requests: [result], earned: [],
          paused: { group, eligibleCandidates, requestBodies: [reference], requests: [result] } };
        if (result !== undefined) return { kind: "done", value: result };
      }
    }
    if (concise) {
      const refusal = returnValue(walk, body.root);
      if (refusal !== undefined) return { kind: "done", value: refusal };
      continue;
    }
    if (returnPart !== undefined && !walk.returnedOperand) {
      const type = checkedVoidCompletion(deps, body);
      if (type === null) return notInferredYet(PORT, "a no-value result without its actual checked void completion", walk.bareReturn ?? body.root.origin);
      const slot = present(readySlotType(generation, { part: returnPart }), "the allocated result slot");
      const term = readType(deps.types, slot);
      if (term.kind !== "open" || term.group !== group.id)
        return callerDefect(PORT, "a no-value completion must name its actual inferred result variable");
      draft.constraints.push({ kind: "default", occurrence: refOf(walk, body.root), variable: term.variable, rule: "signature-producers", type });
    } else if (walk.bareReturn !== null) {
      return notInferredYet(PORT, "an inferred signature mixing bare and value returns", walk.bareReturn);
    }
    if (body.root.kind !== "Block" && body.root.kind !== "SourceFile") {
      const part = (generation.parts.get(reference) ?? []).find(candidate => candidate.part.kind === "parameter-initializer"
        || candidate.part.kind === "variable" || candidate.part.kind === "field" || candidate.part.kind === "enum-member-value");
      if (part === undefined) {
        if (isLayoutOperand(body)) {
          const operand = present(readySlotType(generation, typeAt(walk, body.root)), "the actual layout operand type slot");
          const target = layoutOperandCompletion(deps.types, body.root, operand);
          if (target === null) return notInferredYet(PORT, "a layout operand without its actual checked parameter type", body.root.origin);
          flow(walk, body.root, operand, target, "initialization", { kind: "body", value: refOf(walk, body.root) });
          continue;
        }
        const owner = deps.itemOf(body.owner);
        const binding = bindingDefaultOf(body, owner);
        if (binding !== null) {
          if (binding.declaredType.kind !== "available" || binding.declaredType.value === null)
            return notInferredYet(PORT, "a binding default without its actual named destination storage", body.root.origin);
          const fitted = constrainNumericOperand(walk, body.root, binding.declaredType.value);
          if (typeof fitted !== "boolean") return { kind: "done", value: fitted };
          flow(walk, body.root, typeAt(walk, body.root), binding.declaredType.value, "initialization",
            { kind: "item", value: { owner: body.owner, node: owner.id } });
          continue;
        }
        const initializer = authoredInitializerOf(body, owner);
        if (initializer === null || initializer.kind === "EnumMember" || initializer.type === null
          || initializer.tsonic.declaredType.kind !== "available" || initializer.tsonic.declaredType.value === null
          || initializer.type.tsonic.type.kind !== "available")
          return notInferredYet(PORT, "an expression execution without its actual inferred part or checked declaration annotation", body.root.origin);
        const target = initializer.tsonic.declaredType.value;
        if (initializer.type.tsonic.type.value !== target) {
          if (initializer.kind !== "PropertyDeclaration" || initializer.postfixToken?.kind !== "QuestionToken")
            return callerDefect(PORT, "an initializer must retain its own checked storage");
          const unit = { query: "constraintsOf", key: group.id };
          const stopped = admitTypePublicationStep(deps.typeWork, 1);
          if (stopped !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, stopped, initializer.origin, unit) };
          const selected = readType(deps.types, target);
          if (selected.kind !== "optional" || selected.value !== initializer.type.tsonic.type.value)
            return callerDefect(PORT, "an optional field initializer must retain its own annotation as the present storage");
        }
        const fitted = constrainNumericOperand(walk, body.root, target);
        if (typeof fitted !== "boolean") return { kind: "done", value: fitted };
        flow(walk, body.root, typeAt(walk, body.root), target, "initialization",
          annotationComponent(body.owner, initializer.type));
      } else flow(walk, body.root, typeAt(walk, body.root), { part }, "initialization", { kind: "body", value: refOf(walk, body.root) });
    }
  }
  for (const demand of generation.carrierDemands) {
    const stopped = admitTypePublicationStep(deps.typeWork, 1, 3);
    if (stopped !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, stopped, demand.operand.origin,
      { query: "constraintsOf", key: group.id }) };
    const literal = generation.directLiterals.get(demand.initializer.body);
    if (literal?.node !== demand.initializer.literal.id)
      return callerDefect(PORT, "a carrier equality must join its actual owned literal variable");
    demand.draft.constraints.push({ kind: "eq", occurrence: demand.occurrence, sourceView: "direct", left: demand.type, right: literal.type });
    demand.draft.evidence.push({ type: demand.type, node: demand.operand,
      component: { kind: "body", value: { body: demand.occurrence.body, node: demand.operand.id } } },
    { type: literal.type, node: demand.initializer.literal, component: { kind: "body", value: { body: demand.initializer.body, node: literal.node } } });
  }
  const typeOf = (slot: Slot): TyId => present(readySlotType(generation, slot), "the actual owned or ready outside type slot");
  const callbackInputs = generation.callbackInputs;
  const sets: ConstraintSet[] = [];
  for (const draft of drafts) {
    const candidates = [...draft.candidates.values()];
    const constraints = draft.constraints.map((constraint): Constraint => constraint.kind === "flow"
      ? { ...constraint, from: typeOf(constraint.from), to: typeOf(constraint.to) }
      : constraint.kind === "eq" ? { ...constraint, left: typeOf(constraint.left) }
      : constraint.kind === "op" ? { ...constraint, operands: constraint.operands.map(typeOf), result: typeOf(constraint.result) }
      : constraint.kind === "member" ? { ...constraint, receiver: typeOf(constraint.receiver), result: typeOf(constraint.result) }
      : constraint.kind === "index" ? { ...constraint, receiver: typeOf(constraint.receiver), key: typeOf(constraint.key) }
      : constraint.kind === "protocol" && constraint.protocol === "await"
        ? { ...constraint, subject: typeOf(present(constraint.subject ?? undefined, "an await operand slot")) }
      : constraint.kind === "literal" ? { ...constraint, destination: typeOf(constraint.destination) }
      : constraint.kind === "call" || constraint.kind === "construct" ? { ...constraint, application: { ...constraint.application,
        callee: typeOf(constraint.application.callee),
        receiver: constraint.application.receiver === null ? null
          : { occurrence: constraint.application.receiver.occurrence, type: typeOf(constraint.application.receiver.type) },
        arguments: constraint.application.arguments.map(argument => ({ ...argument, type: typeOf(argument.type),
          closure: argument.closure === null ? null : present(generation.callbackInputs?.get(argument.closure), "the actual contextual child input slots") })) } }
      : constraint.kind === "construct-literal" ? { ...constraint, parts: constraint.parts.map(part => ({ ...part, type: typeOf(part.type) })) }
      : constraint.kind === "closure" ? { ...constraint, completion: typeOf(constraint.completion),
        captures: constraint.captures.map(capture => ({ ...capture, type: typeOf(capture.type) })) }
      : constraint);
    const evidence: InferenceValue[] = [];
    for (const entry of draft.evidence) {
      const part = typeof entry.type === "number" ? undefined : generation.outsideParts.get(inferredPartKey(entry.type.part));
      const error: InferenceValue["error"] = part === undefined || part.error === null
        ? null : { kind: "error", causes: [{ kind: "unit", unit: part.origin }] };
      const value = evidenceOf(deps, group, typeOf(entry.type), entry, draft, error);
      if ("kind" in value) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, value, entry.node.origin,
        { query: "constraintsOf", key: group.id }) };
      evidence.push(value);
    }
    const captures = draft.captures.map(capture => ({ ...capture, type: typeOf(capture.type) }));
    sets.push({ group: group.id, body: draft.body.body, variables: draft.variables, candidates, constraints, evidence, captures });
  }
  return { kind: "done", value: { kind: "ok", value: { outsideParts, selectionContexts: generation.selectionContexts,
    callbackInputsOf: callbackInputs === null ? null : body => callbackInputs.get(body), constraints: sets }, diagnostics: [] } };
}

function allocate(walk: Walk, variable: Omit<Extract<InferenceVariable, { readonly kind: "signature" }>, "id">
  | Omit<Extract<InferenceVariable, { readonly kind: "local" }>, "id">
  | Omit<Extract<InferenceVariable, { readonly kind: "literal" }>, "id">): Diagnostic | null {
  const state = walk.generation;
  if (state.nextVariable >= state.deps.limits.maximumVariablesPerGroup)
    return resourceLimitDiagnostic({ owner: "infer", limit: "inference variables per group",
      maximum: state.deps.limits.maximumVariablesPerGroup, site: { kind: "source", origin: walk.draft.body.root.origin },
      unit: { request: { query: "constraintsOf", key: state.group.id }, position: { kind: "result" } } });
  const id = state.nextVariable++;
  walk.draft.variables.push({ ...variable, id });
  if (variable.kind === "signature") {
    const key = inferredPartKey(variable.signature);
    if (state.partTypes.has(key)) return callerDefect(PORT, "an inferred part was allocated twice");
    state.partTypes.set(key, internType(state.deps.types, { kind: "open", group: state.group.id, variable: id }));
  }
  return null;
}

function moduleClass(body: HirBody, node: HirNode): node is ClassDeclaration<CheckedPhase> {
  return body.root.kind === "SourceFile" && node.kind === "ClassDeclaration" && node.parent === body.root.id;
}

function classKeyRoots(deps: InferenceInputs, owner: ClassDeclaration<CheckedPhase>):
  TypePublicationStop | { readonly kind: "complete"; readonly roots: readonly Expression<CheckedPhase>[] } {
  let roots: Expression<CheckedPhase>[] | null = null;
  const stop = visitCheckedClassKeys(owner, work => admitTypePublicationStep(deps.typeWork, work),
    node => deps.cuts.syntax(node) === null, (name, root) => {
      const role = admitTypePublicationStep(deps.typeWork);
      if (role !== null) return role;
      if (name.tsonic.directGlobalSymbol) return null;
      const paid = admitTypePublicationStep(deps.typeWork, 1, roots === null ? 2 : 1);
      if (paid !== null) return paid;
      (roots ??= []).push(root);
      return null;
    });
  return stop ?? { kind: "complete", roots: roots ?? [] };
}

function inCurrentExecution(body: HirBody, node: HirNode): boolean {
  if (body.root.kind !== "SourceFile" || node.parent !== body.root.id
    || node.kind === "ExpressionStatement" || node.kind === "ThrowStatement" || node.kind === "EmptyStatement"
    || node.kind === "VariableStatement" || node.kind === "Block" || node.kind === "IfStatement" || node.kind === "LabeledStatement"
    || node.kind === "WhileStatement" || node.kind === "DoStatement" || node.kind === "ForStatement" || node.kind === "ForOfStatement" || node.kind === "ForInStatement"
    || node.kind === "SwitchStatement") return true;
  if (node.kind === "FunctionDeclaration" || node.kind === "ClassDeclaration" || node.kind === "InterfaceDeclaration"
    || node.kind === "TypeAliasDeclaration" || node.kind === "EnumDeclaration"
    || node.kind === "ImportDeclaration" || node.kind === "ExportDeclaration") return false;
  return notInferredYet(PORT, `a ${node.kind} in a module body`, node.origin);
}

function isStatementListEntry(parent: HirNode, index: number): boolean {
  return parent.kind === "Block" || parent.kind === "DefaultClause" || parent.kind === "CaseClause" && index > 0;
}

function* constructionFields(node: Extract<HirNode, { readonly kind: "ObjectLiteralExpression" }>):
  Generator<Extract<HirNode, { readonly kind: "PropertyAssignment" | "ShorthandPropertyAssignment" | "SpreadAssignment" }>, void, undefined> {
  for (const member of node.properties.nodes) {
    if (member.kind === "MethodDeclaration" && member.name.kind !== "ComputedPropertyName" && member.tsonic.body !== null) continue;
    if (member.kind !== "PropertyAssignment" && member.kind !== "ShorthandPropertyAssignment" && member.kind !== "SpreadAssignment")
      return notInferredYet(PORT, "the initialization effects of this object member", member.origin);
    yield member;
  }
}

function* childrenOf(node: HirNode, statementList: boolean): Generator<HirNode, void, undefined> {
  switch (node.kind) {
    case "Block": case "SourceFile": yield* node.statements.nodes; return;
    case "ReturnStatement": case "YieldExpression": { const expression = node.expression; if (expression !== null) yield expression; return; }
    case "ThrowStatement": case "ExpressionStatement": case "AwaitExpression": yield node.expression; return;
    case "BreakStatement": case "ContinueStatement": return;
    case "LabeledStatement": yield node.statement; return;
    case "IfStatement": {
      yield node.expression;
      yield node.thenStatement;
      const alternate = node.elseStatement;
      if (alternate !== null) yield alternate;
      return;
    }
    case "SwitchStatement": yield node.expression; yield node.caseBlock; return;
    case "CaseBlock": yield* node.clauses.nodes; return;
    case "CaseClause": yield node.expression; yield* node.statements.nodes; return;
    case "DefaultClause": yield* node.statements.nodes; return;
    case "TryStatement":
      yield node.tryBlock;
      if (node.catchClause !== null) yield node.catchClause;
      if (node.finallyBlock !== null) yield node.finallyBlock;
      return;
    case "CatchClause": yield node.block; return;
    case "WhileStatement": yield node.expression; yield node.statement; return;
    case "DoStatement": yield node.statement; yield node.expression; return;
    case "ForStatement": {
      const initializer = node.initializer;
      if (initializer?.kind === "MissingDeclaration")
        return notInferredYet(PORT, "a for initializer with a missing declaration", node.origin);
      if (initializer !== null) yield initializer;
      const condition = node.condition;
      if (condition !== null) yield condition;
      const incrementor = node.incrementor;
      if (incrementor !== null) yield incrementor;
      yield node.statement;
      return;
    }
    case "ForInStatement": case "ForOfStatement": {
      yield node.expression;
      const initializer = node.initializer;
      if (initializer.kind === "MissingDeclaration")
        return notInferredYet(PORT, "an iteration without an actual binding", node.origin);
      if (initializer.kind !== "VariableDeclarationList") yield initializer;
      yield node.statement;
      return;
    }
    case "EmptyStatement": return;
    case "VariableStatement": yield* childrenOf(node.declarationList, false); return;
    case "VariableDeclarationList":
      for (const declaration of node.declarations.nodes)
        if (!("declaration" in declaration.tsonic)) yield declaration;
      return;
    case "VariableDeclaration":
      if (!("declaration" in node.tsonic) && node.initializer !== null) yield node.initializer;
      return;
    case "InterfaceDeclaration": case "TypeAliasDeclaration": case "EnumDeclaration":
      if (statementList) return;
      return notInferredYet(PORT, `a ${node.kind}`, node.origin);
    case "ParenthesizedExpression": case "AsExpression": case "TypeAssertionExpression": case "SatisfiesExpression":
    case "NonNullExpression": case "TypeOfExpression": case "VoidExpression": yield node.expression; return;
    case "PrefixUnaryExpression": case "PostfixUnaryExpression": yield node.operand; return;
    case "BinaryExpression": yield node.left; yield node.right; return;
    case "ConditionalExpression": yield node.condition; yield node.whenTrue; yield node.whenFalse; return;
    case "TemplateExpression":
      for (const span of node.templateSpans.nodes) yield span.expression;
      return;
    case "CallExpression": case "NewExpression":
      if (node.kind !== "CallExpression" || node.expression.kind !== "SuperKeyword" && checkedArgumentPlacementOf(node) === null) yield node.expression;
      if (node.arguments !== null)
        for (const argument of node.arguments.nodes)
          yield argument.kind === "SpreadElement" ? argument.expression : argument;
      return;
    case "ObjectLiteralExpression":
      if (node.tsonic.role === "value") yield* constructionFields(node);
      else if (node.tsonic.role !== "layout-quote") yield* node.properties.nodes;
      return;
    case "ArrayLiteralExpression":
      if (node.tsonic.role === "layout-quote") return;
      for (const element of node.elements.nodes) yield element.kind === "SpreadElement" ? element.expression : element;
      return;
    case "ArrowFunction": case "FunctionExpression": return;
    case "PropertyAssignment": yield node.initializer; return;
    case "ShorthandPropertyAssignment": yield node.name; return;
    case "SpreadAssignment": yield node.expression; return;
    case "PropertyAccessExpression": if (node.tsonic.role !== "enum-member" && node.tsonic.role !== "number-constant") yield node.expression; return;
    case "ElementAccessExpression": yield node.expression; yield node.argumentExpression; return;
    case "Identifier": case "TrueKeyword": case "FalseKeyword": case "NumericLiteral": case "BigIntLiteral": case "StringLiteral":
    case "NoSubstitutionTemplateLiteral": case "NullKeyword": case "ThisKeyword": case "SuperKeyword": return;
    default: return notInferredYet(PORT, `a ${node.kind}`, node.origin);
  }
}

function collectOriginalDiagnostics(deps: InferenceInputs, body: HirBody, node: HirNode, diagnostics: Set<Diagnostic>): void {
  const annotation = node.tsonic;
  let fact = annotation === null || !("role" in annotation) ? null : annotation.role === "value" || annotation.role === "enum-member" || annotation.role === "number-constant"
    || annotation.role === "array-extent" || annotation.role === "string-extent" ? annotation.value.views.read
    : annotation.role === "assignment-target" ? annotation.place.kind === "available" ? annotation.place.value.read : annotation.place : null;
  if (node.kind === "AwaitExpression" || node.kind === "YieldExpression") {
    collectOriginalFact(deps, node.tsonic.protocol, diagnostics);
    fact = node.tsonic.views.read;
  } else if (node.kind === "ConditionalExpression" || node.kind === "TypeOfExpression"
    || node.kind === "VoidExpression" || node.kind === "TemplateExpression") fact = node.tsonic.views.read;
  else if ((node.kind === "ArrowFunction" || node.kind === "FunctionExpression") && !("role" in node.tsonic)) fact = node.tsonic.views.read;
  else if (node.kind === "AsExpression" || node.kind === "TypeAssertionExpression" || node.kind === "SatisfiesExpression") {
    const target = node.type.tsonic.type;
    fact = target.kind === "unavailable" && target.reason === "checker-error" ? target : node.tsonic.views.read;
  }
  else if (node.kind === "BinaryExpression" && node.tsonic.role === "short-circuit") fact = node.tsonic.value.views.read;
  if (node.kind === "ForOfStatement" || node.kind === "ForInStatement") collectOriginalFact(deps, node.tsonic.iteration, diagnostics);
  if (node.kind === "CallExpression" || node.kind === "NewExpression") {
    collectOriginalFact(deps, node.tsonic.views.read, diagnostics);
    if (node.kind === "CallExpression" && node.expression.kind === "SuperKeyword" && node.expression.tsonic.role === "value")
      collectOriginalFact(deps, node.expression.tsonic.value.views.read, diagnostics);
    const application = node.tsonic.application;
    if (application.kind === "unavailable") fact = application;
    else {
      const { candidates, resolvedSignature } = application.value;
      if (resolvedSignature.kind === "unavailable" && resolvedSignature.reason === "checker-error") {
        const group = candidates.kind === "available" ? body.candidateLists[candidates.value] : undefined;
        if (group === undefined || candidates.kind !== "available" || group.id !== candidates.value)
          return callerDefect(PORT, "an original rejected application retains its actual candidate list");
        fact = resolvedSignature;
      }
    }
    if (fact !== null) collectOriginalFact(deps, fact, diagnostics);
    if (node.typeArguments !== null)
      for (const argument of node.typeArguments.nodes) collectOriginalFact(deps, argument.tsonic.type, diagnostics);
  } else if (fact !== null) collectOriginalFact(deps, fact, diagnostics);
}

export function collectOriginalFact(deps: Pick<InferenceInputs, "checkerDiagnosticsOf">, fact: CapturedFact<unknown>, diagnostics: Set<Diagnostic>): void {
  if (fact.kind !== "unavailable" || fact.reason !== "checker-error") return;
  if (fact.causes.length === 0) return callerDefect(PORT, "a checker failure retains a nonempty original cause");
  for (const cause of fact.causes) {
    if (cause.kind !== "diagnostic" || cause.diagnostic.kind !== "checker")
      return callerDefect(PORT, "an original checker failure retains its actual checker diagnostic identity");
    diagnostics.add(originalDiagnostic(deps, cause.diagnostic.diagnostic));
  }
}

function originalDiagnostic(deps: Pick<InferenceInputs, "checkerDiagnosticsOf">, reference: CheckerDiagnosticRef): Diagnostic {
  return deps.checkerDiagnosticsOf(reference.module)[reference.index]
    ?? callerDefect(PORT, "a checker failure names its actual published diagnostic");
}

function originalRefusal(deps: InferenceInputs, fact: Extract<CapturedFact<unknown>, { readonly kind: "unavailable" }>): Refusal {
  const originals = new Set<Diagnostic>();
  collectOriginalFact(deps, fact, originals);
  const [first, ...rest] = originals;
  return { kind: "refused", diagnostics: [present(first, "the actual original checker failure"), ...rest] };
}

function resolvedValueName(deps: InferenceInputs, resolution: HirResolution): HirResolution {
  if (resolution.kind !== "binding") return resolution;
  const answer = resolveModuleBinding(deps, resolution.occurrence, "value").target;
  return answer.kind === "available" ? answer.value : answer;
}

function* checkerApplicationChildren(deps: InferenceInputs, body: BodyId,
  node: CallExpression<CheckedPhase> | NewExpression<CheckedPhase>, application: HirApplication): Generator<HirNode> {
  if (application.kind !== "base-initialization") yield node.expression;
  for (const argument of application.arguments) {
    const actual = deps.checkedNodeOf({ kind: "body", value: { body, node: argument.expression } });
    if (actual === null || actual.id !== argument.expression)
      return callerDefect(PORT, "checker evidence requires its verified qualified application argument");
    yield actual;
  }
}

function authoredExecutableFamily(deps: InferenceInputs, node: CallExpression<CheckedPhase>, application: HirApplication) {
  if (application.kind !== "call") return null;
  const offers = application.authoredOffers;
  if (application.receiver !== null || offers === null || offers.declarations.length < 2) return null;
  const admit = (work = 1, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const start = admit();
  if (start !== null) return start;
  const callee = unparenthesizedExpression<CheckedPhase>(node.expression);
  if (callee.kind !== "Identifier" || callee.tsonic.role !== "value") return null;
  const checked = callee.tsonic.resolution;
  const resolved = checked.kind === "binding" ? resolveAdmittedModuleBinding(deps, checked.occurrence, "value", admit) : null;
  if (resolved?.kind === "resource-stop") return resolved.stop;
  const target = resolved === null ? checked : resolved.value.target.kind === "available" ? resolved.value.target.value : null;
  if (target?.kind !== "declarations") return null;
  for (let position = 0; position < target.definitions.length; position += 1) {
    const row = admit();
    if (row !== null) return row;
    const definition = present(target.definitions[position], "the actual callee declaration occurrence");
    const member = deps.callableFamilyOf(definition);
    if (member?.kind !== "implementation") continue;
    if (member.family.implementation !== definition || member.family.headers.length !== offers.declarations.length)
      return callerDefect(PORT, "a native offer family must belong to the actual checked callee");
    return member.family;
  }
  return null;
}

function checkedConstruction(node: CallExpression<CheckedPhase> | NewExpression<CheckedPhase>, application: HirApplication): CheckedConstruction | null {
  if ((application.kind !== "construct" && application.kind !== "base-initialization")
    || application.selection === null || application.resolvedSignature.kind !== "available"
    || application.resolvedSignature.value === null) return null;
  const { selection, resolvedSignature: { value: appliedSignature } } = application;
  if (application.kind === "construct") return { selection, appliedSignature, action: { kind: "allocation" } };
  const completion = node.tsonic.views.read;
  if (node.kind !== "CallExpression" || node.expression.kind !== "SuperKeyword" || completion.kind !== "available")
    return callerDefect(PORT, "a base initializer requires its actual checked source completion");
  return { selection, appliedSignature, action: { kind: "base-initialization", completion: completion.value } };
}

function valueSignatureRequest(deps: InferenceInputs, endpoint: HirCallableEndpoint): SignatureRequest | null {
  if (endpoint.body === null || readSignature(deps.types, endpoint.signature).typeParameters.length !== 0) return null;
  const scope = deps.bindingScopeOf(endpoint.declaration);
  return endpointRequest(deps, endpoint, scope.classParameters.length + scope.methodParameters.length
    + scope.capturedParameters.length + scope.selfOwners.length === 0
    ? { kind: "instantiated", bindings: TEMPLATE } : { kind: "parametric" });
}

function collectDemandedDiagnostics(deps: InferenceInputs, roots: readonly CheckerDiagnosticRef[], diagnostics: Set<Diagnostic>): TypePublicationStop | null {
  for (let index = 0; index < roots.length; ++index) {
    const paid = admitTypePublicationStep(deps.typeWork);
    if (paid !== null) return paid;
    const diagnostic = originalDiagnostic(deps, present(roots[index], "the demanded source occurrence's original diagnostic"));
    if (!diagnostics.has(diagnostic)) {
      const retain = admitTypePublicationStep(deps.typeWork, 1, 1);
      if (retain !== null) return retain;
      diagnostics.add(diagnostic);
    }
  }
  return null;
}

function inspectCheckedExecution(deps: InferenceInputs, body: HirBody, diagnostics: Set<Diagnostic>,
  request: (part: InferredSignaturePart) => void, requestSignature: (value: SignatureRequest) => void):
  FormCutRequest | TypePublicationStop | ({ readonly kind: "complete" } & DiscoveredCandidates) {
  const pending: { readonly parent: HirNode; readonly children: Iterator<HirNode>; readonly directCallee: boolean; next: number }[] = [];
  let node: HirNode | undefined = body.root;
  let statementList = false;
  let directCallee = false;
  const selectedLists = new Set<HirCandidateList>();
  let selections: Map<HirCandidateList, HirApplication> | null = null;
  let authored: Map<NodeId, AuthoredExecutableOffers> | null = null;
  let cut: { readonly request: FormCutRequest; readonly depth: number } | null = null;
  while (node !== undefined || pending.length !== 0) {
    if (node === undefined) {
      if (cut !== null && pending.length === cut.depth) {
        if (diagnostics.size === 0) return cut.request;
        cut = null;
      }
      const cursor = pending.at(-1);
      if (cursor === undefined) return callerDefect(PORT, "the checked discovery cursor has no active source frame");
      const child = cursor.children.next();
      if (child.done) pending.pop();
      else {
        statementList = isStatementListEntry(cursor.parent, cursor.next);
        directCallee = cursor.next === 0 && cursor.directCallee;
        cursor.next += 1;
        node = present(child.value, "a checked syntax child");
      }
      continue;
    }
    const current = node;
    node = undefined;
    let calleeSlot = current.kind === "ParenthesizedExpression" && directCallee;
    if (deps.cuts.syntax(current) !== null) continue;
    if (moduleClass(body, current)) {
      const keys = classKeyRoots(deps, current);
      if (keys.kind !== "complete") return keys;
      if (keys.roots.length !== 0) pending.push({ parent: current, children: keys.roots[Symbol.iterator](), directCallee: false, next: 0 });
      continue;
    }
    if (!inCurrentExecution(body, current)) continue;
    if (current.kind === "FunctionDeclaration" && current.tsonic.body !== null) continue;
    const roots = current.kind === "ReturnStatement" ? current.tsonic : current.kind === "BinaryExpression" ? current.tsonic.operatorDiagnostics : null;
    if (roots != null) {
      const stopped = collectDemandedDiagnostics(deps, roots, diagnostics);
      if (stopped !== null) return stopped;
    }
    collectOriginalDiagnostics(deps, body, current, diagnostics);
    if (cut === null && diagnostics.size === 0 && (current.kind === "NewExpression"
      || current.kind === "CallExpression" && current.expression.kind === "SuperKeyword") && current.tsonic.application.kind === "available") {
      const admit = admitTypePublicationStep(deps.typeWork, 1, 1);
      if (admit !== null) return admit;
      const application = current.tsonic.application.value;
      if ((application.kind === "construct" || application.kind === "base-initialization")
        && application.selection !== null && application.resolvedSignature.kind === "available"
        && application.resolvedSignature.value !== null && application.candidates.kind === "available") {
        const selected = application.selection.targetClass.owner;
        const original = application.selection.originalOwner.owner;
        const qualify = admitTypePublicationStep(deps.typeWork, 1 + selected.length + original.length);
        if (qualify !== null) return qualify;
        const definition = deps.structuralCuts.declaration(selected) ? selected
          : original !== selected && deps.structuralCuts.declaration(original) ? original : null;
        if (definition !== null)
          cut = { depth: pending.length, request: { kind: "form-cut", definition, at: { body: body.body, node: current.id } } };
        else {
          const list = body.candidateLists[application.candidates.value];
          if (list?.id !== application.candidates.value)
            return callerDefect(PORT, "a checked construction must retain its actual candidate list");
          const retain = admitTypePublicationStep(deps.typeWork, 1, selections === null ? 4 : 2);
          if (retain !== null) return retain;
          selectedLists.add(list);
          (selections ??= new Map()).set(list, application);
        }
      }
    }
    if (cut === null && diagnostics.size === 0 && current.kind === "CallExpression" && current.tsonic.application.kind === "available"
      && current.tsonic.application.value.kind === "call") {
      const application = current.tsonic.application.value;
      const candidates = application.candidates;
      calleeSlot = application.authoredOffers !== null;
      const family = authoredExecutableFamily(deps, current, application);
      if (family !== null && "kind" in family) return family;
      if (family !== null) {
        if (application.kind !== "call" || candidates.kind !== "available")
          return callerDefect(PORT, "an authored offer traversal must retain its separate checked application evidence");
        const saved = admitTypePublicationStep(deps.typeWork, 1, authored === null ? 2 : 1);
        if (saved !== null) return saved;
        (authored ??= new Map()).set(current.id, { family,
          offers: present(application.authoredOffers ?? undefined, "the independent checked offers of the actual callable") });
      } else if (candidates.kind === "available") {
        const list = body.candidateLists[candidates.value];
        if (list === undefined || list.id !== candidates.value)
          return callerDefect(PORT, "a checked call must retain its actual candidate list");
        if (!selectedLists.has(list)) {
          for (const candidate of list.candidates) {
            let definition = candidate.declaration;
            let blocked = deps.structuralCuts.declaration(definition);
            if (!blocked) {
              const member = deps.callableFamilyOf(definition);
              if (member?.kind === "header") {
                definition = member.family.implementation;
                blocked = deps.structuralCuts.declaration(definition);
              }
            }
            if (blocked) {
              cut = { depth: pending.length, request: { kind: "form-cut", definition, at: { body: body.body, node: current.id } } };
              break;
            }
          }
          if (cut === null) {
            selectedLists.add(list);
            if (application.valueOperand !== null) {
              const retain = admitTypePublicationStep(deps.typeWork, 1, selections === null ? 2 : 1);
              if (retain !== null) return retain;
              if (application.valueOperand !== current.expression.id || application.receiver !== null)
                return callerDefect(PORT, "a selected callable value must name the actual callee expression");
              (selections ??= new Map()).set(list, application);
            }
          }
        }
      }
    }
    if (cut === null && diagnostics.size === 0
      && (current.kind === "PropertyAccessExpression" || current.kind === "ElementAccessExpression" && "key" in current.tsonic)
      && (current.tsonic.role === "value" || current.tsonic.role === "assignment-target")
      && current.tsonic.origins.kind === "available" && current.tsonic.origins.value.length === 1) {
      const original = current.tsonic.origins.value[0];
      if (original?.kind === "declared") {
        const definition = original.declaration;
        const read = admitTypePublicationStep(deps.typeWork, 3 + definition.length);
        if (read !== null) return read;
        if (deps.structuralCuts.declaration(definition)) return { kind: "form-cut", definition, at: { body: body.body, node: current.id } };
        const declaration = deps.itemOf(definition);
        if (declaration.kind === "PropertyDeclaration" && declaration.type === null && declaration.initializer !== null) {
          const paid = admitTypePublicationStep(deps.typeWork, 2 + definition.length, 2);
          if (paid !== null) return paid;
          request({ definition, part: { kind: "field" } });
        }
      }
    }
    if (cut === null && diagnostics.size === 0 && current.kind === "PropertyAccessExpression" && current.tsonic.role === "enum-member") {
      const declaration = current.tsonic.selectedMember;
      const at = { body: body.body, node: current.id };
      if (deps.structuralCuts.declaration(declaration.owner)) return { kind: "form-cut", definition: declaration.owner, at };
      const item = deps.itemOf(declaration.owner);
      if (item.kind !== "EnumMember" || item.id !== declaration.node)
        return callerDefect(PORT, "a qualified enum read retains its actual member");
      const source = item.tsonic.valueSource;
      if (source !== null) {
        if (deps.structuralCuts.declaration(source.definition)) return { kind: "form-cut", definition: source.definition, at };
        request({ definition: source.definition, part: { kind: "enum-member-value" } });
      }
    }
    if (cut === null && diagnostics.size === 0 && current.kind === "Identifier" && (current.tsonic.role === "value" || current.tsonic.role === "assignment-target")) {
      const selected = resolvedValueName(deps, current.tsonic.resolution);
      const firstClass = !directCallee && current.tsonic.role === "value";
      if (selected.kind === "declarations" && (selected.definitions.length === 1 || firstClass)) {
        for (const definition of selected.definitions) {
          if (deps.structuralCuts.declaration(definition))
            return { kind: "form-cut", definition, at: { body: body.body, node: current.id } };
          const item = deps.itemOf(definition);
          if (item.kind === "VariableDeclaration" && selected.definitions.length === 1
            && "declaration" in item.tsonic && item.tsonic.declaration.kind === "definition"
            && item.tsonic.declaration.definition === definition && item.tsonic.declaredType.kind === "available"
            && item.tsonic.declaredType.value === null)
            for (const part of inferredPartsOf(definition, item)) request(part);
          if (item.kind === "EnumMember" && selected.definitions.length === 1) {
            const source = item.tsonic.valueSource;
            if (source !== null) {
              if (deps.structuralCuts.declaration(source.definition))
                return { kind: "form-cut", definition: source.definition, at: { body: body.body, node: current.id } };
              request({ definition: source.definition, part: { kind: "enum-member-value" } });
            }
          }
          if (firstClass && item.kind === "FunctionDeclaration") {
            if (item.tsonic.definition !== definition)
              return callerDefect(PORT, "a callable value keeps its exact declaration");
            const endpoints = item.tsonic.signatures;
            for (let index = 0; index < endpoints.length; index += 1) {
              const paid = admitTypePublicationStep(deps.typeWork);
              if (paid !== null) return paid;
              const required = valueSignatureRequest(deps, present(endpoints[index], "an actual callable value endpoint"));
              if (required !== null) requestSignature(required);
            }
          }
        }
      } else if (selected.kind === "local") {
        const declaration = deps.hirBody(selected.local.body).locals[selected.local.local]?.declaration;
        if (declaration?.kind === "item") {
          const owner = declaration.value.owner;
          if (deps.structuralCuts.declaration(owner))
            return { kind: "form-cut", definition: owner, at: { body: body.body, node: current.id } };
        }
      }
    }
    const children = cut !== null && (current.kind === "CallExpression" || current.kind === "NewExpression")
      && current.tsonic.application.kind === "available"
      ? checkerApplicationChildren(deps, body.body, current, current.tsonic.application.value) : childrenOf(current, statementList);
    pending.push({ parent: current, children, next: 0, directCallee: calleeSlot });
  }
  if (cut !== null && diagnostics.size === 0) return cut.request;
  const lists = [...selectedLists];
  lists.sort((left, right) => left.id - right.id);
  const reached = selections;
  const selectedApplication = reached === null ? null : (list: HirCandidateList) => reached.get(list);
  const inventory = authored;
  if (inventory === null) return { kind: "complete", lists, selectedApplication, authored: null };
  const retained = admitTypePublicationStep(deps.typeWork, 1, 1);
  return retained ?? { kind: "complete", lists, selectedApplication, authored: node => inventory.get(node) ?? null };
}

function unaryConstraint(walk: Walk, node: HirNode, source: Expression<CheckedPhase>, operator: WrittenOperatorConstraint["operator"]): void {
  const occurrence = refOf(walk, node);
  const result = present(walk.operators.get(node.id), "the actual unary operator result position");
  const operand = typeAt(walk, source);
  walk.draft.constraints.push({ kind: "op", occurrence, operator, operands: [operand], result, permissionScope: null });
  walk.draft.evidence.push({ type: operand, node: source, component: { kind: "body", value: refOf(walk, source) } },
    { type: result, node, component: { kind: "body", value: occurrence } });
  walk.typeOf.set(node.id, result);
}

function objectBindingFits(walk: Walk, pattern: BindingPattern<CheckedPhase>, source: Expression<CheckedPhase>, receiver: TyId): Refusal | undefined {
  const { deps, group } = walk.generation;
  const unit = { query: "constraintsOf", key: group.id };
  const ready = readType(deps.types, receiver);
  if (pattern.kind !== "ObjectBindingPattern" || ready.kind !== "shape")
    return notInferredYet(PORT, "an object binding without its actual closed structural receiver", pattern.origin);
  const admit = (work: number) => admitTypePublicationStep(deps.typeWork, work) === null;
  for (let index = 0; index < pattern.elements.nodes.length; index += 1) {
    const reached = admitTypePublicationStep(deps.typeWork);
    if (reached !== null) return refuseTypeConstruction(deps.typeWork, reached, pattern.origin, unit);
    const element = present(pattern.elements.nodes[index], "the actual ordered object binding element");
    const key = checkedBindingKeyOf(element);
    if (key === null)
      return notInferredYet(PORT, "an object binding without an actual named data-field selector", element.origin);
    const member = findMemberByKey(ready.members, key, admit);
    const stopped = admitTypePublicationStep(deps.typeWork, 0);
    if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, element.origin, unit);
    if (member?.kind !== "property" || member.read === null || member.readOrigins.length !== 1
      || member.readOrigins[0]?.kind !== "declared")
      return notInferredYet(PORT, "an object binding without its actual declared data-field read", element.origin);
    const target = element.tsonic.declaration;
    const storage = element.tsonic.declaredType;
    if (target === null || storage.kind !== "available" || storage.value === null)
      return notInferredYet(PORT, "the actual named destination of an object binding", element.origin);
    const definition = target.kind === "definition" ? target.definition : localBinding(deps, target.local).definition;
    if (deps.itemOf(definition) !== element)
      return callerDefect(PORT, "an object binding fit must target its own actual named leaf");
    const occurrence = refOf(walk, element);
    walk.generation.selectionContexts.push({ kind: "member", occurrence, origin: element.origin, method: null });
    walk.draft.constraints.push({ kind: "member", occurrence, receiver, key, access: "read", chain: "ordinary", result: member.read,
      origins: member.readOrigins, bindings: walk.draft.bindings });
    walk.draft.evidence.push({ type: receiver, node: source, component: { kind: "body", value: refOf(walk, source) } },
      { type: member.read, node: element, component: { kind: "body", value: occurrence } });
    const read = readType(deps.types, member.read);
    let presentValue = member.read;
    if (element.initializer !== null && read.kind === "optional") {
      let stopped: ReturnType<typeof admitTypePublicationStep> = null;
      const domain = optionalValueDomainOf(read, value => {
        stopped ??= admitTypePublicationStep(deps.typeWork);
        return stopped === null ? readType(deps.types, value) : null;
      }, (steps, records) => (stopped ??= admitTypePublicationStep(deps.typeWork, steps, records)) === null);
      if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, element.origin, unit);
      if (domain.kind !== "optional-value")
        return notInferredYet(PORT, "a binding default without the actual native present-value domain", element.origin);
      presentValue = domain.present;
    }
    flow(walk, element, presentValue, storage.value, "initialization", { kind: "item", value: { owner: definition, node: element.id } });
  }
  return undefined;
}

function bindingFits(walk: Walk, node: VariableDeclaration<CheckedPhase>): Refusal | undefined {
  const metadata = node.tsonic;
  if ("declaration" in metadata || node.name.kind === "Identifier" || node.initializer === null)
    return callerDefect(PORT, "a binding pattern retains its exact inline source and role");
  const { deps, group } = walk.generation;
  const source = node.initializer;
  if (deps.cuts.syntax(source) !== null) return undefined;
  const unit = { query: "constraintsOf", key: group.id };
  const stop = admitTypePublicationStep(deps.typeWork);
  if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, unit);
  const payload = source.tsonic;
  const value = payload !== null && "value" in payload ? payload.value : payload;
  const checked = value !== null && "views" in value ? value.views.read : null;
  if (checked?.kind !== "available" || metadata.declaredType.kind !== "available")
    return notInferredYet(PORT, "the actual inferred or annotated receiver of a binding pattern", node.origin);
  const carrier = metadata.declaredType.value ?? checked.value;
  flow(walk, source, typeAt(walk, source), carrier, "initialization", { kind: "body", value: refOf(walk, node) });
  if (node.name.kind === "ObjectBindingPattern") return objectBindingFits(walk, node.name, source, carrier);
  return tupleBindingFits(walk, node.name, carrier);
}

function tupleBindingFits(walk: Walk, pattern: BindingPattern<CheckedPhase>, carrier: TyId): Refusal | undefined {
  const { deps, group } = walk.generation;
  const unit = { query: "constraintsOf", key: group.id };
  interface Slots {
    readonly pattern: BindingPattern<CheckedPhase>;
    readonly tuple: Extract<TypeTerm, { readonly kind: "tuple" }>;
    index: number;
  }
  const pending: Slots[] = [];
  const enter = (pattern: BindingPattern<CheckedPhase>, type: TyId): Refusal | undefined => {
    const read = admitTypePublicationStep(deps.typeWork);
    if (read !== null) return refuseTypeConstruction(deps.typeWork, read, pattern.origin, unit);
    const tuple = readType(deps.types, type);
    if (pattern.kind !== "ArrayBindingPattern" || tuple.kind !== "tuple" || pattern.elements.nodes.length > tuple.elements.length)
      return notInferredYet(PORT, "a fixed tuple binding without its actual ordered slots", pattern.origin);
    pending.push({ pattern, tuple, index: 0 });
    return undefined;
  };
  const opened = enter(pattern, carrier);
  if (opened !== undefined) return opened;
  for (let frame = pending.at(-1); frame !== undefined; frame = pending.at(-1)) {
    const { pattern, tuple, index } = frame;
    if (index === pattern.elements.nodes.length) { pending.pop(); continue; }
    const reached = admitTypePublicationStep(deps.typeWork);
    if (reached !== null) return refuseTypeConstruction(deps.typeWork, reached, pattern.origin, unit);
    frame.index += 1;
    const element = present(pattern.elements.nodes[index], "the actual ordered binding element");
    const slot = tuple.elements[index];
    if (slot?.kind !== "required" || element.dotDotDotToken !== null || element.initializer !== null || element.propertyName !== null)
      return notInferredYet(PORT, "a binding requiring non-required slot or default selection", element.origin);
    const name = element.name;
    if (name === null) continue;
    if (name.kind !== "Identifier") {
      const nested = enter(name, slot.type);
      if (nested !== undefined) return nested;
      continue;
    }
    const target = element.tsonic.declaration;
    const storage = element.tsonic.declaredType;
    if (target === null || storage.kind !== "available" || storage.value === null)
      return notInferredYet(PORT, "the actual named destination of a binding slot", element.origin);
    const definition = target.kind === "definition" ? target.definition : localBinding(deps, target.local).definition;
    if (deps.itemOf(definition) !== element)
      return callerDefect(PORT, "a binding fit must target its own actual named leaf");
    flow(walk, element, slot.type, storage.value, "initialization", { kind: "item", value: { owner: definition, node: element.id } });
  }
  return undefined;
}

function checkedMethodCallee(walk: Walk, node: CallExpression<CheckedPhase>): BoundMethodCallee | TypePublicationStop | undefined {
  const captured = node.tsonic.application;
  if (captured.kind !== "available") return undefined;
  const application = captured.value;
  if (application.kind !== "call" || application.receiver === null || application.candidates.kind !== "available"
    || application.resolvedSignature.kind !== "available" || application.resolvedSignature.value === null) return undefined;
  const { deps } = walk.generation;
  const reached = admitTypePublicationStep(deps.typeWork, 2);
  if (reached !== null) return reached;
  let callee = node.expression;
  while (callee.kind === "ParenthesizedExpression") {
    const read = admitTypePublicationStep(deps.typeWork);
    if (read !== null) return read;
    callee = callee.expression;
  }
  if (callee.kind !== "PropertyAccessExpression" || callee.questionDotToken !== null) return undefined;
  if (callee.expression.id !== application.receiver || callee.tsonic.role !== "value")
    return callerDefect(PORT, "a method selection must retain its actual checked access and receiver");
  const list = walk.draft.candidates.get(application.candidates.value);
  const candidate = list?.candidates[0];
  if (candidate === undefined || list?.candidates.length !== 1 || candidate.appliedSignature.kind !== "available"
    || candidate.appliedSignature.value !== application.resolvedSignature.value)
    return callerDefect(PORT, "a selected receiver call must retain its actual checked candidate");
  if (candidate.bindings.kind !== "available") return undefined;
  const identity = admitTypePublicationStep(deps.typeWork, 1 + candidate.declaration.length);
  if (identity !== null) return identity;
  const item = deps.itemOf(candidate.declaration);
  if (item.kind !== "MethodDeclaration" && item.kind !== "MethodSignature") return undefined;
  if (item.tsonic.definition !== candidate.declaration)
    return callerDefect(PORT, "a method callee must retain its own checked method declaration");
  let designatorRead: TyId | null = null;
  if (application.stringSearch !== null) {
    const paid = admitTypePublicationStep(deps.typeWork, 4);
    if (paid !== null) return paid;
    const supplied = callee.tsonic.value.views.read;
    if (item.kind !== "MethodSignature" || item.id !== application.stringSearch.node
      || candidate.declaration !== application.stringSearch.owner || supplied.kind !== "available"
      || readType(deps.types, supplied.value).kind !== "callable")
      return callerDefect(PORT, "a string search must retain its closed checked method designator");
    designatorRead = supplied.value;
  } else if (item.kind === "MethodDeclaration" && item.body === null && item.tsonic.core.provider.kind === "available"
    && item.tsonic.core.provider.value !== null) {
    let stop: TypePublicationStop | null = null;
    const qualifier = checkedClassCallQualifierOf(refOf(walk, node), candidate.declaration, {
      bindingOf: deps.bindingOf, nodeOf: deps.checkedNodeOf, itemOf: deps.itemOf, typeOf: type => readType(deps.types, type),
      admit: (work, records) => (stop ??= admitTypePublicationStep(deps.typeWork, work, records)) === null,
    }, null);
    if (stop !== null) return stop;
    if (qualifier !== null) {
      const paid = admitTypePublicationStep(deps.typeWork, 2);
      if (paid !== null) return paid;
      const supplied = callee.tsonic.value.views.read;
      if (supplied.kind !== "available" || readType(deps.types, supplied.value).kind !== "callable")
        return callerDefect(PORT, "a selected native static method must retain its actual checked callable value");
      designatorRead = supplied.value;
    }
  }
  const retain = admitTypePublicationStep(deps.typeWork, 4, 2);
  return retain ?? { call: refOf(walk, node), declaration: candidate.declaration, offer: candidate.endpoints, bindings: candidate.bindings.value, designatorRead };
}

function stringSearchConstraint(walk: Walk, node: CallExpression<CheckedPhase>, application: Extract<HirApplication, { readonly kind: "call" }>,
  receiver: Expression<CheckedPhase>): Refusal | undefined {
  const { deps, group } = walk.generation;
  const stopped = admitTypePublicationStep(deps.typeWork, 3, 5);
  const unit = { query: "constraintsOf", key: group.id };
  if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, node.origin, unit);
  const declaration = application.stringSearch;
  const arguments_ = node.arguments?.nodes ?? [];
  if (declaration === null || node.questionDotToken !== null || application.valueOperand !== null
    || application.typeArguments.length !== 0 || arguments_.length < 1 || arguments_.length > 2
    || application.arguments.length !== arguments_.length)
    return callerDefect(PORT, "a string search requires its selected receiver, needle and optional position");
  const occurrence = refOf(walk, node);
  const result = present(walk.operators.get(node.id), "the actual string search result position");
  const receiverType = typeAt(walk, receiver);
  const operands = [receiverType];
  walk.draft.evidence.push({ type: receiverType, node: receiver, component: { kind: "body", value: refOf(walk, receiver) } });
  for (let position = 0; position < arguments_.length; ++position) {
    const paid = admitTypePublicationStep(deps.typeWork, 2, 2);
    if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, unit);
    const checked = application.arguments[position];
    const operand = arguments_[position];
    if (checked?.kind !== "value" || operand === undefined || operand.kind === "SpreadElement" || checked.expression !== operand.id)
      return callerDefect(PORT, "a string search must use the actual ordered checked arguments");
    const type = typeAt(walk, operand);
    operands.push(type);
    walk.draft.evidence.push({ type, node: operand, component: { kind: "body", value: refOf(walk, operand) } });
  }
  walk.draft.constraints.push({ kind: "op", occurrence, operator: "string-search", operands, result, declaration, permissionScope: null });
  walk.draft.evidence.push({ type: result, node, component: { kind: "body", value: occurrence } });
  walk.typeOf.set(node.id, result);
  return undefined;
}

function leave(walk: Walk, node: HirNode, readWriteTarget: boolean, caseSubject: Expression<CheckedPhase> | undefined,
  authoredCallee: boolean, methodCallee: BoundMethodCallee | undefined, inferredNumbers: ReadonlyMap<NodeId, TyId> | undefined,
  chainContinues: boolean, selectionTarget: TyId | undefined): Refusal | FormCutRequest | undefined {
  const quotation = layoutQuotation(node);
  if (node.kind === "ForOfStatement" || node.kind === "ForInStatement") return iterationBinding(walk, node);
  if (node.kind === "YieldExpression") return directYield(walk, node);
  if (node.kind === "AwaitExpression") return sourceAwait(walk, node);
  if ((node.kind === "ArrowFunction" || node.kind === "FunctionExpression") && !("role" in node.tsonic)) return closureConstraint(walk, node);
  else if (node.kind === "Identifier") {
    if (authoredCallee) {
      const { deps, group } = walk.generation;
      const stop = admitTypePublicationStep(deps.typeWork, 2);
      if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, { query: "constraintsOf", key: group.id });
      const read = node.tsonic.role === "value" ? node.tsonic.value.views.read : null;
      if (read?.kind !== "available" || readType(deps.types, read.value).kind !== "callable")
        return notInferredYet(PORT, "the actual checked type of an authored direct callee", node.origin);
      walk.typeOf.set(node.id, read.value);
      return;
    }
    const result = localType(walk, node, readWriteTarget);
    if (typeof result === "object" && "kind" in result) return result;
    walk.typeOf.set(node.id, result);
  }
  else if (node.kind === "ThisKeyword" || node.kind === "SuperKeyword") {
    const { deps, group } = walk.generation;
    const paid = admitTypePublicationStep(deps.typeWork);
    if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, { query: "constraintsOf", key: group.id });
    if (node.tsonic.role !== "value" || node.tsonic.value.views.read.kind !== "available")
      return notInferredYet(PORT, "the actual checked receiver type", node.origin);
    walk.typeOf.set(node.id, node.tsonic.value.views.read.value);
  }
  else if (node.kind === "TrueKeyword" || node.kind === "FalseKeyword" || node.kind === "NumericLiteral" || node.kind === "BigIntLiteral" || node.kind === "StringLiteral"
    || node.kind === "NoSubstitutionTemplateLiteral" || node.kind === "NullKeyword") {
    if (node.tsonic.role !== "value" || node.tsonic.value.views.read.kind !== "available")
      return notInferredYet(PORT, "the actual checked literal value type", node.origin);
    if (!walk.typeOf.has(node.id)) walk.typeOf.set(node.id, node.tsonic.value.views.read.value);
  }
  else if (node.kind === "TemplateExpression") {
    const { deps, group } = walk.generation;
    const keep = admitTypePublicationStep(deps.typeWork, 3, 4);
    const unit = { query: "constraintsOf", key: group.id };
    if (keep !== null) return refuseTypeConstruction(deps.typeWork, keep, node.origin, unit);
    const occurrence = refOf(walk, node);
    const result = internType(deps.types, { kind: "string" });
    const operands: Slot[] = [];
    const spans = node.templateSpans.nodes;
    for (let index = 0; index < spans.length; index++) {
      const step = admitTypePublicationStep(deps.typeWork, 2, 3);
      if (step !== null) return refuseTypeConstruction(deps.typeWork, step, node.origin, unit);
      const source = present(spans[index], "an authored template span").expression;
      const type = typeAt(walk, source);
      operands.push(type);
      walk.draft.evidence.push({ type, node: source, component: { kind: "body", value: refOf(walk, source) } });
    }
    walk.draft.constraints.push({ kind: "op", occurrence, operator: "interpolate", operands, result, permissionScope: null });
    walk.draft.evidence.push({ type: result, node, component: { kind: "body", value: occurrence } });
    walk.typeOf.set(node.id, result);
  }
  else if (node.kind === "ParenthesizedExpression") walk.typeOf.set(node.id, typeAt(walk, node.expression));
  else if (node.kind === "VariableDeclaration") return bindingFits(walk, node);
  else if (node.kind === "CaseClause") {
    const subject = present(caseSubject, "the actual enclosing switch subject");
    const { deps } = walk.generation;
    if (deps.cuts.syntax(subject) !== null || deps.cuts.syntax(node.expression) !== null) return;
    const occurrence = refOf(walk, node);
    const subjectType = typeAt(walk, subject);
    const labelType = typeAt(walk, node.expression);
    const literal = constrainOperatorLiteral(walk, node, subject, node.expression, subjectType, labelType, "scalar-equality");
    if (literal !== undefined) return literal;
    const result = internType(deps.types, { kind: "primitive", primitive: "bool" });
    walk.draft.constraints.push({ kind: "op", occurrence, operator: "===", operands: [subjectType, labelType], result, permissionScope: null });
    walk.draft.evidence.push({ type: subjectType, node: subject, component: { kind: "body", value: refOf(walk, subject) } },
      { type: labelType, node: node.expression, component: { kind: "body", value: refOf(walk, node.expression) } },
      { type: result, node, component: { kind: "body", value: occurrence } });
  }
  else if (node.kind === "NonNullExpression") {
    if (node.tsonic.views.read.kind !== "available")
      return notInferredYet(PORT, "a non-null assertion without its actual checked result", node.origin);
    const operand = typeAt(walk, node.expression);
    walk.typeOf.set(node.id, operand);
  }
  else if (node.kind === "AsExpression" || node.kind === "TypeAssertionExpression" || node.kind === "SatisfiesExpression") {
    const target = node.type.tsonic.type;
    const result = node.tsonic.views.read;
    if (target.kind !== "available" || result.kind !== "available" || target.value !== result.value)
      return notInferredYet(PORT, "an assertion without the same ready authored target and checked result", node.origin);
    const operand = typeAt(walk, node.expression);
    let selected: Slot = result.value;
    if (node.kind !== "SatisfiesExpression") {
      if (operand !== selected) {
        const { deps, group } = walk.generation;
        const unit = { query: "constraintsOf", key: group.id };
        const destinationRead = admitTypePublicationStep(deps.typeWork);
        if (destinationRead !== null) return refuseTypeConstruction(deps.typeWork, destinationRead, node.origin, unit);
        const destination = readType(deps.types, selected);
        if (isNominalInstance(destination)) selected = operand;
        else if (destination.kind === "primitive"
          && (isNativeIntegerPrimitive(destination.primitive) || isNativeBinaryFloatPrimitive(destination.primitive))) {
          const reached = checkedResultLiteralOf(node.expression, "assertion-value", () => admitTypePublicationStep(deps.typeWork));
          if (reached.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, reached.stop, node.origin, unit);
          const literal = reached.value;
          if (reached.site?.kind === "PrefixUnaryExpression") {
            const paid = admitTypePublicationStep(deps.typeWork);
            if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, unit);
            const type = typeAt(walk, reached.site);
            if (typeof type !== "number" || readType(deps.types, type).kind !== "open")
              return callerDefect(PORT, "a signed assertion requires its actual literal type variable");
            const fit = retainDestinationLiteral(walk, reached.site, selected, type);
            if (fit !== true) return fit;
          } else if (literal !== null) flow(walk, literal, typeAt(walk, literal), selected, "initialization", { kind: "body", value: refOf(walk, node.type) });
          else {
            const paid = admitTypePublicationStep(deps.typeWork);
            if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, unit);
            const actual = readySlotType(walk.generation, operand);
            const source = actual === undefined ? null : readType(deps.types, actual);
            if (source?.kind === "error" || source?.kind === "primitive"
              && (isNativeIntegerPrimitive(source.primitive) || isNativeBinaryFloatPrimitive(source.primitive)))
              selected = operand;
          }
        } else if (typeof operand === "number" && destination.kind === "tuple") {
          const contextual = checkedContextualTupleAssertionOf(node, type => readType(deps.types, type).kind === "tuple",
            () => admitTypePublicationStep(deps.typeWork));
          if (contextual.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, contextual.stop, node.origin, unit);
          if (contextual.value?.product === operand) selected = operand;
        }
      }
    }
    walk.typeOf.set(node.id, selected);
  }
  else if (node.kind === "ConditionalExpression") {
    const { deps, group } = walk.generation;
    const occurrence = refOf(walk, node);
    const admitted = admitTypePublicationStep(deps.typeWork, 4, 6);
    if (admitted !== null) return refuseTypeConstruction(deps.typeWork, admitted, node.origin, { query: "constraintsOf", key: group.id });
    const result = present(walk.operators.get(node.id), "the actual conditional result position");
    const condition = typeAt(walk, node.condition), whenTrue = typeAt(walk, node.whenTrue), whenFalse = typeAt(walk, node.whenFalse);
    if (whenTrue !== whenFalse && (selectionTarget === undefined || readType(deps.types, selectionTarget).kind === "union")) {
      const literal = constrainOperatorLiteral(walk, node, node.whenTrue, node.whenFalse, whenTrue, whenFalse, "direct");
      if (literal !== undefined) return literal;
    }
    const read = node.tsonic.views.read;
    const checkedResult = selectionTarget ?? (read.kind === "available" ? read.value : null);
    walk.draft.constraints.push({ kind: "op", occurrence, operator: "conditional", checkedResult,
      operands: [condition, whenTrue, whenFalse], result, permissionScope: null });
    const evidence: readonly (readonly [Slot, HirNode])[] = [[condition, node.condition], [whenTrue, node.whenTrue], [whenFalse, node.whenFalse], [result, node]];
    for (const [type, source] of evidence)
      walk.draft.evidence.push({ type, node: source, component: { kind: "body", value: refOf(walk, source) } });
    if (whenTrue !== whenFalse) {
      const fit = admitTypePublicationStep(deps.typeWork, 4, 8);
      if (fit !== null) return refuseTypeConstruction(deps.typeWork, fit, node.origin, { query: "constraintsOf", key: group.id });
      const target = { kind: "body", value: occurrence } satisfies SourceNodeRef;
      flow(walk, node.whenTrue, whenTrue, result, "selection", target);
      flow(walk, node.whenFalse, whenFalse, result, "selection", target);
    }
    walk.typeOf.set(node.id, result);
  }
  else if (quotation !== null) {
    const type = quotation.views.contextual;
    if (type.kind !== "available" || type.value === null)
      return notInferredYet(PORT, "the exact contextual formal of a layout quotation", node.origin);
    walk.typeOf.set(node.id, type.value);
  }
  else if (node.kind === "ObjectLiteralExpression") return objectConstruction(walk, node);
  else if (node.kind === "ElementAccessExpression" && !("key" in node.tsonic)) {
    const selected = node.tsonic;
    if (node.questionDotToken !== null)
      return notInferredYet(PORT, "this selected element access", node.origin);
    const access = selected.role === "value" ? "read" : selected.access;
    const checked = selected.role === "value" ? selected.value.views.read : null;
    const storage = selected.role === "assignment-target" ? checkedMemberStorageOf(node) : null;
    if (selected.role === "value" ? checked?.kind !== "available"
      : storage === null || (access === "read-write" && storage.read !== storage.write))
      return notInferredYet(PORT, "the actual checked index result and reached storage types", node.origin);
    const result = present(walk.operators.get(node.id), "the actual native index result position");
    const occurrence = refOf(walk, node);
    const receiver = typeAt(walk, node.expression);
    const key = typeAt(walk, node.argumentExpression);
    walk.generation.selectionContexts.push({ kind: "index", occurrence, origin: node.origin });
    walk.draft.constraints.push({ kind: "index", occurrence, receiver, key, access, result, bindings: walk.draft.bindings });
    walk.draft.evidence.push({ type: receiver, node: node.expression, component: { kind: "body", value: refOf(walk, node.expression) } },
      { type: key, node: node.argumentExpression, component: { kind: "body", value: refOf(walk, node.argumentExpression) } },
      { type: result, node, component: { kind: "body", value: occurrence } });
    walk.typeOf.set(node.id, result);
  }
  else if (node.kind === "PropertyAccessExpression" || node.kind === "ElementAccessExpression") {
    const optionalChain = node.flags.includes("OptionalChain");
    if (optionalChain && (node.kind !== "PropertyAccessExpression" || methodCallee !== undefined
      || node.tsonic.role !== "value" && node.tsonic.role !== "array-extent" && node.tsonic.role !== "string-extent"))
      return notInferredYet(PORT, "the present member read and the absent outcome of its optional chain", node.origin);
    const chain: PropertyChainRole = !optionalChain ? "ordinary" : chainContinues
      ? node.questionDotToken === null ? "segment" : "guard"
      : node.questionDotToken === null ? "result" : "guarded-result";
    if (node.kind === "PropertyAccessExpression" && (node.tsonic.role === "array-extent" || node.tsonic.role === "string-extent")) {
      const occurrence = refOf(walk, node);
      const receiver = typeAt(walk, node.expression);
      const result = present(walk.operators.get(node.id), "the actual native extent result position");
      walk.draft.constraints.push({ kind: "op", occurrence, operator: node.tsonic.role, operands: [receiver], result,
        declaration: node.tsonic.selectedMember, chain, permissionScope: null });
      walk.draft.evidence.push({ type: receiver, node: node.expression, component: { kind: "body", value: refOf(walk, node.expression) } },
        { type: result, node, component: { kind: "body", value: occurrence } });
      walk.typeOf.set(node.id, result);
      return undefined;
    }
    if (node.kind === "PropertyAccessExpression" && node.tsonic.role === "number-constant") {
      const read = node.tsonic.value.views.read;
      if (read.kind !== "available") return callerDefect(PORT, "a standard numeric constant requires its checked read");
      walk.typeOf.set(node.id, read.value);
      return undefined;
    }
    if (node.kind === "PropertyAccessExpression" && node.tsonic.role === "enum-member") {
      const declaration = node.tsonic.selectedMember;
      const member = walk.generation.deps.itemOf(declaration.owner);
      if (member.kind !== "EnumMember" || member.id !== declaration.node)
        return callerDefect(PORT, "a qualified enum read retains its actual member");
      walk.typeOf.set(node.id, enumValueType(walk, member, declaration.owner));
      return undefined;
    }
    const selected = node.tsonic;
    if (selected.role !== "value" && selected.role !== "assignment-target")
      return callerDefect(PORT, "a member selection requires its actual read or write role");
    const access = selected.role === "value" ? methodCallee === undefined ? "read" : "call" : selected.access;
    const storage = access === "read" || access === "call" ? null : checkedMemberStorageOf(node);
    const key = checkedMemberKeyOf(node);
    if (selected.origins.kind !== "available"
      || access !== "read" && access !== "call" && storage === null || key === null)
      return notInferredYet(PORT, "the actual checked member key and declaration origins", node.origin);
    const original = selected.origins.value.length === 1 ? selected.origins.value[0] : undefined;
    const { deps, group, outsideParts } = walk.generation;
    let inferredField: InferredPartType | undefined;
    if (original?.kind === "declared" && access !== "call" && outsideParts.size !== 0) {
      const paid = admitTypePublicationStep(deps.typeWork, 2 + original.declaration.length);
      if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, { query: "constraintsOf", key: group.id });
      inferredField = outsideParts.get(inferredPartKey({ definition: original.declaration, part: { kind: "field" } }));
    }
    let result: TyId;
    if (storage === null) result = present(walk.operators.get(node.id), "the actual member result position");
    else if (inferredField === undefined) result = storage.read ?? storage.write;
    else {
      const diagnostic = allocate(walk, { kind: "local", local: null, occurrence: refOf(walk, node) });
      if (diagnostic !== null) return { kind: "refused", diagnostics: [diagnostic] };
      result = internType(deps.types, { kind: "open", group: group.id, variable: walk.generation.nextVariable - 1 });
    }
    const receiver = typeAt(walk, node.expression);
    const occurrence = refOf(walk, node);
    walk.generation.selectionContexts.push({ kind: "member", occurrence, origin: node.origin, method: methodCallee ?? null });
    walk.draft.constraints.push({ kind: "member", occurrence, receiver,
      key, access, chain, result, ...(inferredField === undefined ? {} : { inferredField }), origins: selected.origins.value, bindings: walk.draft.bindings });
    walk.draft.evidence.push({ type: receiver, node: node.expression, component: { kind: "body", value: refOf(walk, node.expression) } },
      { type: result, node, component: { kind: "body", value: refOf(walk, node) } });
    walk.typeOf.set(node.id, result);
  }
  else if (node.kind === "TypeOfExpression" || node.kind === "VoidExpression")
    unaryConstraint(walk, node, node.expression, node.kind === "TypeOfExpression" ? "typeof" : "void");
  else if (node.kind === "PrefixUnaryExpression" || node.kind === "PostfixUnaryExpression") {
    if (node.kind === "PrefixUnaryExpression" && walk.typeOf.has(node.id)) return;
    const operator = prefixOperatorOf(node.operator);
    if (operator === "++" || operator === "--") {
      const leaf = unparenthesizedExpression<CheckedPhase>(node.operand);
      const target = leaf.kind === "Identifier" ? leaf.tsonic : null;
      if (node.tsonic.role !== "update") return notInferredYet(PORT, "the actual checked update role", node.origin);
      if ((leaf.kind === "PropertyAccessExpression" || leaf.kind === "ElementAccessExpression" && "key" in leaf.tsonic)
        && leaf.tsonic.role === "assignment-target" && leaf.tsonic.access === "read-write") {
        const storage = checkedMemberStorageOf(leaf);
        const place = leaf.tsonic.place;
        const { deps, group } = walk.generation;
        let stopped: TypePublicationStop | null = null;
        const same = storage !== null && storage.read === storage.write && place.kind === "available" && node.tsonic.target.kind === "available"
          && sameCheckedMemberTarget(leaf.expression.id, node.tsonic.target.value, place.value,
            work => (stopped ??= admitTypePublicationStep(deps.typeWork, work)) === null);
        if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, node.origin, { query: "constraintsOf", key: group.id });
        if (!same) return notInferredYet(PORT, "the actual selected read-write member update target", node.origin);
      } else {
        const storage = target?.role === "assignment-target" && target.access === "read-write"
          ? readWriteRootStorageOf(target.place, target.resolution) : null;
        if (target?.role !== "assignment-target" || storage === null || readWriteRootStorageOf(node.tsonic.target, target.resolution) !== storage)
          return notInferredYet(PORT, "the actual selected read-write root update target", node.origin);
      }
    } else if (node.tsonic.role !== "value")
      return notInferredYet(PORT, `the unary operator ${node.operator} of role ${node.tsonic.role}`, node.origin);
    unaryConstraint(walk, node, node.operand, operator);
  }
  else if (node.kind === "BinaryExpression") {
    if (node.tsonic.role === "sequence") {
      if (node.operatorToken.kind !== "CommaToken") return callerDefect(PORT, "a sequence without its authored comma");
      walk.typeOf.set(node.id, typeAt(walk, node.right));
      return;
    }
    if (node.tsonic.role === "short-circuit") {
      if (node.operatorToken.kind === "QuestionQuestionToken") {
        const { deps, group } = walk.generation;
        const occurrence = refOf(walk, node);
        const failed = (stop: TypePublicationStop) => refuseTypeConstruction(deps.typeWork, stop, node.origin,
          { query: "constraintsOf", key: group.id });
        const keep = admitTypePublicationStep(deps.typeWork, 3, 5);
        if (keep !== null) return failed(keep);
        const result = present(walk.operators.get(node.id), "the actual coalescing result position");
        const left = typeAt(walk, node.left);
        const right = typeAt(walk, node.right);
        const fallback = checkedResultLiteralOf(node.right, "coalescing-fallback", () => admitTypePublicationStep(deps.typeWork));
        if (fallback.kind === "resource-stop") return failed(fallback.stop);
        const literal = fallback.site;
        if (literal !== null) {
          const selected = typeAt(walk, literal);
          if (typeof selected !== "number" || readType(deps.types, selected).kind !== "open")
            return callerDefect(PORT, "the actual native fallback literal must own its inference variable");
          const demand = admitTypePublicationStep(deps.typeWork, 1, 3);
          if (demand !== null) return failed(demand);
          walk.draft.constraints.push({ kind: "eq", occurrence, sourceView: "optional-present", left, right: selected });
          walk.draft.evidence.push({ type: left, node: node.left, component: { kind: "body", value: refOf(walk, node.left) } },
            { type: selected, node: literal, component: { kind: "body", value: refOf(walk, literal) } });
        }
        walk.draft.constraints.push({ kind: "op", occurrence, operator: "coalesce", operands: [left, right], result, permissionScope: null });
        walk.draft.evidence.push({ type: left, node: node.left, component: { kind: "body", value: refOf(walk, node.left) } },
          { type: right, node: node.right, component: { kind: "body", value: refOf(walk, node.right) } },
          { type: result, node, component: { kind: "body", value: occurrence } });
        walk.typeOf.set(node.id, result);
        return;
      }
      const result = node.tsonic.value.views.read;
      if (shortCircuitOperatorOf(node.operatorToken.kind, "short-circuit") === null || result.kind !== "available")
        return notInferredYet(PORT, "a short-circuit expression without its authored operator and checked result", node.origin);
      const right = typeAt(walk, node.right);
      const { deps, group } = walk.generation;
      const target = readType(deps.types, result.value);
      let storage = result.value;
      if (target.kind === "literal" && target.value.kind === "boolean") {
        const stop = admitTypePublicationStep(deps.typeWork, 2);
        if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, { query: "constraintsOf", key: group.id });
        const control = readySlotType(walk.generation, typeAt(walk, node.left));
        const guard = control === undefined ? null : readType(deps.types, control);
        if (guard?.kind !== "literal" || guard.value.kind !== "boolean") storage = target.base;
      }
      if (storage !== result.value || right !== storage && target.kind === "primitive" && target.primitive === "bool")
        flow(walk, node.right, right, storage, "selection", { kind: "body", value: refOf(walk, node) });
      walk.typeOf.set(node.id, storage);
      return;
    }
    const compoundOperator = compoundAssignmentOperatorOf(node.operatorToken.kind);
    const reads = compoundOperator !== null || shortCircuitOperatorOf(node.operatorToken.kind, "assignment") !== null;
    if ((node.operatorToken.kind === "EqualsToken" || reads) && node.tsonic.role === "assignment") {
      const target = node.tsonic.target;
      const leaf = unparenthesizedExpression<CheckedPhase>(node.left);
      const name = leaf.kind === "Identifier" ? leaf.tsonic : null;
      const storageOf = reads ? readWriteRootStorageOf : writableRootStorageOf;
      if (leaf.kind === "PropertyAccessExpression" || leaf.kind === "ElementAccessExpression") {
        const member = leaf.tsonic;
        const storage = checkedMemberStorageOf(leaf);
        if (member.role !== "assignment-target" || member.place.kind !== "available" || target.kind !== "available"
          || member.access !== (reads ? "read-write" : "write")
          || storage === null || (reads && storage.read !== storage.write))
          return notInferredYet(PORT, "the actual selected writable member target", node.origin);
        const { deps, group } = walk.generation;
        let stopped: TypePublicationStop | null = null;
        const same = sameCheckedMemberTarget(leaf.expression.id, target.value, member.place.value,
          work => (stopped ??= admitTypePublicationStep(deps.typeWork, work)) === null);
        if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, node.origin, { query: "constraintsOf", key: group.id });
        if (!same) return notInferredYet(PORT, "the actual selected writable member target", node.origin);
      } else {
        const selected = name?.role === "assignment-target" && name.access === (reads ? "read-write" : "write")
          && (!reads || compoundOperator !== null || name.resolution.kind === "local") ? storageOf(target, name.resolution) : null;
        if (selected === null || name?.role !== "assignment-target" || storageOf(name.place, name.resolution) !== selected)
          return notInferredYet(PORT, "the actual writable root assignment target", node.origin);
      }
      const storage = typeAt(walk, node.left);
      const targetComponent: SourceNodeRef = { kind: "body", value: refOf(walk, leaf) };
      const { deps, group } = walk.generation;
      const reached = checkedResultLiteralOf(node.right, "value-result", () => admitTypePublicationStep(deps.typeWork));
      if (reached.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, reached.stop, node.origin,
        { query: "constraintsOf", key: group.id });
      const literal = reached.value;
      let right = typeAt(walk, node.right);
      if (literal?.tsonic.role === "value" && literal.tsonic.literal.kind === "number") {
        const types = walk.generation.deps.types;
        const checked = typeof right === "number" && !reads ? readType(types, right) : null;
        const optional = checked?.kind === "literal" && typeof storage === "number" && checked.base !== storage ? readType(types, storage) : null;
        const payload = checked?.kind === "literal" && optional?.kind === "optional" && optional.value === checked.base
          ? readType(types, optional.value) : null;
        if (checked?.kind !== "literal" || (checked.base !== storage
          && (payload?.kind !== "primitive" || payload.primitive !== "float64"))) {
          const occurrence = refOf(walk, literal);
          walk.draft.constraints.push({ kind: "literal", occurrence, value: literal.tsonic.literal, destination: storage });
          walk.draft.evidence.push({ type: storage, node: leaf, component: targetComponent });
          walk.typeOf.set(node.right.id, storage);
          right = storage;
        }
      }
      if (compoundOperator !== null) {
        const occurrence = refOf(walk, node);
        const result = present(walk.operators.get(node.id), "the actual assignment calculation result position");
        walk.draft.constraints.push({ kind: "op", occurrence, operator: compoundOperator,
          operands: [storage, right], result, permissionScope: null });
        walk.draft.evidence.push({ type: storage, node: leaf, component: targetComponent },
          { type: right, node: node.right, component: { kind: "body", value: refOf(walk, node.right) } },
          { type: result, node, component: { kind: "body", value: occurrence } });
        const { deps, group } = walk.generation;
        let stopped: ReturnType<typeof admitTypePublicationStep> = null;
        const target = compoundStorageInitializer(deps, node, () => (stopped ??= admitTypePublicationStep(deps.typeWork)) === null);
        if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, node.origin, { query: "constraintsOf", key: group.id });
        if (target !== null) {
          if (!walk.generation.ownParts.has(inferredPartKey({ definition: target.definition, part: { kind: "variable" } })))
            return callerDefect(PORT, "a compound storage write belongs to its own initializer component");
          const keep = admitTypePublicationStep(deps.typeWork, 1, 2);
          if (keep !== null) return refuseTypeConstruction(deps.typeWork, keep, node.origin, { query: "constraintsOf", key: group.id });
          walk.generation.carrierDemands.push({ draft: walk.draft, occurrence, initializer: target, operand: node.right, type: right });
        }
        walk.typeOf.set(node.id, result);
      } else {
        const fitted = constrainNumericOperand(walk, node.right, storage);
        if (typeof fitted !== "boolean") return fitted;
        flow(walk, node.right, right, storage, "assignment", targetComponent);
        walk.typeOf.set(node.id, storage);
      }
      return;
    }
    const operator = binaryOperatorOf(node.operatorToken.kind);
    const arithmetic = operator === "+" || operator === "-" || operator === "*" || operator === "/" || operator === "%"
      || operator === "&" || operator === "|" || operator === "^" || operator === "<<" || operator === ">>" || operator === ">>>";
    if (reads || operator === null || (arithmetic ? node.tsonic.role !== "arithmetic" : node.tsonic.role !== "comparison"))
      return notInferredYet(PORT, `the binary operator ${node.operatorToken.kind}`, node.origin);
    const result = present(walk.operators.get(node.id), "the actual operator result position");
    const left = typeAt(walk, node.left);
    const right = typeAt(walk, node.right);
    const occurrence = refOf(walk, node);
    if (operator !== "in" && operator !== "instanceof") {
      const literal = constrainOperatorLiteral(walk, node, node.left, node.right, left, right,
        operator === "==" || operator === "===" || operator === "!=" || operator === "!==" ? "scalar-equality" : "direct");
      if (literal !== undefined) return literal;
    }
    walk.draft.constraints.push({ kind: "op", occurrence, operator,
      operands: [left, right], result, permissionScope: null });
    const evidence: readonly (readonly [Slot, HirNode])[] = [[left, node.left], [right, node.right], [result, node]];
    for (const [type, source] of evidence)
      walk.draft.evidence.push({ type, node: source, component: { kind: "body", value: refOf(walk, source) } });
    walk.typeOf.set(node.id, result);
  } else if (node.kind === "CallExpression" || node.kind === "NewExpression") {
    const placement = checkedArgumentPlacementOf(node);
    if (node.kind === "CallExpression" && placement !== null) {
      const { deps, group } = walk.generation;
      const paid = admitTypePublicationStep(deps.typeWork);
      if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, { query: "constraintsOf", key: group.id });
      const operand = checkedArgumentOperandOf(node, placement, walk.draft.body.body);
      if (operand === null) return callerDefect(PORT, "an argument placement must retain its actual storage operand");
      walk.typeOf.set(node.id, typeAt(walk, operand));
      return;
    }
    const mode = node.kind === "NewExpression" ? "construct"
      : node.expression.kind === "SuperKeyword" ? "base-initialization" : "call";
    const kind = mode === "call" ? "call" : "construct";
    const { deps, group } = walk.generation;
    if (kind === "construct") {
      const admission = admitTypePublicationStep(deps.typeWork, 4, 4);
      if (admission !== null) return refuseTypeConstruction(deps.typeWork, admission, node.origin, { query: "constraintsOf", key: group.id });
    }
    const captured = node.tsonic.application;
    if (captured.kind !== "available" || captured.value.kind !== mode || captured.value.candidates.kind !== "available")
      return notInferredYet(PORT, "the actual captured application candidate inventory", node.origin);
    const receiverId = captured.value.receiver;
    let receiverNode: Expression<CheckedPhase> | null = null;
    if (receiverId !== null) {
      const read = admitTypePublicationStep(deps.typeWork, 2);
      if (read !== null) return refuseTypeConstruction(deps.typeWork, read, node.origin, { query: "constraintsOf", key: group.id });
      const callee = unparenthesizedExpression<CheckedPhase>(node.expression);
      if (kind !== "call" || (callee.kind !== "PropertyAccessExpression" && callee.kind !== "ElementAccessExpression")
        || callee.expression.id !== receiverId)
        return callerDefect(PORT, "a call receiver contribution must retain its actual checked callee operand");
      const retain = admitTypePublicationStep(deps.typeWork, 2, 5);
      if (retain !== null) return refuseTypeConstruction(deps.typeWork, retain, node.origin, { query: "constraintsOf", key: group.id });
      receiverNode = callee.expression;
    }
    if (captured.value.kind === "call" && captured.value.stringSearch !== null) {
      if (node.kind !== "CallExpression" || receiverNode === null)
        return callerDefect(PORT, "a string search needs its actual checked receiver occurrence");
      return stringSearchConstraint(walk, node, captured.value, receiverNode);
    }
    const authoredTypes = node.typeArguments?.nodes ?? [];
    const authoredArguments = node.arguments?.nodes ?? [];
    const typeArguments = captured.value.typeArguments;
    if (typeArguments.length !== authoredTypes.length)
      return callerDefect(PORT, "a call retains its actual authored type-argument inventory");
    if (captured.value.arguments.length !== authoredArguments.length)
      return callerDefect(PORT, "a call retains its actual captured source argument inventory");
    const candidates = walk.draft.candidates.get(captured.value.candidates.value);
    const candidate = candidates?.id === captured.value.candidates.value && candidates.candidates.length === 1
      ? candidates.candidates[0] : undefined;
    const endpoints = candidate?.endpoints.kind === "available" && candidate.conditionalFailure.kind === "available"
      && candidate.conditionalFailure.value === null && node.tsonic.core.provider.kind === "available"
      && node.tsonic.core.provider.value === null && captured.value.arguments.length !== 0
      ? candidate.endpoints.value : null;
    const signature = endpoints === null ? null : readSignature(walk.generation.deps.types, endpoints.apiSignature);
    const construction = kind === "construct" ? checkedConstruction(node, captured.value) : null;
    const applied = construction === null ? signature : readSignature(deps.types, construction.appliedSignature);
    if (kind === "construct" && (construction === null || applied?.kind !== "construct" || applied.result !== construction.selection.instance
      || candidate?.appliedSignature.kind !== "available" || candidate.appliedSignature.value !== construction.appliedSignature))
      return callerDefect(PORT, "construction requires the actual selected instance and applied construct signature");
    const arguments_: DraftArgument[] = [];
    for (let index = 0; index < captured.value.arguments.length; index += 1) {
      if (kind === "construct") {
        const admission = admitTypePublicationStep(deps.typeWork, 2, 1);
        if (admission !== null) return refuseTypeConstruction(deps.typeWork, admission, node.origin, { query: "constraintsOf", key: group.id });
      }
      const argument = present(captured.value.arguments[index], "the reached checked argument");
      const syntax = authoredArguments[index];
      const source = syntax?.kind === "SpreadElement" ? syntax.expression : syntax;
      if (source === undefined || argument.kind !== (syntax?.kind === "SpreadElement" ? "spread" : "value") || argument.expression !== source.id)
        return callerDefect(PORT, "actual selected source transport requires the authored slot and its checked operand");
      const type = typeAt(walk, source);
      if (argument.kind === "spread") {
        if (argument.tuple.kind !== "available" || argument.tuple.value === null && applied?.parameters.at(-1)?.kind !== "rest")
          return notInferredYet(PORT, "the selected protocol of a nonfinite application spread", source.origin);
        arguments_.push({ occurrence: refOf(walk, source), kind: "spread", type, tuple: argument.tuple.value, closure: null, flowTarget: null });
        continue;
      }
      const quote = layoutQuotation(source);
      let contextualType = type;
      if (quote !== null) {
        if (node.kind !== "CallExpression")
          return callerDefect(PORT, "a layout quote needs its checked layout call");
        const { deps, group } = walk.generation;
        const read = admitTypePublicationStep(deps.typeWork, 4);
        if (read !== null) return refuseTypeConstruction(deps.typeWork, read, node.origin, { query: "constraintsOf", key: group.id });
        const capturedSignature = captured.value.resolvedSignature;
        const selected = capturedSignature.kind === "available" && capturedSignature.value !== null
          ? readSignature(deps.types, capturedSignature.value) : null;
        const endpoint = candidate?.endpoints.kind === "available" ? candidate.endpoints.value : null;
        const native = endpoint === null ? null : readSignature(deps.types, endpoint.apiSignature);
        const descriptor = quote.role === "layout-quote";
        const expected = descriptor ? 1 : 2;
        const formal = selected?.parameters[index];
        const applied = native?.parameters[index];
        if (quote.call.body !== walk.draft.body.body || quote.call.node !== node.id
          || index !== (descriptor ? 0 : 1) || captured.value.arguments.length !== expected
          || (descriptor ? checkedLayoutConstructionOf(node) === null : checkedLayoutRoleOf(node) !== "field-offset")
          || selected?.kind !== "call" || selected.parameters.length !== expected || formal?.type !== type
          || candidate?.appliedSignature.kind !== "available" || candidate.appliedSignature.value !== selected.id
          || native?.kind !== "call" || native.declaration !== selected.declaration || native.parameters.length !== expected
          || applied === undefined || applied.declaration !== formal.declaration || applied.passing !== "by-value")
          return callerDefect(PORT, "a layout quote must retain the actual selected signature's contextual formal");
        contextualType = applied.type;
      }
      const child = (source.kind === "ArrowFunction" || source.kind === "FunctionExpression") && !("role" in source.tsonic)
        ? source.tsonic.body : null;
      const context = child === null ? undefined : walk.generation.callbackContexts?.get(child);
      if (context !== undefined && (context.at.body !== walk.draft.body.body || context.at.node !== node.id
        || context.source.node !== source.id || context.argument !== index || candidate?.declaration !== context.declaration))
        return callerDefect(PORT, "a contextual callback must retain its actual enclosing call argument");
      const inferredNumber = inferredNumbers?.get(source.id);
      const requested = checkedArgumentPlacementOf(unparenthesizedExpression<CheckedPhase>(source));
      if (requested !== null) {
        const paid = admitTypePublicationStep(deps.typeWork);
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, source.origin, { query: "constraintsOf", key: group.id });
      }
      arguments_.push({ occurrence: refOf(walk, source), kind: argument.kind, type: contextualType, tuple: null, closure: context?.child ?? null, flowTarget: null,
        ...(requested === null ? {} : { placement: requested.mode }),
        ...(inferredNumber === undefined ? {} : { inferredNumber }) });
    }
    const result = present(walk.operators.get(node.id), "the actual application result position");
    const keyword = node.expression.kind === "SuperKeyword" && node.expression.tsonic.role === "value"
      ? node.expression.tsonic.value.views.read : null;
    if (mode === "base-initialization" && keyword?.kind !== "available")
      return callerDefect(PORT, "a base initializer requires its actual checked SuperKeyword evidence");
    const designator = node.kind === "CallExpression" ? checkedNamespaceCallDesignatorOf(node) : null;
    let namespaceType: TyId | undefined;
    if (designator !== null) {
      const paid = admitTypePublicationStep(deps.typeWork, 2);
      if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, { query: "constraintsOf", key: group.id });
      const read = designator.tsonic.role === "value" ? designator.tsonic.value.views.read : null;
      if (read?.kind !== "available" || readType(deps.types, read.value).kind !== "callable")
        return notInferredYet(PORT, "the actual checked type of a namespace-qualified callee", designator.origin);
      namespaceType = read.value;
    }
    const callee = keyword?.kind === "available" && mode === "base-initialization" ? keyword.value
      : namespaceType ?? typeAt(walk, node.expression);
    const occurrence = refOf(walk, node);
    walk.generation.selectionContexts.push(construction === null
      ? { kind: "call", occurrence, origin: node.origin, scope: walk.draft.scope, authored: walk.draft.authored?.(node.id) ?? null }
      : { kind: "construct", occurrence, origin: node.origin, bindings: walk.draft.bindings, ...construction });
    walk.draft.evidence.push({ type: callee, node: node.expression, component: { kind: "body", value: refOf(walk, node.expression) } },
      { type: result, node, component: { kind: "body", value: refOf(walk, node) } });
    let receiver: DraftApplication["application"]["receiver"] = null;
    if (receiverNode !== null) {
      receiver = { occurrence: refOf(walk, receiverNode), type: typeAt(walk, receiverNode) };
      walk.draft.evidence.push({ type: receiver.type, node: receiverNode, component: { kind: "body", value: receiver.occurrence } });
    }
    const memory = node.tsonic.core.pointerOperation;
    const pointer = memory.kind === "available" && memory.value?.family === "typed-location"
      && (memory.value.operation === "address-of" || memory.value.operation === "load" || memory.value.operation === "store");
    const permissionScope = node.kind === "CallExpression" && pointer
      ? checkedUnsafeScopeOf(walk.draft.body, node, deps.checkedNodeOf,
        (work, records) => admitTypePublicationStep(deps.typeWork, work, records) === null) : null;
    if (pointer) {
      const stopped = admitTypePublicationStep(deps.typeWork, 0);
      if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, node.origin, { query: "constraintsOf", key: group.id });
    }
    const application = {
      captured: node.tsonic.core, permissionScope, callee, receiver, typeArguments, arguments: arguments_,
      ...(captured.value.kind === "call" && captured.value.valueOperand !== null ? { valueOperand: captured.value.valueOperand } : {}),
      candidates: captured.value.candidates.value, result,
    } satisfies DraftApplication["application"];
    walk.draft.constraints.push({ kind, occurrence, application });
    for (const [index, source] of authoredTypes.entries()) {
      const type = typeArguments[index];
      if (type === undefined || source.tsonic.type.kind !== "available" || source.tsonic.type.value !== type)
        return callerDefect(PORT, "a type argument requires its actual checked source association");
      walk.draft.evidence.push({ type, node: source, component: { kind: "body", value: refOf(walk, source) } });
    }
    for (const [index, argument] of arguments_.entries()) {
      const syntax = authoredArguments[index];
      const source = syntax?.kind === "SpreadElement" ? syntax.expression : syntax;
      if (source === undefined) return callerDefect(PORT, "a call retains every actual argument occurrence");
      const component = { kind: "body", value: argument.occurrence } satisfies SourceNodeRef;
      walk.draft.evidence.push({ type: argument.type, node: source, component });
      if (argument.tuple !== null) for (const type of argument.tuple) walk.draft.evidence.push({ type, node: source, component });
    }
    let declaredSignature: Signature | undefined;
    let effective = 0;
    const fixed = signature === null ? 0 : fixedFormalCount(signature);
    const scope = walk.draft.scope;
    const bindings = candidate?.bindings.kind === "available" ? candidate.bindings.value : null;
    if (!pointer && bindings !== null && bindings.classBindings.length + bindings.methodBindings.length
      + bindings.capturedBindings.length + bindings.selfBindings.length === 0
      && captured.value.kind === "call" && (captured.value.authoredOffers?.declarations.length ?? 0) < 2
      && scope.classParameters.length + scope.methodParameters.length + scope.capturedParameters.length + scope.selfOwners.length === 0
      && receiverNode === null && endpoints !== null && signature !== null && signature.kind === "call" && signature.receiver === null
      && signature.typeParameters.length === 0)
      for (const [authored, argument] of arguments_.entries()) {
      const index = effective;
      if (index >= fixed) break;
      if (argument.kind === "spread") {
        if (argument.tuple === null) return callerDefect(PORT, "a fixed spread must retain its actual selected tuple slots");
        effective += argument.tuple.length;
        continue;
      }
      effective += 1;
      const formal = signature.parameters[index];
      const actual = readySlotType(walk.generation, argument.type);
      if (argument.placement !== undefined || argument.inferredNumber !== undefined || formal === undefined || formal.kind === "rest" || formal.passing !== "by-value"
        || formal.type === actual) continue;
      const source = present(authoredArguments[authored], "the actual argument requiring a flow");
      if (layoutQuotation(source) !== null) continue;
      const fitted = constrainNumericOperand(walk, source, formal.type);
      if (typeof fitted !== "boolean") return fitted;
      const originalType = actual === undefined ? null : readType(walk.generation.deps.types, actual);
      if (originalType?.kind === "error") continue;
      const pending = originalType === null || originalType.kind === "open";
      const nominal = originalType?.kind === "declared" && isNominalInstance(originalType);
      if (!fitted && (pending || nominal || originalType?.kind === "shape" && endpoints.api.body !== null)) {
        const { deps, group } = walk.generation;
        const stop = admitTypePublicationStep(deps.typeWork);
        if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, { query: "constraintsOf", key: group.id });
        const destination = readType(deps.types, formal.type);
        if (pending ? destination.kind !== "optional" : nominal ? isNominalInstance(destination) : destination.kind === "shape") continue;
      }
      if (captured.value.kind === "call" && captured.value.valueOperand === node.expression.id && endpoints.api.body === null) {
        if (formal.declaration === null) return notInferredYet(PORT, "the selected callable value's parameter source", source.origin);
        const parameter = deps.itemOf(formal.declaration);
        if (parameter.kind !== "Parameter" || parameter.tsonic.declaration.kind !== "definition"
          || parameter.tsonic.declaration.definition !== formal.declaration)
          return callerDefect(PORT, "a callable value's argument conversion requires its selected parameter declaration");
        argument.flowTarget = formal.type;
        flow(walk, source, argument.type, formal.type, "argument", { kind: "item", value: { owner: formal.declaration, node: parameter.id } });
        continue;
      }
      declaredSignature ??= readSignature(walk.generation.deps.types, endpoints.api.signature);
      const declared = declaredSignature.parameters[index];
      if (formal.declaration === null || declaredSignature.kind !== "call" || declaredSignature.declaration !== endpoints.api.declaration
        || declared?.declaration !== formal.declaration || declared.kind !== formal.kind || declared.passing !== formal.passing
        || declared.initializer !== formal.initializer || declared.acceptsOmission !== formal.acceptsOmission)
        return callerDefect(PORT, "an argument conversion must retain the actual original and applied formal");
      if (formal.kind === "optional" && endpoints.api.body !== null) {
        const selected = endpoints.api.body;
        const body = walk.generation.deps.hirBody(selected);
        const row = body.params[index];
        if (body.body !== selected || row?.role !== "optional" || row.declaration !== formal.declaration || row.initializer !== formal.initializer)
          return callerDefect(PORT, "an optional formal component requires its actual selected checked parameter slot");
        const local = body.locals[row.local];
        const declaration = parameterDeclaration(walk.generation.deps, body, row, local);
        const slot = local?.checkerSlot;
        if (slot?.kind !== "available" || slot.value !== declared.type)
          return callerDefect(PORT, "an optional formal component requires its actual selected checked parameter type");
        argument.flowTarget = formal.type;
        flow(walk, source, argument.type, formal.type, "argument", { kind: "item", value: { owner: formal.declaration, node: declaration.id } });
        continue;
      }
      const declaration = walk.generation.deps.itemOf(formal.declaration);
      if (declaration.kind !== "Parameter") return notInferredYet(PORT, "the actual selected argument's formal type component", source.origin);
      const annotation = declaration.type;
      if (annotation === null && formal.kind === "default" && formal.initializer !== null && endpoints.api.body !== null) {
        const apiBody = endpoints.api.body;
        const paid = admitTypePublicationStep(deps.typeWork, 5 + apiBody.length, 2);
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, source.origin, { query: "constraintsOf", key: group.id });
        const body = deps.hirBody(apiBody);
        if (body.body !== apiBody || body.owner !== endpoints.api.declaration)
          return callerDefect(PORT, "an inferred formal component belongs to its selected executable owner");
        const local = checkedInferredDefaultFormal(body, index, formal.declaration, formal.initializer, declaration, PORT);
        argument.flowTarget = formal.type;
        flow(walk, source, argument.type, formal.type, "argument", local.declaration);
        continue;
      }
      if (annotation === null || annotation.tsonic.type.kind !== "available" || annotation.tsonic.type.value !== declared.type)
        return notInferredYet(PORT, "the actual selected argument's formal type component", source.origin);
      argument.flowTarget = formal.type;
      flow(walk, source, argument.type, formal.type, "argument", annotationComponent(formal.declaration, annotation));
    }
    walk.typeOf.set(node.id, result);
  } else if (node.kind === "ReturnStatement") {
    const own = walk.returnPart;
    if (node.expression === null) {
      if (walk.signature?.kind === "construct") return;
      if (own !== undefined) {
        walk.bareReturn ??= node.origin;
        return;
      }
      const channel = suspendedReturn(walk);
      if (channel !== null && "kind" in channel) return channel;
      const result = walk.signature === undefined ? null : readType(walk.generation.deps.types, channel?.type ?? walk.signature.result);
      if (result?.kind !== "intrinsic" || result.intrinsic !== "void")
        return notInferredYet(PORT, "a bare return without an actual declared void completion", node.origin);
      return;
    }
    return returnValue(walk, node.expression);
  }
  return undefined;
}

function sourceAwait(walk: Walk, node: Extract<HirNode, { readonly kind: "AwaitExpression" }>): Refusal | undefined {
  const { deps, group } = walk.generation;
  const unit = { query: "constraintsOf", key: group.id };
  const stop = admitTypePublicationStep(deps.typeWork, 7);
  if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, unit);
  const owner = walk.draft.body.suspension;
  const protocol = node.tsonic.protocol;
  const operand = node.expression;
  if (owner === null || owner.kind === "generator" || protocol.kind !== "available" || protocol.value.kind !== "await")
    return notInferredYet(PORT, "the checked await of its own asynchronous execution", node.origin);
  if (protocol.value.subject !== operand.id)
    return callerDefect(PORT, "an await must retain its own checked operand");
  const reserve = admitTypePublicationStep(deps.typeWork, 11, 10);
  if (reserve !== null) return refuseTypeConstruction(deps.typeWork, reserve, node.origin, unit);
  const occurrence = refOf(walk, node);
  const component = { kind: "body", value: occurrence } satisfies SourceNodeRef;
  const subject = typeAt(walk, operand);
  const result = present(walk.operators.get(node.id), "the open result of the actual await");
  walk.draft.evidence.push({ type: subject, node: operand, component: { kind: "body", value: refOf(walk, operand) } },
    { type: result, node, component });
  walk.draft.constraints.push({ kind: "protocol", protocol: "await", occurrence, asynchronous: true,
    subject, operands: [], result, bindings: walk.draft.bindings });
  const unknown = internType(deps.types, { kind: "intrinsic", intrinsic: "unknown" });
  walk.generation.selectionContexts.push({ kind: "await", occurrence, node, origin: node.origin, thrown: unknown });
  walk.typeOf.set(node.id, result);
  return undefined;
}

function directYield(walk: Walk, node: Extract<HirNode, { readonly kind: "YieldExpression" }>): Refusal | undefined {
  const { deps, group } = walk.generation;
  const unit = { query: "constraintsOf", key: group.id };
  const read = admitTypePublicationStep(deps.typeWork, 8);
  if (read !== null) return refuseTypeConstruction(deps.typeWork, read, node.origin, unit);
  if (node.asteriskToken !== null) return notInferredYet(PORT, "the selected execution of a delegated iterator", node.origin);
  const source = walk.draft.body.suspension;
  const protocol = node.tsonic.protocol;
  if (source === null || source.kind === "async" || source.kind === "placed-async" || protocol.kind !== "available" || protocol.value.kind !== "yield")
    return notInferredYet(PORT, "the owning generator and direct yield protocol", node.origin);
  const { yielded, sent, completion } = source;
  if (yielded.kind !== "available" || sent.kind !== "available" || completion.kind !== "available")
    return notInferredYet(PORT, "the actual generator channels of a direct yield", node.origin);
  const subject = node.expression;
  const site = protocol.value;
  if (site.subject !== (subject?.id ?? null) || site.yielded !== yielded.value.type || site.sent !== sent.value.type
    || site.completion !== completion.value.type)
    return callerDefect(PORT, "a direct yield must belong to its actual operand and owning generator channels");
  const reserve = admitTypePublicationStep(deps.typeWork, 12, subject === null ? 5 : 14);
  if (reserve !== null) return refuseTypeConstruction(deps.typeWork, reserve, node.origin, unit);
  const occurrence = refOf(walk, node);
  if (subject !== null) {
    flow(walk, subject, typeAt(walk, subject), site.yielded, "yield", yielded.value.component.root);
    walk.draft.evidence.push({ type: site.yielded, node: subject, component: { kind: "body", value: refOf(walk, subject) } });
  }
  walk.draft.constraints.push({ kind: "protocol", protocol: "yield", occurrence, asynchronous: source.kind === "async-generator",
    subject: subject === null ? null : site.yielded, operands: [], result: site.sent, bindings: walk.draft.bindings });
  const unknown = internType(deps.types, { kind: "intrinsic", intrinsic: "unknown" });
  walk.generation.selectionContexts.push({ kind: "yield", occurrence, origin: node.origin,
    yielded: site.yielded, completion: site.completion, thrown: unknown });
  walk.typeOf.set(node.id, site.sent);
  return undefined;
}

function suspendedReturn(walk: Walk): HirExecutionChannel | Refusal | null {
  const body = walk.draft.body;
  const suspension = body.suspension;
  if (suspension === null || suspension.kind === "placed-async") return null;
  const { deps, group } = walk.generation;
  const stop = admitTypePublicationStep(deps.typeWork, 6);
  if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, body.root.origin, { query: "constraintsOf", key: group.id });
  const signature = present(walk.signature, "the ready external declared signature");
  const completion = suspension.completion;
  if (completion.kind !== "available") return notInferredYet(PORT, "the checked completion of this suspended body", body.root.origin);
  const start = completion.value.component.path[0];
  if (start?.kind !== "result" || signature.declaration !== body.owner) return callerDefect(PORT, "a suspended return requires its own checked result handle");
  const original = readSignature(deps.types, start.signature);
  if (original.result !== signature.result || original.declaration !== body.owner) return callerDefect(PORT, "a suspended return requires its own checked result handle");
  return completion.value;
}

function returnValue(walk: Walk, expression: Expression<CheckedPhase>): Refusal | undefined {
  walk.returnedOperand = true;
  const own = walk.returnPart;
  const channel = own === undefined ? suspendedReturn(walk) : null;
  if (channel !== null && "kind" in channel) return channel;
  const target = own === undefined ? channel?.type ?? present(walk.signature, "the ready external declared signature").result : { part: own };
  if (typeof target === "number") {
    let operand = expression;
    while (operand.kind === "ParenthesizedExpression") operand = operand.expression;
    if ((operand.kind === "CallExpression" || operand.kind === "AwaitExpression" || operand.kind === "YieldExpression")
      && operand.tsonic.views.read.kind === "available" && operand.tsonic.views.read.value === target) {
      const completion = readType(walk.generation.deps.types, target);
      if (completion.kind === "intrinsic" && completion.intrinsic === "void") return;
    }
  }
  const component: SourceNodeRef | Refusal = own === undefined
    ? channel?.component.root ?? returnComponent(walk, target) : { kind: "body", value: refOf(walk, expression) };
  if (component.kind === "refused") return component;
  const fitted = constrainNumericOperand(walk, expression, target);
  if (typeof fitted !== "boolean") return fitted;
  flow(walk, expression, typeAt(walk, expression), target, "return", component);
  return undefined;
}

function captureSlots(walk: Walk, created: HirBody, node: HirNode, captures: DraftCapture[], operandEvidence: DraftEvidence[] | null): Refusal | undefined {
  const { deps, group } = walk.generation;
  const unit = { query: "constraintsOf", key: group.id };
  const progress: { stop: TypePublicationStop | null; refusal?: Refusal } = { stop: null };
  const take = (work: number) => (progress.stop ??= admitTypePublicationStep(deps.typeWork, work)) === null;
  const complete = visitBodyCaptureEvidence(deps, created, take, (evidence, owner, local, formal) => {
    progress.stop ??= admitTypePublicationStep(deps.typeWork, 1, operandEvidence === null ? 1 : 2);
    if (progress.stop !== null) return false;
    let type: Slot;
    if (formal !== null) {
      const selected = parametersOf(walk.generation.parameters, owner).get(formal.local);
      if (selected?.parameter !== formal) return callerDefect(PORT, "a closure capture uses its actual formal position");
      const selectedType = parameterType(walk.generation, owner, selected);
      if (typeof selectedType === "object" && "kind" in selectedType) { progress.refusal = selectedType; return false; }
      type = selectedType;
    } else if (local.role === "binding") {
      const binding = localBinding(deps, evidence.local);
      const declared = binding.declaration.tsonic.declaredType;
      if (declared.kind !== "available") return notInferredYet(PORT, "the actual declaration type availability of a captured local", node.origin);
      type = declared.value ?? { part: { definition: binding.definition, part: { kind: "variable" } } };
    } else if (local.role === "iteration") {
      const { declaration } = localBinding(deps, evidence.local);
      if (declaration.kind !== "VariableDeclaration") return callerDefect(PORT, "a captured iteration binding has its actual declaration");
      const binding = iterationBindingType(walk, evidence.local, declaration);
      if (binding.kind === "refused") { progress.refusal = binding; return false; }
      type = binding.storage;
    } else {
      if (local.checkerSlot.kind !== "available") return notInferredYet(PORT, "the actual storage slot of a captured local", node.origin);
      type = local.checkerSlot.value;
    }
    const declaration = deps.checkedNodeOf(local.declaration);
    if (declaration === null) return callerDefect(PORT, "a closure capture needs its independently qualified local declaration");
    captures.push({ ...evidence, type });
    operandEvidence?.push({ type, node: declaration, component: local.declaration });
    return true;
  });
  if (!complete) return progress.refusal ?? refuseTypeConstruction(deps.typeWork,
    present(progress.stop ?? undefined, "the capture read's original stop"), node.origin, unit);
  return undefined;
}

function closureConstraint(walk: Walk, node: Extract<HirNode, { readonly kind: "ArrowFunction" | "FunctionExpression" }>): Refusal | undefined {
  const { deps, group } = walk.generation;
  const unit = { query: "constraintsOf", key: group.id };
  const before = admitTypePublicationStep(deps.typeWork, 2);
  if (before !== null) return refuseTypeConstruction(deps.typeWork, before, node.origin, unit);
  const source = node.tsonic;
  if ("role" in source) return callerDefect(PORT, "a quoted selector is not the creator of a callable execution");
  const qualified = admitTypePublicationStep(deps.typeWork, 1 + source.body.length + source.definition.length);
  if (qualified !== null) return refuseTypeConstruction(deps.typeWork, qualified, node.origin, unit);
  const occurrence = refOf(walk, node);
  const created = deps.hirBody(source.body);
  if (created.body === walk.draft.body.body || created.body !== source.body || deps.itemOf(created.owner) !== node
    || checkedCallableBodyOf(node, created) !== source || deps.checkedNodeOf({ kind: "body", value: occurrence }) !== node)
    return callerDefect(PORT, "a closure constraint requires the actual creating occurrence and child execution");
  const read = source.views.read;
  if (read.kind !== "available") return notInferredYet(PORT, "the available callable type of an actual closure", node.origin);
  const callable = readType(deps.types, read.value);
  if ((callable.kind !== "callable" && callable.kind !== "shape") || callable.calls.length !== 1
    || source.signatures.length !== 1 || callable.calls[0] !== source.signatures[0]?.signature)
    return callerDefect(PORT, "a closure result needs the actual checked callable endpoint");
  const setup = admitTypePublicationStep(deps.typeWork, 3, 9);
  if (setup !== null) return refuseTypeConstruction(deps.typeWork, setup, node.origin, unit);
  const annotation = node.type;
  const part = walk.generation.parts.get(created.body)?.find(candidate => candidate.part.kind === "return");
  let completion: Slot;
  if (annotation === null) {
    if (part?.definition !== created.owner) return callerDefect(PORT, "an unannotated closure needs its actual created return slot");
    completion = { part };
  } else {
    if (part !== undefined || annotation.tsonic.type.kind !== "available")
      return callerDefect(PORT, "an annotated closure needs its actual checked result component");
    completion = annotation.tsonic.type.value;
  }
  const id = walk.generation.nextVariable;
  const exhausted = allocate(walk, { kind: "local", local: null, occurrence });
  if (exhausted !== null) return { kind: "refused", diagnostics: [exhausted] };
  const result = internType(deps.types, { kind: "open", group: group.id, variable: id });
  const captures: DraftCapture[] = [];
  walk.draft.evidence.push({ type: read.value, node, component: { kind: "body", value: occurrence } },
    { type: completion, node: annotation ?? created.root, component: annotation === null
      ? { kind: "body", value: { body: created.body, node: created.root.id } }
      : annotationComponent(created.owner, annotation) });
  const refusal = captureSlots(walk, created, node, captures, walk.draft.evidence);
  if (refusal !== undefined) return refusal;
  walk.draft.constraints.push({ kind: "closure", occurrence, created: created.body, callable: read.value,
    completion, result, captures, bindings: walk.draft.bindings });
  walk.generation.selectionContexts.push({ kind: "closure", occurrence, origin: node.origin });
  walk.typeOf.set(node.id, result);
  return undefined;
}

function objectConstruction(walk: Walk, node: Extract<HirNode, { readonly kind: "ObjectLiteralExpression" }>): Refusal | FormCutRequest | undefined {
  if (node.tsonic.role !== "value") return notInferredYet(PORT, "an object assignment pattern", node.origin);
  const { read, contextual } = node.tsonic.value.views;
  if (read.kind !== "available" || contextual.kind !== "available")
    return notInferredYet(PORT, "the actual object construction's checked result and contextual destination", node.origin);
  const parts: DraftLiteralPart[] = [];
  const { deps, group } = walk.generation;
  const unit = { query: "constraintsOf", key: group.id };
  const header = contextual.value === null ? null : admitTypePublicationStep(deps.typeWork);
  if (header !== null) return refuseTypeConstruction(deps.typeWork, header, node.origin, unit);
  const carrier = contextual.value === null ? null : readType(deps.types, contextual.value);
  const occurrence = refOf(walk, node);
  let instance = carrier !== null && (carrier.kind === "intersection" || carrier.kind === "declared");
  let structural = false;
  if (contextual.value !== null && carrier?.kind === "shape" && carrier.calls.length === 0 && carrier.constructs.length === 0 && carrier.indexes.length === 0) {
    const placement = admitTypePublicationStep(deps.typeWork, 1, 1);
    if (placement !== null) return refuseTypeConstruction(deps.typeWork, placement, node.origin, unit);
    structural = checkedReferenceConstructionOf(walk.draft.body, node, contextual.value, {
      bodyOf: deps.hirBody, nodeOf: deps.checkedNodeOf, itemOf: deps.itemOf, bindingOf: deps.bindingOf,
      typeOf: type => readType(deps.types, type), admit: (work, records) => admitTypePublicationStep(deps.typeWork, work, records) === null,
    }, signature => readSignature(deps.types, signature));
    const cut = admitTypePublicationStep(deps.typeWork, 0);
    if (cut !== null) return refuseTypeConstruction(deps.typeWork, cut, node.origin, unit);
  }
  if (instance && carrier !== null) {
    const composite = carrier.kind === "intersection" ? carrier.members : null;
    const count = composite?.length ?? 1;
    instance = count !== 0;
    for (let position = 0; instance && position < count; ++position) {
      const reached = admitTypePublicationStep(deps.typeWork, 2);
      if (reached !== null) return refuseTypeConstruction(deps.typeWork, reached, node.origin, unit);
      const term = composite === null ? carrier : readType(deps.types, present(composite[position], "an object destination constituent"));
      if (term.kind !== "declared" || term.facet !== "instance" || term.extent !== null) { instance = false; break; }
      const sourceRead = admitTypePublicationStep(deps.typeWork, 2 + term.definition.length);
      if (sourceRead !== null) return refuseTypeConstruction(deps.typeWork, sourceRead, node.origin, unit);
      if (deps.structuralCuts.declaration(term.definition)) return { kind: "form-cut", definition: term.definition, at: occurrence };
      const owner = deps.itemOf(term.definition);
      instance = owner.kind === "InterfaceDeclaration" && ordinaryObjectRepresentation(owner.tsonic.core);
    }
  }
  for (const property of constructionFields(node)) {
    if (property.kind === "SpreadAssignment") {
      if (!structural) return notInferredYet(PORT, "a spread into an object without selected structural storage", property.origin);
      const type = typeAt(walk, property.expression);
      parts.push({ kind: "property-spread", occurrence: refOf(walk, property), type, keys: property.tsonic.keys });
      walk.draft.evidence.push({ type, node: property.expression, component: { kind: "body", value: refOf(walk, property.expression) } });
      continue;
    }
    if (property.tsonic.key.kind !== "available" || property.tsonic.origins.kind !== "available")
      return notInferredYet(PORT, "the actual checked data-property construction part", property.origin);
    const occurrence = refOf(walk, property);
    if (!property.tsonic.origins.value.some(origin => origin.kind === "source-member"
      && origin.occurrence.body === occurrence.body && origin.occurrence.node === occurrence.node))
      return callerDefect(PORT, "an object construction part retains its actual checked source property");
    const operand = property.kind === "ShorthandPropertyAssignment" ? property.name : property.initializer;
    const type = typeAt(walk, operand);
    const target = (instance || structural) && contextual.value !== null
      ? deps.objectFieldStorage(contextual.value, property, unit) : null;
    if (target?.kind === "refused") return target;
    if (target?.value.kind === "protected") return { kind: "form-cut", definition: target.value.marker, at: occurrence };
    instance &&= target?.value.kind === "field";
    structural &&= target?.value.kind === "property";
    parts.push({ kind: "property", occurrence, key: property.tsonic.key.value, type,
      destination: target?.value.kind === "field" || target?.value.kind === "property" ? target.value : null });
    let immutableNumber: Extract<LiteralValue, { readonly kind: "number" }> | undefined;
    if ((target?.value.kind === "field" || target?.value.kind === "property") && operand.kind === "Identifier") {
      const charged = admitTypePublicationStep(deps.typeWork);
      if (charged !== null) return refuseTypeConstruction(deps.typeWork, charged, operand.origin, unit);
      const destination = readType(deps.types, target.value.storage);
      if (destination.kind === "primitive" && destination.primitive === "float64") {
        let stopped: TypePublicationStop | null = null;
        const initializer = immutableStorageInitializer(deps, operand, () => (stopped ??= admitTypePublicationStep(deps.typeWork)) === null);
        if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, operand.origin, unit);
        if (initializer !== null) {
          const retain = admitTypePublicationStep(deps.typeWork);
          if (retain !== null) return refuseTypeConstruction(deps.typeWork, retain, operand.origin, unit);
          const checked = initializer.literal.tsonic;
          if (checked.role === "value" && checked.literal.kind === "number") immutableNumber = checked.literal;
        }
      }
    }
    walk.draft.evidence.push({ type, node: operand, component: { kind: "body", value: refOf(walk, operand) },
      ...(immutableNumber === undefined ? {} : { immutableNumber }) });
  }
  const component: SourceNodeRef = { kind: "body", value: occurrence };
  if (contextual.value !== null) walk.draft.evidence.push({ type: contextual.value, node, component });
  walk.draft.evidence.push({ type: read.value, node, component });
  structural &&= parts.length === node.properties.nodes.length;
  walk.draft.constraints.push({ kind: "construct-literal", occurrence, construction: instance ? "instance" : structural ? "structural" : "object", parts, destination: contextual.value,
    result: read.value, inferredResult: null });
  walk.generation.selectionContexts.push({ kind: "construction", occurrence, origin: node.origin, bindings: walk.draft.bindings });
  walk.typeOf.set(node.id, (instance || structural) && contextual.value !== null ? contextual.value : read.value);
  return undefined;
}

function prepareArrayHeader(walk: Walk, node: ArrayNode): ArrayHeader | Refusal {
  if (node.tsonic.role !== "value") return notInferredYet(PORT, "an executable array literal without its checked value", node.origin);
  const { deps, group } = walk.generation;
  const unit = { query: "constraintsOf", key: group.id };
  const start = admitTypePublicationStep(deps.typeWork, 2);
  if (start !== null) return refuseTypeConstruction(deps.typeWork, start, node.origin, unit);
  const { read, contextual } = node.tsonic.value.views;
  if (read.kind !== "available" || contextual.kind !== "available")
    return notInferredYet(PORT, "an array literal without its actual checked source and contextual answer", node.origin);
  const source = readType(deps.types, read.value);
  const context = source.kind === "tuple" && walk.bindingProducts?.has(node) ? null : contextual.value;
  const target = context === null ? source : readType(deps.types, context);
  const present = target.kind === "optional" ? readType(deps.types, target.value) : target;
  let destinationId = present.kind === "union" ? read.value : context;
  let destination = present.kind === "union" ? source : target;
  if (present.kind === "union" && source.kind === "array") {
    let foundArray = false;
    for (let index = 0; index < present.members.length; index += 1) {
      const reached = admitTypePublicationStep(deps.typeWork, 2);
      if (reached !== null) return refuseTypeConstruction(deps.typeWork, reached, node.origin, unit);
      const member = present.members[index];
      if (member === undefined) return callerDefect(PORT, "a contextual choice must retain its actual alternatives");
      const term = readType(deps.types, member);
      if (term.kind !== "array") continue;
      if (foundArray) {
        destinationId = read.value;
        destination = source;
        break;
      }
      foundArray = true;
      destinationId = member;
      destination = term;
    }
  }
  const tuple = source.kind === "tuple" && destination.kind === "tuple" ? { source, destination } : null;
  if (tuple !== null ? tuple.source.elements.length !== node.elements.nodes.length
    || tuple.destination.elements.length < tuple.source.elements.length
    : source.kind !== "array" || destination.kind !== "array")
    return notInferredYet(PORT, "a construction without matching checked array carriers or fixed tuple arity", node.origin);
  let inferredResult: TyId | null = null;
  if (tuple === null && destinationId === null) {
    const allocated = allocate(walk, { kind: "local", local: null, occurrence: refOf(walk, node) });
    if (allocated !== null) return { kind: "refused", diagnostics: [allocated] };
    const admitted = admitTypePublicationStep(deps.typeWork, 1, 1);
    if (admitted !== null) return refuseTypeConstruction(deps.typeWork, admitted, node.origin, unit);
    inferredResult = internType(deps.types, { kind: "open", group: group.id, variable: walk.generation.nextVariable - 1 });
  }
  return { kind: "array-header", node, source: read.value, destination: destinationId, tuple, inferredResult };
}

function arrayConstruction(walk: Walk, header: ArrayHeader): Refusal | undefined {
  const { node, source, destination, tuple, inferredResult } = header;
  const { deps, group } = walk.generation;
  const unit = { query: "constraintsOf", key: group.id };
  const parts: DraftLiteralPart[] = [];
  for (let index = 0; index < node.elements.nodes.length; index += 1) {
    const reached = admitTypePublicationStep(deps.typeWork);
    if (reached !== null) return refuseTypeConstruction(deps.typeWork, reached, node.origin, unit);
    const element = node.elements.nodes[index];
    if (element === undefined || element.kind === "OmittedExpression"
      || tuple !== null && (element.kind === "SpreadElement" || tuple.source.elements[index]?.kind !== "required"
        || tuple.destination.elements[index]?.kind !== "required" && tuple.destination.elements[index]?.kind !== "optional"))
      return notInferredYet(PORT, "an actual authored value at every reached construction part", node.origin);
    const operand = element.kind === "SpreadElement" ? element.expression : element;
    const occurrence = refOf(walk, operand);
    const type = typeAt(walk, operand);
    parts.push({ kind: element.kind === "SpreadElement" ? "spread" : "element", occurrence, type });
    walk.draft.evidence.push({ type, node: operand, component: { kind: "body", value: occurrence } });
  }
  const occurrence = refOf(walk, node);
  const component: SourceNodeRef = { kind: "body", value: occurrence };
  if (destination !== null) walk.draft.evidence.push({ type: destination, node, component });
  walk.draft.evidence.push({ type: source, node, component });
  walk.draft.constraints.push({ kind: "construct-literal", occurrence, construction: "array", parts,
    destination, result: source, inferredResult });
  walk.generation.selectionContexts.push({ kind: "construction", occurrence, origin: node.origin, bindings: walk.draft.bindings });
  walk.typeOf.set(node.id, inferredResult ?? destination ?? source);
  return undefined;
}

function enumValueType(walk: Walk, member: EnumMember<CheckedPhase>, definition: DefId): Slot {
  const { deps } = walk.generation;
  if (member.tsonic.declaration.kind !== "definition" || member.tsonic.declaration.definition !== definition)
    return callerDefect(PORT, "an enum read retains its actual qualified member");
  const source = member.tsonic.valueSource;
  if (source === null) return internType(deps.types, { kind: "primitive", primitive: "int64" });
  const selected = deps.hirBody(source.body);
  if (selected.body !== source.body || selected.owner !== source.definition)
    return callerDefect(PORT, "an enum read retains its actual value-type source body");
  const part: InferredSignaturePart = { definition: source.definition, part: { kind: "enum-member-value" } };
  const key = inferredPartKey(part);
  if (!walk.generation.ownParts.has(key) && !walk.generation.outsideParts.has(key))
    return callerDefect(PORT, "an enum read requires its actual completed or owned value part");
  return { part };
}


function localType(walk: Walk, node: Extract<HirNode, { readonly kind: "Identifier" }>, readWriteTarget: boolean): Slot | Refusal {
  const name = node.tsonic;
  if (name.role !== "value" && name.role !== "assignment-target") return notInferredYet(PORT, "a local occurrence without its checked value or target role", node.origin);
  const selectedStorage = name.role !== "assignment-target" || name.access !== (readWriteTarget ? "read-write" : "write") ? null
    : readWriteTarget ? readWriteRootStorageOf(name.place, name.resolution) : writableRootStorageOf(name.place, name.resolution);
  if (name.role === "assignment-target" && selectedStorage === null)
    return notInferredYet(PORT, "the actual qualified writable root storage", node.origin);
  const resolution = resolvedValueName(walk.generation.deps, name.resolution);
  if (name.resolution.kind === "binding" && resolution.kind === "unavailable")
    return notInferredYet(PORT, "a binding whose actual nearest target is unavailable (" + resolution.reason + ")", node.origin);
  if (resolution.kind === "intrinsic-value") {
    if (name.role !== "value" || name.value.views.read.kind !== "available")
      return callerDefect(PORT, "an intrinsic value requires its actual checked read type");
    const type = name.value.views.read.value;
    const term = readType(walk.generation.deps.types, type);
    if (term.kind !== "intrinsic" || term.intrinsic !== "absence")
      return callerDefect(PORT, "the resolved intrinsic undefined value must retain its native absence type");
    return type;
  }
  if (resolution.kind === "declarations") {
    const { deps, group } = walk.generation;
    const unit = { query: "solutionOf", key: group.id };
    const declarationWork = admitTypePublicationStep(deps.typeWork, resolution.definitions.length);
    if (declarationWork !== null) return refuseTypeConstruction(deps.typeWork, declarationWork, node.origin, unit);
    const signatures: Signature["id"][] = [];
    let classValue: TyId | null = null;
    let typeOnly = false;
    for (const definition of resolution.definitions) {
      const item = walk.generation.deps.itemOf(definition);
      if (resolution.definitions.length === 1 && item.kind === "VariableDeclaration") {
        const target = "declaration" in item.tsonic ? item.tsonic.declaration : null;
        if (target?.kind !== "definition" || target.definition !== definition)
          return callerDefect(PORT, "a static read retains its actual qualified variable declaration");
        if (name.role === "assignment-target" && selectedStorage !== checkedVariableStorageOf(item))
          return callerDefect(PORT, "a static assignment retains the actual checked storage type");
        const type = item.tsonic.declaredType;
        if (type.kind !== "available")
          return notInferredYet(PORT, "a static variable's actual finalized declaration type", node.origin);
        if (type.value === null) {
          const part: InferredSignaturePart = { definition, part: { kind: "variable" } };
          const key = inferredPartKey(part);
          const ready = walk.generation.outsideParts.get(key);
          if (ready !== undefined || walk.generation.ownParts.has(key)) return { part };
          return notInferredYet(PORT, "a static variable's actual finalized declaration type", node.origin);
        }
        return type.value;
      }
      if (resolution.definitions.length === 1 && item.kind === "EnumMember" && name.role === "value") {
        return enumValueType(walk, item, definition);
      }
      if (name.role === "assignment-target") return callerDefect(PORT, "a static assignment targets an actual variable declaration");
      if (item.kind === "InterfaceDeclaration") {
        typeOnly = true;
        continue;
      }
      if (item.kind === "ClassDeclaration" || item.kind === "ClassExpression") {
        const paid = admitTypePublicationStep(deps.typeWork, 2);
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, unit);
        const read = name.value.views.read;
        if (read.kind !== "available") return notInferredYet(PORT, "a class reference's actual checked value facet", node.origin);
        const term = readType(deps.types, read.value);
        if (classValue !== null || signatures.length !== 0 || item.tsonic.definition !== definition || term.kind !== "declared" || term.definition !== definition
          || term.facet !== "value" || term.arguments.length !== 0)
          return callerDefect(PORT, "a class value must retain its actual checked declaration and value facet");
        classValue = read.value;
        continue;
      }
      if (classValue !== null) return callerDefect(PORT, "a class value must retain its one actual value declaration");
      const endpoints = endpointsOf(item, definition);
      const endpointStop = admitTypePublicationStep(deps.typeWork, endpoints.length);
      if (endpointStop !== null) return refuseTypeConstruction(deps.typeWork, endpointStop, node.origin, unit);
      for (const endpoint of endpoints) {
        const request = valueSignatureRequest(deps, endpoint);
        if (request === null) {
          signatures.push(endpoint.signature);
          continue;
        }
        signatures.push(present(walk.generation.signatures.get(signatureRequestKey(request)), "the actual declared callee signature").id);
      }
    }
    if (classValue !== null) return classValue;
    if (typeOnly && signatures.length === 0) return notInferredYet(PORT, "a type-only declaration without an actual value", node.origin);
    const table = viewTypes(deps.types);
    const result = internTypeGraph({ types: deps.types, work: deps.typeWork }, {
      typeBase: table.terms.length, signatureBase: table.signatures.length,
      terms: [{ kind: "callable", calls: signatures, constructs: [] }], signatures: [],
    });
    if (result.kind !== "complete") return refuseTypeConstruction(deps.typeWork, result, node.origin, unit);
    return present(result.value.types[0], "one admitted callable type");
  }
  if (resolution.kind !== "local")
    return notInferredYet(PORT, "a value read that is not an actual local", node.origin);
  const reference = resolution.local;
  const owner = walk.generation.deps.hirBody(reference.body);
  if (name.role === "assignment-target") {
    const checked = owner.locals[reference.local]?.checkerSlot;
    if (checked?.kind !== "available" || checked.value !== selectedStorage)
      return callerDefect(PORT, "a local assignment retains the actual checked storage type");
  }
  const sourceSlot = owner.locals[reference.local]?.checkerSlot;
  if (name.role === "value" && name.guards !== undefined && sourceSlot?.kind === "available") {
    const { deps, group } = walk.generation;
    const parameter = parametersOf(walk.generation.parameters, owner).get(reference.local);
    const selected = parameter === undefined ? sourceSlot.value : parameterType(walk.generation, owner, parameter);
    if (typeof selected !== "number" && "kind" in selected) return selected;
    const storage = readySlotType(walk.generation, selected);
    let stop: TypePublicationStop | null = null;
    const guard = storage === undefined ? null : checkedGuardedReadOf(walk.draft.body, node, storage, {
      itemOf: deps.itemOf, bindingOf: deps.bindingOf, nodeOf: deps.checkedNodeOf, typeOf: type => readType(deps.types, type),
      admit: (work, records) => (stop ??= admitTypePublicationStep(deps.typeWork, work, records)) === null,
    });
    if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, { query: "constraintsOf", key: group.id });
    if (guard !== null) return guard.result;
  }
  if (name.role === "value" && name.value.views.read.kind === "available" && sourceSlot?.kind === "available"
    && name.value.views.read.value !== sourceSlot.value) {
    const { deps, group } = walk.generation;
    const type = readType(deps.types, sourceSlot.value);
    if (type.kind === "optional" && type.value === name.value.views.read.value) {
      const present = readType(deps.types, type.value);
      if (present.kind === "pointer" && name.resolution.kind === "local") return type.value;
      if (present.kind === "shape") {
        const unit = { query: "solutionOf", key: group.id };
        const setup = admitTypePublicationStep(deps.typeWork, 1, 3);
        if (setup !== null) return refuseTypeConstruction(deps.typeWork, setup, node.origin, unit);
        const witness = checkedSourceObjectFieldsOf(walk.draft.body, {
          bodyOf: deps.hirBody, nodeOf: deps.checkedNodeOf, itemOf: deps.itemOf, bindingOf: deps.bindingOf,
          typeOf: type => readType(deps.types, type), admit: (work, records) => admitTypePublicationStep(deps.typeWork, work, records) === null,
        }).presence(node);
        const stop = admitTypePublicationStep(deps.typeWork, 0);
        if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, unit);
        if (witness?.storage === sourceSlot.value && witness.present === type.value) return type.value;
      }
    }
  }
  const parameter = parametersOf(walk.generation.parameters, owner).get(reference.local);
  if (parameter !== undefined) return parameterType(walk.generation, owner, parameter);
  const { definition, declaration, local } = localBinding(walk.generation.deps, reference);
  if (local.role === "catch") {
    if (local.checkerSlot.kind !== "available") return notInferredYet(PORT, "a handler without its actual checked payload carrier", node.origin);
    if (name.role === "value" && name.value.views.read.kind === "available" && name.value.views.read.value !== local.checkerSlot.value) {
      const { deps, group } = walk.generation;
      const unit = { query: "solutionOf", key: group.id };
      const setup = admitTypePublicationStep(deps.typeWork, 1, 1);
      if (setup !== null) return refuseTypeConstruction(deps.typeWork, setup, node.origin, unit);
      const view = checkedCatchClassViewOf(walk.draft.body, node, {
        nodeOf: deps.checkedNodeOf, itemOf: deps.itemOf, bindingOf: deps.bindingOf,
        typeOf: type => readType(deps.types, type), admit: (work, records) => admitTypePublicationStep(deps.typeWork, work, records) === null,
      });
      const stop = admitTypePublicationStep(deps.typeWork, 0);
      if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, unit);
      if (view !== null) return view.result;
    }
    return local.checkerSlot.value;
  }
  if (local.role === "iteration") {
    if (declaration.kind !== "VariableDeclaration") return callerDefect(PORT, "an iteration local retains its own checked declaration");
    const binding = iterationBindingType(walk, reference, declaration);
    return binding.kind === "refused" ? binding : binding.storage;
  }
  const declared = declaration.tsonic.declaredType;
  if (declared.kind !== "available") return notInferredYet(PORT, "the actual declaration type availability of a local", node.origin);
  if (declared.value !== null) return declared.value;
  const part: InferredSignaturePart = { definition, part: { kind: "variable" } };
  const key = inferredPartKey(part);
  return walk.generation.ownParts.has(key) || walk.generation.outsideParts.has(key) ? { part }
    : notInferredYet(PORT, "the actual finalized initializer type of an unannotated local", node.origin);
}

function localBinding(deps: InferenceInputs, reference: LocalRef): {
  readonly definition: DefId; readonly declaration: Extract<HirNode, { readonly kind: "VariableDeclaration" | "BindingElement" }>; readonly local: HirLocal;
} {
  const local = deps.hirBody(reference.body).locals[reference.local];
  if (local === undefined || !Object.is(local.id, reference.local) || local.role !== "binding" && local.role !== "catch" && local.role !== "iteration"
    || local.declaration.kind !== "item")
    return callerDefect(PORT, "a local binding read requires its actual qualified declaration inventory");
  const declaration = deps.itemOf(local.declaration.value.owner);
  if ((declaration.kind !== "VariableDeclaration" && declaration.kind !== "BindingElement")
    || !("declaration" in declaration.tsonic) || declaration.id !== local.declaration.value.node
    || declaration.tsonic.declaration?.kind !== "local" || declaration.tsonic.declaration.local.body !== reference.body
    || !Object.is(declaration.tsonic.declaration.local.local, reference.local))
    return callerDefect(PORT, "a local binding read retains its actual checked variable and selected local");
  if (local.role === "catch") {
    const parent = declaration.parent === null ? null : deps.checkedNodeOf({ kind: "body", value: { body: reference.body, node: declaration.parent } });
    if (parent?.kind !== "CatchClause" || parent.variableDeclaration !== declaration)
      return callerDefect(PORT, "a handler binding must name its actual checked catch declaration");
  }
  return { definition: local.declaration.value.owner, declaration, local };
}

function iterationBindingType(walk: Walk, local: LocalRef, declaration: VariableDeclaration<CheckedPhase>):
  { readonly kind: "ready"; readonly loop: ForInOrOfStatement<CheckedPhase>; readonly iteration: HirIteration;
    readonly element: TyId; readonly storage: TyId } | Refusal {
  const { deps, group } = walk.generation;
  const unit = { query: "constraintsOf", key: group.id };
  const proof = checkedIterationOwnerOf(declaration, local, deps.checkedNodeOf, () => admitTypePublicationStep(deps.typeWork));
  if (proof.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, proof.stop, declaration.origin, unit);
  if (proof.value === null) return callerDefect(PORT, "an iteration binding retains its actual checked loop");
  const admitted = admitTypePublicationStep(deps.typeWork, 3);
  if (admitted !== null) return refuseTypeConstruction(deps.typeWork, admitted, declaration.origin, unit);
  const selection = proof.value.tsonic.iteration;
  const checked = declaration.tsonic.declaredType;
  if (selection.kind !== "available" || checked.kind !== "available")
    return notInferredYet(PORT, "the actual selected element and checked storage of an iteration binding", declaration.origin);
  const element = selection.value.element;
  return { kind: "ready", loop: proof.value, iteration: selection.value, element, storage: checked.value ?? element };
}

function iterationBinding(walk: Walk, loop: ForInOrOfStatement<CheckedPhase>): Refusal | undefined {
  const { deps, group } = walk.generation;
  const unit = { query: "constraintsOf", key: group.id };
  const stop = admitTypePublicationStep(deps.typeWork, 2);
  if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, loop.origin, unit);
  const initializer = loop.initializer;
  if (initializer.kind !== "VariableDeclarationList")
    return notInferredYet(PORT, "a synchronous iteration without its bound local declaration", loop.origin);
  const declaration = initializer.declarations.nodes[0];
  const phase = declaration?.tsonic;
  if (declaration !== undefined && phase !== undefined && !("declaration" in phase)) {
    const reached = admitTypePublicationStep(deps.typeWork, 5);
    if (reached !== null) return refuseTypeConstruction(deps.typeWork, reached, loop.origin, unit);
    const selection = loop.tsonic.iteration;
    const pattern = declaration.name;
    if (loop.awaitModifier !== null || initializer.declarations.nodes.length !== 1 || declaration.parent !== initializer.id
      || initializer.parent !== loop.id || declaration.initializer !== null || pattern.kind !== "ArrayBindingPattern"
      || selection.kind !== "available" || selection.value.mechanism.kind !== "array-like-index"
      || selection.value.subject !== loop.expression.id || phase.declaredType.kind !== "available" || phase.declaredType.value !== null)
      return notInferredYet(PORT, "a fixed tuple binding without its actual indexed iteration element", loop.origin);
    const element = selection.value.element;
    const refused = tupleBindingFits(walk, pattern, element);
    if (refused !== undefined) return refused;
    flow(walk, loop, element, element, "initialization", { kind: "body", value: refOf(walk, declaration) });
    return undefined;
  }
  if (declaration === undefined || phase === undefined || !("declaration" in phase) || phase.declaration.kind !== "local")
    return notInferredYet(PORT, "a synchronous iteration without its actual local storage", loop.origin);
  const local = phase.declaration.local;
  const { definition, local: row } = localBinding(deps, local);
  if (row.role !== "iteration" || local.body !== walk.draft.body.body)
    return callerDefect(PORT, "an iteration binding must retain its own actual local");
  const binding = iterationBindingType(walk, local, declaration);
  if (binding.kind === "refused") return binding;
  if (binding.loop !== loop) return callerDefect(PORT, "an iteration binding must retain its own actual loop");
  const readMechanism = admitTypePublicationStep(deps.typeWork);
  if (readMechanism !== null) return refuseTypeConstruction(deps.typeWork, readMechanism, loop.origin, { query: "constraintsOf", key: group.id });
  const mechanism = binding.iteration.mechanism;
  if (mechanism.kind === "synchronous-iterator-protocol" && mechanism.execution.kind === "selected") {
    const retained = admitTypePublicationStep(deps.typeWork, 4, 6);
    if (retained !== null) return refuseTypeConstruction(deps.typeWork, retained, loop.origin, { query: "constraintsOf", key: group.id });
    const occurrence = refOf(walk, loop);
    const subject = loop.expression;
    const iterable = binding.iteration.iterable;
    walk.generation.selectionContexts.push({ kind: "iteration", occurrence, origin: loop.origin });
    walk.draft.constraints.push({ kind: "protocol", protocol: "iterate", asynchronous: false, occurrence,
      subject: iterable, operands: [], result: binding.element, bindings: walk.draft.bindings });
    walk.draft.evidence.push({ type: iterable, node: subject, component: { kind: "body", value: refOf(walk, subject) } },
      { type: binding.element, node: loop, component: { kind: "body", value: occurrence } });
  }
  flow(walk, loop, binding.element, binding.storage, "initialization", { kind: "item", value: { owner: definition, node: declaration.id } });
  return undefined;
}

function parametersOf(cache: ParameterIndex, owner: HirBody): ReadonlyMap<LocalId, ParameterPosition> {
  const existing = cache.get(owner.body);
  if (existing !== undefined) return existing;
  const parameters = new Map<LocalId, ParameterPosition>();
  let index = 0;
  for (const parameter of owner.params) {
    if (parameters.has(parameter.local)) return callerDefect(PORT, "a formal inventory repeats its actual qualified local");
    parameters.set(parameter.local, { parameter, index });
    if (parameter.role !== "this") index += 1;
  }
  cache.set(owner.body, parameters);
  return parameters;
}

function parameterDeclaration(deps: InferenceInputs, owner: HirBody, parameter: HirParam,
  local: HirLocal | undefined): Extract<HirNode, { readonly kind: "Parameter" }> {
  const declaration = deps.itemOf(parameter.declaration);
  if (local === undefined || local.role !== "parameter" || !Object.is(local.id, parameter.local) || local.declaration.kind !== "item"
    || local.declaration.value.owner !== parameter.declaration || declaration.kind !== "Parameter"
    || declaration.id !== local.declaration.value.node || declaration.tsonic.declaration.kind !== "local"
    || declaration.tsonic.declaration.local.body !== owner.body
    || !Object.is(declaration.tsonic.declaration.local.local, parameter.local))
    return callerDefect(PORT, "a demanded parameter retains its actual qualified local and checked declaration");
  return declaration;
}

function parameterType(state: Generation, owner: HirBody, selected: ParameterPosition): Slot | Refusal {
  const local = owner.locals[selected.parameter.local];
  const declaration = parameterDeclaration(state.deps, owner, selected.parameter, local);
  const context = state.callbackInputs?.get(owner.body);
  if (context !== undefined) {
    const input = context.formals.find(formal => formal.position === selected.index && formal.local.local === selected.parameter.local);
    if (input !== undefined) {
      if (input.declaration.owner !== selected.parameter.declaration || input.declaration.node !== declaration.id)
        return callerDefect(PORT, "a contextual input slot requires its own checked formal");
      return input.type;
    }
  }
  const checked = declaration.tsonic.declaredType;
  if (checked.kind === "unavailable" && checked.reason === "checker-error") return originalRefusal(state.deps, checked);
  if (checked.kind !== "available") return notInferredYet(PORT, "the actual parameter type availability", declaration.origin);
  if (selected.parameter.role === "optional") {
    const slot = local?.checkerSlot;
    if (slot?.kind === "unavailable" && slot.reason === "checker-error") return originalRefusal(state.deps, slot);
    if (slot?.kind !== "available" || selected.parameter.initializer !== null || declaration.initializer !== null)
      return callerDefect(PORT, "an optional formal read must retain its actual checked input slot");
    return slot.value;
  }
  if (checked.value !== null) return checked.value;
  const part: InferredSignaturePart = { definition: owner.owner, part: { kind: "parameter-initializer", index: selected.index } };
  const key = inferredPartKey(part);
  if (state.ownParts.has(key) || state.outsideParts.has(key)) return { part };
  const signature = ownReadySignature(state, owner);
  if (signature === undefined && selected.parameter.role === "required" && selected.parameter.initializer === null)
    return contextualParameterType(state, owner, selected, declaration);
  if (signature === undefined) return callerDefect(PORT, "the ready external parameter signature is missing");
  return selected.parameter.role === "this" ? signature.receiver ?? callerDefect(PORT, "a demanded receiver retains its actual signature type")
    : present(signature.parameters[selected.index], "the actual parameter type").type;
}

function contextualParameterType(state: Generation, owner: HirBody, selected: ParameterPosition,
  declaration: Extract<HirNode, { readonly kind: "Parameter" }>): TyId | Refusal {
  const { deps, group } = state;
  const unit = { query: "constraintsOf", key: group.id };
  const before = admitTypePublicationStep(deps.typeWork, 1 + owner.owner.length);
  if (before !== null) return refuseTypeConstruction(deps.typeWork, before, declaration.origin, unit);
  const authored = deps.itemOf(owner.owner);
  const callable = checkedCallableBodyOf(authored, owner);
  if (typeof callable === "string") return callerDefect(PORT, "an unwritten formal needs its actual checked callable execution");
  const endpoints = admitTypePublicationStep(deps.typeWork, callable.signatures.length * 2);
  if (endpoints !== null) return refuseTypeConstruction(deps.typeWork, endpoints, declaration.origin, unit);
  const ordinal = checkedApiBodyOrdinalOf(callable, owner.body);
  const endpoint = typeof ordinal === "number" ? callable.signatures.find(row => row.body === owner.body) : undefined;
  if (endpoint === undefined || endpoint.body !== owner.body || endpoint.declaration !== owner.owner)
    return callerDefect(PORT, "an unwritten formal needs its actual executing endpoint");
  const admitted = admitTypePublicationStep(deps.typeWork, 3);
  if (admitted !== null) return refuseTypeConstruction(deps.typeWork, admitted, declaration.origin, unit);
  const signature = readSignature(deps.types, endpoint.signature);
  const formal = signature.parameters[selected.index];
  const slot = owner.locals[selected.parameter.local]?.checkerSlot;
  if (declaration.type !== null || declaration.initializer !== null || signature.declaration !== owner.owner
    || formal?.declaration !== selected.parameter.declaration || formal.kind !== "required" || formal.initializer !== null
    || formal.passing !== selected.parameter.passing || slot?.kind !== "available" || slot.value !== formal.type)
    return callerDefect(PORT, "an unwritten formal must match its own captured declaration and checked input slot");
  return formal.type;
}

function annotationComponent(declaration: DefId, annotation: TypeNode<CheckedPhase>): SourceNodeRef {
  const owner = annotation.kind === "FunctionType" || annotation.kind === "ConstructorType" ? annotation.tsonic.definition : declaration;
  return { kind: "item", value: { owner, node: annotation.id } };
}

function returnComponent(walk: Walk, type: Slot): SourceNodeRef | Refusal {
  const owner = walk.generation.deps.itemOf(walk.draft.body.owner);
  switch (owner.kind) {
    case "FunctionDeclaration": case "FunctionExpression": case "ArrowFunction": case "MethodDeclaration": case "GetAccessor": {
      const annotation = owner.type;
      const checked = annotation?.tsonic.type;
      if (checked?.kind === "unavailable" && checked.reason === "checker-error") return originalRefusal(walk.generation.deps, checked);
      if (annotation === null || checked?.kind !== "available" || checked.value !== type)
        return callerDefect(PORT, "the ready return type requires its actual checked annotation component");
      return annotationComponent(walk.draft.body.owner, annotation);
    }
    default: return notInferredYet(PORT, `the actual return type component of ${owner.kind}`, owner.origin);
  }
}

function constrainOperatorLiteral(walk: Walk, node: HirNode, leftOperand: Expression<CheckedPhase>, rightOperand: Expression<CheckedPhase>,
  left: Slot, right: Slot, sourceView: "direct" | "scalar-equality"): Refusal | undefined {
  const { deps, group } = walk.generation;
  const literalOperand = (source: Expression<CheckedPhase>): Extract<HirNode, { readonly kind: "NumericLiteral" | "BigIntLiteral" | "PrefixUnaryExpression" }>
    | TypePublicationStop | null => {
    let leaf = source;
    while (leaf.kind === "ParenthesizedExpression") {
      const stopped = admitTypePublicationStep(deps.typeWork);
      if (stopped !== null) return stopped;
      leaf = leaf.expression;
    }
    if (leaf.kind === "NumericLiteral" || leaf.kind === "BigIntLiteral") return leaf;
    if (leaf.kind !== "PrefixUnaryExpression" || (leaf.operator !== "PlusToken" && leaf.operator !== "MinusToken")) return null;
    const signed = checkedResultLiteralOf(leaf, "signed-token", () => admitTypePublicationStep(deps.typeWork));
    return signed.kind === "resource-stop" ? signed.stop : signed.site === leaf ? leaf : null;
  };
  const leftLeaf = literalOperand(leftOperand);
  if (leftLeaf !== null && !("id" in leftLeaf))
    return refuseTypeConstruction(deps.typeWork, leftLeaf, node.origin, { query: "constraintsOf", key: group.id });
  const rightLeaf = literalOperand(rightOperand);
  if (rightLeaf !== null && !("id" in rightLeaf))
    return refuseTypeConstruction(deps.typeWork, rightLeaf, node.origin, { query: "constraintsOf", key: group.id });
  if ((leftLeaf === null) === (rightLeaf === null)) return;
  const leaf = leftLeaf ?? rightLeaf;
  if (leaf === null) return callerDefect(PORT, "a literal carrier demand requires its actual numeric operand");
  const target = leftLeaf !== null ? left : right;
  if (typeof target !== "number" || readType(deps.types, target).kind !== "open") return;
  const peer = leftLeaf !== null ? rightOperand : leftOperand;
  const source = leftLeaf !== null ? right : left;
  const paid = admitTypePublicationStep(deps.typeWork, 1, 3);
  if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, { query: "constraintsOf", key: group.id });
  walk.draft.constraints.push({ kind: "eq", occurrence: refOf(walk, node), sourceView, left: source, right: target });
  walk.draft.evidence.push({ type: source, node: peer, component: { kind: "body", value: refOf(walk, peer) } },
    { type: target, node: leaf, component: { kind: "body", value: refOf(walk, leaf) } });
  return undefined;
}

function constrainNumericOperand(walk: Walk, expression: Expression<CheckedPhase>, destination: Slot): boolean | Refusal {
  if (typeof destination !== "number") return false;
  const { deps, group } = walk.generation;
  const failed = (stopped: TypePublicationStop) => refuseTypeConstruction(deps.typeWork, stopped, expression.origin,
    { query: "constraintsOf", key: group.id });
  const admit = () => admitTypePublicationStep(deps.typeWork);
  let sign = expression;
  while (sign.kind === "ParenthesizedExpression") {
    const paid = admit();
    if (paid !== null) return failed(paid);
    const child = sign.expression;
    if (child.parent !== sign.id) return callerDefect(PORT, "a numeric operand must retain its actual expression path");
    sign = child;
  }
  if (sign.kind === "BinaryExpression") return constrainLexicalOperands(walk, sign, destination);
  if (sign.kind !== "PrefixUnaryExpression" || (sign.operator !== "PlusToken" && sign.operator !== "MinusToken")) return false;
  const reached = checkedResultLiteralOf(sign, "signed-token", admit);
  if (reached.kind === "resource-stop") return failed(reached.stop);
  if (reached.site !== sign) return false;
  const target = typeAt(walk, sign);
  const paid = admitTypePublicationStep(deps.typeWork, 2);
  if (paid !== null) return failed(paid);
  if (typeof target !== "number" || readType(deps.types, target).kind !== "open") return false;
  const carrier = readType(deps.types, destination);
  if (carrier.kind === "union" || carrier.kind === "optional") {
    let stop: TypePublicationStop | null = null;
    const peer = nativeNumericPeerOf(carrier, type => readType(deps.types, type),
      (steps, records) => (stop ??= admitTypePublicationStep(deps.typeWork, steps, records)) === null);
    if (stop !== null) return failed(stop);
    return typeof peer === "number" && retainDestinationLiteral(walk, sign, peer, target);
  }
  if (carrier.kind !== "primitive" || carrier.primitive !== "float64" && !isNativeIntegerPrimitive(carrier.primitive)) return false;
  return retainDestinationLiteral(walk, sign, destination, target);
}

function lexicalArithmetic(node: Expression<CheckedPhase>, division: boolean): node is Extract<HirNode, { readonly kind: "BinaryExpression" }> {
  if (node.kind !== "BinaryExpression" || node.tsonic.role !== "arithmetic") return false;
  const operator = node.operatorToken.kind;
  return operator === "PlusToken" || operator === "MinusToken" || operator === "AsteriskToken"
    || division && (operator === "SlashToken" || operator === "PercentToken");
}

function constrainLexicalOperands(walk: Walk, expression: Extract<HirNode, { readonly kind: "BinaryExpression" }>, destination: TyId): boolean | Refusal {
  const { deps, group } = walk.generation;
  const unit = { query: "constraintsOf", key: group.id };
  const failed = (stop: TypePublicationStop) => refuseTypeConstruction(deps.typeWork, stop, expression.origin, unit);
  const before = admitTypePublicationStep(deps.typeWork);
  if (before !== null) return failed(before);
  if (!lexicalArithmetic(expression, true)) return false;
  const carrierRead = admitTypePublicationStep(deps.typeWork);
  if (carrierRead !== null) return failed(carrierRead);
  let carrier = destination;
  let selected = readType(deps.types, carrier);
  if (selected.kind === "optional") {
    const presentRead = admitTypePublicationStep(deps.typeWork);
    if (presentRead !== null) return failed(presentRead);
    carrier = selected.value;
    selected = readType(deps.types, carrier);
  }
  if (selected.kind !== "primitive" || !isNativeIntegerPrimitive(selected.primitive)) return false;
  const nativeWord = selected.primitive === "native-int" || selected.primitive === "native-uint";
  if (nativeWord && !lexicalArithmetic(expression, false)) return false;
  const token = nativeWord ? "NumericLiteral" : "BigIntLiteral";
  const setup = admitTypePublicationStep(deps.typeWork, 1, 2);
  if (setup !== null) return failed(setup);
  const pending: Expression<CheckedPhase>[] = [expression];
  const leaves: { readonly node: Expression<CheckedPhase>; readonly type: TyId }[] = [];
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    const read = admitTypePublicationStep(deps.typeWork);
    if (read !== null) return failed(read);
    if (deps.cuts.syntax(node) !== null) return false;
    if (node.kind === "ParenthesizedExpression") {
      pending.push(node.expression);
    } else if (lexicalArithmetic(node, !nativeWord)) {
      const other = admitTypePublicationStep(deps.typeWork);
      if (other !== null) return failed(other);
      const left = node.left;
      pending.push(node.right, left);
    } else {
      if (node.kind !== token) {
        if (node.kind !== "PrefixUnaryExpression" || walk.operators.has(node.id)) return false;
        const signed = checkedResultLiteralOf(node, "signed-token", () => admitTypePublicationStep(deps.typeWork));
        if (signed.kind === "resource-stop") return failed(signed.stop);
        if (signed.site !== node || signed.value.kind !== token) return false;
      }
      const type = typeAt(walk, node);
      if (typeof type !== "number" || readType(deps.types, type).kind !== "open") return false;
      const keep = admitTypePublicationStep(deps.typeWork, 1, 1);
      if (keep !== null) return failed(keep);
      leaves.push({ node, type });
    }
  }
  for (const { node, type } of leaves) {
    const retained = retainDestinationLiteral(walk, node, carrier, type);
    if (typeof retained !== "boolean") return retained;
  }
  return true;
}

function retainDestinationLiteral(walk: Walk, node: Expression<CheckedPhase>, destination: TyId, type: TyId): true | Refusal {
  const { deps, group } = walk.generation;
  const paid = admitTypePublicationStep(deps.typeWork, 1, 3);
  if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, { query: "constraintsOf", key: group.id });
  const occurrence = refOf(walk, node);
  walk.draft.constraints.push({ kind: "eq", occurrence, sourceView: "destination-literal", left: destination, right: type });
  walk.draft.evidence.push({ type: destination, node, component: { kind: "body", value: occurrence } },
    { type, node, component: { kind: "body", value: occurrence } });
  return true;
}

function flow(walk: Walk, source: HirNode, from: Slot, to: Slot, role: FlowConstraint["role"], target: SourceNodeRef): void {
  walk.draft.constraints.push({ kind: "flow", occurrence: refOf(walk, source), from, to, role, bindings: walk.draft.bindings });
  walk.draft.evidence.push({ type: from, node: source, component: { kind: "body", value: refOf(walk, source) } },
    { type: to, node: source, component: target });
}

function typeAt(walk: Walk, node: HirNode): Slot {
  return present(walk.typeOf.get(node.id), `the type position of node ${node.id}`);
}

function readySlotType(generation: Generation, slot: Slot): TyId | undefined {
  if (typeof slot === "number") return slot;
  const key = inferredPartKey(slot.part);
  return generation.partTypes.get(key) ?? generation.outsideParts.get(key)?.type;
}

function refOf(walk: Walk, node: HirNode): NodeRef { return { body: walk.draft.body.body, node: node.id }; }

function evidenceOf(deps: InferenceInputs, group: InferenceGroup, type: TyId, entry: Draft["evidence"][number], draft: Draft,
  error: InferenceValue["error"]): InferenceValue | TypePublicationStop {
  const { node, component } = entry;
  const term = readType(deps.types, type);
  if ((term.kind === "error") !== (error !== null))
    return notInferredYet(PORT, "the actual checked error association of a constraint type position", node.origin);
  const quotation = layoutQuotation(node);
  if (quotation?.views.contextual.kind === "available" && quotation.views.contextual.value === type)
    return { value: { type, component, category: { kind: "dynamic" }, numeric: null, sum: null, nominal: null, pointer: null }, error };
  if (term.kind === "open" || term.kind === "error" || term.kind === "shape" || term.kind === "union" || term.kind === "intersection"
    || term.kind === "param" || term.kind === "merged-parameter"
    || term.kind === "self" || term.kind === "intrinsic" && (term.intrinsic === "unknown" || term.intrinsic === "any" || term.intrinsic === "void"))
    return { value: { type, component, category: { kind: "dynamic" }, numeric: null, sum: null, nominal: null, pointer: null }, error };
  if (term.kind === "declared")
    return { value: { type, component, category: { kind: "dynamic" }, numeric: null, sum: null, nominal: term.definition, pointer: null }, error };
  if (term.kind === "pointer") return { value: { type, component, category: { kind: "dynamic" }, numeric: null, sum: null, nominal: null, pointer: null }, error };
  if (term.kind === "callable") return { value: { type, component, category: { kind: "known", category: "callable" },
    numeric: null, sum: null, nominal: null, pointer: null }, error: null };
  if (term.kind === "array" || term.kind === "fixed-array" || term.kind === "tuple")
    return { value: { type, component, category: { kind: "known", category: "object" },
      numeric: null, sum: null, nominal: null, pointer: null }, error: null };
  if (term.kind === "intrinsic" && term.intrinsic === "absence")
    return { value: { type, component, category: { kind: "known", category: "absence" },
      numeric: null, sum: null, nominal: null, pointer: null }, error: null };
  if (term.kind === "optional") {
    let stop: TypePublicationStop | null = null;
    const domain = optionalValueDomainOf(term, value => readType(deps.types, value),
      (steps, records) => (stop ??= admitTypePublicationStep(deps.typeWork, steps, records)) === null);
    if (stop !== null) return stop;
    const category: CategoryEvidence = domain.kind === "optional-value" ? domain.category : { kind: "dynamic" };
    return { value: { type, component, category, numeric: null, sum: null, nominal: null, pointer: null }, error: null };
  }
  if (term.kind === "literal" && term.value.kind === "number") {
    const category: CategoryEvidence = { kind: "known", category: "number" };
    const authored = node.kind === "NumericLiteral" && node.tsonic.role === "value" && node.tsonic.literal.kind === "number"
      ? node.tsonic.literal : null;
    const source = component.kind === "body" && component.value.body === draft.body.body && component.value.node === node.id ? component.value : null;
    let stored = false;
    if (source !== null && (node.kind === "Identifier" || node.kind === "ParenthesizedExpression")) {
      let operand: HirNode = node;
      while (operand.kind === "ParenthesizedExpression") {
        const step = admitTypePublicationStep(deps.typeWork);
        if (step !== null) return step;
        operand = operand.expression;
      }
      if (operand.kind === "Identifier") {
        const read = admitTypePublicationStep(deps.typeWork, 2);
        if (read !== null) return read;
        stored = operand.tsonic.role === "value" && draft.typeOf.get(operand.id) === entry.type;
        const keep = stored ? admitTypePublicationStep(deps.typeWork, 1, 1) : null;
        if (keep !== null) return keep;
      }
    }
    return { value: { type, component, category, numeric: source !== null && (authored !== null || stored)
      ? { producer: source, kind: authored !== null ? "literal" : "declared", category, authored } : null,
    sum: null, nominal: null, pointer: null }, error: null };
  }
  if (term.kind === "intrinsic" && term.intrinsic === "bigint" || term.kind === "literal" && term.value.kind === "bigint")
    return { value: { type, component, category: { kind: "known", category: "bigint" },
      numeric: null, sum: null, nominal: null, pointer: null }, error: null };
  if (term.kind === "string" || term.kind === "primitive" && term.primitive === "bool"
    || term.kind === "literal" && (term.value.kind === "boolean" || term.value.kind === "string"))
    return { value: { type, component, category: { kind: "known", category: term.kind === "string"
      || term.kind === "literal" && term.value.kind === "string" ? "string" : "boolean" },
      numeric: null, sum: null, nominal: null, pointer: null }, error: null };
  if (term.kind !== "primitive" || !isNativeBinaryFloatPrimitive(term.primitive) && !isNativeIntegerPrimitive(term.primitive))
    return notInferredYet(PORT, `evidence of a ${term.kind} type in group ${group.id}`, node.origin);
  const category: CategoryEvidence = { kind: "known", category: "number" };
  if (entry.immutableNumber !== undefined && isNativeIntegerPrimitive(term.primitive) && component.kind === "body") {
    const retained = admitTypePublicationStep(deps.typeWork, 1, 1);
    if (retained !== null) return retained;
    return { value: { type, component, category, numeric: { producer: component.value, kind: "immutable-read", category, authored: entry.immutableNumber },
      sum: null, nominal: null, pointer: null }, error: null };
  }
  return { value: { type, component, category, numeric: component.kind === "body"
    ? { producer: component.value, kind: "declared", category, authored: null } : null,
    sum: null, nominal: null, pointer: null }, error: null };
}

function ownReadySignature(state: Generation, body: HirBody): Signature | undefined {
  const request = ownSignatureRequest(body, isLayoutOperand(body) ? null : state.deps.itemOf(body.owner), PORT, state.ownDefinitions);
  return request === null ? undefined : state.signatures.get(signatureRequestKey(request.request));
}

function readyCandidates(state: Generation, { lists, selectedApplication }: DiscoveredCandidates):
  { readonly kind: "complete"; readonly value: readonly InferenceCandidateList[] } | TypePublicationStop {
  const { types, typeWork } = state.deps;
  const result: InferenceCandidateList[] = [];
  for (const list of lists) {
    const candidates: InferenceCandidateList["candidates"][number][] = [];
    for (const candidate of list.candidates) {
      const selected = selectedApplication?.(list);
      if (selected !== undefined && selected.kind !== "call") {
        const retain = admitTypePublicationStep(typeWork, 1, 2);
        if (retain !== null) return retain;
        candidates.push({ ...candidate, endpoints: { kind: "unavailable", reason: "not-provided", causes: [] } });
        continue;
      }
      const unavailable = unavailableCandidate(candidate);
      if (unavailable !== null) {
        candidates.push({ ...candidate, endpoints: unavailable });
        continue;
      }
      if (candidate.bindings.kind !== "available" || candidate.appliedSignature.kind !== "available")
        return callerDefect(PORT, "a candidate must retain its complete bindings and checked signature");
      if (selected !== undefined) {
        const retain = admitTypePublicationStep(typeWork, 3, 3);
        if (retain !== null) return retain;
        const signature = candidate.appliedSignature.value;
        const endpoint = candidateEndpoint(state.deps, candidate);
        const applied = readSignature(types, signature);
        if (endpoint.role === "advertised" || selected.resolvedSignature.kind !== "available" || selected.resolvedSignature.value !== signature
          || applied.kind !== "call" || applied.declaration !== endpoint.declaration)
          return callerDefect(PORT, "an indirect invocation must retain its actual selected operand signature");
        candidates.push({ ...candidate, endpoints: { kind: "available", value: { advertised: endpoint, advertisedSignature: signature, api: endpoint, apiSignature: signature } } });
        continue;
      }
      const { advertised, api } = candidateEndpoints(state.deps, candidate);
      const environment = { kind: "instantiated", bindings: candidate.bindings.value } satisfies SignatureRequest["bindings"];
      const request = endpointRequest(state.deps, advertised, environment);
      const signature = present(state.signatures.get(signatureRequestKey(request)), "the actual authoritative candidate signature");
      const endpointSignature = readSignature(types, advertised.signature);
      if ((advertised.body === null || endpointSignature.id !== candidate.appliedSignature.value || endpointSignature.typeParameters.length !== 0)
        && signature.id !== candidate.appliedSignature.value) {
        const checked = readSignature(types, candidate.appliedSignature.value);
        if (readSignature(types, signature.id) !== signature)
          return callerDefect(PORT, "the applied signature must be the actual placed Types row");
        const native = verifyDirectNativeSignature(viewTypes(types), endpointSignature, checked, signature,
          state.deps.bindingScopeOf(advertised.declaration), candidate.bindings.value,
          (work, entries) => admitTypePublicationStep(typeWork, work, entries));
        if (typeof native !== "boolean") return native;
        if (!native) return callerDefect(PORT, "the authoritative applied signature differs from the checked declared application");
      }
      const physical = api === advertised ? signature : present(state.signatures.get(signatureRequestKey(endpointRequest(state.deps, api, environment))),
        "the actual independent implementation signature");
      if (physical.declaration !== api.declaration)
        return callerDefect(PORT, "a candidate implementation must retain its own actual declaration");
      candidates.push({ ...candidate, endpoints: { kind: "available", value: { advertised, advertisedSignature: signature.id,
        api, apiSignature: physical.id } } });
    }
    result.push({ id: list.id, candidates });
  }
  return { kind: "complete", value: result };
}

function present<Value>(value: Value | undefined, what: string): Value {
  return requirePresent(value, { owner: "infer", query: null, origin: null, message: `${PORT}: ${what} is missing` });
}

function refused(diagnostic: Diagnostic): Output {
  return { kind: "done", value: { kind: "refused", diagnostics: [diagnostic] } };
}
