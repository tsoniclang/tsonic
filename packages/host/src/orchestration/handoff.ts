import { analyzeHostProgram } from "../pipeline/index.js";
import type { CompilePreparedTarget } from "./contract.js";

export const compilePreparedTarget: CompilePreparedTarget = (inputs, handoff) => {
  const source = analyzeHostProgram(inputs);
  if (source.kind === "refused") return source;
  const emitted = handoff(source.value, inputs.snapshot.selection.target.options);
  if (source.diagnostics.length === 0) return emitted;
  if (emitted.kind === "refused") {
    const [failure, ...others] = emitted.diagnostics;
    const [first, ...preceding] = source.diagnostics;
    return first === undefined ? emitted : { kind: "refused", diagnostics: [first, ...preceding, failure, ...others] };
  }
  return { kind: "ok", value: emitted.value, diagnostics: [...source.diagnostics, ...emitted.diagnostics] };
};
