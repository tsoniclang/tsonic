import type { ConstraintScheme, DefaultConstraint, EqualityConstraint, EqualityContributionScheme, InferenceValue, VariableBound, VariableRule } from "../ir-infer/contract.js";
import type { CategoryEvidence } from "../ir-types/contract.js";
import { admitTypePublicationStep, internType, isNativeIntegerPrimitive, nativeIntegerGeometryOf, optionalValueDomainOf, readType, refuseTypeConstruction } from "../ir-types/index.js";
import type { RulesDeps } from "./contract.js";
import type { TypePublicationStop } from "../ir-types/contract.js";
import { fitsFloat64, nativeNumericLiteralFit } from "./embed.js";
import { storageRefusal } from "./errors.js";
import { callerDefect, notDecidedYet } from "./frontier.js";
import { variableOf } from "./schemes.js";

export function literalVariableRule(deps: RulesDeps): VariableRule {
  return {
    finalize: input => {
      const { variable, default: fallback } = input;
      if (variable.kind !== "literal" || fallback?.rule !== "literal-native-default"
        || fallback.variable !== variable.id || fallback.occurrence.body !== variable.occurrence.body
        || fallback.occurrence.node !== variable.occurrence.node)
        return callerDefect("a literal default requires its actual checked occurrence and inference variable", null);
      if (input.producers.length !== 0 || input.declaredConstraint !== null || input.declaredDefault !== null
        || input.demands.some(demand => demand.contribution.role.kind !== "equality" || demand.contribution.role.direction !== "left-to-right"))
        return notDecidedYet("a literal default with separately supplied bounds", null);
      const authored = variable.value;
      if (authored.kind !== "number" && authored.kind !== "bigint" || (authored.kind === "number") !== (fallback.type === null))
        return callerDefect("a numeric literal default must keep its own source carrier policy", null);
      const required = input.demands[0];
      if (required !== undefined) {
        const intrinsic = required.value.category.kind === "known" && required.value.category.category === "bigint";
        const category: CategoryEvidence = { kind: "known", category: intrinsic ? "bigint" : "number" };
        return { kind: "ok", diagnostics: [], value: { error: null, value: {
          type: required.value.type, component: { kind: "body", value: variable.occurrence }, category,
          numeric: intrinsic ? null : { kind: "literal", producer: variable.occurrence, category, authored }, nominal: null, sum: null, pointer: null,
        } } };
      }
      if (authored.kind === "bigint") {
        if (fallback.type === null) return callerDefect("a bigint literal default requires its original checked carrier", null);
        return { kind: "ok", diagnostics: [], value: { error: null, value: {
          type: fallback.type, component: { kind: "body", value: variable.occurrence }, category: { kind: "known", category: "bigint" },
          numeric: null, nominal: null, sum: null, pointer: null,
        } } };
      }
      const integral = !authored.value.negativeZero && /^[+-]?(?:[0-9][0-9_]*|0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+)$/u.test(authored.token);
      if (integral) {
        const geometry = nativeIntegerGeometryOf("int64", deps.selectedNativeFacts, () => true);
        if (geometry.kind !== "integer") return callerDefect("the signed integral literal default requires the actual int64 domain", null);
        const { numerator, denominator, negativeZero } = authored.value;
        if (denominator !== 1n || negativeZero) return callerDefect("an authored integral token must retain its exact integral value", null);
        if (numerator < geometry.minimum || numerator > geometry.maximum)
          return notDecidedYet("an authored integral literal outside its selected int64 range", null);
      } else if (!fitsFloat64(deps, authored.value)) {
        return notDecidedYet("an authored fractional or exponent literal without an exact native Float64 fit", null);
      }
      const type = internType(deps.types, { kind: "primitive", primitive: integral ? "int64" : "float64" });
      const category: CategoryEvidence = { kind: "known", category: "number" };
      return { kind: "ok", diagnostics: [], value: { error: null, value: {
        type, component: { kind: "body", value: variable.occurrence }, category,
        numeric: { kind: "literal", producer: variable.occurrence, category, authored },
        nominal: null, sum: null, pointer: null,
      } } };
    },
    check: (input, work) => {
      if (input.variable.kind !== "literal" || input.variable.value.kind !== "number" && input.variable.value.kind !== "bigint" || input.bound.kind !== "demand"
        || input.bound.contribution.role.kind !== "equality" || input.bound.contribution.role.direction !== "left-to-right")
        return notDecidedYet("a separate bound on a literal with a native default", null);
      const { origin } = input;
      if (input.final.value.type !== input.bound.value.type)
        return storageRefusal(origin, "carrier-conflict");
      const stopped = admitTypePublicationStep(work.typeWork);
      if (stopped !== null) return refuseTypeConstruction(work.typeWork, stopped, origin, work.unit);
      const type = readType(deps.types, input.final.value.type);
      if (type.kind !== "primitive" && !(type.kind === "intrinsic" && type.intrinsic === "bigint"))
        return callerDefect("a literal storage demand names its selected numeric carrier", origin);
      let literal = input.variable.value;
      if (literal.kind === "number" && literal.value.negativeZero && literal.value.numerator === 0n
        && type.kind === "primitive" && isNativeIntegerPrimitive(type.primitive)) {
        const admitted = admitTypePublicationStep(work.typeWork, 1, 2);
        if (admitted !== null) return refuseTypeConstruction(work.typeWork, admitted, origin, work.unit);
        literal = { ...literal, value: { ...literal.value, negativeZero: false } };
      }
      const fit = nativeNumericLiteralFit(deps, literal, input.final.value.type, work);
      if (fit !== null && typeof fit !== "string") return refuseTypeConstruction(work.typeWork, fit, origin, work.unit);
      if (fit !== "literal-fit")
        return storageRefusal(origin, "inexact-literal");
      return { kind: "ok", value: { kind: "satisfied", embedding: { kind: "identity" } }, diagnostics: [] };
    },
  };
}

export function storageEqualityScheme(deps: RulesDeps): EqualityContributionScheme {
  const operands = (left: InferenceValue | undefined, right: InferenceValue | undefined, constraint: EqualityConstraint) => {
    if (left?.value.type !== constraint.left || right?.value.type !== constraint.right)
      return callerDefect("an equality has the actual operand and literal storage positions", null);
    return { left, right };
  };
  return {
    enumerate: ({ constraint, group, variables, reference, evidence }) => {
      operands(evidence[0], evidence[1], constraint);
      const from = variableOf(deps, constraint.left, constraint.occurrence, group);
      const into = variableOf(deps, constraint.right, constraint.occurrence, group);
      if (into === null || variables[into]?.kind !== "literal")
        return callerDefect("a storage equality must bound the actual owned literal variable", null);
      return { kind: "ok", diagnostics: [], value: [{
        key: { node: constraint.occurrence, candidate: null, role: { kind: "equality", direction: "left-to-right" } },
        reads: from === null ? [] : [from], bounds: [into], constraint: reference,
      }] };
    },
    evaluate: ({ constraint, contribution, reads, evidence, origin }, work) => {
      const positions = operands(evidence[0], evidence[1], constraint);
      const from = variableOf(deps, constraint.left, constraint.occurrence, null);
      const into = variableOf(deps, constraint.right, constraint.occurrence, null);
      const source = from === null ? positions.left : reads.find(row => row.variable === from);
      if (source === undefined || into === null) return callerDefect("a storage equality needs its actual finalized operand", null);
      const destination = contribution.bounds.length === 0 ? reads.find(row => row.variable === into) : null;
      if (destination === undefined || contribution.bounds.length !== 0 &&
        (contribution.bounds.length !== 1 || contribution.bounds[0] !== into))
        return callerDefect("a storage equality retains its actual destination variable", null);
      const error = source.error ?? destination?.error ?? null;
      if (error !== null)
        return { kind: "ok", diagnostics: [], value: { bounds: [], selectedCandidate: null, decision: { kind: "error", error } } };
      let selected = source.value;
      let stopped: TypePublicationStop | null = constraint.sourceView === "optional-present" ? admitTypePublicationStep(work.typeWork) : null;
      if (stopped !== null) return refuseTypeConstruction(work.typeWork, stopped, origin(), work.unit);
      const offered = readType(deps.types, selected.type);
      const usePresent = constraint.sourceView === "optional-present"
        || (constraint.sourceView === "scalar-equality" || constraint.sourceView === "destination-literal") && offered.kind === "optional";
      let native: boolean;
      if (usePresent) {
        const domain = optionalValueDomainOf(offered, type =>
          (stopped ??= admitTypePublicationStep(work.typeWork)) === null ? readType(deps.types, type) : null,
        (steps, records) => (stopped ??= admitTypePublicationStep(work.typeWork, steps, records)) === null);
        if (stopped !== null) return refuseTypeConstruction(work.typeWork, stopped, origin(), work.unit);
        native = domain.kind === "optional-value" && domain.payload !== "pointer" && domain.payload !== "callable"
          && (domain.payload === "float64" || isNativeIntegerPrimitive(domain.payload));
        if (native && domain.kind === "optional-value") {
          const retained = admitTypePublicationStep(work.typeWork, 1, 2);
          if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin(), work.unit);
          selected = { type: domain.present, component: selected.component, category: { kind: "known", category: "number" },
            numeric: null, nominal: null, sum: null, pointer: null };
        }
      } else if (offered.kind === "literal" && offered.value.kind === "bigint" && constraint.sourceView !== "destination-literal") {
        const read = admitTypePublicationStep(work.typeWork);
        if (read !== null) return refuseTypeConstruction(work.typeWork, read, origin(), work.unit);
        const base = readType(deps.types, offered.base);
        native = base.kind === "intrinsic" && base.intrinsic === "bigint";
        if (native) {
          const retained = admitTypePublicationStep(work.typeWork, 1, 1);
          if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin(), work.unit);
          selected = { ...selected, type: offered.base };
        }
      } else {
        native = offered.kind === "primitive" && (isNativeIntegerPrimitive(offered.primitive) || offered.primitive === "float64")
          || offered.kind === "intrinsic" && offered.intrinsic === "bigint";
      }
      const bounds: readonly VariableBound[] = native && destination === null
        ? [{ contribution: contribution.key, variable: into, kind: "demand", value: selected, error: null }]
        : [];
      return { kind: "ok", diagnostics: [], value: { bounds, selectedCandidate: null,
        decision: { kind: "eq", equivalent: destination === null ? native
          : (!usePresent || native) && selected.type === destination.value.type } } };
    },
  };
}

export const defaultScheme: ConstraintScheme<DefaultConstraint> = {
  enumerate: ({ constraint, reference, variables }) => {
    if (constraint.rule === "signature-producers") {
      const variable = variables[constraint.variable];
      if (constraint.type === null || variable?.kind !== "signature" || variable.signature.part.kind !== "return")
        return callerDefect("a no-value default requires its actual signature result variable and checked type", null);
    } else {
      const variable = variables[constraint.variable];
      if (constraint.rule !== "literal-native-default" || variable?.kind !== "literal"
        || (variable.value.kind === "number") !== (constraint.type === null))
        return notDecidedYet("a default other than an unannotated native literal", null);
    }
    return { kind: "ok", diagnostics: [], value: [{
      key: { node: constraint.occurrence, candidate: null, role: { kind: "default" } },
      reads: [constraint.variable], bounds: [], constraint: reference,
    }] };
  },
  evaluate: ({ constraint, reads }) => {
    const [selected] = reads;
    if (reads.length !== 1 || selected?.variable !== constraint.variable)
      return callerDefect("a default decision reads its own finalized variable", null);
    if (constraint.rule === "signature-producers" && (selected.error !== null || selected.value.type !== constraint.type))
      return callerDefect("a no-value result decision keeps the actual checked completion", null);
    return { kind: "ok", diagnostics: [], value: { bounds: [], selectedCandidate: null,
      decision: selected.error === null ? { kind: "default", type: selected.value.type } : { kind: "error", error: selected.error },
    } };
  },
};
