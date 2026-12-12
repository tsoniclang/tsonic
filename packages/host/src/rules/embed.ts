import type { NodeRef, Origin, TyId } from "../ids/contract.js";
import type { DiagnosticIdentity, ErrorValue, Result, UnitAnswerPosition, UnitDiagnostic, UnitRequest, UnitResult } from "../diag/contract.js";
import { hostDiagnosticCode } from "../diag/index.js";
import type { BoundEmbedding, EmbedInput, EmbeddingDecision, FlowQualification, FlowRole, IntegerArgumentFit, NominalSelection, NominalViewRequest, NominalViewStatus, QualifiedOptionalReturn, RuleWork } from "../ir-infer/contract.js";
import { integerArgumentFitOf, scalarEmbeddingOf } from "../ir-infer/index.js";
import type { ExactRational, LiteralTypeValue, TypeEvidence, TypePublicationStop } from "../ir-types/contract.js";
import { admitTypePublicationStep, compareAdmittedMemberKeys, exactFloat64LiteralFit, isNativeBinaryFloatPrimitive, isNativeIntegerPrimitive, isNominalInstance, literalCompatibilityOf, nativeIntegerFloatingFlowOf, nativeIntegerFlowOf, nativeOptionalIntegerLiteralFitOf, optionalValueDomainOf,
  readType, refuseTypeConstruction, nativeCallableAbiFlow, nativeSumAbiFlow, nativeSumCarrierOf, nativeSumPayloadOf, visitNativeSum, nativeCarrierHoldingOf, nativeStringUnionBaseOf, viewTypes } from "../ir-types/index.js";
import type { RulesDeps } from "./contract.js";
import { at, callerDefect, notDecidedYet, termName } from "./frontier.js";
import { selectNativeSumPayload } from "./sums.js";

type EmbeddingRefusal = Extract<EmbeddingDecision, { readonly kind: "refused" }>;
type FlowDiagnostic = UnitDiagnostic & { readonly identity: Extract<DiagnosticIdentity, { readonly kind: "host" }> };

export function nominalViewTarget(deps: RulesDeps, source: TyId, destination: TyId, work: RuleWork): TyId | null | TypePublicationStop {
  if (source === destination || deps.selectedNativeFacts.nominalReferenceView !== "preserve-reference") return null;
  const paid = admitTypePublicationStep(work.typeWork, 2);
  if (paid !== null) return paid;
  const from = readType(deps.types, source);
  if (from.kind !== "shape" && (from.kind !== "declared" || !isNominalInstance(from))) return null;
  const to = readType(deps.types, destination);
  if (isNominalInstance(to)) return from.kind !== "shape" || to.kind === "declared" ? destination : null;
  if (from.kind !== "declared" || to.kind !== "union" && to.kind !== "optional") return null;
  let stop: TypePublicationStop | null = null;
  const admit = (steps: number, entries: number) => (stop ??= admitTypePublicationStep(work.typeWork, steps, entries)) === null;
  const payload = to.kind === "optional" && admit(1, 0) ? readType(deps.types, to.value) : to;
  if (payload.kind !== "union") return stop;
  let alternative: TyId | null = null;
  const status = visitNativeSum(payload, type => readType(deps.types, type), admit, (member, term) => {
    if (term.kind !== "declared") return "continue";
    if (member === source || alternative !== null) return "unavailable";
    alternative = member;
    return "continue";
  });
  return stop ?? (status === "unavailable" ? null : alternative);
}

export function pauseNominalView<Value>(request: NominalViewRequest, origin: Origin, work: RuleWork,
  next: (status: NominalViewStatus) => NominalSelection<Value>): NominalSelection<Value> {
  let pending = true;
  return { kind: "nominal-reference-view", request, resume: answer => {
    if (!pending) return callerDefect("a nominal selection may resume only its actual pending correspondence", origin);
    pending = false;
    const cut = admitTypePublicationStep(work.typeWork, 0);
    if (cut !== null) return refuseTypeConstruction(work.typeWork, cut, origin, work.unit);
    if (answer === "incompatible" || answer === "unavailable") return next(answer);
    if (answer !== request) return callerDefect("a nominal view requires its own applied source and destination", origin);
    return next("selected");
  } };
}

export function incompatibleFlow(deps: RulesDeps, from: TyId, to: TyId, role: FlowRole, occurrence: NodeRef, origin: Origin,
  reason: EmbeddingRefusal["reason"], unit: UnitRequest): { readonly error: ErrorValue; readonly emission: FlowDiagnostic } {
  const code = hostDiagnosticCode("TSONIC_INCOMPATIBLE_NATIVE_FLOW");
  const identity: DiagnosticIdentity = { kind: "host", code, unit: { request: unit, position: {
    kind: "source-node", node: { kind: "body", value: occurrence },
  } } };
  const emission: FlowDiagnostic = { identity, diagnostic: {
    code: { kind: "host", name: code, rendered: code }, severity: "error", site: { kind: "source", origin }, source: "rules",
    evidence: [], message: "The selected native value does not fit its required destination.",
    arguments: [{ kind: "text", value: termName(readType(deps.types, from)) },
      { kind: "text", value: termName(readType(deps.types, to)) },
      { kind: "text", value: role }, { kind: "text", value: reason }],
    related: [], fix: null,
  } };
  return { error: { kind: "error", causes: [{ kind: "diagnostic", diagnostic: identity }] }, emission };
}

export function settleEmbedding(deps: RulesDeps, input: EmbedInput, work: RuleWork): UnitResult<BoundEmbedding> {
  const { from, to, role, context: { occurrence, origin } } = input;
  const decision = decideEmbedding(deps, from, to, role, occurrence, origin, work, null);
  if (decision.kind === "refused") return decision;
  const selected = decision.value;
  const room = admitTypePublicationStep(work.typeWork, selected.kind === "refused" ? 3 : 1, selected.kind === "refused" ? 22 : 5);
  if (room !== null) return refuseTypeConstruction(work.typeWork, room, origin, work.unit);
  if (selected.kind !== "refused")
    return { kind: "ok", value: { kind: "decided", decision: selected },
      positions: [{ position: { kind: "result" }, error: null }], diagnostics: [], emissions: [] };
  const { error, emission } = incompatibleFlow(deps, from.type, to.type, role, occurrence, origin, selected.reason, work.unit);
  const position: UnitAnswerPosition = { position: emission.identity.unit.position, error };
  return { kind: "ok", value: { kind: "error", error }, positions: [position], diagnostics: [emission.diagnostic], emissions: [emission] };
}

export function fitsFloat64(deps: RulesDeps, value: ExactRational): boolean {
  const format = deps.selectedNativeFacts.floatingFormats.find(candidate => candidate.carrier === "float64");
  return format !== undefined && exactFloat64LiteralFit(value, format);
}

export function nativeNumericLiteralFit(deps: RulesDeps, literal: LiteralTypeValue, to: TyId, work: RuleWork):
  "literal-fit" | "lossy-numeric" | TypePublicationStop | null {
  let stop: TypePublicationStop | null = null;
  const fit = literalCompatibilityOf(viewTypes(deps.types), to, literal, deps.selectedNativeFacts, {
    numericRepresentation: "literal-operand", typeOf: type => readType(deps.types, type),
    admit: (steps, retained) => {
      stop ??= admitTypePublicationStep(work.typeWork, steps, retained);
      return stop === null;
    },
  });
  if (stop !== null) return stop;
  switch (fit.kind) {
    case "compatible": return "literal-fit";
    case "incompatible": return "lossy-numeric";
    case "needs-selected-evidence": return null;
    default: return callerDefect("literal fit requires its actual native destination and owning admission", null);
  }
}

export function embeddingForm(deps: RulesDeps, from: TyId, to: TyId, work: RuleWork, optionalReturn: QualifiedOptionalReturn | null):
  "identity" | "native-sum-transfer" | "string-reference-view" | IntegerArgumentFit | "integer-to-float" | "optional-integer-literal" | "literal-fit" | "absence" | "optional-injection" | "callable" | "optional-reference-view" | "incompatible-domain" | "lossy-numeric" | TypePublicationStop | null {
  const stopped = admitTypePublicationStep(work.typeWork, 0);
  if (stopped !== null) return stopped;
  const source = readType(deps.types, from);
  if (from === to) return source.kind === "error" ? null : "identity";
  const target = readType(deps.types, to);
  if (target.kind === "union" && source.kind === "literal" && source.value.kind === "string"
    || source.kind === "union" && target.kind === "string") {
    let stop: TypePublicationStop | null = null;
    const base = nativeStringUnionBaseOf(target.kind === "union" ? target : source, target.kind === "union" ? from : null,
      id => readType(deps.types, id), steps => (stop ??= admitTypePublicationStep(work.typeWork, steps)) === null);
    if (stop !== null) return stop;
    if (base !== null && base !== "resource-stop" && (source.kind === "literal" ? base === source.base : base === to)) return "string-reference-view";
  }
  const absent = source.kind === "intrinsic" && source.intrinsic === "absence";
  if (target.kind === "optional") {
    if (absent) return "absence";
    if (from === target.value) return "optional-injection";
  }
  if ((absent || source.kind === "optional" && source.value === to) && (target.kind === "array" || target.kind === "fixed-array")) {
    const header = admitTypePublicationStep(work.typeWork);
    if (header !== null) return header;
    const holdings = deps.selectedNativeFacts.carrierHolding;
    const paid = admitTypePublicationStep(work.typeWork, holdings.length);
    if (paid !== null) return paid;
    const holding = nativeCarrierHoldingOf(holdings, target.kind);
    return holding === "by-reference" ? "optional-reference-view" : holding === "in-place" ? "incompatible-domain" : null;
  }
  if (absent && (target.kind === "string" || target.kind === "pointer" || target.kind === "callable")) return "optional-reference-view";
  if ((absent || source.kind === "optional") && (target.kind === "primitive"
    || target.kind === "intrinsic" && target.intrinsic === "bigint")) return "incompatible-domain";
  if (source.kind === "optional" && target.kind !== "optional") {
    if (optionalReturn?.presence.storage === from && optionalReturn.presence.present === to
      && source.value === to) return "optional-reference-view";
    let stop: TypePublicationStop | null = null;
    const domain = optionalValueDomainOf(source, type =>
      (stop ??= admitTypePublicationStep(work.typeWork)) === null ? readType(deps.types, type) : null,
    (steps, records) => (stop ??= admitTypePublicationStep(work.typeWork, steps, records)) === null);
    if (stop !== null) return stop;
    if (domain.kind === "optional-value" && domain.present === to)
      return domain.payload === "string" || domain.payload === "pointer" || domain.payload === "callable"
        ? "optional-reference-view" : "incompatible-domain";
  }
  if (target.kind === "pointer" && source.kind !== "open" && source.kind !== "error" && source.kind !== "param"
    && source.kind !== "merged-parameter" && source.kind !== "self" && source.kind !== "projection"
    && source.kind !== "alias-application") return "incompatible-domain";
  if (source.kind === "callable" && (target.kind === "optional" || target.kind === "callable")) {
    const equivalent = nativeCallableAbiFlow(viewTypes(deps.types), from, target.kind === "optional" ? target.value : to,
      "exact", count => admitTypePublicationStep(work.typeWork, count));
    return typeof equivalent !== "boolean" ? equivalent : equivalent ? "callable" : null;
  }
  const optionalTarget = target.kind === "optional";
  const paired = optionalTarget && source.kind === "optional";
  const integer = source.kind === "primitive" && isNativeIntegerPrimitive(source.primitive);
  const readPayload = paired || optionalTarget && (integer || source.kind === "union");
  let stop: TypePublicationStop | null = null;
  const admitPayload = (steps: number, entries: number) => (stop ??= admitTypePublicationStep(work.typeWork, steps, entries)) === null;
  if (paired && !admitPayload(1, 0)) return stop;
  const input = paired ? readType(deps.types, source.value) : source;
  if (readPayload && !admitPayload(1, 0)) return stop;
  const output = readPayload ? readType(deps.types, target.value) : target;
  if (input.kind === "union" && output.kind === "union") {
    const relation = nativeSumAbiFlow(viewTypes(deps.types), input, output, admitPayload);
    if (stop !== null) return stop;
    if (relation === "identity" || relation === "subset") return "native-sum-transfer";
  } else if (paired && output.kind === "union") {
    if (!admitPayload(1, 1)) return stop;
    const selected = nativeSumPayloadOf(viewTypes(deps.types), { source: source.value, storage: target.value, advertised: null },
      deps.selectedNativeFacts, admitPayload);
    if (stop !== null) return stop;
    if (selected.kind === "selected" && selected.injection.fit !== "literal-fit") return "native-sum-transfer";
  }
  if (input.kind === "union") {
    const required = readPayload ? target.value : to;
    let requiresArm = false;
    const sourceSet = visitNativeSum(input, type => readType(deps.types, type), admitPayload, alternative => {
      if (alternative === required) requiresArm = true;
      return "continue";
    });
    if (stop !== null) return stop;
    if (sourceSet === "primitive-sum" || sourceSet === "reference-sum") {
      if (requiresArm) return "incompatible-domain";
      if (output.kind === "union") {
        const destination = nativeSumCarrierOf(output, type => readType(deps.types, type), admitPayload);
        if (stop !== null) return stop;
        if (destination === "primitive-sum" || destination === "reference-sum") return "incompatible-domain";
      }
    }
  }
  if (input.kind === "primitive" && isNativeIntegerPrimitive(input.primitive)) {
    if (output.kind === "primitive" && isNativeIntegerPrimitive(output.primitive)) {
      const flow = nativeIntegerFlowOf(input, output, deps.selectedNativeFacts, count => admitTypePublicationStep(work.typeWork, count));
      if (flow.kind === "resource-stop") return flow.stop;
      if (optionalTarget && flow.kind === "checked") return "lossy-numeric";
      return integerArgumentFitOf(flow);
    }
  }
  if (source.kind === "literal" && (source.value.kind === "number" || source.value.kind === "bigint")
    && target.kind === "primitive" && isNativeIntegerPrimitive(target.primitive))
    return nativeNumericLiteralFit(deps, source.value, to, work);
  if (source.kind === "primitive" && isNativeBinaryFloatPrimitive(source.primitive)
    && target.kind === "primitive" && isNativeIntegerPrimitive(target.primitive)) return "lossy-numeric";
  if (source.kind === "primitive" && isNativeIntegerPrimitive(source.primitive)
    && target.kind === "primitive" && isNativeBinaryFloatPrimitive(target.primitive)) {
    const proof = nativeIntegerFloatingFlowOf(source, target, deps.selectedNativeFacts, count => admitTypePublicationStep(work.typeWork, count));
    if (proof.kind === "resource-stop") return proof.stop;
    return proof.kind === "fits" ? "integer-to-float" : proof.kind === "does-not-fit" ? "lossy-numeric" : null;
  }
  if (source.kind === "literal" && source.base === to) {
    if (source.value.kind === "number" && target.kind === "primitive" && target.primitive === "float64")
      return nativeNumericLiteralFit(deps, source.value, to, work);
    return (source.value.kind === "boolean" && target.kind === "primitive" && target.primitive === "bool"
      || source.value.kind === "bigint" && target.kind === "intrinsic" && target.intrinsic === "bigint"
      || source.value.kind === "string" && target.kind === "string") ? "literal-fit" : null;
  }
  const boolean = source.kind === "primitive" && source.primitive === "bool" ? from
    : source.kind === "literal" && source.value.kind === "boolean" ? source.base : null;
  const numericLiteral = source.kind === "literal" && source.value.kind === "number" ? source.value.value : null;
  const number = source.kind === "primitive" && source.primitive === "float64" ? from
    : source.kind === "literal" && numericLiteral !== null ? source.base : null;
  const text = source.kind === "string" ? from
    : source.kind === "literal" && source.value.kind === "string" ? source.base : null;
  const integerLiteral = source.kind === "literal" && (source.value.kind === "number" || source.value.kind === "bigint");
  if (boolean === null && number === null && text === null && !integerLiteral) return null;
  if (target.kind !== "optional") return null;
  let domainStop: TypePublicationStop | null = null;
  const admit = (steps: number, records: number) => (domainStop ??= admitTypePublicationStep(work.typeWork, steps, records)) === null;
  const payload = text === null ? null : readType(deps.types, target.value);
  if (payload?.kind === "union") {
    if (source.kind !== "literal") return null;
    const storage = nativeStringUnionBaseOf(payload, from, value => readType(deps.types, value), admit);
    return domainStop ?? (storage === text ? "optional-injection" : null);
  }
  const domain = optionalValueDomainOf(target, value => value === target.value && payload !== null ? payload : readType(deps.types, value), admit);
  if (domainStop !== null) return domainStop;
  if (domain.kind !== "optional-value") return null;
  if (domain.payload === "callable") return null;
  if (domain.payload === "pointer") return null;
  if (isNativeIntegerPrimitive(domain.payload)) {
    if (!integerLiteral) return null;
    let stop: TypePublicationStop | null = null;
    const fit = nativeOptionalIntegerLiteralFitOf(viewTypes(deps.types), from, to, deps.selectedNativeFacts,
      type => type === from ? source : type === to ? target : readType(deps.types, type),
      (steps, retained) => (stop ??= admitTypePublicationStep(work.typeWork, steps, retained)) === null);
    if (stop !== null) return stop;
    if (fit.kind === "compatible") return "optional-integer-literal";
    if (fit.kind === "incompatible") return "lossy-numeric";
    if (fit.kind === "needs-selected-evidence") return null;
    return callerDefect("an optional integer literal requires its actual native destination and owning admission", null);
  }
  if (domain.payload === "float64" && numericLiteral !== null && number === domain.present && !fitsFloat64(deps, numericLiteral)) return null;
  return (domain.payload === "boolean" ? boolean : domain.payload === "float64" ? number : text) === domain.present
    ? "optional-injection" : null;
}

export function decideEmbedding(deps: RulesDeps, from: TypeEvidence, to: TypeEvidence, role: FlowRole | "bound", occurrence: NodeRef, origin: Origin, work: RuleWork,
  qualification: FlowQualification | null)
  : Result<EmbeddingDecision> {
  if (qualification?.kind === "reference") {
    if (qualification.role !== role || qualification.from !== from.type || qualification.to !== to.type
      || qualification.operand.body !== occurrence.body || qualification.operand.node !== occurrence.node
      || from.component.kind !== "body" || from.component.value.body !== occurrence.body || from.component.value.node !== occurrence.node
      || to.component.kind !== "item" || qualification.at.owner !== to.component.value.owner || qualification.at.node !== to.component.value.node)
      return callerDefect("a reference view requires its own checked operand and destination annotation", origin);
    const paid = admitTypePublicationStep(work.typeWork, 2);
    if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, origin, work.unit);
    const source = readType(deps.types, from.type);
    const target = readType(deps.types, to.type);
    if (source.kind === "shape" && target.kind === "shape" && source.members.length === target.members.length
      && source.indexes.length === 0 && target.indexes.length === 0 && source.calls.length === 0 && target.calls.length === 0
      && source.constructs.length === 0 && target.constructs.length === 0) {
      let narrowed = false;
      for (let index = 0; index < source.members.length; index++) {
        const row = admitTypePublicationStep(work.typeWork, 2);
        if (row !== null) return refuseTypeConstruction(work.typeWork, row, origin, work.unit);
        const supplied = source.members[index];
        const required = target.members[index];
        if (supplied === undefined || required === undefined || supplied.kind !== "property" || required.kind !== "property"
          || !required.readonly || required.write !== null || required.read === null || supplied.read !== required.read
          || supplied.optional !== required.optional || supplied.write !== (supplied.readonly ? null : supplied.read)
          || supplied.key.kind !== "text" || required.key.kind !== "text"
          || compareAdmittedMemberKeys(supplied.key, required.key, count => admitTypePublicationStep(work.typeWork, count) === null) !== 0) {
          narrowed = false;
          break;
        }
        if (!supplied.readonly) narrowed = true;
      }
      const retained = admitTypePublicationStep(work.typeWork, narrowed ? 1 : 0, narrowed ? 2 : 0);
      if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
      if (narrowed) return { kind: "ok", diagnostics: [], value: { kind: "conversion", conversion: "readonly", check: { kind: "none" } } };
    }
  }
  const optionalReturn = qualification?.kind === "return" ? qualification : null;
  if (optionalReturn !== null) {
    if (role !== "return" || to.component.kind !== "item"
      || optionalReturn.at.owner !== to.component.value.owner || optionalReturn.at.node !== to.component.value.node
      || optionalReturn.presence.storage !== from.type || optionalReturn.presence.present !== to.type
      || optionalReturn.operand.body !== occurrence.body
      || optionalReturn.operand.node !== occurrence.node || from.component.kind !== "body"
      || from.component.value.body !== occurrence.body || from.component.value.node !== occurrence.node)
      return callerDefect("an optional reference return requires its actual checked operand and annotation", origin);
  }
  return decideComponentEmbedding(deps, from.type, to.type, role, occurrence, origin, work, optionalReturn);
}

export function decideComponentEmbedding(deps: RulesDeps, from: TyId, to: TyId,
  role: FlowRole | "bound", occurrence: NodeRef, origin: Origin, work: RuleWork, optionalReturn: QualifiedOptionalReturn | null): Result<EmbeddingDecision> {
  const selected = componentEmbedding(deps, from, to, origin, work, optionalReturn);
  if (selected !== null) return selected;
  const source = readType(deps.types, from);
  const target = readType(deps.types, to);
  return notDecidedYet(`the embedding of ${termName(source)} into ${termName(target)} (${role}) at ${at(occurrence)}`, origin);
}

export function componentEmbedding(deps: RulesDeps, from: TyId, to: TyId,
  origin: Origin, work: RuleWork, optionalReturn: QualifiedOptionalReturn | null): Result<EmbeddingDecision> | null {
  const form = embeddingForm(deps, from, to, work, optionalReturn);
  const ok = (value: EmbeddingDecision): Result<EmbeddingDecision> => ({ kind: "ok", value, diagnostics: [] });
  if (form === "identity") return ok({ kind: "identity" });
  if (form === "incompatible-domain" || form === "lossy-numeric") return ok({ kind: "refused", reason: form });
  if (form !== null) {
    if (typeof form !== "string") return refuseTypeConstruction(work.typeWork, form, origin, work.unit);
    return ok(scalarEmbeddingOf(form, "value"));
  }
  const selected = selectNativeSumPayload(deps, from, to, null, origin, work);
  if (selected === null || selected.kind === "refused") return selected;
  if (selected.value === "unavailable") return null;
  const retained = admitTypePublicationStep(work.typeWork, 1, 1);
  if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
  return ok({ kind: "native-sum", injection: selected.value });
}
