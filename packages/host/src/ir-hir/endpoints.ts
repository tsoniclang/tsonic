import { decodeBodyId, encodeKey } from "../ids/index.js";
import type { DefId, TyId } from "../ids/contract.js";
import { isNativeIntegerPrimitive } from "../ir-types/index.js";
import type { CheckedNamespaceCallDesignatorOf } from "./contract.js";
import type { CallableEndpointKey, CheckedApiBodyOrdinalOf, CheckedCallableBodyOf, CheckedLocalFreeClosureTemplateOf, CheckedParameterHeadersOf, CheckedPhase, CheckedValueCallOperandOf, HasOverloadEndpoints, HirCallableEndpoint, IsCallableFamilyPair, IsCalleeWrapper, NativeConstructorArgumentsOf, ReadCallableTypeSignature, SelectedEndpointRoleFaults } from "./contract.js";

export const callableEndpointKey: CallableEndpointKey = endpoint =>
  encodeKey([endpoint.declaration, endpoint.role, endpoint.signature, endpoint.body]);

export const nativeConstructorArgumentsOf: NativeConstructorArgumentsOf = (input, admit) => {
  const entered = admit(4, 0);
  if (entered !== null) return { kind: "resource-stop", stop: entered };
  const { at, syntax, candidate, original, applied, terms, operandType } = input;
  const checked = (): { readonly kind: "checked" } => ({ kind: "checked" });
  const application = syntax.tsonic.application;
  if (syntax.id !== at.node || syntax.typeArguments !== null || application.kind !== "available"
    || application.value.kind !== "construct" || application.value.selection === null) return checked();
  const { selection, arguments: args } = application.value;
  const receipt = admit(12, 0);
  if (receipt !== null) return { kind: "resource-stop", stop: receipt };
  if (candidate.ordinal !== 0 || candidate.appliedSignature.kind !== "available" || candidate.appliedSignature.value !== applied.id
    || candidate.bindings.kind !== "available" || candidate.conditionalFailure.kind !== "available" || candidate.conditionalFailure.value !== null
    || applied.kind !== "construct" || applied.result !== selection.instance || original.kind !== "construct"
    || original.id !== selection.originalSignature || original.declaration !== selection.originalOwner.owner || candidate.declaration !== original.declaration
    || original.owner?.kind !== "item" || original.owner.value.owner !== selection.originalOwner.owner
    || original.owner.value.node !== selection.originalOwner.node || candidate.contributions.length === 0) return checked();
  const reached = admit(2 + selection.targetClass.owner.length, 0);
  if (reached !== null) return { kind: "resource-stop", stop: reached };
  const instance = terms[selection.instance];
  const { classBindings, methodBindings, selfBindings } = candidate.bindings.value;
  if (instance?.kind !== "declared" || instance.facet !== "instance" || instance.extent !== null || instance.definition !== selection.targetClass.owner
    || classBindings.length !== instance.arguments.length || methodBindings.length !== 0 || selfBindings.length !== 1) return checked();
  const self = selfBindings[0];
  if (self?.kind !== "bound" || self.owner !== instance.definition || self.type !== selection.instance) return checked();
  const setup = admit(1, 1);
  if (setup !== null) return { kind: "resource-stop", stop: setup };
  const solved = new Map<DefId, { readonly checked: TyId; native: TyId | null | undefined }>();
  for (let position = 0; position < classBindings.length; position += 1) {
    const row = admit(2, 0);
    if (row !== null) return { kind: "resource-stop", stop: row };
    const binding = classBindings[position];
    const checkedType = instance.arguments[position];
    if (binding?.kind !== "bound" || checkedType === undefined || binding.type !== checkedType) return checked();
    const parameter = binding.parameter;
    const bind = admit(1 + parameter.length, 2);
    if (bind !== null) return { kind: "resource-stop", stop: bind };
    if (solved.has(parameter)) return checked();
    solved.set(parameter, { checked: checkedType, native: undefined });
  }
  let changed = 0;
  for (let position = 0; position < candidate.contributions.length; position += 1) {
    const room = admit(1, 0);
    if (room !== null) return { kind: "resource-stop", stop: room };
    const contribution = candidate.contributions[position];
    if (contribution === undefined) return checked();
    const parameter = contribution.parameter;
    const identifier = admit(3 + parameter.length, 0);
    if (identifier !== null) return { kind: "resource-stop", stop: identifier };
    const selected = solved.get(parameter);
    if (selected === undefined || selected.native === null) continue;
    const { source, component } = contribution;
    const path = component.path[0];
    let native: TyId | null = null;
    if (contribution.role === "argument" && source.kind === "body" && source.value.body === at.body
      && component.root.kind === "item" && component.root.value.owner === original.owner.value.owner
      && component.root.value.node === original.owner.value.node && component.path.length === 1
      && path?.kind === "parameter" && path.signature === original.id && Number.isSafeInteger(path.index)
      && path.index >= 0 && !Object.is(path.index, -0) && contribution.type.kind === "available") {
      const fields = admit(5, 0);
      if (fields !== null) return { kind: "resource-stop", stop: fields };
      const formal = original.parameters[path.index];
      const erased = applied.parameters[path.index];
      const argument = args[path.index];
      if (formal?.kind === "required" && formal.passing === "by-value" && erased?.kind === "required"
        && erased.passing === "by-value" && erased.declaration === formal.declaration && argument?.kind === "value"
        && argument.expression === source.value.node && erased.type === contribution.type.value && erased.type === selected.checked) {
        const binder = terms[formal.type];
        const checkedType = terms[erased.type];
        if (binder?.kind === "param" && binder.parameter === parameter) {
          const actual = operandType(path.index, source.value);
          if (actual === erased.type) native = actual;
          else if (actual !== null && checkedType?.kind === "primitive" && checkedType.primitive === "float64") {
            const read = admit(1, 0);
            if (read !== null) return { kind: "resource-stop", stop: read };
            const actualType = terms[actual];
            if (actualType?.kind === "primitive" && isNativeIntegerPrimitive(actualType.primitive)) native = actual;
          }
        }
      }
    }
    if (selected.native === undefined) {
      selected.native = native;
      if (native !== null && native !== selected.checked) changed += 1;
    } else if (selected.native !== native) {
      if (selected.native !== selected.checked) changed -= 1;
      selected.native = null;
    }
  }
  if (changed === 0) return checked();
  const reserve = admit(1 + solved.size, 1 + solved.size);
  if (reserve !== null) return { kind: "resource-stop", stop: reserve };
  const refined: TyId[] = [];
  for (const value of solved.values()) {
    refined.push(value.native ?? value.checked);
  }
  return { kind: "refined", arguments: refined };
};

export const isCalleeWrapper: IsCalleeWrapper = node => node.kind === "ParenthesizedExpression" || node.kind === "NonNullExpression"
  || node.kind === "AsExpression" || node.kind === "TypeAssertionExpression" || node.kind === "SatisfiesExpression";

export const checkedNamespaceCallDesignatorOf: CheckedNamespaceCallDesignatorOf = call => {
  const callee = call.expression;
  if (call.questionDotToken !== null || callee.kind !== "PropertyAccessExpression" || callee.questionDotToken !== null) return null;
  const application = call.tsonic.application;
  if (application.kind !== "available" || application.value.kind !== "call" || application.value.receiver !== null
    || application.value.valueOperand !== null || application.value.authoredOffers === null) return null;
  const qualifier = callee.expression;
  return qualifier.kind === "Identifier" && qualifier.tsonic.role === "value" && qualifier.tsonic.resolution.kind === "binding"
    && callee.name.kind === "Identifier" && callee.tsonic.role === "value" ? callee : null;
};

export const checkedValueCallOperandOf: CheckedValueCallOperandOf = (root, admit, storedName) => {
  let expression = root;
  for (;;) {
    if (!admit(1)) return null;
    if (!isCalleeWrapper<CheckedPhase>(expression)) break;
    expression = expression.expression;
  }
  switch (expression.kind) {
    case "Identifier": {
      const name = expression.tsonic;
      if (name.role !== "value") return null;
      return storedName(name.resolution) ? root.id : null;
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

export const checkedLocalFreeClosureTemplateOf: CheckedLocalFreeClosureTemplateOf = (owner, body, scope) =>
  (owner.kind === "ArrowFunction" || owner.kind === "FunctionExpression") && !("role" in owner.tsonic)
  && owner.tsonic.captures.length === 0 && body.captures.length === 0
  && scope.methodParameters.length === 0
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
