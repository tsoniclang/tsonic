import { encodeKey } from "../ids/index.js";
import { declaredExecutionKey, executionKey } from "../ir-types/index.js";
import type { AdmitSummaryIdentity, DependencyReasonData, SummaryIdentity, SummaryPositionKey } from "./contract.js";
import { admitOwnerIdentity } from "./verification.js";

export const summaryKey: SummaryIdentity = key => encodeKey([key.kind, key.kind === "body"
  ? executionKey(key.execution) : declaredExecutionKey(key.execution)]);

export const dependencyReasonData: DependencyReasonData = role => typeof role === "string" ? role : ["iterator-read", role.arm, role.member];

export const admitSummaryIdentity: AdmitSummaryIdentity = (key, account) =>
  admitOwnerIdentity({ kind: "summary", key }, account);

export const summaryPositionKey: SummaryPositionKey = at => at.kind === "body"
  ? encodeKey([at.kind, executionKey(at.execution), at.point.block, at.point.statement, at.edge])
  : encodeKey([at.kind, declaredExecutionKey(at.execution), at.source.kind,
    at.source.kind === "body" ? at.source.value.body : at.source.value.owner, at.source.value.node]);
