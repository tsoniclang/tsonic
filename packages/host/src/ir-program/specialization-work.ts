import type { CreateSpecializationWork, CreateTirReadyReadAdmission } from "./contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../dataflow/index.js";
import { admitArtifactIdentity, admitBindingIdentity } from "../ir-facts/index.js";
import type { TypeTableAdmissionWork } from "../ir-types/contract.js";
import { ProgramWork } from "./work.js";
import type { InstantiationAllocationStop, InstantiationMeter } from "./work.js";

export const createSpecializationWork: CreateSpecializationWork = (limits, account) => ProgramWork.create(limits, account);

export const tirReadyReadAdmission: CreateTirReadyReadAdmission = account => request => {
  switch (request.kind) {
    case "native-signature-proof": return chargeWork(account, request.work) ?? chargeResultEntries(account, request.records);
    case "artifact":
      return chargeWork(account, request.instance.body.length) ?? admitArtifactIdentity(request.instance.bindings, account);
    case "bindings": return admitBindingIdentity(request.bindings, account);
    case "static-item": return chargeWork(account, 2 + request.declaration.owner.length);
    case "source-declaration": return chargeWork(account, 2 + request.definition.length);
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
