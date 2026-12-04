import type { Result } from "../diag/contract.js";
import type { Origin } from "../ids/contract.js";
import type { RuleWork } from "../ir-infer/contract.js";
import type { NativeSumInjection, NativeSumRequest, TypePublicationStop } from "../ir-types/contract.js";
import { admitTypePublicationStep, nativeSumPayloadOf, refuseTypeConstruction, viewTypes } from "../ir-types/index.js";
import type { RulesDeps } from "./contract.js";
import { callerDefect } from "./frontier.js";

export function selectNativeSumPayload(deps: RulesDeps, input: NativeSumRequest, origin: Origin, work: RuleWork): Result<NativeSumInjection | null> {
  let stopped: TypePublicationStop | null = null;
  const selected = nativeSumPayloadOf(viewTypes(deps.types), input, deps.selectedNativeFacts, (workCost, retained) => {
    stopped ??= admitTypePublicationStep(work.typeWork, workCost, retained);
    return stopped === null;
  });
  if (selected.kind === "unavailable") return { kind: "ok", diagnostics: [], value: null };
  if (selected.kind !== "selected") {
    if (stopped === null) return callerDefect("a native sum payload cut requires the actual owning stop", origin);
    return refuseTypeConstruction(work.typeWork, stopped, origin, work.unit);
  }
  return { kind: "ok", diagnostics: [], value: selected.injection };
}
