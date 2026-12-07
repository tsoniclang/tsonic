import { encodeKey } from "../ids/index.js";
import type { ArtifactBindings, BodyInstance, Execution } from "../ir-types/contract.js";
import { declaredExecutionKey, executionKey } from "../ir-types/index.js";
import type { AdmitSummaryIdentity, DependencyReasonData, ExecutionDispatchSelection, FactsVerificationContext, SummaryIdentity, SummaryKey, SummaryPositionKey } from "./contract.js";
import { admitOwnerIdentity } from "./verification.js";
import type { DefId } from "../ids/contract.js";
import type { DataflowAccount, DataflowResult } from "../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { MirTerminator } from "../ir-mir/contract.js";
import { mirDispatchRoleOf } from "../ir-mir/index.js";
import type { Summary } from "./summary-data.js";

export const summaryKey: SummaryIdentity = key => encodeKey([key.kind, key.kind === "body"
  ? executionKey(key.execution) : declaredExecutionKey(key.execution)]);

export const dependencyReasonData: DependencyReasonData = role => typeof role === "string" ? role : ["iterator-read", role.arm, role.member];

export const admitSummaryIdentity: AdmitSummaryIdentity = (key, account) =>
  admitOwnerIdentity({ kind: "summary", key }, account);

export const summaryPositionKey: SummaryPositionKey = at => at.kind === "body"
  ? encodeKey([at.kind, executionKey(at.execution), at.point.block, at.point.statement, at.edge])
  : encodeKey([at.kind, declaredExecutionKey(at.execution), at.source.kind,
    at.source.kind === "body" ? at.source.value.body : at.source.value.owner, at.source.value.node]);

export const summaryBindings = (key: SummaryKey): ArtifactBindings => key.kind === "body"
  ? key.execution.instance.bindings : key.execution.request.bindings;

export const summaryDefinition = (key: SummaryKey, context: FactsVerificationContext): DefId | null => key.kind === "body"
  ? context.bodyOwner(key.execution.instance.body) : key.execution.request.definition;

export function plainCallSummary(call: Extract<MirTerminator, { readonly kind: "call" }>, context: FactsVerificationContext,
  account: DataflowAccount, caller: Execution): DataflowResult<Summary | null> {
  const paid = chargeWork(account, 1);
  if (paid !== null) return paid;
  const callee = call.callee;
  const role = callee.kind === "indirect" ? "code" : mirDispatchRoleOf(callee);
  const dispatched = role === null ? null : context.dispatchAt(account, caller, call.tir, role);
  if (dispatched !== null && dispatched.kind !== "complete") return dispatched;
  const virtual = dispatched?.value ?? null;
  const reached = virtual?.target;
  if (reached?.kind === "declared") {
    if (callee.kind !== "iterator" || virtual === null || reached.execution.provided !== 0
      || reached.execution.request.definition !== callee.selection.endpoint.declaration) return { kind: "complete", value: null };
    const summary = qualifiedBodySummary(reached, context, account);
    return summary.kind === "complete" && summary.value?.signature !== virtual.signature ? { kind: "complete", value: null } : summary;
  }
  const instance = reached?.execution.instance ?? (callee.kind === "body" ? callee.instance
    : callee.kind === "direct" && callee.resolution.decision.activation === null ? callee.resolution.activation : null);
  if (instance === null) return { kind: "complete", value: null };
  return boundCallSummary(call, context, account, caller, instance, virtual);
}

export function boundCallSummary(call: Extract<MirTerminator, { readonly kind: "call" }>, context: FactsVerificationContext,
  account: DataflowAccount, caller: Execution, instance: BodyInstance, virtual: ExecutionDispatchSelection | null): DataflowResult<Summary | null> {
  const entered = boundCallExecution(call, context, account, caller, instance, virtual);
  if (entered.kind !== "complete") return entered;
  if (entered.value === null) return { kind: "complete", value: null };
  const held = chargeResultEntries(account, 1);
  if (held !== null) return held;
  const summary = qualifiedBodySummary({ kind: "body", execution: entered.value }, context, account);
  return virtual !== null && summary.kind === "complete" && summary.value?.signature !== virtual.signature
    ? { kind: "complete", value: null } : summary;
}

export function boundCallExecution(call: Extract<MirTerminator, { readonly kind: "call" }>, context: FactsVerificationContext,
  account: DataflowAccount, caller: Execution, instance: BodyInstance, virtual: ExecutionDispatchSelection | null): DataflowResult<Execution | null> {
  const callee = call.callee;
  const arguments_ = call.arguments;
  const receiver = call.receiver;
  if (callee.kind === "body") {
    if (arguments_.length !== 0) return { kind: "complete", value: null };
    if (receiver !== null) {
      const admitted = chargeWork(account, 1);
      if (admitted !== null) return admitted;
      const target = context.tirBody(callee.instance);
      const cut = accountFailure(account);
      if (cut !== null) return cut;
      if (receiver.kind !== "place" || target?.classReceiver === undefined) return { kind: "complete", value: null };
    }
  } else if (virtual === null || callee.kind === "indirect" ? receiver !== null : receiver?.kind !== "place")
    return { kind: "complete", value: null };
  let provided = 0;
  let contextual = false;
  for (let index = 0; index < arguments_.length; index += 1) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const argument = arguments_[index];
    if (argument?.kind === "omitted") continue;
    const mapping = callee.kind === "direct" ? callee.resolution.decision.parameters[index]
      : callee.kind === "virtual" ? callee.slot.decision.parameters[index] : null;
    if (mapping?.kind === "array-rest") {
      if (mapping.parameter !== index || index !== arguments_.length - 1 || argument?.kind !== "value"
        || argument.operand.kind !== "place" || argument.passing !== "by-value")
        return { kind: "complete", value: null };
      continue;
    }
    if (index !== provided || argument?.kind !== "value" || argument.passing !== "by-value") return { kind: "complete", value: null };
    contextual ||= callee.kind === "direct" && mapping?.kind === "converted-argument"
      && (mapping.conversion.kind === "interface-view" || mapping.conversion.kind === "callable");
    provided += 1;
  }
  if (virtual !== null) return { kind: "complete", value: virtual.target.kind === "body" && virtual.target.execution.provided === provided
    ? virtual.target.execution : null };
  const held = chargeResultEntries(account, 1);
  if (held !== null) return held;
  const entry = { instance, provided };
  const placement = contextual ? context.entryPlacementAt(account, caller, call.tir, entry) : null;
  if (placement !== null && placement.kind !== "complete") return placement;
  return { kind: "complete", value: placement?.value ?? entry };
}

export function selectedBodySummary(execution: Execution, context: FactsVerificationContext,
  account: DataflowAccount): DataflowResult<Summary | null> {
  const held = chargeResultEntries(account, 1);
  return held ?? qualifiedBodySummary({ kind: "body", execution }, context, account);
}

function qualifiedBodySummary(key: SummaryKey, context: FactsVerificationContext, account: DataflowAccount): DataflowResult<Summary | null> {
  const qualified = admitSummaryIdentity(key, account);
  if (qualified !== null) return qualified;
  const selected = context.summaryOf(key);
  if (selected === null) return { kind: "complete", value: null };
  const supplied = admitSummaryIdentity(selected.key, account);
  if (supplied !== null) return supplied;
  return { kind: "complete", value: summaryKey(selected.key) === summaryKey(key) ? selected : null };
}
