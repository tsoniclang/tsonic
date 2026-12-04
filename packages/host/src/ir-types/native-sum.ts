import type { TyId } from "../ids/contract.js";
import type { NativeLiteralAdmission, NativeLiteralTypeOf, NativeSumCarrier, NativeSumCarrierOf, NativeSumFit, NativeSumPayloadOf } from "./contract.js";
import type { TypeTerm } from "./data.js";
import { isNativeBinaryFloatPrimitive, isNativeIntegerPrimitive } from "./native-facts.js";
import { literalCompatibilityOf } from "./literal-compatibility.js";

function isNativeSumAlternative(term: TypeTerm): boolean {
  return term.kind === "string" || term.kind === "primitive" && (term.primitive === "bool"
    || isNativeIntegerPrimitive(term.primitive) || isNativeBinaryFloatPrimitive(term.primitive));
}

function inspectAlternatives(term: TypeTerm | undefined, typeOf: NativeLiteralTypeOf,
  admit: NativeLiteralAdmission, accepts: (alternative: TyId, target: TypeTerm) => "continue" | "unavailable" | "resource-stop"): NativeSumCarrier {
  if (term?.kind !== "union" || term.members.length < 2) return "unavailable";
  let hasReference = false;
  for (let position = 0; position < term.members.length; position += 1) {
    if (!admit(2, 0)) return "resource-stop";
    const alternative = term.members[position];
    const target = alternative === undefined ? undefined : typeOf(alternative);
    if (alternative === undefined || target == null || !isNativeSumAlternative(target)) return "unavailable";
    hasReference ||= target.kind === "string";
    const result = accepts(alternative, target);
    if (result !== "continue") return result;
  }
  return hasReference ? "reference-sum" : "primitive-sum";
}

export const nativeSumCarrierOf: NativeSumCarrierOf = (term, typeOf, admit) =>
  inspectAlternatives(term, typeOf, admit, () => "continue");

export const nativeSumPayloadOf: NativeSumPayloadOf = (table, request, facts, admit) => {
  if (!admit(1, 0)) return { kind: "resource-stop" };
  if (facts.nonOptionalSumConstruction !== "native-value") return { kind: "unavailable" };
  if (!admit(3, 0)) return { kind: "resource-stop" };
  const { source, storage, advertised } = request;
  const destination = table.terms[storage];
  if (destination?.kind !== "union" || source === storage) return { kind: "unavailable" };
  const input = table.terms[source];
  if (input === undefined || input.kind === "open" || input.kind === "error") return { kind: "unavailable" };
  let selected: TyId | null = null;
  let selectedFit: NativeSumFit | null = null;
  const carrier = inspectAlternatives(destination, type => table.terms[type], admit, (alternative, target) => {
    if (advertised !== null && advertised !== alternative) return "continue";
    let fit: NativeSumFit;
    if (source === alternative) fit = "identity";
    else {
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
