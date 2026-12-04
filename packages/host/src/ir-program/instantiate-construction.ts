import type { ClassConstructionDecision, ConstructionExecution, ConstructorInvocation, InheritedConstructorStep } from "../ir-infer/contract.js";
import type { SyntaxCopyResult } from "../ir-hir/contract.js";
import type { TirClassConstruction, TirClassConstructionStep, TirClassReceiver, TypedClassConstruction } from "../ir-tir/contract.js";
import type { ArtifactBindings, BindingVector } from "../ir-types/contract.js";
import type { TypeReferenceRewrite } from "./canonical-types.js";
import type { PreparedPhase } from "./instantiate-phase.js";
import { holdPhase, paidPhase, prepareParameterMappings, prepareTirArguments, prepareValue, typePhase, withPlan } from "./instantiate-phase.js";
import type { ProjectionInventory } from "./program-values.js";
import { inventoryFields, inventorySignature, inventoryType, prepareArtifactBindingsWith, prepareBindingsProjection, prepareEndpoint,
  prepareInstanceWith, prepareProjectionRows, prepareProjectionRowsWith } from "./program-values.js";
import { chargeInstantiationWork, reserveInstantiationRecord } from "./work.js";
import type { InstantiationStop } from "./work.js";

function prepareInherited(scan: ProjectionInventory, read: () => InheritedConstructorStep): PreparedPhase<InheritedConstructorStep> {
  return paidPhase(scan, 2, () => {
    const value = read();
    return paidPhase(scan, 6, () => {
      const { instance, declaration, clause, operand, base } = value.heritage;
      const stop = inventoryType(scan, instance) ?? inventoryType(scan, base);
      if (stop !== null) return { kind: "refused", stop };
      return withPlan(prepareBindingsProjection(scan, value.bindings), bindings => ({
        kind: "copied", value: image => ({ heritage: { kind: "base", instance: image.type(instance),
          declaration, clause, operand, base: image.type(base) }, bindings: bindings(image) }),
      }));
    });
  });
}

function prepareTarget(scan: ProjectionInventory, target: ConstructorInvocation, source: BindingVector): PreparedPhase<ConstructorInvocation> {
  return paidPhase(scan, 6, () => {
    const { kind, owner, instance, receiver } = target;
    const early = inventoryType(scan, instance) ?? inventoryType(scan, receiver);
    if (early !== null) return { kind: "refused", stop: early };
    const inherited = prepareProjectionRows(scan, target.inherited, read => prepareInherited(scan, read));
    return withPlan<BindingVector, ConstructorInvocation>(prepareBindingsProjection(scan, source), bindings => {
      if (kind === "implicit") return { kind: "copied", value: image => ({
        kind, instance: image.type(instance), receiver: image.type(receiver), owner, bindings: bindings(image), inherited: inherited(image),
      }) };
      const written = inventoryFields(scan, 4);
      if (written !== null) return { kind: "refused", stop: written };
      const { ordinal, signature } = target;
      const paid = inventorySignature(scan, signature);
      if (paid !== null) return { kind: "refused", stop: paid };
      const parameters = prepareParameterMappings(scan, target.parameters);
      return withPlan(prepareEndpoint(scan, () => target.endpoint, "image"), endpoint => ({ kind: "copied", value: image => ({
        kind, instance: image.type(instance), receiver: image.type(receiver), owner, bindings: bindings(image), inherited: inherited(image),
        endpoint: endpoint(image), ordinal, signature: image.signature(signature), parameters: parameters(image),
      }) }));
    });
  });
}

function prepareExecution(scan: ProjectionInventory, value: ConstructionExecution): PreparedPhase<ConstructionExecution> {
  return paidPhase<ConstructionExecution>(scan, 2, () => value.kind === "allocation" ? holdPhase(value)
    : withPlan(typePhase(scan, value.completion), completion =>
      ({ kind: "copied", value: image => ({ kind: "base-initialization", completion: completion(image) }) })));
}

function prepareDecision(scan: ProjectionInventory, value: ClassConstructionDecision, target: ConstructorInvocation,
  bindings: BindingVector): PreparedPhase<ClassConstructionDecision> {
  return paidPhase(scan, 5, () => paidPhase(scan, 5, () => {
    const { targetClass, instance, originalOwner, offer, originalSignature } = value.selection;
    const { appliedSignature, derivedFieldInitialization } = value;
    const stop = inventoryType(scan, instance) ?? inventorySignature(scan, offer)
      ?? inventorySignature(scan, originalSignature) ?? inventorySignature(scan, appliedSignature);
    if (stop !== null) return { kind: "refused", stop };
    return withPlan(prepareTarget(scan, target, bindings), invocation =>
      withPlan(prepareExecution(scan, value.execution), execution => ({ kind: "copied", value: image => ({
        selection: { targetClass, instance: image.type(instance), originalOwner, offer: image.signature(offer),
          originalSignature: image.signature(originalSignature) },
        appliedSignature: image.signature(appliedSignature), target: invocation(image), execution: execution(image), derivedFieldInitialization,
      }) })));
  }));
}

function prepareReceiver(scan: ProjectionInventory, value: TirClassReceiver): PreparedPhase<TirClassReceiver> {
  return paidPhase(scan, 2, () => withPlan(typePhase(scan, value.storage), storage => {
    const declaration = value.declaration;
    return { kind: "copied", value: image => ({ declaration, storage: storage(image) }) };
  }));
}

function prepareStep(scan: ProjectionInventory, read: () => TirClassConstructionStep, source: BindingVector, selected: ArtifactBindings | null):
  SyntaxCopyResult<(image: TypeReferenceRewrite, mapped: BindingVector) => TirClassConstructionStep, InstantiationStop> {
  const row = chargeInstantiationWork(scan.meter);
  if (row !== null) return { kind: "refused", stop: row };
  const step = read();
  const paid = reserveInstantiationRecord(scan.meter) ?? inventoryFields(scan, step.kind === "initialize-field" ? 3 : 2);
  if (paid !== null) return { kind: "refused", stop: paid };
  const execution = step.kind === "invoke-constructor" ? step.execution : null;
  if (execution !== null) {
    const admitted = inventoryFields(scan, 1);
    if (admitted !== null) return { kind: "refused", stop: admitted };
  }
  const instance = prepareInstanceWith<BindingVector>(scan, step.kind === "initialize-field" ? step.initializer : step.execution.instance, bindings => {
    if (bindings.kind === "parametric" && selected !== null) {
      const stop = inventoryFields(scan, 1);
      return stop === null ? { kind: "copied", value: () => selected } : { kind: "refused", stop };
    }
    return prepareArtifactBindingsWith<BindingVector>(scan, bindings, vector => vector === source
      ? { kind: "copied", value: (_image, mapped) => mapped } : prepareBindingsProjection(scan, vector));
  });
  if (instance.kind === "refused") return instance;
  if (execution !== null) {
    const provided = execution.provided;
    return { kind: "copied", value: (image, mapped) => ({ kind: "invoke-constructor", execution: { instance: instance.value(image, mapped), provided } }) };
  }
  if (step.kind !== "initialize-field") throw new TypeError("An invoked constructor requires its selected execution.");
  const declaration = step.declaration;
  return { kind: "copied", value: (image, mapped) => ({ kind: "initialize-field", declaration, initializer: instance.value(image, mapped) }) };
}

function preparePlan(scan: ProjectionInventory, value: TirClassConstruction, selected: ArtifactBindings | null): PreparedPhase<TirClassConstruction> {
  return paidPhase(scan, 4, () => {
    const original = value.decision;
    const target = original.target;
    const bindings = target.bindings;
    return withPlan(prepareDecision(scan, original, target, bindings), decision =>
      withPlan(prepareReceiver(scan, value.receiver), receiver => {
        const arguments_ = prepareTirArguments(scan, value.arguments, "transport", bindings);
        const steps = prepareProjectionRowsWith<TirClassConstructionStep, TirClassConstructionStep, BindingVector>(scan, value.steps,
          read => prepareStep(scan, read, bindings, selected));
        return { kind: "copied", value: image => {
          const projected = decision(image);
          return { decision: projected, receiver: receiver(image),
            arguments: arguments_(image, { kind: "instantiated", bindings: projected.target.bindings }),
            steps: steps(image, projected.target.bindings) };
        } };
      }));
  });
}

export function prepareTypedClassConstruction(scan: ProjectionInventory, value: TypedClassConstruction, at: string,
  selected: ArtifactBindings | null): PreparedPhase<TypedClassConstruction> {
  return paidPhase(scan, 7, () => withPlan(prepareValue(scan, value, at), common =>
    withPlan(preparePlan(scan, value.classConstruction, selected), plan =>
      ({ kind: "copied", value: image => ({ ...common(image), classConstruction: plan(image) }) }))));
}
