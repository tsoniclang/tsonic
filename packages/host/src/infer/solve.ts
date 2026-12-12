import type { Cause, Diagnostic, ErrorValue, Result, UnitAnswerPosition, UnitRequest } from "../diag/contract.js";
import type { BodyId, DefId, NodeId, NodeRef, SigId, TyId } from "../ids/contract.js";
import { checkedExecutionChannelsOf } from "../ir-hir/index.js";
import type { HirBody, HirCandidate, HirNode } from "../ir-hir/contract.js";
import type {
  AppliedAccessorSelection, NominalSelection, AtomicContribution, BoundMemberStorage, BoundMethodCallee, Constraint, ConstraintDecision, ConstraintSet, ContributionOutcome, DefaultConstraint, DetectedFlowContribution, FinalVariable, InferenceGroup,
  BodyTyping, CallOfferPressure, CaptureRow, ClosurePlacementPressure, ConstructionOf, ConstructionTarget, ConstructionTargetPressure, ContextualFormalSlot, InferenceValue, InferenceVariable, InferredPartType, MemberRuleCompletion, MemberRuleStep, NativeMethodOf, NativeCallOfferPressure, OperatorQualification, FlowQualification, ReadReferenceArgument, ReadyMemberSelection, SolvedConstraint,
} from "../ir-infer/contract.js";
import type { ClosureSolveContinuation, GroupConstraints, GroupSolution, InferDeps, InferPaused, InferStep, PlacementAnswer,
  PlacementPaused, ResumeSolveGroup, SelectionConstraintContext, SolveAnswer, SolveGroup, SolveRequest } from "./contract.js";
import { requirePresent, resourceLimitDiagnostic, throwInvariant } from "../diag/index.js";
import { compareContributionKeys, inferredPartKey, inferredPartsOf } from "../ir-infer/index.js";
import { admitTypePublicationStep, internType, internTypeGraph, projectBindingScope, readSignature, readType, refuseTypeConstruction, viewTypes } from "../ir-types/index.js";
import { checkedApiBodyOrdinalOf, checkedCallableBodyOf, checkedClassCallQualifierOf, checkedClassTestOf, checkedNativeArgumentStorageOf, checkedOptionalReferenceReturnOf, checkedReferenceArgumentViewOf, checkedReferenceClass, checkedReferenceFlowOf, checkedSourceBindingFieldOf, ordinaryObjectRepresentation } from "../ir-hir/index.js";
import type { BindingVector, BodyInstance, MemberInventory, TypeBinding, TypePublicationStop, TypeTerm } from "../ir-types/contract.js";
import { encodeKey, tyId } from "../ids/index.js";
import { callerDefect, notInferredYet, validateInferenceLimits } from "./frontier.js";
import { bindingDefaultOf, checkedInferredDefaultFormal, checkedVoidCompletion, isClassStaticInitializer, isLayoutOperand, layoutOperandCompletion, ownSignatureRequest } from "./own-signature.js";
import { bodyCaptureModes } from "./captures.js";
import { issueClosureSolve, issueMemberSolve, takeClassSelectionSolve, takeClosureSolve, takeIteratorSolve, takeMemberSolve, takeOfferSolve } from "./solve-pause.js";
import { selectAuthoredCall } from "./authored-call.js";
import { selectNativeCall } from "./call-application.js";
import { completeGroupSelection, reachedMethodScope, selectAppliedClass, selectCompositeMethod, selectConstructionTarget } from "./construction-target.js";
import { selectIteration } from "./iterator-selection.js";
import type { IteratorCallsOf } from "../ir-infer/contract.js";
import type { ClosurePlacementRequest, Enumerated, Reached, SolveFrame, StorageDependencies } from "./solve-pause.js";
import { planStorageDependencies, retireStorageVertex, updateStorageWait } from "./storage-dependencies.js";

const PORT = "SolveGroup";
const RESUME = "ResumeSolveGroup";
const noConstruction: ConstructionOf = () => null;
const noNativeMethod: NativeMethodOf = () => null;
const noIteratorCalls: IteratorCallsOf = () => null;
const noContextualFormals: readonly ContextualFormalSlot[] = [];

export const solveGroup: SolveGroup = (deps, group, constraints, unit) => {
  validateInferenceLimits(PORT, deps.limits, deps.graph);
  if (unit.key !== group.id) return callerDefect(PORT, "the actual owning inference unit must name this exact group");
  if (constraints.constraints.length !== group.bodies.length)
    return callerDefect(PORT, `${constraints.constraints.length} constraint systems for the ${group.bodies.length} bodies of group ${group.id}`);
  for (const [position, set] of constraints.constraints.entries()) {
    if (set.group !== group.id) return callerDefect(PORT, `the constraint system of ${set.body} belongs to group ${set.group}, not ${group.id}`);
    if (set.body !== group.bodies[position]) return callerDefect(PORT, `constraint system ${position} is of ${set.body}, not of ${String(group.bodies[position])}`);
  }
  if (group.bodies.length === 0) return callerDefect(PORT, "a solve requires a nonempty group");
  return solve(deps, group, constraints, unit);
};

export const resumeSolveGroup: ResumeSolveGroup = (deps, paused, answers) => {
  validateInferenceLimits(RESUME, deps.limits, deps.graph);
  if (paused.kind === "member") return resumeMember(deps, paused, answers);
  if (paused.kind === "closure") {
    const { resume } = takeClosureSolve(deps, paused);
    const [answer] = answers;
    if (answers.length !== 1 || answer?.kind !== "placeSignature")
      return callerDefect(RESUME, "closure creation must receive its actual child placement");
    return resume(answer.value);
  }
  if (paused.kind === "iteration") {
    const pending = takeIteratorSolve(deps, paused);
    const answer = answers[0];
    if (answers.length !== 1 || answer === undefined || answer.kind !== paused.requests[0].kind)
      return callerDefect(RESUME, "iteration must receive its actual next selected call answer");
    return pending.resume(answer);
  }
  if (paused.kind === "class-selection") {
    const pending = takeClassSelectionSolve(deps, paused);
    const answer = answers[0];
    if (answers.length !== 1 || answer === undefined
      || (answer.kind !== "construction-signature" && answer.kind !== "heritageOf" && answer.kind !== "classInterfaceOf")
      || answer.kind !== paused.requests[0].kind)
      return callerDefect(RESUME, "class selection must receive its actual next lexical answer");
    return pending.resume(answer);
  }
  if (paused.kind === "offer") {
    const pending = takeOfferSolve(deps, paused);
    const answer = answers[0];
    if (paused.requests[0].kind !== "declaredSignatureOf" || answers.length !== 1 || answer?.kind !== "declaredSignatureOf")
      return callerDefect(RESUME, "an authored offer must receive only its actual declaration answer");
    return pending.resume(answer.value);
  }
  if (answers.length !== paused.requests.length) return callerDefect(RESUME, `${answers.length} answers for ${paused.requests.length} requests`);
  if (paused.captures.length !== paused.group.bodies.length)
    return callerDefect(RESUME, "the retained capture rows must belong to every actual group body");
  const cuts = paused.readyPlacementOf === null ? null : admitTypePublicationStep(deps.typeWork, 1, 3);
  const refusal = (stop: Exclude<typeof cuts, null>, body: typeof paused.group.bodies[number]): { readonly kind: "done"; readonly value: Result<never> } =>
    ({ kind: "done", value: refuseTypeConstruction(deps.typeWork, stop, deps.hirBody(body).root.origin, paused.unit) });
  if (cuts !== null) return refusal(cuts, present(paused.group.bodies[0], "the placed group body"));
  if (!answers.every(isPlacementAnswer)) return callerDefect(RESUME, "only an actual placement answer may be published");
  const joined: null | {
    requests: GroupSolution["completedPlacement"]["requests"][number][]; answers: GroupSolution["completedPlacement"]["answers"][number][];
  } = paused.readyPlacementOf === null ? null : { requests: [], answers: [] };
  const bodies: BodyTyping[] = [];
  let pending = 0;
  let channelRow = 0;
  for (const [index, body] of paused.group.bodies.entries()) {
    if (joined !== null) {
      const paid = admitTypePublicationStep(deps.typeWork, 1 + body.length, 2);
      if (paid !== null) return refusal(paid, body);
    }
    const early = paused.readyPlacementOf?.(body);
    const request = early?.request ?? present(paused.requests[pending], "the actual signature request");
    const answer = early?.answer ?? present(answers[pending], "the actual signature answer");
    if (early === undefined && paused.requestBodies[pending++] !== body)
      return callerDefect(RESUME, "an answer must retain the actual body order of its placement request");
    if (request.kind !== answer.kind)
      return callerDefect(RESUME, "the signature answer must retain its actual request arm");
    if (joined !== null) { joined.requests.push(request); joined.answers.push(answer); }
    const captures = present(paused.captures[index], "the actual retained Rules capture rows");
    const signature = answer.kind === "placeSignature" ? answer.value.signature : answer.value;
    const channelLookup = paused.suspended === null ? null : admitTypePublicationStep(deps.typeWork);
    if (channelLookup !== null) return refusal(channelLookup, body);
    const row = paused.suspended?.[channelRow];
    if (row?.position === index) {
      channelRow++;
      const admitted = admitTypePublicationStep(deps.typeWork, 2 + body.length, 1);
      if (admitted !== null) return refusal(admitted, body);
      const source = row.source;
      const suspension = source.suspension;
      if (source.body !== body || signature.declaration !== source.owner || suspension === null || suspension.kind === "placed-async" || signature.kind !== "call")
        return callerDefect(RESUME, "a suspended placement must retain its own parametric callable");
      const projected = checkedExecutionChannelsOf(suspension, row.original, signature, viewTypes(deps.types),
        (work, records) => admitTypePublicationStep(deps.typeWork, work, records));
      if (projected.kind === "resource-stop") return refusal(projected.stop, body);
      if (projected.kind === "unavailable") return notInferredYet(RESUME, "the selected body channel of this suspended callable", source.root.origin);
      if (projected.kind === "wrong-channel") return callerDefect(RESUME, "a suspended body channel must project its checked signature");
      bodies.push({ body, captures, ...projected.value });
      continue;
    }
    const completion = signature.kind === "construct" ? present(paused.constructorCompletion ?? undefined,
      "the constructor's actual native void completion") : signature.result;
    bodies.push({ body, captures, signature: signature.id, completion, yielded: null, sent: null });
  }
  if (pending !== answers.length) return callerDefect(RESUME, "every actual placement answer must be used once");
  if (channelRow !== (paused.suspended?.length ?? 0)) return callerDefect(RESUME, "every suspended placement must belong to its actual group body");
  const completedPlacement = joined ?? { requests: paused.requests, answers };
  return { kind: "done", value: { kind: "ok", value: { solution: { group: paused.group.id, variables: paused.variables,
    constraints: paused.solved, checks: paused.checks, bodies }, contributions: paused.contributions,
    positions: paused.positions, emissions: paused.emissions, memberInventories: paused.memberInventories,
    constructionOf: paused.constructionOf, nativeMethodOf: paused.nativeMethodOf, iteratorCallsOf: paused.iteratorCallsOf, completedPlacement }, diagnostics: [] } };
};

function isPlacementAnswer(answer: SolveAnswer): answer is PlacementAnswer {
  return answer.kind === "placeSignature" || answer.kind === "declaredSignatureOf";
}

type Frame<State> = SolveFrame<InferDeps<State>, GroupConstraints>;
type Step<State> = InferStep<GroupSolution, SolveRequest, InferPaused<State>>;
type MemberStep<State> = MemberRuleStep<MemberRuleCompletion, State>;
type MemberEvaluation<State> = MemberStep<State> | Result<never>;
interface InheritedMemberPressure<State> {
  readonly kind: "inherited-member-pressure";
  readonly start: (earned: () => readonly Diagnostic[],
    resume: (value: MemberEvaluation<State>, inheritedField: BindingVector | null, directMethod?: BoundMethodCallee) => Step<State>) => Step<State>;
}

function solve<State>(deps: InferDeps<State>, group: InferenceGroup, generated: GroupConstraints, unit: UnitRequest): Step<State> {
  const sets = generated.constraints;
  const limits = deps.limits;
  const owned = sets.flatMap(set => set.variables);
  if (owned.length > limits.maximumVariablesPerGroup)
    return refused(limitDiagnostic(group, "inference variables per group", limits.maximumVariablesPerGroup));
  for (const [index, variable] of owned.entries()) if (variable.id !== index)
    return callerDefect(PORT, "the group's variable identities must be dense in canonical body and source order");
  const diagnostics: Diagnostic[] = [];
  const positions: UnitAnswerPosition[] = [];
  const enumerated: Enumerated[] = [];
  let defaults: Map<number, DefaultConstraint> | null = null;
  let selectionPosition = 0;
  let hasStorageEquality = false;
  for (const set of sets) {
    let offset = 0;
    for (const [index, constraint] of set.constraints.entries()) {
      if (constraint.kind === "default") {
        const variable = owned[constraint.variable];
        if (variable === undefined || !Object.is(variable.id, constraint.variable)
          || variable.occurrence.body !== set.body || constraint.occurrence.body !== set.body
          || variable.occurrence.node !== constraint.occurrence.node || defaults?.has(variable.id))
          return callerDefect(PORT, "a default must name its unique actual variable and occurrence");
        if (owned.length + (defaults?.size ?? 0) >= deps.graph.maximumWork)
          return refused(...diagnostics, limitDiagnostic(group, "inference dependency work", deps.graph.maximumWork));
        (defaults ??= new Map()).set(variable.id, constraint);
      }
      const source = constraint.kind === "member" || constraint.kind === "index" || constraint.kind === "call"
        || constraint.kind === "construct" || constraint.kind === "construct-literal" || constraint.kind === "protocol" || constraint.kind === "closure"
        ? generated.selectionContexts[selectionPosition++] : undefined;
      const reached = reach(constraint, set.evidence, offset, source);
      let originalCandidate: HirCandidate | null = null;
      if (reached.kind === "construct") {
        const stop = admitTypePublicationStep(deps.typeWork);
        if (stop !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, stop, reached.origin, unit) };
        const node = deps.checkedNodeOf({ kind: "body", value: reached.constraint.occurrence });
        const captured = node?.kind === "NewExpression" || node?.kind === "CallExpression" && node.expression.kind === "SuperKeyword"
          ? node.tsonic.application : null;
        const actual = captured?.kind === "available" ? captured.value : null;
        const mode = reached.action.kind === "allocation" ? "construct" : "base-initialization";
        if (actual?.kind !== mode || actual.selection !== reached.selection
          || actual.resolvedSignature.kind !== "available" || actual.resolvedSignature.value !== reached.appliedSignature
          || actual.candidates.kind !== "available" || actual.candidates.value !== reached.constraint.application.candidates
          || reached.action.kind === "base-initialization" && (node?.kind !== "CallExpression" || node.tsonic.views.read.kind !== "available"
            || node.tsonic.views.read.value !== reached.action.completion))
          return callerDefect(PORT, "construction requires its independent checked selection at the actual occurrence");
        const candidateRead = admitTypePublicationStep(deps.typeWork, 2);
        if (candidateRead !== null) return { kind: "done", value: refuseTypeConstruction(deps.typeWork, candidateRead, reached.origin, unit) };
        const checkedBody = deps.hirBody(set.body);
        const list = checkedBody.candidateLists[actual.candidates.value];
        if (checkedBody.body !== set.body || list?.id !== actual.candidates.value || list.candidates.length !== 1)
          return callerDefect(PORT, "construction requires its actual checked body and singleton candidate list");
        originalCandidate = present(list.candidates[0], "the actual checked constructor candidate");
      }
      hasStorageEquality ||= reached.kind === "eq";
      offset += reached.evidence.length;
      const listed = enumerate(deps, group, set, reached, index, owned, limits.maximumAtomicContributionsPerGroup - enumerated.length,
        originalCandidate, generated.callbackInputsOf, unit);
      if (listed.kind === "refused") return refused(...listed.diagnostics);
      diagnostics.push(...listed.diagnostics);
      for (const contribution of listed.value) {
        if (enumerated.length + 1 > limits.maximumAtomicContributionsPerGroup)
          return refused(limitDiagnostic(group, "atomic contributions per group", limits.maximumAtomicContributionsPerGroup));
        enumerated.push({ contribution, index, reached, set });
      }
    }
  }
  if (selectionPosition !== generated.selectionContexts.length)
    return callerDefect(PORT, "the checked selection origins must name only the actual selection constraints");
  enumerated.sort((left, right) => compareContributionKeys(left.contribution.key, right.contribution.key));

  let work = owned.length + enumerated.length + (defaults?.size ?? 0);
  if (work > deps.graph.maximumWork)
    return refused(...diagnostics, limitDiagnostic(group, "inference dependency work", deps.graph.maximumWork));
  let storage: StorageDependencies | null = null;
  if (hasStorageEquality) {
    const oriented = planStorageDependencies(enumerated, owned.length, work, deps.graph);
    if (oriented.kind !== "complete") return refused(...diagnostics, limitDiagnostic(group,
      oriented.kind === "resource-limit" && oriented.dimension === "result-entries" ? "inference dependency result entries" : "inference dependency work",
      oriented.kind === "resource-limit" && oriented.dimension === "result-entries" ? deps.graph.maximumResultEntries : deps.graph.maximumWork));
    ({ storage, work } = oriented.value);
  }
  const frame: Frame<State> = { deps, group, generated, unit, owned, defaults, enumerated, storage, diagnostics, positions, emissions: [], work, completed: 0,
    bounds: owned.map(() => []), decisions: new Map(), sourceErrors: new Map(), remainingBounds: owned.map(() => 0),
    readers: owned.map(() => []), remainingReads: [], contributionBounds: [], ready: [],
    variables: owned.map(() => undefined), checks: [], memberInventories: [], constructionEvidence: null, nativeMethods: null,
    returnedLocations: null, iteratorEvidence: null, closurePlacements: null };
  const { readers, remainingReads, remainingBounds, ready, contributionBounds } = frame;
  for (const [index, item] of enumerated.entries()) {
    const contribution = item.contribution;
    if (index > 0 && compareContributionKeys(present(enumerated[index - 1], "a preceding contribution").contribution.key, contribution.key) === 0)
      return ruleDefect("a group's atomic contributions have duplicate qualified identities");
    if (!take(frame, contribution.reads.length + contribution.bounds.length)) return exhausted(frame);
    const seenReads = new Set<number>();
    for (const variable of contribution.reads) {
      if (seenReads.has(variable)) return ruleDefect("a contribution reads a variable twice");
      seenReads.add(variable);
      present(readers[variable], "a contribution's actual read variable").push(index);
    }
    const seenBounds = new Set<number>();
    for (const variable of contribution.bounds) {
      if (seenBounds.has(variable)) return ruleDefect("a contribution bounds a variable twice");
      seenBounds.add(variable);
      if (storage?.conditional.has(index) !== true)
        remainingBounds[variable] = present(remainingBounds[variable], "a contribution's actual bounded variable") + 1;
    }
    remainingReads.push(contribution.reads.length);
    contributionBounds.push(seenBounds);
    if (contribution.reads.length === 0) ready.push({ kind: "contribution", index });
  }
  for (const variable of owned) if (remainingBounds[variable.id] === 0) ready.push({ kind: "variable", index: variable.id });
  return continueSolve(frame, 0);
}

function take<State>(frame: Frame<State>, count: number): boolean {
  if (count > frame.deps.graph.maximumWork - frame.work) return false;
  frame.work += count;
  return true;
}

function exhausted<State>(frame: Frame<State>): Step<State> {
  return refused(...frame.diagnostics, limitDiagnostic(frame.group, "inference dependency work", frame.deps.graph.maximumWork));
}

function decide<State>(frame: Frame<State>, set: ConstraintSet, index: number, decision: ConstraintDecision): boolean {
  const { sourceErrors, decisions } = frame;
  if (decision.kind === "error") {
    if (!take(frame, 1)) return false;
    const node = present(set.constraints[index], "the decided constraint").occurrence;
    const key = encodeKey([node.body, node.node]);
    const source = sourceErrors.get(key);
    if (source === undefined) sourceErrors.set(key, { node, errors: [decision.error] });
    else source.errors.push(decision.error);
  }
  const entries = decisions.get(set.body) ?? new Map<number, ConstraintDecision>();
  entries.set(index, decision);
  decisions.set(set.body, entries);
  return true;
}

function finishContribution<State>(frame: Frame<State>, index: number, item: Enumerated, evaluated: Result<ContributionOutcome | DetectedFlowContribution>,
  inventory: MemberInventory | null, target: ConstructionTarget | null = null, accessors: AppliedAccessorSelection | null = null,
  inheritedField: BindingVector | null = null, directMethod?: BoundMethodCallee): Step<State> | null {
  const { diagnostics, contributionBounds, bounds, memberInventories, remainingBounds, ready } = frame;
  if (evaluated.kind === "refused") return refused(...diagnostics, ...evaluated.diagnostics);
  diagnostics.push(...evaluated.diagnostics);
  const outcome = evaluated.value;
  if ((outcome.decision?.kind === "member" && outcome.decision.member.location.kind === "accessor") !== (accessors !== null))
    return ruleDefect("an accessor contribution must retain exactly its actual applied arm answers");
  if ("emission" in outcome) frame.emissions.push(outcome.emission);
  const application = item.reached.kind === "call" ? item.reached.constraint.application : null;
  const selection = outcome.decision?.kind === "call" ? outcome.decision.application
    : outcome.decision?.kind === "deferred" && outcome.decision.deferred.invocation.rule === "overload-result"
      ? outcome.decision.deferred.invocation.input.selection : null;
  if (outcome.selectedCandidate !== null && (item.reached.kind !== "call" || selection?.candidate !== outcome.selectedCandidate
    || item.reached.authored === null && !item.set.candidates.some(list => list.id === application?.candidates
      && list.candidates.some(candidate => candidate.ordinal === outcome.selectedCandidate))))
    return ruleDefect("a selected candidate must retain its actual call constraint, decision and captured candidate identity");
  const undecidedFlow = outcome.decision === null && item.reached.kind === "flow" && outcome.bounds.length === 1
    ? { set: item.set, index: item.index } : null;
  for (const bound of outcome.bounds) {
    if (!present(contributionBounds[index], "the contribution's bound inventory").has(bound.variable))
      return ruleDefect(`the ${item.reached.kind} scheme bounded variable ${bound.variable} outside its contribution`);
    present(bounds[bound.variable], `the bound list of variable ${bound.variable}`).push({ bound, flow: undecidedFlow });
  }
  if (outcome.decision !== null) {
    if (outcome.decision.kind === "call" && item.reached.kind === "call" && frame.deps.nativeResultLocationOf != null) {
      const { api } = outcome.decision.application;
      const provider = item.reached.constraint.application.captured.provider;
      if (api.role === "api-signature" && api.body === null && provider.kind === "available" && provider.value === api.declaration) {
        const { typeWork, nativeResultLocationOf } = frame.deps;
        const stop = admitTypePublicationStep(typeWork, 1 + api.declaration.length);
        if (stop !== null) return refused(...diagnostics, ...refuseTypeConstruction(typeWork, stop, item.reached.origin, frame.unit).diagnostics);
        const location = nativeResultLocationOf(api.declaration);
        if (location !== null) {
          const { body, node } = item.reached.constraint.occurrence;
          const read = admitTypePublicationStep(typeWork, 1 + body.length);
          if (read !== null) return refused(...diagnostics, ...refuseTypeConstruction(typeWork, read, item.reached.origin, frame.unit).diagnostics);
          const existing = frame.returnedLocations?.get(body);
          const retain = admitTypePublicationStep(typeWork, existing === undefined ? 1 + body.length : 1,
            1 + (existing === undefined ? 2 : 0) + (frame.returnedLocations === null ? 1 : 0));
          if (retain !== null) return refused(...diagnostics, ...refuseTypeConstruction(typeWork, retain, item.reached.origin, frame.unit).diagnostics);
          const locations = frame.returnedLocations ??= new Map();
          const bodyLocations = existing ?? new Map();
          if (existing === undefined) locations.set(body, bodyLocations);
          if (bodyLocations.has(node)) return ruleDefect("a native returned location belongs to one actual call");
          bodyLocations.set(node, location);
        }
      }
    }
    if (outcome.decision.kind === "member") {
      if (item.reached.kind !== "member") return ruleDefect("a selected member must retain its actual contribution");
      if (!take(frame, 1)) return exhausted(frame);
      const occurrence = item.reached.constraint.occurrence;
      const method = item.reached.method;
      const member = outcome.decision.member;
      if (inheritedField !== null && (accessors !== null || member.location.kind !== "data"))
        return ruleDefect("an inherited field must retain its actual physical storage role");
      if (inventory === null && (accessors?.getter?.qualified.endpoint.body != null || accessors?.setter?.qualified.endpoint.body != null))
        return ruleDefect("a selected member without a completed receiver inventory must retain its actual bodyless property");
      if (inventory === null && member.location.kind === "structural-property") {
        const { constraint } = item.reached;
        if (accessors !== null || method !== null || member.primary !== null || member.origins !== constraint.origins
          || constraint.access !== "read" || member.selectedDeclarations.length === 0 || member.read === null || member.write !== null)
          return ruleDefect("a shared read must retain the actual structural case declarations, without a nominal endpoint");
      } else if (inventory === null && accessors === null) {
        const selected = directMethod ?? method;
        if (method === null || selected === null || selected.designatorRead === null || member.location.kind !== "method" || member.location.call !== method.call
          || member.read !== selected.designatorRead || member.primary !== method.declaration || member.bindings !== selected.bindings)
          return ruleDefect("a selected member without a receiver inventory must retain its actual selected method");
      } else {
        const selected: ReadyMemberSelection = accessors !== null ? { occurrence, inventory, accessors }
          : inventory === null ? ruleDefect("an ordinary member must retain its completed receiver inventory")
            : inheritedField === null ? { occurrence, inventory } : { occurrence, inventory, inheritedField };
        memberInventories.push(selected);
      }
      if (method !== null && member.location.kind === "method" && member.bindings !== method.bindings) {
        const { typeWork } = frame.deps;
        const { body, node } = method.call;
        if (body !== occurrence.body || member.location.call !== method.call)
          return ruleDefect("a native method designator must retain its actual related call");
        const lookup = admitTypePublicationStep(typeWork, 1 + body.length);
        if (lookup !== null) return refused(...diagnostics, ...refuseTypeConstruction(typeWork, lookup, item.reached.origin, frame.unit).diagnostics);
        const existing = frame.nativeMethods?.get(body);
        const retain = admitTypePublicationStep(typeWork, 1 + (existing === undefined ? body.length : 0),
          2 + (existing === undefined ? 2 : 0) + (frame.nativeMethods === null ? 1 : 0));
        if (retain !== null) return refused(...diagnostics, ...refuseTypeConstruction(typeWork, retain, item.reached.origin, frame.unit).diagnostics);
        const inventory = frame.nativeMethods ??= new Map();
        const calls = existing ?? new Map();
        if (existing === undefined) inventory.set(body, calls);
        if (calls.has(node)) return ruleDefect("a native receiver call has exactly one selected method");
        calls.set(node, { member, placement: null });
      }
    }
    if (outcome.decision.kind === "construct") {
      if (target === null || item.reached.kind !== "construct")
        return ruleDefect("a construction plan must retain its independently completed target");
      const { selection, appliedSignature, action, origin, constraint: { occurrence } } = item.reached;
      const { typeWork } = frame.deps;
      const stopped = (stop: NonNullable<ReturnType<typeof admitTypePublicationStep>>): Step<State> => {
        const failure = refuseTypeConstruction(typeWork, stop, origin, frame.unit);
        return diagnostics.length === 0 ? { kind: "done", value: failure } : refused(...diagnostics, ...failure.diagnostics);
      };
      const record = admitTypePublicationStep(typeWork);
      if (record !== null) return stopped(record);
      const { body: identity, node } = occurrence;
      let existing;
      if (frame.constructionEvidence !== null) {
        const lookup = admitTypePublicationStep(typeWork, identity.length);
        if (lookup !== null) return stopped(lookup);
        existing = frame.constructionEvidence.get(identity);
      }
      const retained = admitTypePublicationStep(typeWork, 1 + (existing === undefined ? identity.length : 0),
        2 + (existing === undefined ? 2 : 0) + (frame.constructionEvidence === null ? 2 : 0));
      if (retained !== null) return stopped(retained);
      if (frame.constructionEvidence === null) frame.constructionEvidence = new Map();
      const body = existing ?? new Map();
      if (existing === undefined) frame.constructionEvidence.set(identity, body);
      if (body.has(node)) return ruleDefect("a construction occurrence has one actual completed target");
      body.set(node, { selection, appliedSignature, action, target });
    }
    if (!decide(frame, item.set, item.index, outcome.decision)) return exhausted(frame);
  }
  for (const variable of item.contribution.bounds) {
    if (frame.storage?.conditional.has(index) === true) {
      if (outcome.bounds.length !== 0 && remainingBounds[variable] === 0 && updateStorageWait(frame.storage, variable, false))
        ready.push({ kind: "variable", index: variable });
      continue;
    }
    remainingBounds[variable] = present(remainingBounds[variable], "the remaining variable contributors") - 1;
    if (remainingBounds[variable] === 0) ready.push({ kind: "variable", index: variable });
  }
  return frame.storage !== null && !retireStorageVertex(frame.storage, frame.owned.length + index, work => take(frame, work))
    ? exhausted(frame) : null;
}

function finishVariable<State>(frame: Frame<State>, index: number): Step<State> | null {
  const { owned, bounds, deps, diagnostics, variables, positions, checks, group, readers, remainingReads, ready } = frame;
  const variable = present(owned[index], "the actual inference variable");
  const own = present(bounds[variable.id], `the bound list of variable ${variable.id}`)
    .sort((left, right) => compareContributionKeys(left.bound.contribution, right.bound.contribution));
  const rule = deps.rules.variables[variable.kind];
  const fallback = frame.defaults?.get(variable.id) ?? null;
  const producers = own.filter(filed => filed.bound.kind === "producer").map(filed => filed.bound);
  const category = producers[0]?.value.category;
  const checkedInitializer = category?.kind === "known" &&
    (category.category === "boolean" || category.category === "string" || category.category === "bigint");
  let inferredTypeBound: Parameters<typeof rule.finalize>[0]["inferredTypeBound"] = null;
  if (fallback?.rule === "signature-producers") {
    const body = deps.hirBody(variable.occurrence.body);
    if (variable.kind !== "signature" || variable.signature.part.kind !== "return" || body.owner !== variable.signature.definition
      || body.root.id !== variable.occurrence.node || body.body !== variable.occurrence.body)
      return callerDefect(PORT, "a no-value default must name its actual checked function result");
    const type = checkedVoidCompletion(deps, body);
    if (type === null || type !== fallback.type)
      return callerDefect(PORT, "a no-value default must retain its actual checked void bound");
    inferredTypeBound = { kind: "available", value: type };
  } else if (variable.kind === "signature" && (variable.signature.part.kind === "variable"
    || variable.signature.part.kind === "field" && checkedInitializer)) {
    const { definition, part } = variable.signature;
    if (part.kind === "field" && !take(frame, 4 + definition.length)) return exhausted(frame);
    const declaration = deps.itemOf(definition);
    const expected = part.kind === "field" ? "PropertyDeclaration" : "VariableDeclaration";
    if (declaration.kind !== expected || !("inferredTypeBound" in declaration.tsonic) || declaration.type !== null
      || declaration.initializer?.id !== variable.occurrence.node || declaration.tsonic.initializer !== variable.occurrence.body
      || declaration.tsonic.inferredTypeBound === null)
      return callerDefect(PORT, "an inferred variable or field requires the bound at its actual checked initializer");
    const bound = declaration.tsonic.inferredTypeBound;
    inferredTypeBound = bound.kind === "unavailable" ? bound
      : { kind: "available", value: typeof bound.value === "number" ? bound.value : bound.value.type };
  } else if (variable.kind === "signature" && variable.signature.part.kind === "parameter-initializer" && checkedInitializer) {
    const reference = variable.occurrence.body;
    if (!take(frame, 2 + reference.length)) return exhausted(frame);
    const initializer = deps.hirBody(reference);
    if (initializer.body !== reference || initializer.root.id !== variable.occurrence.node)
      return callerDefect(PORT, "an inferred default must retain its actual initializer occurrence");
    const owner = initializer.owner;
    if (!take(frame, 3 + owner.length)) return exhausted(frame);
    const declaration = deps.itemOf(owner);
    if (declaration.kind !== "Parameter" || declaration.type !== null || declaration.initializer !== initializer.root
      || declaration.tsonic.declaration.kind !== "local")
      return callerDefect(PORT, "an inferred default must retain its original unannotated parameter declaration");
    const callable = declaration.tsonic.declaration.local.body;
    if (!take(frame, 5 + callable.length)) return exhausted(frame);
    const body = deps.hirBody(callable);
    if (body.body !== callable || body.owner !== variable.signature.definition)
      return callerDefect(PORT, "an inferred default must retain its actual declaring callable");
    inferredTypeBound = checkedInferredDefaultFormal(body, variable.signature.part.index, owner, reference, declaration, PORT).checkerSlot;
  }
  const finalized = rule.finalize({ variable, producers,
    demands: own.filter(filed => filed.bound.kind === "demand").map(filed => filed.bound), inferredTypeBound,
    default: fallback, declaredConstraint: null, declaredDefault: null });
  if (finalized.kind === "refused") return refused(...finalized.diagnostics);
  diagnostics.push(...finalized.diagnostics);
  variables[variable.id] = { variable: variable.id, ...finalized.value };
  positions.push({ position: { kind: "inference-variable", group: group.id, variable: variable.id }, error: finalized.value.error });
  for (const { bound, flow } of own) {
    const occurrence = variable.kind === "literal" ? variable.occurrence : bound.contribution.node;
    const source = present(deps.checkedNodeOf({ kind: "body", value: occurrence }) ?? undefined, "the actual bound source");
    const checked = rule.check({ origin: source.origin, variable, final: finalized.value, bound }, { typeWork: deps.typeWork, unit: frame.unit });
    if (checked.kind === "refused") return refused(...checked.diagnostics);
    diagnostics.push(...checked.diagnostics);
    checks.push({ variable: variable.id, contribution: bound.contribution, bound, outcome: checked.value });
    if (flow !== null) {
      if (checked.value.kind === "satisfied"
        && !decide(frame, flow.set, flow.index, { kind: "flow", embedding: checked.value.embedding })) return exhausted(frame);
      if (checked.value.kind === "error"
        && !decide(frame, flow.set, flow.index, { kind: "error", error: checked.value.error })) return exhausted(frame);
    }
  }
  for (const reader of present(readers[variable.id], "the actual variable's readers")) {
    remainingReads[reader] = present(remainingReads[reader], "a reader's remaining final variables") - 1;
    if (remainingReads[reader] === 0) ready.push({ kind: "contribution", index: reader });
  }
  return null;
}

function pauseMember<State>(frame: Frame<State>, step: Extract<MemberStep<State>, { readonly kind: "paused" }>,
  position: number, index: number, item: Enumerated, inventory: MemberInventory | null, inheritedField: BindingVector | null = null): Step<State> {
  const earned = [...frame.diagnostics, ...step.earned];
  frame.diagnostics = [];
  const pending = { position, index, requests: step.requests, rule: step.paused, inventory,
    ...(inheritedField === null ? null : { inheritedField }) };
  return { kind: "paused", earned, requests: step.requests,
    paused: issueMemberSolve(frame, pending, item.reached.constraint.occurrence) };
}

function resumeMember<State>(deps: InferDeps<State>, paused: Extract<InferPaused<State>, { readonly kind: "member" }>,
  answers: readonly SolveAnswer[]): Step<State> {
  const { frame, pending } = takeMemberSolve(deps, paused);
  if (answers.length !== pending.requests.length)
    return callerDefect(RESUME, `${answers.length} answers for ${pending.requests.length} requests`);
  const actual = answers.map(answer => answer.kind === "membersOf" || answer.kind === "memberTypeOf" || answer.kind === "accessorArm" ? answer
    : callerDefect(RESUME, "a member contribution requires its actual member answers"));
  const next = deps.rules.resumeMember(pending.rule, actual, { typeWork: deps.typeWork, unit: frame.unit });
  const held = actual.find(answer => answer.kind === "membersOf")?.value ?? pending.inventory;
  const item = present(frame.enumerated[pending.index], "the paused atomic contribution");
  if (next.kind === "paused") return pauseMember(frame, next, pending.position, pending.index, item, held, pending.inheritedField ?? null);
  const accessors = next.value.kind === "ok" && next.value.value.kind === "accessor" ? next.value.value.accessors : null;
  return finishContribution(frame, pending.index, item, contributionOf(next.value), held, null, accessors, pending.inheritedField ?? null)
    ?? continueSolve(frame, pending.position + 1);
}

function continueSolve<State>(frame: Frame<State>, start: number): Step<State> {
  const { ready, enumerated, variables, unit, group, storage } = frame;
  for (let position = start; position < ready.length || (storage?.defaultable.size ?? 0) !== 0; position += 1) {
    if (position === ready.length && storage !== null) {
      for (const component of storage.defaultable) {
        const waiting = present(storage.waiting.get(component), "the actual waiting storage literals");
        if (!take(frame, 1 + waiting.size)) return exhausted(frame);
        for (const index of waiting) ready.push({ kind: "storage-default", index });
        waiting.clear();
      }
      storage.defaultable.clear();
    }
    const task = present(ready[position], "the next inference dependency task");
    if (!take(frame, 1)) return exhausted(frame);
    if (task.kind === "variable" && storage?.targets.has(task.index) === true
      && present(frame.bounds[task.index], "the potential storage carrier's actual bounds").length === 0) {
      updateStorageWait(storage, task.index, true);
      continue;
    }
    frame.completed += 1;
    if (task.kind !== "contribution") {
      const stop = finishVariable(frame, task.index);
      if (stop !== null) return stop;
      if (storage !== null && !retireStorageVertex(storage, task.index, work => take(frame, work))) return exhausted(frame);
      continue;
    }
    let item = present(enumerated[task.index], "the actual atomic contribution");
    const target = storage?.conditional.get(task.index);
    if (target !== undefined && variables[target] !== undefined) {
      if (!take(frame, 1)) return exhausted(frame);
      const source = item.contribution.reads[0];
      if (storage?.reserve(source === target ? 4 : 5) !== true)
        return refused(...frame.diagnostics, limitDiagnostic(group, "inference dependency result entries", frame.deps.graph.maximumResultEntries));
      const reads = source === undefined || source === target ? [target] : source < target ? [source, target] : [target, source];
      item = { ...item, contribution: { ...item.contribution, reads, bounds: [] } };
      enumerated[task.index] = item;
    }
    const reads = item.contribution.reads.map(variable => {
      const final = present(variables[variable], "a completed variable read");
      return final.error === null ? final : { ...final, error: absorbed(unit, group.id, variable) };
    });
    if (item.reached.kind === "iteration") {
      const owned = item;
      const { constraint, origin, evidence } = item.reached;
      const complete = (answer: Parameters<typeof frame.deps.rules.constraints.protocol.evaluate>[1]): Step<State> =>
        finishContribution(frame, task.index, owned, frame.deps.rules.constraints.protocol.evaluate({
          contribution: owned.contribution, candidates: owned.set.candidates, constraint, evidence, reads,
        }, answer), null) ?? continueSolve(frame, position + 1);
      const error = evidence.find(value => value.error !== null)?.error;
      if (error != null) return complete(error);
      return selectIteration(frame, constraint, origin, unit, () => {
        const earned = frame.diagnostics;
        frame.diagnostics = [];
        return earned;
      }, complete, failure => refused(...frame.diagnostics, ...failure.diagnostics));
    }
    const evaluated = evaluate(frame, item, reads);
    if (evaluated.kind === "closure-placement") {
      const reached = item.reached;
      if (reached.kind !== "closure") return ruleDefect("placement pressure belongs to its actual closure contribution");
      return placeClosure(frame, reached, evaluated, result => finishContribution(frame, task.index, item, result, null)
        ?? continueSolve(frame, position + 1));
    }
    const earned = (): readonly Diagnostic[] => {
      const diagnostics = frame.diagnostics;
      frame.diagnostics = [];
      return diagnostics;
    };
    if (evaluated.kind === "inherited-member-pressure") {
      const owned = item;
      return evaluated.start(() => {
        const earned = frame.diagnostics;
        frame.diagnostics = [];
        return earned;
      }, (answer, inheritedField, directMethod) => answer.kind === "paused" ? pauseMember(frame, answer, position, task.index, owned, null, inheritedField)
        : finishContribution(frame, task.index, owned, answer.kind === "done" ? contributionOf(answer.value) : answer,
          null, null, null, inheritedField, directMethod)
          ?? continueSolve(frame, position + 1));
    }
    if (evaluated.kind === "construction-target-pressure") {
      const reached = item.reached;
      if (reached.kind !== "construct") return ruleDefect("constructor pressure belongs to its actual source construction");
      const owned = item;
      return selectConstructionTarget(frame.deps, reached.constraint.occurrence, reached.origin, unit, reached, reached.bindings,
        evaluated.operands, earned, target => completeGroupSelection(frame.deps, reached.constraint.occurrence, reached.origin, unit,
          () => reached.bindings, earned, evaluated.complete(target), result =>
            finishContribution(frame, task.index, owned, result, null, target) ?? continueSolve(frame, position + 1)));
    }
    if (evaluated.kind === "call-offer-pressure") {
      const reached = item.reached;
      if (reached.kind !== "call" || reached.authored === null)
        return ruleDefect("authored offer pressure must belong to its actual direct call");
      const owned = item;
      return selectAuthoredCall(frame.deps, reached.authored, evaluated, reached.constraint.occurrence, reached.origin, unit,
        earned, (selection, next) => completeGroupSelection(frame.deps, reached.constraint.occurrence, reached.origin, unit,
          () => reached.scope, earned, selection, next),
        result => finishContribution(frame, task.index, owned, result, null) ?? continueSolve(frame, position + 1));
    }
    if (evaluated.kind === "native-call-offer") {
      const reached = item.reached;
      if (reached.kind !== "call") return ruleDefect("a native method offer belongs to its actual invocation");
      const owned = item;
      const { origin, constraint: { occurrence } } = reached;
      const { deps } = frame;
      const check = admitTypePublicationStep(deps.typeWork, 1 + occurrence.body.length);
      if (check !== null) return refused(...frame.diagnostics, ...refuseTypeConstruction(deps.typeWork, check, origin, unit).diagnostics);
      const method = frame.nativeMethods?.get(occurrence.body)?.get(occurrence.node);
      if ((method?.member ?? null) !== evaluated.member || method !== undefined && method.placement !== null)
        return ruleDefect("a native method offer must carry its actual selected member once");
      return selectNativeCall(deps, occurrence, origin, unit, evaluated, earned, (selection, placement) => {
        if (selection.kind === "refused")
          return finishContribution(frame, task.index, owned, selection, null) ?? continueSolve(frame, position + 1);
        if (placement === null) return ruleDefect("a native method offer must receive its exact placement");
        if (method !== undefined) method.placement = placement;
        return completeGroupSelection(deps, occurrence, origin, unit, () => reached.scope, earned, evaluated.select(selection.value),
          result => finishContribution(frame, task.index, owned, result, null) ?? continueSolve(frame, position + 1));
      });
    }
    if (evaluated.kind === "nominal-reference-view") {
      const reached = item.reached;
      const owned = item;
      if (reached.kind === "flow") {
        const { constraint } = reached;
        if (evaluated.request.kind !== "flow" || evaluated.request.constraint !== constraint)
          return ruleDefect("nominal flow pressure must belong to its actual source flow");
        const source = present(frame.deps.checkedNodeOf({ kind: "body", value: constraint.occurrence }) ?? undefined, "the actual nominal flow source");
        return completeGroupSelection(frame.deps, constraint.occurrence, source.origin, unit, () => constraint.bindings, earned, evaluated,
          result => finishContribution(frame, task.index, owned, result, null) ?? continueSolve(frame, position + 1));
      }
      if (reached.kind !== "call" || evaluated.request.kind !== "argument") return ruleDefect("nominal argument pressure must belong to its actual call");
      return completeGroupSelection(frame.deps, reached.constraint.occurrence, reached.origin, unit,
        () => reached.scope, earned, evaluated,
        result => finishContribution(frame, task.index, owned, result, null) ?? continueSolve(frame, position + 1));
    }
    if (evaluated.kind === "paused") return pauseMember(frame, evaluated, position, task.index, item, null);
    const result = evaluated.kind === "done" ? contributionOf(evaluated.value) : evaluated;
    const stop = finishContribution(frame, task.index, item, result, null);
    if (stop !== null) return stop;
  }
  return finishSolve(frame);
}

function placeClosure<State>(frame: Frame<State>, reached: Extract<Reached, { readonly kind: "closure" }>, pressure: ClosurePlacementPressure,
  finish: (result: Result<ContributionOutcome>) => Step<State>): Step<State> {
  const { deps, group, unit } = frame;
  const { constraint, origin } = reached;
  const admitted = admitTypePublicationStep(deps.typeWork, 2 + constraint.created.length);
  if (admitted !== null) return finish(refuseTypeConstruction(deps.typeWork, admitted, origin, unit));
  const source = deps.checkedNodeOf({ kind: "body", value: constraint.occurrence });
  const child = deps.hirBody(constraint.created);
  const callable = source === null ? "not-callable" : checkedCallableBodyOf(source, child);
  if (typeof callable === "string" || source === null || source.kind !== "ArrowFunction" && source.kind !== "FunctionExpression"
    || child.body !== constraint.created || callable !== source.tsonic)
    return callerDefect(PORT, "closure placement requires the independently qualified actual creator and child");
  const beforeParts = admitTypePublicationStep(deps.typeWork, 2, 1);
  if (beforeParts !== null) return finish(refuseTypeConstruction(deps.typeWork, beforeParts, origin, unit));
  const parts: InferredPartType[] = [];
  for (const part of inferredPartsOf(child.owner, source)) {
    const paid = admitTypePublicationStep(deps.typeWork, 1, 1);
    if (paid !== null) return finish(refuseTypeConstruction(deps.typeWork, paid, origin, unit));
    const completion = readType(deps.types, constraint.completion);
    if (part.part.kind === "return" && completion.kind === "open" && completion.group === group.id) {
      const variable = frame.owned[completion.variable];
      const ready = frame.variables[completion.variable];
      if (variable?.kind !== "signature" || inferredPartKey(variable.signature) !== inferredPartKey(part)
        || ready === undefined || ready.error !== null || ready.value.type !== pressure.completion)
        return callerDefect(PORT, "the created callable placement needs its actual finalized return part");
      const retained = admitTypePublicationStep(deps.typeWork, 1, 4);
      if (retained !== null) return finish(refuseTypeConstruction(deps.typeWork, retained, origin, unit));
      parts.push({ part, type: ready.value.type, error: null, origin: { request: unit,
        position: { kind: "inference-variable", group: group.id, variable: completion.variable } } });
      continue;
    }
    const outside = frame.generated.outsideParts.find(row => inferredPartKey(row.part) === inferredPartKey(part));
    if (outside === undefined) return notInferredYet(PORT, "all actual finalized created callable parts before placement", origin);
    parts.push(outside);
  }
  const paid = admitTypePublicationStep(deps.typeWork, 2 + callable.signatures.length, 6);
  if (paid !== null) return finish(refuseTypeConstruction(deps.typeWork, paid, origin, unit));
  const contextual: ContextualFormalSlot[] = [];
  const lookup = frame.generated.callbackInputsOf === null ? null : admitTypePublicationStep(deps.typeWork, 1 + child.body.length);
  if (lookup !== null) return finish(refuseTypeConstruction(deps.typeWork, lookup, origin, unit));
  const context = frame.generated.callbackInputsOf?.(child.body);
  if (context !== undefined) for (const input of context.formals) {
    const read = admitTypePublicationStep(deps.typeWork, 3, 1);
    if (read !== null) return finish(refuseTypeConstruction(deps.typeWork, read, origin, unit));
    const term = readType(deps.types, input.type);
    const variable = term.kind === "open" && term.group === group.id ? frame.owned[term.variable] : undefined;
    const binding = term.kind === "open" && term.group === group.id ? frame.variables[term.variable] : undefined;
    if (variable?.kind !== "local" || variable.local !== input.local || binding === undefined || binding.error !== null)
      return callerDefect(PORT, "a callback placement needs its actual settled formal input");
    contextual.push({ position: input.position, declaration: input.declaration, local: input.local, type: binding.value.type });
  }
  const ordinal = checkedApiBodyOrdinalOf(callable, child.body);
  if (typeof ordinal !== "number") return callerDefect(PORT, "closure placement requires its actual executing endpoint");
  const selection: ClosurePlacementRequest = { kind: "placeSignature", placement: { kind: "callable-body",
    instance: { body: child.body, bindings: { kind: "parametric" } }, parts, contextual } };
  const paused = issueClosureSolve<InferDeps<State>, ClosureSolveContinuation<State>>(deps, constraint.occurrence,
    selection,
    { resume: placed => {
      const ready = admitTypePublicationStep(deps.typeWork, 3 + child.owner.length, 8);
      if (ready !== null) return finish(refuseTypeConstruction(deps.typeWork, ready, origin, unit));
      const { request, signature } = placed;
      if (request?.definition !== child.owner || request.endpoint !== "api-body" || request.ordinal !== ordinal
        || request.bindings !== selection.placement.instance.bindings
        || signature.declaration !== child.owner || signature.kind !== "call" || signature.result !== pressure.completion
        || readSignature(deps.types, signature.id) !== signature)
        return callerDefect(RESUME, "closure placement must return the actual child and settled signature");
      for (const input of contextual) {
        const paid = admitTypePublicationStep(deps.typeWork, 2);
        if (paid !== null) return finish(refuseTypeConstruction(deps.typeWork, paid, origin, unit));
        const formal = signature.parameters[input.position];
        if (formal?.declaration !== input.declaration.owner || formal.type !== input.type)
          return callerDefect(RESUME, "closure placement must retain the settled native formal types");
      }
      const table = viewTypes(deps.types);
      const published = internTypeGraph({ types: deps.types, work: deps.typeWork }, { typeBase: table.terms.length,
        signatureBase: table.signatures.length, terms: [{ kind: "callable", calls: [signature.id], constructs: [] }], signatures: [] });
      if (published.kind !== "complete") return finish(refuseTypeConstruction(deps.typeWork, published, origin, unit));
      const type = present(published.value.types[0], "the admitted closure callable type");
      const decision = pressure.complete(deps.rules.closure({ context: { occurrence: constraint.occurrence, origin, bindings: constraint.bindings },
        callable: { type, component: { kind: "body", value: constraint.occurrence }, category: { kind: "known", category: "callable" },
          numeric: null, sum: null, nominal: null, pointer: null }, capturesReceiver: "capturesReceiver" in source.tsonic && source.tsonic.capturesReceiver,
        captures: pressure.captures }, term => referenceHolding(deps, term), { typeWork: deps.typeWork, unit }));
      if (decision.kind === "refused") return finish(decision);
      const retained = admitTypePublicationStep(deps.typeWork, 1, frame.closurePlacements === null ? 3 : 2);
      if (retained !== null) return finish(refuseTypeConstruction(deps.typeWork, retained, origin, unit));
      const placements = frame.closurePlacements ??= new Map();
      if (placements.has(child.body)) return callerDefect(RESUME, "a created callable may enter its group placement only once");
      placements.set(child.body, { request: selection, answer: { kind: "placeSignature", value: placed } });
      return finish(decision);
    } });
  const earned = frame.diagnostics;
  frame.diagnostics = [];
  return { kind: "paused", requests: paused.requests, paused, earned };
}

function finishSolve<State>(frame: Frame<State>): Step<State> {
  const { deps, group, generated, unit, owned, enumerated, positions, emissions, sourceErrors, decisions, variables, checks, diagnostics, memberInventories } = frame;
  const sets = generated.constraints;
  if (frame.completed !== owned.length + enumerated.length) return notInferredYet(PORT, "a seeded or unseeded cyclic contribution component", null);
  for (const source of sourceErrors.values()) {
    const [first, ...rest] = source.errors;
    const actual = present(first, "the source operation's actual error");
    let error = actual;
    if (rest.length !== 0) {
      const length = source.errors.reduce((count, error) => count + error.causes.length, 0);
      if (!take(frame, length)) return exhausted(frame);
      const causes = source.errors.flatMap(error => error.causes);
      error = { kind: "error", causes: [present(causes[0], "the source operation's original cause"), ...causes.slice(1)] };
    }
    positions.push({ position: { kind: "source-node", node: { kind: "body", value: source.node } }, error });
  }
  const finalized = variables.map(variable => present(variable, "the group's final variable"));
  checks.sort((left, right) => left.variable - right.variable || compareContributionKeys(left.contribution, right.contribution));
  const solved: SolvedConstraint[] = sets.flatMap(set => [...(decisions.get(set.body) ?? [])].sort(([left], [right]) => left - right)
    .map(([index, decision]) => ({ constraint: { body: set.body, index }, decision })));
  const parts = new Map<string, InferredPartType>();
  const ownDefinitions = new Set(group.signatures.map(part => part.definition));
  const ownParts = new Set(group.signatures.map(inferredPartKey));
  for (const part of generated.outsideParts) {
    const key = inferredPartKey(part.part);
    if (parts.has(key) || ownParts.has(key)) return callerDefect(PORT, "outside-group parts must be distinct and owned by another group");
    parts.set(key, part);
  }
  const completions = new Map<ConstraintSet["body"], { readonly type: TyId; readonly error: ErrorValue | null }>();
  for (const variable of owned) if (variable.kind === "signature") {
    const type = present(variables[variable.id], "a finalized inferred-part variable").value.type;
    const key = inferredPartKey(variable.signature);
    if (parts.has(key)) return callerDefect(PORT, "an inferred part has more than one final variable");
    const part: InferredPartType = { part: variable.signature, type, error: present(variables[variable.id], "the finalized part").error,
      origin: { request: unit, position: { kind: "inference-variable", group: group.id, variable: variable.id } } };
    parts.set(key, part);
    if (variable.signature.part.kind === "parameter-initializer" || variable.signature.part.kind === "variable"
      || variable.signature.part.kind === "field" || variable.signature.part.kind === "enum-member-value") completions.set(variable.occurrence.body,
      { type: part.type, error: part.error === null ? null : { kind: "error", causes: [{ kind: "unit", unit: part.origin }] } });
  }
  const captures: (readonly CaptureRow[])[] = [];
  for (const reference of group.bodies) {
    const selected = bodyCaptureModes(deps, deps.hirBody(reference), count => take(frame, count));
    if (selected === null) return exhausted(frame);
    if (selected.kind === "refused") return { kind: "done", value: selected };
    diagnostics.push(...selected.diagnostics);
    captures.push(selected.value);
  }
  const placementRequest = (body: HirBody, owner: HirNode, position: number): PlacementPaused["requests"][number] => {
    const reference = body.body;
    const instance: BodyInstance = { body: reference, bindings: { kind: "parametric" } };
    const layout = isLayoutOperand(body);
    if ((owner.kind === "SourceFile" && !layout) || isClassStaticInitializer(body, owner, PORT))
      return { kind: "placeSignature", placement: { kind: "execution-body", instance,
        completion: internType(deps.types, { kind: "intrinsic", intrinsic: "void" }), error: null } };
    const initializer = (owner.kind === "Parameter" || owner.kind === "VariableDeclaration" ||
      owner.kind === "PropertyDeclaration" || owner.kind === "EnumMember") && "initializer" in owner.tsonic ? owner.tsonic : null;
    const binding = bindingDefaultOf(body, owner);
    if (layout || initializer !== null || binding !== null) {
      let completion = completions.get(reference);
      if (completion === undefined) {
        if (!layout && owner.kind === "EnumMember")
          return callerDefect(PORT, "an authored enum initializer retains its solved inferred result");
        const set = present(sets[position], "the actual initializer constraint system");
        const index = set.constraints.findIndex(constraint => constraint.kind === "flow" && constraint.role === "initialization"
          && constraint.occurrence.body === reference && constraint.occurrence.node === body.root.id);
        const constraint = set.constraints[index];
        const decision = decisions.get(reference)?.get(index);
        if (constraint?.kind !== "flow" || decision === undefined || decision.kind !== "flow" && decision.kind !== "error")
          return callerDefect(PORT, "the annotated initializer requires its actual completed initialization flow");
        const declared = binding?.declaredType ?? (initializer?.initializer === reference ? initializer.declaredType : null);
        const target = layout ? layoutOperandCompletion(deps.types, body.root, constraint.from) :
          declared?.kind === "available" ? declared.value : null;
        if (target === null || constraint.to !== target)
          return callerDefect(PORT, layout ? "a layout operand completion requires its actual solved operand flow"
            : "an annotated initializer completion requires its actual checked declaration type");
        if (decision.kind === "flow" && decision.embedding.kind === "refused")
          return notInferredYet(PORT, "the actual incompatible initializer diagnostic", body.root.origin);
        if (decision.kind === "flow") {
          const term = layout ? readType(deps.types, target) : null;
          if (term?.kind === "open" && term.group !== group.id)
            return callerDefect(PORT, "a layout operand completion must retain its own finalized result variable");
          const type = term?.kind === "open" ? present(finalized[term.variable], "the solved layout operand").value.type : target;
          completion = { type, error: null };
        } else completion = { type: internType(deps.types, { kind: "error" }), error: { kind: "error", causes: [{ kind: "unit",
            unit: { request: unit, position: { kind: "source-node", node: { kind: "body", value: constraint.occurrence } } } }] } };
      }
      return { kind: "placeSignature", placement: { kind: "execution-body", instance, completion: completion.type,
        error: completion.error } };
    }
    const required = inferredPartsOf(body.owner, owner);
    const ready = required.map(part => parts.get(inferredPartKey(part)));
    if (ready.some(part => part === undefined)) {
      const request = ownSignatureRequest(body, owner, PORT, ownDefinitions);
      if (request === null) return callerDefect(PORT, "a same-group inferred part has no final value for signature placement");
      return request;
    }
    return { kind: "placeSignature", placement: { kind: "callable-body", instance, contextual: [],
      parts: ready.map(part => present(part, "the actual solved signature part")) } };
  };
  const requests: PlacementPaused["requests"][number][] = [];
  const early = frame.closurePlacements;
  const beforeRemaining = early === null ? null : admitTypePublicationStep(deps.typeWork, 1, 2);
  if (beforeRemaining !== null) return refused(...diagnostics, ...refuseTypeConstruction(deps.typeWork, beforeRemaining,
    deps.hirBody(present(group.bodies[0], "the placed group body")).root.origin, unit).diagnostics);
  const remaining: typeof group.bodies[number][] | null = early === null ? null : [];
  let constructorCompletion: TyId | null = null;
  let suspended: { readonly position: number; readonly source: HirBody; readonly original: SigId }[] | null = null;
  for (const [position, reference] of group.bodies.entries()) {
    if (early !== null) {
      const paid = admitTypePublicationStep(deps.typeWork, 1 + reference.length);
      if (paid !== null) return refused(...diagnostics, ...refuseTypeConstruction(deps.typeWork, paid, deps.hirBody(reference).root.origin, unit).diagnostics);
      if (early.has(reference)) continue;
      const grow = admitTypePublicationStep(deps.typeWork, 1, 1);
      if (grow !== null) return refused(...diagnostics, ...refuseTypeConstruction(deps.typeWork, grow, deps.hirBody(reference).root.origin, unit).diagnostics);
      remaining?.push(reference);
    }
    const body = deps.hirBody(reference);
    const owner = deps.itemOf(body.owner);
    if (body.suspension !== null && body.suspension.kind !== "placed-async") {
      const retain = admitTypePublicationStep(deps.typeWork, 5 + reference.length, suspended === null ? 2 : 1);
      if (retain !== null) return refused(...diagnostics, ...refuseTypeConstruction(deps.typeWork, retain, body.root.origin, unit).diagnostics);
      const callable = checkedCallableBodyOf(owner, body);
      const endpoint = typeof callable === "string" || callable.signatures.length !== 1 ? undefined : callable.signatures[0];
      if (endpoint?.role !== "api-body" || endpoint.declaration !== body.owner || endpoint.body !== reference)
        return callerDefect(PORT, "a suspended placement requires the checked body's own executable endpoint");
      (suspended ??= []).push({ position, source: body, original: endpoint.signature });
    }
    if (owner.kind === "Constructor" && constructorCompletion === null) {
      const admit = admitTypePublicationStep(deps.typeWork, 1, 3);
      if (admit !== null) return refused(...diagnostics, ...refuseTypeConstruction(deps.typeWork, admit, body.root.origin, unit).diagnostics);
      const table = viewTypes(deps.types);
      const completion = internTypeGraph({ types: deps.types, work: deps.typeWork }, {
        typeBase: table.terms.length, signatureBase: table.signatures.length, terms: [{ kind: "intrinsic", intrinsic: "void" }], signatures: [],
      });
      if (completion.kind !== "complete")
        return refused(...diagnostics, ...refuseTypeConstruction(deps.typeWork, completion, body.root.origin, unit).diagnostics);
      constructorCompletion = present(completion.value.types[0], "the actual native void type");
    }
    requests.push(placementRequest(body, owner, position));
  }
  const [first, ...rest] = requests;
  if (first === undefined) return callerDefect(PORT, "a solve requires actual execution bodies");
  const pending: PlacementPaused["requests"] = [first, ...rest];
  const causes: Cause[] = positions.filter(position => position.error !== null)
    .map(position => ({ kind: "unit", unit: { request: unit, position: position.position } }));
  const [firstCause, ...restCauses] = causes;
  positions.push({ position: { kind: "result" }, error: firstCause === undefined ? null : { kind: "error", causes: [firstCause, ...restCauses] } });
  const evidence = frame.constructionEvidence;
  const constructionOf: ConstructionOf = evidence === null ? noConstruction
    : occurrence => evidence.get(occurrence.body)?.get(occurrence.node) ?? null;
  const methods = frame.nativeMethods;
  const iterators = frame.iteratorEvidence;
  const iteratorCallsOf: IteratorCallsOf = iterators === null ? noIteratorCalls
    : occurrence => iterators.get(occurrence.body)?.get(occurrence.node) ?? null;
  const nativeMethodOf: NativeMethodOf = methods === null ? noNativeMethod
    : occurrence => methods.get(occurrence.body)?.get(occurrence.node)?.placement ?? null;
  const paused: PlacementPaused = { kind: "placement", unit, positions, emissions, group, constraints: generated,
    contributions: enumerated.map(item => item.contribution), variables: finalized, solved, checks, captures, constructorCompletion, suspended, requests: pending,
    memberInventories, constructionOf, nativeMethodOf, iteratorCallsOf, requestBodies: remaining ?? group.bodies,
    readyPlacementOf: early === null ? null : body => early.get(body) };
  return { kind: "paused", requests: pending, paused, earned: diagnostics };
}

function reach(constraint: Constraint, evidence: readonly InferenceValue[], offset: number, source: SelectionConstraintContext | undefined): Reached {
  if (constraint.kind === "member" || constraint.kind === "index" || constraint.kind === "call"
    || constraint.kind === "construct" || constraint.kind === "construct-literal" || constraint.kind === "protocol" || constraint.kind === "closure") {
    if (source?.occurrence.body !== constraint.occurrence.body || source.occurrence.node !== constraint.occurrence.node)
      return callerDefect(PORT, "a selection constraint requires its actual checked occurrence origin in constraint order");
    if (constraint.kind === "member" && source.kind === "member")
      return { kind: "member", constraint, origin: source.origin, evidence: evidence.slice(offset, offset + 2), method: source.method };
    if (constraint.kind === "index" && source.kind === "index")
      return { kind: "index", constraint, origin: source.origin, evidence: evidence.slice(offset, offset + 3) };
    if (constraint.kind === "call" || constraint.kind === "construct") {
      const { receiver, typeArguments, arguments: args } = constraint.application;
      const end = offset + 2 + (receiver === null ? 0 : 1) + typeArguments.length
        + args.reduce((length, argument) => length + 1 + (argument.tuple?.length ?? 0), 0);
      if (constraint.kind === "call" && source.kind === "call")
        return { kind: "call", constraint, origin: source.origin, scope: source.scope, authored: source.authored, evidence: evidence.slice(offset, end) };
      if (constraint.kind === "construct" && source.kind === "construct")
        return { kind: "construct", constraint, origin: source.origin, selection: source.selection, appliedSignature: source.appliedSignature,
          action: source.action, bindings: source.bindings, evidence: evidence.slice(offset, end) };
    }
    if (constraint.kind === "construct-literal" && source.kind === "construction")
      return { kind: "construct-literal", constraint, origin: source.origin, bindings: source.bindings,
        evidence: evidence.slice(offset, offset + constraint.parts.length + (constraint.destination === null ? 1 : 2)) };
    if (constraint.kind === "protocol" && source.kind === "iteration" && constraint.protocol === "iterate")
      return { kind: "iteration", constraint, origin: source.origin, evidence: evidence.slice(offset, offset + 2) };
    if (constraint.kind === "protocol" && source.kind === "await" && constraint.protocol === "await")
      return { kind: "await", constraint, origin: source.origin, node: source.node, thrown: source.thrown,
        evidence: evidence.slice(offset, offset + 2) };
    if (constraint.kind === "protocol" && source.kind === "yield" && constraint.protocol === "yield")
      return { kind: "yield", constraint, source, evidence: evidence.slice(offset, offset + (constraint.subject === null ? 0 : 1)) };
    if (constraint.kind === "closure" && source.kind === "closure")
      return { kind: "closure", constraint, origin: source.origin, evidence: evidence.slice(offset, offset + 2 + constraint.captures.length) };
    return callerDefect(PORT, "a selection context must have the same role as its constraint");
  }
  if (constraint.kind === "op") return { kind: "op", constraint, evidence: evidence.slice(offset, offset + constraint.operands.length + 1) };
  if (constraint.kind === "eq") return { kind: "eq", constraint, evidence: evidence.slice(offset, offset + 2) };
  if (constraint.kind === "flow") return { kind: "flow", constraint, evidence: evidence.slice(offset, offset + 2) };
  if (constraint.kind === "literal") return { kind: "literal", constraint, evidence: evidence.slice(offset, offset + 1) };
  if (constraint.kind === "default") return { kind: "default", constraint, evidence: [] };
  return notInferredYet(PORT, `a constraint of kind ${constraint.kind}`, null);
}

function absorbed(unit: UnitRequest, group: InferenceGroup["id"], variable: number): ErrorValue {
  return { kind: "error", causes: [{ kind: "unit", unit: { request: unit, position: { kind: "inference-variable", group, variable } } }] };
}

function enumerate<State>(deps: InferDeps<State>, group: InferenceGroup, set: ConstraintSet, reached: Reached, index: number,
  variables: readonly InferenceVariable[], remainingContributions: number, originalCandidate: HirCandidate | null,
  callbackInputsOf: GroupConstraints["callbackInputsOf"], unit: UnitRequest): Result<readonly AtomicContribution[]> {
  const common = { group: group.id, remainingContributions, reference: { body: set.body, index }, variables,
    candidates: set.candidates, evidence: reached.evidence };
  switch (reached.kind) {
    case "member": return remainingContributions === 0
      ? { kind: "refused", diagnostics: [limitDiagnostic(group, "atomic contributions per group", deps.limits.maximumAtomicContributionsPerGroup)] }
      : deps.rules.constraints.member.enumerate({ ...common, constraint: reached.constraint });
    case "construct-literal": return remainingContributions === 0
      ? { kind: "refused", diagnostics: [limitDiagnostic(group, "atomic contributions per group", deps.limits.maximumAtomicContributionsPerGroup)] }
      : deps.rules.constraints.constructLiteral.enumerate({ ...common, constraint: reached.constraint });
    case "closure": {
      if (remainingContributions === 0)
        return { kind: "refused", diagnostics: [limitDiagnostic(group, "atomic contributions per group", deps.limits.maximumAtomicContributionsPerGroup)] };
      const read = callbackInputsOf === null ? null : admitTypePublicationStep(deps.typeWork, 1 + reached.constraint.created.length);
      if (read !== null) return refuseTypeConstruction(deps.typeWork, read, reached.origin, unit);
      const contextual = callbackInputsOf?.(reached.constraint.created)?.formals ?? noContextualFormals;
      return deps.rules.constraints.closure.enumerate({ ...common, constraint: reached.constraint, origin: reached.origin, contextual }, { typeWork: deps.typeWork, unit });
    }
    case "index": return deps.rules.constraints.index.enumerate({ ...common, constraint: reached.constraint });
    case "yield": case "await": case "iteration": return remainingContributions === 0
      ? { kind: "refused", diagnostics: [limitDiagnostic(group, "atomic contributions per group", deps.limits.maximumAtomicContributionsPerGroup)] }
      : deps.rules.constraints.protocol.enumerate({ ...common, constraint: reached.constraint });
    case "op": return deps.rules.constraints.op.enumerate({ ...common, constraint: reached.constraint });
    case "eq": return deps.rules.constraints.eq.enumerate({ ...common, constraint: reached.constraint });
    case "flow": return deps.rules.constraints.flow.enumerate({ ...common, constraint: reached.constraint });
    case "literal": return deps.rules.constraints.literal.enumerate({ ...common, constraint: reached.constraint });
    case "call": return deps.rules.constraints.call.enumerate({ ...common, constraint: reached.constraint, authored: reached.authored !== null,
      origin: reached.origin }, { typeWork: deps.typeWork, unit });
    case "construct": return deps.rules.constraints.construct.enumerate({ ...common, constraint: reached.constraint,
      selection: reached.selection, appliedSignature: reached.appliedSignature, action: reached.action, origin: reached.origin,
      originalCandidate: present(originalCandidate ?? undefined, "the qualified checked constructor candidate") });
    case "default": return deps.rules.constraints.default.enumerate({ ...common, constraint: reached.constraint });
  }
}

function nominalFieldBindings<State>(deps: InferDeps<State>, receiverType: TyId,
  receiver: Extract<TypeTerm, { readonly kind: "declared" }>, supplied: BindingVector): BindingVector | TypePublicationStop {
  const setup = admitTypePublicationStep(deps.typeWork, 1, 3);
  if (setup !== null) return setup;
  const actual = deps.bindingScopeOf(receiver.definition);
  if (actual.classParameters.length !== receiver.arguments.length
    || actual.selfOwners.length !== 1 || actual.selfOwners[0] !== receiver.definition)
    return callerDefect(PORT, "a nominal field requires its actual receiver class and self scope");
  const classBindings: TypeBinding[] = [];
  for (let position = 0; position < actual.classParameters.length; position += 1) {
    const row = admitTypePublicationStep(deps.typeWork, 1, 1);
    if (row !== null) return row;
    const parameter = actual.classParameters[position];
    const type = receiver.arguments[position];
    if (parameter === undefined || type === undefined)
      return callerDefect(PORT, "a nominal field needs every actual receiver binding");
    classBindings.push({ kind: "bound", parameter, type });
  }
  return { ...supplied, classBindings, selfBindings: [{ kind: "bound", owner: receiver.definition, type: receiverType }] };
}

function referenceHolding<State>(deps: InferDeps<State>, type: Extract<TypeTerm, { readonly kind: "declared" }>): boolean | TypePublicationStop {
  const header = admitTypePublicationStep(deps.typeWork);
  if (header !== null) return header;
  const { definition } = type;
  const read = admitTypePublicationStep(deps.typeWork, 2 + definition.length);
  if (read !== null) return read;
  const provider = deps.nativeNominalHoldingOf(definition);
  if (provider !== null) return provider === "by-reference";
  if (deps.structuralCuts.declaration(definition)) return false;
  const owner = deps.itemOf(definition);
  if (owner.kind === "InterfaceDeclaration") return owner.tsonic.definition === definition && ordinaryObjectRepresentation(owner.tsonic.core);
  if ((owner.kind !== "ClassDeclaration" && owner.kind !== "ClassExpression") || owner.tsonic.definition !== definition) return false;
  let stop: TypePublicationStop | null = null;
  const reference = checkedReferenceClass(owner, (work, records) => (stop ??= admitTypePublicationStep(deps.typeWork, work, records)) === null);
  return stop ?? reference;
}

function evaluate<State>(frame: Frame<State>, item: Enumerated,
  reads: readonly FinalVariable[]): MemberStep<State> | NominalSelection<ContributionOutcome> | Result<DetectedFlowContribution>
  | CallOfferPressure | ConstructionTargetPressure | InheritedMemberPressure<State> | ClosurePlacementPressure | NativeCallOfferPressure {
  const { deps, unit } = frame;
  const common = { contribution: item.contribution, candidates: item.set.candidates, evidence: item.reached.evidence, reads };
  const settledType = (term: TypeTerm) => term.kind === "open" ? reads.find(variable => variable.variable === term.variable)?.value.type : undefined;
  const resolved = (type: TyId) => {
    const term = readType(deps.types, type);
    const final = settledType(term);
    return final === undefined ? term : readType(deps.types, final);
  };
  switch (item.reached.kind) {
    case "iteration": return ruleDefect("a selected iterator contribution must use its actual role continuation");
    case "await": {
      const { constraint, node, thrown, origin, evidence } = item.reached;
      const before = admitTypePublicationStep(deps.typeWork, 6, 4);
      if (before !== null) return refuseTypeConstruction(deps.typeWork, before, origin, unit);
      const input = { ...common, constraint };
      const incoming = present(evidence[0], "the reached await operand");
      const term = readType(deps.types, incoming.value.type);
      const subject = term.kind === "open" ? present(reads.find(row => row.variable === term.variable), "the solved await operand") : incoming;
      const error = subject.error ?? incoming.error;
      if (error !== null) return deps.rules.constraints.protocol.evaluate(input, error);
      const selected = deps.rules.protocol({ kind: "await", source: node, context: { occurrence: constraint.occurrence, origin,
        bindings: constraint.bindings }, asynchronous: true, subject: { ...subject.value, component: incoming.value.component },
        operands: [], yielded: null, sent: null, completion: null, thrown }, { typeWork: deps.typeWork, unit });
      return selected.kind === "refused" ? selected : deps.rules.constraints.protocol.evaluate(input, selected.value);
    }
    case "yield": {
      const { constraint, source, evidence } = item.reached;
      const before = admitTypePublicationStep(deps.typeWork, 3, 3);
      if (before !== null) return refuseTypeConstruction(deps.typeWork, before, source.origin, unit);
      const input = { ...common, constraint };
      const error = evidence.find(value => value.error !== null)?.error;
      if (error != null) return deps.rules.constraints.protocol.evaluate(input, error);
      const subject = constraint.subject === null ? null : present(evidence[0], "a direct yield operand").value;
      const selected = deps.rules.protocol({ kind: "yield", context: { occurrence: constraint.occurrence, origin: source.origin,
        bindings: constraint.bindings }, asynchronous: constraint.asynchronous, subject, operands: [], yielded: source.yielded,
        sent: constraint.result, completion: source.completion, thrown: source.thrown }, { typeWork: deps.typeWork, unit });
      return selected.kind === "refused" ? selected : deps.rules.constraints.protocol.evaluate(input, selected.value);
    }
    case "member": {
      const { constraint, origin, method } = item.reached;
      if (method !== null) {
        const term = readType(deps.types, constraint.receiver);
        const receiver = term.kind === "open" ? settledType(term) : constraint.receiver;
        if (receiver === undefined || reads.some(value => value.error !== null))
          return deps.rules.constraints.member.evaluate({ ...common, constraint, origin, storage: null, checkedRead: null, method, nativeProperty: false, requiredReference: null },
            { typeWork: deps.typeWork, unit });
        const lexical = reachedMethodScope(deps, method, receiver, constraint.bindings,
          (work, records) => admitTypePublicationStep(deps.typeWork, work, records));
        if (lexical.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, lexical.stop, origin, unit);
        if (lexical.kind === "composite") return { kind: "inherited-member-pressure", start: (earned, resume) =>
          selectCompositeMethod(deps, method, receiver, constraint.occurrence, origin, unit, earned, selected => {
            if ("kind" in selected) return resume(selected, null);
            return resume(deps.rules.constraints.member.evaluate({
              ...common, constraint, origin, storage: null, checkedRead: null, method: selected, nativeProperty: false, requiredReference: null,
            }, { typeWork: deps.typeWork, unit }), null, selected);
          }) };
        if (lexical.kind === "native") {
          const retained = admitTypePublicationStep(deps.typeWork, 2, 1);
          if (retained !== null) return refuseTypeConstruction(deps.typeWork, retained, origin, unit);
        }
        const actual = lexical.kind === "native" ? { ...method, bindings: lexical.bindings } : method;
        return deps.rules.constraints.member.evaluate({ ...common, constraint, origin, storage: null, checkedRead: null, method: actual, nativeProperty: false, requiredReference: null },
          { typeWork: deps.typeWork, unit });
      }
      const node = deps.checkedNodeOf({ kind: "body", value: constraint.occurrence });
      const admit = (work: number, records: number): boolean => admitTypePublicationStep(deps.typeWork, work, records) === null;
      const original = constraint.origins.length === 1 ? constraint.origins[0] : undefined;
      const authoredGuard = (constraint.chain === "guard" || constraint.chain === "guarded-result")
        && constraint.access === "read" && node?.kind === "PropertyAccessExpression";
      let requiredReference: TyId | null = null;
      let guardedReceiver: TypeTerm | null = null;
      if (authoredGuard && !reads.some(value => value.error !== null) && !common.evidence.some(value => value.error !== null)) {
        const holder = readType(deps.types, constraint.receiver);
        const receiver = holder.kind === "open" ? settledType(holder) : constraint.receiver;
        guardedReceiver = receiver === undefined || receiver === constraint.receiver ? holder : readType(deps.types, receiver);
        if (receiver !== undefined && guardedReceiver.kind === "declared" && guardedReceiver.facet === "instance" && guardedReceiver.extent === null) {
          const holding = referenceHolding(deps, guardedReceiver);
          if (typeof holding !== "boolean") return refuseTypeConstruction(deps.typeWork, holding, origin, unit);
          if (holding) requiredReference = receiver;
        }
      }
      const isNativeProperty = deps.isNativeProperty;
      if (isNativeProperty !== null && original?.kind === "declared" && constraint.access !== "call"
        && (node?.kind === "PropertyAccessExpression" || node?.kind === "ElementAccessExpression") && !reads.some(value => value.error !== null)) {
        const paid = admitTypePublicationStep(deps.typeWork, 1 + original.declaration.length);
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, unit);
        const property = isNativeProperty(original.declaration);
        if (typeof property !== "boolean") return refuseTypeConstruction(deps.typeWork, property, origin, unit);
        if (property) return deps.rules.constraints.member.evaluate({ ...common, constraint, origin,
          storage: null, checkedRead: null, method: null, nativeProperty: true, requiredReference }, { typeWork: deps.typeWork, unit });
      }
      const property = node?.kind === "PropertyAccessExpression" || node?.kind === "ElementAccessExpression" && "key" in node.tsonic;
      const receiver = property && original?.kind === "declared"
        ? guardedReceiver ?? resolved(constraint.receiver) : null;
      const staticField = receiver?.kind === "declared" && receiver.facet === "value" ? deps.staticField(constraint.occurrence) : null;
      const storage = staticField === null && property
        ? deps.sourceFields(item.set.body)?.field(node) ?? null
        : node?.kind === "BindingElement" && original?.kind === "declared" && constraint.access === "read"
          ? checkedSourceBindingFieldOf(deps.hirBody(item.set.body), node, constraint.key, original.declaration, {
            bodyOf: deps.hirBody, nodeOf: deps.checkedNodeOf, itemOf: deps.itemOf, bindingOf: deps.bindingOf,
            typeOf: type => readType(deps.types, type), admit,
          })
          : null;
      const stop = admitTypePublicationStep(deps.typeWork, 0);
      if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, origin, unit);
      const complete = (bound: BoundMemberStorage | null): MemberEvaluation<State> => {
        let checkedRead: TyId | null = null;
        if ((bound !== null || constraint.origins.length > 1 || receiver?.kind === "union") && constraint.access === "read"
          && (node?.kind === "PropertyAccessExpression" || node?.kind === "ElementAccessExpression") && node.tsonic.role === "value") {
          const stopped = admitTypePublicationStep(deps.typeWork);
          if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, origin, unit);
          const read = node.tsonic.value.views.read;
          if (read.kind === "available") checkedRead = read.value;
        }
        return deps.rules.constraints.member.evaluate({ ...common, constraint, origin, storage: bound, checkedRead, method: null, nativeProperty: false, requiredReference },
          { typeWork: deps.typeWork, unit });
      };
      let boundStorage: BoundMemberStorage | null = null;
      if (staticField !== null) {
        const definition = staticField.field.owner;
        const paid = admitTypePublicationStep(deps.typeWork, 1 + definition.length, 1);
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, unit);
        const scoped = projectBindingScope(constraint.bindings, deps.bindingScopeOf(definition),
          (work, records) => admitTypePublicationStep(deps.typeWork, work, records));
        if (scoped.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, scoped.stop, origin, unit);
        if (scoped.value === null) return callerDefect(PORT, "a static field needs its actual declaring scope");
        boundStorage = { staticField, bindings: scoped.value };
      } else if (storage === null && deps.nativeFieldHoldingOf != null && receiver?.kind === "declared"
        && receiver.facet === "instance" && receiver.extent === null && original?.kind === "declared"
        && !reads.some(value => value.error !== null)) {
        const definition = original.declaration;
        const read = admitTypePublicationStep(deps.typeWork, 2 + definition.length + receiver.definition.length);
        if (read !== null) return refuseTypeConstruction(deps.typeWork, read, origin, unit);
        const holding = deps.nativeFieldHoldingOf(definition, receiver.definition);
        if (holding !== null) {
          const base = readType(deps.types, constraint.receiver);
          const receiverType = base.kind === "open" ? settledType(base) : constraint.receiver;
          if (receiverType === undefined) return callerDefect(PORT, "a native field needs its actual solved receiver");
          const bindings = nominalFieldBindings(deps, receiverType, receiver, constraint.bindings);
          if ("kind" in bindings) return refuseTypeConstruction(deps.typeWork, bindings, origin, unit);
          const scoped = projectBindingScope(bindings, deps.bindingScopeOf(definition),
            (work, records) => admitTypePublicationStep(deps.typeWork, work, records));
          if (scoped.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, scoped.stop, origin, unit);
          if (scoped.value === null) return callerDefect(PORT, "a native field needs its actual selected declaration scope");
          const keep = admitTypePublicationStep(deps.typeWork, 1, 1);
          if (keep !== null) return refuseTypeConstruction(deps.typeWork, keep, origin, unit);
          boundStorage = { nativeField: definition, receiver: receiverType, holding, bindings: scoped.value };
        }
      } else if (storage !== null) {
        const declaration = storage.field;
        const paid = admitTypePublicationStep(deps.typeWork, 1 + declaration.length, 1);
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, unit);
        let receiverType = storage.receiver;
        if (storage.kind === "application-result") {
          const entered = admitTypePublicationStep(deps.typeWork, 1);
          if (entered !== null) return refuseTypeConstruction(deps.typeWork, entered, origin, unit);
          if (reads.some(value => value.error !== null)) return complete(null);
          const expected = readType(deps.types, constraint.receiver);
          const actual = expected.kind === "open" ? settledType(expected) : constraint.receiver;
          if (actual === undefined) return callerDefect(PORT, "an application-result field needs its solved receiver");
          const actualType = readType(deps.types, actual);
          let selected = actual;
          if (authoredGuard) {
            if (actualType.kind !== "optional") return callerDefect(PORT, "an application-result chain needs its actual optional receiver");
            const payload = admitTypePublicationStep(deps.typeWork);
            if (payload !== null) return refuseTypeConstruction(deps.typeWork, payload, origin, unit);
            selected = actualType.value;
          }
          const term = selected === actual ? actualType : readType(deps.types, selected);
          if (term.kind !== "declared" || term.facet !== "instance" || term.definition !== storage.declaration || term.extent !== null)
            return callerDefect(PORT, "an application-result field needs its actual native receiver class");
          receiverType = selected;
        }
        const scope = deps.bindingScopeOf(declaration);
        const inheritedFrom = storage.inheritedFrom;
        if (inheritedFrom !== undefined) {
          if (reads.some(value => value.error !== null)) return complete(null);
          const receiver = readType(deps.types, receiverType);
          let instance = receiverType;
          if (receiver.kind === "self" && receiver.owner === storage.declaration) {
            const entered = admitTypePublicationStep(deps.typeWork, 1 + receiver.owner.length, 4);
            if (entered !== null) return refuseTypeConstruction(deps.typeWork, entered, origin, unit);
            const lexicalScope = deps.bindingScopeOf(receiver.owner);
            const table = viewTypes(deps.types);
            const terms: TypeTerm[] = [];
            const arguments_: TyId[] = [];
            for (const parameter of lexicalScope.classParameters) {
              const row = admitTypePublicationStep(deps.typeWork, 1 + parameter.length, 2);
              if (row !== null) return refuseTypeConstruction(deps.typeWork, row, origin, unit);
              arguments_.push(tyId(table.terms.length + terms.length));
              terms.push({ kind: "param", parameter });
            }
            const root = terms.length;
            terms.push({ kind: "declared", definition: receiver.owner, facet: "instance", extent: null, arguments: arguments_ });
            const graph = internTypeGraph({ types: deps.types, work: deps.typeWork }, {
              typeBase: table.terms.length, signatureBase: table.signatures.length, terms, signatures: [],
            });
            if (graph.kind !== "complete") return refuseTypeConstruction(deps.typeWork, graph, origin, unit);
            instance = present(graph.value.types[root], "the lexical class application");
          } else if (receiver.kind !== "declared" || receiver.facet !== "instance" || receiver.definition !== storage.declaration)
            return callerDefect(PORT, "an inherited field needs its actual held class instance");
          const start = admitTypePublicationStep(deps.typeWork, 1 + inheritedFrom.length, 2);
          if (start !== null) return refuseTypeConstruction(deps.typeWork, start, origin, unit);
          return { kind: "inherited-member-pressure", start: (earned, resume) =>
            selectAppliedClass(deps, constraint.occurrence, origin, unit, instance, storage.declaration, inheritedFrom,
              constraint.bindings, earned, (_terminal, bindings) => {
                const scoped = projectBindingScope(bindings, scope, (work, records) => admitTypePublicationStep(deps.typeWork, work, records));
                if (scoped.kind === "resource-stop") return resume(refuseTypeConstruction(deps.typeWork, scoped.stop, origin, unit), null);
                if (scoped.value === null) return callerDefect(PORT, "an inherited field needs its actual declaring scope");
                const retained = admitTypePublicationStep(deps.typeWork, 1, 2);
                if (retained !== null) return resume(refuseTypeConstruction(deps.typeWork, retained, origin, unit), null);
                return resume(complete({ field: storage, bindings: scoped.value }), scoped.value);
              }) };
        }
        let supplied: BindingVector | { readonly capturedClass: BindingVector } = constraint.bindings;
        if (storage.parent === null || storage.container === "nominal") {
          const receiver = readType(deps.types, receiverType);
          if (receiver.kind === "declared" && storage.declaration === receiver.definition) {
            const bindings = nominalFieldBindings(deps, receiverType, receiver, supplied);
            if ("kind" in bindings) return refuseTypeConstruction(deps.typeWork, bindings, origin, unit);
            supplied = bindings;
          } else if (receiver.kind === "self" && receiver.owner === storage.declaration
            && scope.classParameters.length !== 0 && supplied.classBindings.length === 0) {
            const held = admitTypePublicationStep(deps.typeWork, 1, 1);
            if (held !== null) return refuseTypeConstruction(deps.typeWork, held, origin, unit);
            supplied = { capturedClass: supplied };
          }
        }
        const scoped = projectBindingScope(supplied, scope,
          (work, records) => admitTypePublicationStep(deps.typeWork, work, records));
        if (scoped.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, scoped.stop, origin, unit);
        if (scoped.value === null) return callerDefect(PORT, "a native field needs its actual selected declaration scope");
        boundStorage = { field: storage, bindings: scoped.value };
      }
      return complete(boundStorage);
    }
    case "index": return deps.rules.constraints.index.evaluate({ ...common, constraint: item.reached.constraint, origin: item.reached.origin },
      { typeWork: deps.typeWork, unit });
    case "eq": {
      const { constraint } = item.reached;
      return deps.rules.constraints.eq.evaluate({ ...common, constraint,
        origin: () => present(deps.checkedNodeOf({ kind: "body", value: constraint.occurrence }) ?? undefined, "the actual equality source").origin,
      }, { typeWork: deps.typeWork, unit });
    }
    case "op": {
      const { constraint } = item.reached;
      const { operator } = constraint;
      const [first, second] = constraint.operands;
      let qualification: OperatorQualification | null = null;
      if (operator === "typeof" && first !== undefined && resolved(first).kind !== "error") {
        const paid = admitTypePublicationStep(deps.typeWork, 2);
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, deps.hirBody(constraint.occurrence.body).root.origin, unit);
        const node = deps.checkedNodeOf({ kind: "body", value: constraint.occurrence });
        if (node?.kind !== "TypeOfExpression") return callerDefect(PORT, "typeof requires the actual checked expression");
        const bases = node.tsonic.numericBases;
        if (bases.length > 0) {
          const retained = admitTypePublicationStep(deps.typeWork, 1, 1);
          if (retained !== null) return refuseTypeConstruction(deps.typeWork, retained, node.origin, unit);
          qualification = { kind: "numeric-category", bases };
        }
      }
      if (operator === "instanceof" && first !== undefined && second !== undefined
        && resolved(first).kind !== "error" && resolved(second).kind !== "error") {
        let stopped: ReturnType<typeof admitTypePublicationStep> = null;
        const source = checkedClassTestOf(constraint.occurrence, {
          nodeOf: deps.checkedNodeOf, itemOf: deps.itemOf, bindingOf: deps.bindingOf,
          typeOf: type => readType(deps.types, type),
          admit: (work, records) => (stopped ??= admitTypePublicationStep(deps.typeWork, work, records)) === null,
        });
        const cut = stopped ?? (source === null ? null : admitTypePublicationStep(deps.typeWork, 2, 1));
        if (cut !== null) {
          const origin = deps.checkedNodeOf({ kind: "body", value: constraint.occurrence })?.origin
            ?? deps.hirBody(constraint.occurrence.body).root.origin;
          return refuseTypeConstruction(deps.typeWork, cut, origin, unit);
        }
        if (source !== null) qualification = { kind: "class-test", source };
      }
      if ((operator === "==" || operator === "!=" || operator === "===" || operator === "!==") && first !== undefined && second !== undefined) {
        const left = resolved(first);
        const right = resolved(second);
        if (left.kind === "declared" && right.kind === "declared" && left.facet === "instance" && right.facet === "instance"
          && left.extent === null && right.extent === null) {
          const leftReference = referenceHolding(deps, left);
          const reference = leftReference === true && left !== right ? referenceHolding(deps, right) : leftReference;
          const cut = reference === true ? admitTypePublicationStep(deps.typeWork, 0, 1) : typeof reference === "boolean" ? null : reference;
          if (cut !== null) {
            const origin = deps.checkedNodeOf({ kind: "body", value: constraint.occurrence })?.origin
              ?? deps.hirBody(constraint.occurrence.body).root.origin;
            return refuseTypeConstruction(deps.typeWork, cut, origin, unit);
          }
          if (reference === true) qualification = { kind: "nominal-reference-equality", left, right };
        }
        const operand = left.kind === "optional" && right.kind === "intrinsic" && right.intrinsic === "absence" ? 0
          : right.kind === "optional" && left.kind === "intrinsic" && left.intrinsic === "absence" ? 1 : null;
        const optional = operand === 0 ? left : operand === 1 ? right : null;
        if (optional === null && (left.kind === "union" || right.kind === "union"
          || left.kind === "optional" && readType(deps.types, left.value).kind === "union"
          || right.kind === "optional" && readType(deps.types, right.value).kind === "union")) {
          const cut = admitTypePublicationStep(deps.typeWork, 1, 1);
          if (cut !== null) return refuseTypeConstruction(deps.typeWork, cut, deps.hirBody(constraint.occurrence.body).root.origin, unit);
          qualification = { kind: "sum-equality", referenceHolding: type => referenceHolding(deps, type) };
        }
        if (operand !== null && optional?.kind === "optional" && readType(deps.types, optional.value).kind === "shape") {
          const node = deps.checkedNodeOf({ kind: "body", value: constraint.occurrence });
          const before = admitTypePublicationStep(deps.typeWork);
          if (node?.kind === "BinaryExpression" && node.tsonic.role === "comparison") {
            if (before !== null) return refuseTypeConstruction(deps.typeWork, before, node.origin, unit);
            const reached = operand === 0 ? node.left : node.right;
            const selected = item.reached.evidence[operand]?.value.component;
            if (selected?.kind !== "body" || selected.value.body !== item.set.body || selected.value.node !== reached.id)
              return callerDefect(PORT, "a comparison must retain its actual authored operand");
            let field = reached;
            while (field.kind === "ParenthesizedExpression") {
              const cut = admitTypePublicationStep(deps.typeWork);
              if (cut !== null) return refuseTypeConstruction(deps.typeWork, cut, node.origin, unit);
              field = field.expression;
            }
            if ((field.kind === "PropertyAccessExpression" || field.kind === "Identifier") && field.tsonic.role === "value"
              && (field.kind === "PropertyAccessExpression" || field.tsonic.resolution.kind === "local")) {
              const presence = deps.sourceFields(item.set.body)?.presence(field);
              const stop = admitTypePublicationStep(deps.typeWork, 0);
              if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, unit);
              if (presence != null) qualification = { kind: "absence", operand, at: selected.value, presence };
            }
          }
        }
      }
      return deps.rules.constraints.op.evaluate({ ...common, constraint, qualification,
        origin: () => present(deps.checkedNodeOf({ kind: "body", value: constraint.occurrence }) ?? undefined, "the actual operator source").origin,
      }, { typeWork: deps.typeWork, unit });
    }
    case "flow": case "literal": {
      const reached = item.reached;
      const source = present(deps.checkedNodeOf({ kind: "body", value: reached.constraint.occurrence }) ?? undefined, "the actual selected operand source");
      const input = { ...common, origin: source.origin };
      const work = { typeWork: deps.typeWork, unit };
      if (reached.kind === "literal") return deps.rules.constraints.literal.evaluate({ ...input, constraint: reached.constraint }, work);
      const constraint = reached.constraint;
      const evidence = reached.evidence[1]?.value;
      const destination = evidence?.component;
      let qualification: FlowQualification | null = null;
      if ((constraint.role === "return" || constraint.role === "initialization" && constraint.from !== constraint.to)
        && destination?.kind === "item" && evidence?.category.kind === "dynamic") {
        const stopped = admitTypePublicationStep(deps.typeWork, 0);
        if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, source.origin, unit);
        const target = resolved(constraint.to);
        const raw = readType(deps.types, constraint.from);
        const from = settledType(raw) ?? constraint.from;
        const incoming = from === constraint.from ? raw : readType(deps.types, from);
        if (from !== constraint.to && incoming.kind === "shape" && target.kind === "shape") {
          const paid = admitTypePublicationStep(deps.typeWork, 1 + item.set.body.length, 1);
          if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, source.origin, unit);
          const selected = checkedReferenceFlowOf(deps.hirBody(item.set.body), source, constraint.role, destination.value,
            from, constraint.to, { bodyOf: deps.hirBody, nodeOf: deps.checkedNodeOf, itemOf: deps.itemOf, bindingOf: deps.bindingOf,
              typeOf: type => readType(deps.types, type),
              admit: (work, records) => admitTypePublicationStep(deps.typeWork, work, records) === null });
          const stop = admitTypePublicationStep(deps.typeWork, selected ? 1 : 0, selected ? 1 : 0);
          if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, source.origin, unit);
          if (selected) qualification = { kind: "reference", role: constraint.role, at: destination.value,
            operand: constraint.occurrence, from, to: constraint.to };
        } else if (constraint.role === "return" && incoming.kind === "optional"
          && (target.kind === "shape" || target.kind === "declared") && incoming.value === constraint.to) {
          const paid = admitTypePublicationStep(deps.typeWork, 1 + item.set.body.length, 1);
          if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, source.origin, unit);
          const presence = checkedOptionalReferenceReturnOf(deps.hirBody(item.set.body), source, destination.value,
            from, constraint.to, {
              bodyOf: deps.hirBody, nodeOf: deps.checkedNodeOf, itemOf: deps.itemOf, bindingOf: deps.bindingOf,
              typeOf: type => readType(deps.types, type),
              admit: (work, records) => admitTypePublicationStep(deps.typeWork, work, records) === null,
            });
          const stop = admitTypePublicationStep(deps.typeWork, 0);
          if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, source.origin, unit);
          if (presence !== null) qualification = { kind: "return", at: destination.value, operand: constraint.occurrence, presence };
        }
      }
      return deps.rules.constraints.flow.evaluate({ ...input, constraint, qualification,
        scopeOf: () => deps.bindingScopeOf(deps.hirBody(item.set.body).owner) }, work);
    }
    case "call": case "construct": {
      const reached = item.reached;
      const referenceArgument: ReadReferenceArgument = request => {
        if (admitTypePublicationStep(deps.typeWork) !== null) return null;
        return checkedReferenceArgumentViewOf({ ...request, body: deps.hirBody(item.set.body) }, {
          bodyOf: deps.hirBody, nodeOf: deps.checkedNodeOf, itemOf: deps.itemOf, bindingOf: deps.bindingOf, typeOf: type => readType(deps.types, type),
          admit: (work, records) => admitTypePublicationStep(deps.typeWork, work, records) === null,
        });
      };
      const shared = { ...common, origin: reached.origin, typeWork: deps.typeWork, unit, referenceArgument,
        nativeArgumentStorage: (occurrence: NodeRef) => checkedNativeArgumentStorageOf(occurrence, {
          bodyOf: deps.hirBody, nodeOf: deps.checkedNodeOf, itemOf: deps.itemOf, parentOf: deps.checkedParentOf,
          ...(frame.returnedLocations === null ? {} : { returnedLocationOf: (body: BodyId, producer: NodeId) => {
            if (admitTypePublicationStep(deps.typeWork, body.length) !== null) return null;
            return frame.returnedLocations?.get(body)?.get(producer) ?? null;
          } }),
          admit: (work, records) => admitTypePublicationStep(deps.typeWork, work, records) === null,
        }) };
      if (reached.kind === "call") {
        const { occurrence } = reached.constraint;
        const methods = frame.nativeMethods;
        const stopped = methods === null ? null : admitTypePublicationStep(deps.typeWork, 1 + occurrence.body.length);
        if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, reached.origin, unit);
        const nativeMethod = methods?.get(occurrence.body)?.get(occurrence.node)?.member ?? null;
        return deps.rules.constraints.call.evaluate({ ...shared, constraint: reached.constraint, authored: reached.authored,
          scope: reached.scope, nativeMethod, checkedBodyOf: deps.hirBody,
          staticQualifier: (at: NodeRef, declaration: DefId, receiver: TyId, admit: (work: number, records: number) => boolean) =>
            checkedClassCallQualifierOf(at, declaration, { nodeOf: deps.checkedNodeOf, bindingOf: deps.bindingOf, itemOf: deps.itemOf,
              typeOf: type => readType(deps.types, type), admit }, receiver) !== null });
      }
      return deps.rules.constraints.construct.evaluate({ ...shared, constraint: reached.constraint, selection: reached.selection,
        appliedSignature: reached.appliedSignature, action: reached.action, bindings: reached.bindings });
    }
    case "construct-literal": return deps.rules.constraints.constructLiteral.evaluate({ ...common, constraint: item.reached.constraint,
      origin: item.reached.origin, bindings: item.reached.bindings, typeWork: deps.typeWork, unit });
    case "closure": {
      const { constraint, origin } = item.reached;
      const callbackInputsOf = frame.generated.callbackInputsOf;
      const read = callbackInputsOf === null ? null : admitTypePublicationStep(deps.typeWork, 1 + constraint.created.length);
      if (read !== null) return refuseTypeConstruction(deps.typeWork, read, origin, unit);
      const contextual = callbackInputsOf?.(constraint.created)?.formals ?? noContextualFormals;
      return deps.rules.constraints.closure.evaluate({ ...common, constraint, origin, contextual }, { typeWork: deps.typeWork, unit });
    }
    case "default": return deps.rules.constraints.default.evaluate({ ...common, constraint: item.reached.constraint });
  }
}

function contributionOf(result: Result<MemberRuleCompletion>): Result<ContributionOutcome> {
  if (result.kind === "refused") return result;
  if (result.value.kind !== "contribution" && result.value.kind !== "accessor")
    return ruleDefect("A paused inference contribution must complete as that contribution.");
  return { ...result, value: result.value.value };
}

function refused(...diagnostics: Diagnostic[]): Extract<Step<never>, { readonly kind: "done" }> {
  const [first, ...rest] = diagnostics;
  return { kind: "done", value: { kind: "refused", diagnostics: [present(first, "the refusal's diagnostic"), ...rest] } };
}

function limitDiagnostic(group: InferenceGroup, limit: string, maximum: number): Diagnostic {
  return resourceLimitDiagnostic({ owner: "infer", limit, maximum, site: { kind: "none" },
    unit: { request: { query: "solutionOf", key: group.id }, position: { kind: "result" } } });
}

function ruleDefect(message: string): never {
  return throwInvariant({ owner: "infer", query: null, origin: null, message: `${PORT}: ${message}` });
}

function present<Value>(value: Value | undefined, what: string): Value {
  return requirePresent(value, { owner: "infer", query: null, origin: null, message: `${PORT}: ${what} is missing` });
}
