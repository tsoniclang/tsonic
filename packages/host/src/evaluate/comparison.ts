import { throwInvariant } from "../diag/index.js";
import type { Origin, TyId } from "../ids/contract.js";
import type { MirSite } from "../ir-mir/contract.js";
import type { OperationIdentity } from "../ir-infer/contract.js";
import type { ConstValue, LiteralTypeValue, NativeBinaryFloatPrimitive, NativeFloatingFormat, NativeFloatingGeometry } from "../ir-types/contract.js";
import { floatingBitsFit, floatingFormatWidth, isNativeIntegerPrimitive, literalTypeValuesEqual, nativeCarrierOf, nativeFloatingArithmeticOf,
  nativeFloatingGeometryOf, nativeIntegerFloatingFitOf } from "../ir-types/index.js";
import { arithmetic, limit, selectedFloatingFormat, selectedFloatingWidth } from "./budget.js";
import { packFloat64Literal } from "./conversions.js";
import type { EvaluateDeps } from "./contract.js";
import type { Machine as EvaluationMachine } from "./pause.js";

type Machine = EvaluationMachine<EvaluateDeps>;
type NumericComparison = "==" | "!=" | "===" | "!==" | "<" | "<=" | ">" | ">=";

function floatingSignBit(width: 16 | 32 | 64): bigint {
  return width === 16 ? 0x8000n : width === 32 ? 0x80000000n : 0x8000000000000000n;
}

export function isNumericComparison(operator: string): operator is NumericComparison {
  return operator === "==" || operator === "!=" || operator === "===" || operator === "!=="
    || operator === "<" || operator === "<=" || operator === ">" || operator === ">=";
}

export function compareOrdered(operator: NumericComparison, left: bigint, right: bigint): boolean {
  return operator === "==" || operator === "===" ? left === right
    : operator === "!=" || operator === "!==" ? left !== right
      : operator === "<" ? left < right : operator === "<=" ? left <= right
        : operator === ">" ? left > right : left >= right;
}

function orderingKey(machine: Machine, width: 16 | 32 | 64, bits: bigint, origin: Origin): bigint | "unordered" | null {
  if (!arithmetic(machine, width, origin)) return null;
  const mask = width === 16 ? 0x7fffn : width === 32 ? 0x7fffffffn : 0x7fffffffffffffffn;
  const absolute = bits & mask;
  if (!arithmetic(machine, width, origin)) return null;
  const infinity = width === 16 ? 0x7c00n : width === 32 ? 0x7f800000n : 0x7ff0000000000000n;
  if (absolute > infinity) return "unordered";
  if (!arithmetic(machine, width, origin)) return null;
  if (bits < floatingSignBit(width)) return absolute;
  return arithmetic(machine, width, origin) ? -absolute : null;
}

function operandCarrier(machine: Machine, value: ConstValue, carrier: NativeBinaryFloatPrimitive, origin: Origin): TyId | null {
  const selected = nativeCarrierOf(machine.deps.types, value.type,
    type => arithmetic(machine, 1, origin) ? machine.deps.typeOf(type) : null);
  if (selected.kind === "resource-stop") return null;
  if (selected.kind !== "primitive" || selected.primitive !== carrier)
    return throwInvariant({ owner: "evaluate", query: null, origin, message: "A selected floating comparison requires both actual operand carriers." });
  return selected.type;
}

function exactFloat64LiteralBits(
  machine: Machine, value: Extract<ConstValue, { readonly kind: "number" }>, site: MirSite,
  admitBase: (base: TyId, literal: LiteralTypeValue) => TyId | null,
  formatOf: () => NativeFloatingFormat | null, missingLiteral: string,
): bigint | null {
  const { origin } = site;
  if (!arithmetic(machine, 1, origin)) return null;
  const literal = machine.deps.typeOf(value.type);
  if (literal?.kind !== "literal")
    return throwInvariant({ owner: "evaluate", query: null, origin, message: missingLiteral });
  const expected = literal.value;
  if (expected.kind !== "number")
    return throwInvariant({ owner: "evaluate", query: null, origin, message: missingLiteral });
  if (admitBase(literal.base, expected) === null) return null;
  const row = formatOf();
  return row === null ? null : packFloat64Literal(machine, value.value, expected.value, site, row, "authored");
}

function exactFloat64Base(machine: Machine, type: TyId, expected: LiteralTypeValue, known: TyId,
  origin: Origin, wrongCarrier: () => never): TyId | null {
  if (type === known) return known;
  const selected = nativeCarrierOf(machine.deps.types, type, id => {
    if (!arithmetic(machine, 1, origin)) return null;
    const term = machine.deps.typeOf(id);
    if (term?.kind === "literal") {
      if (!arithmetic(machine, 3, origin)) return null;
      if (!literalTypeValuesEqual(expected, term.value)) return wrongCarrier();
    }
    return term;
  });
  if (selected.kind === "resource-stop") return null;
  if (selected.kind !== "primitive" || selected.primitive !== "float64" || selected.type !== known)
    return wrongCarrier();
  return selected.type;
}

export function unaryFloating(machine: Machine, operator: "+" | "-", carrier: NativeBinaryFloatPrimitive,
  result: TyId, site: MirSite, value: ConstValue): ConstValue | null {
  const { origin } = site;
  const fail = (message: string): never => throwInvariant({ owner: "evaluate", query: null, origin, message });
  const read = (type: TyId) => arithmetic(machine, 1, origin) ? machine.deps.typeOf(type) : null;
  const selected = nativeCarrierOf(machine.deps.types, result, read);
  if (selected.kind === "resource-stop") return null;
  if (selected.kind !== "primitive") return fail("Evaluate needs the actual selected floating result carrier association.");
  if (selected.primitive !== carrier) return fail("Evaluate needs the actual Rules-selected unary floating result conversion association.");
  let bits: bigint;
  let width: 16 | 32 | 64;
  if (value.kind === "floating") {
    if (value.type !== result) {
      const input = nativeCarrierOf(machine.deps.types, value.type, read);
      if (input.kind === "resource-stop") return null;
      if (input.kind !== "primitive" || input.type !== selected.type)
        return fail("A selected unary floating operation requires the actual unchanged operand carrier.");
    }
    if (operator === "+") return value.type === result ? value : { kind: "floating", type: result, bits: value.bits };
    bits = value.bits;
    const encoding = selectedFloatingWidth(machine, carrier, bits, origin);
    if (encoding === null) return null;
    width = encoding;
  } else {
    if (value.kind !== "number" || carrier !== "float64")
      return fail("A selected unary floating operation requires an exact floating operand.");
    const missingLiteral = "A selected unary sign requires its actual selected Float64 literal operand and base.";
    const packed = exactFloat64LiteralBits(machine, value, site,
      (base, expected) => exactFloat64Base(machine, base, expected, selected.type, origin, () => fail(missingLiteral)),
      () => selectedFloatingFormat(machine, carrier, origin), missingLiteral);
    if (packed === null) return null;
    if (operator === "+") return { kind: "floating", type: result, bits: packed };
    bits = packed;
    width = 64;
  }
  if (!arithmetic(machine, width, origin)) return null;
  return { kind: "floating", type: result, bits: bits ^ floatingSignBit(width) };
}

function exactFloat64Operands(machine: Machine, left: ConstValue, right: ConstValue, site: MirSite,
  readFormat: () => NativeFloatingFormat | null): readonly [bigint, bigint] | null {
  const { origin } = site;
  let base: TyId | null = null;
  let format: NativeFloatingFormat | null = null;
  const formatOf = () => format ??= readFormat();
  const wrongCarrier = (): never => throwInvariant({ owner: "evaluate", query: null, origin, message: "A selected floating comparison requires both actual operand carriers." });
  const missingLiteral = "A selected floating comparison requires both exact floating bit values.";
  const admitBase = (type: TyId): TyId | null => {
    if (base !== null) return base === type ? base : wrongCarrier();
    if (!arithmetic(machine, 1, origin)) return null;
    const term = machine.deps.typeOf(type);
    if (term.kind !== "primitive" || term.primitive !== "float64") return wrongCarrier();
    base = type;
    return base;
  };
  const bitsOf = (value: ConstValue): bigint | null => {
    if (!arithmetic(machine, 1, origin)) return null;
    if (value.kind === "floating") {
      if (value.type !== base) {
        const selected = operandCarrier(machine, value, "float64", origin);
        if (selected === null) return null;
        if (base !== null && base !== selected) return wrongCarrier();
        base = selected;
      }
      const row = formatOf();
      if (row === null) return null;
      const bits = value.bits;
      if (!floatingBitsFit(bits, row)) throw new TypeError("Evaluate floating values require a valid selected encoding");
      return bits;
    }
    if (value.kind === "number") return exactFloat64LiteralBits(machine, value, site, admitBase, formatOf, missingLiteral);
    return throwInvariant({ owner: "evaluate", query: null, origin, message: missingLiteral });
  };
  const leftBits = bitsOf(left);
  if (leftBits === null) return null;
  const rightBits = bitsOf(right);
  return rightBits === null ? null : [leftBits, rightBits];
}

export function compareFloating(machine: Machine, operator: NumericComparison, carrier: NativeBinaryFloatPrimitive,
  result: TyId, site: MirSite, left: ConstValue, right: ConstValue): ConstValue | null {
  const origin = site.origin;
  let leftBits: bigint;
  let rightBits: bigint;
  let width: 16 | 32 | 64;
  if (left.kind === "floating" && right.kind === "floating") {
    if (operandCarrier(machine, left, carrier, origin) === null || operandCarrier(machine, right, carrier, origin) === null) return null;
    const selected = selectedFloatingWidth(machine, carrier, left.bits, origin);
    if (selected === null) return null;
    width = selected;
    leftBits = left.bits;
    rightBits = right.bits;
  } else {
    if (carrier !== "float64")
      return throwInvariant({ owner: "evaluate", query: null, origin, message: "A selected floating comparison requires both exact floating bit values." });
    const bits = exactFloat64Operands(machine, left, right, site, () => selectedFloatingFormat(machine, "float64", origin));
    if (bits === null) return null;
    [leftBits, rightBits] = bits;
    width = 64;
  }
  const first = orderingKey(machine, width, leftBits, origin);
  if (first === null) return null;
  const second = first === "unordered" ? "unordered" : orderingKey(machine, width, rightBits, origin);
  if (second === null) return null;
  if (first === "unordered" || second === "unordered")
    return { kind: "boolean", type: result, value: operator === "!=" || operator === "!==" };
  return arithmetic(machine, width, origin) ? { kind: "boolean", type: result, value: compareOrdered(operator, first, second) } : null;
}

function admittedBits(machine: Machine, bits: number, origin: Origin): boolean {
  return bits <= machine.deps.limits.maximumIntermediateBits
    ? arithmetic(machine, bits, origin) : limit(machine, "maximumIntermediateBits", origin);
}

function roundNativeFloat(machine: Machine, geometry: NativeFloatingGeometry, negative: boolean, magnitude: bigint,
  exponent: number, bound: number, origin: Origin): bigint | null {
  const sign = negative ? floatingSignBit(geometry.width) : 0n;
  if (magnitude === 0n) return sign;
  if (!arithmetic(machine, bound, origin)) return null;
  const significantBits = magnitude.toString(2).length;
  const highest = exponent + significantBits - 1;
  const minimum = 1 - geometry.bias;
  const infinite = BigInt(geometry.bias * 2 + 1) << BigInt(geometry.fraction);
  if (highest > geometry.bias) return sign | infinite;
  let quantum = Math.max(highest, minimum) - geometry.fraction;
  const discarded = quantum - exponent;
  let rounded: bigint;
  if (discarded > significantBits) return sign;
  if (discarded <= 0) {
    if (!admittedBits(machine, significantBits - discarded, origin)) return null;
    rounded = magnitude << BigInt(-discarded);
  } else {
    if (!admittedBits(machine, significantBits + 1, origin)) return null;
    const shift = BigInt(discarded);
    const whole = magnitude >> shift;
    const remainder = magnitude - (whole << shift);
    const half = 1n << (shift - 1n);
    rounded = remainder > half || remainder === half && (whole & 1n) !== 0n ? whole + 1n : whole;
  }
  const leading = 1n << BigInt(geometry.fraction);
  if (rounded >= leading * 2n) {
    rounded >>= 1n;
    quantum += 1;
  }
  if (rounded < leading) return sign | rounded;
  const storedExponent = quantum + geometry.fraction + geometry.bias;
  return storedExponent > geometry.bias * 2 ? sign | infinite
    : sign | (BigInt(storedExponent) << BigInt(geometry.fraction)) | (rounded - leading);
}

export function binaryFloating(machine: Machine, selection: Extract<OperationIdentity, { readonly kind: "floating-arithmetic" }>,
  result: TyId, site: MirSite, left: ConstValue, right: ConstValue): ConstValue | null {
  const { origin } = site;
  const { operator, carrier, widening } = selection;
  const fail = (message: string): never => throwInvariant({ owner: "evaluate", query: null, origin, message });
  const law = nativeFloatingArithmeticOf(carrier, operator, machine.deps.selectedNativeFacts,
    work => arithmetic(machine, work, origin) ? null : machine);
  if (law.kind === "resource-stop") return null;
  const format = law.format;
  const width = format === null ? null : floatingFormatWidth(format);
  if (format === null || width === null) return fail("Floating arithmetic requires its actual selected operation law and format.");
  if (!admittedBits(machine, width, origin)) return null;
  if (!arithmetic(machine, 1, origin)) return null;
  const destination = machine.deps.typeOf(result);
  if (destination.kind !== "primitive" || destination.primitive !== carrier)
    return fail("Floating arithmetic retains the actual selected result carrier.");
  const shape = nativeFloatingGeometryOf(width);
  let bits: readonly [bigint, bigint];
  if (widening !== null) {
    const widened = (value: ConstValue): bigint | null => {
      const source = nativeCarrierOf(machine.deps.types, value.type,
        type => arithmetic(machine, 1, origin) ? machine.deps.typeOf(type) : null);
      if (source.kind === "resource-stop") return null;
      if (source.kind !== "primitive" || !isNativeIntegerPrimitive(source.primitive))
        return fail("A selected floating widening requires its actual integer operand.");
      const domain = nativeIntegerFloatingFitOf(source.primitive, format, machine.deps.selectedNativeFacts,
        work => arithmetic(machine, work, origin));
      if (domain.kind === "resource-stop") return null;
      if (domain.kind !== "fits") return fail("A selected floating widening must fit the whole integer domain.");
      if (!admittedBits(machine, domain.bits, origin)) return null;
      const integer = value.kind === "bigint" ? value.value
        : value.kind === "number" && value.value.denominator === 1n && !value.value.negativeZero ? value.value.numerator : null;
      if (integer === null || integer !== (domain.signed ? BigInt.asIntN(domain.bits, integer) : BigInt.asUintN(domain.bits, integer)))
        return fail("A floating widening requires a value in its actual native integer domain.");
      const negative = integer < 0n;
      return roundNativeFloat(machine, shape, negative, negative ? -integer : integer, 0, domain.bits, origin);
    };
    const floating = (value: ConstValue): bigint | null => {
      if (value.kind === "floating") {
        if (operandCarrier(machine, value, carrier, origin) === null || !arithmetic(machine, 1, origin)) return null;
        const bits = value.bits;
        return floatingBitsFit(bits, format) ? bits : fail("A native floating operand fits its actual format.");
      }
      if (carrier !== "float64" || value.kind !== "number") return fail("The mixed operation retains its actual floating operand.");
      return exactFloat64LiteralBits(machine, value, site, type => type === result ? result
        : fail("The mixed operation retains the actual Float64 literal base."), () => format,
      "The mixed operation retains its actual floating operand.");
    };
    const first = widening === "left" ? widened(left) : floating(left);
    if (first === null) return null;
    const second = widening === "right" ? widened(right) : floating(right);
    if (second === null) return null;
    bits = [first, second];
  } else if (left.kind === "floating" && right.kind === "floating") {
    if (operandCarrier(machine, left, carrier, origin) === null || !arithmetic(machine, 1, origin)) return null;
    const leftBits = left.bits;
    if (!floatingBitsFit(leftBits, format)) return fail("A native floating operand fits its actual format.");
    if (operandCarrier(machine, right, carrier, origin) === null || !arithmetic(machine, 1, origin)) return null;
    const rightBits = right.bits;
    if (!floatingBitsFit(rightBits, format)) return fail("A native floating operand fits its actual format.");
    bits = [leftBits, rightBits];
  } else {
    if (carrier !== "float64" || width !== 64) return fail("A pending floating literal requires its exact selected Float64 association.");
    const represented = exactFloat64Operands(machine, left, right, site, () => format);
    if (represented === null) return null;
    bits = represented;
  }
  const sign = floatingSignBit(width);
  const leading = 1n << BigInt(shape.fraction);
  const fractionMask = leading - 1n;
  const infinite = BigInt(shape.bias * 2 + 1) << BigInt(shape.fraction);
  const quiet = leading >> 1n;
  const finish = (bits: bigint): ConstValue => ({ kind: "floating", type: result, bits });
  const parts = (encoded: bigint) => {
    const fraction = encoded & fractionMask;
    const exponent = Number((encoded & (sign - 1n)) >> BigInt(shape.fraction));
    const magnitude = exponent === 0 ? fraction : fraction | leading;
    return { negative: (encoded & sign) !== 0n, fraction, exponent, magnitude };
  };
  if (!arithmetic(machine, width, origin)) return null;
  const first = parts(bits[0]);
  if (!arithmetic(machine, width, origin)) return null;
  const second = parts(bits[1]);
  const nonfinite = shape.bias * 2 + 1;
  if (first.exponent === nonfinite && first.fraction !== 0n) return finish(bits[0] | quiet);
  if (second.exponent === nonfinite && second.fraction !== 0n) return finish(bits[1] | quiet);
  const secondNegative = operator === "-" ? !second.negative : second.negative;
  const negative = first.negative !== secondNegative;
  if (operator === "*") {
    if (first.exponent === nonfinite || second.exponent === nonfinite) {
      const finite = first.exponent === nonfinite ? second : first;
      return finish(finite.magnitude === 0n ? infinite | quiet : (negative ? sign : 0n) | infinite);
    }
  } else if (first.exponent === nonfinite || second.exponent === nonfinite) {
    if (first.exponent === nonfinite && second.exponent === nonfinite && negative) return finish(infinite | quiet);
    return finish((first.exponent === nonfinite ? first.negative : secondNegative) ? sign | infinite : infinite);
  }
  const firstPower = Math.max(1, first.exponent) - shape.bias - shape.fraction;
  const secondPower = Math.max(1, second.exponent) - shape.bias - shape.fraction;
  if (operator === "*") {
    if (first.magnitude === 0n || second.magnitude === 0n) return finish(negative ? sign : 0n);
    const bound = 2 * (shape.fraction + 1);
    if (!admittedBits(machine, bound, origin) || !arithmetic(machine, bound, origin)) return null;
    const encoded = roundNativeFloat(machine, shape, negative, first.magnitude * second.magnitude, firstPower + secondPower, bound, origin);
    return encoded === null ? null : finish(encoded);
  }
  if (first.magnitude === 0n) {
    if (second.magnitude === 0n) return finish(first.negative && secondNegative ? sign : 0n);
    return finish(operator === "-" ? bits[1] ^ sign : bits[1]);
  }
  if (second.magnitude === 0n) return finish(bits[0]);
  const power = Math.min(firstPower, secondPower);
  const distance = Math.abs(firstPower - secondPower);
  const bound = shape.fraction + 2 + distance;
  if (!admittedBits(machine, bound, origin) || !arithmetic(machine, bound, origin)) return null;
  const firstAligned = first.magnitude << BigInt(firstPower - power);
  const secondAligned = second.magnitude << BigInt(secondPower - power);
  const combined = (first.negative ? -firstAligned : firstAligned) + (secondNegative ? -secondAligned : secondAligned);
  const encoded = roundNativeFloat(machine, shape, combined < 0n, combined < 0n ? -combined : combined, power, bound, origin);
  return encoded === null ? null : finish(encoded);
}
