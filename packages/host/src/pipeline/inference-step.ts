import type { Result, UnitErrorRead, UnitRef, UnitRequest } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { BodyId, DefId, NodeId, NodeRef, SourceNodeRef, TyId } from "../ids/contract.js";
import type { CheckedNativeArgumentStorageRead, HirBody, HirCallableEndpoint } from "../ir-hir/contract.js";
import { checkedClassCallQualifierOf, checkedNativeArgumentStorageOf, checkedReferenceArgumentViewOf, isCallableFamilyPair } from "../ir-hir/index.js";
import type { ClassSelectionDeps, ClassSelectionSolveAnswer, ClassSelectionSolveRequest, GroupConstraints, GroupSolution, OfferRequest, PlacementAnswer, PlacementPaused } from "../infer/contract.js";
import type { ApplicationDecision, NominalSelection, InferenceGroup, InferenceVariable, InferredPartRequest, InferredPartType, InferenceDeclaration, PlacedSignature, ReadReferenceArgument, ReadyMemberSelection } from "../ir-infer/contract.js";
import { inferredPartKey } from "../ir-infer/index.js";
import type { ArtifactBindings, BodyInstance, ReceiverAccess, Signature, SignatureRequest, TypeTable } from "../ir-types/contract.js";
import { admitTypePublicationStep } from "../ir-types/index.js";
import type { DataflowAccount, DataflowStop } from "../dataflow/contract.js";
import { chargeResultEntries, chargeWork } from "../dataflow/index.js";
import type { ElaborateDeps, SelectedCallTarget } from "../elaborate/contract.js";
import { admitArtifactIdentity } from "../ir-facts/index.js";
import type { ReplayTirCandidate } from "../ir-program/contract.js";
import { pipelineWiring } from "./wiring.js";

export interface InferencePublication extends Omit<GroupSolution, "memberInventories"> {
  readonly group: InferenceGroup;
  readonly constraints: GroupConstraints;
  readonly signatureVariables: ReadonlyMap<string, Extract<InferenceVariable, { readonly kind: "signature" }>>;
  readonly memberInventories: ReadonlyMap<BodyId, ReadonlyMap<NodeId, ReadyMemberSelection>>;
  readonly placed: ReadonlyMap<BodyId, PlacedSignature>;
}

export interface InferencePlacementViews {
  readonly types: TypeTable;
  readonly declarationOf: (definition: DefId) => InferenceDeclaration | null;
}

export interface CompletedPlacement {
  readonly requests: readonly PlacementPaused["requests"][number][];
  readonly answers: readonly PlacementAnswer[];
}

function fail(message: string): never {
  return throwInvariant({ owner: "pipeline", query: null, origin: null, message });
}

export function candidateReplayOf<State>(deps: ElaborateDeps<State>, account: DataflowAccount, checked: HirBody, instance: BodyInstance,
  declaredSignature: (request: SignatureRequest) => Result<Signature>, unit: UnitRequest,
  source: Pick<CheckedNativeArgumentStorageRead, "bodyOf" | "parentOf">, offerDeps: ClassSelectionDeps,
  refuseDeclaration: (definition: DefId) => Extract<Result<never>, { kind: "refused" }>,
  selectClass: (request: Exclude<ClassSelectionSolveRequest, { kind: "form-cut" }>) => Result<ClassSelectionSolveAnswer>): ReplayTirCandidate {
  return (invocation, result) => {
    const header = chargeWork(account, 1);
    if (header !== null) return header;
    const { input } = invocation;
    const { occurrence, origin } = input.context;
    const settle = <Value, Next>(selection: NominalSelection<Value>, finish: (value: Result<Value>) => Next): Next =>
      pipelineWiring.infer.completeNominalSelection(offerDeps, origin, unit, () => input.context.bindings,
        (request, resume) => {
          if (request.kind === "form-cut") return finish(refuseDeclaration(request.definition));
          const answer = selectClass(request);
          return answer.kind === "refused" ? finish(answer) : resume(answer.value);
        }, finish, selection);
    const call = deps.nodeOf({ kind: "body", value: occurrence });
    if (occurrence.body !== instance.body || call?.kind !== "CallExpression" || call.origin !== origin
      || call.tsonic.application.kind !== "available")
      return fail("A binding-dependent call must retain its original checked occurrence.");
    const authored = call.tsonic.application.value;
    if (authored.arguments.length !== input.arguments.length || authored.kind !== "call")
      return fail("A binding-dependent call must retain its actual checked arguments.");
    const { bodyOf, parentOf } = source;
    const referenceArgument: ReadReferenceArgument = request => checkedReferenceArgumentViewOf({ ...request, body: checked }, {
      bodyOf, nodeOf: deps.nodeOf, itemOf: deps.itemOf, bindingOf: deps.bindingOf, typeOf: deps.typeOf,
      admit: (work, records) => admitTypePublicationStep(deps.typeWork, work, records) === null,
    });
    const nativeArgumentStorage = (argument: NodeRef) => checkedNativeArgumentStorageOf(argument, {
      bodyOf, nodeOf: deps.nodeOf, itemOf: deps.itemOf, parentOf, admit: (work, records) => admitTypePublicationStep(deps.typeWork, work, records) === null,
    });
    const candidateSource = { referenceArgument, nativeArgumentStorage, checkedBodyOf: bodyOf,
      staticQualifier: (occurrence: NodeRef, declaration: DefId, receiver: TyId, admit: (work: number, records: number) => boolean) =>
        checkedClassCallQualifierOf(occurrence, declaration, { nodeOf: deps.nodeOf, itemOf: deps.itemOf, typeOf: deps.typeOf,
          bindingOf: deps.bindingOf, admit }, receiver) !== null };
    const complete = (decision: ApplicationDecision, target: SelectedCallTarget): ReturnType<ReplayTirCandidate> => {
      if (decision.result !== result) return fail("A bound candidate must retain the originally verified result carrier.");
      const applied = pipelineWiring.elaborate.elaborateSelectedCall(deps, decision, instance.bindings, { target, argumentAt: position => {
        const argument = input.arguments[position];
        if (argument === undefined) return undefined;
        if (argument.kind === "value") return { kind: "value", expression: argument.occurrence.node };
        const tuple = argument.tuple;
        return { kind: "spread", expression: argument.occurrence.node, tuple: tuple === null ? null
          : { length: tuple.length, typeAt: position => tuple[position]?.type } };
      } }, origin, unit);
      return applied.kind === "refused" ? applied : { kind: "complete", value: applied.value };
    };
    const checkArguments = (): DataflowStop | null => {
      for (let position = 0; position < input.arguments.length; position += 1) {
        const rowRead = chargeWork(account, 1);
        if (rowRead !== null) return rowRead;
        const argument = input.arguments[position];
        const original = authored.arguments[position];
        if (argument === undefined || argument.occurrence.body !== instance.body || original?.expression !== argument.occurrence.node
          || original.kind !== argument.kind || invocation.rule === "authored-candidate" && (argument.kind !== "value" || argument.tuple !== null))
          return fail("A binding-dependent call must transport its actual authored argument roles.");
      }
      return null;
    };
    if (invocation.rule === "authored-candidate") {
      const { implementation } = invocation.input;
      const paid = chargeWork(account, 1 + implementation.length);
      if (paid !== null) return paid;
      const family = offerDeps.callableFamilyOf(implementation);
      const offers = authored.authoredOffers;
      if (authored.receiver !== null || offers === null || family?.kind !== "implementation" || family.family.implementation !== implementation
        || family.family.headers.length !== offers.declarations.length || offers.declarations.length < 2)
        return fail("A binding-dependent ordered call retains its actual checked offer family.");
      const argumentsStop = checkArguments();
      if (argumentsStop !== null) return argumentsStop;
      type Selection = { readonly kind: "done"; readonly value: Result<ApplicationDecision> }
        | { readonly kind: "waiting"; readonly request: OfferRequest; readonly resume: (answer: Signature) => Selection };
      const price = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
      if (price !== null) return price;
      const pressure = deps.rules.authoredCandidate(invocation.input, candidateSource, { typeWork: deps.typeWork, unit });
      let selection = pipelineWiring.infer.selectAuthoredOffer<ApplicationDecision, Selection>(offerDeps,
        { offers, family: family.family }, pressure, occurrence, origin, unit,
        (request, resume) => ({ kind: "waiting", request, resume }), settle, application => application, value => ({ kind: "done", value }));
      while (selection.kind === "waiting") {
        const { request, resume } = selection;
        if (request.kind === "form-cut") return refuseDeclaration(request.definition);
        const selected = declaredSignature(request.request);
        if (selected.kind === "refused") return selected;
        selection = resume(selected.value);
      }
      return selection.value.kind === "refused" ? selection.value : complete(selection.value.value, { kind: "ordinary", qualifier: null });
    }
    const candidateInput = invocation.input;
    const list = authored.candidates;
    const candidate = candidateInput.candidates[0];
    if (candidateInput.kind !== (authored.valueOperand === null ? "call" : "value-call") || candidateInput.candidates.length !== 1
      || candidate === undefined || list.kind !== "available")
      return fail("A binding-dependent call must retain its actual candidate and operands.");
    const savedReceiver = candidateInput.receiver;
    if (authored.receiver === null ? savedReceiver !== null : savedReceiver?.component.kind !== "body"
      || savedReceiver.component.value.body !== occurrence.body || savedReceiver.component.value.node !== authored.receiver)
      return fail("A binding-dependent call must retain its actual checked receiver operand.");
    let matched = false;
    for (let position = 0; position < checked.candidateLists.length; position += 1) {
      const rowRead = chargeWork(account, 1);
      if (rowRead !== null) return rowRead;
      const row = checked.candidateLists[position];
      if (row === undefined) return fail("A checked candidate inventory must be dense.");
      if (row.id !== list.value) continue;
      const candidateRead = chargeWork(account, 1);
      if (candidateRead !== null) return candidateRead;
      const original = row.candidates[candidate.ordinal];
      matched = original?.ordinal === candidate.ordinal && original.declaration === candidate.declaration;
      break;
    }
    if (!matched) return fail("A binding-dependent call must select its actual checked candidate.");
    const argumentsStop = checkArguments();
    if (argumentsStop !== null) return argumentsStop;
    const { advertised, api } = candidate;
    let target: SelectedCallTarget = { kind: "ordinary", qualifier: null };
    let nativeHolding: ReceiverAccess | null = null;
    if (savedReceiver !== null && authored.receiver !== null) {
      const paid = chargeWork(account, 2) ?? chargeResultEntries(account, 1);
      if (paid !== null) return paid;
      const term = deps.typeOf(savedReceiver.type);
      if (term.kind === "declared" && term.facet === "value" || term.kind === "intersection") {
        let stopped: DataflowStop | null = null;
        const qualifier = checkedClassCallQualifierOf(occurrence, api.declaration, { nodeOf: deps.nodeOf, itemOf: deps.itemOf,
          typeOf: deps.typeOf, bindingOf: deps.bindingOf,
          admit: (work, records) => (stopped ??= chargeWork(account, work) ?? chargeResultEntries(account, records)) === null }, savedReceiver.type);
        if (stopped !== null) return stopped;
        if (qualifier === null) return fail("A replayed static call must retain its actual class qualifier.");
        target = { kind: "ordinary", qualifier };
      } else if (term.kind === "array" || term.kind === "self" || term.kind === "merged-interface"
        || term.kind === "declared" && term.facet === "instance" && term.extent === null) {
        const operand = deps.nodeOf({ kind: "body", value: { body: occurrence.body, node: authored.receiver } });
        if (operand === null) return fail("A replayed method call requires its checked receiver.");
        const lexical = operand.kind === "SuperKeyword";
        if (lexical && term.kind !== "declared") return fail("A replayed base call requires its actual base class carrier.");
        if (!lexical && term.kind === "declared" && api.role === "api-signature" && deps.nativeMethodHoldingOf !== null) {
          const authority = chargeWork(account, 2 + api.declaration.length + term.definition.length);
          if (authority !== null) return authority;
          nativeHolding = deps.nativeMethodHoldingOf(api.declaration, term.definition);
        }
        target = { kind: lexical ? "lexical-base" : term.kind === "array" || nativeHolding === "by-reference" ? "bound-reference"
          : nativeHolding === "in-place" ? "bound-place" : "virtual", node: authored.receiver, carrier: savedReceiver.type };
      } else return fail("A replayed call must retain its actual selected receiver carrier.");
    } else {
      const stopped = chargeWork(account, 1);
      if (stopped !== null) return stopped;
      const operand = authored.valueOperand;
      if (operand !== null) {
        if (operand !== call.expression.id) return fail("A replayed value call must use its checked callee operand.");
        const retained = chargeResultEntries(account, 1);
        if (retained !== null) return retained;
        target = { kind: "indirect", operand };
      }
    }
    const split = advertised.declaration !== api.declaration;
    if (advertised.declaration !== candidate.declaration || (!split
      && (advertised.signature !== api.signature || advertised.role !== api.role || advertised.body !== api.body)))
      return fail("A binding-dependent call must retain its actual admitted endpoint correspondence.");
    if (split) {
      const admission = chargeWork(account, 2);
      if (admission !== null) return admission;
      if (!isCallableFamilyPair(advertised, offerDeps.callableFamilyOf(advertised.declaration), api, offerDeps.callableFamilyOf(api.declaration)))
        return fail("A binding-dependent overload must retain its actual checked family.");
    }
    const decide = (applied: typeof candidateInput): ReturnType<ReplayTirCandidate> => {
      const selection = deps.rules.candidate(applied, candidateSource, { typeWork: deps.typeWork, unit });
      return settle(selection, selected => {
        if (selected.kind === "refused") return selected;
        if (selected.value.kind !== "decided")
          return fail("A bound candidate must produce a completed selected application.");
        return complete(selected.value.decision, target);
      });
    };
    if (target.kind === "indirect") {
      const component = candidateInput.callee.component;
      if (component.kind !== "body" || component.value.body !== occurrence.body || component.value.node !== target.operand)
        return fail("A bound indirect call must keep its actual callee operand.");
      return decide(candidateInput);
    }
    const bindings: ArtifactBindings = { kind: "instantiated", bindings: candidate.bindings };
    const place = (endpoint: HirCallableEndpoint): Result<Signature> | DataflowStop => {
      const endpointRead = chargeWork(account, 1);
      if (endpointRead !== null) return endpointRead;
      const declaration = deps.itemOf(endpoint.declaration);
      const invalid = () => fail("A binding-dependent call must retain its actual admitted endpoint correspondence.");
      if (declaration.kind === "FunctionDeclaration") {
        if (savedReceiver !== null) return invalid();
      } else if (declaration.kind === "MethodDeclaration" || declaration.kind === "MethodSignature") {
        if (savedReceiver === null || declaration.kind === "MethodSignature" && target.kind !== "virtual" && nativeHolding === null) return invalid();
      } else
        return invalid();
      const metadata = declaration.tsonic;
      if (!("signatures" in metadata)) return invalid();
      let ordinal = 0;
      for (let position = 0; position < metadata.signatures.length; position += 1) {
        const rowRead = chargeWork(account, 1);
        if (rowRead !== null) return rowRead;
        const original = metadata.signatures[position];
        if (original === undefined) return fail("A checked signature inventory must be dense.");
        if (original.role !== endpoint.role) continue;
        if (original.declaration === endpoint.declaration && original.signature === endpoint.signature && original.body === endpoint.body) {
          const cost = chargeWork(account, endpoint.declaration.length) ?? admitArtifactIdentity(bindings, account) ?? chargeResultEntries(account, 1);
          if (cost !== null) return cost;
          const selected = declaredSignature({ definition: endpoint.declaration, endpoint: endpoint.role, ordinal, bindings });
          if (selected.kind === "ok" && selected.value.declaration !== endpoint.declaration)
            return fail("A replayed endpoint must retain its independently selected declaration.");
          return selected;
        }
        ordinal += 1;
      }
      return fail("A binding-dependent call must resume the exact original checked endpoint.");
    };
    const placedHeader = place(advertised);
    if (placedHeader.kind !== "ok") return placedHeader;
    if (placedHeader.value.result !== result)
      return fail("A replayed candidate must retain the independently selected advertised result.");
    const implementation = split ? place(api) : placedHeader;
    if (implementation.kind !== "ok") return implementation;
    return decide({ ...candidateInput, candidates: [{ ...candidate,
      advertisedSignature: placedHeader.value.id, apiSignature: implementation.value.id }] });
  };
}

function sameSignatureOwner(expected: SourceNodeRef | null, actual: SourceNodeRef | null): boolean {
  if (expected === null || actual === null) return expected === actual;
  return expected.value.node === actual.value.node && (expected.kind === "body"
    ? actual.kind === "body" && expected.value.body === actual.value.body
    : actual.kind === "item" && expected.value.owner === actual.value.owner);
}

function verifyPlacement(request: PlacementPaused["requests"][number], answer: PlacementAnswer, body: HirBody,
  views: InferencePlacementViews): PlacedSignature {
  const ready = request.kind === "declaredSignatureOf" && answer.kind === "declaredSignatureOf"
    ? { request: request.request, signature: answer.value }
    : request.kind === "placeSignature" && answer.kind === "placeSignature" ? answer.value : null;
  if (ready === null || views.types.signatures[ready.signature.id] !== ready.signature)
    return fail("An inference placement answer must be the actual placed signature of its unique body.");
  if (request.kind === "placeSignature") {
    const placement = request.placement;
    if (placement.kind === "endpoint") {
      if (ready.request !== placement.request) return fail("An endpoint placement must retain its exact requested endpoint.");
    } else {
      if (placement.instance.body !== body.body) return fail("A placement must retain its actual checked body.");
      if (placement.kind === "execution-body") {
        const owner = ready.signature.owner;
        if (ready.request !== null || ready.signature.declaration !== null || owner?.kind !== "body"
          || owner.value.body !== body.body || owner.value.node !== body.root.id)
          return fail("An execution-only placement must retain its own signature without an endpoint request.");
        return ready;
      }
      if (ready.request?.bindings !== placement.instance.bindings)
        return fail("A callable placement must retain its actual complete bindings.");
    }
  }
  const endpoint = ready.request;
  if (endpoint === null || endpoint.definition !== body.owner || ready.signature.declaration !== body.owner)
    return fail("An endpoint placement must retain the signature and request of its actual checked declaration.");
  const declaration = views.declarationOf(endpoint.definition);
  if (declaration !== null) {
    let ordinal = 0;
    for (const candidate of declaration.endpoints) {
      if (candidate.role !== endpoint.endpoint || ordinal++ !== endpoint.ordinal) continue;
      const checked = views.types.signatures[candidate.signature];
      if (candidate.declaration === endpoint.definition && candidate.body === body.body && checked !== undefined
        && checked.declaration === endpoint.definition && checked.kind === ready.signature.kind) {
        if (!sameSignatureOwner(checked.owner, ready.signature.owner))
          return fail("A placed signature must retain its actual checked signature owner occurrence.");
        return ready;
      }
      break;
    }
  }
  return fail("A placement request must name its actual checked endpoint role, ordinal and body.");
}

export function completeInference(group: InferenceGroup, constraints: GroupConstraints, result: GroupSolution,
  views: InferencePlacementViews, placements: CompletedPlacement, bodyOf: (body: BodyId) => HirBody): InferencePublication {
  if (placements.answers.length !== group.bodies.length || placements.requests.length !== group.bodies.length)
    return fail("Inference publication needs the actual placement request and answer of every group body.");
  const placed = new Map<BodyId, PlacedSignature>();
  for (const [position, body] of group.bodies.entries()) {
    const request = placements.requests[position];
    const answer = placements.answers[position];
    if (request === undefined || answer === undefined || placed.has(body))
      return fail("An inference placement requires its actual matched request and answer once.");
    const checked = bodyOf(body);
    if (checked.body !== body) return fail("An inference placement must retain its checked body identity.");
    placed.set(body, verifyPlacement(request, answer, checked, views));
  }
  const signatureVariables = new Map<string, Extract<InferenceVariable, { readonly kind: "signature" }>>();
  let count = 0;
  for (const system of constraints.constraints) for (const variable of system.variables) {
    const final = result.solution.variables[count];
    if (!Object.is(variable.id, count) || !Object.is(final?.variable, count))
      return fail("An inference publication must retain the actual dense finalized variable inventory.");
    if (variable.kind === "signature") signatureVariables.set(inferredPartKey(variable.signature), variable);
    count += 1;
  }
  const declared = new Set<number>();
  let results = 0;
  for (const { position, error } of result.positions) {
    if (position.kind === "result") results += 1;
    else if (position.kind === "inference-variable") {
      const variable = position.variable;
      if (position.group !== group.id || !Number.isSafeInteger(variable) || variable < 0 || Object.is(variable, -0)
        || variable >= count || declared.has(variable)) return fail("A finalized-variable answer position must retain its exact group and dense variable identity once.");
      if (result.solution.variables[variable]?.error !== error)
        return fail("A finalized-variable position must retain the actual semantic finalization error object.");
      declared.add(variable);
    }
  }
  if (declared.size !== count || results !== 1)
    return fail("An inference publication needs every actual finalized-variable position and one result.");
  const { memberInventories: ready, ...typing } = result;
  const memberInventories = new Map<BodyId, Map<NodeId, ReadyMemberSelection>>();
  for (const member of ready) {
    const { occurrence } = member;
    let body = memberInventories.get(occurrence.body);
    if (body === undefined) { body = new Map(); memberInventories.set(occurrence.body, body); }
    if (body.has(occurrence.node)) return fail("A member occurrence has two selected inventories.");
    body.set(occurrence.node, member);
  }
  return { group, constraints, ...typing, placed, signatureVariables, memberInventories };
}

export function projectInferredPart(unit: UnitRequest, publication: InferencePublication, request: InferredPartRequest,
  errorOf: (unit: UnitRef) => UnitErrorRead): InferredPartType {
  if (unit.key !== publication.group.id)
    return fail("An inferred-part projection must name its actual completed solution group key.");
  const variable = publication.signatureVariables.get(inferredPartKey(request.part));
  if (variable === undefined || !Number.isSafeInteger(variable.id) || variable.id < 0 || Object.is(variable.id, -0))
    return fail("An inferred-part projection needs its actual owned signature variable.");
  const final = publication.solution.variables[variable.id];
  if (final === undefined || final.variable !== variable.id)
    return fail("An inferred-part projection needs its actual dense finalized variable.");
  const origin: UnitRef = { request: unit, position: { kind: "inference-variable", group: publication.group.id, variable: variable.id } };
  const read = errorOf(origin);
  if (read.kind !== "completed") return fail("An inferred-part projection requires its verified completed variable position, not unknown or missing evidence.");
  if (read.error !== final.error) return fail("An inferred-part projection must retain the original finalized error object.");
  return { part: request.part, type: final.value.type, error: read.error, origin };
}
