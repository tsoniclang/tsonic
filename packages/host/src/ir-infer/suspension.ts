import type { IntrinsicAwaitRouteOf } from "./contract.js";

export const intrinsicAwaitRouteOf: IntrinsicAwaitRouteOf = decision => {
  const protocol = decision.operation;
  if (protocol.kind !== "protocol" || protocol.protocol !== "await" || !protocol.asynchronous
    || decision.execution.kind !== "suspension" || protocol.steps.length !== 1
    || protocol.sent !== null || protocol.yielded !== null) return null;
  const step = protocol.steps[0];
  if (step?.role !== "await" || step.operation.kind !== "await") return null;
  const operand = decision.operands[0];
  const result = decision.result;
  if (decision.operands.length !== 1 || operand === undefined || step.operands.length !== 1 || step.operands[0] !== operand
    || protocol.value !== result || protocol.completion !== result || step.result !== result) return null;
  const route = step.operation.route;
  return route === "native-promise" || route === "immediate" && result === operand ? route : null;
};
