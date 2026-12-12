import type {
  AppliedAccessorArm, AppliedAccessorSelection, ApplicationDecision, ApplicationSelection, CandidateArgument, CandidateEndpoint, ClosureCaptureEvidence, ConstructionPartDecision, DeferredDecision, DeferredInvocation, EmbeddingDecision,
  MemberDecision, NativeClosureAllocation, ObjectFieldInitialization, OperationDecision, OperationExecution, OperationIdentity, ParameterMapping, ProtocolStepDecision,
  LiteralConstructionPart, NativeArrayConstructionOperation, NativeArrayConstructionPart, NativeArrayPlan, RefinementDecision, RuleContext, RuleOutcome,
} from "../ir-infer/contract.js";
import type {
  ConversionDecision, ForwardedFormalResult, MemberSelection, ResolvedCallee, TirAccessorApplication, TirApplication, TirArgument, TirIndirectCallee, TirProtocol, TirProtocolStep, TirRestPart, TirVirtualCallee, TypedOperation, TypedOperationOf, TypedValue,
} from "../ir-tir/contract.js";
import type {
  CapturedFact, CheckedClassQualifier, HirCallableEndpoint, HirCapturedType, HirCoreCapture, HirFieldBindingCapture, HirFieldMarkerCapture, HirMarkersCapture, HirPointerTypeCapture, HirRecordBindingCapture, PreparedSyntaxSlot, SyntaxCopyResult,
} from "../ir-hir/contract.js";
import type { ArtifactBindings, BindingVector, NativeSumInjection, TypeEvidence } from "../ir-types/contract.js";
import type { TyId } from "../ids/contract.js";
import type { MirAccessorCallee } from "../ir-mir/contract.js";
import type { TypeReferenceRewrite } from "./canonical-types.js";
import type { InvariantFailure } from "../diag/contract.js";
import { requirePresent } from "../diag/index.js";
import type { PreparedReferenceProjection, ProjectionInventory, SpecializationReplay } from "./program-values.js";
import type { InstantiationStop } from "./work.js";
import {
  deferComponentProjection, deferProjection, inventoryFields, inventoryRecord, inventorySignature, inventoryType,
  prepareArtifactBindings, prepareArtifactBindingsWith, prepareBindingsProjection, prepareEndpoint, prepareEvidenceProjection, prepareInstance, prepareInstanceWith, prepareProjectionRows, prepareProjectionRowsWith,
} from "./program-values.js";
import { chargeInstantiationWork, reserveInstantiationRecord } from "./work.js";
import type { DataflowResult } from "../dataflow/contract.js";

export type PreparedPhase<Value> = PreparedReferenceProjection<Value>;
export type PhaseProject<Value> = PreparedSyntaxSlot<Value, TypeReferenceRewrite>;

export function withPlan<Before, After>(source: PreparedPhase<Before>,
  next: (ready: PhaseProject<Before>) => PreparedPhase<After>,
): PreparedPhase<After> {
  return source.kind === "refused" ? source : next(source.value);
}

export function paidPhase<Value>(scan: ProjectionInventory, fields: number, next: () => PreparedPhase<Value>): PreparedPhase<Value> {
  const stop = inventoryRecord(scan, fields);
  return stop === null ? next() : { kind: "refused", stop };
}

export function holdPhase<Value>(value: Value): PreparedPhase<Value> {
  return { kind: "copied", value: () => value };
}

export function borrowPhase<Value>(scan: ProjectionInventory, fields: number, value: Value): PreparedPhase<Value> {
  const stop = inventoryFields(scan, fields);
  return stop === null ? holdPhase(value) : { kind: "refused", stop };
}

export function typePhase(scan: ProjectionInventory, type: TyId): PreparedPhase<TyId> {
  const stop = inventoryType(scan, type);
  return stop === null ? { kind: "copied", value: image => image.type(type) } : { kind: "refused", stop };
}

export function optionalTypePhase(scan: ProjectionInventory, type: TyId | null): PreparedPhase<TyId | null> {
  return type === null ? holdPhase(null) : typePhase(scan, type);
}

export function typesPhase(scan: ProjectionInventory, types: readonly TyId[]): PhaseProject<readonly TyId[]> {
  return prepareProjectionRows(scan, types, read => {
    const stop = chargeInstantiationWork(scan.meter);
    if (stop !== null) return { kind: "refused", stop };
    const type = read();
    scan.types.add(type);
    return { kind: "copied", value: image => image.type(type) };
  });
}

function prepareEmbedding(scan: ProjectionInventory, value: EmbeddingDecision): PreparedPhase<EmbeddingDecision> {
  switch (value.kind) {
    case "identity": case "refused": return borrowPhase(scan, 1, value);
    case "native-sum": return paidPhase(scan, 2, () =>
      withPlan(prepareNativeSumInjection(scan, value.injection), injection => ({
        kind: "copied", value: image => ({ kind: "native-sum", injection: injection(image) }),
      })));
    case "conversion": return paidPhase<EmbeddingDecision>(scan, 3, () => {
      const { conversion, check } = value;
      if (conversion !== "absence") return { kind: "copied", value: () => ({ kind: "conversion", conversion, check }) };
      const stop = inventoryFields(scan, 1);
      if (stop !== null) return { kind: "refused", stop };
      const { transport } = value;
      return { kind: "copied", value: () => ({ kind: "conversion", conversion, check, transport }) };
    });
  }
}

export function prepareMember(scan: ProjectionInventory, value: MemberDecision): PreparedReferenceProjection<MemberDecision> {
  const header = inventoryRecord(scan, 10);
  if (header !== null) return { kind: "refused", stop: header };
  const rawGetter = value.getter;
  const getter = rawGetter === null ? () => null : deferProjection(scan, () => prepareEndpoint(scan, () => rawGetter, "image"));
  const rawSetter = value.setter;
  const setter = rawSetter === null ? () => null : deferProjection(scan, () => prepareEndpoint(scan, () => rawSetter, "image"));
  return prepareMemberFields(scan, value, getter, setter);
}

function prepareMemberFields(scan: ProjectionInventory, value: MemberDecision, getter: PhaseProject<HirCallableEndpoint | null>,
  setter: PhaseProject<HirCallableEndpoint | null>): PreparedPhase<MemberDecision> {
  const read = value.read;
  const readStop = inventoryType(scan, read);
  if (readStop !== null) return { kind: "refused", stop: readStop };
  const write = value.write;
  const writeStop = inventoryType(scan, write);
  if (writeStop !== null) return { kind: "refused", stop: writeStop };
  const bindings = prepareBindingsProjection(scan, value.bindings);
  if (bindings.kind === "refused") return bindings;
  const { key, origins, selectedDeclarations, primary, location } = value;
  let selectedLocation = location;
  if (location.kind === "static") {
    const header = inventoryRecord(scan, 2);
    if (header !== null) return { kind: "refused", stop: header };
    const { field, qualifier } = location;
    const item = inventoryRecord(scan, 2);
    if (item !== null) return { kind: "refused", stop: item };
    selectedLocation = { kind: "static", field: { owner: field.owner, node: field.node }, qualifier };
  } else if (location.kind === "method") {
    const header = inventoryRecord(scan, 1);
    if (header !== null) return { kind: "refused", stop: header };
    const { call } = location;
    const node = inventoryRecord(scan, 2);
    if (node !== null) return { kind: "refused", stop: node };
    selectedLocation = { kind: "method", call: { body: call.body, node: call.node } };
  } else if (location.kind === "accessor") {
    const read = inventoryFields(scan, 1);
    if (read !== null) return { kind: "refused", stop: read };
    if (location.receiver === "static") {
      const header = inventoryRecord(scan, 1);
      if (header !== null) return { kind: "refused", stop: header };
      const qualifier = copyClassQualifier(scan, () => location.qualifier);
      if ("kind" in qualifier) return qualifier;
      selectedLocation = { kind: "accessor", receiver: "static", qualifier };
    }
  }
  return { kind: "copied", value: rewrite => ({
    key, origins, selectedDeclarations, primary, location: selectedLocation, bindings: bindings.value(rewrite),
    read: read === null ? null : rewrite.type(read), write: write === null ? null : rewrite.type(write),
    getter: getter(rewrite), setter: setter(rewrite),
  }) };
}

export function prepareApplication(scan: ProjectionInventory, value: ApplicationDecision): PreparedReferenceProjection<ApplicationDecision> {
  return prepareApplicationWith(scan, value, (_bindings, decision) => ({ kind: "copied", value: decision }));
}

export function prepareParameterMappings(scan: ProjectionInventory, values: readonly ParameterMapping[]): PhaseProject<readonly ParameterMapping[]> {
  return prepareProjectionRows<ParameterMapping, ParameterMapping>(scan, values, read => {
    const slot = chargeInstantiationWork(scan.meter);
    if (slot !== null) return { kind: "refused", stop: slot };
    const parameter = read();
    switch (parameter.kind) {
      case "argument":
      case "returned-location":
      case "default":
      case "rest": return { kind: "copied", value: () => parameter };
      case "array-rest": {
        const reserved = reserveInstantiationRecord(scan.meter) ?? inventoryFields(scan, 4);
        if (reserved !== null) return { kind: "refused", stop: reserved };
        const { parameter: ordinal, passing } = parameter;
        const arguments_ = prepareProjectionRows(scan, parameter.arguments, read => {
          const admitted = chargeInstantiationWork(scan.meter);
          return admitted === null ? holdPhase(read()) : { kind: "refused", stop: admitted };
        });
        return withPlan(prepareOperationDecisionAs<NativeArrayConstructionOperation, NativeArrayPlan["execution"]>(scan, parameter.plan,
          identity => prepareNativeArray(scan, identity)), plan =>
          ({ kind: "copied", value: image => ({ kind: "array-rest", parameter: ordinal, passing, arguments: arguments_(image), plan: plan(image) }) }));
      }
      case "converted-argument": {
        const stop = reserveInstantiationRecord(scan.meter) ?? inventoryFields(scan, 5) ?? inventoryRecord(scan, 3);
        if (stop !== null) return { kind: "refused", stop };
        const { parameter: formal, argument, component, conversion } = parameter;
        const { from, to, kind } = conversion;
        const typeStop = inventoryType(scan, from) ?? inventoryType(scan, to);
        if (typeStop !== null) return { kind: "refused", stop: typeStop };
        return { kind: "copied", value: rewrite => ({
          kind: "converted-argument", parameter: formal, argument, component, passing: "by-value",
          conversion: { from: rewrite.type(from), to: rewrite.type(to), kind },
        }) };
      }
      case "sum-argument": {
        const stop = reserveInstantiationRecord(scan.meter) ?? inventoryFields(scan, 5);
        if (stop !== null) return { kind: "refused", stop };
        const { parameter: formal, argument, component, injection } = parameter;
        return withPlan(prepareNativeSumInjection(scan, injection), project => ({ kind: "copied", value: rewrite => ({
          kind: "sum-argument", parameter: formal, argument, component, passing: "by-value",
          injection: project(rewrite),
        }) }));
      }
      case "reference-argument": {
        const stop = reserveInstantiationRecord(scan.meter) ?? inventoryFields(scan, 5) ?? inventoryRecord(scan, 3);
        if (stop !== null) return { kind: "refused", stop };
        const { parameter: ordinal, argument, view } = parameter;
        const { caller, formal, fields } = view;
        const typeStop = inventoryType(scan, caller) ?? inventoryType(scan, formal);
        if (typeStop !== null) return { kind: "refused", stop: typeStop };
        const rows = prepareProjectionRows(scan, fields, read => {
          const rowStop = inventoryRecord(scan, 5);
          if (rowStop !== null) return { kind: "refused", stop: rowStop };
          const { parent, caller, formal, callerType, formalType } = read();
          const fieldStop = inventoryType(scan, callerType) ?? inventoryType(scan, formalType);
          if (fieldStop !== null) return { kind: "refused", stop: fieldStop };
          return { kind: "copied", value: rewrite => ({
            parent, caller, formal, callerType: rewrite.type(callerType), formalType: rewrite.type(formalType),
          }) };
        });
        return { kind: "copied", value: rewrite => ({
          kind: "reference-argument", parameter: ordinal, argument, component: null, passing: "by-value",
          view: { caller: rewrite.type(caller), formal: rewrite.type(formal), fields: rows(rewrite) },
        }) };
      }
      case "omitted": case "native-default": {
        const rowStop = reserveInstantiationRecord(scan.meter) ?? inventoryFields(scan, 3);
        if (rowStop !== null) return { kind: "refused", stop: rowStop };
        const type = parameter.type;
        const stop = inventoryType(scan, type);
        if (stop !== null) return { kind: "refused", stop };
        const { kind, parameter: index } = parameter;
        return { kind: "copied", value: rewrite => ({ kind, parameter: index, type: rewrite.type(type) }) };
      }
    }
  });
}

function prepareApplicationWith<Output>(scan: ProjectionInventory, value: ApplicationDecision,
  finish: (implementation: BindingVector, decision: PhaseProject<ApplicationDecision>) => PreparedPhase<Output>,
): PreparedPhase<Output> {
  const header = inventoryRecord(scan, 9);
  if (header !== null) return { kind: "refused", stop: header };
  const parameters = prepareParameterMappings(scan, value.parameters);
  const advertised = prepareEndpoint(scan, () => value.advertised, "image");
  if (advertised.kind === "refused") return advertised;
  const api = prepareEndpoint(scan, () => value.api, "image");
  if (api.kind === "refused") return api;
  const bindings = prepareBindingsProjection(scan, value.bindings);
  if (bindings.kind === "refused") return bindings;
  const originalImplementation = value.implementationBindings;
  const implementation = prepareBindingsProjection(scan, originalImplementation);
  if (implementation.kind === "refused") return implementation;
  const completionHeader = inventoryRecord(scan, 4);
  if (completionHeader !== null) return { kind: "refused", stop: completionHeader };
  const entry = value.completion;
  const signature = entry.signature;
  const signatureStop = inventorySignature(scan, signature);
  if (signatureStop !== null) return { kind: "refused", stop: signatureStop };
  const completion = entry.completion;
  const completionStop = inventoryType(scan, completion);
  if (completionStop !== null) return { kind: "refused", stop: completionStop };
  const yielded = entry.yielded;
  const yieldedStop = inventoryType(scan, yielded);
  if (yieldedStop !== null) return { kind: "refused", stop: yieldedStop };
  const sent = entry.sent;
  const sentStop = inventoryType(scan, sent);
  if (sentStop !== null) return { kind: "refused", stop: sentStop };
  const result = value.result;
  const resultStop = inventoryType(scan, result);
  if (resultStop !== null) return { kind: "refused", stop: resultStop };
  const { candidate, activation } = value;
  return finish(originalImplementation, rewrite => ({
    candidate, activation, advertised: advertised.value(rewrite), api: api.value(rewrite),
    bindings: bindings.value(rewrite), implementationBindings: implementation.value(rewrite), parameters: parameters(rewrite),
    completion: { signature: rewrite.signature(signature), completion: rewrite.type(completion),
      yielded: yielded === null ? null : rewrite.type(yielded), sent: sent === null ? null : rewrite.type(sent) },
    result: rewrite.type(result),
  }));
}

function prepareApplicationSelection(scan: ProjectionInventory, selection: ApplicationSelection): PreparedPhase<ApplicationSelection> {
  return paidPhase(scan, 8, () => {
    const parameters = prepareParameterMappings(scan, selection.parameters);
    const advertised = prepareEndpoint(scan, () => selection.advertised, "image");
    if (advertised.kind === "refused") return advertised;
    const api = prepareEndpoint(scan, () => selection.api, "image");
    if (api.kind === "refused") return api;
    const bindings = prepareBindingsProjection(scan, selection.bindings);
    if (bindings.kind === "refused") return bindings;
    const implementation = prepareBindingsProjection(scan, selection.implementationBindings);
    if (implementation.kind === "refused") return implementation;
    return paidPhase(scan, 4, () => {
      const { signature, completion, yielded, sent } = selection.completion;
      const cut = inventorySignature(scan, signature) ?? inventoryType(scan, completion)
        ?? inventoryType(scan, yielded) ?? inventoryType(scan, sent);
      if (cut !== null) return { kind: "refused", stop: cut };
      const { candidate, activation } = selection;
      return { kind: "copied", value: image => ({ candidate, activation,
        advertised: advertised.value(image), api: api.value(image), parameters: parameters(image),
        bindings: bindings.value(image), implementationBindings: implementation.value(image),
        completion: { signature: image.signature(signature), completion: image.type(completion),
          yielded: yielded === null ? null : image.type(yielded), sent: sent === null ? null : image.type(sent) },
      }) };
    });
  });
}

function prepareProtocolStep(scan: ProjectionInventory, read: () => ProtocolStepDecision): PreparedPhase<ProtocolStepDecision> {
  return paidPhase<ProtocolStepDecision>(scan, 4, () => {
    const value = read();
    const operands = typesPhase(scan, value.operands);
    return withPlan(typePhase(scan, value.result), result => {
      const operation = value.operation;
      const { role } = value;
      switch (operation.kind) {
        case "call": return paidPhase<ProtocolStepDecision>(scan, 2, () =>
          withPlan(prepareApplication(scan, operation.application), application => ({
            kind: "copied", value: image => ({ role, operands: operands(image), result: result(image),
              operation: { kind: "call", application: application(image) } }),
          })));
        case "core": return paidPhase<ProtocolStepDecision>(scan, 3, () =>
          withPlan(prepareBindingsProjection(scan, operation.bindings), bindings => {
            const declaration = operation.declaration;
            return { kind: "copied", value: image => ({ role, operands: operands(image), result: result(image),
              operation: { kind: "core", declaration, bindings: bindings(image) } }) };
          }));
        case "await": return paidPhase<ProtocolStepDecision>(scan, 2, () => {
          const route = operation.route;
          return { kind: "copied", value: image => ({ role, operands: operands(image), result: result(image), operation: { kind: "await", route } }) };
        });
        case "completion": {
          const stop = inventoryRecord(scan, 1);
          return stop === null ? { kind: "copied", value: image => ({ role, operands: operands(image), result: result(image), operation }) }
            : { kind: "refused", stop };
        }
      }
    });
  });
}

type ConversionIdentity = OperationIdentity & { readonly kind: "conversion" };
type BackedIdentity = OperationIdentity & { readonly kind: "library" | "core" };

function prepareConversionIdentity(scan: ProjectionInventory, value: ConversionIdentity): PreparedPhase<ConversionIdentity> {
  return paidPhase(scan, 4, () => withPlan(typePhase(scan, value.from), from =>
    withPlan(typePhase(scan, value.to), to =>
      withPlan(prepareEmbedding(scan, value.embedding), embedding => ({
        kind: "copied", value: image => ({ kind: "conversion", from: from(image), to: to(image), embedding: embedding(image) }),
      })))));
}

function prepareBackedIdentity(scan: ProjectionInventory, value: BackedIdentity): PreparedPhase<BackedIdentity> {
  return paidPhase(scan, 3, () => withPlan(prepareBindingsProjection(scan, value.bindings), bindings => {
    const { kind, declaration } = value;
    return { kind: "copied", value: image => ({ kind, declaration, bindings: bindings(image) }) };
  }));
}

function prepareClosureAllocation(scan: ProjectionInventory, value: NativeClosureAllocation): PreparedPhase<NativeClosureAllocation> {
  return paidPhase(scan, 4, () => withPlan(prepareInstance(scan, value.instance, null), instance => {
    const { provided, binding } = value;
    return { kind: "copied", value: image => ({ kind: "closure-allocate", binding, instance: instance(image), provided }) };
  }));
}

function prepareOperationIdentity(scan: ProjectionInventory, value: OperationIdentity, at: string): PreparedPhase<OperationIdentity> {
  switch (value.kind) {
    case "native-operator": case "bigint-operator": case "string-operator": case "boolean-operator":
    case "optional-scalar-equality": case "absence-test": case "reference-identity": case "pointer-address": case "pointer-read": case "pointer-write": case "pointer-offset":
    case "string-interpolation": case "native-default": case "discard": case "unsafe-context": return borrowPhase(scan, 1, value);
    case "runtime-category": return borrowPhase(scan, 3, value);
    case "utf16-string-iteration": return paidPhase(scan, 2, () => {
      const step = value.step;
      return { kind: "copied", value: () => ({ kind: "utf16-string-iteration", step }) };
    });
    case "property-key-view": return paidPhase(scan, 1, () => ({
      kind: "copied", value: () => ({ kind: "property-key-view" }),
    }));
    case "closure-allocate": return prepareClosureAllocation(scan, value);
    case "class-test": return paidPhase(scan, 3, () =>
      paidPhase(scan, 2, () => {
        const { owner, node } = value.target;
        return paidPhase(scan, 2, () => {
          const { body, node: qualifier } = value.qualifier;
          return { kind: "copied", value: () => ({ kind: "class-test", target: { owner, node }, qualifier: { body, node: qualifier } }) };
        });
      }));
    case "array-extent": return paidPhase(scan, 4, () => {
      const { owner, node } = value.declaration;
      const holding = value.holding;
      return { kind: "copied", value: () => ({ kind: "array-extent", declaration: { owner, node }, holding }) };
    });
    case "string-extent": case "string-search": return paidPhase(scan, 3, () => {
      const kind = value.kind;
      const { owner, node } = value.declaration;
      return { kind: "copied", value: () => ({ kind, declaration: { owner, node } }) };
    });
    case "mixed-integer-comparison": return paidPhase(scan, 4, () => {
      const { operator, left, right } = value;
      return { kind: "copied", value: () => ({ kind: "mixed-integer-comparison", operator, left, right }) };
    });
    case "floating-arithmetic": return paidPhase(scan, 5, () => {
      const { operator, carrier, widening, law } = value;
      return { kind: "copied", value: () => ({ kind: "floating-arithmetic", operator, carrier, widening, law }) };
    });
    case "integer-division": return paidPhase(scan, 2, () => {
      const law = value.law;
      return paidPhase<OperationIdentity>(scan, 5, () => {
        const { operator, carrier, zero } = law;
        if (operator === "/") {
          const { rounding, signedOverflow } = law;
          return { kind: "copied", value: () => ({ kind: "integer-division", law: { operator, carrier, zero, rounding, signedOverflow } }) };
        }
        const { sign, signedOverflow } = law;
        return { kind: "copied", value: () => ({ kind: "integer-division", law: { operator, carrier, zero, sign, signedOverflow } }) };
      });
    });
    case "integer-shift": return paidPhase(scan, 4, () => {
      const { count: selected, carrier, operator } = value;
      return paidPhase<OperationIdentity>(scan, 2, () => {
        const kind = selected.kind;
        const count = kind === "mask" ? { kind, mask: selected.mask } : { kind, failure: selected.failure };
        if (operator !== "<<") return { kind: "copied", value: () => ({ kind: "integer-shift", operator, carrier, count }) };
        const read = inventoryFields(scan, 1);
        if (read !== null) return { kind: "refused", stop: read };
        const overflow = value.overflow;
        return { kind: "copied", value: () => ({ kind: "integer-shift", operator, carrier, count, overflow }) };
      });
    });
    case "object-construction": return paidPhase(scan, 3, () => {
      const { allocationFailure } = value;
      const fields = prepareProjectionRows<ObjectFieldInitialization, ObjectFieldInitialization>(scan, value.fields, read => paidPhase<ObjectFieldInitialization>(scan, 4, () => {
        const field = read();
        const { source, kind } = field;
        if (kind === "spread") {
          const properties = prepareProjectionRows(scan, field.properties, readProperty => paidPhase(scan, 2, () => {
            const { name, storage } = readProperty();
            const stop = inventoryType(scan, storage);
            return stop === null ? { kind: "copied", value: image => ({ name, storage: image.type(storage) }) } : { kind: "refused", stop };
          }));
          return { kind: "copied", value: image => ({ kind, source, properties: properties(image) }) };
        }
        const embedding = field.embedding;
        if (kind === "property") {
          const name = field.name;
          return withPlan(prepareEmbedding(scan, embedding), fit => ({ kind: "copied", value: image => ({ kind, source, name, embedding: fit(image) }) }));
        }
        const declaration = field.declaration;
        return withPlan(prepareEmbedding(scan, embedding), fit => ({ kind: "copied", value: image => ({ kind, source, declaration, embedding: fit(image) }) }));
      }));
      return { kind: "copied", value: image => ({ kind: "object-construction", allocationFailure, fields: fields(image) }) };
    });
    case "array-construction": return paidPhase(scan, 2, () => {
      const kind = value.kind;
      const parts = prepareProjectionRows(scan, value.parts, (read, index) =>
        prepareConstructionPart(scan, read, at + ".parts[" + index + "]"));
      return { kind: "copied", value: image => ({ kind, parts: parts(image) }) };
    });
    case "exact-array-construction": return prepareNativeArray(scan, value);
    case "protocol": return paidPhase(scan, 9, () => {
      const steps = prepareProjectionRows(scan, value.steps, read => prepareProtocolStep(scan, read));
      return withPlan(typePhase(scan, value.value), result =>
        withPlan(typePhase(scan, value.completion), completion =>
          withPlan(optionalTypePhase(scan, value.yielded), yielded =>
            withPlan(optionalTypePhase(scan, value.sent), sent =>
              withPlan(typePhase(scan, value.thrown), thrown => {
                const { protocol, asynchronous } = value;
                return { kind: "copied", value: image => ({ kind: "protocol", protocol, asynchronous,
                  value: result(image), completion: completion(image), yielded: yielded(image), sent: sent(image),
                  thrown: thrown(image), steps: steps(image),
                }) };
              })))));
    });
    case "conversion": return prepareConversionIdentity(scan, value);
    case "native-sum-equality": return paidPhase<OperationIdentity>(scan, 3, () => {
      const { alternative, negated } = value;
      if (alternative === null) return { kind: "copied", value: () => ({ kind: "native-sum-equality", alternative: null, negated }) };
      return withPlan(typePhase(scan, alternative), selected => ({
        kind: "copied", value: image => ({ kind: "native-sum-equality", alternative: selected(image), negated }),
      }));
    });
    case "native-sum-projection": return paidPhase(scan, 3, () =>
      withPlan(typePhase(scan, value.from), from => withPlan(typePhase(scan, value.to), to => ({
        kind: "copied", value: image => ({ kind: "native-sum-projection", from: from(image), to: to(image) }),
      }))));
    case "library": case "core": return prepareBackedIdentity(scan, value);
  }
}

function prepareNativeSumInjection(scan: ProjectionInventory, value: NativeSumInjection): PreparedPhase<NativeSumInjection> {
  return paidPhase(scan, 4, () => {
    const { from, to, alternative, fit } = value;
    const stop = inventoryType(scan, from) ?? inventoryType(scan, to) ?? inventoryType(scan, alternative);
    if (stop !== null) return { kind: "refused", stop };
    return { kind: "copied", value: image => ({ from: image.type(from), to: image.type(to), alternative: image.type(alternative), fit }) };
  });
}

function prepareNativeArray(scan: ProjectionInventory, value: NativeArrayConstructionOperation): PreparedPhase<NativeArrayConstructionOperation> {
  return paidPhase(scan, 6, () => {
    const { extent, holding, extentFailure, allocationFailure } = value;
    const parts = prepareProjectionRows<NativeArrayConstructionPart, NativeArrayConstructionPart>(scan, value.parts, read =>
      paidPhase<NativeArrayConstructionPart>(scan, 3, () => {
        const part = read();
        const { body, node } = part.source;
        const source = { body, node };
        if (part.kind === "spread") return { kind: "copied", value: () => ({ kind: "spread", source }) };
        const stop = inventoryFields(scan, 1);
        if (stop !== null) return { kind: "refused", stop };
        const component = part.component;
        return withPlan(prepareEmbedding(scan, part.embedding), embedding =>
          ({ kind: "copied", value: image => ({ kind: "element", source, component, embedding: embedding(image) }) }));
      }));
    return { kind: "copied", value: image => ({ kind: "exact-array-construction", extent, holding, extentFailure, allocationFailure, parts: parts(image) }) };
  });
}

export function prepareConstructionPart(scan: ProjectionInventory, read: () => ConstructionPartDecision, at: string):
  PreparedPhase<ConstructionPartDecision> {
  return paidPhase(scan, 5, () => {
    const value = read();
    const destination = deferComponentProjection(scan, () => value.destination, at + ".destination", scan.componentCycle);
    const member = value.member;
    return withPlan(member === null ? holdPhase(null) : prepareMember(scan, member), selected =>
      withPlan(prepareEmbedding(scan, value.embedding), embedding => {
        const { part, source } = value;
        return { kind: "copied", value: image => ({ part, source, destination: destination(image), member: selected(image), embedding: embedding(image) }) };
      }));
  });
}

function prepareOperationDecisionAs<Identity extends OperationIdentity, Execution extends OperationExecution>(
  scan: ProjectionInventory, decision: OperationDecision & { readonly operation: Identity; readonly execution: Execution },
  prepare: (identity: Identity) => PreparedPhase<Identity>,
): PreparedPhase<OperationDecision & { readonly operation: Identity; readonly execution: Execution }> {
  return paidPhase(scan, 5, () => {
    const operands = typesPhase(scan, decision.operands);
    const operation = deferProjection(scan, () => prepare(decision.operation));
    return withPlan(typePhase(scan, decision.result), result => {
      const { execution } = decision;
      return { kind: "copied", value: image => ({
        kind: "selected", operation: operation(image), operands: operands(image), result: result(image), execution,
      }) };
    });
  });
}

function prepareOperationAs<Identity extends OperationIdentity>(
  scan: ProjectionInventory, value: TypedOperationOf<Identity>,
  prepare: (identity: Identity) => PreparedPhase<Identity>,
): PreparedPhase<TypedOperationOf<Identity>> {
  return paidPhase(scan, 2, () => withPlan(prepareOperationDecisionAs(scan, value.decision, prepare), decision => {
    const permissionScope = value.permissionScope;
    return { kind: "copied", value: image => ({ permissionScope, decision: decision(image) }) };
  }));
}

export function prepareTypedOperation(scan: ProjectionInventory, value: TypedOperation, at: string): PreparedPhase<TypedOperation> {
  return prepareOperationAs(scan, value, identity => prepareOperationIdentity(scan, identity, at + ".decision.operation"));
}

export function prepareTypedClosureAllocation(scan: ProjectionInventory,
  value: TypedOperationOf<NativeClosureAllocation>): PreparedPhase<TypedOperationOf<NativeClosureAllocation>> {
  return prepareOperationAs(scan, value, allocation => prepareClosureAllocation(scan, allocation));
}

export function preparePresenceCheck(scan: ProjectionInventory, value: Extract<RefinementDecision, { kind: "narrowed" }>): PreparedPhase<typeof value> {
  return paidPhase(scan, 4, () => withPlan(typePhase(scan, value.source), source => withPlan(typePhase(scan, value.result), result => {
    const failure = value.failure;
    return { kind: "copied", value: image => ({ kind: "narrowed", source: source(image), result: result(image), failure }) };
  })));
}

export function prepareRefinement(scan: ProjectionInventory, value: RefinementDecision): PreparedPhase<RefinementDecision> {
  switch (value.kind) {
    case "identity": return paidPhase(scan, 2, () =>
      withPlan(typePhase(scan, value.type), type => ({ kind: "copied", value: image => ({ kind: "identity", type: type(image) }) })));
    case "narrowed": return preparePresenceCheck(scan, value);
    case "guarded-read": return paidPhase(scan, 4, () =>
      withPlan(typePhase(scan, value.source), source => withPlan(typePhase(scan, value.result), result =>
        paidPhase(scan, 2, () => {
          const { body, node } = value.predicate;
          return { kind: "copied", value: image => ({ kind: "guarded-read", source: source(image), result: result(image), predicate: { body, node } }) };
        }))));
    case "class-narrowed": return paidPhase(scan, 6, () =>
      withPlan(typePhase(scan, value.source), source => withPlan(typePhase(scan, value.result), result =>
        paidPhase(scan, 2, () => {
          const { body, node: predicate } = value.predicate;
          return paidPhase(scan, 2, () => {
            const { owner, node: target } = value.target;
            const failure = value.failure;
            return { kind: "copied", value: image => ({ kind: "class-narrowed", source: source(image), result: result(image),
              predicate: { body, node: predicate }, target: { owner, node: target }, failure }) };
          });
        }))));
  }
}

export function withOptionalPlan<Source, Value>(source: Source | null, prepare: (source: Source) => PreparedPhase<Value>):
  PreparedPhase<Value | null> {
  return source === null ? holdPhase(null) : prepare(source);
}

function prepareCandidateEndpoint(scan: ProjectionInventory, read: () => CandidateEndpoint,
  domain: "image" | "original"): PreparedPhase<CandidateEndpoint> {
  return paidPhase(scan, 8, () => {
    const candidate = read();
    return withPlan(prepareEndpoint(scan, () => candidate.advertised, domain), advertised => {
      const advertisedSignature = candidate.advertisedSignature;
      const early = inventorySignature(scan, advertisedSignature);
      if (early !== null) return { kind: "refused", stop: early };
      return withPlan(prepareEndpoint(scan, () => candidate.api, domain), api => {
        const apiSignature = candidate.apiSignature;
        const late = inventorySignature(scan, apiSignature);
        if (late !== null) return { kind: "refused", stop: late };
        return withPlan(prepareBindingsProjection(scan, candidate.bindings), bindings => {
          const { ordinal, declaration, conditionalFailure } = candidate;
          return { kind: "copied", value: image => ({ ordinal, declaration, conditionalFailure,
            advertised: advertised(image), advertisedSignature: image.signature(advertisedSignature),
            api: api(image), apiSignature: image.signature(apiSignature), bindings: bindings(image),
          }) };
        });
      });
    });
  });
}

type InvocationDomain = (occurrence: RuleContext["occurrence"]) => "original" | "image";

function prepareInvocation(scan: ProjectionInventory, value: DeferredInvocation, at: string,
  selectDomain: InvocationDomain | null): PreparedPhase<DeferredInvocation> {
  const stop = inventoryRecord(scan, 2) ?? inventoryRecord(scan, 3);
  if (stop !== null) return { kind: "refused", stop };
  const { bindings, occurrence, origin } = value.input.context;
  return withPlan(prepareBindingsProjection(scan, bindings), ready => {
    const context: PhaseProject<RuleContext> = image => ({ occurrence, origin, bindings: ready(image) });
    const admitted = selectDomain === null ? null : inventoryFields(scan, 1);
    if (admitted !== null) return { kind: "refused", stop: admitted };
    return prepareInvocationInput(scan, value, context, at, selectDomain === null ? "image" : selectDomain(occurrence));
  });
}

function prepareInvocationInput(scan: ProjectionInventory, invocation: DeferredInvocation,
  context: PhaseProject<RuleContext>, at: string, domain: "image" | "original"): PreparedPhase<DeferredInvocation> {
  const evidence = (read: () => TypeEvidence): PreparedPhase<TypeEvidence> => prepareEvidenceProjection(scan, read);
  const optional = (value: TypeEvidence | null): PreparedPhase<TypeEvidence | null> =>
    withOptionalPlan(value, ready => evidence(() => ready));
  const rows = (values: readonly TypeEvidence[]): PhaseProject<readonly TypeEvidence[]> =>
    prepareProjectionRows(scan, values, evidence);
  const prepareArguments = (values: readonly CandidateArgument[]) => prepareProjectionRows<CandidateArgument, CandidateArgument>(scan, values,
    read => paidPhase(scan, 4, () => {
      const argument = read();
      const elements = argument.tuple;
      const tuple = elements === null ? () => null : rows(elements);
      return withPlan(evidence(() => argument.value), value => {
        const { occurrence, kind } = argument;
        const marked = "placement" in argument ? inventoryFields(scan, 1) : null;
        if (marked !== null) return { kind: "refused", stop: marked };
        const placement = argument.placement;
        return { kind: "copied", value: image =>
          ({ occurrence, kind, tuple: tuple(image), value: value(image), ...(placement === undefined ? {} : { placement }) }) };
      });
    }));
  switch (invocation.rule) {
    case "embed": return paidPhase(scan, 4, () => {
      const input = invocation.input;
      return withPlan(evidence(() => input.from), from => withPlan(evidence(() => input.to), to => {
        const { role } = input;
        return { kind: "copied", value: image => ({ rule: "embed", input: { context: context(image), from: from(image), to: to(image), role } }) };
      }));
    });
    case "domain-fit": return paidPhase(scan, 3, () => {
      const input = invocation.input;
      return withPlan(evidence(() => input.value), value => withPlan(evidence(() => input.domain), domain => ({
        kind: "copied", value: image => ({ rule: "domain-fit", input: { context: context(image), value: value(image), domain: domain(image) } }),
      })));
    });
    case "memory-equivalent": return paidPhase(scan, 3, () => {
      const input = invocation.input;
      return withPlan(evidence(() => input.left), left => withPlan(evidence(() => input.right), right => ({
        kind: "copied", value: image => ({ rule: "memory-equivalent", input: { context: context(image), left: left(image), right: right(image) } }),
      })));
    });
    case "member": return paidPhase(scan, 5, () => {
      const input = invocation.input;
      return withPlan(evidence(() => input.receiver), receiver => {
        const { key, access, origins } = input;
        return { kind: "copied", value: image => ({ rule: "member", input: { context: context(image), receiver: receiver(image), key, access, origins } }) };
      });
    });
    case "index": return paidPhase(scan, 5, () => {
      const input = invocation.input;
      return withPlan(evidence(() => input.receiver), receiver => withPlan(evidence(() => input.key), key => {
        const { access, result } = input;
        const stop = inventoryType(scan, result);
        return stop === null ? { kind: "copied", value: image => ({ rule: "index", input: {
          context: context(image), receiver: receiver(image), key: key(image), access, result: image.type(result),
        } }) } : { kind: "refused", stop };
      }));
    });
    case "construct-literal": return paidPhase(scan, 5, () => {
      const input = invocation.input;
      const parts = prepareProjectionRows<LiteralConstructionPart, LiteralConstructionPart>(scan, input.parts,
        read => paidPhase(scan, 0, () => {
          const part = read();
          const kind = part.kind;
          const remaining = inventoryFields(scan, kind === "property" ? 5 : kind === "property-spread" ? 4 : 3);
          if (remaining !== null) return { kind: "refused", stop: remaining };
          return withPlan(evidence(() => part.value), (value): PreparedPhase<LiteralConstructionPart> => {
            const occurrence = part.occurrence;
            if (kind === "property-spread") {
              const keys = prepareProjectionRows(scan, part.keys, readKey => {
                const stop = chargeInstantiationWork(scan.meter);
                return stop === null ? holdPhase(readKey()) : { kind: "refused", stop };
              });
              return { kind: "copied", value: image => ({ kind, occurrence, value: value(image), keys: keys(image) }) };
            }
            if (kind === "property") {
              const { key, destination } = part;
              if (destination === null) return { kind: "copied", value: image => ({ kind, occurrence, key, value: value(image), destination: null }) };
              return paidPhase<LiteralConstructionPart>(scan, 3, () => {
                const { storage } = destination;
                if (destination.kind === "property") {
                  const name = destination.name;
                  return withPlan(typePhase(scan, storage), mapped => ({ kind: "copied", value: image => ({
                    kind, occurrence, key, value: value(image), destination: { kind: "property", name, storage: mapped(image) },
                  }) }));
                }
                const declaration = destination.declaration;
                return withPlan(typePhase(scan, storage), mapped => ({
                  kind: "copied", value: image => ({ kind, occurrence, key, value: value(image),
                    destination: { kind: "field", declaration, storage: mapped(image) } }),
                }));
              });
            }
            return { kind: "copied", value: image => ({ kind, occurrence, value: value(image) }) };
          });
        }));
      return withPlan(optional(input.destination), destination => withPlan(evidence(() => input.result), result => {
        const { construction } = input;
        return { kind: "copied", value: image => ({ rule: "construct-literal", input: {
          context: context(image), construction, parts: parts(image), destination: destination(image), result: result(image),
        } }) };
      }));
    });
    case "candidate": return paidPhase(scan, 7, () => {
      const input = invocation.input;
      const typeArguments = rows(input.typeArguments);
      const args = prepareArguments(input.arguments);
      const candidates = prepareProjectionRows(scan, input.candidates, read => prepareCandidateEndpoint(scan, read, domain));
      return withPlan(evidence(() => input.callee), callee => withPlan(optional(input.receiver), receiver => {
        const { kind } = input;
        return { kind: "copied", value: image => ({ rule: "candidate", input: { context: context(image),
          kind, callee: callee(image), receiver: receiver(image), typeArguments: typeArguments(image), arguments: args(image), candidates: candidates(image),
        } }) };
      }));
    });
    case "overload-result": return paidPhase(scan, 3, () => withPlan(prepareApplicationSelection(scan, invocation.input.selection),
      selection => ({ kind: "copied", value: image => ({ rule: "overload-result", input: { context: context(image), selection: selection(image) } }) })));
    case "authored-candidate": return paidPhase(scan, 4, () => {
      const input = invocation.input;
      const { implementation } = input;
      const identity = inventoryFields(scan, implementation.length);
      if (identity !== null) return { kind: "refused", stop: identity };
      const args = prepareArguments(input.arguments);
      return withPlan(evidence(() => input.callee), callee => ({ kind: "copied", value: image => ({
        rule: "authored-candidate", input: { context: context(image), implementation, callee: callee(image), arguments: args(image) },
      }) }));
    });
    case "operator": return paidPhase(scan, 4, () => {
      const { operands, operator, permissionScope } = invocation.input;
      const ready = rows(operands);
      return { kind: "copied", value: image => ({ rule: "operator", input: { context: context(image), operator, operands: ready(image), permissionScope } }) };
    });
    case "literal-fit": return paidPhase(scan, 3, () => {
      const input = invocation.input;
      return withPlan(evidence(() => input.destination), destination => {
        const { literal } = input;
        return { kind: "copied", value: image => ({ rule: "literal-fit", input: { context: context(image), literal, destination: destination(image) } }) };
      });
    });
    case "protocol": return paidPhase(scan, 9, () => {
      const input = invocation.input;
      const operands = rows(input.operands);
      return withPlan(optional(input.subject), subject => withPlan(optionalTypePhase(scan, input.completion), completion =>
        withPlan(optionalTypePhase(scan, input.yielded), yielded => withPlan(optionalTypePhase(scan, input.sent), sent =>
          withPlan(typePhase(scan, input.thrown), thrown => {
            const { kind, asynchronous } = input;
            return { kind: "copied", value: image => ({ rule: "protocol", input: {
              context: context(image), kind, asynchronous, subject: subject(image), operands: operands(image),
              completion: completion(image), yielded: yielded(image), sent: sent(image), thrown: thrown(image),
            } }) };
          })))));
    });
    case "refinement": return paidPhase(scan, 3, () => {
      const input = invocation.input;
      return withPlan(evidence(() => input.source), source => withPlan(evidence(() => input.checked), checked => ({
        kind: "copied", value: image => ({ rule: "refinement", input: { context: context(image), source: source(image), checked: checked(image) } }),
      })));
    });
    case "library": return paidPhase(scan, 5, () => {
      const input = invocation.input;
      const args = rows(input.arguments);
      return withPlan(optional(input.receiver), receiver => withPlan(evidence(() => input.result), result => {
        const { declaration } = input;
        return { kind: "copied", value: image => ({ rule: "library", input: { context: context(image), declaration,
          receiver: receiver(image), arguments: args(image), result: result(image),
        } }) };
      }));
    });
    case "core": return paidPhase(scan, 6, () => {
      const input = invocation.input;
      const operands = rows(input.operands);
      return withPlan(prepareCoreProjection(scan, input.captured, at + ".input.captured", scan.componentCycle), captured =>
        withPlan(evidence(() => input.result), result => {
          const { declaration, permissionScope } = input;
          return { kind: "copied", value: image => ({ rule: "core", input: { context: context(image),
            captured: captured(image), declaration, operands: operands(image), result: result(image), permissionScope,
          } }) };
        }));
    });
    case "closure": return paidPhase(scan, 4, () => {
      const input = invocation.input;
      const capturesReceiver = input.capturesReceiver;
      const captures = prepareProjectionRows<ClosureCaptureEvidence, ClosureCaptureEvidence>(scan, input.captures,
        read => paidPhase(scan, 4, () => {
          const capture = read();
          return withPlan(evidence(() => capture.value), value => {
            const { local, reassignable, incoming } = capture;
            return { kind: "copied", value: image => ({ local, reassignable, incoming, value: value(image) }) };
          });
        }));
      return withPlan(evidence(() => input.callable), callable => ({
        kind: "copied", value: image => ({ rule: "closure", input: { context: context(image), capturesReceiver,
          captures: captures(image), callable: callable(image) } }),
      }));
    });
  }
}

function prepareDeferredInDomain(scan: ProjectionInventory, value: DeferredDecision, at: string,
  selectDomain: InvocationDomain | null): PreparedPhase<DeferredDecision> {
  return paidPhase(scan, 2, () => {
    const invocation = deferProjection(scan, () => prepareInvocation(scan, value.invocation, at + ".invocation", selectDomain));
    return withPlan(typePhase(scan, value.result), result =>
      ({ kind: "copied", value: image => ({ invocation: invocation(image), result: result(image) }) }));
  });
}

export function prepareDeferred(scan: ProjectionInventory, value: DeferredDecision, at: string): PreparedPhase<DeferredDecision> {
  return prepareDeferredInDomain(scan, value, at, null);
}

function prepareRuleOutcome<Decision>(scan: ProjectionInventory, read: () => RuleOutcome<Decision>,
  prepare: (value: Decision) => PreparedPhase<Decision>, deferred: (value: DeferredDecision) => PreparedPhase<RuleOutcome<Decision>>): PreparedPhase<RuleOutcome<Decision>> {
  return paidPhase<RuleOutcome<Decision>>(scan, 2, () => {
    const value = read();
    switch (value.kind) {
      case "decided": return withPlan(prepare(value.decision), decision =>
        ({ kind: "copied", value: image => ({ kind: "decided", decision: decision(image) }) }));
      case "deferred": return deferred(value.deferred);
    }
  });
}

export function prepareOutcome<Decision>(scan: ProjectionInventory, read: () => RuleOutcome<Decision>,
  prepare: (value: Decision) => PreparedPhase<Decision>, at: string): PreparedPhase<RuleOutcome<Decision>> {
  return prepareRuleOutcome(scan, read, prepare, value => withPlan(prepareDeferred(scan, value, at + ".deferred"), deferred =>
    ({ kind: "copied", value: image => ({ kind: "deferred", deferred: deferred(image) }) })));
}

const missingReplay: InvariantFailure = { owner: "ir-program", query: null, origin: null,
  message: "A selected Typed decision requires its actual completed replay." };

function prepareReplay<Value>(scan: ProjectionInventory, value: DeferredDecision, at: string, replay: SpecializationReplay,
  transport: (input: DeferredDecision) => Value, settle: (input: DeferredDecision) => DataflowResult<Value>): PreparedPhase<Value> {
  let owned = false;
  return withPlan(prepareDeferredInDomain(scan, value, at, occurrence => {
    owned = occurrence.body === replay.body;
    return owned ? "original" : "image";
  }), deferred => paidPhase(scan, 1, () => {
    let selected: Value | undefined;
    replay.pending.push(image => {
      const input = deferred(image);
      if (!owned) {
        selected = transport(input);
        return null;
      }
      const result = settle(input);
      if (result.kind !== "complete") return result;
      selected = result.value;
      return null;
    });
    return { kind: "copied", value: () => requirePresent(selected, missingReplay) };
  }));
}

export function prepareReplayedApplication(scan: ProjectionInventory, read: () => RuleOutcome<TirApplication>, at: string,
  replay: SpecializationReplay): PreparedPhase<RuleOutcome<TirApplication>> {
  return prepareRuleOutcome(scan, read, value => prepareTirApplication(scan, value, "selected"), value =>
    prepareReplay<RuleOutcome<TirApplication>>(scan, value, at + ".deferred", replay, deferred => ({ kind: "deferred", deferred }), input => {
      if (input.invocation.rule !== "candidate" && input.invocation.rule !== "authored-candidate")
        throw new TypeError("A selected application needs an actual deferred candidate.");
      const result = replay.candidate(input.invocation, input.result);
      return result.kind === "complete" ? { kind: "complete", value: { kind: "decided", decision: result.value } } : result;
    }));
}

type CallExecution = "transport" | "selected";

export function prepareCallee(scan: ProjectionInventory, value: ResolvedCallee, execution: CallExecution): PreparedReferenceProjection<ResolvedCallee> {
  const header = inventoryRecord(scan, 2);
  if (header !== null) return { kind: "refused", stop: header };
  return prepareApplicationWith<ResolvedCallee>(scan, value.decision, (source, decision) => {
    const original = value.activation;
    if (original === null) return { kind: "copied", value: rewrite => ({ decision: decision(rewrite), activation: null }) };
    const activation = prepareInstanceWith<BindingVector>(scan, original, bindings => {
      if (execution === "selected" && bindings.kind === "parametric") {
        const stop = inventoryRecord(scan, 2);
        if (stop !== null) return { kind: "refused", stop };
        if (source.classBindings.length + source.methodBindings.length + source.capturedBindings.length + source.selfBindings.length !== 0)
          throw new TypeError("A template-only activation requires its own empty implementation bindings.");
        return { kind: "copied", value: (_rewrite, implementation) => ({ kind: "instantiated", bindings: implementation }) };
      }
      return prepareArtifactBindingsWith<BindingVector>(scan, bindings, vector =>
        vector === source ? { kind: "copied", value: (_rewrite, implementation) => implementation } : prepareBindingsProjection(scan, vector));
    });
    if (activation.kind === "refused") return activation;
    let forwarding: ((rewrite: TypeReferenceRewrite) => ForwardedFormalResult) | null = null;
    if ("forwarding" in value) {
      const header = inventoryRecord(scan, 5);
      if (header !== null) return { kind: "refused", stop: header };
      const proof = requirePresent(value.forwarding, { owner: "ir-program", query: null, origin: null,
        message: "A forwarded callee requires its actual retained result evidence." });
      const retained = inventoryRecord(scan, 2) ?? inventoryRecord(scan, 2) ?? inventoryRecord(scan, 2);
      if (retained !== null) return { kind: "refused", stop: retained };
      const { formal, local, read, returned, physical } = proof;
      const actualLocal = { body: local.body, local: local.local };
      const actualRead = { body: read.body, node: read.node };
      const actualReturn = { body: returned.body, node: returned.node };
      const type = inventoryType(scan, physical);
      if (type !== null) return { kind: "refused", stop: type };
      forwarding = rewrite => ({ formal, local: actualLocal, read: actualRead, returned: actualReturn, physical: rewrite.type(physical) });
    }
    return { kind: "copied", value: rewrite => {
      const selected = decision(rewrite);
      const instance = activation.value(rewrite, selected.implementationBindings);
      return forwarding === null ? { decision: selected, activation: instance }
        : { decision: selected, activation: instance, forwarding: forwarding(rewrite) };
    } };
  });
}

function completeAccessorReads<Value>(scan: ProjectionInventory, build: () => PreparedPhase<Value>): PreparedPhase<Value> {
  const boundary = scan.pending.length;
  const prepared = build();
  if (prepared.kind === "refused") return prepared;
  while (scan.pending.length > boundary) {
    const next = requirePresent(scan.pending.pop(), { owner: "ir-program", origin: null, query: null,
      message: "An accessor projection must retain its admitted reads." });
    const stop = next();
    if (stop !== null) return { kind: "refused", stop };
  }
  return prepared;
}

function prepareAccessorApplication(scan: ProjectionInventory, value: TirAccessorApplication): PreparedPhase<TirAccessorApplication> {
  return paidPhase(scan, 2, () => {
    const signature = value.signature;
    const signatureStop = inventorySignature(scan, signature);
    if (signatureStop !== null) return { kind: "refused", stop: signatureStop };
    const bindings = prepareBindingsProjection(scan, value.bindings);
    if (bindings.kind === "refused") return bindings;
    return { kind: "copied", value: rewrite => ({ signature: rewrite.signature(signature), bindings: bindings.value(rewrite) }) };
  });
}

export function prepareMirAccessorCallee(scan: ProjectionInventory, value: MirAccessorCallee): PreparedPhase<MirAccessorCallee> {
  return paidPhase(scan, 4, () => {
    const role = value.role;
    const endpoint = prepareEndpoint(scan, () => value.endpoint, "image");
    if (endpoint.kind === "refused") return endpoint;
    const application = prepareAccessorApplication(scan, value.application);
    if (application.kind === "refused") return application;
    return { kind: "copied", value: rewrite =>
      ({ kind: "accessor", role, endpoint: endpoint.value(rewrite), application: application.value(rewrite) }) };
  });
}

function prepareAccessorProof(scan: ProjectionInventory, value: AppliedAccessorArm): PreparedPhase<AppliedAccessorArm> {
  return paidPhase(scan, 5, () => {
    const { qualified, origin, signature, signatureId, receiver } = value;
    const ids = inventorySignature(scan, signatureId) ?? inventoryType(scan, receiver);
    if (ids !== null) return { kind: "refused", stop: ids };
    const header = inventoryRecord(scan, 5);
    if (header !== null) return { kind: "refused", stop: header };
    const endpoint = prepareEndpoint(scan, () => qualified.endpoint, "image");
    if (endpoint.kind === "refused") return endpoint;
    const requestHeader = inventoryRecord(scan, 4);
    if (requestHeader !== null) return { kind: "refused", stop: requestHeader };
    const { definition, endpoint: role, ordinal, bindings } = qualified.request;
    const actual = prepareArtifactBindings(scan, bindings);
    if (actual.kind === "refused") return actual;
    const { selection, unit, receiver: placement } = qualified;
    const qualifier = placement === "static" ? copyClassQualifier(scan, () => qualified.qualifier) : null;
    if (qualifier !== null && "kind" in qualifier) return qualifier;
    return { kind: "copied", value: rewrite => {
      const selected = endpoint.value(rewrite);
      const request = { definition, endpoint: role, ordinal, bindings: actual.value(rewrite) };
      return { signature, signatureId: rewrite.signature(signatureId), receiver: rewrite.type(receiver), origin,
        qualified: placement !== "static" ? { selection, unit, receiver: placement, endpoint: selected, request }
          : { selection, unit, receiver: "static", endpoint: selected, request,
            qualifier: requirePresent(qualifier ?? undefined, { owner: "ir-program", query: null, origin: null,
              message: "A static accessor must retain its actual qualifier." }) } };
    } };
  });
}

function copyClassQualifier(scan: ProjectionInventory, read: () => CheckedClassQualifier): CheckedClassQualifier | { readonly kind: "refused"; readonly stop: InstantiationStop } {
  const stop = inventoryRecord(scan, 2);
  if (stop !== null) return { kind: "refused", stop };
  const { node, sequenceTerminal } = read();
  return { node, sequenceTerminal };
}

export function prepareAccessorEvidence(scan: ProjectionInventory, value: AppliedAccessorSelection): PreparedPhase<AppliedAccessorSelection> {
  return paidPhase(scan, 2, () => {
    const getter = value.getter;
    const first: PreparedPhase<AppliedAccessorArm | null> = getter === null ? holdPhase(null)
      : completeAccessorReads(scan, () => prepareAccessorProof(scan, getter));
    if (first.kind === "refused") return first;
    const setter = value.setter;
    const second: PreparedPhase<AppliedAccessorArm | null> = setter === null ? holdPhase(null)
      : completeAccessorReads(scan, () => prepareAccessorProof(scan, setter));
    return withPlan(second, ready => ({ kind: "copied", value: rewrite => ({ getter: first.value(rewrite), setter: ready(rewrite) }) }));
  });
}

export function prepareSelection(scan: ProjectionInventory, value: MemberSelection): PreparedReferenceProjection<MemberSelection> {
  const selectionHeader = inventoryRecord(scan, 3);
  if (selectionHeader !== null) return { kind: "refused", stop: selectionHeader };
  const member = value.decision;
  const decisionHeader = inventoryRecord(scan, 10);
  if (decisionHeader !== null) return { kind: "refused", stop: decisionHeader };
  const absent = (): null => null;
  const prepareArm = (role: "getter" | "setter", settle: (endpoint: PhaseProject<HirCallableEndpoint | null>,
    application: PhaseProject<TirAccessorApplication | null>) => PreparedPhase<MemberSelection>): PreparedPhase<MemberSelection> => {
    const original = member[role];
    const endpoint = original === null ? null : prepareEndpoint(scan, () => original, "image");
    if (endpoint?.kind === "refused") return endpoint;
    const at = endpoint?.value ?? absent;
    const application = value[role];
    if (application === null) return settle(at, absent);
    const prepared = completeAccessorReads(scan, () => prepareAccessorApplication(scan, application));
    return withPlan(prepared, ready => settle(at, ready));
  };
  return prepareArm("getter", (getter, read) => prepareArm("setter", (setter, write) =>
    withPlan(prepareMemberFields(scan, member, getter, setter), decision => ({
      kind: "copied", value: rewrite => ({ decision: decision(rewrite), getter: read(rewrite), setter: write(rewrite) }),
    }))));
}

function prepareRestPart(scan: ProjectionInventory, read: () => TirRestPart): PreparedPhase<TirRestPart> {
  const row = chargeInstantiationWork(scan.meter);
  if (row !== null) return { kind: "refused", stop: row };
  const part = read();
  if (part.kind === "value") return holdPhase(part);
  const record = reserveInstantiationRecord(scan.meter) ?? inventoryFields(scan, 3);
  if (record !== null) return { kind: "refused", stop: record };
  const { expression, tuple } = part;
  const elements = tuple === null ? () => null : typesPhase(scan, tuple);
  return { kind: "copied", value: image => ({ kind: "spread", expression, tuple: elements(image) }) };
}

function prepareTirArgument(scan: ProjectionInventory, read: () => TirArgument, execution: CallExecution, shared: BindingVector | null):
  SyntaxCopyResult<(image: TypeReferenceRewrite, activation: ArtifactBindings | null) => TirArgument, InstantiationStop> {
  const row = chargeInstantiationWork(scan.meter);
  if (row !== null) return { kind: "refused", stop: row };
  const argument = read();
  switch (argument.kind) {
    case "provided": return holdPhase(argument);
    case "rest": {
      const record = reserveInstantiationRecord(scan.meter) ?? inventoryFields(scan, 3);
      if (record !== null) return { kind: "refused", stop: record };
      const parameter = argument.parameter;
      const parts = prepareProjectionRows(scan, argument.parts, read => prepareRestPart(scan, read));
      return { kind: "copied", value: image => ({ kind: "rest", parameter, parts: parts(image) }) };
    }
    case "omitted": {
      const value = argument.value;
      if (value.kind !== "initializer") return borrowPhase(scan, 1, argument);
      const record = reserveInstantiationRecord(scan.meter) ?? inventoryFields(scan, 3);
      if (record !== null) return { kind: "refused", stop: record };
      const initializer = inventoryRecord(scan, 2);
      if (initializer !== null) return { kind: "refused", stop: initializer };
      const instance = prepareInstanceWith<ArtifactBindings | null>(scan, value.instance, bindings => {
        if (execution === "selected" && bindings.kind === "parametric") {
          const stop = inventoryFields(scan, 1);
          return stop === null ? { kind: "copied", value: (_image, activation) => requirePresent(activation ?? undefined, missingReplay) }
            : { kind: "refused", stop };
        }
        return prepareArtifactBindingsWith<ArtifactBindings | null>(scan, bindings, vector => vector === shared
          ? { kind: "copied", value: (_image, activation) => {
            const selected = requirePresent(activation ?? undefined, missingReplay);
            if (selected.kind !== "instantiated") throw new TypeError("A shared constructor initializer requires its instantiated bindings.");
            return selected.bindings;
          } }
          : prepareBindingsProjection(scan, vector));
      });
      if (instance.kind === "refused") return instance;
      const parameter = argument.parameter;
      return { kind: "copied", value: (image, activation) => ({ kind: "omitted", parameter,
        value: { kind: "initializer", instance: instance.value(image, activation) } }) };
    }
  }
}

export function prepareVirtualCallee(scan: ProjectionInventory, value: TirVirtualCallee): PreparedPhase<TirVirtualCallee> {
  return paidPhase(scan, 3, () => {
    const { decision, receiver, carrier } = value;
    const type = inventoryType(scan, carrier);
    if (type !== null) return { kind: "refused", stop: type };
    return withPlan(prepareApplication(scan, decision), select => ({ kind: "copied",
      value: image => ({ decision: select(image), receiver, carrier: image.type(carrier) }) }));
  });
}

export function prepareTirApplication(scan: ProjectionInventory, value: TirApplication, execution: CallExecution): PreparedPhase<TirApplication> {
  return paidPhase<TirApplication>(scan, 3, () => {
    const args = prepareTirArguments(scan, value.arguments, execution, null);
    if ("kind" in value && value.kind === "indirect") return withPlan(prepareIndirectCallee(scan, value.callee), callee => ({ kind: "copied",
      value: image => ({ kind: "indirect", callee: callee(image), arguments: args(image, null) }) }));
    if ("kind" in value) return withPlan(prepareVirtualCallee(scan, value.callee), callee => ({ kind: "copied",
      value: image => ({ kind: "virtual", callee: callee(image), arguments: args(image, null) }) }));
    return withPlan<ResolvedCallee, TirApplication>(prepareCallee(scan, value.callee, execution), callee => {
      const receiver = value.receiver;
      if (receiver !== null) {
        const stop = inventoryRecord(scan, 2);
        if (stop !== null) return { kind: "refused", stop };
        if ("kind" in receiver) {
          const read = inventoryFields(scan, 1);
          if (read !== null) return { kind: "refused", stop: read };
          const { kind, node } = receiver;
          return withPlan(typePhase(scan, receiver.carrier), carrier => ({ kind: "copied", value: image => {
            const selected = callee(image);
            return { receiver: { kind, node, carrier: carrier(image) }, callee: selected, arguments: args(image, selected.activation?.bindings ?? null) };
          } }));
        }
      }
      const qualifier = receiver === null ? null : { node: receiver.node, sequenceTerminal: receiver.sequenceTerminal };
      return { kind: "copied", value: image => {
        const selected = callee(image);
        return { receiver: qualifier, callee: selected, arguments: args(image, selected.activation?.bindings ?? null) };
      } };
    });
  });
}

export function prepareIndirectCallee(scan: ProjectionInventory, value: TirIndirectCallee): PreparedPhase<TirIndirectCallee> {
  return paidPhase(scan, 2, () => {
    const { decision, operand } = value;
    return withPlan<TirIndirectCallee["decision"], TirIndirectCallee>(prepareApplication(scan, decision), select => {
      if (!("presence" in value)) return { kind: "copied", value: image => ({ decision: select(image), operand }) };
      const stop = inventoryFields(scan, 1);
      return stop === null ? withPlan(preparePresenceCheck(scan, value.presence), checked => ({ kind: "copied",
        value: image => ({ decision: select(image), operand, presence: checked(image) }) })) : { kind: "refused", stop };
    });
  });
}

export function prepareTirArguments(scan: ProjectionInventory, values: readonly TirArgument[], execution: CallExecution, shared: BindingVector | null):
  (image: TypeReferenceRewrite, activation: ArtifactBindings | null) => readonly TirArgument[] {
  return prepareProjectionRowsWith<TirArgument, TirArgument, ArtifactBindings | null>(scan, values,
    read => prepareTirArgument(scan, read, execution, shared));
}

export function prepareProtocol(scan: ProjectionInventory, value: TirProtocol, at: string): PreparedPhase<TirProtocol> {
  return paidPhase(scan, 7, () => {
    const steps = prepareProjectionRows<TirProtocolStep, TirProtocolStep>(scan, value.steps, (read, index) => paidPhase(scan, 3, () => {
      const step = read();
      return withPlan(prepareTypedOperation(scan, step.operation, at + ".steps[" + index + "].operation"), operation =>
        withPlan(withOptionalPlan(step.callee, callee => prepareCallee(scan, callee, "transport")), callee => {
          const role = step.role;
          return { kind: "copied", value: image => ({ role, operation: operation(image), callee: callee(image) }) };
        }));
    }));
    return withPlan(typePhase(scan, value.value), result => withPlan(typePhase(scan, value.completion), completion =>
      withPlan(optionalTypePhase(scan, value.sent), sent => withPlan(typePhase(scan, value.thrown), thrown => {
        const { kind, asynchronous } = value;
        return { kind: "copied", value: image => ({ kind, asynchronous, steps: steps(image), value: result(image),
          completion: completion(image), sent: sent(image), thrown: thrown(image) }) };
      }))));
  });
}

export function prepareConversion(scan: ProjectionInventory, value: ConversionDecision, at: string): PreparedPhase<ConversionDecision> {
  switch (value.kind) {
    case "identity": return borrowPhase(scan, 1, value);
    case "convert": return paidPhase(scan, 3, () =>
      withPlan(prepareOperationAs(scan, value.operation, identity => prepareConversionIdentity(scan, identity)),
        operation => {
          const { role } = value;
          return { kind: "copied", value: image => ({ kind: "convert", role, operation: operation(image) }) };
        }));
    case "backed-convert": return paidPhase(scan, 4, () =>
      withPlan(prepareEmbedding(scan, value.embedding), embedding =>
        withPlan(prepareOperationAs(scan, value.operation, identity => prepareBackedIdentity(scan, identity)), operation => {
          const { role } = value;
          return { kind: "copied", value: image => ({ kind: "backed-convert", role, embedding: embedding(image), operation: operation(image) }) };
        })));
    case "deferred": return paidPhase<ConversionDecision>(scan, 2, () => {
      const replay = scan.replay;
      if (replay === null) return withPlan(prepareDeferred(scan, value.deferred, at + ".deferred"), deferred =>
        ({ kind: "copied", value: image => ({ kind: "deferred", deferred: deferred(image) }) }));
      return prepareReplay<ConversionDecision>(scan, value.deferred, at + ".deferred", replay, deferred => ({ kind: "deferred", deferred }), deferred => {
        if (deferred.invocation.rule !== "embed") throw new TypeError("A selected conversion needs its actual deferred embedding.");
        return replay.embedding(deferred.invocation.input, deferred.result);
      });
    });
  }
}

export function prepareValue(scan: ProjectionInventory, value: TypedValue, at: string): PreparedPhase<TypedValue> {
  return paidPhase(scan, 6, () => withPlan(typePhase(scan, value.type), type =>
    withPlan(typePhase(scan, value.convertedType), convertedType =>
      withPlan(prepareConversion(scan, value.conversion, at + ".conversion"), conversion =>
        withPlan(withOptionalPlan(value.narrowing, refinement => prepareRefinement(scan, refinement)), narrowing => {
          const { demand, evidenceIndex } = value;
          return { kind: "copied", value: image => ({ type: type(image), convertedType: convertedType(image),
            conversion: conversion(image), narrowing: narrowing(image), demand, evidenceIndex,
          }) };
        })))));
}


type CorePlan<Value> = (rewrite: TypeReferenceRewrite) => Value;
type Prepared<Value> = SyntaxCopyResult<CorePlan<Value>, InstantiationStop>;

const missingCoreProjection: InvariantFailure = { owner: "ir-program", query: null, origin: null,
  message: "A core capture projection uses its actual completed paid preparations." };

function hold<Value>(value: Value): Prepared<Value> {
  return { kind: "copied", value: () => value };
}

export function prepareCoreProjection(scan: ProjectionInventory, core: HirCoreCapture, at: string,
  failCycle: (path: string) => never,
): Prepared<HirCoreCapture> {
  function precharge<Value>(fields: number, action: () => Prepared<Value>): Prepared<Value> {
    const stop = inventoryRecord(scan, fields);
    return stop === null ? action() : { kind: "refused", stop };
  }

  function deferred<Value>(action: () => Prepared<Value>): CorePlan<Value> {
    let complete: CorePlan<Value> | undefined;
    scan.pending.push(() => {
      const prepared = action();
      if (prepared.kind === "refused") return prepared.stop;
      complete = prepared.value;
      return null;
    });
    return rewrite => requirePresent(complete, missingCoreProjection)(rewrite);
  }

  function rows<Value>(source: readonly Value[], fields: number,
    prepare: (value: Value, position: number) => Prepared<Value>,
  ): CorePlan<readonly Value[]> {
    const plans: CorePlan<Value>[] = [];
    const size = source.length;
    let position = 0;
    const next = (): InstantiationStop | null => {
      if (position === size) return null;
      const stop = inventoryRecord(scan, fields);
      if (stop !== null) return stop;
      const index = position;
      position += 1;
      const value = requirePresent(source[index], missingCoreProjection);
      scan.pending.push(next);
      const plan = prepare(value, index);
      if (plan.kind === "refused") return plan.stop;
      plans.push(plan.value);
      return null;
    };
    scan.pending.push(next);
    return rewrite => plans.map(plan => plan(rewrite));
  }

  function captured<Value>(value: CapturedFact<Value>,
    prepare: (value: Value) => Prepared<Value>,
  ): Prepared<CapturedFact<Value>> {
    if (value.kind === "unavailable") {
      const stop = inventoryFields(scan, 2);
      return stop === null ? hold(value) : { kind: "refused", stop };
    }
    return precharge(2, () => {
      const retained = prepare(value.value);
      return retained.kind === "refused" ? retained : { kind: "copied", value: rewrite => ({
        kind: "available", value: retained.value(rewrite),
      }) };
    });
  }

  function type(value: TyId): Prepared<TyId> {
    const stop = inventoryType(scan, value);
    return stop === null ? { kind: "copied", value: rewrite => rewrite.type(value) } : { kind: "refused", stop };
  }

  function fieldMarker(field: HirFieldMarkerCapture): Prepared<HirFieldMarkerCapture> {
    const ready = captured(field.type, type);
    if (ready.kind === "refused") return ready;
    const { name, typeNode, readonly } = field;
    return { kind: "copied", value: rewrite => ({ name, typeNode, type: ready.value(rewrite), readonly }) };
  }

  function markers(value: HirMarkersCapture): Prepared<HirMarkersCapture> {
    return precharge(5, () => {
      const { struct, field, defaultValue, jsString, application } = value;
      const structPlan = struct === null ? () => null : deferred(() => precharge(2, () => {
        const fields = captured(struct.fields, fields => ({
          kind: "copied", value: rows(fields, 4, fieldMarker),
        }));
        if (fields.kind === "refused") return fields;
        const valueType = struct.valueType;
        return { kind: "copied", value: rewrite => ({ valueType, fields: fields.value(rewrite) }) };
      }));
      const fieldPlan = field === null ? () => null : deferred(() => precharge(4, () => fieldMarker(field)));
      const defaultPlan = defaultValue === null ? () => null : deferred(() => precharge(2, () => {
        const retained = captured(defaultValue.type, type);
        if (retained.kind === "refused") return retained;
        const typeNode = defaultValue.typeNode;
        return { kind: "copied", value: rewrite => ({ typeNode, type: retained.value(rewrite) }) };
      }));
      return { kind: "copied", value: rewrite => ({
        struct: structPlan(rewrite), field: fieldPlan(rewrite), defaultValue: defaultPlan(rewrite), jsString, application,
      }) };
    });
  }

  function capturedType(value: HirCapturedType, path: string): Prepared<HirCapturedType> {
    const retainedType = captured(value.type, type);
    if (retainedType.kind === "refused") return retainedType;
    const component = deferComponentProjection(scan, () => value.component, path + ".component", failCycle);
    return { kind: "copied", value: rewrite => ({ type: retainedType.value(rewrite), component: component(rewrite) }) };
  }

  function pointer(value: HirPointerTypeCapture | null): Prepared<HirPointerTypeCapture | null> {
    if (value === null) return hold(null);
    switch (value.kind) {
      case "raw-address":
      case "native-pointer": {
        const stop = inventoryFields(scan, 1);
        return stop === null ? hold(value) : { kind: "refused", stop };
      }
      case "typed-location": return precharge(3, () => precharge(2, () => {
        const pointee = capturedType(value.pointee, at + ".pointerType.value.pointee");
        if (pointee.kind === "refused") return pointee;
        const mutability = value.mutability;
        return { kind: "copied", value: rewrite => ({ kind: "typed-location", pointee: pointee.value(rewrite), mutability }) };
      }));
      case "function-pointer": return precharge(5, () => {
        const parameters = rows(value.parameters, 2, (parameter, position) =>
          capturedType(parameter, at + ".pointerType.value.parameters[" + position + "]"));
        return precharge(2, () => {
          const result = capturedType(value.result, at + ".pointerType.value.result");
          if (result.kind === "refused") return result;
          const { declaration, abi } = value;
          return { kind: "copied", value: rewrite => ({
            kind: "function-pointer", declaration, parameters: parameters(rewrite), result: result.value(rewrite), abi,
          }) };
        });
      });
    }
  }

  function fieldBinding(value: HirFieldBindingCapture | null): Prepared<HirFieldBindingCapture | null> {
    if (value === null) return hold(null);
    return precharge(7, () => {
      const bindings = captured(value.bindings, input => {
        const result = prepareBindingsProjection(scan, input);
        return result.kind === "refused" ? result : { kind: "copied", value: result.value };
      });
      if (bindings.kind === "refused") return bindings;
      const owner = captured(value.owner, type);
      if (owner.kind === "refused") return owner;
      const pointee = captured(value.pointee, type);
      if (pointee.kind === "refused") return pointee;
      const { occurrence, fieldExpression, field, pointerExpression } = value;
      return { kind: "copied", value: rewrite => ({
        occurrence, bindings: bindings.value(rewrite), owner: owner.value(rewrite), pointee: pointee.value(rewrite),
        fieldExpression, field, pointerExpression,
      }) };
    });
  }

  function recordBinding(value: HirRecordBindingCapture | null): Prepared<HirRecordBindingCapture | null> {
    if (value === null) return hold(null);
    return precharge(6, () => {
      const bindings = captured(value.bindings, input => {
        const result = prepareBindingsProjection(scan, input);
        return result.kind === "refused" ? result : { kind: "copied", value: result.value };
      });
      if (bindings.kind === "refused") return bindings;
      const source = captured(value.source, type);
      if (source.kind === "refused") return source;
      const { occurrence, layoutExpression, layout, fields } = value;
      return { kind: "copied", value: rewrite => ({
        occurrence, bindings: bindings.value(rewrite), source: source.value(rewrite), layoutExpression, layout, fields,
      }) };
    });
  }

  return precharge<HirCoreCapture>(10, () => {
    const markerPlan = captured(core.markers, markers);
    if (markerPlan.kind === "refused") return markerPlan;
    const pointerPlan = captured(core.pointerType, pointer);
    if (pointerPlan.kind === "refused") return pointerPlan;
    const fieldPlan = captured(core.fieldBinding, fieldBinding);
    if (fieldPlan.kind === "refused") return fieldPlan;
    const recordPlan = captured(core.recordBinding, recordBinding);
    if (recordPlan.kind === "refused") return recordPlan;
    const { provider, pointerOperation, attribute, safety, argumentPassing, flowState } = core;
    return { kind: "copied", value: rewrite => ({
      provider, markers: markerPlan.value(rewrite), pointerType: pointerPlan.value(rewrite), pointerOperation,
      fieldBinding: fieldPlan.value(rewrite), recordBinding: recordPlan.value(rewrite), attribute, safety, argumentPassing, flowState,
    }) };
  });
}
