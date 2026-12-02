import type { NodeId, TyId } from "../ids/contract.js";
import { decodeDefId } from "../ids/index.js";
import type * as Hir from "../ir-hir/contract.js";
import { unparenthesizedExpression } from "../ir-hir/index.js";
import type { TypeBinding } from "../ir-types/contract.js";
import { admitTypePublicationStep, readType } from "../ir-types/index.js";
import { directChildOf, sameSource, sourceOccurrence } from "./bindings.js";
import type { RawCallCandidate, RawNodeRef } from "./contract.js";
import { convertRawType } from "./type-conversion.js";
import type { ConversionResult, TypeConversion } from "./type-conversion.js";

function fail(message: string): never {
  throw new TypeError("front: " + message);
}

export interface CheckedCallSource {
  readonly callee: Hir.Expression<Hir.CheckedPhase>;
  readonly readReceiver: (node: NodeId) => ConversionResult<Hir.CapturedFact<TyId>>;
}

export function projectReceiverBindings(conversion: TypeConversion, application: Extract<RawCallCandidate["application"], { readonly kind: "call" }>,
  receiver: RawNodeRef, original: RawNodeRef, argumentBindings: readonly TypeBinding[], checked: CheckedCallSource,
): ConversionResult<Hir.HirCandidate["bindings"]> {
  const { deps, raw, typeWork } = conversion;
  const unavailable = (): ConversionResult<Hir.HirCandidate["bindings"]> =>
    ({ kind: "complete", value: { kind: "unavailable", reason: "missing-original-component", causes: [] } });
  const first = admitTypePublicationStep(typeWork, 5);
  if (first !== null) return first;
  const callee = unparenthesizedExpression<Hir.CheckedPhase>(checked.callee);
  if ((callee.kind !== "PropertyAccessExpression" && callee.kind !== "ElementAccessExpression")
    || callee.tsonic.role !== "value" || !sameSource(receiver, { module: raw.module, node: callee.expression.id }))
    return fail("a selected receiver must be the actual authored callee operand");
  const member = deps.definitionOf(original);
  const origins = callee.tsonic.origins;
  let found = false;
  if (origins.kind === "available") for (let index = 0; index < origins.value.length; index += 1) {
    const read = admitTypePublicationStep(typeWork);
    if (read !== null) return read;
    const origin = origins.value[index];
    if (origin?.kind !== "declared") continue;
    const identity = admitTypePublicationStep(typeWork, member.length + origin.declaration.length);
    if (identity !== null) return identity;
    if (origin.declaration === member) { found = true; break; }
  }
  if (!found) return fail("a selected receiver call must retain the actual checked member");
  const checkedType = checked.readReceiver(receiver.node);
  if (checkedType.kind !== "complete") return checkedType;
  if (checkedType.value.kind !== "available") return unavailable();
  const type = checkedType.value.value;
  const term = readType(deps.types, type);
  const classOwner = application.classOwner;
  if (classOwner === null) {
    if (application.classArguments.length !== 0) return fail("a class argument must retain its actual receiver class");
    return unavailable();
  }
  const readClass = admitTypePublicationStep(typeWork, 4);
  if (readClass !== null) return readClass;
  const classSource = sourceOccurrence(deps, classOwner);
  const owner = deps.definitionOf(classOwner);
  if ((classSource?.kind !== "ClassDeclaration" && classSource?.kind !== "ClassExpression")
    || term.kind !== "declared" && term.kind !== "self"
    || (term.kind === "declared" ? term.definition !== owner : term.owner !== owner))
    return fail("a selected class application must retain the actual checked receiver class");
  const staticReceiver = term.kind === "declared" && term.facet === "value";
  const arguments_ = application.classArguments;
  if (term.kind === "declared" && !staticReceiver && arguments_.length !== term.arguments.length)
    return fail("a selected class application must retain every actual checked receiver argument");
  const scope = admitTypePublicationStep(typeWork, 3 + owner.length + member.length);
  if (scope !== null) return scope;
  const declaration = sourceOccurrence(deps, original);
  const classPath = decodeDefId(owner);
  const fullScope = declaration?.kind === "MethodDeclaration" && original.module === classOwner.module && declaration.parent === classOwner.node
    && classPath.kind === "decoded" && classPath.value.segments.length === 1;
  const reserve = fullScope ? admitTypePublicationStep(typeWork, 0, staticReceiver ? 5 : 6) : null;
  if (reserve !== null) return reserve;
  const classBindings: TypeBinding[] | null = fullScope ? [] : null;
  for (let index = 0; index < arguments_.length; index += 1) {
    const read = admitTypePublicationStep(typeWork, 6, classBindings !== null && !staticReceiver ? 1 : 0);
    if (read !== null) return read;
    const argument = arguments_[index];
    if (argument === undefined || argument.scope !== "local" || argument.argument.kind !== "available"
      || argument.explicitTypeNode !== null || !sameSource(argument.declaration, argument.parameter))
      return fail("a receiver class argument must retain its actual original binder");
    const binder = argument.parameter;
    const parameter = deps.definitionOf(binder);
    const paid = admitTypePublicationStep(typeWork, parameter.length + owner.length);
    if (paid !== null) return paid;
    if (binder.module !== classOwner.module || !directChildOf(parameter, owner))
      return fail("a receiver class argument must name a parameter of the actual class");
    const rawType = raw.types.types[argument.argument.value];
    const component = rawType === undefined ? undefined : raw.types.components[rawType.component];
    const slot = component?.path?.step;
    if (rawType?.id !== argument.argument.value || !sameSource(component?.root, application.invocation)
      || component?.path?.prefix !== null || slot?.kind !== "type-argument" || slot.index !== index || !sameSource(slot.declaration, binder))
      return fail("a receiver class argument must retain its actual invocation and slot");
    const image = convertRawType(conversion, rawType.id);
    if (image.kind === "unavailable") return fail("a receiver class argument requires its actual checked value");
    if (image.kind !== "complete") return image;
    const selected = image.value.type;
    const actual = readType(deps.types, selected);
    if (term.kind === "self" ? actual.kind !== "param" || actual.parameter !== parameter
      : !staticReceiver && term.arguments[index] !== selected)
      return fail("a receiver class argument must agree with its actual checked receiver type");
    if (!staticReceiver) classBindings?.push({ kind: "bound", parameter, type: selected });
  }
  if (classBindings === null) return unavailable();
  return { kind: "complete", value: { kind: "available", value: { classBindings,
    methodBindings: argumentBindings, capturedBindings: [], selfBindings: staticReceiver ? [] : [{ kind: "bound", owner, type }] } } };
}
