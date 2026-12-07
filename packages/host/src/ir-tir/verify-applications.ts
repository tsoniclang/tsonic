import type { BodyId, NodeId, NodeRef, SigId, TyId } from "../ids/contract.js";
import { encodeKey } from "../ids/index.js";
import type { CallExpression, HirApplication, HirAuthoredOffers, HirCallableEndpoint, HirCandidate, HirNode, HirProtocolFact, NewExpression } from "../ir-hir/contract.js";
import { callableEndpointKey, isCallableFamilyPair, nativeMethodArgumentsOf, selectedEndpointRoleFaults } from "../ir-hir/index.js";
import type { AppliedAccessorArm, ApplicationDecision, AuthoredCandidateInput, InferenceDeclaration, InferenceNativeFacts, MemberDecision, OverloadResultInput, ParameterMapping } from "../ir-infer/contract.js";
import type { MemberInventory, MemberInventoryEntry, MemberKey, MemberOrigin, MemberTypeAccess, Signature, SignatureParameter, TypeComponent, TypeTable, TypeTransform } from "../ir-types/contract.js";
import { bindingVectorKey, nativeIntegerFloatingFlowOf, nativeIntegerFlowOf, nativeOptionalIntegerLiteralFitOf, nativeSumPayloadOf, projectBindingValues, projectSelectedSignature, sameNativeCallableAbi, verifyDirectNativeSignature, viewTypes } from "../ir-types/index.js";
import { integerArgumentFitOf, isIntegerArgumentFit } from "../ir-infer/index.js";
import type { MemberSelection, ResolvedCallee, TirAccessorApplication, TirApplication, TirArgument, TirBody, TirNode, TirProtocol, TirReadyReadAdmission, TirSemanticVerifierInput, TypedOperation, TypedPhase } from "./contract.js";
import type { TirOccurrenceEmit } from "./verify-occurrences.js";
import type { TupleArrayElementOperation } from "./contract.js";
import { checkedExecutionChannelsOf } from "../ir-hir/index.js";
import { nativeArrayElementFit, nativeArrayPolicy, typedValueOf } from "./verify-occurrences.js";
import { verifyInterfaceView } from "./verify-interface-view.js";

export interface TirDeclarationInventory {
  readonly declaration: InferenceDeclaration;
  readonly endpoints: ReadonlySet<string>;
  readonly overloaded: boolean;
}

function optionalIntegerLiteralFits<Stop extends object>(types: TypeTable, from: TyId, to: TyId, native: InferenceNativeFacts,
  admit: TirReadyReadAdmission<Stop>): boolean | Stop {
  let stopped: Stop | null = null;
  const result = nativeOptionalIntegerLiteralFitOf(types, from, to, native,
    type => types.terms[type],
    (work, records) => (stopped ??= admit({ kind: "native-signature-proof", work, records })) === null);
  return stopped ?? result.kind === "compatible";
}

export function verifyDeferredOverloadResult<Stop extends object>(body: TirBody, node: TirNode, original: HirNode | undefined,
  saved: OverloadResultInput, result: TyId, sources: Pick<ReadonlyMap<NodeId, HirNode>, "get">, input: TirSemanticVerifierInput,
  admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  const first = admit({ kind: "native-signature-proof", work: 9, records: 0 });
  if (first !== null) return first;
  const bad = () => emit("deferred-parameters", node, "a pending overload result requires its exact selected header, implementation and authored argument transport");
  const { context, selection } = saved;
  const occurrence = context.occurrence;
  if (body.bindings.kind !== "parametric" || node.kind !== "CallExpression" || original?.kind !== "CallExpression"
    || occurrence.body !== body.body || occurrence.node !== original.id || original.id !== node.id
    || original.tsonic.application.kind !== "available" || original.tsonic.application.value.kind !== "call") {
    bad();
    return null;
  }
  const owned = original.tsonic.application.value;
  const { advertised, api, completion } = selection;
  const admitted = admit({ kind: "source-declaration", definition: advertised.declaration })
    ?? admit({ kind: "source-declaration", definition: api.declaration })
    ?? admit({ kind: "native-signature-proof", work: 9, records: 0 });
  if (admitted !== null) return admitted;
  const offer = validOrdinal(selection.candidate) ? owned.authoredOffers?.declarations[selection.candidate] : undefined;
  const header = input.types.signatures[advertised.signature];
  const signature = input.types.signatures[completion.signature];
  const declaredHeader = input.declarationOf(advertised.declaration);
  const implementation = input.declarationOf(api.declaration);
  if (owned.receiver !== null || owned.typeArguments.length !== 0 || offer?.declaration !== advertised.declaration
    || offer.signature !== advertised.signature || header?.kind !== "call" || header.result !== result
    || signature?.kind !== "call" || signature.declaration !== api.declaration || signature.result !== completion.completion
    || completion.completion === result || completion.yielded !== null || completion.sent !== null || selection.activation !== null
    || api.body === null || declaredHeader === null || implementation === null
    || !isCallableFamilyPair(advertised, declaredHeader.family, api, implementation.family)
    || !declaredHeader.endpoints.some(endpoint => callableEndpointKey(advertised) === callableEndpointKey(endpoint))
    || !implementation.endpoints.some(endpoint => callableEndpointKey(api) === callableEndpointKey(endpoint))) {
    bad();
    return null;
  }
  const setup = admit({ kind: "native-signature-proof", work: 1, records: 1 });
  if (setup !== null) return setup;
  const argumentTransport: TirArgument[] = [];
  for (let position = 0; position < selection.parameters.length; position += 1) {
    const read = admit({ kind: "native-signature-proof", work: 3, records: 1 });
    if (read !== null) return read;
    const selected = selection.parameters[position];
    const authored = owned.arguments[position];
    if (selected?.kind !== "argument" && selected?.kind !== "converted-argument" && selected?.kind !== "reference-argument"
      && selected?.kind !== "sum-argument" || selected.parameter !== position || selected.component !== null
      || selected.argument !== position || authored?.kind !== "value") {
      bad();
      return null;
    }
    argumentTransport.push({ kind: "provided", parameter: position, expression: authored.expression });
  }
  return verifySelectedArgumentTransport(argumentTransport, selection.parameters, null, node, signature, advertised.signature,
    owned, sources, body, input, admit, emit);
}

export function verifyDeferredAuthoredCall<Stop extends object>(body: TirBody, node: TirNode, original: HirNode | undefined,
  saved: AuthoredCandidateInput, result: TyId, input: TirSemanticVerifierInput,
  admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  const header = admit({ kind: "row" });
  if (header !== null) return header;
  const bad = () => emit("deferred-parameters", node, "an ordered replay needs the actual checked offers, common result and source operands");
  const captured = original?.kind === "CallExpression" ? original.tsonic.application : null;
  const application = captured?.kind === "available" ? captured.value : null;
  const offers = application?.kind === "call" ? application.authoredOffers : null;
  if (body.bindings.kind !== "parametric" || original?.kind !== "CallExpression" || node.kind !== "CallExpression"
    || application === null || application.receiver !== null || application.typeArguments.length !== 0 || offers === null
    || offers.declarations.length < 2 || application.arguments.length !== saved.arguments.length
    || "kind" in node.arguments || node.arguments.nodes.length !== saved.arguments.length
    || saved.callee.component.kind !== "body" || saved.callee.component.value.body !== body.body
    || saved.callee.component.value.node !== original.expression.id || typedValueOf(node.expression)?.convertedType !== saved.callee.type) {
    bad();
    return null;
  }
  const owner = admit({ kind: "source-declaration", definition: saved.implementation });
  if (owner !== null) return owner;
  const family = input.declarationOf(saved.implementation)?.family;
  if (family?.kind !== "implementation" || family.family.implementation !== saved.implementation
    || family.family.headers.length !== offers.declarations.length) {
    bad();
    return null;
  }
  for (let position = 0; position < offers.declarations.length; position += 1) {
    const paid = admit({ kind: "row" });
    if (paid !== null) return paid;
    const offer = offers.declarations[position];
    const signature = offer === undefined ? undefined : input.types.signatures[offer.signature];
    if (offer?.declaration !== family.family.headers[position] || signature?.declaration !== offer?.declaration || signature?.result !== result) {
      bad();
      return null;
    }
  }
  for (let position = 0; position < saved.arguments.length; position += 1) {
    const paid = admit({ kind: "row" });
    if (paid !== null) return paid;
    const argument = saved.arguments[position];
    const source = application.arguments[position];
    const typed = node.arguments.nodes[position];
    if (argument?.kind !== "value" || argument.tuple !== null || source?.kind !== "value"
      || argument.occurrence.body !== body.body || argument.occurrence.node !== source.expression || typed?.id !== source.expression
      || argument.value.component.kind !== "body" || argument.value.component.value.body !== body.body
      || argument.value.component.value.node !== typed.id || typedValueOf(typed)?.convertedType !== argument.value.type) {
      bad();
      return null;
    }
  }
  return null;
}

export const tupleArrayElementOperation: TupleArrayElementOperation = (part, from, to) => {
  if (part.kind !== "element" || part.component === null || part.embedding.kind !== "conversion"
    || part.embedding.check.kind !== "none" || from === to) return null;
  return { permissionScope: null, decision: { kind: "selected", operation: { kind: "conversion", from, to, embedding: part.embedding },
    operands: [from], result: to, execution: { kind: "pure" } } };
};

export interface TirCallDeclarations {
  readonly advertised: TirDeclarationInventory | null;
  readonly api: TirDeclarationInventory | null;
  readonly candidates: readonly HirCandidate[] | null;
  readonly authoredOffers: HirAuthoredOffers | null;
  readonly activated: TirBody | null | undefined;
  readonly verifiedAppliedSignature: SigId | null;
  readonly resultTransport: "direct" | "forwarded" | "refused-forwarding";
}

export const declarationEndpoints = (declaration: InferenceDeclaration): ReadonlySet<string> => {
  const endpoints = new Set<string>();
  for (const endpoint of declaration.endpoints) if (endpoint !== undefined) endpoints.add(callableEndpointKey(endpoint));
  return endpoints;
};

const validOrdinal = (value: number): boolean => Number.isSafeInteger(value) && value >= 0 && !Object.is(value, -0);

export function checkedAppliedSignature(decision: ApplicationDecision, candidate: HirCandidate | undefined): SigId | null {
  return candidate?.ordinal === decision.candidate && candidate.declaration === decision.advertised.declaration
    && callableEndpointKey(decision.advertised) === callableEndpointKey(decision.api) && candidate.appliedSignature.kind === "available"
    ? candidate.appliedSignature.value : null;
}

export function verifyNativeMethodSignature<Stop extends object>(input: TirSemanticVerifierInput, body: TirBody,
  node: CallExpression<TypedPhase>, original: HirNode | undefined, decision: ApplicationDecision, receiver: NodeId, carrier: TyId, candidate: HirCandidate,
  admit: TirReadyReadAdmission<Stop>): SigId | Stop | null {
  const pay = (work: number, records = 0) => admit({ kind: "native-signature-proof", work, records });
  const entered = pay(3);
  if (entered !== null) return entered;
  const checked = original?.kind === "CallExpression" && original.id === node.id ? original.tsonic.application : null;
  const selected = input.types.terms[carrier];
  if (checked?.kind !== "available" || checked.value.kind !== "call" || checked.value.receiver !== receiver
    || checked.value.resolvedSignature.kind !== "available" || candidate.appliedSignature.kind !== "available"
    || candidate.appliedSignature.value !== checked.value.resolvedSignature.value || candidate.bindings.kind !== "available"
    || selected?.kind !== "array" && (selected?.kind !== "declared" || selected.facet !== "instance" || selected.extent !== null)) return null;
  const definition = decision.api.declaration;
  const declarationRead = admit({ kind: "source-declaration", definition }) ?? pay(2 + (selected.kind === "array" ? 0 : selected.definition.length));
  if (declarationRead !== null) return declarationRead;
  const reference = input.declarationSourceOf(definition);
  const declaration = reference?.kind === "item" ? input.nodeOf(reference) : null;
  const scope = input.declarationOf(definition)?.scope;
  if (reference?.kind !== "item" || reference.value.owner !== definition || declaration?.kind !== "MethodDeclaration" && declaration?.kind !== "MethodSignature"
    || declaration.id !== reference.value.node || declaration.tsonic.definition !== definition || scope === undefined
    || (selected.kind === "array" ? declaration.kind !== "MethodSignature" || decision.api.body !== null
      : declaration.kind !== "MethodDeclaration" || declaration.tsonic.parent !== selected.definition)) return null;
  const bound = decision.implementationBindings;
  const erased = candidate.bindings.value;
  const roots = pay(5);
  if (roots !== null) return roots;
  const self = bound.selfBindings.at(-1);
  const checkedSelf = erased.selfBindings.at(-1);
  const count = selected.kind === "array" ? 1 : selected.arguments.length;
  if (bound.classBindings.length !== count || scope.classParameters.length !== count
    || self?.kind !== "bound" || self.owner !== declaration.tsonic.parent || self.type !== carrier
    || checkedSelf?.kind !== "bound" || checkedSelf.owner !== self.owner) return null;
  for (let position = 0; position < count; position += 1) {
    const row = pay(3);
    if (row !== null) return row;
    const binding = bound.classBindings[position];
    if (binding?.kind !== "bound" || binding.type !== (selected.kind === "array" ? selected.element : selected.arguments[position])
      || binding.parameter !== scope.classParameters[position]) return null;
  }
  const projection = input.bindingProjection;
  if (projection === undefined || viewTypes(projection.interner) !== input.types) return null;
  const proofMemory = pay(2, 1);
  if (proofMemory !== null) return proofMemory;
  const signature = decision.completion.signature;
  const read = (work: number, records: number): { readonly kind: "refused"; readonly stop: Stop } | null => {
    const stop = pay(work, records);
    return stop === null ? null : { kind: "refused", stop };
  };
  const limits = (limit: Extract<TypeTransform<never>, { readonly kind: "resource-limit" }>): Stop => {
    const stopped = admit({ kind: "binding-projection-limit", body: body.body, origin: declaration.origin, limit });
    if (stopped === null) throw new TypeError("A selected signature projection limit must retain its actual verification refusal.");
    return stopped;
  };
  const api = input.types.signatures[decision.api.signature];
  if (api === undefined) return null;
  const argumentBindings = nativeMethodArgumentsOf({ at: { body: body.body, node: node.id }, call: checked.value, candidate, original: api, table: input.types,
    checkedLexicalOf: () => {
      const setup = pay(2, 5);
      if (setup !== null) return { kind: "resource-stop", stop: setup };
      const image = projectBindingValues(projection.interner, { types: [], signatures: [api.id], bindings: [] }, erased,
        projection.limits, { work: count => read(count, 0), retain: count => read(0, count) });
      if (image.kind === "refused") return { kind: "resource-stop", stop: image.stop };
      if (image.kind === "resource-limit") return { kind: "resource-stop", stop: limits(image) };
      const signature = image.value.signatures[0];
      return { kind: "complete", value: signature == null ? null : input.types.signatures[signature] ?? null };
    }, operandTypeOf: (position, source) => {
      const authored = node.arguments;
      const operand = "kind" in authored ? undefined : authored.nodes[position];
      return operand?.id === source.node && source.body === body.body ? typedValueOf(operand)?.convertedType ?? null : null;
    } }, pay);
  if (argumentBindings.kind === "resource-stop") return argumentBindings.stop;
  if (argumentBindings.value === null) return null;
  const compare = admit({ kind: "bindings", bindings: bound })
    ?? (decision.bindings === bound ? null : admit({ kind: "bindings", bindings: decision.bindings })) ?? pay(2 + erased.selfBindings.length, 3);
  if (compare !== null) return compare;
  const actual = { ...erased, classBindings: bound.classBindings, methodBindings: argumentBindings.value,
    selfBindings: [...erased.selfBindings.slice(0, -1), self] };
  const actualRead = admit({ kind: "bindings", bindings: actual });
  if (actualRead !== null) return actualRead;
  const key = bindingVectorKey(bound);
  if (bindingVectorKey(actual) !== key || decision.bindings !== bound && bindingVectorKey(decision.bindings) !== key) return null;
  const image = projectSelectedSignature(projection.interner, decision.api.signature, bound, projection.limits,
    { work: count => read(count, 0), retain: count => read(0, count) });
  if (image.kind === "refused") return image.stop;
  if (image.kind === "resource-limit") return limits(image);
  return image.value === signature ? signature : null;
}

export const verifyCallEndpoints = <Stop extends object>(
  decision: ApplicationDecision, node: TirNode, input: TirSemanticVerifierInput, declarations: TirCallDeclarations, admit: TirReadyReadAdmission<Stop>,
  emit: TirOccurrenceEmit,
): Stop | null => {
  const { types } = input;
  const advertisedSignature = types.signatures[decision.advertised.signature];
  const apiSignature = types.signatures[decision.api.signature];
  const activated = declarations.activated;
  const split = decision.advertised.declaration !== decision.api.declaration;
  const offers = split && (declarations.authoredOffers?.declarations.length ?? 0) > 1 ? declarations.authoredOffers : null;
  let offered = false;
  if (offers !== null && validOrdinal(decision.candidate)) {
    const admission = admit({ kind: "row" });
    if (admission !== null) return admission;
    const row = offers.declarations[decision.candidate];
    offered = row?.declaration === decision.advertised.declaration && row.signature === decision.advertised.signature;
  }
  const candidate = offers === null ? declarations.candidates?.[decision.candidate] : undefined;
  let selectedFamily = false;
  if (split) {
    const familyRead = admit({ kind: "row" });
    if (familyRead !== null) return familyRead;
    selectedFamily = isCallableFamilyPair(decision.advertised, declarations.advertised?.declaration.family ?? null,
      decision.api, declarations.api?.declaration.family ?? null);
  }
  const checked = checkedAppliedSignature(decision, candidate);
  let applied = activated !== undefined ? activated?.signature : declarations.verifiedAppliedSignature ?? checked ?? decision.api.signature;
  if (activated === undefined && applied !== decision.completion.signature && checked !== null && apiSignature !== undefined
    && candidate?.bindings.kind === "available" && declarations.api !== null) {
    const source = types.signatures[checked];
    const completed = types.signatures[decision.completion.signature];
    if (source !== undefined && completed !== undefined) {
      const matched = verifyDirectNativeSignature(types, apiSignature, source, completed,
        declarations.api.declaration.scope, candidate.bindings.value,
        (work, records) => admit({ kind: "native-signature-proof", work, records }));
      if (typeof matched !== "boolean") return matched;
      if (matched) applied = completed.id;
    }
  }
  const appliedSignature = applied === undefined ? undefined : types.signatures[applied];
  let valid = declarations.advertised !== null && declarations.api !== null &&
    declarations.advertised.endpoints.has(callableEndpointKey(decision.advertised)) &&
    declarations.api.endpoints.has(callableEndpointKey(decision.api)) &&
    (split ? selectedFamily : declarations.advertised.endpoints.has(callableEndpointKey(decision.api))) &&
    selectedEndpointRoleFaults(declarations.advertised.overloaded, decision.advertised, decision.api) === 0 &&
    advertisedSignature !== undefined && apiSignature !== undefined;
  if (offers !== null) valid = valid && offered;
  else if (declarations.candidates !== null) {
    valid = valid && Number.isSafeInteger(decision.candidate) && decision.candidate >= 0 && !Object.is(decision.candidate, -0) &&
      candidate !== undefined && candidate.ordinal === decision.candidate && candidate.declaration === decision.advertised.declaration;
  }
  if (advertisedSignature?.declaration !== null && advertisedSignature?.declaration !== decision.advertised.declaration) valid = false;
  if (apiSignature?.declaration !== null && apiSignature?.declaration !== decision.api.declaration) valid = false;
  if (split && (advertisedSignature === undefined || apiSignature === undefined
    || (declarations.resultTransport === "direct" ? advertisedSignature.result !== apiSignature.result : declarations.resultTransport === "refused-forwarding")
    || decision.result !== advertisedSignature.result
    || candidate !== undefined && (candidate.appliedSignature.kind !== "available" || candidate.appliedSignature.value !== advertisedSignature.id)))
    valid = false;
  if (!split && declarations.resultTransport !== "direct") valid = false;
  if (!valid) emit("call-endpoints", node, "selected callable endpoints do not belong to their actual declarations and candidate");
  const completion = decision.completion;
  if (activated !== undefined && activated !== null) {
    const mode = admit({ kind: "native-signature-proof", work: 3, records: 0 });
    if (mode !== null) return mode;
    const policy = activated.asynchronous || activated.generator ? input.selectedNativeFacts.handleActivation : null;
    if (completion.signature !== activated.signature || completion.completion !== activated.completion
      || completion.yielded !== activated.yielded || completion.sent !== activated.sent
      || decision.activation !== policy || appliedSignature === undefined || appliedSignature.declaration !== decision.api.declaration
      || !split && decision.result !== appliedSignature.result)
      emit("completion-endpoint", node, "selected completion does not retain the actual activated body's signature and channels");
  } else if (activated === undefined) {
    let exact = completion.signature === applied && appliedSignature !== undefined && (applied === decision.api.signature
      || appliedSignature.declaration === decision.api.declaration);
    const body = decision.api.body;
    if (body === null) exact = exact && decision.activation === null && appliedSignature !== undefined
      && completion.completion === appliedSignature.result && completion.yielded === null && completion.sent === null;
    else if (exact && appliedSignature !== undefined) {
      const pay = (work: number, records: number) => admit({ kind: "native-signature-proof", work, records });
      const charge = pay(3 + body.length, 0);
      if (charge !== null) return charge;
      const checked = input.checkedBodyOf(body, admit);
      if (checked.kind === "resource-stop") return checked.stop;
      const source = checked.value;
      if (source === null || source.body !== body || source.owner !== decision.api.declaration) exact = false;
      else if (source.suspension === null) exact = decision.activation === null && completion.completion === appliedSignature.result
        && completion.yielded === null && completion.sent === null;
      else {
        const channels = checkedExecutionChannelsOf(source.suspension, decision.api.signature, appliedSignature, types, pay);
        if (channels.kind === "resource-stop") return channels.stop;
        exact = channels.kind === "complete" && decision.activation === input.selectedNativeFacts.handleActivation
          && channels.value.completion === completion.completion && channels.value.yielded === completion.yielded
          && channels.value.sent === completion.sent;
      }
    }
    if (!exact) emit("completion-endpoint", node, "selected completion does not retain its actual API signature");
  }
  if (appliedSignature !== undefined) verifyDecisionFormals(decision, node, appliedSignature, emit);
  return null;
};

const verifyDecisionFormals = (decision: ApplicationDecision, node: TirNode, signature: Signature, emit: TirOccurrenceEmit): void => {
  let total = decision.parameters.length === signature.parameters.length;
  let order = true;
  let passing = true;
  let omission = true;
  for (let position = 0; position < Math.max(decision.parameters.length, signature.parameters.length); position++) {
    const mapping = decision.parameters[position];
    const parameter = signature.parameters[position];
    if (mapping === undefined || parameter === undefined) { total = false; continue; }
    if (!Object.is(mapping.parameter, position)) order = false;
    if ((mapping.kind === "argument" || mapping.kind === "reference-argument" || mapping.kind === "converted-argument" || mapping.kind === "sum-argument")
      && (!validOrdinal(mapping.argument) || mapping.component !== null && !validOrdinal(mapping.component))) order = false;
    if (mapping.kind === "rest" || mapping.kind === "array-rest") {
      let previous = -1;
      for (const argument of mapping.arguments) {
        if (!validOrdinal(argument) || argument <= previous) order = false;
        previous = argument;
      }
    }
    if ((mapping.kind === "argument" || mapping.kind === "reference-argument" || mapping.kind === "converted-argument" || mapping.kind === "sum-argument" || mapping.kind === "rest" || mapping.kind === "array-rest")
      && mapping.passing !== parameter.passing) passing = false;
    if (mapping.kind === "default" && (parameter.kind !== "default" || !parameter.acceptsOmission || mapping.initializer !== parameter.initializer) ||
      mapping.kind === "omitted" && (!parameter.acceptsOmission || parameter.kind === "default" || parameter.kind === "rest" || mapping.type !== parameter.type) ||
      (mapping.kind === "rest" || mapping.kind === "array-rest") && parameter.kind !== "rest") omission = false;
  }
  if (!total) emit("argument-total", node, "application dispositions are not total over the real API formals and receiver");
  if (!order) emit("argument-parameter-order", node, "argument and mapping parameters do not retain formal order");
  if (!passing) emit("argument-passing", node, "argument mapping does not retain the formal passing mode");
  if (!omission) emit("omission-valid", node, "omission does not match the selected capability, default initializer or rest formal");
};

const omissionMatches = (argument: TirArgument, formal: SignatureParameter): boolean => {
  if (argument.kind !== "omitted") return true;
  if (argument.value.kind === "absence") return formal.acceptsOmission && formal.kind !== "default" && formal.kind !== "rest";
  if (argument.value.kind === "empty-rest") return formal.kind === "rest";
  return formal.acceptsOmission && formal.kind === "default" && formal.initializer !== null && argument.value.instance.body === formal.initializer;
};

export const verifyArgumentTransport = <Stop extends object>(
  application: TirApplication, node: TirNode, signature: Signature, original: HirApplication | null,
  sourceNodes: Pick<ReadonlyMap<NodeId, HirNode>, "get">, body: TirBody, input: TirSemanticVerifierInput,
  admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit,
): Stop | null => {
  const choice = application.callee.decision;
  const advertised = choice.advertised.declaration === choice.api.declaration ? null : choice.advertised.signature;
  return verifySelectedArgumentTransport(application.arguments, choice.parameters,
    "kind" in application ? application.kind === "virtual" ? application.callee.receiver : null : application.receiver?.node ?? null,
    node, signature, advertised, original, sourceNodes, body, input, admit, emit);
};

export function verifySelectedArgumentTransport<Stop extends object>(
  arguments_: readonly TirArgument[], parameters: readonly ParameterMapping[], receiver: NodeId | null,
  node: TirNode, signature: Signature, advertised: SigId | null, original: HirApplication | null,
  sourceNodes: Pick<ReadonlyMap<NodeId, HirNode>, "get">, body: TirBody, input: TirSemanticVerifierInput,
  admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit,
): Stop | null {
  const { types, selectedNativeFacts: native } = input;
  let total = arguments_.length === signature.parameters.length;
  let parameterOrder = true;
  let passing = true;
  let omissions = true;
  let scalarConversions = true;
  let authoredOrder = original === null || receiver === original.receiver;
  let emptySpreads = true;
  const retainedSpreads = new Set<number>();
  const maximumComponent = new Map<number, number>();
  const restArguments = new Set<number>();
  const sourcePositions = new Map<NodeId, number>();
  let spread = false;
  if (original !== null) for (let position = 0; position < original.arguments.length; position++) {
    const argument = original.arguments[position];
    if (argument !== undefined) {
      sourcePositions.set(argument.expression, position);
      spread ||= argument.kind === "spread";
    }
  }
  const mappings = new Map<number, ParameterMapping>();
  let previousArgument = -1;
  let previousComponent = -1;
  for (const [position, mapping] of parameters.entries()) {
    if (!Object.is(mapping.parameter, position) || mappings.has(mapping.parameter)) parameterOrder = false;
    mappings.set(mapping.parameter, mapping);
  }
  if (mappings.size !== signature.parameters.length) total = false;
  for (let position = 0; position < Math.max(arguments_.length, signature.parameters.length); position++) {
    const argument = arguments_[position];
    const formal = signature.parameters[position];
    const mapping = mappings.get(position);
    if (argument === undefined || formal === undefined || mapping === undefined) { total = false; continue; }
    if (!Object.is(argument.parameter, position)) parameterOrder = false;
    if (!omissionMatches(argument, formal)) omissions = false;
    if ((mapping.kind === "argument" || mapping.kind === "reference-argument" || mapping.kind === "converted-argument" || mapping.kind === "sum-argument" || mapping.kind === "rest" || mapping.kind === "array-rest")
      && mapping.passing !== formal.passing) passing = false;
    if (argument.kind === "provided") {
      if (mapping.kind !== "argument" && mapping.kind !== "reference-argument" && mapping.kind !== "converted-argument" && mapping.kind !== "sum-argument") total = false;
      else {
        const ordinal = mapping.component;
        if (!validOrdinal(mapping.argument) || ordinal !== null && !validOrdinal(ordinal) ||
          mapping.argument < previousArgument || mapping.argument === previousArgument &&
          (ordinal === null || ordinal <= previousComponent)) authoredOrder = false;
        previousArgument = mapping.argument;
        previousComponent = ordinal ?? -1;
        const captured = sourceNodes.get(argument.expression)?.tsonic;
        if (captured !== undefined && captured !== null && "core" in captured &&
          captured.core.argumentPassing.kind === "available" && captured.core.argumentPassing.value?.role === "argument" &&
          captured.core.argumentPassing.value.mode !== mapping.passing) passing = false;
        if (mapping.kind === "sum-argument") {
          const paid = admit({ kind: "native-signature-proof", work: 6, records: 0 });
          if (paid !== null) return paid;
          const { from, to, alternative, fit } = mapping.injection;
          const source = (node.kind === "CallExpression" || node.kind === "NewExpression") && node.arguments !== null
            && !("kind" in node.arguments) ? node.arguments.nodes[mapping.argument] : undefined;
          const captured = original?.arguments[mapping.argument];
          const advertisedFormal = advertised === null ? null : types.signatures[advertised]?.parameters[position];
          let actual: TyId | undefined;
          if (source?.id === argument.expression && captured?.expression === argument.expression && to === formal.type
            && advertisedFormal !== undefined) {
            if (ordinal === null && source.kind !== "SpreadElement" && captured.kind === "value") actual = typedValueOf(source)?.convertedType;
            else if (ordinal !== null && source.kind === "SpreadElement" && captured.kind === "spread") {
              const slotRead = admit({ kind: "row" });
              if (slotRead !== null) return slotRead;
              const actualTuple = typedValueOf(source.expression)?.convertedType;
              const tuple = actualTuple === undefined ? undefined : types.terms[actualTuple];
              const item = tuple?.kind === "tuple" ? tuple.elements[ordinal] : undefined;
              if (item?.kind === "required") actual = item.type;
            }
          }
          if (actual !== from || fit === "identity" && from !== alternative) scalarConversions = false;
          else {
            const request = admit({ kind: "native-signature-proof", work: 1, records: 1 });
            if (request !== null) return request;
            let stopped: Stop | null = null;
            const proof = nativeSumPayloadOf(types, { source: actual, storage: to, advertised: advertisedFormal?.type ?? null }, native,
              (work, records) => (stopped ??= admit({ kind: "native-signature-proof", work, records })) === null);
            if (stopped !== null) return stopped;
            scalarConversions &&= proof.kind === "selected" && proof.injection.alternative === alternative && proof.injection.fit === fit;
          }
        } else if (mapping.kind === "converted-argument" && ordinal === null) {
          const paid = admit({ kind: "row" });
          if (paid !== null) return paid;
          const conversion = mapping.conversion;
          const source = (node.kind === "CallExpression" || node.kind === "NewExpression") && node.arguments !== null
            && !("kind" in node.arguments) ? node.arguments.nodes[mapping.argument] : undefined;
          const term = types.terms[conversion.from];
          if (conversion.from === conversion.to
            || conversion.to !== formal.type || source?.id !== argument.expression || typedValueOf(source)?.convertedType !== conversion.from
          ) scalarConversions = false;
          else if (conversion.kind === "interface-view") {
            const verified = original?.arguments[mapping.argument]?.kind === "value"
              && original.arguments[mapping.argument]?.expression === argument.expression
              ? verifyInterfaceView(input, body, conversion.from, conversion.to, node.origin, admit) : false;
            if (typeof verified !== "boolean") return verified;
            scalarConversions &&= verified;
          } else if (conversion.kind === "callable") {
            const declaration = sourceNodes.get(argument.expression);
            const owned = original?.arguments[mapping.argument];
            if (native.captureFreeCallableCreation !== "native-value" || owned?.kind !== "value" || owned.expression !== argument.expression
              || declaration?.kind !== "ArrowFunction" && declaration?.kind !== "FunctionExpression"
              || "role" in declaration.tsonic || declaration.tsonic.captures.length !== 0
              || source.kind !== "ArrowFunction" && source.kind !== "FunctionExpression" || !("closure" in source.tsonic)
              || source.tsonic.closure.kind !== "decided" || source.tsonic.closure.decision.captures.length !== 0
              || source.tsonic.closure.decision.execution.kind !== "pure" || formal.kind !== "required" || formal.passing !== "by-value")
              scalarConversions = false;
            else {
              const exact = sameNativeCallableAbi(types, conversion.from, conversion.to, work => admit({ kind: "native-signature-proof", work, records: 0 }));
              if (typeof exact !== "boolean") return exact;
              scalarConversions &&= exact;
            }
          } else if (isIntegerArgumentFit(conversion.kind)) {
            const paid = admit({ kind: "row" });
            if (paid !== null) return paid;
            const flow = nativeIntegerFlowOf(term, types.terms[conversion.to], native, work => admit({ kind: "native-signature-proof", work, records: 0 }));
            if (flow.kind === "resource-stop") return flow.stop;
            scalarConversions &&= formal.passing === "by-value" && conversion.kind === integerArgumentFitOf(flow);
          } else if (conversion.kind === "integer-to-float") {
            const paid = admit({ kind: "row" });
            if (paid !== null) return paid;
            const proof = nativeIntegerFloatingFlowOf(term, types.terms[conversion.to], native,
              work => admit({ kind: "native-signature-proof", work, records: 0 }));
            if (proof.kind === "resource-stop") return proof.stop;
            scalarConversions &&= formal.passing === "by-value" && proof.kind === "fits";
          } else if (conversion.kind === "optional-integer-literal") {
            const fits = optionalIntegerLiteralFits(types, conversion.from, conversion.to, native, admit);
            if (typeof fits !== "boolean") return fits;
            scalarConversions &&= formal.passing === "by-value" && fits;
          } else if (conversion.kind !== "literal-fit" || term?.kind !== "literal"
            || (term.value.kind === "boolean" || term.value.kind === "string") && term.base !== conversion.to) scalarConversions = false;
        }
      }
      if ((mapping.kind === "argument" || mapping.kind === "reference-argument" || mapping.kind === "converted-argument" || mapping.kind === "sum-argument") && original !== null) {
        const source = original.arguments[mapping.argument];
        const ordinal = mapping.component;
        if (!Number.isSafeInteger(mapping.argument) || mapping.argument < 0 || Object.is(mapping.argument, -0) ||
          source === undefined || source.expression !== argument.expression) authoredOrder = false;
        else if (source.kind === "value" ? ordinal !== null : ordinal === null || !validOrdinal(ordinal)) authoredOrder = false;
        if (source?.kind === "spread" && ordinal !== null) {
          const previous = maximumComponent.get(mapping.argument);
          if (previous === undefined || ordinal > previous) maximumComponent.set(mapping.argument, ordinal);
          if (source.tuple.kind === "available" && source.tuple.value !== null && ordinal >= source.tuple.value.length) authoredOrder = false;
        }
      }
    } else if (argument.kind === "omitted") {
      if (argument.value.kind === "initializer") {
        if (mapping.kind !== "default" || mapping.initializer !== argument.value.instance.body) omissions = false;
      } else if (argument.value.kind === "absence") {
        if (mapping.kind !== "omitted") omissions = false;
      } else if (mapping.kind !== "rest" && mapping.kind !== "array-rest" || mapping.arguments.length !== 0) omissions = false;
    } else {
      if (formal.kind !== "rest" || mapping.kind !== "rest" && mapping.kind !== "array-rest") total = false;
      else if (original !== null) {
        let previous = -1;
        const actual: number[] = [];
        for (const part of argument.parts) {
          const sourcePosition = sourcePositions.get(part.expression);
          const source = sourcePosition === undefined ? undefined : original.arguments[sourcePosition];
          if (sourcePosition === undefined || sourcePosition < previous || source === undefined || source.kind !== part.kind) authoredOrder = false;
          else {
            actual.push(sourcePosition);
            if (restArguments.has(sourcePosition)) authoredOrder = false;
            restArguments.add(sourcePosition);
            previous = sourcePosition;
            if (part.kind === "spread" && source.kind === "spread") {
              retainedSpreads.add(sourcePosition);
              if (source.tuple.kind === "available" && source.tuple.value !== null && source.tuple.value.length === 0 &&
                (part.tuple === null || part.tuple.length !== 0)) emptySpreads = false;
              const maximum = maximumComponent.get(sourcePosition);
              if (part.tuple !== null && maximum !== undefined && maximum >= part.tuple.length) authoredOrder = false;
            }
          }
        }
        if (actual.length !== mapping.arguments.length || actual.some((value, index) => value !== mapping.arguments[index])) authoredOrder = false;
      }
    }
  }
  const rest = parameters.at(-1);
  if (original !== null && rest?.kind !== "array-rest" && signature.parameters.some(parameter => parameter?.kind === "rest")) {
    for (let position = 0; position < original.arguments.length; position++) {
      const source = original.arguments[position];
      if (source?.kind === "spread" && source.tuple.kind === "available" && source.tuple.value !== null &&
        source.tuple.value.length === 0 && !retainedSpreads.has(position)) emptySpreads = false;
    }
  }
  if (signature.receiver !== null && receiver === null) total = false;
  if (!total) emit("argument-total", node, "application dispositions are not total over the real API formals and receiver");
  if (!parameterOrder) emit("argument-parameter-order", node, "argument and mapping parameters do not retain formal order");
  if (!passing) emit("argument-passing", node, "argument mapping does not retain the formal passing mode");
  if (!omissions) emit("omission-valid", node, "omission does not match the selected capability, default initializer or rest formal");
  if (!scalarConversions) emit("conversion-carried", node, "a scalar call conversion must fit its actual source and physical formal");
  if (!authoredOrder) emit("authored-order-preserved", node, "argument transport does not retain the original authored argument sequence");
  if (!emptySpreads) emit("empty-spread-preserved", node, "authored empty spread is not retained in the whole spread tuple and rest source indices");
  if (rest?.kind === "array-rest")
    return verifyArrayRest(rest, arguments_, parameters, node, signature, original, body.body, types, native, admit, emit);
  return spread && original !== null && (node.kind === "CallExpression" || node.kind === "NewExpression")
    ? verifyFixedCallSpread(arguments_, parameters, node, signature, original, types, native, null, admit, emit) : null;
}

function verifyArrayRest<Stop extends object>(rest: Extract<ParameterMapping, { readonly kind: "array-rest" }>,
  arguments_: readonly TirArgument[], parameters: readonly ParameterMapping[],
  node: TirNode, signature: Signature, original: HirApplication | null, body: BodyId, types: TypeTable, native: InferenceNativeFacts,
  admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  const paid = admit({ kind: "row" });
  if (paid !== null) return paid;
  const { plan } = rest;
  const policy = nativeArrayPolicy(native, plan.operation, admit);
  if (typeof policy !== "boolean") return policy;
  const ordinal = signature.parameters.length - 1;
  const formal = signature.parameters[ordinal];
  const target = types.terms[plan.result];
  const disposition = arguments_[ordinal];
  const sources = (node.kind === "CallExpression" || node.kind === "NewExpression") && node.arguments !== null
    && !("kind" in node.arguments) ? node.arguments.nodes : null;
  const parts = plan.operation.parts;
  if (!policy || plan.execution.kind !== "array-initialization" || original === null || sources === null
    || rest.parameter !== ordinal || disposition?.parameter !== ordinal || formal?.kind !== "rest" || formal.type !== plan.result
    || rest.passing !== "by-value" || formal.passing !== rest.passing || target?.kind !== "array"
    || rest.arguments.length > sources.length || plan.operands.length !== parts.length
    || (rest.arguments.length === 0 ? disposition.kind !== "omitted" || disposition.value.kind !== "empty-rest"
      : disposition.kind !== "rest" || disposition.parts.length !== rest.arguments.length)) {
    emit("argument-total", node, "a native rest call must retain its actual final ABI formal and complete staged array plan");
    return null;
  }
  let range = false;
  let selected = 0;
  const first = sources.length - rest.arguments.length;
  const fixed = parameters[ordinal - 1];
  const split = (fixed?.kind === "argument" || fixed?.kind === "converted-argument" || fixed?.kind === "sum-argument") && fixed.argument === first
    && fixed.component !== null ? fixed.component + 1 : null;
  if ((node.kind === "CallExpression" || node.kind === "NewExpression") && (ordinal !== 0 || first !== 0 || split !== null)) {
    const stop = verifyFixedCallSpread(arguments_, parameters, node, signature, original, types, native,
      { firstRest: first, limit: ordinal, split }, admit, emit);
    if (stop !== null) return stop;
  }
  const destination = (component: TypeComponent) => {
    const formal = component.path[0];
    return component.root.kind === "body" && component.root.value.body === body && component.root.value.node === node.id
      && component.path.length === 2 && formal?.kind === "parameter" && formal.index === ordinal
      && formal.signature === signature.id && component.path[1]?.kind === "array-element";
  };
  for (let position = 0; position < rest.arguments.length; position += 1) {
    const reached = admit({ kind: "row" });
    if (reached !== null) return reached;
    const authored = first + position;
    const source = sources[authored];
    const originalArgument = original.arguments[authored];
    const operand = source?.kind === "SpreadElement" ? source.expression : source;
    const carried = disposition.kind === "rest" ? disposition.parts[position] : undefined;
    const value = operand === undefined ? null : typedValueOf(operand);
    if (rest.arguments[position] !== authored || source === undefined || operand === undefined || originalArgument?.expression !== operand.id
      || carried?.expression !== operand.id || value === null) {
      emit("authored-order-preserved", node, "native rest staging must retain its exact qualified authored suffix");
      continue;
    }
    const actual = originalArgument.kind === "spread" && originalArgument.tuple.kind === "available" ? originalArgument.tuple.value : null;
    if (actual !== null) {
      const tuple = types.terms[value.convertedType];
      if (source.kind !== "SpreadElement" || !("role" in source.tsonic) || source.tsonic.role !== "finite-call-argument"
        || carried.kind !== "spread" || carried.tuple === null || value.conversion.kind !== "identity"
        || tuple?.kind !== "tuple" || tuple.elements.length !== actual.length || carried.tuple.length !== actual.length) {
        emit("argument-passing", source, "a staged finite spread must retain the actual complete tuple and authored operand");
        continue;
      }
      const offset = (fixed?.kind === "argument" || fixed?.kind === "converted-argument" || fixed?.kind === "sum-argument") && fixed.argument === authored
        && fixed.component !== null ? fixed.component + 1 : 0;
      let exact = offset === 0 || offset < tuple.elements.length;
      for (let component = 0; component < tuple.elements.length; component += 1) {
        const admitted = admit({ kind: "row" });
        if (admitted !== null) return admitted;
        const element = tuple.elements[component];
        if (element?.kind !== "required" || carried.tuple[component] !== element.type) { exact = false; continue; }
        if (component < offset) continue;
        const part = parts[selected];
        if (part?.kind !== "element" || part.component !== component || part.source.body !== body || part.source.node !== operand.id
          || plan.operands[selected] !== target.element) exact = false;
        else if (part.embedding.kind === "identity") exact &&= element.type === target.element;
        else if (part.embedding.kind !== "conversion" || part.embedding.check.kind !== "none") exact = false;
        else {
          const step = part.embedding.proof.steps[part.embedding.proof.conclusion];
          const from = step?.from;
          exact &&= step !== undefined && step.rule === part.embedding.conversion && destination(step.to) && from?.root.kind === "body"
            && from.root.value.body === body && from.root.value.node === operand.id && from.path.length === 1
            && from.path[0]?.kind === "tuple-element" && from.path[0].index === component;
        }
        selected += 1;
      }
      if (!exact) emit("conversion-carried", source, "staged tuple elements must retain their exact ordered projections and selected fits");
      continue;
    }
    const selectedIndex = selected++;
    const part = parts[selectedIndex];
    if (part?.source.body !== body || part.source.node !== operand.id) {
      emit("authored-order-preserved", node, "native rest staging must retain its exact qualified authored suffix");
      continue;
    }
    if (part.kind === "spread") {
      const array = types.terms[value.convertedType];
      if (range || source.kind !== "SpreadElement" || !("role" in source.tsonic) || source.tsonic.role !== "native-array-range"
        || originalArgument.kind !== "spread" || carried.kind !== "spread" || carried.tuple !== null
        || array?.kind !== "array" || array.element !== target.element || value.convertedType !== plan.operands[selectedIndex])
        emit("argument-passing", source, "a staged rest range must retain its actual contiguous native array");
      range = true;
    } else if (source.kind === "SpreadElement" || originalArgument.kind !== "value" || carried.kind !== "value"
      || plan.operands[selectedIndex] !== target.element || value.convertedType !== target.element
      || !nativeArrayElementFit(part, body, operand.id, target.element, value, destination))
      emit("conversion-carried", source, "a staged rest element must retain its actual native element fit");
  }
  if (selected !== parts.length) emit("argument-total", node, "a staged rest array must cover exactly its reached slots");
  return null;
}

function verifyFixedCallSpread<Stop extends object>(arguments_: readonly TirArgument[], parameters: readonly ParameterMapping[],
  node: CallExpression<TypedPhase> | NewExpression<TypedPhase>,
  signature: Signature, original: HirApplication, types: TypeTable, native: InferenceNativeFacts,
  prefix: { readonly firstRest: number; readonly limit: number; readonly split: number | null } | null,
  admit: TirReadyReadAdmission<Stop>, emit: TirOccurrenceEmit): Stop | null {
  if (node.arguments === null || "kind" in node.arguments) return null;
  const syntax = node.arguments.nodes;
  for (let position = 0; prefix === null && position < signature.parameters.length; position += 1) {
    const paid = admit({ kind: "row" });
    if (paid !== null) return paid;
    if (signature.parameters[position]?.kind === "rest") return null;
  }
  let effective = 0;
  let exact = syntax.length === original.arguments.length;
  const end = prefix === null ? original.arguments.length : prefix.firstRest + (prefix.split === null ? 0 : 1);
  for (let authored = 0; authored < end; authored += 1) {
    const paid = admit({ kind: "row" });
    if (paid !== null) return paid;
    const source = original.arguments[authored];
    const argument = syntax[authored];
    if (source === undefined || argument === undefined) { exact = false; break; }
    let arity = 1;
    let tuple: Extract<TypeTable["terms"][number], { readonly kind: "tuple" }> | null = null;
    if (source.kind === "spread") {
      if (source.tuple.kind !== "available" || source.tuple.value === null) {
        if (prefix === null) return null;
        exact = false;
        break;
      }
      const type = argument.kind === "SpreadElement" ? typedValueOf(argument.expression)?.convertedType : undefined;
      const selected = type === undefined ? undefined : types.terms[type];
      if (argument.kind !== "SpreadElement" || !("role" in argument.tsonic) || argument.tsonic.role !== "finite-call-argument"
        || argument.expression.id !== source.expression
        || selected?.kind !== "tuple" || selected.elements.length !== source.tuple.value.length) { exact = false; break; }
      tuple = selected;
      arity = selected.elements.length;
    } else if (argument.kind === "SpreadElement" || argument.id !== source.expression) { exact = false; break; }
    if (prefix !== null && authored === prefix.firstRest && prefix.split !== null) {
      if (tuple === null || prefix.split >= arity) { exact = false; break; }
      arity = prefix.split;
    }
    for (let component = 0; component < arity; component += 1, effective += 1) {
      const paid = admit({ kind: "row" });
      if (paid !== null) return paid;
      const mapping = parameters[effective];
      const passed = arguments_[effective];
      if (mapping?.kind !== "argument" && mapping?.kind !== "reference-argument" && mapping?.kind !== "converted-argument" && mapping?.kind !== "sum-argument"
        || mapping.parameter !== effective || mapping.argument !== authored || mapping.component !== (tuple === null ? null : component)
        || passed?.kind !== "provided" || passed.expression !== source.expression) exact = false;
      if (tuple !== null) {
        const element = tuple.elements[component];
        const formal = signature.parameters[effective];
        if (element?.kind !== "required" || formal === undefined || mapping?.kind !== "argument" && mapping?.kind !== "converted-argument" && mapping?.kind !== "sum-argument" || mapping.passing !== "by-value"
          || mapping.component === null) exact = false;
        else if (mapping.kind === "sum-argument") {
          const paidInjection = admit({ kind: "row" });
          if (paidInjection !== null) return paidInjection;
          exact &&= mapping.injection.from === element.type && mapping.injection.to === formal.type;
        }
        else {
          const conversion = mapping.kind === "converted-argument" ? mapping.conversion : null;
          if (conversion === null) exact &&= element.type === formal.type;
          else {
            const paidConversion = admit({ kind: "row" });
            if (paidConversion !== null) return paidConversion;
            if (conversion.from !== element.type || conversion.to !== formal.type || conversion.from === conversion.to)
              exact = false;
            else if (isIntegerArgumentFit(conversion.kind)) {
              const paid = admit({ kind: "native-signature-proof", work: 2, records: 0 });
              if (paid !== null) return paid;
              const flow = nativeIntegerFlowOf(types.terms[conversion.from], types.terms[conversion.to], native,
                work => admit({ kind: "native-signature-proof", work, records: 0 }));
              if (flow.kind === "resource-stop") return flow.stop;
              exact &&= conversion.kind === integerArgumentFitOf(flow);
            } else if (conversion.kind === "integer-to-float") {
              const paid = admit({ kind: "native-signature-proof", work: 2, records: 0 });
              if (paid !== null) return paid;
              const proof = nativeIntegerFloatingFlowOf(types.terms[conversion.from], types.terms[conversion.to], native,
                work => admit({ kind: "native-signature-proof", work, records: 0 }));
              if (proof.kind === "resource-stop") return proof.stop;
              exact &&= proof.kind === "fits";
            } else if (conversion.kind === "optional-integer-literal") {
              const fits = optionalIntegerLiteralFits(types, conversion.from, conversion.to, native, admit);
              if (typeof fits !== "boolean") return fits;
              exact &&= fits;
            } else if (conversion.kind !== "literal-fit" && conversion.kind !== "absence" && conversion.kind !== "union-injection")
              exact = false;
          }
        }
      }
    }
  }
  const limit = prefix?.limit ?? arguments_.length;
  for (; exact && effective < limit; effective += 1) {
    const paid = admit({ kind: "row" });
    if (paid !== null) return paid;
    if (arguments_[effective]?.kind !== "omitted") exact = false;
  }
  if (!exact) emit("authored-order-preserved", node, "a finite spread must retain its actual operand and each selected fixed slot exactly once in authored order");
  return null;
}

const memberKey = (value: MemberKey): string => {
  if (value.kind === "text") return encodeKey([value.kind, value.value]);
  if (value.kind === "symbol") return encodeKey([value.kind, value.declaration]);
  return encodeKey([value.kind, value.value.numerator, value.value.denominator, value.value.negativeZero]);
};

const memberOriginKey = (origin: MemberOrigin): string => {
  if (origin.kind === "declared") return encodeKey([origin.kind, origin.declaration]);
  if (origin.kind === "class-prototype") return encodeKey([origin.kind, origin.owner]);
  if (origin.kind === "intrinsic") return encodeKey([origin.kind, origin.symbol]);
  if (origin.kind === "source-member") return encodeKey([origin.kind, origin.occurrence.body, origin.occurrence.node]);
  const reference = origin.owner;
  return encodeKey([origin.kind, reference.kind, reference.kind === "body" ? reference.value.body : reference.value.owner,
    reference.value.node, memberKey(origin.key)]);
};

export interface TirMemberInventory {
  readonly table: MemberInventory;
  readonly members: ReadonlyMap<string, { readonly member: MemberInventoryEntry; readonly origins: ReadonlySet<string> }>;
  readonly accessors: ReadonlyMap<string, { readonly getter: string | null; readonly setter: string | null }>;
  readonly repeated: boolean;
}

export const indexMembers = (table: MemberInventory, pay: (key: MemberKey) => boolean): TirMemberInventory | null => {
  const members = new Map<string, { member: MemberInventoryEntry; origins: ReadonlySet<string> }>();
  const accessors = new Map<string, { getter: string | null; setter: string | null }>();
  let repeated = false;
  for (const member of table.members) {
    if (member === undefined) { repeated = true; continue; }
    if (!pay(member.key)) return null;
    const key = memberKey(member.key);
    if (members.has(key)) repeated = true;
    const origins = new Set<string>();
    for (const origin of member.origins) if (origin !== undefined) {
      if (origin.kind === "mapped" && !pay(origin.key)) return null;
      origins.add(memberOriginKey(origin));
    }
    members.set(key, { member, origins });
  }
  for (const accessor of table.accessors) {
    if (accessor === undefined) { repeated = true; continue; }
    if (accessor.origin.kind === "mapped" && !pay(accessor.origin.key)) return null;
    const key = memberOriginKey(accessor.origin);
    if (accessors.has(key)) repeated = true;
    accessors.set(key, { getter: accessor.getter, setter: accessor.setter });
  }
  return { table, members, accessors, repeated };
};

const sameEndpoint = (left: HirCallableEndpoint | null, right: HirCallableEndpoint | null): boolean =>
  left === null ? right === null : right !== null && left.declaration === right.declaration && left.role === right.role &&
    left.signature === right.signature && left.body === right.body;

export const verifyMemberDecision = (
  decision: MemberDecision, node: TirNode, inventory: TirMemberInventory | null, emit: TirOccurrenceEmit, pay: (key: MemberKey) => boolean,
): readonly string[] | null => {
  if (!pay(decision.key)) return null;
  const member = inventory?.members.get(memberKey(decision.key));
  let origins = inventory !== null && !inventory.repeated && member !== undefined && decision.origins.length !== 0;
  const actualOrigins: string[] = [];
  const declared = new Set<string>();
  let sourceOnly = decision.origins.length !== 0;
  if (member !== undefined) for (const origin of decision.origins) {
    if (origin.kind === "mapped" && !pay(origin.key)) return null;
    const key = memberOriginKey(origin);
    if (!member.origins.has(key)) origins = false;
    actualOrigins.push(key);
    if (origin.kind === "declared") declared.add(origin.declaration);
    if (origin.kind !== "source-member") sourceOnly = false;
  }
  const selected = new Set(decision.selectedDeclarations);
  if (sourceOnly && selected.size !== 0) origins = false;
  if (decision.primary !== null && !selected.has(decision.primary)) origins = false;
  for (const declaration of decision.selectedDeclarations) {
    if (declared.size !== 0 && !declared.has(declaration)) origins = false;
  }
  if (!origins) emit("member-origin", node, "member selection does not retain a real member key and its actual declared origins");
  if ((decision.location.kind === "accessor") !== (decision.getter !== null || decision.setter !== null)
    || member !== undefined && (member.member.kind === "accessor") !== (decision.location.kind === "accessor"))
    emit("access-location", node, "member location is an accessor exactly when a getter or setter is selected");
  if ((decision.location.kind === "method" || member?.member.kind === "method")
    && (decision.location.kind !== "method" || node.kind !== "PropertyAccessExpression" || node.tsonic.role !== "value"
    || member?.member.kind !== "method" || member.member.optional || decision.primary === null
    || decision.selectedDeclarations.length !== 1 || decision.selectedDeclarations[0] !== decision.primary
    || decision.read === null || decision.write !== null))
    emit("access-location", node, "a method designator requires its own required callable member and no storage");
  return actualOrigins;
};

export const verifyMemberSelection = (
  selection: MemberSelection, node: TirNode, inventory: TirMemberInventory | null, emit: TirOccurrenceEmit, pay: (key: MemberKey) => boolean,
): void => {
  const decision = selection.decision;
  const actualOrigins = verifyMemberDecision(decision, node, inventory, emit, pay);
  if (actualOrigins === null) return;
  if (decision.location.kind !== "accessor" && (selection.getter !== null || selection.setter !== null))
    emit("accessor-activation", node, "a non-accessor cannot carry a getter or setter selection");
};

export function verifyReachedAccessor<Stop extends object>(input: TirSemanticVerifierInput, at: NodeRef, operand: NodeRef,
  receiver: TyId, access: MemberTypeAccess, role: "getter" | "setter", endpoint: HirCallableEndpoint | null,
  application: TirAccessorApplication | null, proof: AppliedAccessorArm | null, value: TyId | null,
  members: TirMemberInventory, node: TirNode, emit: TirOccurrenceEmit, admit: TirReadyReadAdmission<Stop>): Stop | "invalid" | null {
  const invalid = (): "invalid" => {
    emit("accessor-activation", node, "a reached accessor requires its own completed checked role, signature and receiver");
    return "invalid";
  };
  if (application === null || endpoint === null || proof === null) return invalid();
  const paid = admit({ kind: "source-field-proof", work: 8, records: 0 });
  if (paid !== null) return paid;
  const { qualified, origin } = proof;
  const { selection, request } = qualified;
  if (selection.role !== role || selection.access !== access || selection.occurrence.body !== at.body
    || selection.occurrence.node !== at.node || !("operand" in selection) || selection.operand.body !== operand.body || selection.operand.node !== operand.node
    || proof.receiver !== receiver || origin.position.kind !== "result" || origin.request !== qualified.unit
    || request.bindings.kind !== "instantiated" || application.signature !== proof.signatureId)
    return invalid();
  const identity = admit({ kind: "source-declaration", definition: endpoint.declaration })
    ?? admit({ kind: "source-declaration", definition: qualified.endpoint.declaration });
  if (identity !== null) return identity;
  if (!sameEndpoint(endpoint, qualified.endpoint)
    || (endpoint.role === "api-body" ? endpoint.body === null : endpoint.role !== "api-signature" || endpoint.body !== null)
    || request.definition !== endpoint.declaration || request.endpoint !== endpoint.role)
    return invalid();
  let corresponding = false;
  for (let position = 0; position < selection.origins.length; position += 1) {
    const pull = admit({ kind: "row" });
    if (pull !== null) return pull;
    const actual = selection.origins[position];
    if (actual?.kind !== "declared") continue;
    const key = admit({ kind: "source-declaration", definition: actual.declaration });
    if (key !== null) return key;
    if (actual.declaration === endpoint.declaration && members.accessors.get(memberOriginKey(actual))?.[role] === endpoint.declaration) {
      corresponding = true;
      break;
    }
  }
  if (!corresponding) return invalid();
  const bindings = application.bindings;
  const expected = request.bindings.bindings;
  if (bindings !== expected) {
    const stop = admit({ kind: "bindings", bindings }) ?? admit({ kind: "bindings", bindings: expected });
    if (stop !== null) return stop;
    if (bindingVectorKey(bindings) !== bindingVectorKey(expected)) return invalid();
  }
  const signature = input.types.signatures[application.signature];
  if (signature?.id !== application.signature || signature.kind !== "call" || signature.declaration !== endpoint.declaration)
    return invalid();
  if (role === "getter") return signature.parameters.length === 0 && signature.result === value ? null : invalid();
  const slot = admit({ kind: "row" });
  if (slot !== null) return slot;
  const formal = signature.parameters[0];
  return signature.parameters.length === 1 && formal?.kind === "required" && formal.type === value
    && formal.passing === "by-value" && !formal.acceptsOmission && formal.initializer === null ? null : invalid();
}

export const verifyProtocolRecord = (
  protocol: TirProtocol, node: TirNode, source: HirProtocolFact | null, types: TypeTable, emit: TirOccurrenceEmit,
): void => {
  if (source !== null && (source.kind !== protocol.kind || "asynchronous" in source && source.asynchronous !== protocol.asynchronous)) {
    emit("protocol-total", node, "selected protocol does not retain its actual authored kind and asynchrony");
  }
  const thrown = types.terms[protocol.thrown];
  if (thrown?.kind !== "intrinsic" || thrown.intrinsic !== "unknown") {
    emit("protocol-thrown-unknown", node, "protocol thrown channel is not the canonical intrinsic unknown type");
  }
  for (const step of protocol.steps) {
    const operation = step.operation.decision;
    if (step.callee !== null) {
      const signature = types.signatures[step.callee.decision.completion.signature];
      if (signature === undefined || operation.result !== step.callee.decision.result ||
        (operation.operation.kind === "library" || operation.operation.kind === "core") &&
        operation.operation.declaration !== step.callee.decision.api.declaration) {
        emit("protocol-total", node, "protocol step operation and callee do not retain the same selected endpoint and result");
      }
    }
  }
};

export const verifyProtocolOperation = (operation: TypedOperation, node: TirNode, types: TypeTable, emit: TirOccurrenceEmit): void => {
  const identity = operation.decision.operation;
  if (identity.kind !== "protocol") return;
  const thrown = types.terms[identity.thrown];
  if (thrown?.kind !== "intrinsic" || thrown.intrinsic !== "unknown") {
    emit("protocol-thrown-unknown", node, "protocol thrown channel is not the canonical intrinsic unknown type");
  }
  for (const step of identity.steps) {
    if (step.operation.kind === "call" && step.result !== step.operation.application.result) {
      emit("protocol-total", node, "protocol step operation and callee do not retain the same selected endpoint and result");
    }
  }
};

export const verifyActivation = <Stop extends object>(
  callee: ResolvedCallee, node: TirNode, emit: TirOccurrenceEmit, admit: TirReadyReadAdmission<Stop>,
): { readonly kind: "complete"; readonly valid: boolean } | { readonly kind: "resource-stop"; readonly stop: Stop } => {
  const activation = callee.activation;
  if (activation === null) return { kind: "complete", valid: true };
  if (activation.body !== callee.decision.api.body) {
    emit("call-endpoints", node, "callee activation does not retain its actual API body");
    return { kind: "complete", valid: false };
  }
  const activationRead = admit({ kind: "row" });
  if (activationRead !== null) return { kind: "resource-stop", stop: activationRead };
  const bindings = activation.bindings;
  if (bindings.kind === "instantiated") {
    const selectedRead = admit({ kind: "row" });
    if (selectedRead !== null) return { kind: "resource-stop", stop: selectedRead };
    const selected = bindings.bindings;
    const selectedIdentity = admit({ kind: "bindings", bindings: selected });
    if (selectedIdentity !== null) return { kind: "resource-stop", stop: selectedIdentity };
    const selectedKey = bindingVectorKey(selected);
    const implementationRead = admit({ kind: "row" });
    if (implementationRead !== null) return { kind: "resource-stop", stop: implementationRead };
    const implementation = callee.decision.implementationBindings;
    const implementationIdentity = admit({ kind: "bindings", bindings: implementation });
    if (implementationIdentity !== null) return { kind: "resource-stop", stop: implementationIdentity };
    if (selectedKey !== bindingVectorKey(implementation)) {
      emit("call-endpoints", node, "callee activation does not retain its actual implementation bindings");
      return { kind: "complete", valid: false };
    }
  }
  return { kind: "complete", valid: true };
};
