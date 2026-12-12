import type { Result } from "../diag/contract.js";
import type { Origin, TyId } from "../ids/contract.js";
import type { OperationDecision, OperatorQualification, RuleWork } from "../ir-infer/contract.js";
import type { NativeSumInjection, TypeEvidence, TypePublicationStop, TypeTerm } from "../ir-types/contract.js";
import { admitTypePublicationStep, internType, isNativeBinaryFloatPrimitive, nativeCarrierHoldingOf, nativeSumAbiFlow, nativeSumPayloadOf, visitNativeSum, readType, refuseTypeConstruction, viewTypes } from "../ir-types/index.js";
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

export function selectSumEquality(deps: RulesDeps, left: TypeEvidence, right: TypeEvidence, negated: boolean,
  qualification: OperatorQualification | null, work: RuleWork): OperationDecision | TypePublicationStop | null {
  const table = viewTypes(deps.types);
  let stopped: TypePublicationStop | null = null;
  const admit = (steps: number, entries: number) => (stopped ??= admitTypePublicationStep(work.typeWork, steps, entries)) === null;
  const present = (type: TyId) => {
    const term = table.terms[type];
    return term?.kind !== "optional" ? term : admit(1, 0) ? table.terms[term.value] : undefined;
  };
  const first = present(left.type);
  const second = present(right.type);
  if (stopped !== null || first === undefined || second === undefined) return stopped;
  const sum = first.kind === "union" ? first : second;
  if (sum.kind !== "union") return null;
  let alternative: TyId | null = null;
  if (first.kind === "union" && second.kind === "union") {
    if (first !== second && nativeSumAbiFlow(table, first, second, admit) !== "identity") return stopped;
  } else {
    const peer = first === sum ? right : left;
    const storage = first === sum ? left.type : right.type;
    if (!admit(1, 1)) return stopped;
    const selected = nativeSumPayloadOf(table, { source: peer.type, storage, advertised: null }, deps.selectedNativeFacts, admit);
    if (selected.kind !== "selected") return stopped;
    alternative = selected.injection.alternative;
  }
  const reference = (term: TypeTerm): boolean => {
    if (term.kind === "array") {
      if (!admit(1, 0)) return false;
      const holdings = deps.selectedNativeFacts.carrierHolding;
      return admit(holdings.length, 0) && nativeCarrierHoldingOf(holdings, "array") === "by-reference";
    }
    if (term.kind !== "declared" && term.kind !== "callable") return false;
    if (term.kind === "declared") {
      if (qualification?.kind !== "sum-equality") return false;
      const byReference = qualification.referenceHolding(term);
      if (typeof byReference !== "boolean") { stopped = byReference; return false; }
      if (!byReference) return false;
    }
    const model = deps.selectedNativeFacts.nativeReferenceEquality;
    return model === "callable-and-nominal" || model === (term.kind === "declared" ? "nominal" : "callable");
  };
  const selected = visitNativeSum(sum, type => table.terms[type], admit, (type, term, category) => {
    if (alternative !== null && type !== alternative) return "continue";
    if ((category === "object" || category === "function") && !reference(term)) return "unavailable";
    if (term.kind === "primitive" && isNativeBinaryFloatPrimitive(term.primitive)
      && !deps.selectedNativeFacts.floatingFormats.some(format => format.carrier === term.primitive)) return "unavailable";
    return "continue";
  });
  if (selected === "resource-stop" || selected === "unavailable" || !admit(1, 4)) return stopped;
  return { kind: "selected", operation: { kind: "native-sum-equality", alternative, negated },
    operands: [left.type, right.type], result: internType(deps.types, { kind: "primitive", primitive: "bool" }), execution: { kind: "pure" } };
}
