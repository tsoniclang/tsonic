import type { ItemNodeRef } from "../ids/contract.js";
import type { HirCallableEndpoint, HirConstructSelection } from "../ir-hir/contract.js";
import type { AppliedClassBase, ClassConstructionDecision, ConstructionExecution, ConstructorInvocation, InheritedConstructorStep, ParameterMapping } from "../ir-infer/contract.js";
import type { BindingVector, BodyInstance } from "../ir-types/contract.js";
import type { TirArgument, TirClassConstruction, TirClassConstructionStep, TirClassReceiver } from "./contract.js";
import { lazyReader, literalReader, sequenceReader } from "./text-construction.js";
import type { TirRecordCodec, TirRecordFields, TirTextKernel } from "./text-layouts.js";
import { referenceWork, scalarWork, sequenceWork, unionRecord, withBindingOwner } from "./text-layouts.js";

interface ConstructionTextReads {
  readonly item: TirRecordCodec<ItemNodeRef>;
  readonly instance: TirRecordCodec<BodyInstance>;
  readonly endpoint: TirRecordCodec<HirCallableEndpoint>;
  readonly bindings: TirRecordCodec<BindingVector>;
  readonly argument: TirRecordCodec<TirArgument>;
  readonly mapping: TirRecordCodec<ParameterMapping>;
}

export function createClassConstructionText(kernel: TirTextKernel, read: ConstructionTextReads) {
  const { defineRecord, typeReader, signatureReader, nodeReader, numberReader } = kernel;
  const receiver = defineRecord<TirClassReceiver>("TirClassReceiver", "TirClassReceiver", null, "TirClassReceiver", null, null, fields => fields
    .field("declaration", "ItemNodeRef", value => read.item.write(value.declaration), lazyReader(() => read.item.reader))
    .field("storage", "t", value => referenceWork("t", value.storage), typeReader)
    .finish((declaration, storage) => ({ declaration, storage })));
  const selection = defineRecord<HirConstructSelection>("CheckedConstructor", "CheckedConstructor", null, "CheckedConstructor", null, null, fields => fields
    .field("targetClass", "ItemNodeRef", value => read.item.write(value.targetClass), lazyReader(() => read.item.reader))
    .field("instance", "t", value => referenceWork("t", value.instance), typeReader)
    .field("offer", "sig", value => referenceWork("sig", value.offer), signatureReader)
    .field("originalSignature", "sig", value => referenceWork("sig", value.originalSignature), signatureReader)
    .field("originalOwner", "ItemNodeRef", value => read.item.write(value.originalOwner), lazyReader(() => read.item.reader))
    .finish((targetClass, instance, offer, originalSignature, originalOwner) => ({ targetClass, instance, offer, originalSignature, originalOwner })));
  const base = defineRecord<AppliedClassBase>("AppliedClassBase", "AppliedClassBase", null, "AppliedClassBase", null, null, fields => fields
    .field("instance", "t", value => referenceWork("t", value.instance), typeReader)
    .field("declaration", "ItemNodeRef", value => read.item.write(value.declaration), lazyReader(() => read.item.reader))
    .field("clause", "n", value => referenceWork("n", value.clause), nodeReader)
    .field("operand", "n", value => referenceWork("n", value.operand), nodeReader)
    .field("base", "t", value => referenceWork("t", value.base), typeReader)
    .finish((instance, declaration, clause, operand, base) => ({ kind: "base", instance, declaration, clause, operand, base })));
  const inherited = defineRecord<InheritedConstructorStep>("InheritedConstructorStep", "InheritedConstructorStep", null, "InheritedConstructorStep", null, null, fields => fields
    .field("heritage", "AppliedClassBase", value => base.write(value.heritage), lazyReader(() => base.reader))
    .field("bindings", "BindingVector", value => withBindingOwner(read.bindings.write(value.bindings), value.heritage.declaration.owner),
      lazyReader(() => read.bindings.reader))
    .finish((heritage, bindings) => ({ heritage, bindings })));
  const targetFields = <Value extends ConstructorInvocation>(fields: TirRecordFields<Value, readonly []>) => fields
    .field("instance", "t", value => referenceWork("t", value.instance), typeReader)
    .field("receiver", "t", value => referenceWork("t", value.receiver), typeReader)
    .field("owner", "ItemNodeRef", value => read.item.write(value.owner), lazyReader(() => read.item.reader))
    .field("bindings", "BindingVector", value => withBindingOwner(read.bindings.write(value.bindings), value.owner.owner),
      lazyReader(() => read.bindings.reader))
    .field("inherited", "[InheritedConstructorStep]", value => sequenceWork("[InheritedConstructorStep]", value.inherited, inherited.write),
      sequenceReader("[InheritedConstructorStep]", lazyReader(() => inherited.reader)));
  const implicit = defineRecord<Extract<ConstructorInvocation, { readonly kind: "implicit" }>>("ImplicitConstructor", "ImplicitConstructor", null,
    "ImplicitConstructor", null, null, fields => targetFields(fields)
      .finish((instance, receiver, owner, bindings, inherited) => ({ kind: "implicit", instance, receiver, owner, bindings, inherited })));
  const written = defineRecord<Extract<ConstructorInvocation, { readonly kind: "declared" }>>("DeclaredConstructor", "DeclaredConstructor", null,
    "DeclaredConstructor", null, null, fields => targetFields(fields)
      .field("endpoint", "HirCallableEndpoint", value => read.endpoint.write(value.endpoint), lazyReader(() => read.endpoint.reader))
      .field("ordinal", "number", value => scalarWork("number", value.ordinal), numberReader)
      .field("signature", "sig", value => referenceWork("sig", value.signature), signatureReader)
      .field("parameters", "[ParameterMapping]", value => sequenceWork("[ParameterMapping]", value.parameters, read.mapping.write),
        sequenceReader("[ParameterMapping]", lazyReader(() => read.mapping.reader)))
      .finish((instance, receiver, owner, bindings, inherited, endpoint, ordinal, signature, parameters) =>
        ({ kind: "declared", instance, receiver, owner, bindings, inherited, endpoint, ordinal, signature, parameters })));
  const target = unionRecord<ConstructorInvocation>("ConstructorInvocation", value => value.kind === "implicit" ? implicit.write(value) : written.write(value),
    () => [implicit.reader, written.reader]);
  const allocate = defineRecord<Extract<ConstructionExecution, { readonly kind: "allocation" }>>("ClassAllocation", "ClassAllocation", null,
    "ClassAllocation", null, null, fields => fields
      .field("failure", "CheckFailure", value => scalarWork("CheckFailure", value.failure),
        literalReader<"unwind" | "abort">("CheckFailure", ["abort", "unwind"]))
      .finish(failure => ({ kind: "allocation", failure })));
  const initialize = defineRecord<Extract<ConstructionExecution, { readonly kind: "base-initialization" }>>("BaseInitialization", "BaseInitialization",
    null, "BaseInitialization", null, null, fields => fields
      .field("completion", "t", value => referenceWork("t", value.completion), typeReader)
      .finish(completion => ({ kind: "base-initialization", completion })));
  const execution = unionRecord<ConstructionExecution>("ConstructionExecution",
    value => value.kind === "allocation" ? allocate.write(value) : initialize.write(value), () => [allocate.reader, initialize.reader]);
  const decision = defineRecord<ClassConstructionDecision>("ClassConstruction", "ClassConstruction", null, "ClassConstruction", null, null, fields => fields
    .field("selection", "CheckedConstructor", value => selection.write(value.selection), lazyReader(() => selection.reader))
    .field("appliedSignature", "sig", value => referenceWork("sig", value.appliedSignature), signatureReader)
    .field("target", "ConstructorInvocation", value => target.write(value.target), lazyReader(() => target.reader))
    .field("execution", "ConstructionExecution", value => execution.write(value.execution), lazyReader(() => execution.reader))
    .field("derivedFieldInitialization", "DerivedFieldInitialization", value => scalarWork("DerivedFieldInitialization", value.derivedFieldInitialization),
      literalReader<"before-base" | "after-base">("DerivedFieldInitialization", ["before-base", "after-base"]))
    .finish((selection, appliedSignature, target, execution, derivedFieldInitialization) =>
      ({ selection, appliedSignature, target, execution, derivedFieldInitialization })));
  const field = defineRecord<Extract<TirClassConstructionStep, { readonly kind: "initialize-field" }>>("InitializeField", "InitializeField", null,
    "InitializeField", null, null, fields => fields
      .field("declaration", "ItemNodeRef", value => read.item.write(value.declaration), lazyReader(() => read.item.reader))
      .field("initializer", "BodyInstance", value => withBindingOwner(read.instance.write(value.initializer), value.declaration.owner),
        lazyReader(() => read.instance.reader))
      .finish((declaration, initializer) => ({ kind: "initialize-field", declaration, initializer })));
  const body = defineRecord<Extract<TirClassConstructionStep, { readonly kind: "invoke-constructor" }>>("InvokeConstructor", "InvokeConstructor", null,
    "InvokeConstructor", null, null, fields => fields
      .field("instance", "BodyInstance", value => read.instance.write(value.execution.instance), lazyReader(() => read.instance.reader))
      .field("provided", "number", value => scalarWork("number", value.execution.provided), numberReader)
      .finish((instance, provided) => ({ kind: "invoke-constructor", execution: { instance, provided } })));
  const step = unionRecord<TirClassConstructionStep>("TirClassConstructionStep",
    value => value.kind === "initialize-field" ? field.write(value) : body.write(value), () => [field.reader, body.reader]);
  const plan = defineRecord<TirClassConstruction>("TirClassConstruction", "TirClassConstruction", null, "TirClassConstruction", null, null, fields => fields
    .field("decision", "ClassConstruction", value => decision.write(value.decision), lazyReader(() => decision.reader))
    .field("receiver", "TirClassReceiver", value => receiver.write(value.receiver), lazyReader(() => receiver.reader))
    .field("arguments", "[TirArgument]", value => sequenceWork("[TirArgument]", value.arguments, argument =>
      withBindingOwner(read.argument.write(argument), value.decision.target.owner.owner)),
      sequenceReader("[TirArgument]", lazyReader(() => read.argument.reader)))
    .field("steps", "[TirClassConstructionStep]", value => sequenceWork("[TirClassConstructionStep]", value.steps, placed =>
      placed.kind === "initialize-field" ? step.write(placed) : withBindingOwner(step.write(placed), value.decision.target.owner.owner)),
      sequenceReader("[TirClassConstructionStep]", lazyReader(() => step.reader)))
    .finish((decision, receiver, arguments_, steps) => ({ decision, receiver, arguments: arguments_, steps })));
  return { receiver, plan };
}
