import { throwInvariant } from "../diag/index.js";
import type { Origin, TyId } from "../ids/contract.js";
import type { OperationIdentity } from "../ir-infer/contract.js";
import type { MirSite, MirUnwind } from "../ir-mir/contract.js";
import { integerTransfer } from "./integer-transfer.js";
import type { ConstValue, ExactRational, LiteralCompatibilityReader, NativeFloatingFormat, NativeFloatingGeometry, NativeIntegerFloatingFit, TypeTerm } from "../ir-types/contract.js";
import { exactFloat64LiteralFit, isNativeIntegerPrimitive, literalCompatibilityOf, literalTypeValuesEqual, nativeFloatingGeometryOf, nativeIntegerFloatingFlowOf, nativeOptionalIntegerLiteralFitOf, nativeSumCarrierOf, optionalValueDomainOf } from "../ir-types/index.js";
import { arithmetic, evaluationFault, limit, selectedFloatingFormat } from "./budget.js";
import type { EvaluateDeps } from "./contract.js";
import type { Machine as EvaluationMachine } from "./pause.js";

type Machine = EvaluationMachine<EvaluateDeps>;
const fail = (message: string, origin: Origin): never => throwInvariant({ owner: "evaluate", query: null, origin, message });

export function floatingSignBit(width: 16 | 32 | 64): bigint {
  return width === 16 ? 0x8000n : width === 32 ? 0x80000000n : 0x8000000000000000n;
}

export function nativeFloatingParts(encoded: bigint, sign: bigint, leading: bigint, fractionBits: number) {
  const fraction = encoded & (leading - 1n);
  const exponent = Number((encoded & (sign - 1n)) >> BigInt(fractionBits));
  return { negative: (encoded & sign) !== 0n, fraction, exponent, magnitude: exponent === 0 ? fraction : fraction | leading };
}

export function admittedBits(machine: Machine, bits: number, origin: Origin): boolean {
  return bits <= machine.deps.limits.maximumIntermediateBits
    ? arithmetic(machine, bits, origin) : limit(machine, "maximumIntermediateBits", origin);
}

export function roundNativeFloat(machine: Machine, geometry: NativeFloatingGeometry, negative: boolean, magnitude: bigint,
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

export function widenedIntegerBits(machine: Machine, shape: NativeFloatingGeometry,
  domain: Pick<Extract<NativeIntegerFloatingFit, { readonly kind: "fits" }>, "bits" | "signed">, value: ConstValue, origin: Origin): bigint | null {
  if (!admittedBits(machine, domain.bits, origin)) return null;
  const integer = value.kind === "bigint" ? value.value
    : value.kind === "number" && value.value.denominator === 1n && !value.value.negativeZero ? value.value.numerator : null;
  if (integer === null || integer !== (domain.signed ? BigInt.asIntN(domain.bits, integer) : BigInt.asUintN(domain.bits, integer)))
    return fail("A floating widening requires a value in its actual native integer domain.", origin);
  const negative = integer < 0n;
  return roundNativeFloat(machine, shape, negative, negative ? -integer : integer, 0, domain.bits, origin);
}

export function packFloat64Literal(machine: Machine, value: ExactRational, authored: ExactRational,
  site: MirSite, format: NativeFloatingFormat, source: "authored" | "observation"): bigint | null {
  const float64FractionBits = 52;
  const float64Bias = 1023;
  const float64SmallestExponent = 1 - float64Bias;
  const float64SubnormalExponent = float64SmallestExponent - float64FractionBits;
  const float64Width = 64;
  const float64LiteralWork = float64Bias + 1 - float64SubnormalExponent + 1 + float64Width;
  if (!arithmetic(machine, float64LiteralWork, site.origin)) return null;
  const { numerator, denominator, negativeZero } = value;
  if (numerator !== authored.numerator || denominator !== authored.denominator || negativeZero !== authored.negativeZero
    || !exactFloat64LiteralFit(value, format)) {
    if (source === "observation") {
      evaluationFault(machine, site.origin, "An observed integer must fit the actual selected Float64 result without rounding.");
      return null;
    }
    return fail("A selected Float64 materialization requires the unchanged, exactly representable literal payload.", site.origin);
  }
  if (machine.deps.limits.maximumIntermediateBits < float64Width) {
    limit(machine, "maximumIntermediateBits", site.origin);
    return null;
  }
  const sign = numerator < 0n || negativeZero ? 0x8000000000000000n : 0n;
  if (numerator === 0n) return sign;
  const absolute = numerator < 0n ? -numerator : numerator;
  const numeratorWidth = absolute.toString(2).length;
  const denominatorExponent = denominator.toString(2).length - 1;
  const exponent = numeratorWidth - 1 - denominatorExponent;
  const shift = exponent < float64SmallestExponent ? -float64SubnormalExponent - denominatorExponent : float64FractionBits + 1 - numeratorWidth;
  const significand = shift < 0 ? absolute >> BigInt(-shift) : absolute << BigInt(shift);
  const exponentField = exponent < float64SmallestExponent ? 0n : BigInt(exponent + float64Bias) << BigInt(float64FractionBits);
  return sign | exponentField | (significand & 0xfffffffffffffn);
}

export function selectedConversion(machine: Machine, operation: Extract<OperationIdentity, { readonly kind: "conversion" | "native-sum-projection" }>,
  result: TyId, site: MirSite, operands: readonly ConstValue[], unwind: MirUnwind | null): ConstValue | null {
  if (!arithmetic(machine, 1, site.origin)) return null;
  const value = operands[0];
  if (operands.length !== 1 || value?.type !== operation.from || result !== operation.to)
    return fail("A selected conversion retains its actual source value and destination type.", site.origin);
  if (operation.kind === "native-sum-projection") return { ...value, type: result };
  const embedding = operation.embedding;
  if (embedding.kind === "identity") {
    if (operation.from !== operation.to) return fail("An identity embedding retains the same selected type.", site.origin);
    return value;
  }
  if (embedding.kind === "native-sum") {
    const injection = embedding.injection;
    if (injection.from !== operation.from || injection.to !== result || injection.fit !== "identity" && injection.fit !== "literal-fit")
      return fail("A constant choice requires the actual selected payload and destination.", site.origin);
    if (injection.fit === "identity") return { ...value, type: result };
  }
  if (embedding.kind === "conversion" && embedding.conversion === "numeric")
    return integerTransfer(machine, value, result, embedding.check, site, unwind);
  if (embedding.kind !== "native-sum" && (embedding.kind !== "conversion" || embedding.check.kind !== "none"))
    return fail("Evaluate requires the actual selected conversion check and its failure execution.", site.origin);
  const conversion = embedding.kind === "native-sum" ? "literal-fit" : embedding.conversion;
  const destinationType = embedding.kind === "native-sum" ? embedding.injection.alternative : operation.to;
  const read = (type: TyId) => arithmetic(machine, 1, site.origin) ? machine.deps.typeOf(type) : null;
  if (conversion === "native-sum-transfer") return { ...value, type: result };
  if (conversion === "string-reference-view") {
    if (value.kind !== "string" && value.kind !== "absence") return fail("A constant reference conversion requires a native string or absence.", site.origin);
    return { ...value, type: result };
  }
  if (conversion === "optional-reference-view") {
    const source = read(operation.from);
    if (source === null) return null;
    if (source.kind === "intrinsic" && source.intrinsic === "absence") {
      const target = read(result);
      if (target === null) return null;
      if (value.kind !== "absence" || (target.kind !== "string" && target.kind !== "pointer" && target.kind !== "callable"))
        return fail("An absent reference view requires a native reference destination.", site.origin);
      return { kind: "absence", type: result };
    }
    const domain = optionalValueDomainOf(source, read, work => arithmetic(machine, work, site.origin));
    if (domain.kind === "resource-stop") return null;
    if (domain.kind !== "optional-value" || domain.present !== result ||
      (domain.payload !== "string" && domain.payload !== "callable" && domain.payload !== "pointer") ||
      (value.kind !== "absence" && !(domain.payload === "string" && value.kind === "string")))
      return fail("A reference view preserves the actual optional carrier and its payload.", site.origin);
    return { ...value, type: result };
  }
  if (conversion === "integer-to-float") {
    const source = read(operation.from);
    if (source === null) return null;
    const target = read(destinationType);
    if (target === null) return null;
    const proof = nativeIntegerFloatingFlowOf(source, target, machine.deps.selectedNativeFacts,
      work => arithmetic(machine, work, site.origin) ? null : machine);
    if (proof.kind === "resource-stop") return null;
    if (proof.kind !== "fits") return fail("An integer-to-floating conversion requires its actual exact native format and domain.", site.origin);
    if (!admittedBits(machine, proof.width, site.origin)) return null;
    const bits = widenedIntegerBits(machine, nativeFloatingGeometryOf(proof.width), proof, value, site.origin);
    return bits === null ? null : { kind: "floating", type: result, bits };
  }
  if (conversion === "exact-integer-to-float") {
    const source = read(operation.from);
    if (source === null) return null;
    const target = read(destinationType);
    if (target === null) return null;
    if (source.kind !== "primitive" || !isNativeIntegerPrimitive(source.primitive)
      || target.kind !== "primitive" || target.primitive !== "float64")
      return fail("An exact integer conversion requires its selected native integer and Float64 storage.", site.origin);
    const format = selectedFloatingFormat(machine, "float64", site.origin);
    if (format === null) return null;
    const exact = value.kind === "bigint" ? { numerator: value.value, denominator: 1n, negativeZero: false }
      : value.kind === "number" && value.value.denominator === 1n && !value.value.negativeZero ? value.value : null;
    if (exact === null) return fail("An exact integer conversion reads its actual fixed integer value.", site.origin);
    const bits = packFloat64Literal(machine, exact, exact, site, format, "observation");
    return bits === null ? null : { kind: "floating", type: result, bits };
  }
  if (conversion === "optional-integer-literal") {
    const proof = nativeOptionalIntegerLiteralFitOf(machine.deps.types, operation.from, destinationType,
      machine.deps.selectedNativeFacts, machine.deps.typeOf, (work, entries) => arithmetic(machine, work + entries, site.origin));
    if (proof.kind === "resource-stop") return null;
    if (proof.kind !== "compatible" || value.kind !== "number" && value.kind !== "bigint")
      return fail("An optional integer literal embedding requires its actual native present carrier and numeric payload.", site.origin);
    if (!arithmetic(machine, 3, site.origin)) return null;
    if (!literalTypeValuesEqual(proof.value, value))
      return fail("An optional integer literal embedding requires its actual exact payload.", site.origin);
    return { ...value, type: result };
  }
  let sourceLiteral: TypeTerm | undefined;
  let literalDestination: TypeTerm | undefined;
  const reader: LiteralCompatibilityReader = {
    numericRepresentation: "preserve-payload",
    typeOf: id => id === operation.from && sourceLiteral !== undefined ? sourceLiteral
      : id === destinationType && literalDestination !== undefined ? literalDestination : read(id),
    admit: (work, entries) => arithmetic(machine, work, site.origin) && arithmetic(machine, entries, site.origin),
  };
  const held = (type: TyId, payload: Exclude<ConstValue, { readonly kind: "floating" | "error" }>, source?: TypeTerm): boolean => {
    const selected = literalCompatibilityOf(machine.deps.types, type, payload, machine.deps.selectedNativeFacts,
      source === undefined ? reader : { ...reader, typeOf: id => id === type ? source : read(id) });
    if (selected.kind === "resource-stop") return false;
    if (selected.kind === "needs-selected-evidence")
      return fail(`Evaluate requires actual selected ${selected.requirement} evidence for literal conversion at type ${selected.type}.`, site.origin);
    if (selected.kind !== "compatible")
      return fail("A selected literal-fit conversion retains its exact payload and resolved source/destination domains.", site.origin);
    return true;
  };
  if (conversion === "absence" || conversion === "optional-injection") {
    const target = read(result);
    if (target === null) return null;
    if (target.kind !== "optional") return fail("Evaluate requires the actual selected optional value domain.", site.origin);
    const payload = read(target.value);
    if (payload === null) return null;
    const admit = (work: number) => arithmetic(machine, work, site.origin);
    const domain = optionalValueDomainOf(target, id => id === target.value ? payload : read(id), admit);
    if (domain.kind === "resource-stop") return null;
    if (domain.kind !== "optional-value") {
      const choice = nativeSumCarrierOf(payload, machine.deps.typeOf, admit);
      if (choice === "resource-stop") return null;
      if (choice === "unavailable") return fail("Evaluate requires the actual selected optional value domain.", site.origin);
      if (conversion === "optional-injection") {
        if (value.type !== target.value)
          return fail("An optional union retains its selected payload.", site.origin);
        return { ...value, type: result };
      }
    }
    if (conversion === "absence") {
      const source = read(value.type);
      if (source === null) return null;
      if (value.kind !== "absence" || source?.kind !== "intrinsic" || source.intrinsic !== "absence")
        return fail("An absence embedding requires the selected native absence payload and type.", site.origin);
    } else if (domain.kind === "optional-value") {
      switch (value.kind) {
        case "bigint": case "number":
          if (domain.payload === "pointer" || domain.payload === "callable" || !isNativeIntegerPrimitive(domain.payload))
            return fail("Evaluate requires the actual selected representation transformation for this conversion.", site.origin);
          if (value.type !== domain.present)
            return fail("An integer embedding requires the actual selected native present type.", site.origin);
          if (!held(domain.present, value)) return null;
          break;
        case "floating":
          if (domain.payload !== "float64" || value.type !== domain.present)
            return fail("A floating embedding requires the actual selected present type.", site.origin);
          break;
        case "boolean": case "string":
          if (domain.payload !== value.kind)
            return fail("An optional embedding must retain its actual selected present payload.", site.origin);
          if (value.type !== domain.present) {
            const source = read(value.type);
            if (source === null) return null;
            if (source?.kind !== "literal" || source.base !== domain.present)
              return fail("An optional embedding must retain its actual selected present type.", site.origin);
            if (!held(operation.from, value, source)) return null;
          }
          break;
        case "absence":
          if (value.type !== domain.present || (domain.payload !== "string" && domain.payload !== "callable" && domain.payload !== "pointer"))
            return fail("An absent reference embedding requires its actual selected native reference carrier.", site.origin);
          break;
        default: return fail("Evaluate requires the actual selected representation transformation for this conversion.", site.origin);
      }
    }
    return { ...value, type: result };
  }
  if (conversion !== "literal-fit" || value.kind === "floating" || value.kind === "error")
    return fail("Evaluate requires the actual selected representation transformation for this conversion.", site.origin);
  if (value.kind === "number" || value.kind === "string" || value.kind === "absence") {
    const source = read(operation.from);
    if (source === null) return null;
    sourceLiteral = source;
    if (source.kind === "literal" && source.base === destinationType && (source.value.kind === "number" || source.value.kind === "string")) {
      const destination = read(destinationType);
      if (destination === null) return null;
      literalDestination = destination;
      if (source.value.kind === "string" && destination.kind === "string" && (value.kind === "string" || value.kind === "absence"))
        return { ...value, type: result };
      if (source.value.kind === "number" && value.kind === "number" && destination.kind === "primitive" && destination.primitive === "float64") {
        const format = selectedFloatingFormat(machine, "float64", site.origin);
        if (format === null) return null;
        const bits = packFloat64Literal(machine, value.value, source.value.value, site, format, "authored");
        return bits === null ? null : { kind: "floating", type: result, bits };
      }
    }
  }
  if (!held(operation.from, value) || !held(destinationType, value)) return null;
  return { ...value, type: result };
}
