import type { KeyData } from "../ids/contract.js";
import type { HirCallableEndpoint } from "../ir-hir/contract.js";
import { callableEndpointKey } from "../ir-hir/index.js";
import type { AccessLocation, EmbeddingDecision, NativeArrayPlan, ParameterMapping } from "../ir-infer/contract.js";
import type { TypeComponent } from "../ir-types/contract.js";
import { artifactBindingsData, bindingVectorData, encodeSelectorPath, memberStorageData } from "../ir-types/index.js";
import type { MemberSelectionKey, ResolvedCallee } from "./contract.js";

const each = <Value>(values: readonly Value[], project: (value: Value) => KeyData): KeyData =>
  Array.from(values, value => value === undefined ? null : project(value));

const endpointKey = (endpoint: HirCallableEndpoint | null): KeyData => endpoint === null ? null : callableEndpointKey(endpoint);

const locationKey = (location: AccessLocation): KeyData => location.kind === "accessor" ? [location.kind]
  : location.kind === "static" ? [location.kind, location.field.owner, location.field.node, location.qualifier]
    : location.kind === "method" ? [location.kind, location.call.body, location.call.node]
    : [location.kind, location.check.kind === "none" ? [location.check.kind] : [location.check.kind, location.check.failure], location.receiver];

const componentKey = ({ root, path }: TypeComponent): KeyData => [root.kind,
  root.kind === "body" ? root.value.body : root.value.owner, root.value.node, encodeSelectorPath(path)];

const embeddingKey = (fit: EmbeddingDecision): KeyData => fit.kind === "identity" ? [fit.kind] : fit.kind === "refused" ? [fit.kind, fit.reason]
  : [fit.kind, fit.conversion, fit.check.kind === "none" ? [fit.check.kind] : [fit.check.kind, fit.check.failure],
    fit.proof.conclusion, each(fit.proof.steps, step => [step.rule, componentKey(step.from), componentKey(step.to), step.premises])];

const arrayPlanKey = ({ operation, operands, result }: NativeArrayPlan): KeyData => [
  operation.extent, operation.holding, operation.extentFailure, operation.allocationFailure, operands, result,
  each(operation.parts, part => part.kind === "spread" ? [part.kind, part.source.body, part.source.node]
    : [part.kind, part.source.body, part.source.node, part.component, embeddingKey(part.embedding)]),
];

const parameterKey = (parameter: ParameterMapping): KeyData => {
  switch (parameter.kind) {
    case "argument": return [parameter.kind, parameter.parameter, parameter.argument, parameter.component, parameter.passing];
    case "converted-argument": return [parameter.kind, parameter.parameter, parameter.argument, parameter.component,
      parameter.conversion.from, parameter.conversion.to, parameter.conversion.kind];
    case "reference-argument": return [parameter.kind, parameter.parameter, parameter.argument, parameter.view.caller, parameter.view.formal,
      each(parameter.view.fields, row => [row.parent, row.caller, row.formal, row.callerType, row.formalType])];
    case "default": return [parameter.kind, parameter.parameter, parameter.initializer];
    case "omitted": return [parameter.kind, parameter.parameter, parameter.type];
    case "rest": return [parameter.kind, parameter.parameter, each(parameter.arguments, argument => argument), parameter.passing];
    case "array-rest": return [parameter.kind, parameter.parameter, each(parameter.arguments, argument => argument), parameter.passing,
      arrayPlanKey(parameter.plan)];
  }
};

const calleeKey = (callee: ResolvedCallee | null): KeyData => {
  if (callee === null) return null;
  const decision = callee.decision;
  const activation = callee.activation;
  return [
    decision.candidate, endpointKey(decision.advertised), endpointKey(decision.api),
    bindingVectorData(decision.bindings), bindingVectorData(decision.implementationBindings),
    each(decision.parameters, parameterKey),
    [decision.completion.signature, decision.completion.completion, decision.completion.yielded, decision.completion.sent],
    decision.result, decision.activation,
    activation === null ? null : [activation.body, artifactBindingsData(activation.bindings)],
  ];
};

export const selectionKey: MemberSelectionKey = member => {
  const decision = member.decision;
  return [
    memberStorageData(decision), decision.read, decision.write,
    endpointKey(decision.getter), endpointKey(decision.setter),
    locationKey(decision.location), calleeKey(member.getter), calleeKey(member.setter),
  ];
};
