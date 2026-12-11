import { encodeKey } from "../ids/index.js";
import type { KeyData } from "../ids/contract.js";
import type { Violation } from "../diag/contract.js";
import type { IsNativeBinaryFloatPrimitive, IsNativeIntegerPrimitive, IsNativeSignedIntegerPrimitive, NativeArrayExtentOf, NativeCarrierHoldingOf,
  NativeFloatingArithmeticOf, NativeFloatingFormatSelection, NativeFloatingGeometryOf, NativeFloatingOperandsOf, NativeFloatingWidth,
  NativeIntegerFloatingFit, NativeIntegerFloatingFitOf, NativeIntegerFloatingFlowOf, NativeIntegerFlowOf, NativeIntegerGeometryOf, NativeIntegerGeometryResult,
  NativeLiteralAdmission, NativeMixedIntegerComparisonOf,
  SelectedLiteralGeometryFacts } from "./contract.js";
import type { NativeBinaryFloatPrimitive, NativeIntegerPrimitive, NativeSignedIntegerPrimitive, NativePrimitive } from "./data.js";
import type { CheckFailure, NativeArithmeticCarrier, NativeConversionResult, NativeFactsRule, NativeFactsSite,
  NativeFloatingArithmeticLaw, NativeFloatingFormat, NativeRounding, PlatformDeclaration, SelectedNativeFacts } from "./native-facts-data.js";

function declarationData(value: PlatformDeclaration): KeyData {
  return [value.providerId, value.providerVersion, value.providerModuleId, value.moduleSpecifier, value.exportId];
}

export function platformDeclarationKey(value: PlatformDeclaration): string { return encodeKey(declarationData(value)); }

export function isNativePrimitive(value: unknown): value is NativePrimitive {
  switch (value) {
    case "bool": case "char": case "int8": case "uint8": case "int16": case "uint16": case "int32": case "uint32":
    case "int64": case "uint64": case "int128": case "uint128": case "native-int": case "native-uint":
    case "float16": case "float32": case "float64": case "decimal": return true;
    default: return false;
  }
}

export const isNativeSignedIntegerPrimitive: IsNativeSignedIntegerPrimitive = (value): value is NativeSignedIntegerPrimitive => {
  switch (value) {
    case "int8": case "int16": case "int32": case "int64": case "int128": case "native-int": return true;
    default: return false;
  }
};
export const isNativeIntegerPrimitive: IsNativeIntegerPrimitive = (value): value is NativeIntegerPrimitive => {
  switch (value) {
    case "uint8": case "uint16": case "uint32": case "uint64": case "uint128": case "native-uint": return true;
    case "boolean": case "string": return false;
    default: return isNativeSignedIntegerPrimitive(value);
  }
};
export const isNativeBinaryFloatPrimitive: IsNativeBinaryFloatPrimitive = (value): value is NativeBinaryFloatPrimitive =>
  value === "float16" || value === "float32" || value === "float64";

type IntegerWidth =
  | { readonly kind: "width"; readonly bits: number; readonly signed: boolean; readonly exact: boolean }
  | { readonly kind: "not-integer" }
  | { readonly kind: "missing-native-width"; readonly carrier: "native-int" | "native-uint" }
  | { readonly kind: "resource-stop" };

type IntegerWidthUse = "exact" | "admitted-minimum";

function positiveWidth(bits: unknown): bits is number {
  return typeof bits === "number" && Number.isSafeInteger(bits) && bits > 0;
}

function integerWidthOf(primitive: NativePrimitive, facts: Pick<SelectedLiteralGeometryFacts, "nativeIntegerWidths">,
  use: IntegerWidthUse, admit: NativeLiteralAdmission): IntegerWidth {
  if (!admit(1, 0)) return { kind: "resource-stop" };
  let bits: number;
  let signed: boolean;
  let exact = true;
  switch (primitive) {
    case "int8": bits = 8; signed = true; break;
    case "int16": bits = 16; signed = true; break;
    case "int32": bits = 32; signed = true; break;
    case "int64": bits = 64; signed = true; break;
    case "int128": bits = 128; signed = true; break;
    case "uint8": bits = 8; signed = false; break;
    case "uint16": bits = 16; signed = false; break;
    case "uint32": bits = 32; signed = false; break;
    case "uint64": bits = 64; signed = false; break;
    case "uint128": bits = 128; signed = false; break;
    case "native-int":
    case "native-uint": {
      let width: number | null = null;
      for (let index = 0; index < facts.nativeIntegerWidths.length; index += 1) {
        if (!admit(1, 0)) return { kind: "resource-stop" };
        const row = facts.nativeIntegerWidths[index];
        if (row === undefined) throw new TypeError("A selected native integer width requires its actual ready row");
        if (row.carrier !== primitive) continue;
        const actual = row.bits;
        if (typeof actual === "number") width = actual;
        else {
          if (actual === null || typeof actual !== "object" || Array.isArray(actual))
            throw new TypeError("A selected native integer width requires an exact count or a portable bound");
          if (use === "exact") return { kind: "missing-native-width", carrier: primitive };
          if (!admit(1, 0)) return { kind: "resource-stop" };
          width = actual.minimum;
          exact = false;
        }
        if (!positiveWidth(width))
          throw new TypeError("A selected native integer width is an actual positive safe count");
        break;
      }
      if (width === null) return { kind: "missing-native-width", carrier: primitive };
      bits = width; signed = primitive === "native-int";
      break;
    }
    case "bool": case "char": case "float16": case "float32": case "float64": case "decimal":
      return { kind: "not-integer" };
    default: throw new TypeError("An integer geometry selection requires an actual native primitive");
  }
  return { kind: "width", bits, signed, exact };
}

export const nativeIntegerFlowOf: NativeIntegerFlowOf = (from, to, facts, admit) => {
  if (from?.kind !== "primitive" || to?.kind !== "primitive") return { kind: "unavailable" };
  const source = from.primitive;
  const target = to.primitive;
  if (source === target || !isNativeIntegerPrimitive(source) || !isNativeIntegerPrimitive(target)) return { kind: "unavailable" };
  let stopped: ReturnType<typeof admit> = null;
  const widthRoom = (work: number) => (stopped = admit(work)) === null;
  const origin = integerWidthOf(source, facts, "admitted-minimum", widthRoom);
  if (stopped !== null) return { kind: "resource-stop", stop: stopped };
  if (origin.kind !== "width") return { kind: "unavailable" };
  const destination = integerWidthOf(target, facts, "admitted-minimum", widthRoom);
  if (stopped !== null) return { kind: "resource-stop", stop: stopped };
  if (destination.kind !== "width") return { kind: "unavailable" };
  const losesNegativeValues = origin.signed && !destination.signed;
  if (origin.exact && !losesNegativeValues
    && origin.bits - Number(origin.signed) <= destination.bits - Number(destination.signed)) return { kind: "fits" };
  if (!origin.exact || !destination.exact) return losesNegativeValues ? { kind: "lossy" } : { kind: "unavailable" };
  const header = admit(1);
  if (header !== null) return { kind: "resource-stop", stop: header };
  const rows = facts.conversions;
  for (let index = 0; index < rows.length; index += 1) {
    const read = admit(1);
    if (read !== null) return { kind: "resource-stop", stop: read };
    const row = rows[index];
    if (row === undefined) throw new TypeError("A selected native conversion requires its actual ready row");
    if (row.from !== source || row.to !== target) continue;
    const law = admit(1);
    if (law !== null) return { kind: "resource-stop", stop: law };
    const range = row.outOfRange;
    return range.kind === "fail" ? { kind: "checked", failure: range.failure } : { kind: "lossy" };
  }
  return { kind: "lossy" };
};

export const nativeMixedIntegerComparisonOf: NativeMixedIntegerComparisonOf = (left, right, facts, admit) => {
  if (left.kind !== "primitive" || right.kind !== "primitive" || left.primitive === right.primitive
    || !isNativeIntegerPrimitive(left.primitive) || !isNativeIntegerPrimitive(right.primitive)) return { kind: "unavailable" };
  const first = integerWidthOf(left.primitive, facts, "exact", admit);
  if (first.kind === "resource-stop") return first;
  if (first.kind !== "width") return { kind: "unavailable" };
  const second = integerWidthOf(right.primitive, facts, "exact", admit);
  if (second.kind === "resource-stop") return second;
  return second.kind === "width" ? { kind: "selected", left: left.primitive, right: right.primitive } : { kind: "unavailable" };
};

function integerGeometryOf(primitive: NativePrimitive, facts: SelectedLiteralGeometryFacts, use: IntegerWidthUse,
  admit: NativeLiteralAdmission): NativeIntegerGeometryResult {
  const shape = integerWidthOf(primitive, facts, use, admit);
  if (shape.kind !== "width") return shape;
  const { bits, signed } = shape;
  if (!admit(bits, bits)) return { kind: "resource-stop" };
  const high = 1n << BigInt(bits - 1);
  if (!admit(bits, bits)) return { kind: "resource-stop" };
  const lower = high - 1n;
  if (!admit(bits, bits)) return { kind: "resource-stop" };
  const minimum = signed ? -high : 0n;
  const maximum = signed ? lower : high + lower;
  if (!admit(1, 0)) return { kind: "resource-stop" };
  return { kind: "integer", bits, signed, minimum, maximum };
}

export const nativeIntegerGeometryOf: NativeIntegerGeometryOf = (primitive, facts, admit) =>
  integerGeometryOf(primitive, facts, "exact", admit);

export const nativeIntegerLiteralGeometryOf: NativeIntegerGeometryOf = (primitive, facts, admit) =>
  integerGeometryOf(primitive, facts, "admitted-minimum", admit);

export function floatingFormatWidth(format: NativeFloatingFormat): 16 | 32 | 64 | null {
  switch (format.interchange) {
    case "ieee754-binary16": return 16;
    case "ieee754-binary32": return 32;
    case "ieee754-binary64": return 64;
    default: return null;
  }
}

export const nativeFloatingGeometryOf: NativeFloatingGeometryOf = width => {
  switch (width) {
    case 16: return { width, fraction: 10, bias: 15 };
    case 32: return { width, fraction: 23, bias: 127 };
    case 64: return { width, fraction: 52, bias: 1023 };
  }
};

export const nativeIntegerFloatingFitOf: NativeIntegerFloatingFitOf = (primitive, format, facts, admit) => {
  if (!admit(1, 0)) return { kind: "resource-stop" };
  const width = floatingFormatWidth(format);
  if (width === null) return { kind: "does-not-fit" };
  return integerFloatingFit(primitive, width, facts, admit);
};

function integerFloatingFit(primitive: NativeIntegerPrimitive, width: NativeFloatingWidth, facts: SelectedLiteralGeometryFacts,
  admit: NativeLiteralAdmission): NativeIntegerFloatingFit {
  const integer = integerWidthOf(primitive, facts, "exact", admit);
  if (integer.kind === "resource-stop" || integer.kind === "missing-native-width") return integer;
  if (integer.kind !== "width") return { kind: "does-not-fit" };
  const floating = nativeFloatingGeometryOf(width);
  const magnitude = integer.bits - (integer.signed ? 1 : 0);
  return magnitude <= floating.fraction + 1 && magnitude <= floating.bias
    ? { kind: "fits", bits: integer.bits, signed: integer.signed } : { kind: "does-not-fit" };
}

export const nativeIntegerFloatingFlowOf: NativeIntegerFloatingFlowOf = (from, to, facts, admit) => {
  if (from?.kind !== "primitive" || !isNativeIntegerPrimitive(from.primitive)
    || to?.kind !== "primitive" || !isNativeBinaryFloatPrimitive(to.primitive)) return { kind: "unavailable" };
  const selected = nativeFloatingFormatOf(to.primitive, facts, admit);
  if (selected.kind === "resource-stop") return selected;
  if (selected.format === null) return { kind: "unavailable" };
  const width = floatingCarrierWidth(to.primitive);
  let stopped: ReturnType<typeof admit> = null;
  const proof = integerFloatingFit(from.primitive, width, facts, work => {
    stopped ??= admit(work);
    return stopped === null;
  });
  if (stopped !== null) return { kind: "resource-stop", stop: stopped };
  if (proof.kind === "fits") return { ...proof, format: selected.format, width };
  return { kind: proof.kind === "does-not-fit" ? "does-not-fit" : "unavailable" };
};

export const nativeFloatingOperandsOf: NativeFloatingOperandsOf = (first, second, operator, facts, admit) => {
  const leftFloat = first.kind === "primitive" && isNativeBinaryFloatPrimitive(first.primitive);
  const rightFloat = second.kind === "primitive" && isNativeBinaryFloatPrimitive(second.primitive);
  const selected = leftFloat ? first : rightFloat ? second : null;
  if (selected === null) return { kind: "unavailable", reason: "not-floating" };
  const other = leftFloat ? second : first;
  const carrier = selected.primitive;
  if (!isNativeBinaryFloatPrimitive(carrier) || other.kind !== "primitive")
    return { kind: "unavailable", reason: "carry" };
  if (leftFloat && rightFloat && other.type !== selected.type)
    return { kind: "unavailable", reason: "carry" };
  const law = nativeFloatingArithmeticOf(carrier, operator, facts, admit);
  if (law.kind === "resource-stop") return law;
  if (law.format === null) return { kind: "unavailable", reason: "law" };
  if (leftFloat && rightFloat)
    return { kind: "complete", carrier, type: selected.type, widening: null, law: law.law };
  const source = other.primitive;
  if (!isNativeIntegerPrimitive(source)) return { kind: "unavailable", reason: "carry" };
  let stopped: ReturnType<typeof admit> = null;
  const outcome = nativeIntegerFloatingFitOf(source, law.format, facts, work => {
    stopped ??= admit(work);
    return stopped === null;
  });
  if (stopped !== null) return { kind: "resource-stop", stop: stopped };
  if (outcome.kind === "missing-native-width") return { kind: "unavailable", reason: "width" };
  if (outcome.kind !== "fits") return { kind: "unavailable", reason: "lossy" };
  return { kind: "complete", carrier, type: selected.type, widening: leftFloat ? "right" : "left", law: law.law };
};

export function floatingBitsFit(bits: bigint, format: NativeFloatingFormat): boolean {
  if (typeof bits !== "bigint" || bits < 0n) return false;
  const width = floatingFormatWidth(format);
  return width !== null && bits <= (width === 16 ? 0xffffn : width === 32 ? 0xffffffffn : 0xffffffffffffffffn);
}

function arithmeticCarrier(value: NativeArithmeticCarrier): boolean {
  return value === "bigint" || value === "decimal" || isNativeIntegerPrimitive(value) || isNativeBinaryFloatPrimitive(value);
}
function failure(value: CheckFailure): boolean { return value === "unwind" || value === "abort"; }
function rounding(value: NativeRounding): boolean {
  return value === "toward-zero" || value === "floor" || value === "ceiling" || value === "nearest-even" || value === "nearest-away";
}
function conversion(value: NativeConversionResult): boolean {
  if (value === null || value === undefined) return false;
  switch (value.kind) {
    case "wrap": case "saturate": case "not-applicable": return true;
    case "constant": return typeof value.value === "bigint";
    case "fail": return failure(value.failure);
    default: return false;
  }
}

const MAX_CARRIER_HOLDINGS = 22;
const MAX_FLOATING_ARITHMETIC_LAWS = 15;

export const nativeCarrierHoldingOf: NativeCarrierHoldingOf = (facts, carrier) => {
  if (!Array.isArray(facts) || facts.length > MAX_CARRIER_HOLDINGS) return null;
  let holding: "in-place" | "by-reference" | null = null;
  for (const row of facts) {
    if (row?.carrier !== carrier) continue;
    const actual = row.holding;
    if (holding !== null || (actual !== "in-place" && actual !== "by-reference")) return null;
    holding = actual;
  }
  return holding;
};

export const nativeArrayExtentOf: NativeArrayExtentOf = (facts, carrier) => {
  if (!Array.isArray(facts) || facts.length > 2) return null;
  let result: NativeIntegerPrimitive | null = null;
  for (const row of facts) {
    if (row?.carrier !== carrier) continue;
    const actual = row.result;
    if (result !== null || !isNativeIntegerPrimitive(actual)) return null;
    result = actual;
  }
  return result;
};

function missingFloatingArithmetic(): { readonly kind: "complete"; readonly format: null; readonly law: null } {
  return { kind: "complete", format: null, law: null };
}

function acceptsFloatingLaw(operation: string, law: NativeFloatingArithmeticLaw): boolean {
  if (operation === "+" || operation === "-" || operation === "*")
    return law === "nearest-even-gradual-first-quiet" || law === "target-runtime";
  return (operation === "/" || operation === "%") && law === "target-runtime";
}

export const nativeFloatingArithmeticOf: NativeFloatingArithmeticOf = (carrier, operation, facts, admit) => {
  const started = admit(1);
  if (started !== null) return { kind: "resource-stop", stop: started };
  const laws = facts.floatingArithmetic;
  if (!Array.isArray(laws) || laws.length > MAX_FLOATING_ARITHMETIC_LAWS) return missingFloatingArithmetic();
  let selected: NativeFloatingArithmeticLaw | null = null;
  for (let index = 0; index < laws.length; index += 1) {
    const read = admit(1);
    if (read !== null) return { kind: "resource-stop", stop: read };
    const law = laws[index];
    if (law === undefined) return missingFloatingArithmetic();
    if (law.carrier !== carrier || law.operation !== operation) continue;
    const actual = law.law;
    if (selected !== null || !acceptsFloatingLaw(operation, actual)) return missingFloatingArithmetic();
    selected = actual;
  }
  if (selected === null) return missingFloatingArithmetic();
  const format = nativeFloatingFormatOf(carrier, facts, admit);
  if (format.kind === "resource-stop") return format;
  return format.format === null ? missingFloatingArithmetic() : { kind: "complete", format: format.format, law: selected };
};

function floatingCarrierWidth(carrier: NativeBinaryFloatPrimitive): NativeFloatingWidth {
  return carrier === "float16" ? 16 : carrier === "float32" ? 32 : 64;
}

function nativeFloatingFormatOf<Stop extends object>(carrier: NativeBinaryFloatPrimitive, facts: Pick<SelectedLiteralGeometryFacts, "floatingFormats">,
  admit: (work: number) => Stop | null): NativeFloatingFormatSelection<Stop> {
  const formatRead = admit(1);
  if (formatRead !== null) return { kind: "resource-stop", stop: formatRead };
  const formats = facts.floatingFormats;
  if (!Array.isArray(formats) || formats.length > 3) return { kind: "complete", format: null };
  let exact: NativeFloatingFormat | null = null;
  for (let index = 0; index < formats.length; index += 1) {
    const read = admit(1);
    if (read !== null) return { kind: "resource-stop", stop: read };
    const format = formats[index];
    if (format === undefined) return { kind: "complete", format: null };
    if (format.carrier !== carrier) continue;
    if (exact !== null || floatingFormatWidth(format) !== floatingCarrierWidth(carrier)) return { kind: "complete", format: null };
    exact = format;
  }
  return { kind: "complete", format: exact };
}

export function verifyNativeFacts(value: SelectedNativeFacts): readonly Violation<NativeFactsRule, NativeFactsSite>[] {
  const findings: Violation<NativeFactsRule, NativeFactsSite>[] = [];
  const add = (rule: NativeFactsRule, field: string, index: number | null): void => {
    findings.push({ rule, site: { field, index }, detail: [{ kind: "text", value: field }] });
  };
  if (value === null || value === undefined) {
    add("native-fact-value", "nativeFacts", null);
    return findings;
  }
  const scalar = (valid: boolean, field: string): void => { if (!valid) add("native-fact-value", field, null); };
  const rows = <Row>(values: readonly Row[], field: string, maximum: number,
    key: (row: Row) => string, valid: (row: Row) => boolean): void => {
    if (!Array.isArray(values) || values.length > maximum) { add("native-fact-value", field, null); return; }
    const seen = new Set<string>();
    let previous: string | null = null;
    for (let index = 0; index < values.length; index += 1) {
      const row = values[index];
      if (row === null || row === undefined || !valid(row)) { add("native-fact-value", field, index); continue; }
      const current = key(row);
      if (seen.has(current)) add("native-fact-unique", field, index);
      seen.add(current);
      if (previous !== null && current < previous) add("native-fact-order", field, index);
      previous = current;
    }
  };
  rows(value.carrierHolding, "carrierHolding", MAX_CARRIER_HOLDINGS, row => row.carrier,
    row => (row.carrier === "array" || row.carrier === "fixed-array" || row.carrier === "shape" || row.carrier === "tuple" || isNativePrimitive(row.carrier))
      && (row.holding === "in-place" || row.holding === "by-reference"));
  rows(value.arrayExtents, "arrayExtents", 2, row => row.carrier,
    row => (row.carrier === "array" || row.carrier === "fixed-array") && isNativeIntegerPrimitive(row.result));
  scalar(typeof value.extentMember === "string" && value.extentMember.length !== 0, "extentMember");
  scalar(value.arrayIteration === "checked" || value.arrayIteration === "indexed", "arrayIteration");
  scalar(value.declaredStructuralMember === "field" || value.declaredStructuralMember === "property", "declaredStructuralMember");
  scalar(value.stringIteration === "checked" || value.stringIteration === "utf16-code-points", "stringIteration");
  const construction = value.arrayConstruction;
  scalar(construction === null || construction !== undefined && construction.kind === "exact-length"
    && failure(construction.extentFailure) && construction.rangeCopy === "contiguous", "arrayConstruction");
  rows(value.nativeIntegerWidths, "nativeIntegerWidths", 2, row => row.carrier, row => {
    if (row.carrier !== "native-int" && row.carrier !== "native-uint") return false;
    const bits = row.bits;
    return positiveWidth(bits) || typeof bits === "object" && bits !== null && !Array.isArray(bits) && positiveWidth(bits.minimum);
  });
  rows(value.floatingFormats, "floatingFormats", 3, row => row.carrier,
    row => isNativeBinaryFloatPrimitive(row.carrier)
      && (row.interchange === "ieee754-binary16" || row.interchange === "ieee754-binary32" || row.interchange === "ieee754-binary64")
      && typeof row.nanSignObservable === "boolean" && typeof row.nanPayloadObservable === "boolean"
      && typeof row.signalingNaNObservable === "boolean");
  const stringExtent = value.stringExtent;
  const stringSearch = value.stringSearch;
  scalar(stringSearch === null || stringSearch === "ordinal-utf16" && stringExtent != null
    && stringExtent.maximumCodeUnits <= 0x7fffffff, "stringSearch");
  scalar(stringExtent === null || stringExtent !== undefined && stringExtent.unit === "utf16-code-unit"
    && stringExtent.result === "float64" && Number.isSafeInteger(stringExtent.maximumCodeUnits)
    && stringExtent.maximumCodeUnits >= 0 && !Object.is(stringExtent.maximumCodeUnits, -0)
    && Array.isArray(value.floatingFormats) && value.floatingFormats.some(row =>
      row?.carrier === "float64" && row.interchange === "ieee754-binary64"), "stringExtent");
  rows(value.floatingArithmetic, "floatingArithmetic", MAX_FLOATING_ARITHMETIC_LAWS, row => encodeKey([row.carrier, row.operation]),
    row => isNativeBinaryFloatPrimitive(row.carrier) && acceptsFloatingLaw(row.operation, row.law));
  rows(value.integerOverflow, "integerOverflow", 84, row => encodeKey([row.carrier, row.operation]), row => {
    const operation = row.operation;
    return isNativeIntegerPrimitive(row.carrier) && isNativeIntegerPrimitive(row.result) && (row.law === "wrap" || failure(row.law))
      && (operation === "add" || operation === "subtract" || operation === "multiply" || operation === "negate"
        || operation === "increment" || operation === "decrement" || operation === "left-shift");
  });
  rows(value.integerDivision, "integerDivision", 24, row => encodeKey([row.carrier, row.operator]), row => {
    if (!isNativeIntegerPrimitive(row.carrier) || !failure(row.zero)) return false;
    if (isNativeSignedIntegerPrimitive(row.carrier) === (row.signedOverflow === null)) return false;
    if (row.operator === "/") return rounding(row.rounding)
      && (row.signedOverflow === null || row.signedOverflow === "wrap" || failure(row.signedOverflow));
    return row.operator === "%" && (row.sign === "dividend" || row.sign === "divisor" || row.sign === "nonnegative")
      && (row.signedOverflow === null || row.signedOverflow === "zero" || failure(row.signedOverflow));
  });
  rows(value.invalidShiftCount, "invalidShiftCount", 12, row => row.carrier,
    row => isNativeIntegerPrimitive(row.carrier) && row.law !== null && row.law !== undefined
      && (row.law.kind === "mask" ? typeof row.law.mask === "bigint" && row.law.mask >= 0n : row.law.kind === "fail" && failure(row.law.failure)));
  rows(value.conversions, "conversions", 221, row => encodeKey([row.from, row.to]),
    row => arithmeticCarrier(row.from) && (row.to === "bigint" || isNativeIntegerPrimitive(row.to)) && rounding(row.rounding) && conversion(row.outOfRange)
      && conversion(row.notANumber) && conversion(row.positiveInfinity) && conversion(row.negativeInfinity));
  scalar(failure(value.arrayIndexFailure), "arrayIndexFailure");
  scalar(failure(value.tupleIndexFailure), "tupleIndexFailure");
  scalar(failure(value.fixedArrayIndexFailure), "fixedArrayIndexFailure");
  scalar(failure(value.stringIndexFailure), "stringIndexFailure");
  scalar(failure(value.absentAccessFailure), "absentAccessFailure");
  scalar(failure(value.typeTestFailure), "typeTestFailure");
  scalar(value.allocationFailure === "observable" || value.allocationFailure === "abort", "allocationFailure");
  const activation = value.handleActivation;
  const starts = (mode: unknown): boolean => mode === "at-creation" || mode === "when-first-driven";
  if (activation === null || typeof activation !== "object" || Array.isArray(activation)) scalar(false, "handleActivation");
  else {
    scalar(starts(activation.async), "handleActivation.async");
    scalar(starts(activation.generator), "handleActivation.generator");
    scalar(starts(activation["async-generator"]), "handleActivation.async-generator");
  }
  scalar(value.destinationCheck === "before-value" || value.destinationCheck === "after-value", "destinationCheck");
  scalar(value.byPlaceArgumentCheck === "before-later-arguments" || value.byPlaceArgumentCheck === "after-later-arguments", "byPlaceArgumentCheck");
  scalar(value.cleanupFailure === "replace-pending" || value.cleanupFailure === "preserve-pending", "cleanupFailure");
  scalar(value.derivedFieldInitialization === "before-base" || value.derivedFieldInitialization === "after-base", "derivedFieldInitialization");
  scalar(value.constructionIdentity === "available" || value.constructionIdentity === "unavailable", "constructionIdentity");
  scalar(value.nominalReferenceView === null || value.nominalReferenceView === "preserve-reference", "nominalReferenceView");
  scalar(value.nativeCallableCreation === null || value.nativeCallableCreation === "native-value"
    || value.nativeCallableCreation === "allocated-reference", "nativeCallableCreation");
  scalar(value.nativeReferenceEquality === null || value.nativeReferenceEquality === "callable"
    || value.nativeReferenceEquality === "nominal" || value.nativeReferenceEquality === "callable-and-nominal", "nativeReferenceEquality");
  scalar(value.nonOptionalSumConstruction === null || value.nonOptionalSumConstruction === "native-value", "nonOptionalSumConstruction");
  scalar(value.nonOptionalSumProjection === null || value.nonOptionalSumProjection === "known-arm", "nonOptionalSumProjection");
  if (value.geometry === null || value.geometry === undefined || !Array.isArray(value.geometry.layouts)) {
    add("native-fact-value", "geometry", null);
    return findings;
  }
  rows(value.geometry.layouts, "geometry.layouts", Number.MAX_SAFE_INTEGER, row => platformDeclarationKey(row.declaration), row => {
    const declaration = row.declaration, layout = row.layout;
    return declaration !== null && declaration !== undefined && layout !== null && layout !== undefined
      && typeof declaration.providerId === "string" && declaration.providerId.length !== 0
      && typeof declaration.providerVersion === "string" && declaration.providerVersion.length !== 0
      && typeof declaration.providerModuleId === "string" && declaration.providerModuleId.length !== 0
      && typeof declaration.moduleSpecifier === "string" && declaration.moduleSpecifier.length !== 0
      && typeof declaration.exportId === "string" && declaration.exportId.length !== 0
      && typeof layout.fingerprint === "string" && layout.fingerprint.length !== 0
      && (layout.byteOrder === "little" || layout.byteOrder === "big") && (layout.addressWidth === 32 || layout.addressWidth === 64);
  });
  return findings;
}
