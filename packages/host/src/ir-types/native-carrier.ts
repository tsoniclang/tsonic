import type { DefId, TyId } from "../ids/contract.js";
import type { LiteralCompatibilityReader, LiteralTypeValuesEqual, NativeAbsenceComparisonOf, NativeCarrierOf, OptionalValueDomainOf,
  VerifyDirectNativeSignature } from "./contract.js";
import type { CategoryEvidence, LiteralTypeValue, Signature, SignatureParameter, TypeTable, TypeTerm } from "./data.js";
import { isNativeIntegerPrimitive } from "./native-facts.js";

function sameSignatureSite(left: Signature["owner"], right: Signature["owner"]): boolean {
  if (left === null || right === null || left.value.node !== right.value.node) return false;
  if (left.kind === "item") return right.kind === "item" && left.value.owner === right.value.owner;
  return right.kind === "body" && left.value.body === right.value.body;
}

function sameFormal(left: SignatureParameter, right: SignatureParameter): boolean {
  return left.declaration === right.declaration && left.kind === right.kind && left.passing === right.passing
    && left.acceptsOmission === right.acceptsOmission && left.initializer === right.initializer;
}

export const verifyDirectNativeSignature: VerifyDirectNativeSignature = (table, original, checked, selected, bindings, admit) => {
  const setup = admit(1, 0);
  if (setup !== null) return setup;
  if (original.declaration === null || original.declaration !== checked.declaration || original.declaration !== selected.declaration
    || !sameSignatureSite(original.owner, checked.owner) || !sameSignatureSite(original.owner, selected.owner)
    || original.kind !== checked.kind || original.kind !== selected.kind || original.receiver !== null || checked.receiver !== null || selected.receiver !== null
    || original.composition !== null || checked.composition !== null || selected.composition !== null
    || checked.parameters.length !== original.parameters.length || selected.parameters.length !== original.parameters.length
    || checked.typeParameters.length !== 0 || selected.typeParameters.length !== 0
    || bindings.classBindings.length !== 0 || bindings.selfBindings.length !== 0 || bindings.capturedBindings.length !== 0
    || bindings.methodBindings.length !== original.typeParameters.length) return false;
  const reserve = admit(1, 1);
  if (reserve !== null) return reserve;
  const actual = new Map<DefId, TyId>();
  for (let position = 0; position < bindings.methodBindings.length; position += 1) {
    const row = admit(1, 0);
    if (row !== null) return row;
    const binder = original.typeParameters[position];
    const binding = bindings.methodBindings[position];
    if (binder === undefined || binding?.kind !== "bound" || binding.parameter !== binder.declaration) return false;
    const retain = admit(1 + binding.parameter.length, 1);
    if (retain !== null) return retain;
    if (actual.has(binding.parameter)) return false;
    actual.set(binding.parameter, binding.type);
  }
  const slot = (authored: TyId, erased: TyId, native: TyId, role: "formal" | "rest" | "operand"): boolean | NonNullable<ReturnType<typeof admit>> => {
    const read = admit(1, 0);
    if (read !== null) return read;
    const term = table.terms[authored];
    if (term === undefined) return false;
    if (role === "rest" && term.kind === "array" && (authored !== native || erased !== native)) {
      const pair = admit(2, 0);
      if (pair !== null) return pair;
      const checkedArray = table.terms[erased];
      const nativeArray = table.terms[native];
      if (checkedArray?.kind !== "array" || nativeArray?.kind !== "array"
        || checkedArray.readonly !== term.readonly || nativeArray.readonly !== term.readonly) return false;
      const elements = admit(3, 0);
      return elements ?? slot(term.element, checkedArray.element, nativeArray.element, "operand");
    }
    if (role !== "operand" && term.kind === "declared" && (authored !== native || erased !== native)) {
      const pair = admit(2, 0);
      if (pair !== null) return pair;
      const checkedApplication = table.terms[erased];
      const nativeApplication = table.terms[native];
      if (term.facet !== "instance" || term.extent !== null
        || checkedApplication?.kind !== "declared" || checkedApplication.facet !== term.facet || checkedApplication.extent !== null
        || nativeApplication?.kind !== "declared" || nativeApplication.facet !== term.facet || nativeApplication.extent !== null)
        return false;
      const identities = admit(term.definition.length * 2 + checkedApplication.definition.length + nativeApplication.definition.length, 0);
      if (identities !== null) return identities;
      if (term.definition !== checkedApplication.definition || term.definition !== nativeApplication.definition
        || checkedApplication.arguments.length !== term.arguments.length || nativeApplication.arguments.length !== term.arguments.length)
        return false;
      for (let position = 0; position < term.arguments.length; position += 1) {
        const reached = admit(3, 0);
        if (reached !== null) return reached;
        const source = term.arguments[position];
        const checker = checkedApplication.arguments[position];
        const selected = nativeApplication.arguments[position];
        if (source === undefined || checker === undefined || selected === undefined) return false;
        const agreement = slot(source, checker, selected, "operand");
        if (agreement !== true) return agreement;
      }
      return true;
    }
    const key = term.kind === "param" ? admit(term.parameter.length, 0) : null;
    if (key !== null) return key;
    const expected = term.kind === "param" ? actual.get(term.parameter) : authored;
    if (expected !== native) return false;
    if (erased === native) return true;
    const carriers = admit(2, 0);
    if (carriers !== null) return carriers;
    const checkedType = table.terms[erased];
    const selectedType = table.terms[native];
    return checkedType?.kind === "primitive" && checkedType.primitive === "float64"
      && selectedType?.kind === "primitive" && isNativeIntegerPrimitive(selectedType.primitive);
  };
  for (let position = 0; position < original.parameters.length; position += 1) {
    const step = admit(3, 0);
    if (step !== null) return step;
    const source = original.parameters[position];
    const erased = checked.parameters[position];
    const native = selected.parameters[position];
    if (source === undefined || erased === undefined || native === undefined || !sameFormal(source, erased) || !sameFormal(source, native))
      return false;
    const agreement = slot(source.type, erased.type, native.type, source.kind === "rest" && source.passing === "by-value"
      && position === original.parameters.length - 1 ? "rest" : "formal");
    if (agreement !== true) return agreement;
  }
  const result = admit(3, 0);
  return result ?? slot(original.result, checked.result, selected.result, "formal");
};

type BaseResult =
  | { readonly kind: "type"; readonly type: TyId; readonly term: Exclude<TypeTerm, { readonly kind: "literal" }> }
  | { readonly kind: "malformed-type"; readonly type: TyId; readonly reason: "domain" | "row" }
  | { readonly kind: "resource-stop" };
type LiteralCheck = { readonly value: LiteralTypeValue; readonly admit: LiteralCompatibilityReader["admit"] };

export const literalTypeValuesEqual: LiteralTypeValuesEqual = (left, right) => {
  switch (left.kind) {
    case "absence": return right.kind === "absence";
    case "boolean": return right.kind === "boolean" && left.value === right.value;
    case "string": return right.kind === "string" && left.value === right.value;
    case "unique-symbol": return right.kind === "unique-symbol" && left.declaration === right.declaration;
    case "bigint": return right.kind === "bigint" && left.value === right.value;
    case "number": return right.kind === "number" && left.value.numerator === right.value.numerator
      && left.value.denominator === right.value.denominator && left.value.negativeZero === right.value.negativeZero;
  }
};

export function readLiteralBase(table: TypeTable, type: TyId, typeOf: LiteralCompatibilityReader["typeOf"], check: null): BaseResult;
export function readLiteralBase(table: TypeTable, type: TyId, typeOf: LiteralCompatibilityReader["typeOf"], check: LiteralCheck): BaseResult | { readonly kind: "incompatible" };
export function readLiteralBase(table: TypeTable, type: TyId, typeOf: LiteralCompatibilityReader["typeOf"],
  check: LiteralCheck | null): BaseResult | { readonly kind: "incompatible" } {
  let selected = type;
  let remaining = table.terms.length;
  for (;;) {
    if (!Number.isSafeInteger(selected) || selected < 0 || Object.is(selected, -0) || selected >= table.terms.length)
      return { kind: "malformed-type", type: selected, reason: "domain" };
    if (remaining === 0) throw new TypeError("A native carrier literal-base relation must be acyclic");
    const term = typeOf(selected);
    if (term === null) return { kind: "resource-stop" };
    if (term === undefined) return { kind: "malformed-type", type: selected, reason: "row" };
    remaining -= 1;
    if (term.kind !== "literal") return { kind: "type", type: selected, term };
    if (check !== null) {
      const actual = check.value;
      const expected = term.value;
      const work = actual.kind === "string" ? actual.value.length : actual.kind === "unique-symbol" ? actual.declaration.length : 1;
      const other = expected.kind === "string" ? expected.value.length : expected.kind === "unique-symbol" ? expected.declaration.length : 1;
      if (!check.admit(1 + work + other, 0)) return { kind: "resource-stop" };
      if (!literalTypeValuesEqual(actual, expected)) return { kind: "incompatible" };
    }
    selected = term.base;
  }
}

export const nativeCarrierOf: NativeCarrierOf = (table, type, typeOf) => {
  const result = readLiteralBase(table, type, typeOf, null);
  switch (result.kind) {
    case "type": return result.term.kind === "primitive"
      ? { kind: "primitive", type: result.type, primitive: result.term.primitive }
      : { kind: "needs-selected-association", type: result.type };
    case "resource-stop": return result;
    case "malformed-type": throw new TypeError(result.reason === "domain"
      ? "A native carrier requires its actual ready type domain" : "A native carrier requires a complete ready type row");
  }
};

const booleanOrAbsence: CategoryEvidence = { kind: "choice",
  alternatives: [{ kind: "known", category: "boolean" }, { kind: "known", category: "absence" }] };
const numberOrAbsence: CategoryEvidence = { kind: "choice",
  alternatives: [{ kind: "known", category: "number" }, { kind: "known", category: "absence" }] };
const stringOrAbsence: CategoryEvidence = { kind: "choice",
  alternatives: [{ kind: "known", category: "string" }, { kind: "known", category: "absence" }] };

export const optionalValueDomainOf: OptionalValueDomainOf = (term, typeOf) => {
  if (term.kind !== "optional") return { kind: "not-optional-value" };
  const payload = typeOf(term.value);
  if (payload === null) return { kind: "resource-stop" };
  if (payload.kind === "string")
    return { kind: "optional-value", payload: "string", present: term.value, category: stringOrAbsence };
  if (payload.kind === "primitive" && payload.primitive === "bool")
    return { kind: "optional-value", payload: "boolean", present: term.value, category: booleanOrAbsence };
  if (payload.kind === "primitive" && (payload.primitive === "float64" || isNativeIntegerPrimitive(payload.primitive)))
    return { kind: "optional-value", payload: payload.primitive, present: term.value, category: numberOrAbsence };
  if (payload.kind !== "union" || payload.members.length !== 2) return { kind: "not-optional-value" };
  const [first, second] = payload.members;
  if (first === undefined || second === undefined) return { kind: "not-optional-value" };
  const left = typeOf(first);
  if (left === null) return { kind: "resource-stop" };
  if (left.kind !== "literal" || left.value.kind !== "boolean") return { kind: "not-optional-value" };
  const right = typeOf(second);
  if (right === null) return { kind: "resource-stop" };
  if (right.kind !== "literal" || right.value.kind !== "boolean" || right.base !== left.base
    || right.value.value === left.value.value) return { kind: "not-optional-value" };
  const base = typeOf(left.base);
  if (base === null) return { kind: "resource-stop" };
  return base.kind === "primitive" && base.primitive === "bool"
    ? { kind: "optional-value", payload: "boolean", present: left.base, category: booleanOrAbsence }
    : { kind: "not-optional-value" };
};

export const nativeAbsenceComparisonOf: NativeAbsenceComparisonOf = (left, right, typeOf, qualifiedPresent) => {
  if (left === undefined || right === undefined) return "unavailable";
  const leftIsAbsence = left.kind === "intrinsic" && left.intrinsic === "absence";
  const rightIsAbsence = right.kind === "intrinsic" && right.intrinsic === "absence";
  if (leftIsAbsence && rightIsAbsence) return "native-absence";
  if (!leftIsAbsence && !rightIsAbsence) return "unavailable";
  const optional = leftIsAbsence ? right : left;
  if (qualifiedPresent !== null && optional.kind === "optional" && optional.value === qualifiedPresent) return "native-absence";
  const domain = optionalValueDomainOf(optional, typeOf);
  return domain.kind === "optional-value" ? "native-absence" : domain.kind === "resource-stop" ? "resource-stop" : "unavailable";
};
