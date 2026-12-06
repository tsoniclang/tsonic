import type { MirInvocationFailureOf } from "./contract.js";

export const mirInvocationFailureOf: MirInvocationFailureOf = selected => {
  const execution = selected.decision.execution;
  if (execution.kind === "invocation") return execution.failure;
  if (execution.kind !== "pure") return null;
  const operation = selected.decision.operation;
  if (operation.kind !== "conversion") return null;
  const embedding = operation.embedding;
  return embedding.kind === "conversion" && embedding.conversion === "numeric" && embedding.check.kind === "required"
    ? embedding.check.failure : null;
};
