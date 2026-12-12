import type { Result } from "../diag/contract.js";
import type { Origin, TyId } from "../ids/contract.js";
import type { RuleWork } from "../ir-infer/contract.js";
import type { NativeSumInjection, TypePublicationStop } from "../ir-types/contract.js";
import { admitTypePublicationStep, nativeSumPayloadOf, readType, refuseTypeConstruction, viewTypes } from "../ir-types/index.js";
import type { RulesDeps } from "./contract.js";
import { callerDefect } from "./frontier.js";

export function selectNativeSumPayload(deps: RulesDeps, source: TyId, storage: TyId, advertised: TyId | null,
  origin: Origin, work: RuleWork): Result<NativeSumInjection | "unavailable"> | null {
  const prior = admitTypePublicationStep(work.typeWork, 0);
  if (prior !== null) return refuseTypeConstruction(work.typeWork, prior, origin, work.unit);
  const target = readType(deps.types, storage);
  if (target.kind !== "union" && !(target.kind === "optional" && readType(deps.types, target.value).kind === "union")) return null;
  const request = admitTypePublicationStep(work.typeWork, 1, 1);
  if (request !== null) return refuseTypeConstruction(work.typeWork, request, origin, work.unit);
  let stopped: TypePublicationStop | null = null;
  const selected = nativeSumPayloadOf(viewTypes(deps.types), { source, storage, advertised }, deps.selectedNativeFacts, (workCost, retained) => {
    stopped ??= admitTypePublicationStep(work.typeWork, workCost, retained);
    return stopped === null;
  });
  if (selected.kind === "unavailable") return { kind: "ok", diagnostics: [], value: "unavailable" };
  if (selected.kind !== "selected") {
    if (stopped === null) return callerDefect("a native sum payload cut requires the actual owning stop", origin);
    return refuseTypeConstruction(work.typeWork, stopped, origin, work.unit);
  }
  return { kind: "ok", diagnostics: [], value: selected.injection };
}
