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

export const compilePreparedTarget: CompilePreparedTarget = (request, pack) =>
  withSelectedHost(request, () => ({ query: "CompilePreparedTarget", key: request.targetModule }), (selection, analyze) => {
    const options = selection.target.options;
    if (pack.package !== request.targetModule) {
      const rendered = "TSONIC_TARGET_PACKAGE_MISMATCH";
      return { kind: "refused", diagnostics: [{ code: { kind: "host", name: hostDiagnosticCode(rendered), rendered },
        severity: "error", site: { kind: "none" }, source: "orchestration", message: "The loaded target package is not the selected package.",
        arguments: [], related: [], evidence: [], fix: null }] };
    }
    return pack.withSession(selection, session => proceed(session.prepareSource(), prepared =>
      proceed(analyze(prepared), program => session.handoff(program, options))));
  });
