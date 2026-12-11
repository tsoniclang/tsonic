import type { NodeId } from "../ids/contract.js";
import type { RuleOutcome } from "../ir-infer/contract.js";
import type { TirNode, TirOperationsOf, TirProtocol, TirSyntaxOccurrence, TirTypedSyntax, TypedOperation } from "./contract.js";
import { callArgumentOperation } from "./argument-operation.js";
import { chapterSyntaxSlots, indexChapterSyntax, tirBodySyntaxOf } from "./chapter-syntax.js";

type OperationUse = { readonly kind: "operation"; readonly value: TypedOperation; readonly node: TirNode }
  | { readonly kind: "protocol"; readonly value: TirProtocol; readonly node: TirNode };

export const tirOperationsOf: TirOperationsOf = (body, source) => {
  const checked = source.bodyOf(body.body);
  const nestedRoots = new Set<NodeId>();
  if (checked !== null) {
    for (const nested of checked.nestedBodies) {
      const original = source.bodyOf(nested);
      if (original !== null) nestedRoots.add(original.root.id);
    }
    for (const parameter of checked.params) {
      const local = checked.locals[parameter.local];
      const header = local === undefined ? null : source.nodeOf(local.declaration);
      if (header?.kind === "Parameter" && local?.declaration.kind === "item"
        && local.declaration.value.owner === parameter.declaration && header.id === local.declaration.value.node
        && header.tsonic.parent === checked.owner && header.initializer !== null) nestedRoots.add(header.initializer.id);
    }
  }
  const roots: TirTypedSyntax[] = body.params.map(node => ({ kind: "formal", node }));
  roots.push(tirBodySyntaxOf(body.root));
  const opens = (node: TirSyntaxOccurrence): boolean => node === body.root || !nestedRoots.has(node.id);
  const visited = indexChapterSyntax(roots, function* (entry) {
    if (opens(entry.node)) yield* chapterSyntaxSlots(entry);
  }, () => true);
  const pending: OperationUse[] = [];
  const operation = (value: RuleOutcome<TypedOperation> | null, node: TirNode): void => {
    if (value?.kind === "decided") pending.push({ kind: "operation", value: value.decision, node });
  };
  const protocol = (value: RuleOutcome<TirProtocol>, node: TirNode): void => {
    if (value.kind === "decided") pending.push({ kind: "protocol", value: value.decision, node });
  };
  for (const entry of visited) {
    if (entry.kind !== "ordinary" && entry.kind !== "formal") continue;
    const node = entry.node;
    if (node.kind === "ExcludedExpression" || !opens(node)) continue;
    const phase = node.tsonic;
    if (phase === null) continue;
    if ("convertedType" in phase && (phase.conversion.kind === "convert" || phase.conversion.kind === "backed-convert"))
      pending.push({ kind: "operation", value: phase.conversion.operation, node });
    if ("operation" in phase) operation(phase.operation, node);
    if ("closure" in phase && phase.closure.kind === "allocated-reference")
      pending.push({ kind: "operation", value: phase.closure.operation, node });
    if ("construction" in phase) operation(phase.construction, node);
    if ("protocol" in phase) protocol(phase.protocol, node);
    if ((node.kind === "ForOfStatement" || node.kind === "ForInStatement") && node.tsonic.role !== "protocol") {
      if (node.tsonic.role === "indexed" || node.tsonic.role === "property-keys")
        pending.push({ kind: "operation", value: node.tsonic.advance, node });
      if (node.tsonic.role === "property-keys") pending.push({ kind: "operation", value: node.tsonic.keys, node });
      if (node.tsonic.role === "string") pending.push({ kind: "operation", value: node.tsonic.advance, node },
        { kind: "operation", value: node.tsonic.value, node }, { kind: "operation", value: node.tsonic.width, node },
        { kind: "operation", value: node.tsonic.test, node });
      const conversion = node.tsonic.conversion;
      if (conversion.kind === "convert" || conversion.kind === "backed-convert")
        pending.push({ kind: "operation", value: conversion.operation, node });
    }
    if ("protocols" in phase) for (const selected of phase.protocols) protocol(selected, node);
    if (node.kind === "BinaryExpression" && node.tsonic.role === "assignment") operation(node.tsonic.calculation, node);
    const application = node.kind === "CallExpression" ? "application" in node.tsonic ? node.tsonic.application : null
      : node.kind === "TaggedTemplateExpression" || node.kind === "Decorator" ? node.tsonic.application : null;
    if (application?.kind !== "decided") continue;
    const selected = application.decision;
    const completion = selected.callee.decision;
    for (const argument of selected.arguments) {
      if (argument.kind !== "provided") continue;
      const mapped = completion.parameters[argument.parameter];
      if (mapped?.kind !== "converted-argument" && mapped?.kind !== "sum-argument") continue;
      const value = callArgumentOperation(completion.parameters, selected.arguments, argument.parameter);
      if (value !== null) pending.push({ kind: "operation", value, node });
    }
  }
  const result: ReturnType<TirOperationsOf>[number][] = [];
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    const { node } = next;
    if (next.kind === "protocol") {
      for (const step of next.value.steps) pending.push({ kind: "operation", value: step.operation, node });
    } else result.push({ operation: next.value, node: { body: body.body, node: node.id }, origin: node.origin });
  }
  return result;
};
