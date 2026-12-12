import type { Origin, TyId } from "../ids/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { CheckRequirement } from "../ir-infer/contract.js";
import { integerEmbeddingMatches } from "../ir-infer/index.js";
import type { MirSite, MirUnwind } from "../ir-mir/contract.js";
import type { ConstValue, NativeIntegerGeometryResult, NativeOverflowLaw, NativePrimitive } from "../ir-types/contract.js";
import { nativeCarrierOf, nativeIntegerFlowOf, nativeIntegerGeometryOf } from "../ir-types/index.js";
import { arithmetic, evaluationFault, limit } from "./budget.js";
import type { EvaluateDeps } from "./contract.js";
import { enterUnwind } from "./execution.js";
import type { Machine as EvaluationMachine } from "./pause.js";

type Machine = EvaluationMachine<EvaluateDeps>;
const fail = (message: string, origin: Origin): never => throwInvariant({ owner: "evaluate", query: null, origin, message });

export function integerValue(
  machine: Machine, value: ConstValue, carrier: NativePrimitive,
  geometry: Extract<NativeIntegerGeometryResult, { readonly kind: "integer" }>, site: MirSite,
): bigint | null {
  const selected = nativeCarrierOf(machine.deps.types, value.type, type => {
    if (!arithmetic(machine, 1, site.origin)) return null;
    return machine.deps.typeOf(type);
  });
  if (selected.kind === "resource-stop") return null;
  if (selected.kind !== "primitive" || selected.primitive !== carrier)
    return fail("A selected integer operation requires its actual operand carrier association.", site.origin);
  return integerPayload(machine, value, geometry, site);
}

function integerPayload(machine: Machine, value: ConstValue, geometry: Extract<NativeIntegerGeometryResult, { readonly kind: "integer" }>, site: MirSite): bigint | null {
  const integer = value.kind === "bigint" ? value.value
    : value.kind === "number" && value.value.denominator === 1n && !value.value.negativeZero ? value.value.numerator : null;
  if (integer === null) return fail("A selected integer operation requires its actual integral operand.", site.origin);
  if (!arithmetic(machine, geometry.bits, site.origin) || !arithmetic(machine, geometry.bits, site.origin)) return null;
  if (integer < geometry.minimum || integer > geometry.maximum)
    return fail("A selected integer operation operand must fit its supplied native carrier.", site.origin);
  return integer;
}

export function integerFault(machine: Machine, law: Exclude<NativeOverflowLaw, "wrap">, unwind: MirUnwind | null, site: MirSite,
  reason: "overflow" | "division-by-zero" | "remainder-by-zero" | "invalid-shift-count" | "conversion-range"): null {
  const fault = reason === "overflow" ? "integer overflow"
    : reason === "division-by-zero" ? "integer division by zero"
    : reason === "remainder-by-zero" ? "integer remainder by zero" : reason === "invalid-shift-count" ? "invalid integer shift count" : "integer conversion out of range";
  if (unwind === null || unwind.kind === "none") return fail(`An ${fault} reached an operation marked unable to fail.`, site.origin);
  if ((law === "abort") !== (unwind.kind === "abort")) return fail(`The ${fault} and its selected failure arm disagree.`, site.origin);
  if (law === "abort") evaluationFault(machine, site.origin, `A process-ending ${fault} occurred during constant evaluation.`);
  else enterUnwind(machine, unwind, { kind: "native", description: fault, site });
  return null;
}

export function integerTransfer(machine: Machine, value: ConstValue, to: TyId, check: CheckRequirement, site: MirSite, unwind: MirUnwind | null): ConstValue | null {
  if (!arithmetic(machine, 1, site.origin)) return null;
  let source = machine.deps.typeOf(value.type);
  if (!arithmetic(machine, 1, site.origin)) return null;
  let target = machine.deps.typeOf(to);
  const lifted = source?.kind === "optional";
  if (target?.kind === "optional") {
    if (check.kind !== "none") return fail("An integer conversion into optional storage must be lossless when present.", site.origin);
    if (source?.kind === "optional") {
      if (!arithmetic(machine, 1, site.origin)) return null;
      source = machine.deps.typeOf(source.value);
    }
    if (!arithmetic(machine, 1, site.origin)) return null;
    target = machine.deps.typeOf(target.value);
  }
  const flow = nativeIntegerFlowOf(source, target, machine.deps.selectedNativeFacts, work => arithmetic(machine, work, site.origin) ? null : machine);
  if (flow.kind === "resource-stop") return null;
  if (source?.kind !== "primitive" || target?.kind !== "primitive" || !integerEmbeddingMatches(flow, check))
    return fail("The actual selected representation transformation requires its integer domains and range law.", site.origin);
  if (check.kind === "none" ? unwind !== null : unwind === null || unwind.kind === "none" || (unwind.kind === "abort") !== (check.failure === "abort"))
    return fail("The integer conversion and its selected failure arm disagree.", site.origin);
  if (lifted && value.kind === "absence") return { kind: "absence", type: to };
  const geometry = (carrier: NativePrimitive) => nativeIntegerGeometryOf(carrier, machine.deps.selectedNativeFacts, (work, bits) =>
    arithmetic(machine, work, site.origin) && (bits <= machine.deps.limits.maximumIntermediateBits || limit(machine, "maximumIntermediateBits", site.origin)));
  const input = geometry(source.primitive);
  if (input.kind === "resource-stop") return null;
  if (input.kind !== "integer") return fail("The integer conversion requires its selected source geometry.", site.origin);
  const integer = integerPayload(machine, value, input, site);
  if (integer === null) return null;
  if (check.kind === "required") {
    const output = geometry(target.primitive);
    if (output.kind === "resource-stop") return null;
    if (output.kind !== "integer") return fail("The checked conversion requires its selected destination geometry.", site.origin);
    const width = Math.max(input.bits, output.bits);
    if (!arithmetic(machine, width, site.origin) || !arithmetic(machine, width, site.origin)) return null;
    if (integer < output.minimum || integer > output.maximum) return integerFault(machine, check.failure, unwind, site, "conversion-range");
  }
  return value.kind === "bigint" ? { kind: "bigint", type: to, value: integer }
    : { kind: "number", type: to, value: { numerator: integer, denominator: 1n, negativeZero: false } };
}
