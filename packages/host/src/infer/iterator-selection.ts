import type { Diagnostic, ErrorValue, Result, UnitRequest } from "../diag/contract.js";
import type { Origin, TyId } from "../ids/contract.js";
import type { HirIteratorCall } from "../ir-hir/contract.js";
import type { IteratorCallDecision, IteratorCallRequest, IteratorDecision, ProtocolConstraint, ReadyIteratorCall } from "../ir-infer/contract.js";
import { admitTypePublicationStep, readSignature, readType, refuseTypeConstruction } from "../ir-types/index.js";
import type { GroupConstraints, GroupSolution, InferDeps, InferPaused, InferStep, SolveRequest, IteratorSolveContinuation } from "./contract.js";
import type { SolveFrame } from "./solve-pause.js";
import { callerDefect, notInferredYet } from "./frontier.js";
import { issueIteratorSolve } from "./solve-pause.js";

type Step<State> = InferStep<GroupSolution, SolveRequest, InferPaused<State>>;
type Refusal = Extract<Result<never>, { readonly kind: "refused" }>;

export function selectIteration<State>(frame: SolveFrame<InferDeps<State>, GroupConstraints>, constraint: ProtocolConstraint, origin: Origin,
  unit: UnitRequest, hand: () => readonly Diagnostic[], finish: (answer: IteratorDecision | ErrorValue) => Step<State>,
  refuse: (failure: Refusal) => Step<State>): Step<State> {
  const { occurrence } = constraint;
  const { deps } = frame;
  const { typeWork } = deps;
  const paid = admitTypePublicationStep(typeWork, 6);
  if (paid !== null) return refuse(refuseTypeConstruction(typeWork, paid, origin, unit));
  const loop = deps.checkedNodeOf({ kind: "body", value: occurrence });
  if (loop?.kind !== "ForOfStatement" || loop.origin !== origin || loop.awaitModifier !== null)
    return callerDefect("SolveGroup", "iteration requires its actual synchronous checked loop");
  const selected = loop.tsonic.iteration;
  if (selected.kind !== "available" || selected.value.mechanism.kind !== "synchronous-iterator-protocol"
    || selected.value.iterable !== constraint.subject || selected.value.element !== constraint.result
    || selected.value.subject !== loop.expression.id || selected.value.mechanism.source !== constraint.subject)
    return callerDefect("SolveGroup", "iteration requires its actual checked subject and element");
  const { execution } = selected.value.mechanism;
  if (execution.kind !== "selected")
    return callerDefect("SolveGroup", "iteration can only open actual selected calls");

  function read(role: IteratorCallRequest["role"], callOf: () => HirIteratorCall, receiver: TyId, optional: boolean,
    next: (decision: IteratorCallDecision, source: ReadyIteratorCall) => Step<State>): Step<State> {
    const requestWork = admitTypePublicationStep(typeWork, 2, 6);
    if (requestWork !== null) return refuse(refuseTypeConstruction(typeWork, requestWork, origin, unit));
    const original = callOf();
    const request: IteratorCallRequest = { occurrence, role, origin };
    const continuation: IteratorSolveContinuation<State> = { resume: answer => {
      const returned = admitTypePublicationStep(typeWork, 4);
      if (returned !== null) return refuse(refuseTypeConstruction(typeWork, returned, origin, unit));
      if (answer.kind !== "iterator-call")
        return callerDefect("ResumeSolveGroup", "iteration requires its selected call before projecting its result");
      if ((answer.value === "applied" ? answer.call.selection : answer.selection) !== request)
        return callerDefect("ResumeSolveGroup", "iteration requires the actual pending role answer");
      if (answer.value === "unavailable")
        return notInferredYet("SolveGroup", `the selected iterator ${role} declaration and receiver bindings`, origin);
      const { call, signature } = answer;
      if (call.original !== original || call.receiver !== receiver || call.optional !== optional
        || answer.origin.request !== call.unit || answer.origin.position.kind !== "result"
        || call.endpoint.declaration !== original.declaration.owner || call.request.definition !== call.endpoint.declaration
        || call.request.endpoint !== call.endpoint.role || call.request.bindings.kind !== "instantiated"
        || call.unit.query !== "declaredSignatureOf")
        return callerDefect("ResumeSolveGroup", "iteration requires the actual completed selected method signature");
      const recordWork = admitTypePublicationStep(typeWork, answer.error === null ? 6 : 3, answer.error === null ? 1 : 3);
      if (recordWork !== null) return refuse(refuseTypeConstruction(typeWork, recordWork, origin, unit));
      if (answer.error !== null) return finish({ kind: "error", causes: [{ kind: "unit", unit: answer.origin }] });
      if (signature.kind !== "call" || signature.declaration !== call.endpoint.declaration || readSignature(deps.types, signature.id) !== signature)
        return callerDefect("ResumeSolveGroup", "iteration requires the actual applied call signature");
      for (let position = 0; position < signature.parameters.length; position += 1) {
        const formalWork = admitTypePublicationStep(typeWork);
        if (formalWork !== null) return refuse(refuseTypeConstruction(typeWork, formalWork, origin, unit));
        const formal = signature.parameters[position];
        if (formal === undefined || formal.kind !== "rest" && !formal.acceptsOmission)
          return callerDefect("ResumeSolveGroup", "iteration must retain its actual zero-operand call geometry");
      }
      const bindings = call.request.bindings.bindings;
      const expected = readSignature(deps.types, original.signature);
      if (signature === expected) return next({ endpoint: call.endpoint, signature: signature.id, bindings }, answer);
      if (signature.result === expected.result)
        return callerDefect("ResumeSolveGroup", "iteration requires its actual checked callable signature");
      const project = admitTypePublicationStep(typeWork, 2, 5);
      if (project !== null) return refuse(refuseTypeConstruction(typeWork, project, origin, unit));
      if (readType(deps.types, signature.result).kind !== "alias-application")
        return callerDefect("ResumeSolveGroup", "iteration requires the actual applied result type");
      const projected: IteratorSolveContinuation<State> = { resume: result => {
        const before = admitTypePublicationStep(typeWork, 4);
        if (before !== null) return refuse(refuseTypeConstruction(typeWork, before, origin, unit));
        if (result.kind !== "iterator-result" || result.request !== answer || result.signature !== expected)
          return callerDefect("ResumeSolveGroup", "iteration requires the actual pending alias result projection");
        return next({ endpoint: call.endpoint, signature: result.signature.id, bindings }, result);
      } };
      const pending = issueIteratorSolve(deps, { kind: "iterator-result", request: answer }, projected);
      return { kind: "paused", paused: pending, requests: pending.requests, earned: hand() };
    } };
    const pending = issueIteratorSolve(deps, { kind: "iterator-call", request }, continuation);
    return { kind: "paused", paused: pending, requests: pending.requests, earned: hand() };
  }

  const receiver = selected.value.iterable;
  return read("acquire", () => execution.acquire, receiver, false, (acquire, acquireSource) => {
    const pairWork = admitTypePublicationStep(typeWork, 2);
    if (pairWork !== null) return refuse(refuseTypeConstruction(typeWork, pairWork, origin, unit));
    const iterator = readSignature(deps.types, acquire.signature).result;
    return read("next", () => execution.next, iterator, false, (next, nextSource) => {
      const closeWork = admitTypePublicationStep(typeWork, 1, 2);
      if (closeWork !== null) return refuse(refuseTypeConstruction(typeWork, closeWork, origin, unit));
      const close = execution.close;
      const complete = (selected: IteratorDecision["close"], closeSource: ReadyIteratorCall | null): Step<State> => {
        const lookup = admitTypePublicationStep(typeWork, 1 + occurrence.body.length);
        if (lookup !== null) return refuse(refuseTypeConstruction(typeWork, lookup, origin, unit));
        let sites = frame.iteratorEvidence?.get(occurrence.body);
        const retained = admitTypePublicationStep(typeWork, 2, 2 + (sites === undefined ? 2 : 0) + (frame.iteratorEvidence === null ? 1 : 0));
        if (retained !== null) return refuse(refuseTypeConstruction(typeWork, retained, origin, unit));
        if (sites === undefined) {
          sites = new Map();
          (frame.iteratorEvidence ??= new Map()).set(occurrence.body, sites);
        }
        sites.set(occurrence.node, { acquire: acquireSource, next: nextSource, close: closeSource });
        return finish({ receiver, acquire, next, close: selected });
      };
      if (close.kind === "none") return complete(null, null);
      return read("close", () => close.call, iterator, close.kind === "optional", (call, source) =>
        complete({ optional: close.kind === "optional", call }, source));
    });
  });
}
