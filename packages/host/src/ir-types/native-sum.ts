import type { TyId } from "../ids/contract.js";
import type { VisitNativeSum, NativeSumCarrierOf, NativeSumFit, NativeSumPayloadOf } from "./contract.js";
import type { TypeTerm } from "./data.js";
import { isNativeBinaryFloatPrimitive, isNativeIntegerPrimitive } from "./native-facts.js";
import { literalCompatibilityOf } from "./literal-compatibility.js";
import { nativeCallableAbiFlow } from "./native-carrier.js";

function isNativeSumAlternative(term: TypeTerm): boolean {
  return term.kind === "string" || term.kind === "intrinsic" && term.intrinsic === "bigint"
    || term.kind === "declared" && term.facet === "instance" && term.extent === null
    || term.kind === "shape" && term.calls.length === 0 && term.constructs.length === 0
    || term.kind === "array" || term.kind === "tuple"
    || term.kind === "callable" && term.calls.length === 1 && term.constructs.length === 0
    || term.kind === "primitive" && (term.primitive === "bool"
    || isNativeIntegerPrimitive(term.primitive) || isNativeBinaryFloatPrimitive(term.primitive));
}

export const visitNativeSum: VisitNativeSum = (term, typeOf, admit, accepts) => {
  if (term?.kind !== "union" || term.members.length < 2) return "unavailable";
  let hasReference = false;
  let booleanBase: TyId | null = null;
  let booleanTrue = false;
  let booleanFalse = false;
  let singletonBoolean: TyId | null = null;
  let representedBoolean = false;
  let arms = 0;
  for (let position = 0; position < term.members.length; position += 1) {
    if (!admit(2, 0)) return "resource-stop";
    const alternative = term.members[position];
    const target = alternative === undefined ? undefined : typeOf(alternative);
    if (target === null) return "resource-stop";
    if (alternative === undefined || target === undefined) return "unavailable";
    if (target.kind === "literal" && target.value.kind === "boolean") {
      if (!admit(1, 0)) return "resource-stop";
      if (representedBoolean || booleanBase !== null && booleanBase !== target.base) return "unavailable";
      booleanBase = target.base;
      singletonBoolean = alternative;
      if (target.value.value) {
        if (booleanTrue) return "unavailable";
        booleanTrue = true;
      } else {
        if (booleanFalse) return "unavailable";
        booleanFalse = true;
      }
      continue;
    }
    if (!isNativeSumAlternative(target)) return "unavailable";
    if (target.kind === "primitive" && target.primitive === "bool") {
      if (representedBoolean || booleanBase !== null) return "unavailable";
      representedBoolean = true;
    }
    hasReference ||= target.kind !== "primitive" && target.kind !== "intrinsic";
    arms += 1;
    const result = accepts(alternative, target);
    if (result !== "continue") return result;
  }
  if (booleanBase !== null) {
    if (!admit(1, 0)) return "resource-stop";
    const base = typeOf(booleanBase);
    if (base === null) return "resource-stop";
    if (base?.kind !== "primitive" || base.primitive !== "bool" || singletonBoolean === null) return "unavailable";
    const alternative = booleanTrue && booleanFalse ? booleanBase : singletonBoolean;
    arms += 1;
    const result = accepts(alternative, base);
    if (result !== "continue") return result;
  }
  return arms < 2 ? "unavailable" : hasReference ? "reference-sum" : "primitive-sum";
};

export const nativeSumCarrierOf: NativeSumCarrierOf = (term, typeOf, admit) =>
  visitNativeSum(term, typeOf, admit, () => "continue");

export const nativeSumPayloadOf: NativeSumPayloadOf = (table, request, facts, admit) => {
  if (!admit(3, 0)) return { kind: "resource-stop" };
  const { source, storage, advertised } = request;
  let destination = table.terms[storage];
  if (destination?.kind === "optional") {
    if (!admit(1, 0)) return { kind: "resource-stop" };
    destination = table.terms[destination.value];
  }
  if (destination?.kind !== "union" || source === storage) return { kind: "unavailable" };
  const input = table.terms[source];
  if (input === undefined || input.kind === "open" || input.kind === "error") return { kind: "unavailable" };
  let selected: TyId | null = null;
  let selectedFit: NativeSumFit | null = null;
  const carrier = visitNativeSum(destination, type => table.terms[type], admit, (alternative, target) => {
    if (advertised !== null && advertised !== alternative) return "continue";
    let fit: NativeSumFit;
    if (source === alternative) fit = "identity";
    else if (input.kind === "callable" && target.kind === "callable") {
      const compatible = nativeCallableAbiFlow(table, source, alternative, "exact", cost => admit(cost, 0) ? null : request);
      if (typeof compatible !== "boolean") return "resource-stop";
      if (!compatible) return "continue";
      fit = "callable";
    } else {
      if (input.kind !== "literal" || input.value.kind !== "number" && input.value.kind !== "bigint" && input.base !== alternative)
        return "continue";
      const result = literalCompatibilityOf(table, alternative, input.value, facts, {
        numericRepresentation: "literal-operand", typeOf: type => type === alternative ? target : table.terms[type], admit,
      });
      if (result.kind === "resource-stop") return "resource-stop";
      if (result.kind === "needs-selected-evidence" || result.kind === "malformed-type") return "unavailable";
      if (result.kind !== "compatible") return "continue";
      fit = "literal-fit";
    }
    if (selected !== null) return "unavailable";
    selected = alternative;
    selectedFit = fit;
    return "continue";
  });
  if (carrier === "unavailable" || carrier === "resource-stop") return { kind: carrier };
  if (selected === null || selectedFit === null) return { kind: "unavailable" };
  if (!admit(1, 2)) return { kind: "resource-stop" };
  return { kind: "selected", injection: { from: source, to: storage, alternative: selected, fit: selectedFit } };
};
