import type { Cause, DiagnosticIdentity, UnitPosition, UnitRef, UnitRequest } from "../diag/contract.js";
import type { KeyData, KeyRecord, NodeRef, SourceNodeRef } from "../ids/contract.js";
import type { TirRecordVisitPlan, TirVisitKernel, TirTypedRecordWork } from "./visit-layouts.js";
import { referenceWork, scalarWork, sequenceWork, unionRecord } from "./visit-layouts.js";

export function createCausesVisits(kernel: TirVisitKernel, source: TirRecordVisitPlan<SourceNodeRef>, bodyNode: TirRecordVisitPlan<NodeRef>): TirRecordVisitPlan<Cause> {
  const { defineRecord } = kernel;
  function scalar<Value extends string | number | bigint | boolean | null>(name: string, type: string): TirRecordVisitPlan<{ readonly value: Value }> {
    return defineRecord<{ readonly value: Value }>(name, name, null, null, fields => fields
      .field("value", value => scalarWork(type, value.value)).finish());
  }
  const keyString = scalar<string>("KeyString", "string");
  const keyNumber = scalar<number>("KeyNumber", "number");
  const keyBoolean = scalar<boolean>("KeyBoolean", "boolean");
  const keyBigint = scalar<bigint>("KeyBigint", "bigint");
  const keyNull = defineRecord<object>("KeyNull", "KeyNull", null, null, fields => fields.finish());
  const keyArray = defineRecord<{ readonly values: readonly KeyData[] }>("KeyArray", "KeyArray", null, null, fields => fields
    .field("values", value => sequenceWork("[KeyData]", value.values, keyWork))
    .finish());
  const keyField = defineRecord<readonly [string, KeyData]>("KeyField", "KeyField", null, null, fields => fields
    .field("name", value => scalarWork("string", value[0]))
    .field("value", value => keyWork(value[1]))
    .finish());
  const keyRecord = defineRecord<KeyRecord>("KeyRecord", "KeyRecord", null, null, fields => fields
    .field("fields", value => sequenceWork("[KeyField]", value.fields, entry => keyField.write(entry)))
    .finish());
  function keyWork(value: KeyData): TirTypedRecordWork {
    if (value === null) return keyNull.write({});
    if (typeof value === "string") return keyString.write({ value });
    if (typeof value === "number") return keyNumber.write({ value });
    if (typeof value === "boolean") return keyBoolean.write({ value });
    if (typeof value === "bigint") return keyBigint.write({ value });
    return "fields" in value ? keyRecord.write(value) : keyArray.write({ values: value });
  }
  const request = defineRecord<UnitRequest>("UnitRequest", "UnitRequest", null, null, fields => fields
    .field("query", value => scalarWork("string", value.query))
    .field("key", value => keyWork(value.key))
    .finish());
  const result = defineRecord<Extract<UnitPosition, { readonly kind: "result" }>>("UnitPosition",
    "result", null, null, fields => fields.finish());
  const moduleNode = defineRecord<Extract<UnitPosition, { readonly kind: "module-node" }>>("UnitPosition",
    "module-node", null, null, fields => fields
      .field("module", value => scalarWork("mod", value.module))
      .field("node", value => referenceWork("n", value.node))
      .finish());
  const sourceNode = defineRecord<Extract<UnitPosition, { readonly kind: "source-node" }>>("UnitPosition",
    "source-node", null, null, fields => fields
      .field("node", value => source.write(value.node))
      .finish());
  const executionResult = defineRecord<Extract<UnitPosition, { readonly kind: "execution-result" }>>("UnitPosition",
    "execution-result", null, null, fields => fields
      .field("execution", value => scalarWork("string", value.execution))
      .finish());
  const executionNode = defineRecord<Extract<UnitPosition, { readonly kind: "execution-source-node" }>>("UnitPosition",
    "execution-source-node", null, null, fields => fields
      .field("execution", value => scalarWork("string", value.execution))
      .field("node", value => bodyNode.write(value.node))
      .finish());
  const component = defineRecord<Extract<UnitPosition, { readonly kind: "component" }>>("UnitPosition",
    "component", null, null, fields => fields
      .field("path", value => sequenceWork("[KeyData]", value.path, keyWork))
      .finish());
  const variable = defineRecord<Extract<UnitPosition, { readonly kind: "inference-variable" }>>("UnitPosition",
    "inference-variable", null, null, fields => fields
      .field("group", value => scalarWork("string", value.group))
      .field("variable", value => scalarWork("number", value.variable))
      .finish());
  const position = unionRecord<UnitPosition>(value => {
    switch (value.kind) {
      case "result": return result.write(value);
      case "module-node": return moduleNode.write(value);
      case "source-node": return sourceNode.write(value);
      case "execution-result": return executionResult.write(value);
      case "execution-source-node": return executionNode.write(value);
      case "component": return component.write(value);
      case "inference-variable": return variable.write(value);
    }
  });
  const unit = defineRecord<UnitRef>("UnitRef", "UnitRef", null, null, fields => fields
    .field("request", value => request.write(value.request))
    .field("position", value => position.write(value.position))
    .finish());
  const checker = defineRecord<Extract<DiagnosticIdentity, { readonly kind: "checker" }>>("DiagnosticIdentity",
    "checker", null, null, fields => fields
      .field("module", value => scalarWork("mod", value.diagnostic.module))
      .field("index", value => scalarWork("number", value.diagnostic.index))
      .finish());
  const host = defineRecord<Extract<DiagnosticIdentity, { readonly kind: "host" }>>("DiagnosticIdentity",
    "host", null, null, fields => fields
      .field("unit", value => unit.write(value.unit))
      .field("code", value => scalarWork("HostDiagnosticCode", value.code))
      .finish());
  const identity = unionRecord<DiagnosticIdentity>(value => value.kind === "checker"
    ? checker.write(value) : host.write(value));
  const diagnostic = defineRecord<Extract<Cause, { readonly kind: "diagnostic" }>>("Cause",
    "diagnostic", null, null, fields => fields
      .field("diagnostic", value => identity.write(value.diagnostic))
      .finish());
  const dependency = defineRecord<Extract<Cause, { readonly kind: "unit" }>>("Cause",
    "unit", null, null, fields => fields
      .field("unit", value => unit.write(value.unit))
      .finish());
  return unionRecord<Cause>(value => value.kind === "unit" ? dependency.write(value)
    : diagnostic.write(value));
}
