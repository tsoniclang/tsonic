import type { TyId } from "../ids/contract.js";
import type { ExactFloat64LiteralFit, ExactRational, LiteralCompatibilityOf, LiteralCompatibilityResult, LiteralTypeValue, NativeOptionalIntegerLiteralFitOf } from "./contract.js";
import type { TypeTerm } from "./data.js";
import { readLiteralBase } from "./native-carrier.js";
import { isNativeBinaryFloatPrimitive, isNativeIntegerPrimitive, nativeIntegerLiteralGeometryOf } from "./native-facts.js";

interface Frame {
  readonly selected: TyId;
  readonly term: TypeTerm;
  readonly children: readonly TyId[];
  next: number;
  missing: LiteralCompatibilityResult | null;
}

function fitsBinary64(value: ExactRational): boolean {
  const maximumDyadicDenominator = 1n << 1074n;
  const exclusiveMaximumMagnitude = 1n << 1024n;
  const { numerator, denominator } = value;
  if (denominator <= 0n || denominator > maximumDyadicDenominator
    || numerator <= -exclusiveMaximumMagnitude || numerator >= exclusiveMaximumMagnitude) return false;
  if (numerator === 0n) return denominator === 1n;
  if (value.negativeZero || (denominator & (denominator - 1n)) !== 0n || denominator !== 1n && (numerator & 1n) === 0n) return false;
  const magnitude = numerator < 0n ? -numerator : numerator;
  return magnitude / (magnitude & -magnitude) < 0x20_0000_0000_0000n;
}

export const exactFloat64LiteralFit: ExactFloat64LiteralFit = (value, format) =>
  format.carrier === "float64" && format.interchange === "ieee754-binary64" && fitsBinary64(value);

function fitsIntegerLiteral(value: LiteralTypeValue, minimum: bigint, maximum: bigint): boolean {
  const actual = value.kind === "bigint" ? value.value : value.kind === "number"
    && value.value.denominator === 1n && !value.value.negativeZero ? value.value.numerator : null;
  return actual !== null && actual >= minimum && actual <= maximum;
}

export const nativeOptionalIntegerLiteralFitOf: NativeOptionalIntegerLiteralFitOf = (table, from, to, facts, typeOf, admit) => {
  const read = (type: TyId) => admit(1, 0) ? typeOf(type) : null;
  const source = read(from);
  if (source === null) return { kind: "resource-stop" };
  if (source?.kind !== "literal") return { kind: "incompatible" };
  const value = source.value;
  if (value.kind !== "number" && value.kind !== "bigint") return { kind: "incompatible" };
  const target = read(to);
  if (target === null) return { kind: "resource-stop" };
  if (target?.kind !== "optional") return { kind: "incompatible" };
  const presentType = target.value;
  const present = read(presentType);
  if (present === null) return { kind: "resource-stop" };
  if (present?.kind !== "primitive" || !isNativeIntegerPrimitive(present.primitive)) return { kind: "incompatible" };
  const base = readLiteralBase(table, source.base, read, { value, admit });
  if (base.kind === "resource-stop" || base.kind === "incompatible") return base;
  if (base.kind === "malformed-type") return { kind: "malformed-type", type: base.type };
  const geometry = nativeIntegerLiteralGeometryOf(present.primitive, facts, admit);
  if (geometry.kind === "resource-stop") return geometry;
  if (geometry.kind !== "integer")
    return { kind: "needs-selected-evidence", type: presentType, primitive: present.primitive, requirement: "representation" };
  return fitsIntegerLiteral(value, geometry.minimum, geometry.maximum) ? { kind: "compatible", value } : { kind: "incompatible" };
};

export const literalCompatibilityOf: LiteralCompatibilityOf = (table, type, value, facts, reader) => {
  if (!reader.admit(1, 3)) return { kind: "resource-stop" };
  const frames: Frame[] = [];
  const active = new Set<TyId>();
  let current = type;
  let result: LiteralCompatibilityResult | null = null;
  for (;;) {
    if (!reader.admit(1, 0)) return { kind: "resource-stop" };
    if (result === null) {
      const base = readLiteralBase(table, current, reader.typeOf, { value, admit: reader.admit });
      if (base.kind === "resource-stop") return base;
      if (base.kind === "malformed-type") return { kind: "malformed-type", type: base.type };
      if (base.kind === "incompatible") result = base;
      else {
        const term = base.term;
        switch (term.kind) {
          case "optional":
            if (value.kind === "absence") result = { kind: "compatible" };
            else if (active.has(base.type)) throw new TypeError("Literal optional links must be acyclic");
            else {
              if (!reader.admit(1, 3)) return { kind: "resource-stop" };
              active.add(base.type);
              frames.push({ selected: base.type, term, children: [term.value], next: 1, missing: null });
              current = term.value;
              continue;
            }
            break;
          case "union": case "intersection":
            if (active.has(base.type)) result = { kind: "needs-selected-evidence", type: base.type, primitive: null, requirement: "checked-association" };
            else if (term.members.length === 0) result = { kind: term.kind === "union" ? "incompatible" : "compatible" };
            else {
              if (!reader.admit(1, 2)) return { kind: "resource-stop" };
              active.add(base.type);
              frames.push({ selected: base.type, term, children: term.members, next: 1, missing: null });
              const child = term.members[0];
              if (child === undefined) return { kind: "malformed-type", type: base.type };
              current = child;
              continue;
            }
            break;
          case "primitive": {
            if (term.primitive === "bool") { result = { kind: value.kind === "boolean" ? "compatible" : "incompatible" }; break; }
            if (isNativeBinaryFloatPrimitive(term.primitive) && value.kind !== "number") {
              result = { kind: "incompatible" };
              break;
            }
            if (term.primitive === "float64" && value.kind === "number") {
              result = { kind: "needs-selected-evidence", type: base.type, primitive: "float64", requirement: "literal-conversion" };
              if (reader.numericRepresentation !== "literal-operand") break;
              for (let index = 0; index < facts.floatingFormats.length; index += 1) {
                if (!reader.admit(1, 0)) return { kind: "resource-stop" };
                const format = facts.floatingFormats[index];
                if (format?.carrier !== "float64") continue;
                if (format.interchange === "ieee754-binary64")
                  result = { kind: fitsBinary64(value.value) ? "compatible" : "incompatible" };
                break;
              }
              break;
            }
            const integer = nativeIntegerLiteralGeometryOf(term.primitive, facts, reader.admit);
            if (integer.kind === "resource-stop") return integer;
            if (integer.kind === "integer") {
              result = { kind: fitsIntegerLiteral(value, integer.minimum, integer.maximum) ? "compatible" : "incompatible" };
            } else result = { kind: "needs-selected-evidence", type: base.type, primitive: term.primitive,
              requirement: integer.kind === "missing-native-width" || term.primitive === "char" || term.primitive === "decimal"
                ? "representation" : "literal-conversion" };
            break;
          }
          case "string": result = { kind: value.kind === "string" ? "compatible" : "incompatible" }; break;
          case "template-literal":
            result = value.kind !== "string" ? { kind: "incompatible" }
              : { kind: "needs-selected-evidence", type: base.type, primitive: null, requirement: "checked-association" };
            break;
          case "intrinsic": {
            const compatible = term.intrinsic === "any" || term.intrinsic === "unknown"
              || term.intrinsic === "bigint" && value.kind === "bigint"
              || term.intrinsic === "symbol" && value.kind === "unique-symbol"
              || (term.intrinsic === "absence" || term.intrinsic === "void") && value.kind === "absence";
            result = { kind: compatible ? "compatible" : "incompatible" };
            break;
          }
          case "array": case "tuple": case "fixed-array": case "pointer": case "shape": case "callable": case "source-environment":
          case "error": result = { kind: "incompatible" }; break;
          case "declared": case "merged-interface": case "alias-application": case "construction-reference": case "enum":
          case "param": case "merged-parameter":
          case "self": case "projection": case "open":
            result = { kind: "needs-selected-evidence", type: base.type, primitive: null, requirement: "checked-association" }; break;
        }
      }
    }
    const parent = frames[frames.length - 1];
    if (parent === undefined) return result;
    if (parent.term.kind === "optional" || parent.term.kind === "union" && result.kind === "compatible"
      || parent.term.kind === "intersection" && result.kind === "incompatible") {
      frames.pop(); active.delete(parent.selected);
      continue;
    }
    if (result.kind === "needs-selected-evidence" && parent.missing === null) parent.missing = result;
    if (parent.next === parent.children.length) {
      result = parent.missing ?? { kind: parent.term.kind === "union" ? "incompatible" : "compatible" };
      frames.pop(); active.delete(parent.selected);
    } else {
      if (!reader.admit(1, 0)) return { kind: "resource-stop" };
      const child = parent.children[parent.next++];
      if (child === undefined) return { kind: "malformed-type", type: parent.selected };
      current = child; result = null;
    }
  }
};
