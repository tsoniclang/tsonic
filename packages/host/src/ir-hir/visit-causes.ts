import type { Cause, DiagnosticIdentity, UnitPosition, UnitRef, UnitRequest } from "../diag/contract.js";
import type { KeyData } from "../ids/contract.js";
import type { HirDataWork } from "./walk.js";
import { hirArrayData, hirFieldData, hirIdentityData, hirNodeRefData, hirRecordData, hirScalarData, hirSourceRefData } from "./walk.js";

function keyData(value: KeyData): HirDataWork {
  if (value === null || typeof value !== "object") return hirScalarData(value);
  if ("fields" in value) return hirRecordData("KeyRecord", value, () => [hirFieldData("fields", hirArrayData(value.fields, entry =>
    hirRecordData("KeyField", entry, () => [hirFieldData("name", hirScalarData(entry[0])), hirFieldData("value", keyData(entry[1]))])))]);
  return hirArrayData(value, keyData);
}

function requestData(value: UnitRequest): HirDataWork {
  return hirRecordData("UnitRequest", value, () => [hirFieldData("query", hirScalarData(value.query)), hirFieldData("key", keyData(value.key))]);
}

function positionData(value: UnitPosition): HirDataWork {
  return hirRecordData(value.kind, value, () => {
    switch (value.kind) {
      case "result": return [];
      case "module-node": return [hirFieldData("module", hirIdentityData("mod", value.module)), hirFieldData("node", hirIdentityData("n", value.node))];
      case "source-node": return [hirFieldData("node", hirSourceRefData(value.node))];
      case "execution-result": return [hirFieldData("execution", hirScalarData(value.execution))];
      case "execution-source-node": return [hirFieldData("execution", hirScalarData(value.execution)), hirFieldData("node", hirNodeRefData(value.node))];
      case "component": return [hirFieldData("path", hirArrayData(value.path, keyData))];
      case "inference-variable": return [hirFieldData("group", hirScalarData(value.group)), hirFieldData("variable", hirScalarData(value.variable))];
    }
  });
}

function unitData(value: UnitRef): HirDataWork {
  return hirRecordData("UnitRef", value, () => [hirFieldData("request", requestData(value.request)), hirFieldData("position", positionData(value.position))]);
}

function identityData(value: DiagnosticIdentity): HirDataWork {
  if (value.kind === "checker") return hirRecordData(value.kind, value, () => [
    hirFieldData("module", hirIdentityData("mod", value.diagnostic.module)), hirFieldData("index", hirScalarData(value.diagnostic.index)),
  ], { kind: "CheckerDiagnosticRef", value: value.diagnostic });
  return hirRecordData(value.kind, value, () => [hirFieldData("unit", unitData(value.unit)), hirFieldData("code", hirScalarData(value.code))]);
}

export function causeData(value: Cause): HirDataWork {
  return hirRecordData(value.kind, value, () => value.kind === "unit"
    ? [hirFieldData("unit", unitData(value.unit))] : [hirFieldData("diagnostic", identityData(value.diagnostic))]);
}
