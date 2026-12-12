import type { Result, UnitRequest } from "../diag/contract.js";
import { resourceLimitDiagnostic } from "../diag/index.js";
import type { DefId, Origin } from "../ids/contract.js";
import type { BindingVector, Signature, TypeBinding, TypePublicationStop } from "../ir-types/contract.js";
import { admitTypePublicationStep, readSignature, readType, refuseTypeConstruction, substitute, typePublicationRefusalOf } from "../ir-types/index.js";
import type { ProjectIteratorResult } from "./contract.js";
import { constructSignature, finishTypeTransform } from "./signatures.js";

function ready<Value>(value: Value): Result<Value> { return { kind: "ok", value, diagnostics: [] }; }

type Refusal = Extract<Result<never>, { readonly kind: "refused" }>;
type Admit = (work?: number, entries?: number) => TypePublicationStop | null;

function capturedBinding(environment: BindingVector, selected: DefId, admit: Admit,
  stopped: (stop: TypePublicationStop) => Refusal): Result<TypeBinding> {
  for (const family of [environment.classBindings, environment.methodBindings, environment.capturedBindings]) {
    for (let position = 0; position < family.length; ++position) {
      const paid = admit();
      if (paid !== null) return stopped(paid);
      const row = family[position];
      if (row === undefined) throw new TypeError("decls: an alias needs its actual dense enclosing bindings");
      const parameter = row.parameter;
      const identity = admit(selected.length + parameter.length);
      if (identity !== null) return stopped(identity);
      if (parameter === selected) return ready(row);
    }
  }
  throw new TypeError("decls: an alias needs the binding of its actual captured parameter");
}

export const projectIteratorResult: ProjectIteratorResult = (input, request, unit) => {
  const deps = input.declarations;
  const { types, typeWork, typeExpansion } = deps;
  const admit: Admit = (work = 1, entries = 0) => admitTypePublicationStep(typeWork, work, entries);
  const first = admit(8);
  if (first !== null) {
    const prior = typePublicationRefusalOf(typeWork);
    return prior?.kind === "refused" ? prior : refuseTypeConstruction(typeWork, first, request.call.selection.origin, unit);
  }
  const { call, signature } = request;
  const { origin } = call.selection;
  const stopped = (stop: TypePublicationStop): Refusal => refuseTypeConstruction(typeWork, stop, origin, unit);
  if (request.kind !== "iterator-call" || request.value !== "applied" || request.error !== null
    || request.origin.request !== call.unit || request.origin.position.kind !== "result"
    || call.request.bindings.kind !== "instantiated" || signature.kind !== "call"
    || signature.declaration !== call.endpoint.declaration || readSignature(types, signature.id) !== signature)
    throw new TypeError("decls: iterator result projection requires its completed applied declaration signature");
  const observed = readSignature(types, call.original.signature);
  const expected = observed.result;
  let selected = signature.result;
  if (selected === expected) throw new TypeError("decls: an iterator result projection requires a reached alias");
  let environment = call.request.bindings.bindings;
  for (let depth = 0; selected !== expected; ++depth) {
    if (depth >= typeExpansion.maximumDepth) return aliasDepth(unit, origin, typeExpansion.maximumDepth);
    const head = admit();
    if (head !== null) return stopped(head);
    const term = readType(types, selected);
    if (term.kind !== "alias-application")
      throw new TypeError("decls: the selected iterator result must match the actual next result after alias projection");
    const definition = term.declaration;
    const identity = admit(4 + definition.length);
    if (identity !== null) return stopped(identity);
    const marker = input.protectionOf(definition);
    if (marker !== null) return ready({ kind: "protected", marker });
    const reference = input.declarationSourceOf(definition);
    const item = reference?.kind !== "item" || reference.value.owner !== definition ? null : input.nodeOf(reference);
    if (item?.kind !== "TypeAliasDeclaration" || reference?.kind !== "item" || item.id !== reference.value.node)
      throw new TypeError("decls: alias projection requires its actual checked declaration");
    const checked = item.tsonic;
    const body = checked.type;
    if (checked.definition !== definition || body.kind !== "available")
      throw new TypeError("decls: alias projection requires its actual checked declaration and body");
    const scope = deps.bindingScopeOf(definition);
    const parameters = checked.parameters;
    if (scope.classParameters.length !== parameters.length || parameters.length !== term.arguments.length
      || scope.methodParameters.length !== 0 || scope.selfOwners.length !== 0)
      throw new TypeError("decls: alias projection requires every actual ordered declaration binding");
    const retained = admit(1, 6);
    if (retained !== null) return stopped(retained);
    const classBindings: TypeBinding[] = [];
    const capturedBindings: TypeBinding[] = [];
    for (let position = 0; position < parameters.length; ++position) {
      const row = admit(3, 2);
      if (row !== null) return stopped(row);
      const parameter = parameters[position]?.declaration;
      const type = term.arguments[position];
      if (parameter === undefined || type === undefined || parameter !== scope.classParameters[position])
        throw new TypeError("decls: an alias argument must bind its exact declaration parameter");
      classBindings.push({ kind: "bound", parameter, type });
    }
    for (let position = 0; position < scope.capturedParameters.length; ++position) {
      const row = admit(1, 1);
      if (row !== null) return stopped(row);
      const parameter = scope.capturedParameters[position];
      if (parameter === undefined) throw new TypeError("decls: an alias needs its actual captured parameter identity");
      const bound = capturedBinding(environment, parameter, admit, stopped);
      if (bound.kind === "refused") return bound;
      capturedBindings.push(bound.value);
    }
    environment = { classBindings, methodBindings: [], capturedBindings, selfBindings: [] };
    const image = finishTypeTransform(deps, substitute(types, [body.value], environment, typeExpansion, typeWork), origin, unit);
    if (image.kind === "refused") return image;
    const expanded = image.value[0];
    if (expanded === undefined || expanded === selected) throw new TypeError("decls: alias projection needs its actual resolved body type");
    selected = expanded;
  }
  const final = admit(8, 1);
  if (final !== null) return stopped(final);
  const resolved = constructSignature(deps, signatureWithResult(signature, selected), unit, origin);
  if (resolved.kind === "refused") return resolved;
  if (resolved.value !== observed)
    throw new TypeError("decls: the projected iterator signature must match its actual checked application");
  return ready({ kind: "projected", signature: resolved.value });
};

function signatureWithResult(signature: Signature, result: Signature["result"]) {
  const { declaration, owner, composition, kind, typeParameters, receiver, parameters } = signature;
  return { declaration, owner, composition, kind, typeParameters, receiver, parameters, result };
}

function aliasDepth(unit: UnitRequest, origin: Origin, maximum: number): Refusal {
  return { kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "decls", limit: "type expansion depth", maximum,
    site: { kind: "source", origin }, unit: { request: unit, position: { kind: "result" } } })] };
}
