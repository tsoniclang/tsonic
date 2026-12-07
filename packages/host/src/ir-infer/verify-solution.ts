import type { Violation } from "../diag/contract.js";
import type { BodyId, DefId, NodeId, NodeRef, SigId, TyId } from "../ids/contract.js";
import type { BindingVector, Signature, TypeEvidence } from "../ir-types/contract.js";
import type { HirCallableEndpoint, HirIteratorCall, HirIteratorRead, HirIteratorResultArm } from "../ir-hir/contract.js";
import type { IteratorCallRequest } from "./contract.js";
import type {
  ApplicationArgument, ApplicationDecision, BodyTyping, ClassConstructionDecision, ConstraintDecision, ConstraintRef, DeferredDecision, EmbeddingDecision, EmbeddingProof, InferRule, InferSite,
  CallConstraint, ConstructConstraint, EqualityConstraint, ParameterMapping,
  IndexConstraint, IndexDecision, InferenceBindingInput, InferVerificationInput, IteratorCallDecision, IteratorDecision, LiteralConstructionConstraint, MemberDecision, OperationDecision, OperatorConstraint, PlacedSignature, ProtocolConstraint, SolvedConstraint,
} from "./contract.js";
import { encodeKey } from "../ids/index.js";
import { callableEndpointKey, checkedExecutionChannelsOf, checkedPromiseCompletionOf, hasOverloadEndpoints, isCallableFamilyPair, selectedEndpointRoleFaults } from "../ir-hir/index.js";
import { bindingVectorKey, isNativeBinaryFloatPrimitive, isNativeIntegerPrimitive, nativeArrayExtentOf, nativeCarrierHoldingOf,
  nativeCarrierOf, nativeCoalescingResultOf, nativeFloatingOperandsOf, nativeMixedIntegerOrderOf, nativeIntegerFloatingFlowOf, nativeIntegerFlowOf, nativeOptionalIntegerLiteralFitOf, nativeSumHasArm, optionalValueDomainOf,
  memberTypeRequestData, nativeStringConcatenationOf, sameNativeCallableAbi, signatureRequestKey } from "../ir-types/index.js";
import { requiresLocation, sameSource } from "./capture-law.js";
import { integerArgumentFitOf, integerEmbeddingMatches, isIntegerArgumentFit } from "./embedding.js";
import { printDocument } from "./print.js";
import { intrinsicAwaitRouteOf } from "./suspension.js";
import { candidateKey, compareContribution, compareNumber, compareText, constraintKey, contributionKey, emit, nodeKey, ordinal } from "./verify-contributions.js";
import type { Inventory, OwnedConstraint } from "./verify-contributions.js";

function integerFit(input: InferVerificationInput, from: TyId, to: TyId) {
  const flow = nativeIntegerFlowOf(input.types.terms[from], input.types.terms[to], input.selectedNativeFacts, () => null);
  return flow.kind !== "resource-stop" ? integerArgumentFitOf(flow) : null;
}

function proofReferences(proof: EmbeddingProof, constraint: ConstraintRef,
  output: Violation<InferRule, InferSite>[]): void {
  for (const [index, step] of proof.steps.entries()) {
    const site: InferSite = { kind: "proof", constraint, step: index };
    for (const premise of step.premises) {
      if (!ordinal(premise) || premise >= proof.steps.length) emit(output, "proof-reference", site, "premises");
      else if (premise >= index) emit(output, "proof-order", site, "premises");
    }
  }
  if (!ordinal(proof.conclusion) || proof.conclusion >= proof.steps.length)
    emit(output, "proof-reference", { kind: "proof", constraint, step: proof.conclusion }, "conclusion");
}

function actualEndpoint(input: InferVerificationInput, endpoint: HirCallableEndpoint,
  endpoints: Map<DefId, ReadonlySet<string>>, owner: DefId = endpoint.declaration): boolean {
  let values = endpoints.get(owner);
  if (values === undefined) {
    const declaration = input.declarationOf(owner);
    values = new Set(declaration === null ? [] : declaration.endpoints.map(endpoint => callableEndpointKey(endpoint)));
    endpoints.set(owner, values);
  }
  return values.has(callableEndpointKey(endpoint));
}

function iterationReferences(input: InferVerificationInput, constraint: ProtocolConstraint, decision: IteratorDecision,
  site: InferSite, endpoints: Map<DefId, ReadonlySet<string>>, output: Violation<InferRule, InferSite>[]): void {
  const iteration = input.checkedIterationOf(constraint.occurrence);
  if (constraint.protocol !== "iterate" || constraint.asynchronous || constraint.operands.length !== 0
    || iteration?.mechanism.kind !== "synchronous-iterator-protocol" || iteration.mechanism.execution.kind !== "selected"
    || iteration.iterable !== constraint.subject || iteration.iterable !== decision.receiver || iteration.element !== constraint.result) {
    emit(output, "operation-types", site, "iteration");
    return;
  }
  const { acquire, next, close } = iteration.mechanism.execution;
  const ready = input.iteratorCallsOf(constraint.occurrence);
  const iterator = input.types.signatures[acquire.signature]?.result;
  const call = (original: HirIteratorCall, selected: IteratorCallDecision, role: IteratorCallRequest["role"]) => {
    const { endpoint, signature } = selected;
    const proof = ready?.[role];
    const source = proof?.kind === "iterator-result" ? proof.request : proof;
    const qualified = source?.call;
    if (source == null || source.error !== null || qualified === undefined || qualified.original !== original
      || qualified.selection.role !== role || qualified.selection.occurrence.body !== constraint.occurrence.body
      || qualified.selection.occurrence.node !== constraint.occurrence.node
      || qualified.receiver !== (role === "acquire" ? iteration.iterable : iterator)
      || qualified.optional !== (role === "close" && close.kind === "optional")
      || qualified.endpoint !== endpoint && callableEndpointKey(qualified.endpoint) !== callableEndpointKey(endpoint)
      || source.origin.request !== qualified.unit || source.origin.position.kind !== "result"
      || qualified.unit.query !== "declaredSignatureOf" || encodeKey(qualified.unit.key) !== signatureRequestKey(qualified.request)
      || qualified.request.definition !== endpoint.declaration || qualified.request.endpoint !== endpoint.role
      || qualified.request.bindings.kind !== "instantiated" || qualified.request.bindings.bindings !== selected.bindings
        && bindingVectorKey(qualified.request.bindings.bindings) !== bindingVectorKey(selected.bindings)
      || input.types.signatures[signature] !== proof?.signature || source.signature.declaration !== endpoint.declaration || input.types.signatures[source.signature.id] !== source.signature)
      emit(output, "endpoint-agreement", site, role + " application");
    if (endpoint.role === "advertised" || endpoint.declaration !== original.declaration.owner || !actualEndpoint(input, endpoint, endpoints))
      emit(output, "endpoint-agreement", site, role);
    const row = ordinal(signature) ? input.types.signatures[signature] : undefined;
    if (row?.kind !== "call" || signature !== original.signature || row.declaration !== endpoint.declaration
      || row.parameters.some(formal => formal.kind !== "rest" && !formal.acceptsOmission))
      emit(output, "operation-types", site, role);
  };
  call(acquire, decision.acquire, "acquire");
  call(next, decision.next, "next");
  let reached = 0;
  function memberRead(arm: HirIteratorResultArm, position: number, role: "done" | "value", original: HirIteratorRead | null): void {
    if (original === null) return;
    const selected = decision.reads[reached];
    const proof = ready?.reads[reached++];
    const fail = () => emit(output, "endpoint-agreement", site, "iteration result " + role);
    if (proof === undefined || ready === null || selected === undefined || selected.arm !== position || selected.member !== role
      || !ordinal(proof.ordinal)) return fail();
    const source = proof.input;
    const entry = proof.inventory.members[proof.ordinal];
    if (source.subject.next !== ready.next || source.subject.arm !== position || source.subject.member !== role
      || source.occurrence.body !== constraint.occurrence.body || source.occurrence.node !== constraint.occurrence.node
      || source.original !== original || source.receiver !== arm.type || proof.inventory.receiver !== arm.type
      || proof.inventory.completeness.kind !== "complete" || entry?.key.kind !== "text" || entry.key.value !== role
      || !entry.readOrigins.some(origin => origin.kind === "declared" && origin.declaration === original.declaration.owner)) return fail();
    if (proof.kind === "property") {
      const answer = proof.answer;
      if (selected.getter !== null || entry.kind !== "property" || answer.error !== null || answer.request.access !== "read" || answer.value.access !== "read"
        || answer.request.receiver !== arm.type || answer.request.member !== proof.ordinal || answer.value.read !== original.type
        || answer.origin.position.kind !== "result" || answer.origin.request.query !== "memberTypeOf"
        || encodeKey(answer.origin.request.key) !== encodeKey(memberTypeRequestData(answer.request))) fail();
    } else {
      const getter = proof.getter;
      const qualified = getter.qualified;
      const selection = qualified.selection;
      const signature = getter.signature;
      if (entry.kind !== "accessor" || !("result" in selection) || selection.result !== source.subject || selection.ordinal !== proof.ordinal
        || selection.origins !== entry.readOrigins || selection.key !== entry.key || selection.receiver !== arm.type || getter.receiver !== arm.type
        || selection.occurrence !== source.occurrence || selection.role !== "getter" || selection.access !== "read"
        || qualified.endpoint.declaration !== original.declaration.owner || !actualEndpoint(input, qualified.endpoint, endpoints)
        || qualified.request.bindings.kind !== "instantiated" || selected.getter === null || selected.getter.signature !== getter.signatureId
        || callableEndpointKey(selected.getter.endpoint) !== callableEndpointKey(qualified.endpoint)
        || bindingVectorKey(selected.getter.bindings) !== bindingVectorKey(qualified.request.bindings.bindings)
        || qualified.request.definition !== qualified.endpoint.declaration
        || qualified.request.endpoint !== qualified.endpoint.role || getter.origin.position.kind !== "result"
        || getter.origin.request !== qualified.unit || qualified.unit.query !== "declaredSignatureOf"
        || encodeKey(qualified.unit.key) !== signatureRequestKey(qualified.request) || input.types.signatures[getter.signatureId] !== signature
        || signature.declaration !== qualified.endpoint.declaration || signature.parameters.length !== 0 || signature.result !== original.type) fail();
    }
  }
  for (const [position, arm] of iteration.mechanism.execution.resultArms.entries()) {
    memberRead(arm, position, "done", arm.done.kind === "read" ? arm.done.member : null);
    memberRead(arm, position, "value", arm.value);
  }
  if (reached !== ready?.reads.length || reached !== decision.reads.length) emit(output, "endpoint-agreement", site, "iteration result inventory");
  if (close.kind === "none" || decision.close === null) {
    if (close.kind !== "none" || decision.close !== null || ready?.close != null) emit(output, "endpoint-agreement", site, "close");
  } else {
    if (decision.close.optional !== (close.kind === "optional")) emit(output, "endpoint-agreement", site, "close presence");
    call(close.call, decision.close.call, "close");
  }
}

export function executableFamilyMatch(input: InferVerificationInput, advertised: HirCallableEndpoint, api: HirCallableEndpoint): boolean {
  const header = input.declarationOf(advertised.declaration);
  const implementation = input.declarationOf(api.declaration);
  return header !== null && implementation !== null && isCallableFamilyPair(advertised, header.family, api, implementation.family)
    && implementation.endpoints.some(endpoint => callableEndpointKey(endpoint) === callableEndpointKey(api));
}

function actualBodyEndpoint(input: InferVerificationInput, declaration: DefId, body: BodyId,
  endpoints: readonly HirCallableEndpoint[]): boolean {
  let found = false;
  for (const endpoint of endpoints) {
    if (endpoint.role !== "api-body" || endpoint.body !== body) continue;
    if (found || endpoint.declaration !== declaration || !ordinal(endpoint.signature)
      || input.types.signatures[endpoint.signature]?.declaration !== declaration) return false;
    found = true;
  }
  return found;
}

function overloadedDeclaration(input: InferVerificationInput, owner: DefId, overloads: Map<DefId, boolean>): boolean {
  let overloaded = overloads.get(owner);
  if (overloaded === undefined) {
    const declaration = input.declarationOf(owner);
    overloaded = declaration !== null && hasOverloadEndpoints(declaration.endpoints);
    overloads.set(owner, overloaded);
  }
  return overloaded;
}

function memberReferences(input: InferVerificationInput, member: MemberDecision, site: InferSite,
  endpoints: Map<DefId, ReadonlySet<string>>, output: Violation<InferRule, InferSite>[]): void {
  if (member.primary !== null && !member.selectedDeclarations.includes(member.primary))
    emit(output, "endpoint-agreement", site, "primary");
  if (member.getter !== null && !actualEndpoint(input, member.getter, endpoints))
    emit(output, "endpoint-agreement", site, "getter");
  if (member.setter !== null && !actualEndpoint(input, member.setter, endpoints))
    emit(output, "endpoint-agreement", site, "setter");
  if ((member.location.kind === "accessor") !== (member.getter !== null || member.setter !== null))
    emit(output, "access-location", site, "location");
}

function nativeMethodBindings(context: SolutionContext, call: CallConstraint, ready: PlacedSignature): BindingVector | null {
  const { input } = context;
  const request = ready.request;
  if (request === null || request.bindings.kind !== "instantiated" || call.application.receiver === null
    || input.types.signatures[ready.signature.id] !== ready.signature || ready.signature.kind !== "call"
    || ready.signature.typeParameters.length !== 0 || ready.signature.declaration !== request.definition) return null;
  const receiver = context.finalizedType(call.application.receiver.type);
  if (receiver === undefined) return null;
  const term = input.types.terms[receiver];
  const { bindings } = request.bindings;
  const scope = input.declarationOf(request.definition)?.scope;
  if (scope === undefined || term?.kind !== "array" && (term?.kind !== "declared" || term.facet !== "instance" || term.extent !== null)) return null;
  const owner = scope.selfOwners.at(-1);
  const count = term.kind === "array" ? 1 : term.arguments.length;
  if ((term.kind === "array" ? request.endpoint !== "api-signature" || scope.selfOwners.length !== 1
    : owner !== term.definition) || count !== scope.classParameters.length || bindings.classBindings.length !== count) return null;
  const self = bindings.selfBindings.at(-1);
  if (self?.kind !== "bound" || self.owner !== owner || self.type !== receiver) return null;
  for (let position = 0; position < count; ++position) {
    const argument = term.kind === "array" ? term.element : term.arguments[position];
    const binding = bindings.classBindings[position];
    if (binding?.kind !== "bound" || binding.parameter !== scope.classParameters[position] || binding.type !== argument) return null;
  }
  return bindings;
}

function mappingReferences(context: SolutionContext, decision: ApplicationDecision, site: InferSite,
  arguments_: readonly ApplicationArgument[] | null, operandCount: number | null,
  output: Violation<InferRule, InferSite>[], applied: SigId): void {
  const { input, endpoints, overloads, bodies } = context;
  const signature = ordinal(applied) ? input.types.signatures[applied] : undefined;
  const split = decision.advertised.declaration !== decision.api.declaration;
  if (!actualEndpoint(input, decision.advertised, endpoints) ||
    (split ? !executableFamilyMatch(input, decision.advertised, decision.api) : !actualEndpoint(input, decision.api, endpoints)))
    emit(output, "endpoint-agreement", site, "endpoints");
  if (split) {
    const promised = input.types.signatures[decision.advertised.signature];
    if (promised === undefined || signature === undefined || promised.result !== signature.result
      || promised.result !== decision.result)
      emit(output, "endpoint-agreement", site, "overload-result");
  }
  parameterReferences(context, decision.parameters, decision.api, signature, site, arguments_, operandCount, output);
  if (arguments_ !== null && signature !== undefined && arguments_.some(argument => argument.kind === "spread")
    && arguments_.every(argument => argument.kind === "value" || argument.tuple !== null)
    && signature.parameters.every(parameter => parameter.kind !== "rest")
    && !fixedSpreadMappings(input, arguments_, decision.parameters))
    emit(output, "parameter-mapping-total", site, "authored-spread-slots");
  const roles = selectedEndpointRoleFaults(overloadedDeclaration(input, decision.advertised.declaration, overloads),
    decision.advertised, decision.api);
  if ((roles & 1) !== 0) emit(output, "api-endpoint-role", site, "advertised");
  if ((roles & 2) !== 0) emit(output, "api-endpoint-role", site, "api");
  if (decision.completion.signature !== applied) emit(output, "endpoint-agreement", site, "completion");
  if (signature === undefined || !actualEndpoint(input, decision.api, endpoints)) return;
  const target = decision.api.body;
  const source = target === null ? null : input.checkedBodyOf(target);
  const suspension = source?.suspension ?? null;
  const matches = (actual: BodyTyping | ApplicationDecision["completion"], placed: Signature): boolean => {
    if (suspension === null)
      return actual.completion === placed.result && actual.yielded === null && actual.sent === null;
    const projected = checkedExecutionChannelsOf(suspension, decision.api.signature, placed, input.types, () => null);
    return projected.kind === "complete" && actual.completion === projected.value.completion
      && actual.yielded === projected.value.yielded && actual.sent === projected.value.sent;
  };
  const mode = suspension === null ? null : input.selectedNativeFacts.handleActivation;
  const body = target === null ? undefined : bodies.get(target);
  let exact = (target === null || source?.body === target && source.owner === decision.api.declaration)
    && decision.activation === mode && matches(decision.completion, signature);
  if (exact && body !== undefined) {
    if (decision.completion.signature !== applied) exact = false;
    else if (body.signature === applied)
      exact = body.completion === decision.completion.completion && body.yielded === decision.completion.yielded && body.sent === decision.completion.sent;
    else {
      const original = input.types.signatures[decision.api.signature];
      exact = body.signature === decision.api.signature && original?.declaration === decision.api.declaration
        && signature.declaration === decision.api.declaration && matches(body, original);
    }
  }
  if (!exact) emit(output, "body-completion-endpoints", site, "completion");
}

function parameterReferences(context: SolutionContext, parameters: readonly ParameterMapping[], endpoint: HirCallableEndpoint,
  signature: Signature | undefined, site: InferSite, arguments_: readonly ApplicationArgument[] | null, operandCount: number | null,
  output: Violation<InferRule, InferSite>[]): void {
  const { input, finalizedType } = context;
  if (signature === undefined || parameters.length !== signature.parameters.length)
    emit(output, "parameter-mapping-total", site, "parameters");
  let previous: number | null = null;
  for (const [index, parameter] of parameters.entries()) {
    const formal = signature?.parameters[index];
    if (!ordinal(parameter.parameter) || previous !== null && compareNumber(parameter.parameter, previous) <= 0)
      emit(output, "parameter-mapping-total", site, "parameters");
    if (parameter.parameter !== index || formal === undefined ||
      parameter.kind === "default" && (formal.kind !== "default" || !formal.acceptsOmission || parameter.initializer !== formal.initializer) ||
      parameter.kind === "omitted" && (!formal.acceptsOmission || formal.kind === "default" || formal.kind === "rest" || parameter.type !== formal.type) ||
      (parameter.kind === "rest" || parameter.kind === "array-rest") && (formal.kind !== "rest" || formal.passing !== parameter.passing) ||
      parameter.kind === "array-rest" && (signature === undefined || index !== signature.parameters.length - 1 || parameter.plan.result !== formal.type
        || input.types.terms[parameter.plan.result]?.kind !== "array" || parameter.passing !== "by-value"
        || parameter.plan.operands.length !== parameter.plan.operation.parts.length) ||
      (parameter.kind === "argument" || parameter.kind === "reference-argument" || parameter.kind === "converted-argument" || parameter.kind === "sum-argument")
        && (formal.kind === "rest" || formal.passing !== parameter.passing) ||
      parameter.kind === "reference-argument" && (endpoint.body === null || formal.type !== parameter.view.formal))
      emit(output, "parameter-mapping-total", site, "formal");
    previous = parameter.parameter;
    if ((parameter.kind === "argument" || parameter.kind === "reference-argument" || parameter.kind === "converted-argument" || parameter.kind === "sum-argument") && (!ordinal(parameter.argument) ||
      operandCount !== null && parameter.argument >= operandCount ||
      (parameter.kind === "converted-argument" || parameter.kind === "sum-argument") && parameter.passing !== "by-value" ||
      parameter.component !== null && (!ordinal(parameter.component) || arguments_ !== null &&
        arguments_[parameter.argument]?.tuple?.[parameter.component] === undefined)))
      emit(output, "parameter-mapping-total", site, "arguments");
    if ((parameter.kind === "argument" || parameter.kind === "converted-argument") && parameter.component !== null) {
      const conversion = parameter.kind === "converted-argument" ? parameter.conversion : null;
      const source = arguments_?.[parameter.argument]?.tuple?.[parameter.component];
      if (conversion === null ? source !== undefined && formal?.type !== finalizedType(source)
        : formal?.type !== conversion.to || source !== undefined && finalizedType(source) !== conversion.from
          || conversion.from === conversion.to || isIntegerArgumentFit(conversion.kind) && integerFit(input, conversion.from, conversion.to) !== conversion.kind
          || conversion.kind === "integer-to-float" &&
            nativeIntegerFloatingFlowOf(input.types.terms[conversion.from], input.types.terms[conversion.to], input.selectedNativeFacts, () => null).kind !== "fits"
          || conversion.kind === "optional-integer-literal" && nativeOptionalIntegerLiteralFitOf(input.types, conversion.from, conversion.to,
            input.selectedNativeFacts, type => input.types.terms[type], () => true).kind !== "compatible")
        emit(output, "parameter-mapping-total", site, "component");
    }
    if (parameter.kind === "converted-argument" && parameter.component === null) {
      const source = arguments_?.[parameter.argument];
      const conversion = parameter.conversion;
      const term = input.types.terms[conversion.from];
      const target = input.types.terms[conversion.to];
      const valid = isIntegerArgumentFit(conversion.kind) ? integerFit(input, conversion.from, conversion.to) === conversion.kind
        : conversion.kind === "literal-fit" ? term?.kind === "literal"
        : conversion.kind === "integer-to-float" ? nativeIntegerFloatingFlowOf(term, target, input.selectedNativeFacts, () => null).kind === "fits"
        : conversion.kind === "optional-integer-literal" ? nativeOptionalIntegerLiteralFitOf(input.types, conversion.from, conversion.to,
          input.selectedNativeFacts, type => input.types.terms[type], () => true).kind === "compatible"
        : conversion.kind === "callable" ? source?.kind === "value" && source.closure?.captureFree === true
          && input.selectedNativeFacts.captureFreeCallableCreation === "native-value"
          && sameNativeCallableAbi(input.types, conversion.from, conversion.to, () => null) === true
        : conversion.kind === "interface-view" && input.selectedNativeFacts.interfaceReferenceView === "preserve-reference"
          && term?.kind === "declared" && term.facet === "instance" && term.extent === null
          && (target?.kind === "merged-interface" || target?.kind === "declared" && target.facet === "instance" && target.extent === null
            && term.definition !== target.definition);
      if (!valid || conversion.from === conversion.to || formal?.type !== conversion.to
        || source !== undefined && (source.kind !== "value" || finalizedType(source.type) !== conversion.from))
        emit(output, "parameter-mapping-total", site, "scalar-conversion");
    }
    if (parameter.kind === "sum-argument") {
      const source = arguments_?.[parameter.argument];
      const actual = parameter.component === null ? source?.type : source?.tuple?.[parameter.component];
      const { from, to, alternative, fit } = parameter.injection;
      if (input.selectedNativeFacts.nonOptionalSumConstruction !== "native-value" || formal?.type !== to || from === to
        || !nativeSumHasArm(input.types, to, alternative)
        || (fit === "identity" ? from !== alternative : from === alternative || input.types.terms[from]?.kind !== "literal")
        || source !== undefined && (actual === undefined || finalizedType(actual) !== from
          || (source.kind === "spread") !== (parameter.component !== null)))
        emit(output, "parameter-mapping-total", site, "sum-argument");
    }
    if (parameter.kind === "reference-argument") {
      const source = arguments_?.[parameter.argument];
      if (source !== undefined && (source.kind !== "value" || finalizedType(source.type) !== parameter.view.caller))
        emit(output, "parameter-mapping-total", site, "reference-argument");
    }
    if (parameter.kind === "rest" || parameter.kind === "array-rest") {
      let previousArgument: number | null = null;
      for (const argument of parameter.arguments) {
        if (!ordinal(argument) || previousArgument !== null && compareNumber(argument, previousArgument) <= 0 ||
          operandCount !== null && argument >= operandCount)
          emit(output, "parameter-mapping-total", site, "arguments");
        previousArgument = argument;
      }
    }
  }
}

function constructorReferences(context: SolutionContext, decision: ClassConstructionDecision, constraint: ConstructConstraint,
  site: InferSite, output: Violation<InferRule, InferSite>[]): void {
  const { input, endpoints, finalizedType } = context;
  const { selection, target, execution } = decision;
  const actual = input.constructionOf(constraint.occurrence);
  const baseCompletion = actual?.action.kind === "base-initialization" ? input.types.terms[actual.action.completion] : null;
  if (actual === null || decision.appliedSignature !== actual.appliedSignature || selection.offer !== actual.selection.offer
    || selection.instance !== actual.selection.instance || selection.originalSignature !== actual.selection.originalSignature
    || selection.targetClass.owner !== actual.selection.targetClass.owner || selection.targetClass.node !== actual.selection.targetClass.node
    || selection.originalOwner.owner !== actual.selection.originalOwner.owner || selection.originalOwner.node !== actual.selection.originalOwner.node
    || execution.kind !== actual.action.kind
    || (actual.action.kind === "base-initialization" && (execution.kind !== "base-initialization"
      || execution.completion !== actual.action.completion || baseCompletion?.kind !== "intrinsic" || baseCompletion.intrinsic !== "void"))
    || finalizedType(constraint.application.result) !== (execution.kind === "allocation" ? target.receiver : execution.completion)) {
    emit(output, "endpoint-agreement", site, "construction-selection");
    return;
  }
  const facts = input.selectedNativeFacts;
  if (facts.constructionIdentity !== "available" || execution.kind === "allocation" && execution.failure !== (facts.allocationFailure === "abort" ? "abort" : "unwind")
    || decision.derivedFieldInitialization !== facts.derivedFieldInitialization) emit(output, "operation-types", site, "construction-policy");
  const expected = actual.target;
  if (target.kind !== expected.kind || target.instance !== expected.instance || target.receiver !== expected.receiver
    || target.owner.owner !== expected.owner.owner || target.owner.node !== expected.owner.node
    || target.bindings !== expected.bindings && bindingVectorKey(target.bindings) !== bindingVectorKey(expected.bindings)) {
    emit(output, "endpoint-agreement", site, "constructor-target");
    return;
  }
  const steps = target.inherited;
  const actualSteps = expected.inherited;
  if (steps.length !== actualSteps.length) {
    emit(output, "endpoint-agreement", site, "constructor-heritage");
    return;
  }
  for (let position = 0; position < actualSteps.length; position += 1) {
    const step = steps[position];
    const actualStep = actualSteps[position];
    if (step === undefined || actualStep === undefined || step.heritage.kind !== "base"
      || step.heritage.instance !== actualStep.heritage.instance || step.heritage.base !== actualStep.heritage.base
      || step.heritage.declaration.owner !== actualStep.heritage.declaration.owner
      || step.heritage.declaration.node !== actualStep.heritage.declaration.node
      || step.heritage.clause !== actualStep.heritage.clause || step.heritage.operand !== actualStep.heritage.operand
      || step.bindings !== actualStep.bindings && bindingVectorKey(step.bindings) !== bindingVectorKey(actualStep.bindings)) {
      emit(output, "endpoint-agreement", site, "constructor-heritage");
      return;
    }
  }
  const arguments_ = constraint.application.arguments;
  if (target.kind === "implicit") {
    if (arguments_.length !== 0) emit(output, "parameter-mapping-total", site, "implicit-constructor");
    return;
  }
  if (expected.kind !== "declared" || target.ordinal !== expected.request.ordinal || target.signature !== expected.signature.id
    || callableEndpointKey(target.endpoint) !== callableEndpointKey(expected.endpoint) || !actualEndpoint(input, target.endpoint, endpoints)) {
    emit(output, "endpoint-agreement", site, "constructor-endpoint");
    return;
  }
  const signature = expected.signature;
  parameterReferences(context, target.parameters, target.endpoint, signature, site, arguments_, arguments_.length, output);
  if (signature.parameters.every(parameter => parameter.kind !== "rest") && !fixedSpreadMappings(input, arguments_, target.parameters))
    emit(output, "parameter-mapping-total", site, "constructor-arguments");
  for (const mapping of target.parameters) {
    if (mapping.kind === "argument" && mapping.component === null) {
      const argument = arguments_[mapping.argument];
      if (argument?.kind !== "value" || finalizedType(argument.type) !== signature.parameters[mapping.parameter]?.type)
        emit(output, "parameter-mapping-total", site, "constructor-value");
    }
  }
}

function fixedSpreadMappings(input: InferVerificationInput, arguments_: readonly ApplicationArgument[],
  mappings: ApplicationDecision["parameters"]): boolean {
  let effective = 0;
  for (const [authored, argument] of arguments_.entries()) {
    const slots = argument.tuple;
    if (argument.kind === "spread") {
      const source = input.types.terms[argument.type];
      const variable = source?.kind === "open" && source.group === input.group.id ? input.solution?.variables[source.variable] : undefined;
      const selected = variable === undefined ? source : input.types.terms[variable.value.type];
      if (slots === null || selected?.kind !== "tuple" || selected.elements.length !== slots.length
        || slots.some((type, index) => selected.elements[index]?.kind !== "required" || selected.elements[index]?.type !== type)) return false;
    } else if (slots !== null) return false;
    for (let slot = 0; slot < (slots?.length ?? 1); slot += 1, effective += 1) {
      const mapping = mappings[effective];
      if (mapping?.kind !== "argument" && mapping?.kind !== "reference-argument" && mapping?.kind !== "converted-argument" && mapping?.kind !== "sum-argument"
        || mapping.parameter !== effective || mapping.argument !== authored || mapping.component !== (slots === null ? null : slot)) return false;
    }
  }
  for (; effective < mappings.length; effective += 1)
    if (mappings[effective]?.kind === "argument" || mappings[effective]?.kind === "reference-argument"
      || mappings[effective]?.kind === "converted-argument" || mappings[effective]?.kind === "sum-argument") return false;
  return true;
}

type DecisionWork =
  | { readonly kind: "embedding"; readonly value: EmbeddingDecision }
  | { readonly kind: "application"; readonly value: ApplicationDecision;
      readonly arguments: readonly ApplicationArgument[] | null; readonly operandCount: number | null; readonly applied: SigId }
  | { readonly kind: "operation"; readonly value: OperationDecision }
  | { readonly kind: "proof"; readonly value: EmbeddingProof };

interface SolutionContext {
  readonly input: InferVerificationInput;
  readonly inventory: Inventory;
  readonly endpoints: Map<DefId, ReadonlySet<string>>;
  readonly overloads: Map<DefId, boolean>;
  readonly bodies: ReadonlyMap<BodyId, BodyTyping>;
  readonly finalizedType: (type: TyId) => TyId | undefined;
  readonly callAt: (occurrence: NodeRef) => CallConstraint | null;
}

function sameNode(left: NodeRef | null, right: NodeRef | null): boolean {
  return left === null ? right === null : right !== null && nodeKey(left) === nodeKey(right);
}

function deferredReferences(context: SolutionContext, record: DeferredDecision, constraint: OwnedConstraint | undefined,
  site: InferSite, output: Violation<InferRule, InferSite>[]): void {
  if (constraint === undefined) return;
  const { input, inventory, endpoints, overloads } = context;
  const value = constraint.value;
  const invocation = record.invocation;
  const ruleContext = invocation.input.context;
  if (!sameNode(ruleContext.occurrence, value.occurrence))
    emit(output, "deferred-invocation", site, "occurrence");
  let matches = false;
  switch (invocation.rule) {
    case "embed": matches = value.kind === "flow" && invocation.input.role === value.role; break;
    case "domain-fit": matches = value.kind === "flow" || value.kind === "eq"; break;
    case "memory-equivalent": matches = value.kind === "eq"; break;
    case "member": matches = value.kind === "member" && invocation.input.access === value.access &&
      printDocument({ kind: "MemberKey", value: invocation.input.key }) === printDocument({ kind: "MemberKey", value: value.key }) &&
      invocation.input.origins.length === value.origins.length && invocation.input.origins.every((origin, index) => {
        const original = value.origins[index];
        return original !== undefined && printDocument({ kind: "MemberOrigin", value: origin }) === printDocument({ kind: "MemberOrigin", value: original });
      }); break;
    case "index": matches = value.kind === "index" && invocation.input.access === value.access && invocation.input.result === value.result; break;
    case "construct-literal": matches = value.kind === "construct-literal" && invocation.input.construction === value.construction &&
      invocation.input.result.component.kind === "body" &&
      sameNode(invocation.input.result.component.value, value.occurrence) &&
      (invocation.input.destination === null) === (value.destination === null) && invocation.input.parts.length === value.parts.length &&
      invocation.input.parts.every((part, index) => {
        const original = value.parts[index];
        return original !== undefined && part.kind === original.kind && sameNode(part.occurrence, original.occurrence) &&
          (part.kind !== "property" || original.kind === "property" &&
            printDocument({ kind: "MemberKey", value: part.key }) === printDocument({ kind: "MemberKey", value: original.key }));
      }); break;
    case "candidate": {
      const candidateInput = invocation.input;
      matches = candidateInput.candidates.every(candidate => ordinal(candidate.ordinal) &&
        candidate.advertised.declaration === candidate.declaration &&
        selectedEndpointRoleFaults(overloadedDeclaration(input, candidate.declaration, overloads), candidate.advertised, candidate.api) === 0 &&
        actualEndpoint(input, candidate.advertised, endpoints, candidate.declaration) &&
        (candidate.api.declaration === candidate.declaration ? actualEndpoint(input, candidate.api, endpoints)
          : executableFamilyMatch(input, candidate.advertised, candidate.api)));
      if (candidateInput.kind === "accessor-get" || candidateInput.kind === "accessor-set") break;
      if (value.kind !== "call" && value.kind !== "construct") {
        matches = false;
        break;
      }
      const application = value.application;
      const candidates = inventory.candidates.get(candidateKey(constraint.set.body, application.candidates));
      const { receiver } = application;
      const actualReceiver = candidateInput.receiver;
      const receiverMatches = receiver === null ? actualReceiver === null : actualReceiver?.component.kind === "body"
        && sameNode(actualReceiver.component.value, receiver.occurrence) && actualReceiver.type === context.finalizedType(receiver.type);
      matches = matches && candidateInput.kind === value.kind && receiverMatches &&
        candidateInput.typeArguments.length === application.typeArguments.length &&
        candidateInput.arguments.length === application.arguments.length && candidateInput.arguments.every((argument, index) => {
          const original = application.arguments[index];
          return original !== undefined && argument.kind === original.kind && sameNode(argument.occurrence, original.occurrence) &&
            (original.tuple === null ? argument.tuple === null : argument.tuple !== null && argument.tuple.length === original.tuple.length);
        }) && candidates !== undefined && candidateInput.candidates.length === candidates.candidates.length &&
        candidateInput.candidates.every((candidate, index) => {
          const original = candidates.candidates[index];
          return original !== undefined && candidate.ordinal === original.ordinal && candidate.declaration === original.declaration &&
            original.endpoints.kind === "available" &&
            callableEndpointKey(candidate.advertised) === callableEndpointKey(original.endpoints.value.advertised) &&
            callableEndpointKey(candidate.api) === callableEndpointKey(original.endpoints.value.api) &&
            candidate.advertisedSignature === original.endpoints.value.advertisedSignature &&
            candidate.apiSignature === original.endpoints.value.apiSignature;
        });
      if (matches && candidateInput.candidates.length === 1) {
        const applied = candidateInput.candidates[0]?.advertisedSignature;
        if (applied === undefined || input.types.signatures[applied]?.result !== record.result)
          emit(output, "deferred-invocation", site, "result");
      }
      break;
    }
    case "authored-candidate": {
      const deferred = invocation.input;
      const authored = value.kind === "call" ? input.authoredCallOffersOf(value.occurrence, value.application.candidates) : null;
      const owner = input.declarationOf(deferred.implementation)?.family;
      matches = value.kind === "call" && value.application.receiver === null && value.application.typeArguments.length === 0
        && deferred.callee.type === context.finalizedType(value.application.callee) && record.result === context.finalizedType(value.application.result)
        && authored !== null && authored.declarations.length > 1 && owner?.kind === "implementation"
        && owner.family.implementation === deferred.implementation && owner.family.headers.length === authored.declarations.length
        && authored.declarations.every((offer, position) => owner.family.headers[position] === offer.declaration
          && input.types.signatures[offer.signature]?.declaration === offer.declaration
          && input.types.signatures[offer.signature]?.result === record.result)
        && deferred.arguments.length === value.application.arguments.length
        && deferred.arguments.every((argument, position) => {
          const original = value.application.arguments[position];
          return original?.kind === "value" && argument.kind === "value" && argument.tuple === null
            && sameNode(original.occurrence, argument.occurrence) && argument.value.type === context.finalizedType(original.type)
            && argument.value.component.kind === "body" && sameNode(original.occurrence, argument.value.component.value);
        });
      break;
    }
    case "overload-result": {
      const { selection } = invocation.input;
      const { advertised, api, completion } = selection;
      const advertisedSignature = input.types.signatures[advertised.signature];
      const physicalSignature = input.types.signatures[completion.signature];
      const authored = value.kind === "call" ? input.authoredCallOffersOf(value.occurrence, value.application.candidates) : null;
      const candidate = ordinal(selection.candidate) ? authored?.declarations[selection.candidate] : undefined;
      matches = value.kind === "call" && value.application.receiver === null && value.application.typeArguments.length === 0
        && record.result === context.finalizedType(value.application.result) && advertisedSignature?.kind === "call"
        && advertisedSignature.result === record.result && physicalSignature?.kind === "call"
        && physicalSignature.declaration === api.declaration && physicalSignature.result === completion.completion
        && completion.completion !== record.result && completion.yielded === null && completion.sent === null && selection.activation === null
        && api.body !== null && candidate?.declaration === advertised.declaration && candidate.signature === advertised.signature
        && actualEndpoint(input, advertised, endpoints) && actualEndpoint(input, api, endpoints)
        && executableFamilyMatch(input, advertised, api);
      if (matches && value.kind === "call")
        parameterReferences(context, selection.parameters, api, physicalSignature, site, value.application.arguments, value.application.arguments.length, output);
      break;
    }
    case "operator": matches = value.kind === "op" && invocation.input.operator === value.operator &&
      invocation.input.operands.length === value.operands.length && sameNode(invocation.input.permissionScope, value.permissionScope); break;
    case "literal-fit": matches = value.kind === "literal" &&
      printDocument({ kind: "LiteralValue", value: invocation.input.literal }) === printDocument({ kind: "LiteralValue", value: value.value }); break;
    case "protocol": matches = value.kind === "protocol" && invocation.input.kind === value.protocol && invocation.input.asynchronous === value.asynchronous &&
      (invocation.input.subject === null) === (value.subject === null) && invocation.input.operands.length === value.operands.length; break;
    case "refinement": matches = value.kind === "refine"; break;
    case "closure": matches = value.kind === "closure" && invocation.input.captures.length === value.captures.length &&
      invocation.input.captures.every((capture, index) => {
        const original = value.captures[index];
        return original !== undefined && capture.local.body === original.local.body && Object.is(capture.local.local, original.local.local) &&
          capture.reassignable === original.reassignable && sameSource(capture.incoming, original.incoming);
      }); break;
    case "library": case "core": {
      matches = true;
      if (invocation.rule === "core" && (value.kind === "call" || value.kind === "construct"))
        matches = sameNode(invocation.input.permissionScope, value.application.permissionScope);
      break;
    }
  }
  if (!matches) emit(output, "deferred-invocation", site, "input");
}

function decisionRecords(context: SolutionContext, record: SolvedConstraint, constraint: OwnedConstraint | undefined,
  output: Violation<InferRule, InferSite>[]): void {
  const { input, inventory, endpoints } = context;
  const decision = record.decision;
  const site: InferSite = { kind: "constraint", constraint: record.constraint };
  const pending: DecisionWork[] = [];
  switch (decision.kind) {
    case "flow": case "literal": {
      const { embedding } = decision;
      if (embedding.kind === "conversion" && embedding.conversion === "numeric") {
        const actual = constraint?.value;
        const from = actual?.kind === "flow" ? context.finalizedType(actual.from) : undefined;
        const to = actual?.kind === "flow" ? context.finalizedType(actual.to) : undefined;
        const flow = nativeIntegerFlowOf(from === undefined ? undefined : input.types.terms[from],
          to === undefined ? undefined : input.types.terms[to], input.selectedNativeFacts, () => null);
        if (flow.kind === "resource-stop" || !integerEmbeddingMatches(flow, embedding.check)
          || embedding.proof.steps[embedding.proof.conclusion]?.rule !== "numeric")
          emit(output, "operation-types", site, "numeric");
      }
      if (embedding.kind === "conversion" && embedding.conversion === "integer-to-float") {
        const actual = constraint?.value;
        const from = actual?.kind === "flow" ? context.finalizedType(actual.from) : undefined;
        const to = actual?.kind === "flow" ? context.finalizedType(actual.to) : undefined;
        if (embedding.check.kind !== "none" || embedding.proof.steps[embedding.proof.conclusion]?.rule !== embedding.conversion
          || from === undefined || to === undefined
          || nativeIntegerFloatingFlowOf(input.types.terms[from], input.types.terms[to], input.selectedNativeFacts, () => null).kind !== "fits")
          emit(output, "operation-types", site, "integer-to-float");
      }
      if (embedding.kind === "conversion" && embedding.conversion === "optional-integer-literal") {
        const actual = constraint?.value;
        const from = actual?.kind === "flow" ? context.finalizedType(actual.from) : undefined;
        const to = actual?.kind === "flow" ? context.finalizedType(actual.to) : undefined;
        if (from === undefined || to === undefined || embedding.check.kind !== "none"
          || embedding.proof.steps[embedding.proof.conclusion]?.rule !== embedding.conversion
          || nativeOptionalIntegerLiteralFitOf(input.types, from, to, input.selectedNativeFacts, type => input.types.terms[type], () => true).kind !== "compatible")
          emit(output, "operation-types", site, "optional-integer-literal");
      }
      if (embedding.kind === "native-sum") {
        const actual = constraint?.value;
        const { from, to, alternative, fit } = embedding.injection;
        if (decision.kind !== "flow" || actual?.kind !== "flow" || actual.role !== "return"
          || input.selectedNativeFacts.nonOptionalSumConstruction !== "native-value"
          || context.finalizedType(actual.from) !== from || context.finalizedType(actual.to) !== to || from === to
          || !nativeSumHasArm(input.types, to, alternative)
          || (fit === "identity" ? from !== alternative : from === alternative || input.types.terms[from]?.kind !== "literal"))
          emit(output, "operation-types", site, "native-sum-return");
      }
      pending.push({ kind: "embedding", value: embedding });
      break;
    }
    case "call":
      {
        const arguments_ = constraint?.value.kind === "call"
          ? constraint.value.application.arguments : null;
        let applied = decision.application.api.signature;
        if (constraint?.value.kind === "call") {
          for (const [position, argument] of constraint.value.application.arguments.entries()) {
            const closure = argument.closure;
            if (closure === null) continue;
            const callee = context.finalizedType(constraint.value.application.callee);
            const calleeTerm = callee === undefined ? null : input.types.terms[callee];
            const method = calleeTerm?.kind === "callable" && calleeTerm.calls.length === 1 ? calleeTerm.calls[0] : undefined;
            const formal = method === undefined ? undefined : input.types.signatures[method]?.parameters[position];
            const expected = formal === undefined ? undefined : input.types.terms[formal.type];
            const callback = expected?.kind === "callable" && expected.calls.length === 1 ? expected.calls[0] : undefined;
            const parameters = callback === undefined ? undefined : input.types.signatures[callback]?.parameters;
            const child = context.bodies.get(closure.body);
            const authored = child === undefined ? undefined : input.types.signatures[child.signature];
            let previous = -1;
            for (const slot of closure.formals) {
              const type = context.finalizedType(slot.type);
              const held = authored?.parameters[slot.position];
              if (slot.position <= previous || !ordinal(slot.position) || slot.local.body !== closure.body || parameters === undefined
                || type === undefined || parameters[slot.position]?.type !== type || held?.type !== type || held.declaration !== slot.declaration.owner)
                emit(output, "endpoint-agreement", site, "contextual-formal");
              previous = slot.position;
            }
          }
          const authored = decision.application.advertised.role === "advertised"
            ? input.authoredCallOffersOf(constraint.value.occurrence, constraint.value.application.candidates) : null;
          if (authored !== null && authored.declarations.length > 1 && ordinal(decision.application.candidate)) {
            const offer = authored.declarations[decision.application.candidate];
            if (offer === undefined || offer.declaration !== decision.application.advertised.declaration ||
              offer.signature !== decision.application.advertised.signature)
              emit(output, "endpoint-agreement", site, "authored-offer");
          } else {
            const list = inventory.candidates.get(candidateKey(constraint.set.body, constraint.value.application.candidates));
            const candidate = ordinal(decision.application.candidate) && list !== undefined
              ? inventory.originalCandidates.get(list)?.get(decision.application.candidate) : undefined;
            if (candidate === undefined || candidate === null) emit(output, "candidate-reference", site, "candidate");
            else if (candidate.declaration !== decision.application.advertised.declaration)
              emit(output, "endpoint-agreement", site, "candidate");
            else if (candidate.endpoints.kind !== "available"
              || callableEndpointKey(candidate.endpoints.value.advertised) !== callableEndpointKey(decision.application.advertised)
              || callableEndpointKey(candidate.endpoints.value.api) !== callableEndpointKey(decision.application.api))
              emit(output, "endpoint-agreement", site, "candidate");
            else {
              applied = candidate.endpoints.value.apiSignature;
              const ready = input.nativeMethodOf(constraint.value.occurrence);
              if (ready !== null) {
                const request = ready.request;
                const actual = nativeMethodBindings(context, constraint.value, ready);
                if (actual === null || request?.definition !== decision.application.api.declaration
                  || request.endpoint !== decision.application.api.role || request.ordinal !== 0
                  || bindingVectorKey(actual) !== bindingVectorKey(decision.application.bindings)
                  || bindingVectorKey(actual) !== bindingVectorKey(decision.application.implementationBindings))
                  emit(output, "endpoint-agreement", site, "native-method");
                else applied = ready.signature.id;
              }
            }
          }
        }
        pending.push({ kind: "application", value: decision.application, arguments: arguments_, operandCount: arguments_?.length ?? null, applied });
      }
      if (decision.operation?.kind === "decided") pending.push({ kind: "operation", value: decision.operation.decision });
      else if (decision.operation?.kind === "deferred") deferredReferences(context, decision.operation.deferred, constraint, site, output);
      break;
    case "construct":
      if (constraint?.value.kind === "construct") constructorReferences(context, decision.construction, constraint.value, site, output);
      break;
    case "iteration":
      if (constraint?.value.kind === "protocol") iterationReferences(input, constraint.value, decision.iteration, site, endpoints, output);
      break;
    case "op": case "construct-literal": case "protocol": pending.push({ kind: "operation", value: decision.operation }); break;
    case "member": {
      memberReferences(input, decision.member, site, endpoints, output);
      const location = decision.member.location;
      const member = constraint?.value.kind === "member" ? constraint.value : null;
      if (location.kind === "method") {
        const call = member?.access === "call" && location.call.body === member.occurrence.body
          ? context.callAt(location.call) : null;
        const list = call === null ? undefined : inventory.candidates.get(candidateKey(call.occurrence.body, call.application.candidates));
        const candidate = list?.candidates.length === 1 ? list.candidates[0] : undefined;
        const selected = decision.member;
        const native = call === null ? null : input.nativeMethodOf(call.occurrence);
        const bindings = native === null || call === null ? null : nativeMethodBindings(context, call, native);
        const lexical = selected.bindings;
        const actualBindings = native === null
          ? candidate?.bindings.kind === "available" && (candidate.bindings.value === lexical
            || bindingVectorKey(candidate.bindings.value) === bindingVectorKey(lexical))
          : bindings !== null && native.request?.definition === selected.primary
            && lexical.methodBindings.length === bindings.methodBindings.length
            && lexical.methodBindings.every((binding, position) => binding.kind === "rigid"
              && bindings.methodBindings[position]?.parameter === binding.parameter)
            && bindingVectorKey({ ...lexical, methodBindings: bindings.methodBindings }) === bindingVectorKey(bindings);
        if (member === null || call === null || call.occurrence.node === member.occurrence.node
          || call.application.receiver?.type !== member.receiver || call.application.callee !== member.result
          || selected.primary === null || selected.primary !== candidate?.declaration
          || selected.selectedDeclarations.length !== 1 || selected.selectedDeclarations[0] !== selected.primary
          || selected.read === null || context.finalizedType(member.result) !== selected.read
          || input.types.terms[selected.read]?.kind !== "callable" || selected.write !== null || decision.refinement !== null
          || !actualBindings)
          emit(output, "access-location", site, "method designator");
      } else if (member?.access === "call") emit(output, "access-location", site, "method designator");
      const receiver = member === null ? undefined : context.finalizedType(member.receiver);
      const carrier = receiver === undefined ? undefined : input.types.terms[receiver];
      const source = member !== null && carrier?.kind === "declared" && carrier.facet === "value"
        ? input.readyStaticField(member.occurrence) : null;
      if (location.kind === "static" ? source === null || source.carrier !== receiver
        || source.field.owner !== location.field.owner || source.field.node !== location.field.node
        || source.qualifier !== location.qualifier || decision.member.primary !== source.field.owner : source !== null)
        emit(output, "access-location", site, "static-field");
      const refinement = decision.refinement;
      if (refinement !== null) {
        const term = input.types.terms[refinement.source];
        const domain = term === undefined ? null : optionalValueDomainOf(term, type => input.types.terms[type] ?? null);
        const qualified = domain?.kind !== "optional-value" && constraint?.value.kind === "member"
          ? input.readySourceField(constraint.value.occurrence) : null;
        const reference = qualified?.presence?.storage === refinement.source && qualified.field === decision.member.primary
          && qualified.presence.present === refinement.result && refinement.failure === input.selectedNativeFacts.absentAccessFailure;
        if (constraint?.value.kind !== "member" || constraint.value.access !== "read" || location.kind === "accessor"
          || decision.member.read !== refinement.source || !reference && (domain?.kind !== "optional-value" || domain.present !== refinement.result))
          emit(output, "operation-types", site, "refinement");
        pending.push({ kind: "proof", value: refinement.proof });
      }
      break;
    }
    case "refine": if (decision.refinement.kind === "narrowed") pending.push({ kind: "proof", value: decision.refinement.proof }); break;
    case "discharge":
      if (constraint?.value.kind === "discharge" &&
        (decision.proof.checkerDiagnostic !== constraint.value.checkerDiagnostic ||
          decision.proof.obligations.length !== constraint.value.obligations.length))
        emit(output, "proof-reference", site, "obligations");
      for (const [index, obligation] of decision.proof.obligations.entries())
        if (obligation.ordinal !== index || Object.is(obligation.ordinal, -0))
          emit(output, "proof-reference", site, "ordinal");
      for (const obligation of decision.proof.obligations) pending.push({ kind: "proof", value: obligation.evidence });
      break;
    case "closure":
      if (decision.closure.execution.kind !== "pure" && decision.closure.execution.kind !== "invocation") emit(output, "operation-types", site, "execution");
      if (constraint?.value.kind === "closure") {
        const captures = constraint.value.captures;
        const rows = decision.closure.captures;
        if (rows.length !== captures.length || rows.some((row, index) => {
          const captured = captures[index];
          return captured === undefined || row.local.body !== captured.local.body || !Object.is(row.local.local, captured.local.local);
        })) emit(output, "closure-capture-total", site, "captures");
        else if (rows.some((row, index) => {
          const captured = captures[index];
          return row.capture === "captured-value" && captured !== undefined && requiresLocation(captured.reassignable, captured.incoming);
        })) emit(output, "closure-capture-binding", site, "captures");
      }
      break;
    case "deferred": deferredReferences(context, decision.deferred, constraint, site, output); break;
  }
  for (let task = pending.pop(); task !== undefined; task = pending.pop()) {
    if (task.kind === "proof") proofReferences(task.value, record.constraint, output);
    else if (task.kind === "embedding") {
      if (task.value.kind === "conversion" || task.value.kind === "native-sum") pending.push({ kind: "proof", value: task.value.proof });
    } else if (task.kind === "application") mappingReferences(context, task.value, site, task.arguments, task.operandCount, output, task.applied);
    else {
      const operation = task.value.operation;
      const nativeArray = operation.kind === "exact-array-construction";
      if (nativeArray !== (task.value.execution.kind === "array-initialization")
        || nativeArray && constraint?.value.kind !== "construct-literal") emit(output, "operation-types", site, "execution");
      const directYield = operation.kind === "protocol" && operation.protocol === "yield" && operation.steps.length === 0;
      const awaitRoute = intrinsicAwaitRouteOf(task.value);
      const intrinsicAwait = awaitRoute !== null;
      if ((directYield || intrinsicAwait) !== (task.value.execution.kind === "suspension"))
        emit(output, "operation-types", site, "execution");
      if (directYield) {
        const original = constraint?.value;
        const body = context.bodies.get(record.constraint.body);
        const thrown = input.types.terms[operation.thrown];
        if (original?.kind !== "protocol" || original.protocol !== "yield" || original.asynchronous !== operation.asynchronous
          || operation.asynchronous || body === undefined
          || body.yielded !== operation.value || operation.yielded !== operation.value || operation.completion !== body.completion
          || operation.sent === null || operation.sent !== body.sent || task.value.result !== operation.sent
          || original.result !== operation.sent || thrown?.kind !== "intrinsic" || thrown.intrinsic !== "unknown"
          || original.operands.length !== 0 || task.value.operands.length !== (original.subject === null ? 0 : 1)
          || original.subject !== null && (original.subject !== operation.value || original.subject !== task.value.operands[0]))
          emit(output, "protocol-channels", site, "yield");
      }
      if (constraint?.value.kind === "protocol" && constraint.value.protocol === "await") {
        const original = constraint.value;
        const node = input.checkedAwaitOf(original.occurrence);
        const checked = node?.tsonic.protocol;
        const source = checked?.kind === "available" && checked.value.kind === "await" ? checked.value : null;
        const subject = original.subject === null ? undefined : context.finalizedType(original.subject);
        const projected = source?.route.kind === "native-promise" && subject !== undefined
          ? checkedPromiseCompletionOf(source.route, subject, input.types, () => null) : null;
        const completion = source?.route.kind === "immediate" ? subject : projected?.kind === "complete" ? projected.value : null;
        const thrown = operation.kind === "protocol" ? input.types.terms[operation.thrown] : null;
        if (!intrinsicAwait || node?.id !== original.occurrence.node || node.expression.id !== source?.subject || !original.asynchronous
          || original.operands.length !== 0 || subject === undefined || completion == null
          || awaitRoute !== source?.route.kind || task.value.operands[0] !== subject || task.value.result !== completion
          || context.finalizedType(original.result) !== completion
          || thrown?.kind !== "intrinsic" || thrown.intrinsic !== "unknown") emit(output, "protocol-channels", site, "await");
      }
      if (operation.kind === "conversion") pending.push({ kind: "embedding", value: operation.embedding });
      if (operation.kind === "exact-array-construction") {
        for (const part of operation.parts) if (part.kind === "element") pending.push({ kind: "embedding", value: part.embedding });
      }
      if (operation.kind === "object-construction" || operation.kind === "array-construction") {
        const original = constraint?.value.kind === "construct-literal" ? constraint.value : null;
        if (original !== null && (original.parts.length !== operation.parts.length ||
          operation.kind !== `${original.construction}-construction`)) emit(output, "construction-part-total", site, "parts");
        const expected = original?.construction === "array" ? original.destination ?? original.result : null;
        const tuple = expected === null ? null : input.types.terms[expected];
        if (tuple?.kind === "tuple" && (task.value.result !== expected || task.value.execution.kind !== "pure"
          || tuple.elements.length !== operation.parts.length || task.value.operands.length !== operation.parts.length))
          emit(output, "construction-part-total", site, "parts");
        for (const [index, part] of operation.parts.entries()) {
          const source = original?.parts[index];
          if (part.part !== index || Object.is(part.part, -0) || source !== undefined &&
            (part.source.body !== source.occurrence.body || part.source.node !== source.occurrence.node))
            emit(output, "construction-part-total", site, "parts");
          if (tuple?.kind === "tuple" && original !== null) {
            const element = tuple.elements[index];
            const { root, path } = part.destination;
            if (source?.kind !== "element" || element?.kind !== "required" || task.value.operands[index] !== element.type
              || part.member !== null || part.embedding.kind === "refused" || root.kind !== "body"
              || root.value.body !== original.occurrence.body || root.value.node !== original.occurrence.node || path.length !== 1
              || path[0]?.kind !== "tuple-element" || !Object.is(path[0].index, index))
              emit(output, "construction-part-total", site, "parts");
          }
          if (part.member !== null) memberReferences(input, part.member, site, endpoints, output);
          pending.push({ kind: "embedding", value: part.embedding });
        }
      }
      if (operation.kind === "protocol") {
        const original = constraint?.value.kind === "protocol" ? constraint.value : null;
        if (original !== null && (operation.protocol !== original.protocol || operation.asynchronous !== original.asynchronous))
          emit(output, "protocol-channels", site, "protocol");
        for (const step of operation.steps) {
          if (step.operation.kind === "call") {
            if (step.result !== step.operation.application.result) emit(output, "protocol-channels", site, "result");
            pending.push({ kind: "application", value: step.operation.application, arguments: null, operandCount: step.operands.length,
              applied: step.operation.application.api.signature });
          }
          if (step.role === "completion" && step.result !== operation.completion)
            emit(output, "protocol-channels", site, "completion");
          if (step.role === "value" && step.result !== operation.value)
            emit(output, "protocol-channels", site, "value");
        }
      }
    }
  }
}

// A selected operation's operand and result types are the constraint's, with each type that is an open variable of the
// group read as that variable's final value. A compound constraint type is not compared here: it may hold an open variable
// below its top, and this verifier has no substitution.
function operationTypes(input: InferVerificationInput, finals: ReadonlyMap<number, TypeEvidence>, constraint: OperatorConstraint,
  operation: OperationDecision, site: InferSite, output: Violation<InferRule, InferSite>[]): void {
  const floating = operation.operation;
  if (floating.kind === "string-operator" && floating.operator === "+") {
    const text = nativeStringConcatenationOf(input.types, operation.operands, type => input.types.terms[type], () => true);
    if (constraint.operator !== "+" || text !== operation.result || operation.execution.kind !== "invocation" || operation.execution.writesStorage
      || operation.execution.failure !== (input.selectedNativeFacts.allocationFailure === "abort" ? "abort" : "unwind"))
      emit(output, "operation-types", site, "string-concatenation");
  }
  const ordered = constraint.operator === "<" || constraint.operator === "<=" || constraint.operator === ">" || constraint.operator === ">=";
  if (floating.kind === "mixed-integer-comparison" || floating.kind === "native-operator" && ordered) {
    const [first, second] = operation.operands;
    const term = (type: TyId) => input.types.terms[type];
    const left = first !== undefined && ordinal(first) && first < input.types.terms.length ? nativeCarrierOf(input.types, first, term) : null;
    const right = first === second ? left : second !== undefined && ordinal(second) && second < input.types.terms.length ? nativeCarrierOf(input.types, second, term) : null;
    const pair = floating.kind === "mixed-integer-comparison" && left !== null && right !== null
      ? nativeMixedIntegerOrderOf(left, right, input.selectedNativeFacts, () => true) : null;
    const matches = floating.kind === "mixed-integer-comparison" ? pair?.kind === "selected" && pair.left === floating.left && pair.right === floating.right
      : (isNativeIntegerPrimitive(floating.carrier) || isNativeBinaryFloatPrimitive(floating.carrier))
        && left?.kind === "primitive" && right?.kind === "primitive" && left.primitive === floating.carrier && right.primitive === floating.carrier;
    const result = term(operation.result);
    if (constraint.operator !== floating.operator || operation.operands.length !== 2 || operation.execution.kind !== "pure"
      || result?.kind !== "primitive" || result.primitive !== "bool" || !matches) emit(output, "operation-types", site, "native-comparison");
  } else if (floating.kind === "floating-arithmetic") {
    const [first, second] = operation.operands;
    const term = (type: TyId) => input.types.terms[type];
    const selected = first === undefined || second === undefined
      || !ordinal(first) || first >= input.types.terms.length || !ordinal(second) || second >= input.types.terms.length ? null : nativeFloatingOperandsOf(
      nativeCarrierOf(input.types, first, term), nativeCarrierOf(input.types, second, term), floating.operator,
      input.selectedNativeFacts, () => null);
    if (constraint.operator !== floating.operator || operation.operands.length !== 2 || operation.execution.kind !== "pure"
      || selected?.kind !== "complete" || selected.type !== operation.result || selected.carrier !== floating.carrier
      || selected.widening !== floating.widening) emit(output, "operation-types", site, "floating-arithmetic");
  } else if (floating.kind === "native-operator" && operation.operands.length === 2 && isNativeBinaryFloatPrimitive(floating.carrier)
    && (floating.operator === "+" || floating.operator === "-" || floating.operator === "*")) {
    emit(output, "operation-types", site, "floating-arithmetic");
  }
  const classTest = constraint.operator === "instanceof";
  if (classTest) {
    const selected = operation.operation;
    const qualifier = constraint.operands[1];
    const captured = qualifier === undefined ? undefined : input.types.terms[qualifier];
    const applied = captured?.kind === "open" && captured.group === input.group.id ? finals.get(captured.variable)?.type : qualifier;
    const type = applied === undefined ? undefined : input.types.terms[applied];
    const result = input.types.terms[operation.result];
    if (selected.kind !== "class-test" || constraint.operands.length !== 2 || constraint.permissionScope !== null
      || selected.qualifier.body !== constraint.occurrence.body || selected.qualifier.node === constraint.occurrence.node
      || type?.kind !== "declared" || type.facet !== "value" || type.definition !== selected.target.owner
      || !input.nodeExists({ kind: "body", value: selected.qualifier }) || !input.nodeExists({ kind: "item", value: selected.target })
      || operation.execution.kind !== "pure" || result?.kind !== "primitive" || result.primitive !== "bool")
      emit(output, "operation-types", site, "class-test");
  } else if (operation.operation.kind === "class-test") emit(output, "operation-types", site, "class-test");
  if (constraint.operator === "array-extent") {
    const selected = operation.operation;
    const receiver = operation.operands[0];
    const native = receiver === undefined ? undefined : input.types.terms[receiver];
    const result = input.types.terms[operation.result];
    if (selected.kind !== "array-extent" || selected.declaration.owner !== constraint.declaration.owner
      || selected.declaration.node !== constraint.declaration.node
      || !input.nodeExists({ kind: "item", value: constraint.declaration })
      || operation.operands.length !== 1 || operation.execution.kind !== "pure"
      || (native?.kind !== "array" && native?.kind !== "fixed-array") || result?.kind !== "primitive"
      || result.primitive !== nativeArrayExtentOf(input.selectedNativeFacts.arrayExtents, native.kind)
      || selected.holding !== nativeCarrierHoldingOf(input.selectedNativeFacts.carrierHolding, native.kind))
      emit(output, "operation-types", site, "array-extent");
  } else if (operation.operation.kind === "array-extent") {
    emit(output, "operation-types", site, "array-extent");
  }
  if (constraint.operator === "string-extent") {
    const selected = operation.operation;
    const receiver = operation.operands[0];
    const native = receiver === undefined ? undefined : input.types.terms[receiver];
    const result = input.types.terms[operation.result];
    const extent = input.selectedNativeFacts.stringExtent;
    if (selected.kind !== "string-extent" || selected.declaration.owner !== constraint.declaration.owner
      || selected.declaration.node !== constraint.declaration.node
      || !input.nodeExists({ kind: "item", value: constraint.declaration })
      || operation.operands.length !== 1 || operation.execution.kind !== "pure"
      || native?.kind !== "string" && (native?.kind !== "literal" || native.value.kind !== "string")
      || extent === null || result?.kind !== "primitive" || result.primitive !== extent.result)
      emit(output, "operation-types", site, "string-extent");
  } else if (operation.operation.kind === "string-extent") emit(output, "operation-types", site, "string-extent");
  const expected = (type: TyId): TyId | null => {
    const term = input.types.terms[type];
    if (term === undefined) return null;
    switch (term.kind) {
      case "open": return term.group === input.group.id ? finals.get(term.variable)?.type ?? null : type;
      case "primitive": case "string": case "intrinsic": case "enum": case "param": case "merged-parameter":
      case "self": case "error": return type;
      case "array": case "fixed-array": return constraint.operator === "array-extent" ? type : null;
      default: return null;
    }
  };
  const agrees = (stated: TyId, constrained: TyId): boolean => {
    const selected = expected(constrained);
    return selected === null || stated === selected;
  };
  if (operation.operands.length !== (classTest ? 1 : constraint.operands.length) || operation.operands.some((type, index) => {
    const constrained = constraint.operands[index];
    return constrained === undefined || !agrees(type, constrained);
  }) || !agrees(operation.result, constraint.result)) emit(output, "operation-types", site, "operation");
}

function constructionTypes(input: InferVerificationInput, finals: ReadonlyMap<number, TypeEvidence>, constraint: LiteralConstructionConstraint,
  decision: OperationDecision, site: InferSite, output: Violation<InferRule, InferSite>[]): void {
  const checked = input.types.terms[constraint.result];
  const operation = decision.operation;
  if (operation.kind !== "exact-array-construction") {
    if (constraint.inferredResult !== null || checked?.kind === "array" || decision.execution.kind === "array-initialization")
      emit(output, "operation-types", site, "construction");
    return;
  }
  const final = (type: TyId): TyId | undefined => {
    const term = input.types.terms[type];
    return term?.kind === "open" && term.group === input.group.id ? finals.get(term.variable)?.type : type;
  };
  const result = input.types.terms[decision.result];
  const expected = constraint.destination ?? (constraint.inferredResult === null ? undefined : final(constraint.inferredResult));
  const native = input.selectedNativeFacts;
  const policy = native.arrayConstruction;
  if (constraint.construction !== "array" || checked?.kind !== "array" || result?.kind !== "array"
    || decision.result !== expected || decision.execution.kind !== "array-initialization"
    || constraint.destination === null && result.readonly !== checked.readonly
    || policy?.kind !== "exact-length" || policy.rangeCopy !== "contiguous" || policy.extentFailure !== operation.extentFailure
    || operation.extent !== nativeArrayExtentOf(native.arrayExtents, "array")
    || operation.holding !== nativeCarrierHoldingOf(native.carrierHolding, "array")
    || operation.allocationFailure !== (native.allocationFailure === "abort" ? "abort" : "unwind")
    || operation.parts.length !== constraint.parts.length || decision.operands.length !== operation.parts.length) {
    emit(output, "operation-types", site, "construction");
    return;
  }
  let spread = false;
  for (const [index, part] of operation.parts.entries()) {
    const original = constraint.parts[index];
    const selected = decision.operands[index];
    if (original?.kind !== part.kind || nodeKey(original.occurrence) !== nodeKey(part.source) || selected === undefined) {
      emit(output, "construction-part-total", site, "parts");
      continue;
    }
    const source = final(original.type);
    if (part.kind === "spread") {
      const range = input.types.terms[selected];
      if (spread || source !== selected || range?.kind !== "array" || range.element !== result.element)
        emit(output, "construction-part-total", site, "parts");
      spread = true;
    } else if (part.component !== null || selected !== result.element || source === undefined || part.embedding.kind === "refused"
      || part.embedding.kind === "identity" && source !== selected)
      emit(output, "construction-part-total", site, "parts");
  }
}

function decisionMatches(input: InferVerificationInput, decision: ConstraintDecision, constraint: OwnedConstraint): boolean {
  if (constraint.value.kind === "op" && (constraint.value.operator === "conditional" || constraint.value.operator === "coalesce"))
    return decision.kind === "selection" || decision.kind === "error";
  if (constraint.value.kind === "protocol" && constraint.value.protocol === "iterate" && !constraint.value.asynchronous) {
    if (decision.kind === "iteration") return true;
    const checked = input.checkedIterationOf(constraint.value.occurrence);
    if (checked?.mechanism.kind === "synchronous-iterator-protocol" && checked.mechanism.execution.kind === "selected")
      return decision.kind === "error";
  }
  return decision.kind === "error" || decision.kind === "deferred" || decision.kind === constraint.value.kind;
}

function indexTypes(input: InferVerificationInput, finals: ReadonlyMap<number, TypeEvidence>, constraint: IndexConstraint,
  selected: IndexDecision, site: InferSite, output: Violation<InferRule, InferSite>[]): void {
  const expected = (type: TyId): TyId | null => {
    const term = input.types.terms[type];
    if (term === undefined) return null;
    return term.kind === "open" ? term.group === input.group.id ? finals.get(term.variable)?.type ?? null : null : type;
  };
  if (expected(constraint.receiver) !== selected.receiver || expected(constraint.key) !== selected.key) {
    emit(output, "operation-types", site, "index");
    return;
  }
  const receiver = input.types.terms[selected.receiver];
  const key = input.types.terms[selected.key];
  const { access } = constraint;
  const result = expected(constraint.result);
  const holding = nativeCarrierHoldingOf(input.selectedNativeFacts.carrierHolding, selected.carrier);
  if ((receiver?.kind !== "array" && receiver?.kind !== "fixed-array") || receiver.kind !== selected.carrier
    || holding === null || selected.holding !== holding
    || key?.kind !== "primitive" || !isNativeIntegerPrimitive(key.primitive)
    || receiver.element !== result || (receiver.kind === "array" && receiver.readonly && access !== "read")
    || selected.read !== (access === "write" ? null : result) || selected.write !== (access === "read" ? null : result)
    || selected.writeCheck !== (access === "read" ? null : input.selectedNativeFacts.destinationCheck)
    || selected.failure !== (receiver.kind === "array" ? input.selectedNativeFacts.arrayIndexFailure : input.selectedNativeFacts.fixedArrayIndexFailure))
    emit(output, "operation-types", site, "index");
}

export function verifySolution(input: InferVerificationInput, inventory: Inventory,
  output: Violation<InferRule, InferSite>[]): void {
  const solution = input.solution;
  if (solution === null) return;
  const groupSite: InferSite = { kind: "group", group: input.group.id };
  const endpoints = new Map<DefId, ReadonlySet<string>>();
  const bodies = new Map<BodyId, BodyTyping>();
  for (const body of solution.bodies) if (!bodies.has(body.body)) bodies.set(body.body, body);
  if (solution.group !== input.group.id) emit(output, "group-ownership", groupSite, "solution");
  const published = new Set<number>();
  const finals = new Map<number, TypeEvidence>();
  let previousVariable: number | null = null;
  for (const variable of solution.variables) {
    if (!finals.has(variable.variable)) finals.set(variable.variable, variable.value);
    const site: InferSite = { kind: "variable", group: input.group.id, variable: variable.variable };
    if (published.has(variable.variable)) emit(output, "one-publication-per-variable", site, "variables");
    published.add(variable.variable);
    if (!ordinal(variable.variable) || !inventory.variables.has(variable.variable)) emit(output, "solution-total", site, "variables");
    if (previousVariable !== null && compareNumber(variable.variable, previousVariable) <= 0)
      emit(output, "solution-order", site, "variables");
    previousVariable = variable.variable;
  }
  for (const variable of inventory.variables.keys()) if (!published.has(variable))
    emit(output, "solution-total", { kind: "variable", group: input.group.id, variable }, "variables");
  const finalizedType = (type: TyId): TyId | undefined => {
    const term = input.types.terms[type];
    return term?.kind === "open" ? term.group === input.group.id ? finals.get(term.variable)?.type : undefined : type;
  };
  const matchesLiteralDemand = (constraint: EqualityConstraint, required: TyId): boolean => {
    const source = finalizedType(constraint.left);
    if (constraint.sourceView === "direct") return source === required;
    if (source === undefined || source === required) return false;
    const selected = input.types.terms[required];
    if (selected?.kind !== "primitive" || selected.primitive !== "float64" && !isNativeIntegerPrimitive(selected.primitive))
      return false;
    const result = nativeCoalescingResultOf(source, required, type => input.types.terms[type]);
    return result.kind === "selected" && result.disposition === "dynamic";
  };
  let calls: Map<BodyId, ReadonlyMap<NodeId, CallConstraint | null>> | null = null;
  const callAt = (occurrence: NodeRef): CallConstraint | null => {
    calls ??= new Map();
    let index = calls.get(occurrence.body);
    if (index === undefined) {
      const rows = new Map<NodeId, CallConstraint | null>();
      for (const candidate of inventory.sets.get(occurrence.body)?.constraints ?? []) {
        if (candidate.kind !== "call" || candidate.occurrence.body !== occurrence.body) continue;
        const node = candidate.occurrence.node;
        rows.set(node, rows.has(node) ? null : candidate);
      }
      index = rows;
      calls.set(occurrence.body, index);
    }
    return index.get(occurrence.node) ?? null;
  };
  const context: SolutionContext = { input, inventory, endpoints, overloads: new Map(), bodies, finalizedType, callAt };
  const solved = new Set<string>();
  let previous: SolvedConstraint | null = null;
  for (const record of solution.constraints) {
    const site: InferSite = { kind: "constraint", constraint: record.constraint };
    const key = constraintKey(record.constraint);
    const target = inventory.constraints.get(key);
    if (target === undefined || !ordinal(record.constraint.index)) emit(output, "constraint-reference", site, "constraint");
    else if (!decisionMatches(input, record.decision, target)) emit(output, "decision-kind", site, "decision");
    if (solved.has(key) || previous !== null && (compareText(previous.constraint.body, record.constraint.body) ||
      compareNumber(previous.constraint.index, record.constraint.index)) >= 0) emit(output, "solution-order", site, "constraints");
    solved.add(key); previous = record;
    decisionRecords(context, record, target, output);
    if (target?.value.kind === "eq" && record.decision.kind === "eq") {
      const destination = input.types.terms[target.value.right];
      if (destination?.kind === "open" && destination.group === input.group.id && inventory.variables.get(destination.variable)?.kind === "literal") {
        const final = finals.get(destination.variable)?.type;
        const source = finalizedType(target.value.left);
        const outcome = source === undefined || final === undefined || target.value.sourceView !== "optional-present" ? null
          : nativeCoalescingResultOf(source, final, type => input.types.terms[type]);
        if (final === undefined || (outcome?.kind === "selected" && outcome.disposition !== "dynamic"
          ? record.decision.equivalent : !record.decision.equivalent || !matchesLiteralDemand(target.value, final)))
          emit(output, "operation-types", site, "storage carrier equality");
      }
    }
    if (target !== undefined && target.value.kind === "op" && record.decision.kind === "op") operationTypes(input, finals, target.value, record.decision.operation, site, output);
    if (target?.value.kind === "op" && target.value.operator === "conditional" && record.decision.kind === "selection") {
      const [guard, yes, no] = target.value.operands.map(finalizedType);
      const control = guard === undefined ? undefined : input.types.terms[guard];
      if (target.value.operands.length !== 3
        || !(control?.kind === "primitive" && control.primitive === "bool" || control?.kind === "literal" && control.value.kind === "boolean")
        || record.decision.result !== yes || yes !== no || finalizedType(target.value.result) !== yes)
        emit(output, "operation-types", site, "conditional");
    }
    if (target?.value.kind === "op" && target.value.operator === "coalesce" && record.decision.kind === "selection") {
      const [left, right] = target.value.operands.map(finalizedType);
      const selected = left === undefined || right === undefined ? null
        : nativeCoalescingResultOf(left, right, type => input.types.terms[type]);
      if (target.value.operands.length !== 2 || selected?.kind !== "selected" || selected.result !== record.decision.result
        || finalizedType(target.value.result) !== record.decision.result)
        emit(output, "operation-types", site, "coalesce");
    }
    if (target !== undefined && target.value.kind === "construct-literal" && record.decision.kind === "construct-literal")
      constructionTypes(input, finals, target.value, record.decision.operation, site, output);
    if (target?.value.kind === "index" && record.decision.kind === "index") indexTypes(input, finals, target.value, record.decision.index, site, output);
    if (target?.value.kind === "member" && record.decision.kind === "member" && record.decision.refinement !== null) {
      const type = target.value.result;
      const result = input.types.terms[type];
      const finalized = result?.kind === "open" && result.group === input.group.id ? finals.get(result.variable)?.type : type;
      if (finalized !== record.decision.refinement.result) emit(output, "operation-types", site, "result");
    }
    if (target?.value.kind === "default" && target.value.rule === "literal-native-default" && target.value.type === null
      && record.decision.kind === "default" && record.decision.type !== finals.get(target.value.variable)?.type)
      emit(output, "decision-kind", site, "decision");
    if (target?.value.kind === "default" && target.value.rule === "signature-producers" && target.value.type !== null) {
      const variable = inventory.variables.get(target.value.variable);
      const term = input.types.terms[target.value.type];
      if (variable?.kind !== "signature" || variable.signature.part.kind !== "return"
        || nodeKey(variable.occurrence) !== nodeKey(target.value.occurrence)
        || term?.kind !== "intrinsic" || term.intrinsic !== "void" || record.decision.kind !== "default"
        || record.decision.type !== target.value.type || record.decision.type !== finals.get(variable.id)?.type)
        emit(output, "decision-kind", site, "decision");
    }
  }
  for (const [key, value] of inventory.constraints) if (!solved.has(key))
    emit(output, "solution-total", { kind: "constraint", constraint: value.reference }, "constraints");
  let previousCheck: typeof solution.checks[number] | null = null;
  for (const [index, check] of solution.checks.entries()) {
    const site: InferSite = { kind: "check", index };
    const contribution = inventory.contributions.get(contributionKey(check.contribution));
    if (!ordinal(check.variable) || !ordinal(check.bound.variable) || check.bound.variable !== check.variable ||
      contributionKey(check.bound.contribution) !== contributionKey(check.contribution) ||
      contribution === undefined || !contribution.bounds.has(check.variable) || !published.has(check.variable) ||
      check.outcome.kind === "satisfied" && check.outcome.embedding.kind === "refused")
      emit(output, "check-recorded", site, "bound");
    if (contribution !== undefined && check.outcome.kind === "satisfied"
      && (check.outcome.embedding.kind === "conversion" || check.outcome.embedding.kind === "native-sum"))
      proofReferences(check.outcome.embedding.proof, contribution.value.constraint, output);
    if (contribution?.value.key.role.kind === "equality" && inventory.variables.get(check.variable)?.kind === "literal") {
      const target = inventory.constraints.get(constraintKey(contribution.value.constraint))?.value;
      const destination = target?.kind === "eq" ? input.types.terms[target.right] : undefined;
      if (target?.kind !== "eq" || destination?.kind !== "open" || destination.group !== input.group.id || destination.variable !== check.variable
        || check.bound.kind !== "demand" || !matchesLiteralDemand(target, check.bound.value.type)
        || check.bound.value.type !== finalizedType(target.right) || contribution.value.key.role.direction !== "left-to-right")
        emit(output, "check-recorded", site, "storage carrier");
    }
    if (previousCheck !== null && (compareNumber(previousCheck.variable, check.variable) ||
      compareContribution(previousCheck.contribution, check.contribution)) >= 0) emit(output, "solution-order", site, "checks");
    previousCheck = check;
  }
  // Every bound of every contribution has its recorded check; a satisfied check of a flow's bound states the flow's solved
  // embedding.
  const checked = new Map<string, typeof solution.checks[number]>();
  for (const check of solution.checks) checked.set(encodeKey([check.variable, contributionKey(check.contribution)]), check);
  const decisions = new Map<string, SolvedConstraint>();
  for (const record of solution.constraints) decisions.set(constraintKey(record.constraint), record);
  for (const [key, contribution] of inventory.contributions) for (const variable of contribution.bounds) {
    const check = checked.get(encodeKey([variable, key]));
    if (check === undefined) {
      emit(output, "check-recorded", { kind: "contribution", key: contribution.value.key }, "checks");
      continue;
    }
    const record = decisions.get(constraintKey(contribution.value.constraint));
    if (record !== undefined && record.decision.kind === "flow" && check.outcome.kind === "satisfied" &&
      printDocument({ kind: "SolvedConstraint", value: record }) !==
        printDocument({ kind: "SolvedConstraint", value: { constraint: record.constraint, decision: { kind: "flow", embedding: check.outcome.embedding } } }))
      emit(output, "flow-check-agreement", { kind: "constraint", constraint: record.constraint }, "embedding");
  }
  const bodyIds = new Set<string>();
  let previousBody: string | null = null;
  for (const body of solution.bodies) {
    const site: InferSite = { kind: "body", body: body.body };
    if (bodyIds.has(body.body) || previousBody !== null && compareText(previousBody, body.body) >= 0)
      emit(output, "solution-order", site, "bodies");
    if (!inventory.sets.has(body.body)) emit(output, "body-completion-endpoints", site, "body");
    const captures = new Map<BodyId, Set<number>>();
    for (const row of body.captures) {
      let locals = captures.get(row.local.body);
      if (locals === undefined) { locals = new Set(); captures.set(row.local.body, locals); }
      if (!ordinal(row.local.local) || row.local.body === body.body || locals.has(row.local.local) || !input.localExists(row.local))
        emit(output, "closure-capture-total", site, "captures");
      locals.add(row.local.local);
    }
    const signature = ordinal(body.signature) ? input.types.signatures[body.signature] : undefined;
    if (signature === undefined) emit(output, "body-completion-endpoints", site, "signature");
    else {
      if (input.placedSignatureOf(body.body) !== body.signature) emit(output, "body-completion-endpoints", site, "signature");
      if (signature.kind === "construct") {
        const completion = input.types.terms[body.completion];
        if (completion?.kind !== "intrinsic" || completion.intrinsic !== "void")
          emit(output, "body-completion-endpoints", site, "constructor-completion");
      }
      if (signature.declaration !== null) {
        const declaration = input.declarationOf(signature.declaration);
        if (declaration === null || declaration.parameterCount !== null
          && !actualBodyEndpoint(input, signature.declaration, body.body, declaration.endpoints))
          emit(output, "body-completion-endpoints", site, "endpoint");
      }
    }
    bodyIds.add(body.body); previousBody = body.body;
  }
  for (const body of input.group.bodies) if (!bodyIds.has(body))
    emit(output, "body-completion-endpoints", { kind: "body", body }, "body");
}

type BindingTask = { readonly site: InferSite } & (
  | { readonly kind: "vector"; readonly value: BindingVector; readonly definition: DefId | null }
  | { readonly kind: "evidence"; readonly value: TypeEvidence }
  | { readonly kind: "decision"; readonly value: ConstraintDecision }
  | { readonly kind: "member"; readonly value: MemberDecision }
  | { readonly kind: "application"; readonly value: ApplicationDecision }
  | { readonly kind: "operation"; readonly value: OperationDecision }
  | { readonly kind: "deferred"; readonly value: DeferredDecision }
);

export function visitBindings(input: InferenceBindingInput,
  visit: (vector: BindingVector, site: InferSite, definition: DefId | null) => void,
  visitEvidence: (value: TypeEvidence, site: InferSite) => void): void {
  const roots: BindingTask[] = [];
  for (const set of input.constraints) {
    const bodySite: InferSite = { kind: "body", body: set.body };
    for (const list of set.candidates) for (const candidate of list.candidates) {
      if (candidate.bindings.kind === "available") roots.push({ kind: "vector", value: candidate.bindings.value,
        definition: candidate.declaration, site: bodySite });
    }
    for (const evidence of set.evidence) roots.push({ kind: "evidence", value: evidence.value, site: bodySite });
    for (const [index, constraint] of set.constraints.entries()) {
      if (constraint.kind === "flow" || constraint.kind === "member" || constraint.kind === "index" || constraint.kind === "protocol" ||
        constraint.kind === "closure")
        roots.push({ kind: "vector", value: constraint.bindings, definition: null,
          site: { kind: "constraint", constraint: { body: set.body, index } } });
    }
  }
  const solution = input.solution;
  if (solution !== null) {
    for (const variable of solution.variables) roots.push({ kind: "evidence", value: variable.value,
      site: { kind: "variable", group: input.group.id, variable: variable.variable } });
    for (const constraint of solution.constraints) roots.push({ kind: "decision", value: constraint.decision,
      site: { kind: "constraint", constraint: constraint.constraint } });
    for (const [index, check] of solution.checks.entries()) roots.push({ kind: "evidence", value: check.bound.value,
      site: { kind: "check", index } });
  }
  const pending: BindingTask[] = [];
  const push = (tasks: readonly BindingTask[]) => {
    for (const task of [...tasks].reverse()) pending.push(task);
  };
  push(roots);
  for (let selected = pending.pop(); selected !== undefined; selected = pending.pop()) {
    const task = selected;
    const children: BindingTask[] = [];
    const evidence = (value: TypeEvidence | null) => {
      if (value !== null) children.push({ kind: "evidence", value, site: task.site });
    };
    const vector = (value: BindingVector, definition: DefId | null = null) => {
      children.push({ kind: "vector", value, definition, site: task.site });
    };
    if (task.kind === "vector") visit(task.value, task.site, task.definition);
    else if (task.kind === "evidence") {
      visitEvidence(task.value, task.site);
      if (task.value.sum !== null) vector(task.value.sum.bindings);
    } else if (task.kind === "member") vector(task.value.bindings, task.value.primary);
    else if (task.kind === "application") {
      vector(task.value.bindings, task.value.advertised.declaration);
      vector(task.value.implementationBindings, task.value.api.declaration);
    } else if (task.kind === "decision") {
      const value = task.value;
      if (value.kind === "member") children.push({ kind: "member", value: value.member, site: task.site });
      else if (value.kind === "construct") vector(value.construction.target.bindings, value.construction.target.owner.owner);
      else if (value.kind === "iteration") {
        const { acquire, next, close } = value.iteration;
        vector(acquire.bindings, acquire.endpoint.declaration);
        vector(next.bindings, next.endpoint.declaration);
        if (close !== null) vector(close.call.bindings, close.call.endpoint.declaration);
      }
      else if (value.kind === "call") {
        children.push({ kind: "application", value: value.application, site: task.site });
        if (value.operation?.kind === "decided") children.push({ kind: "operation", value: value.operation.decision, site: task.site });
        else if (value.operation?.kind === "deferred") children.push({ kind: "deferred", value: value.operation.deferred, site: task.site });
      } else if (value.kind === "op" || value.kind === "construct-literal" || value.kind === "protocol")
        children.push({ kind: "operation", value: value.operation, site: task.site });
      else if (value.kind === "deferred") children.push({ kind: "deferred", value: value.deferred, site: task.site });
    } else if (task.kind === "operation") {
      const operation = task.value.operation;
      if (operation.kind === "library" || operation.kind === "core") vector(operation.bindings, operation.declaration);
      else if (operation.kind === "object-construction" || operation.kind === "array-construction") {
        for (const part of operation.parts) if (part.member !== null) children.push({ kind: "member", value: part.member, site: task.site });
      } else if (operation.kind === "protocol") {
        for (const step of operation.steps) {
          if (step.operation.kind === "core") vector(step.operation.bindings, step.operation.declaration);
          else if (step.operation.kind === "call") children.push({ kind: "application", value: step.operation.application, site: task.site });
        }
      }
    } else {
      const invocation = task.value.invocation;
      vector(invocation.input.context.bindings);
      switch (invocation.rule) {
        case "embed": evidence(invocation.input.from); evidence(invocation.input.to); break;
        case "domain-fit": evidence(invocation.input.value); evidence(invocation.input.domain); break;
        case "memory-equivalent": evidence(invocation.input.left); evidence(invocation.input.right); break;
        case "member": evidence(invocation.input.receiver); break;
        case "index": evidence(invocation.input.receiver); evidence(invocation.input.key); break;
        case "construct-literal":
          for (const part of invocation.input.parts) evidence(part.value);
          evidence(invocation.input.destination); evidence(invocation.input.result); break;
        case "candidate":
          evidence(invocation.input.callee); evidence(invocation.input.receiver);
          for (const value of invocation.input.typeArguments) evidence(value);
          for (const argument of invocation.input.arguments) {
            evidence(argument.value);
            if (argument.tuple !== null) for (const value of argument.tuple) evidence(value);
          }
          for (const endpoint of invocation.input.candidates) vector(endpoint.bindings, endpoint.declaration);
          break;
        case "authored-candidate":
          evidence(invocation.input.callee);
          for (const argument of invocation.input.arguments) evidence(argument.value);
          break;
        case "overload-result": {
          const { selection } = invocation.input;
          vector(selection.bindings, selection.advertised.declaration);
          vector(selection.implementationBindings, selection.api.declaration);
          break;
        }
        case "operator": for (const operand of invocation.input.operands) evidence(operand); break;
        case "literal-fit": evidence(invocation.input.destination); break;
        case "protocol":
          evidence(invocation.input.subject);
          for (const operand of invocation.input.operands) evidence(operand);
          evidence(invocation.input.completion); evidence(invocation.input.yielded);
          evidence(invocation.input.sent); evidence(invocation.input.thrown); break;
        case "refinement": evidence(invocation.input.source); evidence(invocation.input.checked); break;
        case "library":
          evidence(invocation.input.receiver);
          for (const argument of invocation.input.arguments) evidence(argument);
          evidence(invocation.input.result); break;
        case "core":
          for (const operand of invocation.input.operands) evidence(operand);
          evidence(invocation.input.result); break;
        case "closure":
          evidence(invocation.input.callable);
          for (const capture of invocation.input.captures) evidence(capture.value);
          break;
      }
    }
    push(children);
  }
}
