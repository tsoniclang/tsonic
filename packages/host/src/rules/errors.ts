import type { Cause, ErrorValue, Result } from "../diag/contract.js";
import { diagnosticIdentityKey, hostDiagnosticCode, unitPositionData } from "../diag/index.js";
import type { Origin } from "../ids/contract.js";
import { encodeKey } from "../ids/index.js";
import type { InferenceValue } from "../ir-infer/contract.js";
import { readType } from "../ir-types/index.js";
import type { RulesDeps } from "./contract.js";
import { callerDefect } from "./frontier.js";

export function storageRefusal(origin: Origin, reason: "carrier-conflict" | "inexact-literal"): Result<never> {
  const code = hostDiagnosticCode(reason === "carrier-conflict" ? "TSONIC_NATIVE_STORAGE_CARRIER_CONFLICT" : "TSONIC_NATIVE_STORAGE_LITERAL_INEXACT");
  const message = reason === "carrier-conflict" ? "The compound writes require different native carriers for this storage."
    : "The authored literal does not fit its required native carrier.";
  return { kind: "refused", diagnostics: [{ code: { kind: "host", name: code, rendered: code }, severity: "error",
    site: { kind: "source", origin }, source: "rules", evidence: [], message, arguments: [], related: [], fix: null }] };
}

export function mergeErrors(values: readonly InferenceValue[]): ErrorValue | null {
  const errors: ErrorValue[] = [];
  const seen = new Set<ErrorValue>();
  for (const value of values) if (value.error !== null && !seen.has(value.error)) {
    seen.add(value.error);
    errors.push(value.error);
  }
  if (errors.length === 0) return null;
  if (errors.length === 1) {
    const error = errors[0];
    if (error === undefined) return callerDefect("the actual single error is missing", null);
    return error;
  }
  const causes: Cause[] = [];
  const identities = new Set<string>();
  for (const error of errors) for (const cause of error.causes) {
    const identity = cause.kind === "diagnostic" ? encodeKey(["diagnostic", diagnosticIdentityKey(cause.diagnostic)])
      : encodeKey(["unit", cause.unit.request.query, cause.unit.request.key, unitPositionData(cause.unit.position)]);
    if (!identities.has(identity)) {
      identities.add(identity);
      causes.push(cause);
    }
  }
  const [first, ...rest] = causes;
  if (first === undefined) return callerDefect("an inference error needs at least one actual original cause", null);
  return { kind: "error", causes: [first, ...rest] };
}

export function validateValue(deps: RulesDeps, value: InferenceValue): void {
  if ((readType(deps.types, value.value.type).kind === "error") !== (value.error !== null))
    callerDefect("an inference error type and its actual provenance must be present together", null);
  if (value.error !== null && value.error.causes.length === 0)
    callerDefect("an inference error has no original cause", null);
}
