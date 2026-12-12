import type { TyId } from "../ids/contract.js";
import type { NativeAbsenceComparisonOf, NativeNumericPeerOf, NativeLiteralAdmission, TypeTable, VisitNativeSum, NativeSumCarrierOf, NativeSumAbiFlow, NativeSumCategory, NativeSumFit, NativeSumPayloadOf } from "./contract.js";
import type { TypeTerm } from "./data.js";
import { isNativeBinaryFloatPrimitive, isNativeIntegerPrimitive } from "./native-facts.js";
import { literalCompatibilityOf } from "./literal-compatibility.js";
import { nativeCallableAbiFlow, optionalValueDomainOf } from "./native-carrier.js";

function categoryOf(term: TypeTerm): NativeSumCategory | null {
  if (term.kind === "string") return "string";
  if (term.kind === "intrinsic" && term.intrinsic === "bigint") return "bigint";
  if (term.kind === "primitive") {
    if (term.primitive === "bool") return "boolean";
    if (isNativeIntegerPrimitive(term.primitive) || isNativeBinaryFloatPrimitive(term.primitive)) return "numeric";
  }
  if (term.kind === "callable" && term.calls.length === 1 && term.constructs.length === 0) return "function";
  return term.kind === "declared" && term.facet === "instance" && term.extent === null
    || term.kind === "shape" && term.calls.length === 0 && term.constructs.length === 0
    || term.kind === "array" || term.kind === "tuple" ? "object" : null;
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
    const category = categoryOf(target);
    if (category === null) return "unavailable";
    if (target.kind === "primitive" && target.primitive === "bool") {
      if (representedBoolean || booleanBase !== null) return "unavailable";
      representedBoolean = true;
    }
    hasReference ||= target.kind !== "primitive" && target.kind !== "intrinsic";
    arms += 1;
    const result = accepts(alternative, target, category);
    if (result !== "continue") return result;
  }
  if (booleanBase !== null) {
    if (!admit(1, 0)) return "resource-stop";
    const base = typeOf(booleanBase);
    if (base === null) return "resource-stop";
    if (base?.kind !== "primitive" || base.primitive !== "bool" || singletonBoolean === null) return "unavailable";
    const alternative = booleanTrue && booleanFalse ? booleanBase : singletonBoolean;
    arms += 1;
    const result = accepts(alternative, base, "boolean");
    if (result !== "continue") return result;
  }
  return arms < 2 ? "unavailable" : hasReference ? "reference-sum" : "primitive-sum";
};

export const nativeSumCarrierOf: NativeSumCarrierOf = (term, typeOf, admit) =>
  visitNativeSum(term, typeOf, admit, () => "continue");

export const nativeNumericPeerOf: NativeNumericPeerOf = (term, typeOf, admit) => {
  let payload = term;
  if (term.kind === "optional") {
    if (!admit(1, 0)) return "resource-stop";
    const present = typeOf(term.value);
    if (present === null) return "resource-stop";
    if (present === undefined) return null;
    if (present.kind !== "union")
      return present.kind === "primitive" && (present.primitive === "float64" || isNativeIntegerPrimitive(present.primitive)) ? term.value : null;
    payload = present;
  }
  let peer: TyId | null = null;
  const result = visitNativeSum(payload, typeOf, admit, (alternative, _target, category) => {
    if (category !== "numeric" && category !== "bigint") return "continue";
    if (peer !== null) return "unavailable";
    peer = alternative;
    return "continue";
  });
  return result === "resource-stop" ? result : result === "unavailable" ? null : peer;
};

function sameCallable(table: TypeTable, source: TyId, target: TyId, admit: NativeLiteralAdmission): boolean | "resource-stop" {
  const equal = nativeCallableAbiFlow(table, source, target, "exact", cost => admit(cost, 0) ? null : { kind: "resource-stop" });
  return typeof equal === "boolean" ? equal : "resource-stop";
}

export const nativeSumAbiFlow: NativeSumAbiFlow = (table, source, destination, admit) => {
  if (!admit(1, 0)) return "resource-stop";
  if (source.kind !== "union" || destination.kind !== "union") return "unavailable";
  if (!admit(0, 1)) return "resource-stop";
  const matched = new Set<TyId>();
  const read = (type: TyId) => table.terms[type];
  let size = 0;
  const input = visitNativeSum(source, read, admit, (original, from) => {
    let selected: TyId | null = null;
    size = 0;
    const output = visitNativeSum(destination, read, admit, (alternative, to) => {
      size++;
      if (original !== alternative) {
        if (from.kind !== "callable" || to.kind !== "callable") return "continue";
        const equal = sameCallable(table, original, alternative, admit);
        if (typeof equal !== "boolean") return "resource-stop";
        if (!equal) return "continue";
      }
      if (selected !== null) return "unavailable";
      selected = alternative;
      return "continue";
    });
    if (output === "unavailable" || output === "resource-stop") return output;
    if (selected === null || matched.has(selected)) return "unavailable";
    if (!admit(1, 1)) return "resource-stop";
    matched.add(selected);
    return "continue";
  });
  if (input === "unavailable" || input === "resource-stop") return input;
  return size === matched.size ? "identity" : "subset";
};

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
  const carrier = visitNativeSum(destination, type => table.terms[type], admit, (alternative, target, category) => {
    if (advertised !== null && advertised !== alternative) return "continue";
    let fit: NativeSumFit;
    if (source === alternative) fit = "identity";
    else if (input.kind === "callable" && target.kind === "callable") {
      const compatible = sameCallable(table, source, alternative, admit);
      if (typeof compatible !== "boolean") return "resource-stop";
      if (!compatible) return "continue";
      fit = "callable";
    } else {
      if (input.kind !== "literal") return "continue";
      const numeric = input.value.kind === "number" || input.value.kind === "bigint";
      if (numeric ? category !== "numeric" && category !== "bigint" : input.base !== alternative) return "continue";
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

export const nativeAbsenceComparisonOf: NativeAbsenceComparisonOf = (left, right, typeOf, qualifiedPresent, admit) => {
  if (left === undefined || right === undefined) return "unavailable";
  const leftIsAbsence = left.kind === "intrinsic" && left.intrinsic === "absence";
  const rightIsAbsence = right.kind === "intrinsic" && right.intrinsic === "absence";
  if (leftIsAbsence && rightIsAbsence) return "native-absence";
  if (!leftIsAbsence && !rightIsAbsence) return "unavailable";
  const optional = leftIsAbsence ? right : left;
  if (qualifiedPresent !== null && optional.kind === "optional" && optional.value === qualifiedPresent) return "native-absence";
  if (optional.kind !== "optional") return "unavailable";
  const payload = typeOf(optional.value);
  if (payload === null) return "resource-stop";
  if (payload.kind === "union") {
    const carrier = nativeSumCarrierOf(payload, typeOf, admit);
    if (carrier === "resource-stop") return carrier;
    if (carrier === "primitive-sum" || carrier === "reference-sum") return "native-absence";
  }
  const domain = optionalValueDomainOf(optional, type => type === optional.value ? payload : typeOf(type), admit);
  return domain.kind === "optional-value" ? "native-absence" : domain.kind === "resource-stop" ? "resource-stop" : "unavailable";
};
