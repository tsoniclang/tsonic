import type { Result } from "../diag/contract.js";
import { hostDiagnosticCode } from "../diag/index.js";
import { withSelectedHost } from "../pipeline/index.js";
import type { CompilePreparedTarget } from "./contract.js";

function proceed<Input, Output>(input: Result<Input>, next: (value: Input) => Result<Output>): Result<Output> {
  if (input.kind === "refused") return input;
  const result = next(input.value);
  const prefix = input.diagnostics;
  const first = prefix[0];
  if (first === undefined) return result;
  return result.kind === "refused"
    ? { kind: "refused", diagnostics: [first, ...prefix.slice(1), ...result.diagnostics] }
    : { kind: "ok", value: result.value, diagnostics: [...prefix, ...result.diagnostics] };
}

function mismatch(rendered: string, message: string): Result<never> {
  return { kind: "refused", diagnostics: [{ code: { kind: "host", name: hostDiagnosticCode(rendered), rendered },
    severity: "error", site: { kind: "none" }, source: "orchestration", message,
    arguments: [], related: [], evidence: [], fix: null }] };
}

export const compilePreparedTarget: CompilePreparedTarget = (request, pack) =>
  withSelectedHost(request, () => ({ query: "CompilePreparedTarget", key: request.targetModule }), (selection, analyze) => {
    const options = selection.target.options;
    const owner = request.targetModule;
    if (pack.package !== owner)
      return mismatch("TSONIC_TARGET_PACKAGE_MISMATCH", "The loaded target package is not the selected package.");
    const requested = request.capabilityModules;
    const loaded = pack.capabilityModules;
    if (!Array.isArray(requested) || !Array.isArray(loaded) || requested.length !== selection.capabilityIds.length || loaded.length !== requested.length)
      return mismatch("TSONIC_CAPABILITY_PACKAGE_MISMATCH", "Each selected capability requires its loaded package.");
    for (let position = 0; position < selection.capabilityIds.length; position++) {
      const owner = requested[position];
      if (owner === undefined || loaded[position] !== owner)
        return mismatch("TSONIC_CAPABILITY_PACKAGE_MISMATCH", "The loaded capability package is not the selected package.");
    }
    return pack.withSession(selection, session => proceed(session.supplySource(), supplied =>
      proceed(analyze({ kind: "captured", project: () => request.source, owner, supplied }), program => session.handoff(program, options))));
  });
