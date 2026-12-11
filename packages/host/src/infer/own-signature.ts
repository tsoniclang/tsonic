import type { CheckedBinding, HirBody, HirNode } from "../ir-hir/contract.js";
import { checkedApiBodyOrdinalOf, checkedCallableBodyOf } from "../ir-hir/index.js";
import type { DefId, TyId } from "../ids/contract.js";
import { decodeBodyId } from "../ids/index.js";
import type { TypeInterner } from "../ir-types/contract.js";
import { readSignature, readType } from "../ir-types/index.js";
import type { DeclaredSignatureRequest, InferenceInputs } from "./contract.js";
import { callerDefect, notInferredYet } from "./frontier.js";

export function isLayoutOperand(body: HirBody): boolean {
  const decoded = decodeBodyId(body.body);
  return decoded.kind === "decoded" && decoded.value.role === "layout-operand";
}

export function layoutOperandCompletion(types: TypeInterner, node: HirNode, operand: TyId): TyId | null {
  const checked = node.tsonic;
  if (checked === null) return null;
  const value = "value" in checked ? checked.value : checked;
  if (!("views" in value)) return null;
  const context = value.views.contextual;
  if (context.kind !== "available" || context.value === null) return null;
  const source = readType(types, operand);
  return source.kind === "literal" && source.base === context.value ? context.value : operand;
}

export function bindingDefaultOf(body: HirBody, owner: HirNode): CheckedBinding | null {
  if (owner.kind !== "BindingElement" || owner.initializer !== body.root || owner.tsonic.declaration === null) return null;
  const identity = decodeBodyId(body.body);
  return identity.kind === "decoded" && identity.value.owner === body.owner && identity.value.role === "initializer"
    && identity.value.ordinal === 0 ? owner.tsonic : null;
}

export function isClassStaticInitializer(body: HirBody, owner: HirNode, port: string): boolean {
  if (owner.kind !== "ClassStaticBlockDeclaration") return false;
  const identity = decodeBodyId(body.body);
  if (owner.tsonic.definition !== body.owner || owner.tsonic.body !== body.body || owner.body !== body.root
    || identity.kind !== "decoded" || identity.value.owner !== body.owner || identity.value.role !== "class-static-initializer"
    || identity.value.ordinal !== 0 || body.params.length !== 0)
    return callerDefect(port, "a class static initializer must retain its actual checked block and owner");
  return true;
}

export function authoredInitializerOf(body: HirBody, owner: HirNode | null):
  Extract<HirNode, { readonly kind: "Parameter" | "VariableDeclaration" | "PropertyDeclaration" | "EnumMember" }> | null {
  return owner !== null && (owner.kind === "Parameter" || owner.kind === "VariableDeclaration" || owner.kind === "PropertyDeclaration" || owner.kind === "EnumMember")
    && "initializer" in owner.tsonic && owner.tsonic.initializer === body.body ? owner : null;
}

export function checkedInferredDefaultFormal(body: HirBody, index: number, definition: DefId, initializer: HirBody["body"],
  declaration: Extract<HirNode, { readonly kind: "Parameter" }>, port: string): HirBody["locals"][number] {
  const formal = body.params[index];
  if (formal?.role !== "default" || formal.passing !== "by-value" || formal.declaration !== definition || formal.initializer !== initializer)
    return callerDefect(port, "an inferred default must retain its own formal and initializer");
  const local = body.locals[formal.local];
  const component = local?.declaration;
  if (local === undefined || !Object.is(local.id, formal.local) || local.role !== "parameter" || component?.kind !== "item"
    || component.value.owner !== definition || component.value.node !== declaration.id
    || declaration.tsonic.initializer !== initializer || declaration.tsonic.declaration.kind !== "local"
    || declaration.tsonic.declaration.local.body !== body.body || !Object.is(declaration.tsonic.declaration.local.local, local.id))
    return callerDefect(port, "an inferred default must retain its original checked parameter slot");
  return local;
}

export function ownSignatureRequest(body: HirBody, owner: HirNode | null, port: string,
  ownDefinitions: ReadonlySet<DefId>): DeclaredSignatureRequest | null {
  if (owner === null || owner.kind === "SourceFile" || isClassStaticInitializer(body, owner, port)) return null;
  if (bindingDefaultOf(body, owner) !== null) return null;
  if (authoredInitializerOf(body, owner) !== null) return null;
  const callable = checkedCallableBodyOf(owner, body);
  if (callable === "not-callable")
    return notInferredYet(port, `a body owned by a ${owner.kind}`, owner.origin);
  if (callable === "wrong-body") return callerDefect(port, "a signature request must retain the actual authored callable body and owner");
  if (ownDefinitions.has(body.owner))
    return null;
  const ordinal = checkedApiBodyOrdinalOf(callable, body.body);
  if (typeof ordinal !== "number") return callerDefect(port, `a callable body must request its own unique executing endpoint: ${ordinal}`);
  return { kind: "declaredSignatureOf",
    request: { definition: callable.definition, endpoint: "api-body", ordinal, bindings: { kind: "parametric" } } };
}

export function checkedVoidCompletion(deps: InferenceInputs, body: HirBody): TyId | null {
  const owner = deps.itemOf(body.owner);
  if (owner.kind !== "FunctionDeclaration" && owner.kind !== "FunctionExpression" && owner.kind !== "ArrowFunction"
    && owner.kind !== "MethodDeclaration" && owner.kind !== "GetAccessor"
    || owner.type !== null || body.root.kind !== "Block") return null;
  const callable = checkedCallableBodyOf(owner, body);
  if (typeof callable === "string" || callable.signatures.length !== 1 || checkedApiBodyOrdinalOf(callable, body.body) !== 0) return null;
  const endpoint = callable.signatures[0];
  if (endpoint === undefined) return null;
  const signature = readSignature(deps.types, endpoint.signature);
  if (signature.kind !== "call" || signature.declaration !== endpoint.declaration) return null;
  const result = readType(deps.types, signature.result);
  return result.kind === "intrinsic" && result.intrinsic === "void" ? signature.result : null;
}
