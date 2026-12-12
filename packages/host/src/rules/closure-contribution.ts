import type { ClosureCaptureEvidence, ClosureContributionScheme, InferenceValue } from "../ir-infer/contract.js";
import { admitTypePublicationStep, internType, refuseTypeConstruction } from "../ir-types/index.js";
import type { RulesDeps } from "./contract.js";
import { mergeErrors, validateValue } from "./errors.js";
import { callerDefect } from "./frontier.js";
import { variableOf } from "./schemes.js";

export function closureScheme(deps: RulesDeps): ClosureContributionScheme {
  return {
    enumerate: ({ constraint, group, reference, evidence, origin, contextual }, work) => {
      const { occurrence } = constraint;
      const start = admitTypePublicationStep(work.typeWork, 3, 4);
      if (start !== null) return refuseTypeConstruction(work.typeWork, start, origin, work.unit);
      const result = variableOf(deps, constraint.result, occurrence, group);
      if (result === null || evidence.length !== constraint.captures.length + 2)
        return callerDefect("closure creation needs one owned result and its actual callable, completion and captures", origin);
      const reads = new Set<number>();
      for (const [index, row] of evidence.entries()) {
        const read = admitTypePublicationStep(work.typeWork, 2);
        if (read !== null) return refuseTypeConstruction(work.typeWork, read, origin, work.unit);
        const expected = index === 0 ? constraint.callable : index === 1 ? constraint.completion : constraint.captures[index - 2]?.type;
        if (row.value.type !== expected) return callerDefect("closure inputs must retain the actual settled source roles", origin);
        const variable = variableOf(deps, row.value.type, occurrence, group);
        if (variable === result) return callerDefect("closure creation does not read its own result", origin);
        if (variable !== null && !reads.has(variable)) {
          const retain = admitTypePublicationStep(work.typeWork, 1, 2);
          if (retain !== null) return refuseTypeConstruction(work.typeWork, retain, origin, work.unit);
          reads.add(variable);
        }
      }
      for (const formal of contextual) {
        const paid = admitTypePublicationStep(work.typeWork, 2, 2);
        if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, origin, work.unit);
        const variable = variableOf(deps, formal.type, occurrence, group);
        if (variable === null || variable === result || formal.local.body !== constraint.created)
          return callerDefect("a closure input requires its actual child's open formal slot", origin);
        reads.add(variable);
      }
      return { kind: "ok", diagnostics: [], value: [{ key: { node: occurrence, candidate: null, role: { kind: "construction" } },
        reads: [...reads].sort((left, right) => left - right), bounds: [result], constraint: reference }] };
    },
    evaluate: ({ constraint, evidence, reads, contribution, origin, contextual }, work) => {
      const before = admitTypePublicationStep(work.typeWork, 1, 2);
      if (before !== null) return refuseTypeConstruction(work.typeWork, before, origin, work.unit);
      const { occurrence } = constraint;
      const result = variableOf(deps, constraint.result, occurrence, null);
      if (result === null || contribution.bounds.length !== 1 || contribution.bounds[0] !== result)
        return callerDefect("closure construction needs its actual declared result pressure", origin);
      const finals = new Map<number, InferenceValue>();
      for (const final of reads) {
        const paid = admitTypePublicationStep(work.typeWork, 1, 1);
        if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, origin, work.unit);
        if (finals.has(final.variable)) return callerDefect("closure construction received a repeated finalized input", origin);
        finals.set(final.variable, final);
      }
      const actual: InferenceValue[] = [];
      for (const row of evidence) {
        const paid = admitTypePublicationStep(work.typeWork, 2, 1);
        if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, origin, work.unit);
        const variable = variableOf(deps, row.value.type, occurrence, null);
        const received = variable === null ? row : finals.get(variable);
        if (received === undefined) return callerDefect("closure construction requires its finalized completion and each actual capture", origin);
        validateValue(deps, received);
        actual.push(received);
      }
      for (const formal of contextual) {
        const paid = admitTypePublicationStep(work.typeWork, 2, 1);
        if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, origin, work.unit);
        const variable = variableOf(deps, formal.type, occurrence, null);
        const received = variable === null ? undefined : finals.get(variable);
        if (received === undefined || formal.local.body !== constraint.created)
          return callerDefect("closure construction must not place a child before every contextual input", origin);
        if (received.error !== null) actual.push(received);
      }
      const error = mergeErrors(actual);
      if (error !== null) {
        const retained = admitTypePublicationStep(work.typeWork, 1, 7);
        if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
        const type = internType(deps.types, { kind: "error" });
        return { kind: "ok", diagnostics: [], value: { selectedCandidate: null, decision: { kind: "error", error }, bounds: [{
          variable: result, contribution: contribution.key, kind: "producer", error,
          value: { type, component: { kind: "body", value: occurrence }, category: { kind: "dynamic" },
            numeric: null, sum: null, nominal: null, pointer: null },
        }] } };
      }
      const completion = actual[1];
      if (completion === undefined) return callerDefect("closure formation needs its actual settled completion", origin);
      const paid = admitTypePublicationStep(work.typeWork, 1, 2);
      if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, origin, work.unit);
      const captures: ClosureCaptureEvidence[] = [];
      for (let index = 0; index < constraint.captures.length; index += 1) {
        const paid = admitTypePublicationStep(work.typeWork, 1, 1);
        if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, origin, work.unit);
        const row = constraint.captures[index];
        const capture = actual[index + 2];
        if (row === undefined || capture === undefined) return callerDefect("the actual closure capture positions must be dense", origin);
        captures.push({ local: row.local, reassignable: row.reassignable, incoming: row.incoming, value: capture.value });
      }
      return { kind: "closure-placement", completion: completion.value.type, captures, complete: selected => {
        if (selected.kind === "refused") return selected;
        const retained = admitTypePublicationStep(work.typeWork, 1, 7);
        if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
        const decision = selected.value;
        const type = decision.kind === "decided" ? decision.decision.carrier : decision.deferred.result;
        return { kind: "ok", diagnostics: selected.diagnostics, value: { selectedCandidate: null,
          decision: decision.kind === "decided" ? { kind: "closure", closure: decision.decision } : decision,
          bounds: [{ variable: result, contribution: contribution.key, kind: "producer", error: null,
            value: { type, component: { kind: "body", value: occurrence }, category: { kind: "known", category: "callable" },
              numeric: null, sum: null, nominal: null, pointer: null } }] } };
      } };
    },
  };
}
