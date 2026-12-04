import type { ClassConstructionDecision, ConstructorInvocation, InheritedConstructorStep } from "../ir-infer/contract.js";
import type { TirClassConstructionStep, TypedClassConstruction } from "../ir-tir/contract.js";
import { textHirCallableEndpoint } from "./text-core.js";
import { textParameterMapping } from "./text-inference.js";
import { textClassReceiver, textTirArgument, typedValueFields } from "./text-tir.js";
import { textBindingVector, textBodyInstance } from "./text-types.js";
import type { TextWork } from "./text-values.js";
import { deferred, field, numeric, numericIdentity, record, sequence, text, textItemNodeRef } from "./text-values.js";

function textInherited(value: InheritedConstructorStep): TextWork {
  return deferred(value, () => record("InheritedConstructorStep", [
    field("heritage", record("AppliedClassBase", [
      field("instance", numericIdentity("t", value.heritage.instance)),
      field("declaration", textItemNodeRef(value.heritage.declaration)),
      field("clause", numericIdentity("n", value.heritage.clause)),
      field("operand", numericIdentity("n", value.heritage.operand)),
      field("base", numericIdentity("t", value.heritage.base)),
    ])),
    field("bindings", textBindingVector(value.bindings)),
  ]));
}

function textTarget(value: ConstructorInvocation): TextWork {
  return deferred(value, () => record(value.kind === "implicit" ? "ImplicitConstructor" : "DeclaredConstructor", [
    field("instance", numericIdentity("t", value.instance)),
    field("receiver", numericIdentity("t", value.receiver)),
    field("owner", textItemNodeRef(value.owner)),
    field("bindings", textBindingVector(value.bindings)),
    field("inherited", sequence(value.inherited, textInherited)),
    ...(value.kind === "implicit" ? [] : [
      field("endpoint", textHirCallableEndpoint(value.endpoint)),
      field("ordinal", numeric(value.ordinal)),
      field("signature", numericIdentity("sig", value.signature)),
      field("parameters", sequence(value.parameters, textParameterMapping)),
    ]),
  ]));
}

function textDecision(value: ClassConstructionDecision): TextWork {
  return deferred(value, () => record("ClassConstruction", [
    field("selection", record("CheckedConstructor", [
      field("targetClass", textItemNodeRef(value.selection.targetClass)),
      field("instance", numericIdentity("t", value.selection.instance)),
      field("offer", numericIdentity("sig", value.selection.offer)),
      field("originalSignature", numericIdentity("sig", value.selection.originalSignature)),
      field("originalOwner", textItemNodeRef(value.selection.originalOwner)),
    ])),
    field("appliedSignature", numericIdentity("sig", value.appliedSignature)),
    field("target", textTarget(value.target)),
    field("execution", value.execution.kind === "allocation" ? record("ClassAllocation", [field("failure", text(value.execution.failure))])
      : record("BaseInitialization", [field("completion", numericIdentity("t", value.execution.completion))])),
    field("derivedFieldInitialization", text(value.derivedFieldInitialization)),
  ]));
}

function textStep(value: TirClassConstructionStep): TextWork {
  return deferred(value, () => value.kind === "initialize-field" ? record("InitializeField", [
    field("declaration", textItemNodeRef(value.declaration)), field("initializer", textBodyInstance(value.initializer)),
  ]) : record("InvokeConstructor", [field("instance", textBodyInstance(value.execution.instance)),
    field("provided", numeric(value.execution.provided))]));
}

export function textTypedClassConstruction(value: TypedClassConstruction): TextWork {
  return deferred(value, () => {
    const plan = value.classConstruction;
    return record("TypedClassConstruction", [
      ...typedValueFields(value),
      field("classConstruction", record("TirClassConstruction", [
        field("decision", textDecision(plan.decision)),
        field("receiver", textClassReceiver(plan.receiver)),
        field("arguments", sequence(plan.arguments, textTirArgument)),
        field("steps", sequence(plan.steps, textStep)),
      ])),
    ]);
  });
}
