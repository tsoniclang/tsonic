import type { NodeId, RawComponentId, RawSignatureId, RawTypeId, TyId } from "../ids/contract.js";
import { decodeDefId } from "../ids/index.js";
import type * as Hir from "../ir-hir/contract.js";
import type { ComponentSelector, Signature, TypeBinding } from "../ir-types/contract.js";
import { admitTypePublicationStep, readSignature, readType } from "../ir-types/index.js";
import type { RawArgumentBinding, RawCallCandidate, RawCallSelection, RawCallableAssociation, RawCheckedType, RawComponent, RawConstraint, RawDiagnosticReference, RawLexicalCallee, RawNodeRef, RawSignature } from "./contract.js";
import { directChildOf, sameSource, sourceOccurrence } from "./bindings.js";
import { callableFieldOf, namespaceCallQualifier, projectLexicalCallBindings, projectReceiverBindings } from "./lower-call-receiver.js";
import type { CheckedCallSource } from "./lower-call-receiver.js";
import { convertRawType, originalCallableSignature, rawSignatureParameter, signatureOf } from "./type-conversion.js";
import type { ConversionResult, TypeConversion } from "./type-conversion.js";

function fail(message: string): never {
  throw new TypeError("front: " + message);
}

function typeOf(conversion: TypeConversion, id: RawTypeId): ConversionResult<TyId> {
  const type = convertRawType(conversion, id);
  if (type.kind === "unavailable") return fail("a selected call requires its actual captured binding or contribution type");
  return type.kind === "complete" ? { kind: "complete", value: type.value.type } : type;
}

type RawCall = Extract<RawCallSelection, { readonly kind: "applicable" }>;
type RejectedCall = Extract<RawCallSelection, { readonly kind: "conditional-candidates" }>;
type Call = Hir.CallExpression<Hir.SyntaxPhase>;
type Construction = Hir.NewExpression<Hir.SyntaxPhase>;

export function constructionMode(node: Call | Construction): "call" | "construct" | "base-initialization" {
  return node.kind === "NewExpression" ? "construct" : node.expression.kind === "SuperKeyword" ? "base-initialization" : "call";
}

function verifyAuthoredSlots(conversion: TypeConversion, node: Call | Construction, candidate: RawCallCandidate): ConversionResult<void> {
  const { deps, raw } = conversion;
  const invocation = { module: raw.module, node: node.id };
  if (candidate.application.kind !== constructionMode(node)
    || !sameSource(candidate.application.invocation, invocation)
    || !sameSource(candidate.application.callee, { module: raw.module, node: node.expression.id }))
    return fail("a call candidate must retain its actual invocation and callee");
  const authoredArguments = node.arguments?.nodes;
  if (candidate.sourceArguments.length !== (authoredArguments?.length ?? 0))
    return fail("a call candidate must retain every actual authored argument");
  if (authoredArguments === undefined) return { kind: "complete", value: undefined };
  for (let index = 0; index < authoredArguments.length; index += 1) {
    const stop = admitTypePublicationStep(deps.typeWork);
    if (stop !== null) return stop;
    const syntax = authoredArguments[index];
    if (syntax === undefined) return fail("a call candidate must retain every actual authored argument");
    const authored = candidate.sourceArguments[index];
    const operand = syntax.kind === "SpreadElement" ? syntax.expression : syntax;
    if (authored?.kind !== (syntax.kind === "SpreadElement" ? "spread" : "value")
      || !sameSource(authored.occurrence, { module: raw.module, node: syntax.id })
      || !sameSource(authored.expression, { module: raw.module, node: operand.id }))
      return fail("a call candidate must retain the actual authored slot and operand");
  }
  return { kind: "complete", value: undefined };
}

type ContextualSlot = Extract<ComponentSelector, { readonly kind: "tuple-element" | "type-argument" | "array-element" }>;

type ProjectionRoot = { readonly kind: "result"; readonly signature: RawSignatureId; readonly source: RawComponentId }
  | { readonly kind: "parameter"; readonly signature: RawSignatureId; readonly index: number };

function inferenceProjectionPath(conversion: TypeConversion, source: RawComponent, formal: RawComponent,
  root: ProjectionRoot): ConversionResult<{ readonly slots: readonly ContextualSlot[]; readonly classSlot: boolean }> {
  const { raw, typeWork, deps } = conversion;
  const slots: ContextualSlot[] = [];
  let classSlot = false;
  let from = source;
  let to = formal;
  while (true) {
    const stop = admitTypePublicationStep(typeWork, 2);
    if (stop !== null) return stop;
    const sourcePath = from.path;
    const formalPath = to.path;
    const sourceStep = sourcePath?.step;
    const formalStep = formalPath?.step;
    if (sourceStep?.kind !== "tuple-element" && sourceStep?.kind !== "type-argument" && sourceStep?.kind !== "element"
      || formalStep?.kind !== sourceStep.kind
      || ((sourceStep.kind === "tuple-element" || sourceStep.kind === "type-argument")
        && (!("index" in formalStep) || formalStep.index !== sourceStep.index
          || !Number.isSafeInteger(sourceStep.index) || sourceStep.index < 0 || Object.is(sourceStep.index, -0)))
      || sourcePath === null || formalPath === null
      || (sourcePath.prefix !== null && sourcePath.prefix >= from.id) || formalPath.prefix === null || formalPath.prefix >= to.id)
      return fail(sourceStep?.kind === "tuple-element" ? "a contextual tuple contribution must retain matching ordered source and formal slots"
        : "a contextual result contribution must retain matching ordered source and formal slots");
    const retain = admitTypePublicationStep(typeWork, sourcePath.prefix === null ? 1 : 2, 1);
    if (retain !== null) return retain;
    if (sourceStep.kind === "type-argument") {
      const paid = admitTypePublicationStep(typeWork, 2);
      if (paid !== null) return paid;
      if (formalStep.kind !== "type-argument" || !sameSource(formalStep.declaration, sourceStep.declaration))
        return fail("a contextual class contribution must retain the same actual type parameter on both routes");
      slots.push({ kind: "type-argument", declaration: deps.definitionOf(sourceStep.declaration), index: sourceStep.index });
      classSlot = true;
    } else if (sourceStep.kind === "tuple-element") slots.push({ kind: "tuple-element", index: sourceStep.index });
    else slots.push({ kind: "array-element" });
    const formalParent = raw.types.components[formalPath.prefix];
    if (formalParent?.id !== formalPath.prefix || !sameSource(formalParent.root, formal.root))
      return fail("a contextual result contribution must retain its actual source and formal roots");
    to = formalParent;
    if (sourcePath.prefix === null) {
      if (root.kind === "result") return fail("a contextual result path must start at its actual selected inference source");
      break;
    }
    const sourceParent = raw.types.components[sourcePath.prefix];
    if (sourceParent?.id !== sourcePath.prefix || !sameSource(sourceParent.root, source.root))
      return fail("a contextual result contribution must retain its actual source and formal roots");
    if (root.kind === "result" && sourceParent.id === root.source) break;
    from = sourceParent;
  }
  const step = to.path?.step;
  if (to.path?.prefix !== null || step?.kind !== root.kind || step.signature !== root.signature
    || root.kind === "parameter" && (step.kind !== "parameter" || step.index !== root.index))
    return fail("a projected inference contribution must retain its actual original selector");
  return { kind: "complete", value: { slots: slots.reverse(), classSlot } };
}

function verifyInferenceProjectionSlots(conversion: TypeConversion, slots: readonly ContextualSlot[], classSlot: boolean,
  sourceRoot: TyId, formalRoot: TyId, rawFormalRoot: () => RawTypeId | null): ConversionResult<{ readonly source: TyId; readonly formal: TyId }> {
  const { deps, raw, typeWork } = conversion;
  let sourceType = sourceRoot;
  let formalType = formalRoot;
  let rawFormal: RawCheckedType | undefined;
  if (classSlot) {
    const retained = admitTypePublicationStep(typeWork, 2);
    if (retained !== null) return retained;
    const id = rawFormalRoot();
    rawFormal = id === null ? undefined : raw.types.types[id];
    if (rawFormal === undefined || rawFormal.id !== id)
      return fail("a contextual class contribution requires its actual raw signature result");
  }
  for (const slot of slots) {
    const stop = admitTypePublicationStep(typeWork, 4);
    if (stop !== null) return stop;
    const source = readType(deps.types, sourceType);
    const formal = readType(deps.types, formalType);
    if (slot.kind === "tuple-element") {
      const sourceSlot = source?.kind === "tuple" ? source.elements[slot.index] : undefined;
      const formalSlot = formal?.kind === "tuple" ? formal.elements[slot.index] : undefined;
      if (sourceSlot?.kind !== "required" || formalSlot?.kind !== "required")
        return fail("a contextual tuple contribution must select actual required slots");
      if (classSlot) {
        const paid = admitTypePublicationStep(typeWork, 2);
        if (paid !== null) return paid;
        const form = rawFormal?.form.kind === "available" ? rawFormal.form.value : undefined;
        const next = form?.kind === "tuple" ? form.elements[slot.index]?.type : undefined;
        rawFormal = next === undefined ? undefined : raw.types.types[next];
        if (rawFormal === undefined || rawFormal.id !== next)
          return fail("a contextual class contribution must reach its actual original tuple slot");
      }
      sourceType = sourceSlot.type;
      formalType = formalSlot.type;
      continue;
    }
    if (slot.kind === "array-element") {
      if (source.kind !== "array" || formal.kind !== "array")
        return fail("an element contribution must retain both actual native arrays");
      if (classSlot) {
        const paid = admitTypePublicationStep(typeWork, 4);
        if (paid !== null) return paid;
        const captured = rawFormal?.form;
        let form = captured?.kind === "available" ? captured.value : undefined;
        if (form?.kind === "merged-interface-backedge") {
          const opened = admitTypePublicationStep(typeWork, 2);
          if (opened !== null) return opened;
          const application = raw.types.types[form.application];
          const applicationForm = application?.form;
          const original = applicationForm?.kind === "available" ? applicationForm.value : undefined;
          if (application?.id !== form.application || original?.kind !== "merged-interface-dependency" || original.group !== form.group)
            return fail("an array contribution must retain its actual merged application");
          form = original;
        }
        const argument = form?.kind === "declared" && form.nativeArrayReadonly !== null && form.arguments.length === 1
          ? form.arguments[0]?.argument : undefined;
        const next = argument?.kind === "available" ? argument.value
          : form?.kind === "merged-interface-dependency" && form.nativeArrayReadonly !== null && form.arguments.length === 1
            ? form.arguments[0] : undefined;
        rawFormal = next === undefined ? undefined : raw.types.types[next];
        if (rawFormal === undefined || rawFormal.id !== next)
          return fail("an array contribution must reach its actual original element slot");
      }
      sourceType = source.element;
      formalType = formal.element;
      continue;
    }
    const paid = admitTypePublicationStep(typeWork, 5);
    if (paid !== null) return paid;
    const form = rawFormal?.form.kind === "available" ? rawFormal.form.value : undefined;
    if (form?.kind === "pointer" && source.kind === "pointer" && formal.kind === "pointer") {
      if (slot.index !== 0 || deps.definitionOf(form.parameter) !== slot.declaration
        || !directChildOf(slot.declaration, deps.definitionOf(form.declaration)))
        return fail("a pointer contribution requires its actual declared pointee parameter");
      rawFormal = raw.types.types[form.pointee];
      if (rawFormal?.id !== form.pointee) return fail("a pointer contribution requires its actual original pointee");
      sourceType = source.pointee;
      formalType = formal.pointee;
      continue;
    }
    if (source?.kind !== "declared" || source.facet !== "instance" || source.extent !== null
      || formal?.kind !== "declared" || formal.facet !== "instance" || formal.extent !== null || formal.definition !== source.definition
      || form?.kind !== "declared" || form.facet !== "instance" || form.nativeArrayReadonly !== null
      || source.arguments.length !== formal.arguments.length || form.parameters.length !== formal.arguments.length
      || deps.definitionOf(form.declaration) !== formal.definition)
      return fail("a contextual class contribution requires the same actual declared class and applied argument inventory");
    const parameter = form.parameters[slot.index];
    const original = form.arguments[slot.index];
    const from = source.arguments[slot.index];
    const to = formal.arguments[slot.index];
    if (parameter === undefined || deps.definitionOf(parameter) !== slot.declaration || !directChildOf(slot.declaration, formal.definition)
      || !sameSource(original?.parameter, parameter) || original?.argument.kind !== "available" || from === undefined || to === undefined)
      return fail("a contextual class contribution requires its actual ordered original parameter and contextual argument");
    rawFormal = raw.types.types[original.argument.value];
    if (rawFormal?.id !== original.argument.value)
      return fail("a contextual class contribution requires its actual original argument row");
    sourceType = from;
    formalType = to;
  }
  return { kind: "complete", value: { source: sourceType, formal: formalType } };
}

function lowerProjectedArgument(conversion: TypeConversion, node: Call | Construction, origin: {
  readonly subject: RawNodeRef; readonly effectiveArgumentIndex: number; readonly parameterIndex: number
}, argument: RawArgumentBinding | undefined, from: RawComponent, to: RawComponent, declared: RawSignature,
  signature: Signature, checkedSource: CheckedCallSource, selected: RawTypeId,
  parameter: TypeBinding["parameter"]): ConversionResult<Pick<Hir.HirInferenceContribution, "type"> & { readonly path: readonly ComponentSelector[] }> {
  const { deps, raw, typeWork } = conversion;
  const paid = admitTypePublicationStep(typeWork, 4);
  if (paid !== null) return paid;
  const syntax = argument === undefined ? undefined : node.arguments?.nodes[argument.sourceArgumentIndex];
  const formal = signature.parameters[origin.parameterIndex];
  if (argument?.parameterIndex !== origin.parameterIndex || argument.effectiveArgumentIndex !== origin.effectiveArgumentIndex
    || argument.sourceForm !== "value" || argument.parameterForm !== "parameter" || !sameSource(argument.sourceArgument, origin.subject)
    || syntax === undefined || syntax.kind === "SpreadElement" || !sameSource(origin.subject, { module: raw.module, node: syntax.id })
    || formal === undefined)
    return fail("a projected contribution requires the actual written argument and its selected parameter");
  const path = inferenceProjectionPath(conversion, from, to,
    { kind: "parameter", signature: declared.id, index: origin.parameterIndex });
  if (path.kind !== "complete") return path;
  const type = checkedSource.readOperand(syntax.id);
  if (type.kind !== "complete") return type;
  if (type.value.kind !== "available") return fail("a projected contribution requires its actual checked argument value");
  const leaves = verifyInferenceProjectionSlots(conversion, path.value.slots, path.value.classSlot, type.value.value, formal.type,
    () => declared.parameters[origin.parameterIndex]?.type ?? null);
  if (leaves.kind !== "complete") return leaves;
  const output = admitTypePublicationStep(typeWork, 2, 4 + path.value.slots.length);
  if (output !== null) return output;
  const binder = readType(deps.types, leaves.value.formal);
  const selectedType = typeOf(conversion, selected);
  if (selectedType.kind !== "complete") return selectedType;
  if (binder.kind !== "param" || binder.parameter !== parameter || selectedType.value !== leaves.value.source)
    return fail("a projected contribution requires the actual selected argument slot and original binder");
  return { kind: "complete", value: { type: { kind: "available", value: selectedType.value }, path: [
    { kind: "parameter", signature: signature.id, index: origin.parameterIndex }, ...path.value.slots,
  ] } };
}

function verifyOmissionArm(conversion: TypeConversion, declared: RawSignature, original: Signature,
  slot: number, index: number, binder: RawNodeRef): ConversionResult<void> {
  const { deps, raw: { types }, typeWork } = conversion;
  if (!Object.is(index, 0) && index !== 1) return fail("an inference contribution must select its actual original omission arm");
  const parameterStop = admitTypePublicationStep(typeWork, 2);
  if (parameterStop !== null) return parameterStop;
  const parameter = declared.parameters[slot];
  const checked = original.parameters[slot];
  if (parameter?.declaration == null || parameter.kind !== "optional" || !parameter.acceptsOmission || parameter.initializer !== null ||
    checked?.kind !== "optional" || !checked.acceptsOmission || checked.initializer !== null ||
    checked.declaration !== deps.definitionOf(parameter.declaration))
    return fail("an inference contribution must select its actual original omission formal");
  const rootStop = admitTypePublicationStep(typeWork, 2);
  if (rootStop !== null) return rootStop;
  const root = types.types[parameter.type];
  const component = types.components[parameter.component];
  const union = root?.form.kind === "available" ? root.form.value : null;
  if (root?.id !== parameter.type || root.component !== parameter.component || component?.id !== parameter.component ||
    declared.owner === null || !sameSource(component.root, declared.owner) ||
    component.path?.prefix !== null || component.path.step.kind !== "parameter" ||
    component.path.step.signature !== declared.id || component.path.step.index !== slot ||
    union?.kind !== "union" || union.members.length !== 2)
    return fail("an inference contribution must select its actual original omission formal");
  const readArm = (ordinal: number): ConversionResult<RawCheckedType> => {
    const stop = admitTypePublicationStep(typeWork, 2);
    if (stop !== null) return stop;
    const id = union.members[ordinal];
    const arm = id === undefined ? undefined : types.types[id];
    const child = arm === undefined ? undefined : types.components[arm.component];
    if (arm === undefined || arm.id !== id || child?.id !== arm.component || child.id <= component.id ||
      child.path?.prefix !== component.id || child.path.step.kind !== "union-member" || child.path.step.index !== ordinal ||
      !sameSource(child.root, component.root))
      return fail("an inference contribution must select its actual original omission arm");
    return { kind: "complete", value: arm };
  };
  const selected = readArm(index);
  if (selected.kind !== "complete") return selected;
  const bound = selected.value.form;
  if (bound.kind !== "available" || bound.value.kind !== "parameter" || !sameSource(bound.value.parameter, binder))
    return fail("an inference contribution must select its actual original omission arm");
  const absent = readArm(1 - index);
  if (absent.kind !== "complete") return absent;
  const absence = absent.value.form;
  if (absence.kind !== "available" || absence.value.kind !== "scalar" || absence.value.scalar !== "undefined")
    return fail("an inference contribution must select its actual original omission arm");
  const checkedStop = admitTypePublicationStep(typeWork, 2);
  if (checkedStop !== null) return checkedStop;
  const formal = readType(deps.types, checked.type);
  const mapped = typeOf(conversion, selected.value.id);
  if (mapped.kind !== "complete") return mapped;
  const payload = readType(deps.types, mapped.value);
  if (formal?.kind !== "optional" || formal.value !== mapped.value ||
    payload?.kind !== "param" || payload.parameter !== deps.definitionOf(binder))
    return fail("an inference contribution must retain its actual checked omission payload and binder");
  return { kind: "complete", value: undefined };
}

function checkedCallbackResult(conversion: TypeConversion, signature: RawSignatureId, carrier: TyId): ConversionResult<Signature> {
  const { deps, typeWork } = conversion;
  const paid = admitTypePublicationStep(typeWork);
  if (paid !== null) return paid;
  const type = readType(deps.types, carrier);
  if (type.kind !== "callable" && type.kind !== "shape")
    return fail("a callback contribution must retain its actual callable type");
  const selected = signatureOf(conversion, signature);
  if (selected.kind !== "complete") return selected;
  for (let index = 0; index < type.calls.length; index += 1) {
    const step = admitTypePublicationStep(typeWork);
    if (step !== null) return step;
    if (type.calls[index] !== selected.value) continue;
    const signature = readSignature(deps.types, selected.value);
    if (signature?.kind === "call") return { kind: "complete", value: signature };
    break;
  }
  return fail("a callback contribution must retain its actual callable result signature");
}

function lowerCallbackContribution(conversion: TypeConversion, node: Call | Construction, origin: {
  readonly subject: RawNodeRef; readonly effectiveArgumentIndex: number; readonly parameterIndex: number
}, argument: RawArgumentBinding | undefined, from: RawComponent, to: RawComponent,
  original: RawSignature, signature: Signature, checkedSource: CheckedCallSource, selected: RawTypeId,
  parameter: TypeBinding["parameter"]): ConversionResult<Pick<Hir.HirInferenceContribution, "type"> & { readonly path: readonly ComponentSelector[] }> {
  const { deps, raw, typeWork } = conversion;
  const first = admitTypePublicationStep(typeWork, 4);
  if (first !== null) return first;
  const syntax = argument === undefined ? undefined : node.arguments?.nodes[argument.sourceArgumentIndex];
  const sourcePath = from.path;
  const formalPath = to.path;
  if (argument?.parameterIndex !== origin.parameterIndex || argument.effectiveArgumentIndex !== origin.effectiveArgumentIndex
    || argument.sourceForm !== "value" || argument.parameterForm !== "parameter" || !sameSource(argument.sourceArgument, origin.subject)
    || syntax === undefined || syntax.kind === "SpreadElement" || !sameSource(origin.subject, { module: raw.module, node: syntax.id })
    || sourcePath?.prefix !== null || sourcePath.step.kind !== "result"
    || formalPath?.step.kind !== "result" || formalPath.prefix === null || formalPath.prefix >= to.id)
    return fail("a callback contribution requires the actual value argument and both selected result paths");
  const paid = admitTypePublicationStep(typeWork, 2);
  if (paid !== null) return paid;
  const parent = raw.types.components[formalPath.prefix];
  const formal = signature.parameters[origin.parameterIndex];
  if (parent?.id !== formalPath.prefix || !sameSource(parent.root, to.root) || parent.path?.prefix !== null
    || parent.path.step.kind !== "parameter" || parent.path.step.signature !== original.id
    || parent.path.step.index !== origin.parameterIndex || formal === undefined)
    return fail("a callback contribution requires the actual original parameter selector");
  const type = checkedSource.readOperand(syntax.id);
  if (type.kind !== "complete") return type;
  if (type.value.kind !== "available") return fail("a callback contribution requires its actual checked argument");
  const offered = checkedCallbackResult(conversion, sourcePath.step.signature, type.value.value);
  if (offered.kind !== "complete") return offered;
  const expected = checkedCallbackResult(conversion, formalPath.step.signature, formal.type);
  if (expected.kind !== "complete") return expected;
  const output = admitTypePublicationStep(typeWork, 2, 4);
  if (output !== null) return output;
  const binder = readType(deps.types, expected.value.result);
  const selectedType = typeOf(conversion, selected);
  if (selectedType.kind !== "complete") return selectedType;
  if (binder.kind !== "param" || binder.parameter !== parameter || selectedType.value !== offered.value.result)
    return fail("a callback contribution requires the actual selected result and original binder");
  return { kind: "complete", value: { type: { kind: "available", value: selectedType.value }, path: [
    { kind: "parameter", signature: signature.id, index: origin.parameterIndex }, { kind: "result", signature: expected.value.id },
  ] } };
}

export function verifyFiniteCallTransport(conversion: TypeConversion, call: RawCall,
  arguments_: readonly Hir.HirArgument[]): ConversionResult<void> {
  const { raw, typeWork } = conversion;
  const selection = raw.types.candidates[call.candidates]?.candidates[0];
  if (selection === undefined || selection.arguments.kind !== "available")
    return fail("finite call transport requires the actual selected argument inventory");
  const rows = selection.arguments.value;
  let rest: number | null = null;
  for (let index = 0; index < call.parameters.length; index += 1) {
    const stop = admitTypePublicationStep(typeWork);
    if (stop !== null) return stop;
    const parameter = call.parameters[index];
    if (parameter === undefined) return fail("finite call transport requires the actual dense selected formals");
    if (parameter.kind === "rest") {
      if (index !== call.parameters.length - 1)
        return fail("finite call transport requires its original tail rest parameter");
      rest = index;
    }
  }
  let effective = 0;
  for (let authored = 0; authored < arguments_.length; authored += 1) {
    const stop = admitTypePublicationStep(typeWork);
    if (stop !== null) return stop;
    const argument = arguments_[authored];
    const actual = selection.sourceArguments[authored];
    if (argument === undefined || actual === undefined) return fail("finite call transport requires every actual authored argument");
    if (argument.kind === "spread" && (argument.tuple.kind !== "available" || argument.tuple.value === null))
      return { kind: "complete", value: undefined };
    const count = argument.kind === "value" ? 1 : argument.tuple.kind === "available" ? argument.tuple.value?.length ?? 0 : 0;
    for (let slot = 0; slot < count; slot += 1, effective += 1) {
      const stop = admitTypePublicationStep(typeWork);
      if (stop !== null) return stop;
      const row = rows[effective];
      const component = argument.kind === "spread" ? slot : null;
      const parameter = rest === null ? effective : Math.min(effective, rest);
      const form = parameter === rest ? "rest-element" : "parameter";
      if (row?.sourceArgumentIndex !== authored || row.effectiveArgumentIndex !== effective || row.parameterIndex !== parameter
        || row.parameterForm !== form || row.sourceForm !== (component === null ? "value" : "spread-element")
        || row.spreadElementIndex !== component || !sameSource(row.sourceArgument, actual.occurrence)
        || row.source.kind !== "available" || row.destination.kind !== "available")
        return fail("finite call transport differs from the actual selected argument and formal slots");
      const paid = admitTypePublicationStep(typeWork, 2);
      if (paid !== null) return paid;
      const source = raw.types.components[row.source.value];
      const destination = raw.types.components[row.destination.value];
      const from = source?.path;
      const to = destination?.path;
      if (from?.prefix !== null || from.step.kind !== "argument-place" || from.step.index !== effective
        || to?.prefix !== null || to.step.kind !== "parameter" || to.step.index !== parameter || to.step.signature !== selection.application.signature
        || !sameSource(source?.root, call.invocation) || !sameSource(destination?.root, call.invocation))
        return fail("finite call transport must retain the actual argument and selected formal components");
    }
  }
  if (effective !== rows.length || rest === null && effective > call.parameters.length)
    return fail("finite call transport must cover the actual selected effective rows");
  return { kind: "complete", value: undefined };
}

interface LoweredCandidate {
  readonly candidate: Hir.HirCandidate;
  readonly typeArguments: readonly TyId[];
  readonly declared: RawSignature;
  readonly declaredId: RawSignatureId;
  readonly declaration: RawNodeRef;
  readonly instance: TyId | null;
  readonly receiver: NodeId | null;
  readonly valueMember: boolean;
}

type LoweredApplicableCall = LoweredCandidate & (
  { readonly kind: "call"; readonly authoredOffers: Hir.HirAuthoredOffers }
  | { readonly kind: "construct" | "base-initialization"; readonly selection: Hir.HirConstructSelection });

function lowerConstructSelection(conversion: TypeConversion, candidate: RawCallCandidate, offered: RawSignature,
  instance: TyId | null): ConversionResult<Hir.HirConstructSelection> {
  const paid = admitTypePublicationStep(conversion.typeWork, 6, 2);
  if (paid !== null) return paid;
  const application = candidate.application;
  const classOwner = application.kind === "call" ? null : application.classOwner;
  if (classOwner === null || instance === null)
    return fail("an applicable construction requires its actual target class and instance");
  const original = originalCallableSignature(conversion, offered, offered.declaration);
  if (original.kind !== "complete") return original;
  const offer = signatureOf(conversion, offered.id);
  if (offer.kind !== "complete") return offer;
  const originalSignature = signatureOf(conversion, original.value.id);
  if (originalSignature.kind !== "complete") return originalSignature;
  const originalOwner = readSignature(conversion.deps.types, originalSignature.value)?.owner;
  if (originalOwner?.kind !== "item")
    return fail("an applicable construction requires its actual original constructor owner");
  return { kind: "complete", value: { targetClass: { owner: conversion.deps.definitionOf(classOwner), node: classOwner.node },
    instance, offer: offer.value, originalSignature: originalSignature.value, originalOwner: originalOwner.value } };
}

interface CallOffersSource {
  readonly advertised: ReadonlyMap<NodeId, Hir.HirCallableFamily>;
  readonly associations: ReadonlyMap<NodeId, RawCallableAssociation>;
}

function lowerAuthoredOffers(conversion: TypeConversion, ordered: readonly RawSignatureId[], length: number, selected: number,
  original: LoweredCandidate, source: CallOffersSource): ConversionResult<Hir.HirAuthoredOffers> {
  const { raw, deps, typeWork } = conversion;
  const setup = admitTypePublicationStep(typeWork, 2, 2);
  if (setup !== null) return setup;
  const { declared, declaredId, declaration: occurrence } = original;
  const headers = occurrence.module === raw.module ? source.advertised.get(occurrence.node)?.headers : undefined;
  const invalid = () => fail("an applicable call must retain its actual ordered declaration offers and exact checker position");
  if (headers !== undefined && headers.length !== length) return invalid();
  const declarations: Hir.HirDeclaredOffer[] = [];
  for (let position = 0; position < length; position += 1) {
    const row = admitTypePublicationStep(typeWork, 1, 1);
    if (row !== null) return row;
    const id = ordered[position];
    const checkerWinner = position === selected;
    if (id === undefined || (id === declaredId) !== checkerWinner) return invalid();
    const fields = admitTypePublicationStep(typeWork, 2);
    if (fields !== null) return fields;
    const rawSignature = checkerWinner ? declared : raw.types.signatures[id];
    const header = checkerWinner ? occurrence : rawSignature?.declaration;
    if (rawSignature === undefined || rawSignature.id !== id || rawSignature.kind !== "call" ||
      header === null || header === undefined || rawSignature.composition !== null)
      return invalid();
    const terminal = originalCallableSignature(conversion, rawSignature, header);
    if (terminal.kind !== "complete") return terminal;
    if (terminal.value.target !== null || terminal.value.composition !== null) return invalid();
    const declaration = deps.definitionOf(header);
    if (headers !== undefined && (header.module !== raw.module || headers[position] !== declaration ||
      source.associations.get(header.node)?.advertised[0] !== terminal.value.id)) return invalid();
    const signature = signatureOf(conversion, terminal.value.id);
    if (signature.kind !== "complete") return signature;
    declarations.push({ declaration, signature: signature.value });
  }
  return { kind: "complete", value: { declarations, selected } };
}

export function lowerCall(conversion: TypeConversion, node: Call | Construction, call: RawCall,
  contextual: Hir.CapturedFact<TyId | null>, source: CallOffersSource,
  read: Hir.CapturedFact<TyId>, checkedSource: CheckedCallSource): ConversionResult<LoweredApplicableCall> {
  const { raw, typeWork } = conversion;
  const stop = admitTypePublicationStep(typeWork, 0);
  if (stop !== null) return stop;
  const candidates = call.candidates;
  const list = raw.types.candidates[candidates];
  const order = call.declarationOrder;
  const ordered = order.kind === "available" ? order.value : null;
  const length = ordered?.length ?? 0;
  if (ordered === null || length === 0 || list?.id !== candidates || list.candidates.length !== 1)
    return fail("an applicable call requires its declaration order and one actual selected candidate");
  const declarationOrdinal = call.declarationOrdinal;
  const [candidate] = list.candidates;
  const invocation = { module: raw.module, node: node.id };
  if (candidate === undefined || !Number.isSafeInteger(declarationOrdinal) || declarationOrdinal < 0 ||
    Object.is(declarationOrdinal, -0) || declarationOrdinal >= length ||
    candidate.ordinal !== 0 || !sameSource(call.invocation, invocation))
    return fail("an applicable candidate must retain its actual selected invocation and callee");
  if (candidate.constraints.length !== 0 || candidate.diagnostics.length !== 0 || candidate.diagnosticCoverage.length !== 0)
    return fail("an applicable candidate cannot carry conditional failure evidence");
  const mode = constructionMode(node);
  if (mode !== "call") {
    const paid = admitTypePublicationStep(typeWork, 3);
    if (paid !== null) return paid;
    if (candidate.offer !== ordered[declarationOrdinal])
      return fail("an applicable construction must retain its actual ordered offers and exact checker position");
    const result = raw.types.types[call.result];
    const component = result === undefined ? undefined : raw.types.components[result.component];
    const signature = raw.types.signatures[candidate.application.signature];
    if (read.kind !== "available" || result?.id !== call.result || component?.path !== null
      || !sameSource(component.root, invocation) || signature?.parameters !== call.parameters)
      return fail("a construction must retain its actual checked result and selected formal order");
    const confirmed = typeOf(conversion, result.id);
    if (confirmed.kind !== "complete") return confirmed;
    if (confirmed.value !== read.value)
      return fail("a construction result must agree with its actual checked read");
    if (mode === "base-initialization") {
      const source = readType(conversion.deps.types, confirmed.value);
      if (source.kind !== "intrinsic" || source.intrinsic !== "void")
        return fail("a base initializer must retain its own checked void result");
    }
  }
  const checked = lowerCandidate(conversion, node, candidate, contextual, read, checkedSource, "applicable", call.lexicalCallee);
  if (checked.kind !== "complete") return checked;
  if (mode !== "call") {
    const selection = lowerConstructSelection(conversion, candidate, checked.value.declared, checked.value.instance);
    if (selection.kind !== "complete") return selection;
    return { kind: "complete", value: { ...checked.value, kind: mode, selection: selection.value } };
  }
  const offers = lowerAuthoredOffers(conversion, ordered, length, declarationOrdinal, checked.value, source);
  if (offers.kind !== "complete") return offers;
  return { kind: "complete", value: { ...checked.value, kind: "call", authoredOffers: offers.value } };
}

function lowerCandidate(conversion: TypeConversion, node: Call | Construction, candidate: RawCallCandidate,
  contextual: Hir.CapturedFact<TyId | null>, read: Hir.CapturedFact<TyId>, checkedSource: CheckedCallSource,
  applicability: "applicable" | "rejected", lexical: RawLexicalCallee | null): ConversionResult<LoweredCandidate> {
  const { deps, raw } = conversion;
  const invocation = { module: raw.module, node: node.id };
  const slots = verifyAuthoredSlots(conversion, node, candidate);
  if (slots.kind !== "complete") return slots;
  const mode = constructionMode(node);
  const constructing = mode !== "call";
  if (constructing) {
    const paid = admitTypePublicationStep(deps.typeWork, 3);
    if (paid !== null) return paid;
  }
  const application = candidate.application;
  const receiver = application.receiver;
  if (receiver !== null && application.kind !== "call"
    || receiver === null && application.kind === "call" && application.receiverBindings.kind === "class")
    return fail("a call candidate must retain its actual receiver");
  const capturedContributions = candidate.inferenceContributions;
  if (applicability === "applicable" ? candidate.arguments.kind !== "available" || capturedContributions.kind !== "available"
    : candidate.arguments.kind !== "unavailable" || candidate.arguments.reason !== "not-provided"
      || capturedContributions.kind !== "unavailable" || capturedContributions.reason !== "not-provided")
    return fail("call inference contributions require their actual selected inventory");
  const appliedId = application.signature;
  const applied = raw.types.signatures[appliedId];
  if (applied?.id !== appliedId)
    return fail("a selected call must retain its actual declared and applied signature association");
  const target = applied.target;
  const originalId = candidate.offer;
  const declared = appliedId === originalId ? applied : raw.types.signatures[originalId];
  const original = declared?.declaration ?? (constructing ? declared?.owner : null);
  if (declared === undefined || (applied !== declared && declared.id !== originalId) ||
    original === null || original === undefined || declared.typeParameters.kind !== "available"
    || (applied !== declared && (declared.declaration === null ? applied.declaration !== null || !sameSource(applied.owner, original)
      : !sameSource(applied.declaration, original)))
    || applied.typeParameters.kind !== "available" || applied.typeParameters.value.length !== 0
    || declared.kind !== (constructing ? "construct" : "call") || applied.kind !== declared.kind
    || (constructing ? appliedId !== originalId && target !== originalId
      : declared.typeParameters.value.length === 0 ? appliedId !== originalId : target !== originalId))
    return fail("a selected call must retain its actual declared and applied signature association");
  const definition = deps.definitionOf(original);
  const classOwner = application.kind === "call" ? null : application.classOwner;
  const owner = classOwner === null ? null : deps.definitionOf(classOwner);
  const paidOwner = owner === null ? null : admitTypePublicationStep(deps.typeWork, 1 + owner.length + definition.length, 5);
  if (paidOwner !== null) return paidOwner;
  let instance = owner !== null && read.kind === "available" ? read.value : null;
  let baseParameters: readonly RawNodeRef[] | null = null;
  if (application.kind === "base-initialization") {
    const paid = admitTypePublicationStep(deps.typeWork, 3);
    if (paid !== null) return paid;
    const type = applied.result;
    const rawInstance = type.kind === "available" ? raw.types.types[type.value] : undefined;
    const form = rawInstance?.form.kind === "available" ? rawInstance.form.value : null;
    if (type.kind !== "available" || rawInstance?.id !== type.value || form?.kind !== "declared" || form.facet !== "instance"
      || !sameSource(form.declaration, application.classOwner))
      return fail("a base initializer must retain the applied constructor's actual base type");
    const reached = typeOf(conversion, rawInstance.id);
    if (reached.kind !== "complete") return reached;
    instance = reached.value;
    baseParameters = form.parameters;
  }
  const result = instance === null ? null : readType(deps.types, instance);
  if (application.kind !== "call" && (owner === null || result?.kind !== "declared" || result.facet !== "instance" || result.definition !== owner
    || result.arguments.length !== (application.kind === "base-initialization" ? baseParameters?.length : application.classArguments.length)
    || declared.declaration === null && (definition !== owner || !sameSource(applied.owner, original))))
    return fail("a construction candidate requires its actual instantiated class and independent signature");
  const ownConstructor = owner !== null && (declared.declaration === null || directChildOf(definition, owner));
  const classPath = ownConstructor && owner !== null ? decodeDefId(owner) : null;
  const completeClassBindings = classPath?.kind === "decoded" && classPath.value.segments.length === 1;
  const supplied = application.kind === "base-initialization" ? [] : application.kind === "construct" ? application.classArguments : application.signatureArguments;
  const authored = node.typeArguments?.nodes ?? [];
  if ((baseParameters === null && (!constructing || ownConstructor) && supplied.length !== declared.typeParameters.value.length)
    || authored.length > supplied.length)
    return fail("selected bindings must cover the actual original signature binder inventory");
  const bindings: TypeBinding[] = [];
  const typeArguments: TyId[] = [];
  if (lexical !== null && (application.kind !== "call" || appliedId !== originalId))
    return fail("a lexical call requires its actual unchanged original type signature");
  const field = application.kind === "call" && declared.receiver.kind === "available" && declared.receiver.value === null
    ? callableFieldOf(conversion, application, original) : null;
  if (field !== null && "kind" in field) return field;
  const namespace = node.kind === "CallExpression" && node.questionDotToken === null && application.kind === "call"
    && receiver !== null && field === null && lexical === null && declared.receiver.kind === "available" && declared.receiver.value === null
    && application.receiverBindings.kind !== "class" && application.receiverBindings.kind !== "interface"
    ? namespaceCallQualifier(conversion, application, original, definition, checkedSource) : null;
  if (namespace !== null && namespace.kind !== "complete") return namespace;
  const namespaceQualified = namespace?.value === true;
  const receiverBindings = application.kind !== "call" ? null
    : lexical !== null ? projectLexicalCallBindings(conversion, application, original, lexical, bindings, checkedSource)
    : !namespaceQualified && (receiver !== null || application.receiverBindings.kind !== "unqualified")
      ? projectReceiverBindings(conversion, application, original, candidate.offer, bindings, checkedSource, field) : null;
  if (receiverBindings !== null && receiverBindings.kind !== "complete") return receiverBindings;
  if (baseParameters !== null && result?.kind === "declared" && owner !== null) {
    for (let index = 0; index < baseParameters.length; index += 1) {
      const row = admitTypePublicationStep(deps.typeWork, 2, 1);
      if (row !== null) return row;
      const binder = baseParameters[index];
      const argument = result.arguments[index];
      if (binder === undefined || argument === undefined || binder.module !== classOwner?.module)
        return fail("a base initializer must retain every actual base binding");
      const parameter = deps.definitionOf(binder);
      const identity = admitTypePublicationStep(deps.typeWork, parameter.length + owner.length);
      if (identity !== null) return identity;
      if (!directChildOf(parameter, owner)) return fail("a base binding belongs to its actual class parameter");
      bindings.push({ kind: "bound", parameter, type: argument });
    }
  }
  const binders = supplied.length === 0 ? null : new Map<RawNodeRef["node"], TypeBinding["parameter"]>();
  for (let index = 0; index < supplied.length; index += 1) {
    if (constructing) {
      const stop = admitTypePublicationStep(deps.typeWork, 4, 1);
      if (stop !== null) return stop;
    }
    const binding = supplied[index];
    const id = constructing && !ownConstructor ? undefined : declared.typeParameters.value[index];
    if (binding === undefined || ((!constructing || ownConstructor) && id === undefined)
      || (!constructing && binding.defaultTypeNode !== null) || binding.argument.kind !== "available")
      return fail(constructing ? "a selected class binding requires its actual argument"
        : "a selected signature binding requires its actual non-defaulted argument");
    const originalBinder = id === undefined ? null : rawSignatureParameter(raw, id);
    const binder = originalBinder?.parameter ?? binding.parameter;
    if (binder.module !== (constructing ? classOwner?.module : original.module)
      || !sameSource(binding.parameter, binder) || !sameSource(binding.declaration, binder) || binding.scope !== "local"
      || binders?.has(binder.node) === true)
      return fail("a selected signature binding must retain its actual original parameter");
    const syntax = authored[index];
    const explicit = syntax === undefined ? null : { module: raw.module, node: syntax.id };
    const defaulted = constructing ? binding.defaultTypeNode : null;
    if (defaulted !== null && (explicit !== null || originalBinder === null || originalBinder.default === null
      || !sameSource(raw.types.types[originalBinder.default]?.authoredTypeNode ?? null, defaulted)))
      return fail("a defaulted construction argument must retain its actual class parameter default");
    const row = raw.types.types[binding.argument.value];
    const component = row === undefined ? undefined : raw.types.components[row.component];
    const selector = component?.path?.step;
    const written = explicit ?? defaulted;
    if (row?.id !== binding.argument.value || !sameSource(component?.root, invocation) || component?.path?.prefix !== null
      || selector?.kind !== "type-argument" || selector.index !== index || !sameSource(selector.declaration, binder)
      || (written === null ? row.authoredTypeNode !== null : !sameSource(row.authoredTypeNode, written))
      || (explicit === null ? binding.explicitTypeNode !== null : !sameSource(binding.explicitTypeNode, explicit)))
      return fail("a selected signature binding must retain its actual type argument component and authored node");
    const selected = typeOf(conversion, row.id);
    if (selected.kind !== "complete") return selected;
    const parameter = deps.definitionOf(binder);
    if (owner !== null) {
      const paid = admitTypePublicationStep(deps.typeWork, parameter.length + owner.length);
      if (paid !== null) return paid;
      if (!directChildOf(parameter, owner) || result?.kind !== "declared" || result.arguments[index] !== selected.value)
        return fail("a construction binding must agree with its actual class binder and checked instance argument");
    }
    binders?.set(binder.node, parameter);
    bindings.push({ kind: "bound", parameter, type: selected.value });
    if (explicit !== null) typeArguments.push(selected.value);
  }
  const selected = signatureOf(conversion, appliedId);
  if (selected.kind !== "complete") return selected;
  if (constructing && (instance === null || readSignature(deps.types, selected.value)?.result !== instance))
    return fail("the selected construct signature must retain its actual checked instance result");
  const contributions: Hir.HirInferenceContribution[] = [];
  if (capturedContributions.kind === "available" && capturedContributions.value.length !== 0) {
    const declaredSignature = signatureOf(conversion, originalId);
    if (declaredSignature.kind !== "complete") return declaredSignature;
    const originalSignature = readSignature(deps.types, declaredSignature.value);
    const qualifiedFormal = originalSignature?.owner;
    if (qualifiedFormal?.kind !== "item" || qualifiedFormal.value.owner !== definition || qualifiedFormal.value.node !== original.node)
      return fail("an inference contribution requires the actual declared signature's source occurrence");
    const parameters = candidate.arguments.kind === "available" ? candidate.arguments.value : [];
    for (const contribution of capturedContributions.value) {
      const origin = contribution.origin;
      const declaration = contribution.declaration;
      const parameter = declaration?.module === original.module ? binders?.get(declaration.node) : undefined;
      const source = raw.types.types[contribution.source];
      const formal = raw.types.types[contribution.formal];
      const sourceComponent = source === undefined ? undefined : raw.types.components[source.component];
      const formalComponent = formal === undefined ? undefined : raw.types.components[formal.component];
      if (parameter === undefined || declaration === null || source?.id !== contribution.source || sourceComponent === undefined
        || !sameSource(sourceComponent.root, origin.subject) || formal?.id !== contribution.formal || formalComponent === undefined
        || formalComponent.id !== formal.component || !sameSource(formalComponent.root, original)
        || formal.form.kind !== "available" || formal.form.value.kind !== "parameter"
        || !sameSource(formal.form.value.parameter, declaration))
        return fail("an inference contribution must retain its genuine source and original formal components");
      const qualifiedSource = sourceOccurrence(deps, origin.subject);
      if (qualifiedSource === null) return fail("an inference contribution requires its actual qualified source");
      const contextualSource = contribution.contextualSource;
      if (contextualSource !== null && (origin.kind !== "contextual-result" || sourceComponent.path === null))
        return fail("only a projected contextual result carries a selected contextual source root");
      if (sourceComponent.path !== null) {
        if (origin.kind === "argument") {
          if (sourceComponent.id !== source.component || originalSignature === undefined)
            return fail("a callback contribution requires its actual source component and original signature");
          const project = sourceComponent.path.step.kind === "result" ? lowerCallbackContribution : lowerProjectedArgument;
          const projected = project(conversion, node, origin, parameters[origin.effectiveArgumentIndex],
            sourceComponent, formalComponent, declared, originalSignature, checkedSource, contribution.source, parameter);
          if (projected.kind !== "complete") return projected;
          contributions.push({ parameter, role: "argument", source: qualifiedSource.occurrence,
            component: { root: qualifiedFormal, path: projected.value.path }, type: projected.value.type });
          continue;
        }
        if (origin.kind !== "contextual-result" || !sameSource(origin.subject, invocation) || contextualSource === null
          || contextual.kind !== "available" || contextual.value === null || originalSignature === undefined)
          return fail("a projected inference contribution requires its actual contextual result");
        const paidRoot = admitTypePublicationStep(deps.typeWork, 2);
        if (paidRoot !== null) return paidRoot;
        const root = raw.types.types[contextualSource];
        const component = root === undefined ? undefined : raw.types.components[root.component];
        if (root?.id !== contextualSource || component?.id !== root.component || !sameSource(component.root, invocation)
          || component.path?.prefix !== null || component.path.step.kind !== "inference-context" || component.path.step.signature !== originalId)
          return fail("a projected contextual result requires its actual selected inference source root");
        const selectedRoot = typeOf(conversion, contextualSource);
        if (selectedRoot.kind !== "complete") return selectedRoot;
        const path = inferenceProjectionPath(conversion, sourceComponent, formalComponent, { kind: "result", signature: originalId, source: component.id });
        if (path.kind !== "complete") return path;
        const leaves = verifyInferenceProjectionSlots(conversion, path.value.slots, path.value.classSlot, selectedRoot.value, originalSignature.result,
          () => declared.result.kind === "available" ? declared.result.value : null);
        if (leaves.kind !== "complete") return leaves;
        const stop = admitTypePublicationStep(deps.typeWork);
        if (stop !== null) return stop;
        const binder = readType(deps.types, leaves.value.formal);
        const type = typeOf(conversion, contribution.source);
        if (type.kind !== "complete") return type;
        if (binder?.kind !== "param" || binder.parameter !== parameter || leaves.value.source !== type.value)
          return fail("a contextual result contribution must name the actual contextual slot and formal binder");
        contributions.push({ parameter, role: "context", source: qualifiedSource.occurrence,
          component: { root: qualifiedFormal, path: [{ kind: "result", signature: declaredSignature.value }, ...path.value.slots] },
          type: { kind: "available", value: leaves.value.source } });
        continue;
      }
      const formalPath = formalComponent.path;
      if (formalPath === null)
        return fail("an unprojected inference contribution must retain its direct original formal selector");
      let rawSelector = formalPath.step;
      let omissionArm: number | null = null;
      if (formalPath.prefix !== null) {
        if (origin.kind !== "argument" || rawSelector.kind !== "union-member")
          return fail("an unprojected inference contribution must retain its direct original formal selector");
        const stop = admitTypePublicationStep(deps.typeWork);
        if (stop !== null) return stop;
        const parent = raw.types.components[formalPath.prefix];
        if (parent?.id !== formalPath.prefix || parent.id >= formalComponent.id || parent.path?.prefix !== null ||
          !sameSource(parent.root, original))
          return fail("an omission arm must retain its actual original parameter selector");
        omissionArm = rawSelector.index;
        rawSelector = parent.path.step;
      }
      let selector: ComponentSelector;
      let role: Hir.HirInferenceContribution["role"];
      let declaredFormal: RawTypeId | undefined;
      if (origin.kind === "argument") {
        const argument = parameters[origin.effectiveArgumentIndex];
        const syntax = argument === undefined ? undefined : node.arguments?.nodes[argument.sourceArgumentIndex];
        if (argument?.parameterIndex !== origin.parameterIndex || !sameSource(argument.sourceArgument, origin.subject)
          || syntax === undefined || !sameSource(origin.subject, { module: raw.module, node: syntax.id })
          || rawSelector?.kind !== "parameter" || rawSelector.signature !== originalId || rawSelector.index !== origin.parameterIndex)
          return fail("an argument contribution must retain its actual argument and original parameter selector");
        selector = { kind: "parameter", signature: declaredSignature.value, index: origin.parameterIndex };
        role = "argument";
        if (omissionArm === null) declaredFormal = declared.parameters[origin.parameterIndex]?.type;
      } else {
        if (origin.kind !== "contextual-result" || !sameSource(origin.subject, invocation) || rawSelector?.kind !== "result"
          || rawSelector.signature !== originalId)
          return fail("a contextual contribution must retain its actual invocation and original result selector");
        selector = { kind: "result", signature: declaredSignature.value };
        role = "context";
        declaredFormal = declared.result.kind === "available" ? declared.result.value : undefined;
      }
      if (omissionArm === null) {
        const actual = declaredFormal === undefined ? undefined : raw.types.types[declaredFormal]?.form;
        if (actual?.kind !== "available" || actual.value.kind !== "parameter" || !sameSource(actual.value.parameter, declaration))
          return fail("an inference contribution must name the actual original signature's formal binder");
      } else {
        if (selector.kind !== "parameter" || originalSignature === undefined)
          return fail("an omission arm must retain its actual original parameter selector");
        const arm = verifyOmissionArm(conversion, declared, originalSignature, selector.index, omissionArm, declaration);
        if (arm.kind !== "complete") return arm;
      }
      const type = typeOf(conversion, contribution.source);
      if (type.kind !== "complete") return type;
      const stop = omissionArm === null ? null : admitTypePublicationStep(deps.typeWork, 1, 1);
      if (stop !== null) return stop;
      const path: readonly ComponentSelector[] = omissionArm === null ? [selector] : [selector, { kind: "optional-value" }];
      contributions.push({ parameter, role, source: qualifiedSource.occurrence, component: { root: qualifiedFormal, path },
        type: { kind: "available", value: type.value } });
    }
  }
  return { kind: "complete", value: { declared, declaredId: originalId, declaration: original, typeArguments, instance,
    receiver: field === null && !namespaceQualified ? receiver?.node ?? null : null, valueMember: field !== null,
    candidate: { ordinal: candidate.ordinal, declaration: definition,
    appliedSignature: { kind: "available", value: selected.value },
    bindings: constructing ? completeClassBindings && owner !== null && instance !== null
      ? { kind: "available", value: { classBindings: bindings, methodBindings: [], capturedBindings: [],
        selfBindings: [{ kind: "bound", owner, type: instance }] } }
      : { kind: "unavailable", reason: "missing-original-component", causes: [] }
      : receiverBindings?.value ?? { kind: "available", value: { classBindings: [], methodBindings: bindings, capturedBindings: [], selfBindings: [] } },
    conditionalFailure: { kind: "available", value: null }, contributions } } };
}

export function lowerRejectedCall(conversion: TypeConversion, node: Call | Construction, call: RejectedCall,
  contextual: Hir.CapturedFact<TyId | null>, read: Hir.CapturedFact<TyId>, checkedSource: CheckedCallSource): ConversionResult<{
    readonly candidates: readonly Hir.HirCandidate[];
    readonly receiver: NodeId | null;
    readonly failure: Extract<Hir.CapturedFact<never>, { readonly kind: "unavailable" }>;
  }> {
  const { raw, typeWork } = conversion;
  const list = raw.types.candidates[call.candidates];
  const order = call.declarationOrder;
  const invocation = { module: raw.module, node: node.id };
  if (!sameSource(call.invocation, invocation) || list?.id !== call.candidates || order.kind !== "available"
    || order.value.length === 0 || call.diagnostics.length === 0)
    return fail("a rejected call must retain its actual candidate inventory and checker causes");
  const causes: Extract<Hir.CapturedFact<never>, { readonly kind: "unavailable" }>["causes"][number][] = [];
  const roots = new Set<number>();
  for (let index = 0; index < call.diagnostics.length; index += 1) {
    const stop = admitTypePublicationStep(typeWork);
    if (stop !== null) return stop;
    const diagnostic = call.diagnostics[index];
    if (diagnostic?.module !== raw.module || raw.checkerDiagnostics[diagnostic.index]?.severity !== "error")
      return fail("a rejected call must retain its original checker cause");
    roots.add(diagnostic.index);
    causes.push({ kind: "diagnostic", diagnostic: { kind: "checker", diagnostic } });
  }
  const originals = new Set<RawSignatureId>();
  if (list.candidates.length !== 0) for (let index = 0; index < order.value.length; index += 1) {
    const stop = admitTypePublicationStep(typeWork, 1, 1);
    if (stop !== null) return stop;
    const signature = order.value[index];
    if (signature === undefined || raw.types.signatures[signature]?.id !== signature)
      return fail("a rejected call must retain its actual declaration order");
    originals.add(signature);
  }
  const candidates: Hir.HirCandidate[] = [];
  let receiver: NodeId | null = null;
  for (let ordinal = 0; ordinal < list.candidates.length; ordinal += 1) {
    const stop = admitTypePublicationStep(typeWork);
    if (stop !== null) return stop;
    const candidate = list.candidates[ordinal];
    if (candidate?.ordinal !== ordinal) return fail("a rejected call must retain its actual dense candidate order");
    if (!originals.has(candidate.offer))
      return fail("a rejected candidate must retain its actual original signature");
    const candidateCauses: typeof causes = [];
    const candidateRoots = new Set<number>();
    for (let index = 0; index < candidate.diagnostics.length; index += 1) {
      const stopped = admitTypePublicationStep(typeWork, 1, 2);
      if (stopped !== null) return stopped;
      const diagnostic = candidate.diagnostics[index];
      if (diagnostic?.module !== raw.module || !roots.has(diagnostic.index))
        return fail("a rejected candidate must retain a checker cause of its actual invocation");
      candidateRoots.add(diagnostic.index);
      candidateCauses.push({ kind: "diagnostic", diagnostic: { kind: "checker", diagnostic } });
    }
    const evidence = verifyRejectedEvidence(conversion, candidate, invocation, candidateRoots);
    if (evidence.kind !== "complete") return evidence;
    const selected = lowerCandidate(conversion, node, candidate, contextual, read, checkedSource, "rejected", null);
    if (selected.kind !== "complete") return selected;
    if (ordinal === 0) receiver = selected.value.receiver;
    else if (receiver !== selected.value.receiver) return fail("a rejected call must retain one actual receiver occurrence");
    const diagnostic = candidate.diagnostics[0];
    const originalDiagnostic = diagnostic === undefined ? undefined : raw.checkerDiagnostics[diagnostic.index];
    const conditionalFailure: Hir.HirCandidate["conditionalFailure"] = candidateCauses.length === 0
      ? { kind: "unavailable", reason: "not-provided", causes: [] }
      : candidateCauses.length === 1 && originalDiagnostic !== undefined ? { kind: "available", value: originalDiagnostic }
      : { kind: "unavailable", reason: "checker-error", causes: candidateCauses };
    candidates.push({ ...selected.value.candidate, conditionalFailure });
  }
  return { kind: "complete", value: { candidates, receiver, failure: { kind: "unavailable", reason: "checker-error", causes } } };
}

function verifyRejectedEvidence(conversion: TypeConversion, candidate: RawCallCandidate, invocation: RawNodeRef,
  roots: ReadonlySet<number>): ConversionResult<void> {
  const { raw, typeWork } = conversion;
  const actualRoot = (diagnostic: RawDiagnosticReference): boolean => diagnostic.module === invocation.module && roots.has(diagnostic.index);
  const constraints = new Set<RawConstraint>();
  for (let index = 0; index < candidate.constraints.length; index += 1) {
    const stop = admitTypePublicationStep(typeWork, 3, 1);
    if (stop !== null) return stop;
    const edge = candidate.constraints[index];
    if (edge?.kind !== "write-fit" || !sameSource(edge.application ?? undefined, invocation)
      || !actualRoot(edge.root) || edge.diagnostic.module !== edge.root.module || edge.diagnostic.index !== edge.root.index)
      return fail("a rejected candidate must retain its actual write-fit obligation");
    const source = raw.types.components[edge.source];
    const destination = raw.types.components[edge.destination];
    if (source?.id !== edge.source || !sameSource(source.root, invocation) || source.path?.prefix !== null
      || source.path.step.kind !== "argument-place" || destination?.id !== edge.destination || !sameSource(destination.root, invocation)
      || destination.path?.prefix !== null || destination.path.step.kind !== "parameter"
      || destination.path.step.signature !== candidate.application.signature)
      return fail("a rejected write-fit obligation must retain its candidate argument and formal components");
    constraints.add(edge);
  }
  for (let index = 0; index < candidate.diagnosticCoverage.length; index += 1) {
    const stop = admitTypePublicationStep(typeWork);
    if (stop !== null) return stop;
    const coverage = candidate.diagnosticCoverage[index];
    if (coverage === undefined || !actualRoot(coverage.root))
      return fail("rejected candidate coverage must name an actual original diagnostic");
    if (coverage.kind === "unavailable") continue;
    if (coverage.purpose.kind !== "alternative-applicability" || !sameSource(coverage.purpose.invocation, invocation))
      return fail("complete rejection coverage must retain its actual invocation");
    for (let index = 0; index < coverage.obligations.length; index += 1) {
      const stopped = admitTypePublicationStep(typeWork);
      if (stopped !== null) return stopped;
      const edge = coverage.obligations[index];
      if (edge === undefined || !constraints.has(edge) || edge.root.index !== coverage.root.index)
        return fail("complete rejection coverage must retain its actual candidate obligation");
    }
  }
  return { kind: "complete", value: undefined };
}
