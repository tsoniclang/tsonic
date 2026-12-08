import type { Diagnostic, ErrorValue, Result, UnitRequest } from "../diag/contract.js";
import type { Origin, TyId } from "../ids/contract.js";
import type { HirIteratorCall, HirIteratorRead, HirIteratorResultArm } from "../ir-hir/contract.js";
import type { IteratorCallDecision, IteratorCallRequest, IteratorDecision, MemberDecision, MemberRuleCompletion, MemberRuleStep, MemberTypeAnswer, MemberTypeNeed,
  ProtocolConstraint, ReadyIteratorCall, ReadyIteratorMember } from "../ir-infer/contract.js";
import { checkedOrdinaryInstanceField } from "../ir-hir/index.js";
import { admitTypePublicationStep, prepareClassBindings, projectBindingScope, readSignature, readType, refuseTypeConstruction } from "../ir-types/index.js";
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

  function physicalField(proof: Extract<ReadyIteratorMember, { readonly kind: "property" }>): Result<MemberDecision | null> {
    const stop = admitTypePublicationStep(typeWork, 5);
    if (stop !== null) return refuseTypeConstruction(typeWork, stop, origin, unit);
    const { receiver, original } = proof.input;
    const carrier = readType(deps.types, receiver);
    const actual = deps.checkedNodeOf({ kind: "item", value: original.declaration });
    const member = proof.inventory.members[proof.ordinal];
    if (actual?.kind !== "PropertyDeclaration") return { kind: "ok", value: null, diagnostics: [] };
    if (carrier.kind !== "declared" || carrier.facet !== "instance" || carrier.extent !== null ||
      actual.tsonic.declaration.kind !== "definition" || actual.tsonic.declaration.definition !== original.declaration.owner || member?.kind !== "property" ||
      member.readOrigins.length !== 1 || member.readOrigins[0]?.kind !== "declared" ||
      member.readOrigins[0].declaration !== original.declaration.owner)
      return notInferredYet("SolveGroup", "a physical field on the actual selected iterator result", origin);
    const owner = deps.itemOf(carrier.definition);
    if ((owner.kind !== "ClassDeclaration" && owner.kind !== "ClassExpression") || owner.tsonic.definition !== carrier.definition)
      return notInferredYet("SolveGroup", "the actual declaring class of an iterator result field", origin);
    let refused = null;
    const physical = checkedOrdinaryInstanceField(owner, actual, work => (refused = admitTypePublicationStep(typeWork, work)) === null);
    if (refused !== null) return refuseTypeConstruction(typeWork, refused, origin, unit);
    if (!physical) return notInferredYet("SolveGroup", "an ordinary instance field for an iterator result read", origin);
    const admit = (work = 1, records = 0) => admitTypePublicationStep(typeWork, work, records);
    const bindings = prepareClassBindings(constraint.bindings, deps.bindingScopeOf, admit, text => callerDefect("SolveGroup", text))(
      receiver, carrier.definition, carrier.arguments);
    if ("kind" in bindings) return refuseTypeConstruction(typeWork, bindings, origin, unit);
    const projected = projectBindingScope(bindings, deps.bindingScopeOf(original.declaration.owner), admit);
    if (projected.kind !== "complete") return refuseTypeConstruction(typeWork, projected.stop, origin, unit);
    if (projected.value === null) return callerDefect("SolveGroup", "an iterator field requires its actual declaration bindings");
    const retained = admit(4, 6);
    if (retained !== null) return refuseTypeConstruction(typeWork, retained, origin, unit);
    return { kind: "ok", value: { key: member.key, origins: member.origins, selectedDeclarations: [original.declaration.owner],
      primary: original.declaration.owner, bindings: projected.value, read: original.type, write: null, getter: null, setter: null,
      location: { kind: "data", receiver: "by-reference", check: { kind: "none" } } }, diagnostics: [] };
  }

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
      const pending = issueIteratorSolve(deps, occurrence, { kind: "iterator-result", request: answer }, projected);
      return { kind: "paused", paused: pending, requests: pending.requests, earned: hand() };
    } };
    const pending = issueIteratorSolve(deps, occurrence, { kind: "iterator-call", request }, continuation);
    return { kind: "paused", paused: pending, requests: pending.requests, earned: hand() };
  }

  function readResults(arms: readonly HirIteratorResultArm[], next: ReadyIteratorCall,
    complete: (reads: readonly ReadyIteratorMember[], decisions: IteratorDecision["reads"]) => Step<State>): Step<State> {
    const retain = admitTypePublicationStep(typeWork, 3, 5);
    if (retain !== null) return refuse(refuseTypeConstruction(typeWork, retain, origin, unit));
    const reads: ReadyIteratorMember[] = [];
    const decisions: IteratorDecision["reads"][number][] = [];
    const work = { typeWork, unit };
    function readArm(start: number): Step<State> {
      for (let position = start; position < arms.length; ++position) {
        const header = admitTypePublicationStep(typeWork, 4);
        if (header !== null) return refuse(refuseTypeConstruction(typeWork, header, origin, unit));
        const arm = arms[position];
        if (arm === undefined) return callerDefect("SolveGroup", "a selected iterator must retain each next-result alternative");
        const done = arm.done;
        const first = done.kind === "read" ? done.member : arm.value;
        if (first !== null) return inventoryOf(position, arm, done.kind === "read" ? "done" : "value", first);
      }
      return complete(reads, decisions);
    }
    function inventoryOf(position: number, arm: HirIteratorResultArm, member: "done" | "value", original: HirIteratorRead): Step<State> {
      const begin = admitTypePublicationStep(typeWork, 2, 6);
      if (begin !== null) return refuse(refuseTypeConstruction(typeWork, begin, origin, unit));
      const receiver = arm.type;
      const request: MemberTypeNeed = { kind: "membersOf", request: receiver };
      const continuation: IteratorSolveContinuation<State> = { resume: answer => {
        const checked = admitTypePublicationStep(typeWork, 4);
        if (checked !== null) return refuse(refuseTypeConstruction(typeWork, checked, origin, unit));
        if (answer.kind !== "membersOf" || answer.request !== receiver || answer.value.receiver !== receiver)
          return callerDefect("ResumeSolveGroup", "an iterator requires the actual inventory of its next-result alternative");
        return readMember(position, arm, answer, member, original);
      } };
      const pending = issueIteratorSolve(deps, occurrence, request, continuation);
      return { kind: "paused", paused: pending, requests: pending.requests, earned: hand() };
    }
    function readMember(position: number, arm: HirIteratorResultArm, inventory: Extract<MemberTypeAnswer, { kind: "membersOf" }>,
      member: "done" | "value", original: HirIteratorRead): Step<State> {
      const selected = admitTypePublicationStep(typeWork, 3, 4);
      if (selected !== null) return refuse(refuseTypeConstruction(typeWork, selected, origin, unit));
      const subject = { next, arm: position, member };
      const input = { subject, receiver: inventory.value.receiver, occurrence, original, origin };
      const settle = (step: MemberRuleStep<MemberRuleCompletion, State>): Step<State> => {
        if (step.kind === "done") {
          if (step.value.kind === "refused") return refuse(step.value);
          const answer = step.value.value;
          if (answer.kind !== "iterator-read") return callerDefect("SolveGroup", "an iterator must complete its selected result read");
          if (answer.value.kind === "error") return finish(answer.value);
          const proof = answer.value;
          const keep = admitTypePublicationStep(typeWork, 7, 3);
          if (keep !== null) return refuse(refuseTypeConstruction(typeWork, keep, origin, unit));
          if (proof.input !== input || proof.inventory !== inventory.value)
            return callerDefect("SolveGroup", "an iterator cannot reuse another result member's proof");
          if (proof.kind === "getter") {
            const applied = admitTypePublicationStep(typeWork, 4, 1);
            if (applied !== null) return refuse(refuseTypeConstruction(typeWork, applied, origin, unit));
            const { qualified, signatureId } = proof.getter;
            const artifact = qualified.request.bindings;
            if (artifact.kind !== "instantiated") return callerDefect("SolveGroup", "an iterator getter needs its actual receiver bindings");
            decisions.push({ kind: "getter", arm: position, member,
              getter: { endpoint: qualified.endpoint, signature: signatureId, bindings: artifact.bindings } });
          } else {
            const field = physicalField(proof);
            if (field.kind === "refused") return refuse(field);
            if (field.value === null) decisions.push({ kind: "declared-property", arm: position, member });
            else {
              const owned = admitTypePublicationStep(typeWork, 3, 1);
              if (owned !== null) return refuse(refuseTypeConstruction(typeWork, owned, origin, unit));
              decisions.push({ kind: "field", arm: position, member, field: { decision: field.value, getter: null, setter: null } });
            }
          }
          reads.push(proof);
          if (member === "done") {
            const field = admitTypePublicationStep(typeWork);
            if (field !== null) return refuse(refuseTypeConstruction(typeWork, field, origin, unit));
            const value = arm.value;
            if (value !== null) return readMember(position, arm, inventory, "value", value);
          }
          return readArm(position + 1);
        }
        const suspend = admitTypePublicationStep(typeWork, 2, 6);
        if (suspend !== null) return refuse(refuseTypeConstruction(typeWork, suspend, origin, unit));
        const request = step.requests[0];
        if (step.requests.length !== 1 || request === undefined || request.kind === "membersOf")
          return callerDefect("SolveGroup", "an iterator member needs only its reached type or getter request");
        const continuation: IteratorSolveContinuation<State> = { resume: answer => {
          const result = admitTypePublicationStep(typeWork, 1, 1);
          if (result !== null) return refuse(refuseTypeConstruction(typeWork, result, origin, unit));
          if (answer.kind !== request.kind)
            return callerDefect("ResumeSolveGroup", "an iterator member needs the answer to its actual request");
          return settle(deps.rules.resumeMember(step.paused, [answer], work));
        } };
        const pending = issueIteratorSolve(deps, occurrence, request, continuation);
        return { kind: "paused", paused: pending, requests: pending.requests, earned: hand() };
      };
      return settle(deps.rules.iteratorMember(input, inventory, work));
    }
    return readArm(0);
  }

  const receiver = selected.value.iterable;
  return read("acquire", () => execution.acquire, receiver, false, (acquire, acquireSource) => {
    const pairWork = admitTypePublicationStep(typeWork, 2);
    if (pairWork !== null) return refuse(refuseTypeConstruction(typeWork, pairWork, origin, unit));
    const iterator = readSignature(deps.types, acquire.signature).result;
    return read("next", () => execution.next, iterator, false, (next, nextSource) => readResults(execution.resultArms, nextSource, (reads, decisions) => {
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
        sites.set(occurrence.node, { acquire: acquireSource, next: nextSource, reads, close: closeSource });
        return finish({ receiver, acquire, next, reads: decisions, close: selected });
      };
      if (close.kind === "none") return complete(null, null);
      return read("close", () => close.call, iterator, close.kind === "optional", (call, source) =>
        complete({ optional: close.kind === "optional", call }, source));
    }));
  });
}
