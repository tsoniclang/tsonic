import { ProgramWork } from "./work.js";
import type { InvariantFailure } from "../diag/contract.js";
import { requirePresent } from "../diag/index.js";
import { accountFailure } from "../dataflow/index.js";
import type { ConstId, NodeId, SourceNodeRef } from "../ids/contract.js";
import { encodeKey } from "../ids/index.js";
import type { BindingVector, TypeInterner } from "../ir-types/contract.js";
import { bindingVectorKey, rigidBindings, projectBindingValues } from "../ir-types/index.js";
import type { MetadataKey, MetadataRecord } from "../ir-facts/contract.js";
import type { HirFieldBindingCapture } from "../ir-hir/contract.js";
import type { TirVerifierInput } from "../ir-tir/contract.js";
import type { MirOperand, MirRvalue, MirSite, MirTerminator } from "../ir-mir/contract.js";
import type { ProgramVerificationResult, ProgramVerificationContext, PublishedBody } from "./contract.js";
import type { ProgramLookup } from "./work.js";
import type { ProgramViolation } from "./work-data.js";
import type { InstantiationAllocationStop } from "./work.js";
import { artifactEnvironmentKey, numberDetail, textDetail, uniqueRows } from "./program-values.js";
import { chargeInstantiationWork, emitInstantiationRecord } from "./work.js";
import { programTypeWork } from "./verification-work.js";

const sourceKey = (source: SourceNodeRef): string => encodeKey([source.kind,
  source.kind === "body" ? source.value.body : source.value.owner, source.value.node]);
const stopped = (stop: InstantiationAllocationStop): ProgramVerificationResult => {
  return stop.kind === "resource-limit" && stop.dimension === "created-records" ? { ...stop, site: { kind: "index" } } : stop;
};
const rootOccurrence = (metadata: MetadataRecord): SourceNodeRef | null => metadata.kind === "data-layout"
  ? metadata.occurrence : metadata.kind === "memory-layout" ? metadata.layouts[metadata.root]?.occurrence ?? null
  : metadata.fields[metadata.root]?.occurrence ?? null;

const missingSwitchCase: InvariantFailure = { owner: "ir-program", query: null, origin: null,
  message: "A MIR switch must retain its actual dense case inventory." };
const missingOperandRow: InvariantFailure = { owner: "ir-program", query: null, origin: null,
  message: "A MIR operand vector must retain its actual dense row inventory." };

function authorize(published: Extract<PublishedBody, { readonly kind: "selected" }>, input: TirVerifierInput, lookup: ProgramLookup,
  context: ProgramVerificationContext, types: TypeInterner,
  requests: Iterable<{ readonly node: NodeId; readonly key: MetadataKey }>, allowed: Map<NodeId, Set<string>>): ProgramVerificationResult {
  const candidates: { readonly node: NodeId; readonly key: MetadataKey; readonly vector: number }[] = [];
  const vectors: BindingVector[] = [];
  function allow(node: NodeId, key: MetadataKey): InstantiationAllocationStop | null {
    const stop = emitInstantiationRecord(ProgramWork.state(context.resources));
    if (stop !== null) return stop;
    const encoded = artifactEnvironmentKey(key.definition, key.bindings);
    const existing = allowed.get(node);
    if (existing === undefined) allowed.set(node, new Set([encoded]));
    else existing.add(encoded);
    return null;
  }
  for (const row of published.observations.rows) {
    const stop = allow(row.node, row.layout.metadata);
    if (stop !== null) return stopped(stop);
    if (row.field !== null) {
      const stop = allow(row.node, row.field.metadata);
      if (stop !== null) return stopped(stop);
    }
  }
  const consider = (node: NodeId, key: MetadataKey, record: MetadataRecord,
    source: SourceNodeRef, bindings: BindingVector): InstantiationAllocationStop | null => {
    const actual = rootOccurrence(record);
    if (actual === null || sourceKey(actual) !== sourceKey(source) || input.nodeOf(source) === null) return null;
    const stop = emitInstantiationRecord(ProgramWork.state(context.resources));
    if (stop !== null) return stop;
    const vector = vectors.length;
    vectors.push(bindings);
    candidates.push({ node, key, vector });
    return null;
  };
  const field = (node: NodeId, key: MetadataKey, record: MetadataRecord,
    capture: HirFieldBindingCapture): InstantiationAllocationStop | null => {
    if (capture.occurrence.body !== published.instance.body
      || capture.field.kind !== "available" || capture.bindings.kind !== "available") return null;
    if (record.kind === "memory-field") return consider(node, key, record, capture.field.value, capture.bindings.value);
    if (record.kind !== "memory-layout") return null;
    const selected = input.nodeOf(capture.field.value)?.tsonic;
    if (selected === undefined || selected === null || !("value" in selected)) return null;
    const memory = "memory" in selected.value ? selected.value.memory : null;
    if (memory === null || memory.kind !== "available" || memory.value === null || memory.value.kind !== "field"
      || sourceKey(memory.value.occurrence) !== sourceKey(capture.field.value) || memory.value.fieldLayout.kind !== "available") return null;
    const layout = input.nodeOf(memory.value.fieldLayout.value)?.tsonic;
    if (layout === undefined || layout === null || !("value" in layout)) return null;
    const descriptor = "memory" in layout.value ? layout.value.memory : null;
    if (descriptor === null || descriptor.kind !== "available" || descriptor.value === null
      || (descriptor.value.kind !== "value" && descriptor.value.kind !== "array")
      || sourceKey(descriptor.value.occurrence) !== sourceKey(memory.value.fieldLayout.value)
      || descriptor.value.bindings.kind !== "available") return null;
    return consider(node, key, record, memory.value.fieldLayout.value, descriptor.value.bindings.value);
  };
  for (const request of requests) {
    const stop = chargeInstantiationWork(ProgramWork.state(context.resources));
    if (stop !== null) return stopped(stop);
    const source: SourceNodeRef = { kind: "body", value: { body: published.instance.body, node: request.node } };
    const node = input.nodeOf(source);
    const annotation = node?.tsonic;
    const record = lookup.metadata.get(artifactEnvironmentKey(request.key.definition, request.key.bindings));
    if (annotation === undefined || annotation === null || !("core" in annotation) || record === undefined || record === null) continue;
    const capturedField = annotation.core.fieldBinding;
    if (capturedField.kind === "available" && capturedField.value !== null && capturedField.value.occurrence.node === request.node) {
      const stop = field(request.node, request.key, record, capturedField.value);
      if (stop !== null) return stopped(stop);
    }
    const pointer = annotation.core.pointerOperation;
    if (pointer.kind === "available" && pointer.value !== null && pointer.value.family === "raw-memory") {
      const operation = pointer.value;
      const descriptor = operation.operation === "to-raw" || operation.operation === "reinterpret" ? operation.layout : operation.dataLayout;
      const expectedKind = operation.operation === "to-raw" || operation.operation === "reinterpret" ? "memory-layout" : "data-layout";
      const selected = input.nodeOf(descriptor)?.tsonic;
      if (record.kind === expectedKind && selected !== undefined && selected !== null && "core" in selected) {
        const value = "value" in selected ? selected.value : selected;
        const memory = "memory" in value ? value.memory : null;
        const kind = record.kind === "memory-layout" ? record.layouts[record.root]?.kind : record.kind;
        if (memory !== null && memory.kind === "available" && memory.value !== null && memory.value.bindings.kind === "available"
          && memory.value.kind === kind && sourceKey(memory.value.occurrence) === sourceKey(descriptor)) {
          const stop = consider(request.node, request.key, record, descriptor, memory.value.bindings.value);
          if (stop !== null) return stopped(stop);
        }
      }
    }
    const capturedRecord = annotation.core.recordBinding;
    if (capturedRecord.kind === "available" && capturedRecord.value !== null) {
      const capture = capturedRecord.value;
      if (capture.occurrence.body !== published.instance.body || capture.occurrence.node !== request.node) continue;
      if (record.kind === "memory-layout" && capture.layout.kind === "available" && capture.bindings.kind === "available") {
        const stop = consider(request.node, request.key, record, capture.layout.value, capture.bindings.value);
        if (stop !== null) return stopped(stop);
      }
      for (const linked of capture.fields) {
        const stop = chargeInstantiationWork(ProgramWork.state(context.resources));
        if (stop !== null) return stopped(stop);
        const linkedNode = input.nodeOf({ kind: "body", value: linked.binding });
        const linkedAnnotation = linkedNode?.tsonic;
        if (linkedAnnotation === undefined || linkedAnnotation === null || !("core" in linkedAnnotation)) continue;
        const linkedCapture = linkedAnnotation.core.fieldBinding;
        if (linkedCapture.kind === "available" && linkedCapture.value !== null
          && linkedCapture.value.occurrence.body === linked.binding.body && linkedCapture.value.occurrence.node === linked.binding.node) {
          const stop = field(request.node, request.key, record, linkedCapture.value);
          if (stop !== null) return stopped(stop);
        }
      }
    }
  }
  let selected: readonly (BindingVector | null)[] = vectors;
  if (published.instance.bindings.kind === "instantiated" && vectors.length !== 0) {
    const meter = ProgramWork.state(context.resources);
    const transformed = projectBindingValues(types, { types: [], signatures: [], bindings: vectors },
      published.instance.bindings.bindings, meter.limits.typeExpansion, programTypeWork(meter));
    if (transformed.kind !== "complete") {
      const original = meter.failure ?? accountFailure(meter.account);
      if (original !== null) return stopped(original);
      if (transformed.kind === "resource-limit" && (transformed.dimension === "depth" || transformed.dimension === "visits"
        || transformed.dimension === "union-members" || transformed.dimension === "intersection-members"))
        return { ...transformed, site: { kind: "body", instance: published.instance } };
      throw new TypeError("Metadata projection retains the original work or expansion stop.");
    }
    selected = transformed.value.bindings;
  }
  for (const candidate of candidates) {
    const vector = selected[candidate.vector];
    if (vector === undefined || vector === null) continue;
    const scope = candidate.key.bindings.kind === "parametric" ? context.facts.bindingScopeOf(candidate.key.definition) : null;
    const expected = candidate.key.bindings.kind === "instantiated" ? candidate.key.bindings.bindings
      : scope === null ? null : rigidBindings(scope);
    if (expected !== null && bindingVectorKey(vector) === bindingVectorKey(expected)) {
      const stop = allow(candidate.node, candidate.key);
      if (stop !== null) return stopped(stop);
    }
  }
  return { kind: "complete", violations: [] };
}

export function verifyMetadataOperands(published: Extract<PublishedBody, { readonly kind: "selected" }>, input: TirVerifierInput, lookup: ProgramLookup,
  context: ProgramVerificationContext, types: TypeInterner): ProgramVerificationResult {
  const meter = ProgramWork.state(context.resources);
  const prior = meter.failure ?? accountFailure(meter.account);
  if (prior !== null) return stopped(prior);
  const allowed = new Map<NodeId, Set<string>>();
  const requested = new Map<string, { readonly node: NodeId; readonly key: MetadataKey;
    readonly uses: { readonly constant: number; readonly path: string }[] }>();
  let refusal: InstantiationAllocationStop | null = null;
  const constants = uniqueRows(published.mir.constants, constant => encodeKey([constant.id]));
  const constantKeys = new Map<string, string>();
  const violations: ProgramViolation[] = [];
  function operand(read: () => MirOperand | null, site: MirSite, path: string): void {
    refusal = chargeInstantiationWork(meter);
    if (refusal !== null) return;
    const value = read();
    if (value !== null && value.kind === "constant") useConstant(value.constant, site, path);
  }
  function operandRows<Row>(rows: readonly Row[], read: (row: Row) => MirOperand | null, site: MirSite, path: string, suffix: string): void {
    for (let position = 0; position < rows.length; position += 1) {
      operand(() => read(requirePresent(rows[position], missingOperandRow)), site, path + "[" + position + "]" + suffix);
      if (refusal !== null) return;
    }
  }
  function useConstant(id: ConstId, site: MirSite, path: string): void {
    const identity = encodeKey([id]);
    const constant = constants.get(identity);
    if (constant === undefined || constant === null || constant.value.kind !== "metadata") return;
    let key = constantKeys.get(identity);
    if (key === undefined) {
      key = artifactEnvironmentKey(constant.value.definition, constant.value.bindings);
      constantKeys.set(identity, key);
    }
    if (site.tir.body !== published.instance.body) {
      violations.push({ rule: "metadata-constant-not-materialised", site: { kind: "body", instance: published.instance },
        detail: [textDetail(path), numberDetail(id), textDetail(key)] });
      return;
    }
    const position = encodeKey([site.tir.node, key]);
    let request = requested.get(position);
    if (request === undefined) {
      refusal = emitInstantiationRecord(meter);
      if (refusal !== null) return;
      request = { node: site.tir.node, key: constant.value, uses: [] };
      requested.set(position, request);
    }
    refusal = emitInstantiationRecord(meter);
    if (refusal !== null) return;
    request.uses.push({ constant: id, path });
  }
  function rvalue(value: MirRvalue, site: MirSite, path: string): void {
    switch (value.kind) {
      case "use":
      case "unary":
      case "convert": operand(() => value.operand, site, path + ".operand"); break;
      case "binary":
        operand(() => value.left, site, path + ".left");
        if (refusal !== null) return;
        operand(() => value.right, site, path + ".right");
        break;
      case "aggregate": {
        const aggregate = value.aggregate;
        switch (aggregate.kind) {
          case "array":
          case "tuple":
          case "fixed-array":
            operandRows(aggregate.elements, entry => entry, site, path + ".aggregate.elements", "");
            break;
          case "object":
          case "record":
            operandRows(aggregate.fields, field => field.value, site, path + ".aggregate.fields", ".value");
            break;
        }
        break;
      }
      case "address-of":
      case "closure": break;
    }
  }
  function terminator(value: MirTerminator, path: string): void {
    switch (value.kind) {
      case "goto":
      case "unreachable": break;
      case "switch":
        operand(() => value.operand, value, path + ".operand");
        if (refusal !== null) return;
        const targets = value.targets;
        for (let position = 0; position < targets.length; position += 1) {
          refusal = chargeInstantiationWork(meter);
          if (refusal !== null) return;
          const target = requirePresent(targets[position], missingSwitchCase);
          useConstant(target.constant, value, path + ".targets[" + position + "].constant");
          if (refusal !== null) return;
        }
        break;
      case "call": {
        const callee = value.callee;
        if (callee.kind === "indirect") operand(() => callee.operand, value, path + ".callee.operand");
        if (refusal !== null) return;
        const receiver = value.receiver;
        if (receiver !== null) operand(() => receiver, value, path + ".receiver");
        if (refusal !== null) return;
        operandRows(value.arguments, argument => argument.kind === "value" ? argument.operand : null, value, path + ".arguments", ".operand");
        break;
      }
      case "invoke":
        operandRows(value.operands, entry => entry, value, path + ".operands", "");
        break;
      case "await":
      case "throw": operand(() => value.operand, value, path + ".operand"); break;
      case "array-start": {
        const range = value.range;
        if (range !== null) operand(() => range, value, path + ".range");
        break;
      }
      case "yield": {
        const yielded = value.operand;
        if (yielded !== null) operand(() => yielded, value, path + ".operand");
        break;
      }
      case "delegate": operand(() => value.iterator, value, path + ".iterator"); break;
      case "return": {
        const returned = value.value;
        if (returned !== null) operand(() => returned, value, path + ".value");
        break;
      }
    }
  }
  for (const [blockIndex, block] of published.mir.blocks.entries()) {
    const path = "mir.blocks[" + blockIndex + "]";
    for (const [position, statement] of block.statements.entries()) {
      switch (statement.kind) {
        case "storage-live":
        case "storage-dead":
        case "array-range":
        case "array-finish": break;
        case "array-element": operand(() => statement.operand, statement, path + ".statements[" + position + "].operand"); break;
        case "assign": rvalue(statement.value, statement, path + ".statements[" + position + "].value"); break;
      }
      if (refusal !== null) return stopped(refusal);
    }
    terminator(block.terminator, path + ".terminator");
    if (refusal !== null) return stopped(refusal);
  }
  const authorization = authorize(published, input, lookup, context, types, requested.values(), allowed);
  if (authorization.kind !== "complete") return authorization;
  for (const request of requested.values()) {
    const key = artifactEnvironmentKey(request.key.definition, request.key.bindings);
    if (!allowed.get(request.node)?.has(key)) for (const use of request.uses) {
      const stop = chargeInstantiationWork(meter) ?? emitInstantiationRecord(meter);
      if (stop !== null) return stopped(stop);
      violations.push({ rule: "metadata-constant-not-materialised", site: { kind: "body", instance: published.instance },
        detail: [textDetail(use.path), numberDetail(use.constant), textDetail(key)] });
    }
  }
  return { kind: "complete", violations };
}
