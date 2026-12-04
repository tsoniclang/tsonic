import { decodeBodyId, encodeKey } from "../ids/index.js";
import type { CallableEndpointKey, CheckedApiBodyOrdinalOf, CheckedCallableBodyOf, CheckedClosedClosureTemplateOf, CheckedParameterHeadersOf, CheckedValueCallOperandOf, HasOverloadEndpoints, HirCallableEndpoint, IsCallableFamilyPair, ReadCallableTypeSignature, SelectedEndpointRoleFaults } from "./contract.js";

export const callableEndpointKey: CallableEndpointKey = endpoint =>
  encodeKey([endpoint.declaration, endpoint.role, endpoint.signature, endpoint.body]);

export const checkedValueCallOperandOf: CheckedValueCallOperandOf = (call, admit) => {
  if (!admit(1)) return null;
  const root = call.kind === "CallExpression" ? call.expression : call.tag;
  let expression = root;
  for (;;) {
    if (!admit(1)) return null;
    if (expression.kind !== "ParenthesizedExpression") break;
    expression = expression.expression;
  }
  switch (expression.kind) {
    case "Identifier": {
      const name = expression.tsonic;
      return name.role === "value" && name.resolution.kind === "local" ? root.id : null;
    }
    case "ArrowFunction": return "role" in expression.tsonic ? null : root.id;
    case "FunctionExpression": return root.id;
    case "CallExpression": {
      if (!admit(2)) return null;
      const application = expression.tsonic.application;
      return application.kind === "available" && application.value.kind === "call" ? root.id : null;
    }
    default: return null;
  }
};

export const readCallableTypeSignature: ReadCallableTypeSignature = (declaration, kind, type, typeOf, signatureOf, admit) => {
  const header = admit(3, 0);
  if (header !== null) return { kind: "resource-stop", stop: header };
  if (type.kind !== "available") return { kind: "complete", signature: null };
  const carrier = typeOf(type.value);
  if (carrier?.kind !== "callable") return { kind: "complete", signature: null };
  const signatureRead = admit(2, 0);
  if (signatureRead !== null) return { kind: "resource-stop", stop: signatureRead };
  const checked = kind === "call" ? carrier.calls : carrier.constructs;
  const signature = checked.length === 1 ? checked[0] : undefined;
  if (signature === undefined) return { kind: "complete", signature: null };
  const original = signatureOf(signature);
  if (original === undefined) return { kind: "complete", signature: null };
  const owner = original.owner;
  const identity = admit(4 + declaration.owner.length + (original.declaration?.length ?? 0) +
    (owner?.kind === "item" ? owner.value.owner.length : 0), 0);
  if (identity !== null) return { kind: "resource-stop", stop: identity };
  return original.id === signature && original.declaration === declaration.owner && original.composition === null &&
    original.kind === kind &&
    owner?.kind === "item" && owner.value.owner === declaration.owner && owner.value.node === declaration.node
    ? { kind: "complete", signature: original }
    : { kind: "complete", signature: null };
};

export const hasOverloadEndpoints: HasOverloadEndpoints = endpoints => {
  for (let position = 0; position < endpoints.length; position += 1) {
    if (endpoints[position]?.role === "advertised") return true;
  }
  return false;
};

export const checkedCallableBodyOf: CheckedCallableBodyOf = (owner, body) => {
  switch (owner.kind) {
    case "FunctionDeclaration": case "FunctionExpression": case "Constructor": case "MethodDeclaration": case "GetAccessor": case "SetAccessor":
      break;
    case "ArrowFunction":
      if ("role" in owner.tsonic) return "not-callable";
      break;
    default: return "not-callable";
  }
  const identity = decodeBodyId(body.body);
  const callable = owner.tsonic;
  if (!("signatures" in callable)) return "not-callable";
  if (callable.definition !== body.owner || callable.body !== body.body || owner.body !== body.root
    || identity.kind !== "decoded" || identity.value.owner !== body.owner || identity.value.role !== "function"
    || identity.value.ordinal !== 0) return "wrong-body";
  return callable;
};

export const checkedApiBodyOrdinalOf: CheckedApiBodyOrdinalOf = (owner, body) => {
  let ordinal = 0;
  let selected: number | null = null;
  for (const endpoint of owner.signatures) {
    if (endpoint.body === body) {
      if (selected !== null) return "duplicate-endpoint";
      if (endpoint.role !== "api-body" || endpoint.declaration !== owner.definition) return "wrong-endpoint";
      selected = ordinal;
    }
    if (endpoint.role === "api-body") ordinal += 1;
  }
  return selected ?? "missing-endpoint";
};

export const checkedClosedClosureTemplateOf: CheckedClosedClosureTemplateOf = (owner, body, scope) =>
  (owner.kind === "ArrowFunction" || owner.kind === "FunctionExpression") && !("role" in owner.tsonic)
  && owner.tsonic.captures.length === 0 && body.captures.length === 0
  && scope.classParameters.length === 0 && scope.methodParameters.length === 0
  && scope.capturedParameters.length === 0 && scope.selfOwners.length === 0
  && checkedCallableBodyOf(owner, body) === owner.tsonic;

export const checkedParameterHeadersOf: CheckedParameterHeadersOf = (callable, body, definitionAt) => {
  switch (callable.kind) {
    case "FunctionDeclaration": case "FunctionExpression": case "ArrowFunction": case "MethodDeclaration":
    case "Constructor": case "GetAccessor": case "SetAccessor":
      break;
    default: return null;
  }
  const headers = callable.parameters.nodes;
  if (!("body" in callable.tsonic) || definitionAt(callable.id) !== body.owner
    || "definition" in callable.tsonic && callable.tsonic.definition !== body.owner
    || callable.tsonic.body !== body.body || callable !== body.root && callable.body !== body.root
    || headers.length !== body.params.length) return null;
  for (let position = 0; position < headers.length; position += 1) {
    const parameter = body.params[position];
    if (parameter === undefined || !Number.isSafeInteger(parameter.local) || parameter.local < 0 || Object.is(parameter.local, -0)) return null;
    const local = body.locals[parameter.local];
    const declaration = local?.declaration;
    const header = headers[position];
    if (local === undefined || !Object.is(local.id, parameter.local) || local.role !== "parameter"
      || declaration?.kind !== "item" || declaration.value.owner !== parameter.declaration
      || header === undefined || header.id !== declaration.value.node || header.parent !== callable.id
      || header.tsonic.parent !== body.owner || definitionAt(header.id) !== parameter.declaration) return null;
    const selected = header.tsonic.declaration;
    if (selected.kind !== "local" || selected.local.body !== body.body || !Object.is(selected.local.local, parameter.local)) return null;
  }
  return headers;
};

const sameEndpoint = (advertised: HirCallableEndpoint, api: HirCallableEndpoint): boolean =>
  advertised.declaration === api.declaration && advertised.role === api.role &&
  Object.is(advertised.signature, api.signature) && advertised.body === api.body;

export const selectedEndpointRoleFaults: SelectedEndpointRoleFaults = (overloaded, advertised, api) => {
  const advertisedFault = overloaded ? advertised.role !== "advertised" : !sameEndpoint(advertised, api);
  const apiFault = api.role === "advertised" || api.role === "api-body" && api.body === null ||
    api.role === "api-signature" && api.body !== null;
  return advertisedFault ? apiFault ? 3 : 1 : apiFault ? 2 : 0;
};

export const isCallableFamilyPair: IsCallableFamilyPair = (advertised, header, api, implementation) =>
  advertised.role === "advertised" && advertised.body === null && api.role === "api-body" && api.body !== null
  && header?.kind === "header" && implementation?.kind === "implementation" && header.family === implementation.family
  && Number.isSafeInteger(header.ordinal) && header.ordinal >= 0 && !Object.is(header.ordinal, -0)
  && header.family.headers[header.ordinal] === advertised.declaration && header.family.implementation === api.declaration;
