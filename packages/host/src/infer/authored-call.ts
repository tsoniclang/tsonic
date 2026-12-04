import type { Diagnostic, Result, UnitRequest } from "../diag/contract.js";
import type { DefId, NodeRef, Origin, SigId } from "../ids/contract.js";
import type { HirCallableEndpoint } from "../ir-hir/contract.js";
import { isCallableFamilyPair } from "../ir-hir/index.js";
import type { AuthoredExecutableOffers, CallOfferPressure, ContributionOutcome } from "../ir-infer/contract.js";
import type { BindingVector, Signature } from "../ir-types/contract.js";
import { admitTypePublicationStep, readSignature, refuseTypeConstruction } from "../ir-types/index.js";
import type { GroupSolution, InferDeps, InferPaused, InferStep, SelectAuthoredOffer, SettleArguments, SolveRequest } from "./contract.js";
import { callerDefect, notInferredYet } from "./frontier.js";
import { issueOfferSolve } from "./solve-pause.js";
import type { OfferRequest } from "./solve-pause.js";

type AfterOffer<State> = InferStep<GroupSolution, SolveRequest, InferPaused<State>>;
const PORT = "SolveGroup";
const EMPTY: BindingVector = { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] };

export function selectAuthoredCall<State>(deps: InferDeps<State>, authored: AuthoredExecutableOffers, pressure: CallOfferPressure,
  occurrence: NodeRef, origin: Origin, unit: UnitRequest, takeEarned: () => readonly Diagnostic[],
  settle: SettleArguments<AfterOffer<State>>,
  finish: (result: Result<ContributionOutcome>) => AfterOffer<State>): AfterOffer<State> {
  return selectAuthoredOffer<ContributionOutcome, AfterOffer<State>>(deps, authored, pressure, occurrence, origin, unit,
    (request, resume) => {
      const paused = issueOfferSolve(deps, occurrence, request, { resume });
      return { kind: "paused", requests: paused.requests, paused, earned: takeEarned() };
    }, settle, ({ decision, selectedCandidate }) => {
      const selection = decision?.kind === "call" ? decision.application
        : decision?.kind === "deferred" && decision.deferred.invocation.rule === "overload-result"
          ? decision.deferred.invocation.input.selection : null;
      if (selection === null || selection.candidate !== selectedCandidate)
        return callerDefect(PORT, "an ordered selection must settle the reached header and its actual implementation");
      return selection;
    }, finish);
}

export const selectAuthoredOffer: SelectAuthoredOffer = (deps, authored, pressure, occurrence, origin, unit, read, settle, applicationOf, finish) => {
  const admit = (work = 1, records = 0) => admitTypePublicationStep(deps.typeWork, work, records);
  const stopped = admit(0);
  if (stopped !== null) return finish(refuseTypeConstruction(deps.typeWork, stopped, origin, unit));
  const { family, offers } = authored;
  type Next = ReturnType<typeof finish>;
  const wait = (build: () => OfferRequest, records: 6 | 8, resume: (answer: Signature) => Next): Next => {
    const paid = admit(1, records);
    if (paid !== null) return finish(refuseTypeConstruction(deps.typeWork, paid, origin, unit));
    let pending = true;
    return read(build(), answer => {
      if (!pending) return callerDefect(PORT, "an authored offer may resume only its current admitted request");
      pending = false;
      const stopped = admit(0);
      return stopped === null ? resume(answer) : finish(refuseTypeConstruction(deps.typeWork, stopped, origin, unit));
    });
  };
  const open = (definition: DefId, role: HirCallableEndpoint["role"], original: SigId | null,
    use: (endpoint: HirCallableEndpoint, signature: Signature) => Next): Next => {
    const paid = admit(1 + definition.length);
    if (paid !== null) return finish(refuseTypeConstruction(deps.typeWork, paid, origin, unit));
    if (deps.structuralCuts.declaration(definition))
      return wait(() => ({ kind: "form-cut", definition, at: occurrence }), 6,
        () => callerDefect(PORT, "a refused authored declaration cannot complete a signature request"));
    const item = deps.itemOf(definition);
    if (item.kind !== "FunctionDeclaration" || item.tsonic.definition !== definition)
      return callerDefect(PORT, "an authored offer must name the actual qualified direct declaration");
    const readEndpoint = admit();
    if (readEndpoint !== null) return finish(refuseTypeConstruction(deps.typeWork, readEndpoint, origin, unit));
    const endpoints = item.tsonic.signatures;
    const endpoint = endpoints.length === 1 ? endpoints[0] : undefined;
    if (endpoint === undefined || endpoint.declaration !== definition || endpoint.role !== role
      || (endpoint.body === null) !== (role === "advertised") || original !== null && endpoint.signature !== original)
      return callerDefect(PORT, "an authored offer must retain its own original role-relative declaration endpoint");
    const scope = deps.bindingScopeOf(definition);
    if (scope.classParameters.length + scope.methodParameters.length + scope.capturedParameters.length + scope.selfOwners.length !== 0)
      return notInferredYet(PORT, "the independently qualified bindings of this authored offer", origin);
    return wait(() => ({ kind: "declaredSignatureOf",
      request: { definition, endpoint: role, ordinal: 0, bindings: { kind: "parametric" } } }), 8, answer => {
      const check = admit();
      if (check !== null) return finish(refuseTypeConstruction(deps.typeWork, check, origin, unit));
      if (answer.declaration !== definition || readSignature(deps.types, answer.id) !== answer)
        return callerDefect(PORT, "an authored offer requires its actual completed Decls answer");
      if (answer.id !== endpoint.signature)
        return notInferredYet(PORT, "an authored offer with an independently replaced signature", origin);
      return use(endpoint, answer);
    });
  };
  const reach = (position: number): Next => {
    if (position === offers.declarations.length) return finish(pressure.exhausted());
    const paid = admit(2);
    if (paid !== null) return finish(refuseTypeConstruction(deps.typeWork, paid, origin, unit));
    const offer = offers.declarations[position];
    if (offer === undefined)
      return callerDefect(PORT, "native priority requires the actual dense checked offers");
    const { declaration, signature } = offer;
    const headerMember = deps.callableFamilyOf(declaration);
    if (headerMember?.kind !== "header" || headerMember.ordinal !== position || headerMember.family !== family)
      return callerDefect(PORT, "native priority must retain the actual authored declaration at the reached position");
    return open(declaration, "advertised", signature, (advertised, header) => settle(pressure.applicable(header), fit => {
      if (fit.kind === "refused") return finish(fit);
      if (!fit.value) return reach(position + 1);
      return open(family.implementation, "api-body", null, (api, implementation) => {
        const selected = admit(2, 1);
        if (selected !== null) return finish(refuseTypeConstruction(deps.typeWork, selected, origin, unit));
        if (!isCallableFamilyPair(advertised, headerMember, api, deps.callableFamilyOf(family.implementation)))
          return callerDefect(PORT, "the applicable advertised endpoint and executable endpoint must belong to the same checked family");
        const selectedOffer = { ordinal: position, declaration, advertised, advertisedSignature: header.id,
          api, apiSignature: implementation.id, bindings: EMPTY };
        return settle(pressure.select(selectedOffer), result => {
          if (result.kind === "ok") {
            const application = applicationOf(result.value);
            if (application.candidate !== position || application.advertised !== advertised || application.api !== api
              || application.completion.signature !== implementation.id)
              return callerDefect(PORT, "an ordered selection must settle the reached header and its actual implementation");
          }
          return finish(result);
        });
      });
    }));
  };
  return reach(0);
};
