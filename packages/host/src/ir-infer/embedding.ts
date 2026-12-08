import type { CheckRequirement, IntegerArgumentFit, IntegerArgumentFitOf, IntegerEmbeddingMatches, IsIntegerArgumentFit, ScalarEmbeddingOf } from "./contract.js";

export const isIntegerArgumentFit: IsIntegerArgumentFit = (fit): fit is IntegerArgumentFit =>
  fit === "integer-widen" || fit === "integer-check-abort" || fit === "integer-check-unwind";

export const integerArgumentFitOf: IntegerArgumentFitOf = flow => {
  if (flow.kind === "checked") return flow.failure === "abort" ? "integer-check-abort" : "integer-check-unwind";
  return flow.kind === "fits" ? "integer-widen" : flow.kind === "lossy" ? "lossy-numeric" : null;
};

export const integerEmbeddingMatches: IntegerEmbeddingMatches = (flow, check) => flow.kind === "fits" ? check.kind === "none"
  : flow.kind === "checked" && check.kind === "required" && flow.failure === check.failure;

export const scalarEmbeddingOf: ScalarEmbeddingOf = (fit, absence) => {
  const conversion = isIntegerArgumentFit(fit) ? "numeric" : fit;
  const check: CheckRequirement = fit === "integer-check-abort" || fit === "integer-check-unwind"
    ? { kind: "required", failure: fit === "integer-check-abort" ? "abort" : "unwind" } : { kind: "none" };
  return conversion === "absence" ? { kind: "conversion", conversion, transport: absence, check }
    : { kind: "conversion", conversion, check };
};
