import type { BodyId, DefId, ItemNodeRef, LocalRef, NodeRef, TyId } from "../ids/contract.js";
import type { HirBody } from "../ir-hir/contract.js";
import { checkedCallableBodyOf } from "../ir-hir/index.js";
import type { TypePublicationStop } from "../ir-types/contract.js";
import { admitTypePublicationStep, readSignature, readType } from "../ir-types/index.js";
import type { InferenceInputs } from "./contract.js";

export interface ContextualFormal {
  readonly position: number;
  readonly declaration: ItemNodeRef;
  readonly local: LocalRef;
  readonly original: TyId;
}

export interface CallCallbackContext {
  readonly at: NodeRef;
  readonly argument: number;
  readonly source: NodeRef;
  readonly child: BodyId;
  readonly declaration: DefId;
  readonly formals: readonly ContextualFormal[];
}

export function callCallbackContext(deps: InferenceInputs, parent: HirBody, child: HirBody):
  CallCallbackContext | TypePublicationStop | null {
  const admit = (work: number, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const entered = admit(1 + child.owner.length);
  if (entered !== null) return entered;
  const creator = deps.itemOf(child.owner);
  if (creator.kind !== "ArrowFunction" && creator.kind !== "FunctionExpression") return null;
  if (creator.parent === null || deps.cuts.syntax(creator) !== null || deps.structuralCuts.body(child.body)) return null;
  const occurrence = admit(2 + parent.body.length, 2);
  if (occurrence !== null) return occurrence;
  const at: NodeRef = { body: parent.body, node: creator.parent };
  const source: NodeRef = { body: parent.body, node: creator.id };
  const node = deps.checkedNodeOf({ kind: "body", value: at });
  if (node?.kind !== "CallExpression" || deps.cuts.syntax(node) !== null) return null;
  const read = admit(4);
  if (read !== null) return read;
  const application = node.tsonic.application;
  if (application.kind !== "available" || application.value.kind !== "call"
    || application.value.candidates.kind !== "available" || application.value.resolvedSignature.kind !== "available") return null;
  const selected = application.value;
  const candidates = application.value.candidates.value;
  const inventory = parent.candidateLists[candidates];
  const candidate = inventory?.id === candidates && inventory.candidates.length === 1 ? inventory.candidates[0] : undefined;
  if (candidate?.appliedSignature.kind !== "available" || candidate.appliedSignature.value !== application.value.resolvedSignature.value) return null;
  const definition = candidate.declaration;
  const header = admit(1 + definition.length);
  if (header !== null) return header;
  if (deps.structuralCuts.declaration(definition)) return null;
  const declaration = deps.itemOf(definition);
  const receiver = selected.receiver;
  if (declaration.kind !== (receiver === null ? "FunctionDeclaration" : "MethodDeclaration")
    || declaration.tsonic.definition !== definition) return null;
  const scope = deps.bindingScopeOf(definition);
  if (receiver !== null && scope.classParameters.length === 0) return null;
  if (receiver === null) {
    const callee = admit(3);
    if (callee !== null) return callee;
    if (candidate.conditionalFailure.kind !== "available" || candidate.conditionalFailure.value !== null
      || node.expression.kind !== "Identifier" || node.expression.tsonic.role !== "value") return null;
    const named = node.expression.tsonic.resolution;
    if (named.kind !== "declarations" || named.definitions.length !== 1 || named.definitions[0] !== definition) return null;
  }
  const sources = selected.arguments;
  let argument = -1;
  for (let position = 0; position < sources.length; ++position) {
    const paid = admit(1);
    if (paid !== null) return paid;
    const actual = sources[position];
    if (actual?.kind === "value" && actual.expression === creator.id) {
      if (argument !== -1) return null;
      argument = position;
    }
  }
  if (argument === -1 || deps.checkedNodeOf({ kind: "body", value: source }) !== creator) return null;
  const callable = checkedCallableBodyOf(creator, child);
  if (typeof callable === "string" || child.asynchronous || child.generator) return null;
  const callableRead = admit(3);
  if (callableRead !== null) return callableRead;
  const actual = callable.signatures.length === 1 ? callable.signatures[0] : undefined;
  const authored = declaration.tsonic.signatures.length === 1 ? declaration.tsonic.signatures[0] : undefined;
  if (actual?.body !== child.body || actual.declaration !== child.owner || authored?.declaration !== definition) return null;
  const original = readSignature(deps.types, authored.signature);
  const required = original.parameters[argument];
  if (required?.kind !== "required" || required.passing !== "by-value" || original.kind !== "call") return null;
  const typeRead = admit(2);
  if (typeRead !== null) return typeRead;
  const carrier = readType(deps.types, required.type);
  if (carrier.kind !== "callable" || carrier.calls.length !== 1 || carrier.calls[0] === undefined) return null;
  const formalSignature = readSignature(deps.types, carrier.calls[0]);
  const actualSignature = readSignature(deps.types, actual.signature);
  if (formalSignature.kind !== "call" || actualSignature.kind !== "call" || actualSignature.declaration !== child.owner
    || actualSignature.parameters.length !== child.params.length || formalSignature.parameters.length !== child.params.length) return null;
  let formals: ContextualFormal[] | null = null;
  for (let position = 0; position < child.params.length; ++position) {
    const row = admit(5);
    if (row !== null) return row;
    const parameter = child.params[position];
    const required = formalSignature.parameters[position];
    const checked = actualSignature.parameters[position];
    if (parameter === undefined || parameter.role !== "required" || parameter.initializer !== null || parameter.passing !== "by-value"
      || required?.kind !== "required" || required.passing !== "by-value" || checked?.kind !== "required"
      || checked.declaration !== parameter.declaration || checked.passing !== parameter.passing) continue;
    if (receiver !== null) {
      const type = readType(deps.types, required.type);
      if (type.kind !== "param") continue;
      const identity = admit(1 + type.parameter.length + parameter.declaration.length + scope.classParameters.length);
      if (identity !== null) return identity;
      if (!scope.classParameters.includes(type.parameter)) continue;
    } else {
      const identity = admit(1 + parameter.declaration.length);
      if (identity !== null) return identity;
    }
    const parameterNode = deps.itemOf(parameter.declaration);
    const local = child.locals[parameter.local];
    const name = local?.declaration;
    if (parameterNode.kind !== "Parameter" || parameterNode.type !== null || parameterNode.initializer !== null
      || parameterNode.tsonic.parent !== child.owner || parameterNode.tsonic.declaration.kind !== "local"
      || parameterNode.tsonic.declaration.local.body !== child.body || parameterNode.tsonic.declaration.local.local !== parameter.local
      || local === undefined || name?.kind !== "item" || name.value.owner !== parameter.declaration || name.value.node !== parameterNode.id
      || local.checkerSlot.kind !== "available" || local.checkerSlot.value !== checked.type) continue;
    const retain = admit(2, formals === null ? 3 : 2);
    if (retain !== null) return retain;
    (formals ??= []).push({ position, declaration: name.value, local: parameterNode.tsonic.declaration.local, original: checked.type });
  }
  const end = admit(1, formals === null ? 2 : 1);
  return end ?? { at, source, argument, child: child.body, declaration: definition, formals: formals ?? [] };
}
