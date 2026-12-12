import type { Result } from "../diag/contract.js";
import type { NodeRef, Origin, TyId } from "../ids/contract.js";
import type { OperationDecision, OperatorQualification, RuleWork } from "../ir-infer/contract.js";
import type { NativeSumInjection, TypeEvidence, TypePublicationStop, TypeTerm } from "../ir-types/contract.js";
import { admitTypePublicationStep, internType, isNativeBinaryFloatPrimitive, nativeCarrierHoldingOf, nativeSumAbiFlow, nativeSumPayloadOf, visitNativeSum, readType, refuseTypeConstruction, viewTypes } from "../ir-types/index.js";
import type { RulesDeps } from "./contract.js";
import { at, callerDefect, notDecidedYet } from "./frontier.js";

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

export function selectReferenceOrSumEquality(deps: RulesDeps, left: TypeEvidence, right: TypeEvidence, negated: boolean,
  occurrence: NodeRef, origin: Origin | null,
  qualification: OperatorQualification | null, work: RuleWork): OperationDecision | TypePublicationStop | null {
  const table = viewTypes(deps.types);
  let stopped: TypePublicationStop | null = null;
  const admit = (steps: number, entries: number) => (stopped ??= admitTypePublicationStep(work.typeWork, steps, entries)) === null;
  const present = (type: TyId) => {
    const term = table.terms[type];
    return term?.kind !== "optional" ? term : admit(1, 0) ? table.terms[term.value] : undefined;
  };
  const first = present(left.type);
  if (stopped !== null || first === undefined) return stopped;
  const second = present(right.type);
  if (stopped !== null || second === undefined) return stopped;
  const nominalReference = (term: TypeTerm): boolean => {
    if (term.kind !== "declared" || term.facet !== "instance" || term.extent !== null || qualification?.kind !== "reference-holding")
      return false;
    const holding = qualification.referenceHolding(term);
    if (typeof holding === "boolean") return holding;
    stopped = holding;
    return false;
  };
  const identity = (family: "nominal" | "callable") => {
    const model = deps.selectedNativeFacts.nativeReferenceEquality;
    return model === "callable-and-nominal" || model === family;
  };
  const sum = first.kind === "union" ? first : second;
  if (sum.kind !== "union") {
    const optional = first.kind === "intrinsic" && first.intrinsic === "absence" && table.terms[right.type]?.kind === "optional" ? second
      : second.kind === "intrinsic" && second.intrinsic === "absence" && table.terms[left.type]?.kind === "optional" ? first : null;
    if (optional !== null) {
      if (!nominalReference(optional)) return stopped;
      return { kind: "selected", operation: { kind: "absence-test", negated },
        operands: [left.type, right.type], result: internType(deps.types, { kind: "primitive", primitive: "bool" }), execution: { kind: "pure" } };
    }
    const family = first.kind === "callable" && second.kind === "callable" ? "callable"
      : nominalReference(first) && (first === second || nominalReference(second)) ? "nominal" : null;
    if (family === null || !admit(1, 0)) return stopped;
    if (!identity(family)) return notDecidedYet(`the selected native ${family} equality law at ${at(occurrence)}`, origin);
    return { kind: "selected", operation: { kind: "reference-identity", negated },
      operands: [left.type, right.type], result: internType(deps.types, { kind: "primitive", primitive: "bool" }), execution: { kind: "pure" } };
  }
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
    return term.kind === "callable" ? identity("callable") : nominalReference(term) && identity("nominal");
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
