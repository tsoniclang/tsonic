import { throwInvariant } from "../diag/index.js";
import type { RawTypeId, TyId } from "../ids/contract.js";
import { admitTypePublicationStep, readType } from "../ir-types/index.js";
import { sameSource } from "./bindings.js";
import type { NativeArrayApplicationSource, RawNodeRef, RawTypeForm } from "./contract.js";
import { convertRawType } from "./type-conversion.js";
import type { ConversionResult, TypeConversion } from "./type-conversion.js";

type ArrayForm = Extract<RawTypeForm, { readonly kind: "declared" | "merged-interface-dependency" }>;

function invalid(): never {
  return throwInvariant({ owner: "front", query: null, origin: null,
    message: "A selected native array application needs its own captured declaration group and sole operand argument." });
}

export function withNativeArrayApplication<Value>(conversion: TypeConversion, form: ArrayForm, receiverType: RawTypeId,
  receiver: RawNodeRef, finish: (application: NativeArrayApplicationSource["application"], carrier: TyId, element: TyId, readonly: boolean) => Value,
): ConversionResult<Value> {
  const stop = admitTypePublicationStep(conversion.typeWork);
  if (stop !== null) return stop;
  if (form.arguments.length !== 1 || form.nativeArrayReadonly === null) return invalid();
  let application: NativeArrayApplicationSource["application"];
  let argument: RawTypeId;
  if (form.kind === "declared") {
    const slot = form.arguments[0];
    if (form.facet !== "instance" || slot?.scope !== "local" || slot.argument.kind !== "available" || form.parameters.length !== 1
      || !sameSource(form.parameters[0], slot.parameter)) return invalid();
    argument = slot.argument.value;
    application = { kind: "single", declaration: conversion.deps.definitionOf(form.declaration),
      parameter: conversion.deps.definitionOf(slot.parameter) };
  } else {
    const slot = form.group.evidence.slots[0];
    const source = form.arguments[0];
    if (conversion.raw.types.interfaceGroups[form.group.ordinal] !== form.group || form.group.evidence.slots.length !== 1
      || slot?.scope !== "local" || source === undefined) return invalid();
    argument = source;
    application = { kind: "group", evidence: form.group.evidence };
  }
  const argumentSite = admitTypePublicationStep(conversion.typeWork);
  if (argumentSite !== null) return argumentSite;
  const actual = conversion.raw.types.types[argument];
  const component = actual === undefined ? undefined : conversion.raw.types.components[actual.component];
  if (actual?.id !== argument || !sameSource(component?.root, receiver) ||
    component?.path?.step.kind !== "argument-place" || component.path.step.index !== 0 || component.path.prefix !== null) return invalid();
  const element = convertRawType(conversion, argument);
  if (element.kind === "unavailable") return invalid();
  if (element.kind !== "complete") return element;
  const source = convertRawType(conversion, receiverType);
  if (source.kind === "unavailable") return invalid();
  if (source.kind !== "complete") return source;
  const carrier = readType(conversion.deps.types, source.value.type);
  if (carrier.kind !== "array" || carrier.readonly !== form.nativeArrayReadonly || carrier.element !== element.value.type) return invalid();
  return { kind: "complete", value: finish(application, source.value.type, element.value.type, carrier.readonly) };
}
