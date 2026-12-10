import type { HirApplication, HirCallableEndpoint, HirCandidate, HirNode } from "../ir-hir/contract.js";
import type { InferenceCandidateList } from "../ir-infer/contract.js";
import { isCallableFamilyPair } from "../ir-hir/index.js";
import type { BodyId, DefId, NodeId, TyId } from "../ids/contract.js";
import type { SignatureRequest, TypePublicationStop } from "../ir-types/contract.js";
import { admitTypePublicationStep, readSignature, readType } from "../ir-types/index.js";
import type { GroupDeps, InferenceInputs } from "./contract.js";
import { callerDefect, notInferredYet } from "./frontier.js";

export function inferredNumberInputs(deps: InferenceInputs, body: BodyId, node: NodeId, call: HirApplication, list: InferenceCandidateList | undefined):
  ReadonlyMap<NodeId, TyId> | TypePublicationStop | undefined {
  const candidate = list?.candidates.length === 1 ? list.candidates[0] : undefined;
  if (call.kind !== "call" || call.receiver !== null || call.valueOperand !== null || candidate?.bindings.kind !== "available"
    || candidate.bindings.value.methodBindings.length <= call.typeArguments.length || candidate.endpoints.kind !== "available") return;
  const pay = (work: number, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const entry = pay(4);
  if (entry !== null) return entry;
  const { api, advertised } = candidate.endpoints.value;
  if (api !== advertised || api.role !== "api-body" || api.body === null) return;
  const original = readSignature(deps.types, api.signature);
  const method = candidate.bindings.value.methodBindings;
  if (original.kind !== "call" || original.declaration !== candidate.declaration || method.length !== original.typeParameters.length) return;
  let contextual: Set<DefId> | undefined;
  for (let position = 0; position < candidate.contributions.length; ++position) {
    const step = pay(1);
    if (step !== null) return step;
    const row = candidate.contributions[position];
    if (row?.role !== "context") continue;
    const read = pay(6 + row.parameter.length);
    if (read !== null) return read;
    const root = row.component.root, result = row.component.path[0];
    if (row.source.kind !== "body" || row.source.value.body !== body || row.source.value.node !== node
      || original.owner?.kind !== "item" || root.kind !== "item" || root.value.owner !== original.owner.value.owner
      || root.value.node !== original.owner.value.node || result?.kind !== "result" || result.signature !== original.id
      || row.type.kind !== "available") continue;
    if (contextual?.has(row.parameter)) continue;
    const retain = pay(1, contextual === undefined ? 2 : 1);
    if (retain !== null) return retain;
    (contextual ??= new Set()).add(row.parameter);
  }
  let selected: Map<NodeId, TyId> | undefined;
  for (let index = 0; index < call.arguments.length; ++index) {
    const read = pay(3);
    if (read !== null) return read;
    const argument = call.arguments[index], formal = original.parameters[index];
    if (argument?.kind !== "value" || formal?.kind !== "required" || formal.passing !== "by-value") continue;
    const type = readType(deps.types, formal.type);
    if (type.kind !== "param" || contextual?.has(type.parameter)) continue;
    for (let position = call.typeArguments.length; position < method.length; ++position) {
      const row = pay(4 + type.parameter.length);
      if (row !== null) return row;
      const binder = original.typeParameters[position], bound = method[position];
      if (binder?.declaration !== type.parameter || binder.constraint !== null || bound?.kind !== "bound" || bound.parameter !== type.parameter) continue;
      const erased = readType(deps.types, bound.type);
      if (erased.kind !== "literal" && (erased.kind !== "primitive" || erased.primitive !== "float64")) break;
      if (erased.kind === "literal") {
        if (erased.value.kind !== "number") break;
        const step = pay(1);
        if (step !== null) return step;
        const base = readType(deps.types, erased.base);
        if (base.kind !== "primitive" || base.primitive !== "float64") break;
      }
      const retain = pay(1, selected === undefined ? 2 : 1);
      if (retain !== null) return retain;
      (selected ??= new Map()).set(argument.expression, bound.type);
      break;
    }
  }
  return selected;
}

export function callableEndpoints(deps: GroupDeps, definition: DefId): readonly HirCallableEndpoint[] {
  return endpointsOf(deps.itemOf(definition), definition);
}

export function endpointsOf(item: HirNode, definition: DefId): readonly HirCallableEndpoint[] {
  const callable = item.tsonic;
  if (callable === null || !("signatures" in callable))
    return notInferredYet("ConstraintsOf", `the authoritative callable endpoints of ${item.kind}`, item.origin);
  if (callable.definition !== definition)
    return callerDefect("ConstraintsOf", "a callable endpoint inventory must retain its actual declaration");
  return callable.signatures;
}

export function endpointRequest(deps: GroupDeps, endpoint: HirCallableEndpoint, bindings: SignatureRequest["bindings"]): SignatureRequest {
  let ordinal = 0;
  for (const actual of callableEndpoints(deps, endpoint.declaration)) {
    if (actual === endpoint) return { definition: endpoint.declaration, endpoint: endpoint.role, ordinal, bindings };
    if (actual.role === endpoint.role) ordinal += 1;
  }
  return callerDefect("ConstraintsOf", "a signature request requires its actual checked callable endpoint");
}

interface CandidateEndpoints {
  readonly advertised: HirCallableEndpoint;
  readonly api: HirCallableEndpoint;
}

export function candidateEndpoint(deps: InferenceInputs, candidate: HirCandidate): HirCallableEndpoint {
  const endpoints = callableEndpoints(deps, candidate.declaration);
  const endpoint = endpoints[0];
  if (endpoints.length !== 1 || endpoint === undefined)
    return notInferredYet("ConstraintsOf", "the authoritative overloaded candidate correspondence", null);
  return endpoint;
}

export function candidateEndpoints(deps: InferenceInputs, candidate: HirCandidate): CandidateEndpoints {
  const endpoint = candidateEndpoint(deps, candidate);
  if (candidate.appliedSignature.kind !== "available" || candidate.bindings.kind !== "available")
    return notInferredYet("ConstraintsOf", "the original candidate signature and complete binding association", null);
  if (candidate.appliedSignature.value !== endpoint.signature) {
    const original = readSignature(deps.types, endpoint.signature);
    const applied = readSignature(deps.types, candidate.appliedSignature.value);
    const bindings = candidate.bindings.value;
    if (original.declaration !== endpoint.declaration || applied.declaration !== endpoint.declaration
      || applied.typeParameters.length !== 0 || original.kind !== applied.kind
      || bindings.classBindings.length + bindings.methodBindings.length + bindings.capturedBindings.length + bindings.selfBindings.length === 0)
      return callerDefect("ConstraintsOf", "an applied signature requires the actual callable's original lexical bindings");
  }
  if (endpoint.role !== "advertised") return { advertised: endpoint, api: endpoint };
  const header = deps.callableFamilyOf(endpoint.declaration);
  if (header?.kind !== "header") return notInferredYet("ConstraintsOf", "the actual authored overload family", null);
  const owner = header.family.implementation;
  const implementations = callableEndpoints(deps, owner);
  const api = implementations[0];
  if (implementations.length !== 1 || api === undefined || !isCallableFamilyPair(endpoint, header, api, deps.callableFamilyOf(owner)))
    return callerDefect("ConstraintsOf", "a selected overload must retain its actual checked implementation");
  const scope = deps.bindingScopeOf(owner);
  const bindings = candidate.bindings.value;
  if (scope.classParameters.length + scope.methodParameters.length + scope.capturedParameters.length + scope.selfOwners.length !== 0
    || bindings.classBindings.length + bindings.methodBindings.length + bindings.capturedBindings.length + bindings.selfBindings.length !== 0)
    return notInferredYet("ConstraintsOf", "the independently qualified bindings of an executable overload", null);
  return { advertised: endpoint, api };
}

export function unavailableCandidate(candidate: HirCandidate) {
  if (candidate.appliedSignature.kind === "unavailable") return candidate.appliedSignature;
  if (candidate.bindings.kind === "unavailable") return candidate.bindings;
  if (candidate.conditionalFailure.kind === "unavailable") return candidate.conditionalFailure;
  return null;
}
