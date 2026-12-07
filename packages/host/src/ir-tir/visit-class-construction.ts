import type { ItemNodeRef } from "../ids/contract.js";
import type { HirCallableEndpoint, HirConstructSelection } from "../ir-hir/contract.js";
import type { AppliedClassBase, ClassConstructionDecision, ConstructionExecution, ConstructorInvocation, InheritedConstructorStep, ParameterMapping } from "../ir-infer/contract.js";
import type { BindingVector, BodyInstance } from "../ir-types/contract.js";
import type { TirArgument, TirClassConstruction, TirClassConstructionStep, TirClassReceiver } from "./contract.js";
import type { TirRecordVisitPlan, TirRecordFields, TirVisitKernel } from "./visit-layouts.js";
import { referenceWork, scalarWork, sequenceWork, unionRecord, withBindingOwner } from "./visit-layouts.js";

interface ConstructionTextReads {
  readonly item: TirRecordVisitPlan<ItemNodeRef>;
  readonly instance: TirRecordVisitPlan<BodyInstance>;
  readonly endpoint: TirRecordVisitPlan<HirCallableEndpoint>;
  readonly bindings: TirRecordVisitPlan<BindingVector>;
  readonly argument: TirRecordVisitPlan<TirArgument>;
  readonly mapping: TirRecordVisitPlan<ParameterMapping>;
}

export function createClassConstructionVisits(kernel: TirVisitKernel, read: ConstructionTextReads) {
  const { defineRecord } = kernel;
  const receiver = defineRecord<TirClassReceiver>("TirClassReceiver", "TirClassReceiver", null, null, fields => fields
    .field("declaration", value => read.item.write(value.declaration))
    .field("storage", value => referenceWork("t", value.storage))
    .finish());
  const selection = defineRecord<HirConstructSelection>("CheckedConstructor", "CheckedConstructor", null, null, fields => fields
    .field("targetClass", value => read.item.write(value.targetClass))
    .field("instance", value => referenceWork("t", value.instance))
    .field("offer", value => referenceWork("sig", value.offer))
    .field("originalSignature", value => referenceWork("sig", value.originalSignature))
    .field("originalOwner", value => read.item.write(value.originalOwner))
    .finish());
  const base = defineRecord<AppliedClassBase>("AppliedClassBase", "AppliedClassBase", null, null, fields => fields
    .field("instance", value => referenceWork("t", value.instance))
    .field("declaration", value => read.item.write(value.declaration))
    .field("clause", value => referenceWork("n", value.clause))
    .field("operand", value => referenceWork("n", value.operand))
    .field("base", value => referenceWork("t", value.base))
    .finish());
  const inherited = defineRecord<InheritedConstructorStep>("InheritedConstructorStep", "InheritedConstructorStep", null, null, fields => fields
    .field("heritage", value => base.write(value.heritage))
    .field("bindings", value => withBindingOwner(read.bindings.write(value.bindings), value.heritage.declaration.owner))
    .finish());
  const targetFields = <Value extends ConstructorInvocation>(fields: TirRecordFields<Value>) => fields
    .field("instance", value => referenceWork("t", value.instance))
    .field("receiver", value => referenceWork("t", value.receiver))
    .field("owner", value => read.item.write(value.owner))
    .field("bindings", value => withBindingOwner(read.bindings.write(value.bindings), value.owner.owner))
    .field("inherited", value => sequenceWork("[InheritedConstructorStep]", value.inherited, inherited.write));
  const implicit = defineRecord<Extract<ConstructorInvocation, { readonly kind: "implicit" }>>("ImplicitConstructor", "ImplicitConstructor", null, null, fields => targetFields(fields)
      .finish());
  const written = defineRecord<Extract<ConstructorInvocation, { readonly kind: "declared" }>>("DeclaredConstructor", "DeclaredConstructor", null, null, fields => targetFields(fields)
      .field("endpoint", value => read.endpoint.write(value.endpoint))
      .field("ordinal", value => scalarWork("number", value.ordinal))
      .field("signature", value => referenceWork("sig", value.signature))
      .field("parameters", value => sequenceWork("[ParameterMapping]", value.parameters, read.mapping.write))
      .finish());
  const target = unionRecord<ConstructorInvocation>(value => value.kind === "implicit" ? implicit.write(value) : written.write(value));
  const allocate = defineRecord<Extract<ConstructionExecution, { readonly kind: "allocation" }>>("ClassAllocation", "ClassAllocation", null, null, fields => fields
      .field("failure", value => scalarWork("CheckFailure", value.failure))
      .finish());
  const initialize = defineRecord<Extract<ConstructionExecution, { readonly kind: "base-initialization" }>>("BaseInitialization",
    "BaseInitialization", null, null, fields => fields
      .field("completion", value => referenceWork("t", value.completion))
      .finish());
  const execution = unionRecord<ConstructionExecution>(value => value.kind === "allocation" ? allocate.write(value) : initialize.write(value));
  const decision = defineRecord<ClassConstructionDecision>("ClassConstruction", "ClassConstruction", null, null, fields => fields
    .field("selection", value => selection.write(value.selection))
    .field("appliedSignature", value => referenceWork("sig", value.appliedSignature))
    .field("target", value => target.write(value.target))
    .field("execution", value => execution.write(value.execution))
    .field("derivedFieldInitialization", value => scalarWork("DerivedFieldInitialization", value.derivedFieldInitialization))
    .finish());
  const field = defineRecord<Extract<TirClassConstructionStep, { readonly kind: "initialize-field" }>>("InitializeField", "InitializeField", null, null, fields => fields
      .field("declaration", value => read.item.write(value.declaration))
      .field("initializer", value => withBindingOwner(read.instance.write(value.initializer), value.declaration.owner))
      .finish());
  const body = defineRecord<Extract<TirClassConstructionStep, { readonly kind: "invoke-constructor" }>>("InvokeConstructor", "InvokeConstructor", null, null, fields => fields
      .field("instance", value => read.instance.write(value.execution.instance))
      .field("provided", value => scalarWork("number", value.execution.provided))
      .finish());
  const step = unionRecord<TirClassConstructionStep>(value => value.kind === "initialize-field" ? field.write(value) : body.write(value));
  const plan = defineRecord<TirClassConstruction>("TirClassConstruction", "TirClassConstruction", null, null, fields => fields
    .field("decision", value => decision.write(value.decision))
    .field("receiver", value => receiver.write(value.receiver))
    .field("arguments", value => sequenceWork("[TirArgument]", value.arguments, argument =>
      withBindingOwner(read.argument.write(argument), value.decision.target.owner.owner)))
    .field("steps", value => sequenceWork("[TirClassConstructionStep]", value.steps, placed =>
      placed.kind === "initialize-field" ? step.write(placed) : withBindingOwner(step.write(placed), value.decision.target.owner.owner)))
    .finish());
  return { receiver, plan };
}
