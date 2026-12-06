import { throwInvariant } from "../diag/index.js";
import type { DefId, NodeId, RawSignatureId, RawTypeId, SigId, SourceNodeRef } from "../ids/contract.js";
import type { CapturedFact, HirAwaitRoute, HirExecutionChannel, HirProtocolFact, HirSuspension } from "../ir-hir/contract.js";
import type { ComponentSelector } from "../ir-types/contract.js";
import { admitTypePublicationStep, readSignature } from "../ir-types/index.js";
import { sameSource } from "./bindings.js";
import type { RawCallableAssociation, RawComponent, RawGeneratorChannelBinding, RawInterfaceGroup, RawNodeRef, RawProtocol, RawProtocolCapture, RawTypeArgument } from "./contract.js";
import type { ConversionResult, ConversionStop, TypeConversion } from "./type-conversion.js";
import { convertRawType, signatureOf } from "./type-conversion.js";

type Channel = CapturedFact<HirExecutionChannel>;
type Header = Extract<RawProtocol, { readonly kind: "generator" | "async-function" }>;
type Unavailable = Extract<Channel, { kind: "unavailable" }>;

export interface SuspensionConversion extends TypeConversion {
  readonly protocols: ReadonlyMap<NodeId, RawProtocolCapture> | null;
  readonly associations: ReadonlyMap<NodeId, RawCallableAssociation>;
  readonly definitionAt: ReadonlyMap<NodeId, DefId>;
  suspended: Map<NodeId, HirSuspension> | null;
}

function invalid(): never {
  return throwInvariant({ owner: "front", query: null, origin: null,
    message: "A suspension must retain its own occurrence, operand and enclosing callable signature." });
}

function unavailable(conversion: TypeConversion): ConversionResult<Extract<Channel, { kind: "unavailable" }>> {
  return admitTypePublicationStep(conversion.typeWork, 1, 2) ?? { kind: "complete", value: {
    kind: "unavailable", reason: "incomplete-association", causes: [] } };
}

function belongs(conversion: TypeConversion, rows: readonly RawNodeRef[], selected: RawNodeRef): ConversionResult<boolean> {
  for (let index = 0; index < rows.length; index++) {
    const paid = admitTypePublicationStep(conversion.typeWork);
    if (paid !== null) return paid;
    if (sameSource(rows[index], selected)) return { kind: "complete", value: true };
  }
  return { kind: "complete", value: false };
}

function argumentAt(conversion: TypeConversion, id: RawTypeId, index: number, group: RawInterfaceGroup | null):
  RawTypeId | Unavailable | ConversionStop {
  const paid = admitTypePublicationStep(conversion.typeWork, 4);
  if (paid !== null) return paid;
  const form = conversion.raw.types.types[id]?.form;
  if (form === undefined) return invalid();
  if (form.kind === "unavailable") return form;
  if (form.value.kind === "declared") {
    const input = form.value.arguments[index];
    if (input === undefined) return invalid();
    if (group !== null) {
      if (form.value.arguments.length !== 1 || group.evidence.slots.length !== 1) return invalid();
      const owner = belongs(conversion, group.evidence.declarations, form.value.declaration);
      if (owner.kind !== "complete") return owner;
      if (!owner.value) return invalid();
      const slot = group.evidence.slots[index];
      if (slot === undefined || slot.scope !== "local" || input.scope !== slot.scope) return invalid();
      const parameter = belongs(conversion, slot.parameters, input.parameter);
      if (parameter.kind !== "complete") return parameter;
      if (!parameter.value) return invalid();
    }
    const argument = input.argument;
    return argument.kind === "unavailable" ? argument : argument.value;
  } else if (form.value.kind === "merged-interface-dependency") {
    if (group === null || form.value.group !== group || form.value.arguments.length !== 1) return invalid();
    const argument = form.value.arguments[index];
    if (argument === undefined) return invalid();
    return argument;
  }
  const missing = unavailable(conversion);
  return missing.kind === "complete" ? missing.value : missing;
}

function projected(conversion: TypeConversion, signature: SigId, owner: SourceNodeRef, root: RawComponent, result: RawTypeId, first: number,
  depth: number, group: RawInterfaceGroup | null): ConversionResult<Channel> {
  if (!Number.isSafeInteger(depth) || depth < 1 || !Number.isSafeInteger(first) || first < 0) return invalid();
  const setup = admitTypePublicationStep(conversion.typeWork, 2, 2);
  if (setup !== null) return setup;
  const path: ComponentSelector[] = [{ kind: "result", signature }];
  let parent = root;
  let id = result;
  for (let position = 0; position < depth; position++) {
    const index = position === 0 ? first : 0;
    const argument = argumentAt(conversion, id, index, group);
    if (typeof argument !== "number") return argument.kind === "unavailable" ? { kind: "complete", value: argument } : argument;
    id = argument;
    const childRead = admitTypePublicationStep(conversion.typeWork, 3, 1);
    if (childRead !== null) return childRead;
    const row = conversion.raw.types.types[id];
    const component = row === undefined ? undefined : conversion.raw.types.components[row.component];
    if (row?.id !== id || component?.id !== row.component || component.id <= parent.id || !sameSource(component.root, root.root)
      || component.path?.prefix !== parent.id || component.path.step.kind !== "argument-place" || component.path.step.index !== index)
      return invalid();
    path.push({ kind: "argument-place", index });
    parent = component;
  }
  const converted = convertRawType(conversion, id);
  if (converted.kind === "unavailable") return { kind: "complete", value: converted };
  if (converted.kind !== "complete") return converted;
  const retained = admitTypePublicationStep(conversion.typeWork, 3, 3);
  return retained ?? { kind: "complete", value: { kind: "available", value: { type: converted.value.type,
    component: { root: owner, path } } } };
}

function generatorChannel(conversion: TypeConversion, select: () => RawGeneratorChannelBinding | null,
  signature: SigId, owner: SourceNodeRef, root: RawComponent, result: RawTypeId, inputs: readonly RawTypeArgument[]): ConversionResult<Channel> {
  const paid = admitTypePublicationStep(conversion.typeWork, 2);
  if (paid !== null) return paid;
  const binding = select();
  if (binding === null) return unavailable(conversion);
  const position = binding.directArgument;
  if (position === null) return unavailable(conversion);
  const formal = binding.resultParameter;
  if (formal === null || !sameSource(inputs[position]?.parameter, formal)) return invalid();
  return projected(conversion, signature, owner, root, result, position, 1, null);
}

function missingHeader(kind: HirSuspension["kind"], missing: Extract<Channel, { kind: "unavailable" }>): HirSuspension {
  return kind === "async" ? { kind, completion: missing } : { kind, yielded: missing, sent: missing, completion: missing };
}

function lowerHeader(conversion: TypeConversion, node: NodeId, original: RawSignatureId, header: Header, kind: HirSuspension["kind"]): ConversionResult<HirSuspension> {
  const paid = admitTypePublicationStep(conversion.typeWork, 4, 1);
  if (paid !== null) return paid;
  if (header.signature !== original || header.declaration.module !== conversion.raw.module || header.declaration.node !== node)
    return invalid();
  const read = admitTypePublicationStep(conversion.typeWork, 4);
  if (read !== null) return read;
  const source = conversion.raw.types.signatures[original];
  if (source?.id !== original || !sameSource(source.declaration, header.declaration)) return invalid();
  const result = source.result;
  if (result.kind === "unavailable") return { kind: "complete", value: missingHeader(kind, result) };
  const row = conversion.raw.types.types[result.value];
  const root = row === undefined ? undefined : conversion.raw.types.components[row.component];
  if (row?.id !== result.value || root?.id !== row.component || !sameSource(source.owner, root.root)
    || root.path?.prefix !== null || root.path.step.kind !== "result" || root.path.step.signature !== original) return invalid();
  const converted = signatureOf(conversion, original);
  if (converted.kind !== "complete") return converted;
  const admitted = admitTypePublicationStep(conversion.typeWork, 2);
  if (admitted !== null) return admitted;
  const owner = readSignature(conversion.deps.types, converted.value).owner;
  if (owner?.kind !== "item" || owner.value.node !== header.declaration.node) return invalid();
  const form = row.form;
  if (form.kind === "unavailable") return { kind: "complete", value: missingHeader(kind, form) };
  if (header.kind === "async-function") {
    const selected = header.completion;
    if (selected.kind === "unavailable") return { kind: "complete", value: { kind: "async", completion: selected } };
    const group = selected.value.group;
    if (conversion.raw.types.interfaceGroups[group.ordinal] !== group) return invalid();
    const completion = projected(conversion, converted.value, owner, root, result.value, 0, selected.value.depth, group);
    return completion.kind !== "complete" ? completion : { kind: "complete", value: { kind: "async", completion: completion.value } };
  }
  if (kind === "async") return invalid();
  const declaration = header.resultDeclaration;
  if (form.value.kind !== "declared" || declaration === null) {
    const missing = unavailable(conversion);
    return missing.kind !== "complete" ? missing : { kind: "complete", value: missingHeader(kind, missing.value) };
  }
  if (!sameSource(form.value.declaration, declaration)) return invalid();
  const inputs = form.value.arguments;
  const select = (read: () => RawGeneratorChannelBinding | null) =>
    generatorChannel(conversion, read, converted.value, owner, root, result.value, inputs);
  const yielded = select(() => header.yieldTypeBinding);
  if (yielded.kind !== "complete") return yielded;
  const sent = select(() => header.nextTypeBinding);
  if (sent.kind !== "complete") return sent;
  const completion = select(() => header.returnTypeBinding);
  return completion.kind !== "complete" ? completion : { kind: "complete", value: { kind,
    yielded: yielded.value, sent: sent.value, completion: completion.value } };
}

function selectHeader(conversion: SuspensionConversion, node: NodeId, mode: HirSuspension["kind"] | "yield"): ConversionResult<HirSuspension | Unavailable> {
  const lookup = admitTypePublicationStep(conversion.typeWork, 2);
  if (lookup !== null) return lookup;
  const cached = conversion.suspended?.get(node);
  if (cached !== undefined) {
    if (mode === "yield" ? cached.kind === "async" : cached.kind !== mode) return invalid();
    return { kind: "complete", value: cached };
  }
  const fact = conversion.protocols?.get(node)?.fact;
  if (fact?.kind === "unavailable") return { kind: "complete", value: fact };
  const header = fact?.value;
  if (header?.kind !== "async-function" && header?.kind !== "generator") return invalid();
  const kind = header.kind === "async-function" ? "async" : header.form === "sync" ? "generator" : "async-generator";
  if (mode === "yield" ? kind === "async" : kind !== mode) return invalid();
  const issued = admitTypePublicationStep(conversion.typeWork, 2);
  if (issued !== null) return issued;
  const association = conversion.associations.get(node)?.advertised;
  const original = association?.[0];
  if (association?.length !== 1 || original === undefined) return invalid();
  const resolved = lowerHeader(conversion, node, original, header, kind);
  if (resolved.kind !== "complete") return resolved;
  const retain = admitTypePublicationStep(conversion.typeWork, 1, conversion.suspended === null ? 2 : 1);
  if (retain !== null) return retain;
  (conversion.suspended ??= new Map()).set(node, resolved.value);
  return resolved;
}

export function lowerSuspension(conversion: SuspensionConversion, node: NodeId, kind: HirSuspension["kind"]): ConversionResult<HirSuspension> {
  const selected = selectHeader(conversion, node, kind);
  if (selected.kind !== "complete") return selected;
  if (selected.value.kind !== "unavailable") return { kind: "complete", value: selected.value };
  const retain = admitTypePublicationStep(conversion.typeWork, 1, 1);
  return retain ?? { kind: "complete", value: missingHeader(kind, selected.value) };
}

export function lowerAwaitRoute(conversion: TypeConversion, selection: Extract<RawProtocol, { readonly kind: "await" }>,
  readSubject: () => Extract<RawProtocol, { readonly kind: "await" }>["completion"] | undefined): ConversionResult<HirAwaitRoute> | Unavailable {
  const read = admitTypePublicationStep(conversion.typeWork, 2, 1);
  if (read !== null) return read;
  const route = selection.route;
  switch (route.kind) {
    case "immediate": return { kind: "complete", value: { kind: "immediate" } };
    case "native-promise": {
      const paid = admitTypePublicationStep(conversion.typeWork, 5);
      if (paid !== null) return paid;
      const { group, depth } = route;
      if (conversion.raw.types.interfaceGroups[group.ordinal] !== group || !Number.isSafeInteger(depth) || depth < 1) return invalid();
      const subject = readSubject();
      if (subject === undefined) return invalid();
      if (subject.kind === "unavailable") return subject;
      let argument = subject.value;
      for (let position = 0; position < depth; position++) {
        const next = argumentAt(conversion, argument, 0, group);
        if (typeof next !== "number") return next;
        argument = next;
      }
      const handle = convertRawType(conversion, subject.value);
      return handle.kind === "complete" ? { kind: "complete", value: { kind: "native-promise", handle: handle.value.type, depth } } : handle;
    }
    case "thenable": {
      const paid = admitTypePublicationStep(conversion.typeWork, 5, 1);
      if (paid !== null) return paid;
      const selected = route.member;
      const member = { owner: conversion.deps.definitionOf(selected), node: selected.node };
      const method = signatureOf(conversion, route.method);
      if (method.kind !== "complete") return method;
      const callback = signatureOf(conversion, route.callback);
      return callback.kind === "complete" ? { kind: "complete", value: { kind: "thenable", member, method: method.value, callback: callback.value } } : callback;
    }
  }
}

export function lowerDirectYield(conversion: SuspensionConversion, owner: DefId, node: NodeId, subject: NodeId | null): ConversionResult<CapturedFact<HirProtocolFact>> {
  const paid = admitTypePublicationStep(conversion.typeWork, 2);
  if (paid !== null) return paid;
  const captured = conversion.protocols?.get(node)?.fact;
  if (captured?.kind === "unavailable") return { kind: "complete", value: captured };
  const site = captured?.value;
  if (site?.kind !== "yield") return invalid();
  const occurrence = admitTypePublicationStep(conversion.typeWork, 5);
  if (occurrence !== null) return occurrence;
  const module = conversion.raw.module;
  if (site.form !== "value" || !sameSource(site.occurrence, { module, node }) || site.generator.module !== module
    || conversion.definitionAt.get(site.generator.node) !== owner || (subject === null ? site.operand !== null : !sameSource(site.operand, { module, node: subject })))
    return invalid();
  const mechanism = site.mechanism;
  if (mechanism.kind === "unavailable") return { kind: "complete", value: mechanism };
  if (mechanism.value !== null) return invalid();
  const selected = selectHeader(conversion, site.generator.node, "yield");
  if (selected.kind !== "complete") return selected;
  if (selected.value.kind === "unavailable") return { kind: "complete", value: selected.value };
  if (selected.value.kind === "async") return invalid();
  const { yielded, sent, completion } = selected.value;
  if (yielded.kind === "unavailable") return { kind: "complete", value: yielded };
  if (sent.kind === "unavailable") return { kind: "complete", value: sent };
  if (completion.kind === "unavailable") return { kind: "complete", value: completion };
  const retain = admitTypePublicationStep(conversion.typeWork, 1, 2);
  return retain ?? { kind: "complete", value: { kind: "available", value: { kind: "yield", subject,
    yielded: yielded.value.type, sent: sent.value.type, completion: completion.value.type } } };
}
