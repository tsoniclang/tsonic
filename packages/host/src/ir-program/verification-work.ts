import type { CreateProgramVerificationWork, CreateTirReadyReadAdmission } from "./contract.js";
import { accountFailure, chargeResultEntries, chargeWork, refuseAccount } from "../dataflow/index.js";
import { admitArtifactIdentity, admitBindingIdentity } from "../ir-facts/index.js";
import type { TypeTableAdmissionWork } from "../ir-types/contract.js";
import { resourceLimitDiagnostic } from "../diag/index.js";
import { ProgramWork } from "./work.js";
import type { InstantiationAllocationStop, InstantiationMeter } from "./work.js";

export const createProgramVerificationWork: CreateProgramVerificationWork = (limits, account) => ProgramWork.create(limits, account);

export const tirReadyReadAdmission: CreateTirReadyReadAdmission = account => request => {
  switch (request.kind) {
    case "prior": return accountFailure(account);
    case "row": return chargeWork(account, 1);
    case "retain-publication-entry": return chargeResultEntries(account, 1);
    case "deferred-type-support":
    case "native-signature-proof":
    case "source-field-proof": return chargeWork(account, request.work) ?? chargeResultEntries(account, request.records);
    case "binding-projection-limit": return refuseAccount(account, { kind: "refused", diagnostics: [resourceLimitDiagnostic({
      owner: "ir-types", limit: request.limit.dimension, maximum: request.limit.maximum,
      site: { kind: "source", origin: request.origin },
      unit: { request: { query: "verifyTirConstruction", key: request.body }, position: { kind: "result" } },
    })] });
    case "artifact":
      return chargeWork(account, request.instance.body.length) ?? admitArtifactIdentity(request.instance.bindings, account);
    case "bindings": return admitBindingIdentity(request.bindings, account);
    case "static-item": return chargeWork(account, 2 + request.declaration.owner.length);
    case "source-declaration": return chargeWork(account, 2 + request.definition.length);
    case "member": {
      const fixed = chargeWork(account, 2 + request.instance.body.length) ?? admitArtifactIdentity(request.instance.bindings, account);
      if (fixed !== null || request.occurrence.kind === "selection") return fixed;
      return chargeWork(account, 1 + request.occurrence.source.body.length);
    }
    case "module-scope": return chargeWork(account, 1 + request.module.length);
  }
};

export function programTypeWork(meter: InstantiationMeter): TypeTableAdmissionWork<InstantiationAllocationStop> {
  return {
    work: count => meter.failure ?? chargeWork(meter.account, count),
    retain: count => {
      const prior = meter.failure ?? accountFailure(meter.account);
      if (prior !== null) return prior;
      if (count > meter.limits.maximumCreatedRecords - meter.created) {
        meter.failure = { kind: "resource-limit", dimension: "created-records", maximum: meter.limits.maximumCreatedRecords };
        return meter.failure;
      }
      meter.created += count;
      return null;
    },
  };
}
