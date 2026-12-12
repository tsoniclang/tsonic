import type { ApplicationClosure, ApplicationDecision, ApplicationSelection, NominalSelection, AtomicContribution, AuthoredCandidateInput, AuthoredExecutableOffers, CandidateInput, CallConstraint, CallContributionScheme, CallOfferPressure, CallOfferSelection, ConstructionTarget, ConstructorInvocation, ConstructConstraint, ConstructContributionScheme, ConstraintDecision, ContributionEvaluation, ContributionOutcome, EnumerationInput, InferenceCandidateList, InferenceValue, RuleContext,
  NominalViewRequest, NominalViewStatus, ParameterMapping, RuleOutcome, RuleWork } from "../ir-infer/contract.js";
import { admitTypePublicationStep, hasLexicalTypeDependency, internType, isNativeBinaryFloatPrimitive, isNativeIntegerPrimitive, literalTypeValuesEqual, nativeSignatureAbiFlow, nativeSumCarrierOf, optionalValueDomainOf,
  readLexicalTypeSupport, readSignature, readType, refuseTypeConstruction, rigidBindings, substituteSignature, viewTypes } from "../ir-types/index.js";
import type { NodeRef, Origin, SigId, TyId } from "../ids/contract.js";
import type { ErrorValue, Result } from "../diag/contract.js";
import type { CategoryEvidence, Signature, TypePublicationStop } from "../ir-types/contract.js";
import type { CandidateEndpoint, CandidateSource, CompletionEndpoint } from "../ir-infer/contract.js";
import { checkedExecutionChannelsOf } from "../ir-hir/index.js";
import type { HirCallableEndpoint } from "../ir-hir/contract.js";
import { hostDiagnosticCode, resourceLimitDiagnostic } from "../diag/index.js";
import type { RulesDeps } from "./contract.js";
import { callerDefect, notDecidedYet } from "./frontier.js";
import { mergeErrors } from "./errors.js";
import { variableOf } from "./schemes.js";
import { embeddingForm, pauseNominalView, nominalViewTarget } from "./embed.js";
import { nativeArrayPlan } from "./construction.js";
import type { NativeArrayOperand } from "./construction.js";
import { selectNativeSumPayload } from "./sums.js";

export function decideCandidate(deps: RulesDeps, input: CandidateInput, source: CandidateSource, work: RuleWork): NominalSelection<RuleOutcome<ApplicationDecision>> {
  const { occurrence, origin } = input.context;
  const stopped = admitTypePublicationStep(work.typeWork, 0);
  if (stopped !== null) return refuseTypeConstruction(work.typeWork, stopped, origin, work.unit);
  const candidate = input.candidates[0];
  if (candidate === undefined || input.candidates.length !== 1)
    return notDecidedYet("native ordered applicability over multiple or missing candidates", origin);
  if (candidate.conditionalFailure !== null) return notDecidedYet("the original conditional candidate failure", origin);
  const prepared = originalCandidate(deps, input, candidate, occurrence, origin, source, work);
  if ("kind" in prepared) return prepared;
  return argumentSelection(complete(prepared), origin, work);

  function* complete(ready: PreparedCandidate): ArgumentSteps<RuleOutcome<ApplicationDecision>> {
    return yield* selectCandidate(deps, input, ready, occurrence, origin, null, source, work, false,
      () => ({ kind: "ok", diagnostics: [], value: input.context }));
  }
}

interface PreparedCandidate {
  readonly candidate: CallOfferSelection;
  readonly signature: Signature;
  readonly original: Signature;
  readonly advertised: Signature;
}

type CallOperands = Omit<CandidateInput, "context" | "candidates">;

function matchesTypeArgument(candidate: CallOfferSelection, signature: Signature, index: number, type: TyId): boolean {
  const binding = candidate.bindings.methodBindings[index];
  return binding?.kind === "bound" && binding.parameter === signature.typeParameters[index]?.declaration && binding.type === type;
}

function originalCandidate(deps: RulesDeps, input: CallOperands, candidate: CallOfferSelection, occurrence: NodeRef,
  origin: Origin, source: CandidateSource, work: RuleWork):
  PreparedCandidate | Extract<Result<never>, { readonly kind: "refused" }> {
  if (input.kind !== "call" && input.kind !== "value-call")
    return notDecidedYet("the selected argument and receiver application contributions", origin);
  const receiver = input.receiver;
  let instance = false;
  if (receiver !== null) {
    const admission = admitTypePublicationStep(work.typeWork, 2);
    if (admission !== null) return refuseTypeConstruction(work.typeWork, admission, origin, work.unit);
    const carrier = readType(deps.types, receiver.type);
    if (carrier.kind === "declared" && carrier.facet === "value") {
      if (carrier.arguments.length !== 0 || carrier.extent !== null
        || candidate.bindings.classBindings.length !== 0 || candidate.bindings.selfBindings.length !== 0)
        return callerDefect("a class-value qualifier supplies neither instance arguments nor a Self binding", origin);
    } else if (carrier.kind === "intersection") {
      let stop: TypePublicationStop | null = null;
      const qualified = source.staticQualifier(occurrence, candidate.api.declaration, receiver.type,
        (count, records) => (stop ??= admitTypePublicationStep(work.typeWork, count, records)) === null);
      if (stop !== null) return refuseTypeConstruction(work.typeWork, stop, origin, work.unit);
      if (qualified) {
        if (candidate.api.role !== "api-signature" || candidate.api.body !== null
          || candidate.bindings.classBindings.length !== 0 || candidate.bindings.selfBindings.length !== 0)
          return callerDefect("a native static family call supplies no instance argument or Self binding", origin);
      } else {
        const paid = admitTypePublicationStep(work.typeWork, 3);
        if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, origin, work.unit);
        const self = candidate.bindings.selfBindings.at(-1);
        const declaring = self?.kind === "bound" ? readType(deps.types, self.type) : null;
        if (declaring?.kind !== "declared" || declaring.facet !== "instance" || declaring.extent !== null || declaring.definition !== self?.owner)
          return notDecidedYet("the selected declaring instance or static qualifier of a composite receiver", origin);
        instance = true;
      }
    } else if (carrier.kind === "array") {
      const paid = admitTypePublicationStep(work.typeWork, 5);
      if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, origin, work.unit);
      const element = candidate.bindings.classBindings[0];
      const self = candidate.bindings.selfBindings[0];
      if (candidate.api.role !== "api-signature" || candidate.api.body !== null || candidate.api.declaration !== candidate.declaration
        || candidate.bindings.classBindings.length !== 1 || element?.kind !== "bound" || element.type !== carrier.element
        || candidate.bindings.selfBindings.length !== 1 || self?.kind !== "bound" || self.type !== receiver.type)
        return callerDefect("a native array method requires its own placed endpoint, element and receiver", origin);
      instance = true;
    } else if (carrier.kind === "self" || carrier.kind === "declared" && carrier.facet === "instance" && carrier.extent === null
      || carrier.kind === "merged-interface") instance = true;
    else return notDecidedYet("the actual closed receiver carrier of a selected member", origin);
  }
  let signature = readSignature(deps.types, candidate.apiSignature);
  const original = candidate.api.signature === signature.id ? signature : readSignature(deps.types, candidate.api.signature);
  const split = candidate.advertised.declaration !== candidate.api.declaration;
  let advertised = split ? readSignature(deps.types, candidate.advertisedSignature) : signature;
  if (signature.declaration !== candidate.api.declaration || original.declaration !== candidate.api.declaration
    || candidate.advertised.declaration !== candidate.declaration || advertised.declaration !== candidate.declaration
    || (split ? candidate.advertised.role !== "advertised" || candidate.advertised.body !== null
      || candidate.api.role !== "api-body" || candidate.api.body === null || candidate.advertised.signature !== advertised.id
      : candidate.advertised.signature !== original.id || candidate.advertisedSignature !== signature.id))
    return callerDefect("a candidate must retain its actual authoritative declaration and endpoints", origin);
  if (input.typeArguments.length > original.typeParameters.length
    || input.typeArguments.some((argument, index) => !matchesTypeArgument(candidate, original, index, argument.type)))
    return callerDefect("an authored type argument must match the original binder's actual selected binding", origin);
  let callee = readType(deps.types, input.callee.type);
  if (input.kind === "value-call" && callee.kind === "optional") {
    const read = admitTypePublicationStep(work.typeWork);
    if (read !== null) return refuseTypeConstruction(work.typeWork, read, origin, work.unit);
    callee = readType(deps.types, callee.value);
  }
  if (callee.kind === "union" && input.kind === "value-call") {
    let stop: TypePublicationStop | null = null;
    const carrier = nativeSumCarrierOf(callee, type => readType(deps.types, type),
      (steps, records) => (stop ??= admitTypePublicationStep(work.typeWork, steps, records)) === null);
    if (stop !== null) return refuseTypeConstruction(work.typeWork, stop, origin, work.unit);
    if (carrier === "primitive-sum" || carrier === "reference-sum")
      return noApplicableArgument(origin, "The supplied value must be narrowed to its callable alternative before invocation.");
  }
  if (callee.kind !== "callable") return callerDefect("the callee must contain its actual callable value signature", origin);
  if (input.kind === "value-call") {
    if (receiver !== null || split) return callerDefect("an indirect invocation requires its actual callable operand", origin);
    if (original.typeParameters.length === 0) {
      let offered: Signature | undefined;
      for (let position = 0; position < callee.calls.length; ++position) {
        const paid = admitTypePublicationStep(work.typeWork, 2);
        if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, origin, work.unit);
        const id = callee.calls[position];
        if (id === undefined) return callerDefect("a callable must retain its ordered signature inventory", origin);
        const row = readSignature(deps.types, id);
        if (row.declaration !== candidate.declaration) {
          if (candidate.api.body !== null || callee.calls.length !== 1 || callee.constructs.length !== 0) continue;
          const flow = nativeSignatureAbiFlow(viewTypes(deps.types), row, signature, count => admitTypePublicationStep(work.typeWork, count));
          if (typeof flow !== "boolean") return refuseTypeConstruction(work.typeWork, flow, origin, work.unit);
          if (!flow) return noApplicableArgument(origin, "The callable value does not implement the requested native signature.");
          offered = signature;
          break;
        }
        const owner = row.owner, sourceOwner = original.owner;
        if (owner === null || sourceOwner === null || owner.value.node !== sourceOwner.value.node
          || (owner.kind === "item" ? sourceOwner.kind !== "item" || owner.value.owner !== sourceOwner.value.owner
            : sourceOwner.kind !== "body" || owner.value.body !== sourceOwner.value.body)) continue;
        if (offered !== undefined) return notDecidedYet("an indirect call with ambiguous signatures at its selected declaration", origin);
        offered = row;
      }
      if (offered === undefined) return callerDefect("a callable operand must own its selected call signature", origin);
      signature = offered;
      advertised = offered;
    }
  }
  if (signature.kind !== "call" || signature.receiver !== null || signature.typeParameters.length !== 0)
    return notDecidedYet("the native applicability of a receiver, formal or generic candidate", origin);
  let valueSignature = split ? candidate.advertised.signature : original.typeParameters.length !== 0 ? original.id : signature.id;
  if (instance && original.typeParameters.length !== 0) {
    const setup = admitTypePublicationStep(work.typeWork, 1, 1);
    if (setup !== null) return refuseTypeConstruction(work.typeWork, setup, origin, work.unit);
    const lexical = substituteSignature(deps.types, [original.id], candidate.bindings, deps.typeExpansion, "lexical", work.typeWork);
    if (lexical.kind === "resource-limit") {
      if (lexical.dimension === "work" || lexical.dimension === "created-records")
        return refuseTypeConstruction(work.typeWork, lexical, origin, work.unit);
      return { kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "rules",
        limit: `type expansion ${lexical.dimension}`, maximum: lexical.maximum, site: { kind: "source", origin },
        unit: { request: work.unit, position: { kind: "result" } } })] };
    }
    const applied = lexical.value[0];
    if (applied === undefined) return callerDefect("a receiver-bound method value requires its actual lexical signature", origin);
    valueSignature = applied;
  }
  if (input.kind === "value-call" && original.typeParameters.length === 0) return { candidate, signature, original, advertised };
  let contains = false;
  if (receiver === null) contains = callee.calls.includes(valueSignature);
  else for (let position = 0; position < callee.calls.length; position += 1) {
    const row = admitTypePublicationStep(work.typeWork);
    if (row !== null) return refuseTypeConstruction(work.typeWork, row, origin, work.unit);
    if (callee.calls[position] === valueSignature) { contains = true; break; }
  }
  if (!contains)
    return callerDefect("the callee must contain its actual callable value signature", origin);
  return { candidate, signature, original, advertised };
}

function* fixedOperands(deps: RulesDeps, arguments_: CallOperands["arguments"], origin: Origin) {
  for (const [index, argument] of arguments_.entries()) {
    if (argument.kind === "value") {
      if (argument.tuple !== null) return callerDefect("a value argument cannot supply a spread slot vector", origin);
      yield { index, component: null, value: argument.value, occurrence: argument.occurrence, placement: argument.placement };
      continue;
    }
    const selected = readType(deps.types, argument.value.type);
    if (selected.kind !== "tuple" || argument.tuple === null || selected.elements.length !== argument.tuple.length)
      return notDecidedYet("the complete selected tuple of a finite call spread", origin);
    for (const [component, value] of argument.tuple.entries()) {
      const element = selected.elements[component];
      if (element?.kind !== "required" || element.type !== value.type)
        return callerDefect("a finite call spread must retain its actual ordered required slots", origin);
      yield { index, component, value, occurrence: argument.occurrence, placement: undefined };
    }
  }
}

type ArgumentSteps<Value> = Generator<NominalViewRequest, Result<Value>, NominalViewStatus>;

function argumentSelection<Value>(steps: ArgumentSteps<Value>, origin: Origin, work: RuleWork): NominalSelection<Value> {
  const take = (step: IteratorResult<NominalViewRequest, Result<Value>>): NominalSelection<Value> => {
    if (step.done) return step.value;
    return pauseNominalView(step.value, origin, work, selected => take(steps.next(selected)));
  };
  return take(steps.next());
}

function* nominalArgument(occurrence: NodeRef, argument: NodeRef, authored: number, signature: Signature, parameter: number,
  source: TyId, destination: TyId, origin: Origin, work: RuleWork): ArgumentSteps<NominalViewStatus> {
  const paid = admitTypePublicationStep(work.typeWork, 1, 3);
  if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, origin, work.unit);
  const request: NominalViewRequest = { kind: "argument", occurrence, argument, authored, signature: signature.id, parameter, source, destination };
  const selected = yield request;
  return { kind: "ok", diagnostics: [], value: selected };
}

function noApplicableArgument(origin: Origin, message: string): Extract<Result<never>, { readonly kind: "refused" }> {
  const code = hostDiagnosticCode("TSONIC_NO_APPLICABLE_NATIVE_CANDIDATE");
  return { kind: "refused", diagnostics: [{
    code: { kind: "host", name: code, rendered: code }, severity: "error", site: { kind: "source", origin },
    source: "rules", evidence: [], message, arguments: [], related: [], fix: null,
  }] };
}

function noNominalArgument(origin: Origin): Result<never> {
  return noApplicableArgument(origin, "The supplied value has no native reference view to the selected parameter.");
}

function* mapParameters(deps: RulesDeps, arguments_: CallOperands["arguments"], endpoint: HirCallableEndpoint,
  signature: Signature, original: Signature, advertised: Signature, occurrence: NodeRef, origin: Origin,
  checkedArguments: CallConstraint["application"]["arguments"] | null,
  source: Pick<CandidateSource, "referenceArgument" | "nativeArgumentStorage">, work: RuleWork,
  transport: "inferred" | "selected" | "constructor", omission: "source" | "provider" | "callable-value"): ArgumentSteps<readonly ParameterMapping[]> {
  const split = advertised !== signature;
  if (split) {
    const read = admitTypePublicationStep(work.typeWork);
    if (read !== null) return refuseTypeConstruction(work.typeWork, read, origin, work.unit);
    if (advertised.kind !== signature.kind || advertised.receiver !== signature.receiver
      || advertised.parameters.length !== signature.parameters.length)
      return notDecidedYet("the native ABI correspondence of an executable overload", origin);
  }
  const parameters: ParameterMapping[] = [];
  const retainTransport = () => transport === "constructor" ? admitTypePublicationStep(work.typeWork, 0, 1) : null;
  const supplied = fixedOperands(deps, arguments_, origin);
  let nextAuthored = 0;
  let nextComponent = 0;
  let rest = false;
  for (let index = 0; index < signature.parameters.length; index += 1) {
    if (transport === "constructor") {
      const row = admitTypePublicationStep(work.typeWork);
      if (row !== null) return refuseTypeConstruction(work.typeWork, row, origin, work.unit);
    }
    const parameter = signature.parameters[index];
    if (parameter === undefined) return callerDefect("native transport requires its actual dense formal inventory", origin);
    const byReference = parameter.passing === "byref-readonly" || parameter.passing === "byref-readwrite"
      || parameter.passing === "byref-writeonly-must-init";
    if (parameter.passing !== "by-value" && !byReference)
      return notDecidedYet("the actual selected spread or non-value argument transport", origin);
    if (byReference && parameter.kind !== "required")
      return notDecidedYet("a native by-reference formal without required storage", origin);
    if (split && parameter.kind !== "required")
      return notDecidedYet("the precise selected formals of an executable overload", origin);
    if (parameter.kind === "rest") {
      const declared = original.parameters[index];
      if (index !== signature.parameters.length - 1 || index !== original.parameters.length - 1)
        return callerDefect("a native array rest formal must be the actual tail", origin);
      if (declared?.kind !== "rest" || declared.declaration !== parameter.declaration || declared.passing !== parameter.passing
        || declared.initializer !== null || parameter.initializer !== null)
        return callerDefect("an array rest transport requires its actual original and selected tail formal", origin);
      const workRead = admitTypePublicationStep(work.typeWork, 1 + arguments_.length - nextAuthored, 2);
      if (workRead !== null) return refuseTypeConstruction(work.typeWork, workRead, origin, work.unit);
      const array = readType(deps.types, parameter.type);
      if (array.kind !== "array") return notDecidedYet("a rest formal without its actual native array carrier", origin);
      const parts: NativeArrayOperand[] = [];
      const positions: number[] = [];
      for (let position = nextAuthored; position < arguments_.length; position += 1) {
        const reserve = admitTypePublicationStep(work.typeWork, 1, 2);
        if (reserve !== null) return refuseTypeConstruction(work.typeWork, reserve, origin, work.unit);
        const actual = arguments_[position];
        if (actual === undefined) return callerDefect("rest preparation requires its dense actual authored argument inventory", origin);
        if (actual.placement !== undefined) return noApplicableArgument(origin, "A native reference marker cannot supply a rest value.");
        positions.push(position);
        if (actual.kind === "spread" && actual.tuple !== null) {
          const selected = readType(deps.types, actual.value.type);
          if (selected.kind !== "tuple" || selected.elements.length !== actual.tuple.length)
            return callerDefect("a finite rest spread must retain the complete selected tuple", origin);
          const first = position === nextAuthored ? nextComponent : 0;
          for (let component = first; component < actual.tuple.length; component += 1) {
            const reached = admitTypePublicationStep(work.typeWork, 2, 1);
            if (reached !== null) return refuseTypeConstruction(work.typeWork, reached, origin, work.unit);
            const value = actual.tuple[component];
            const element = selected.elements[component];
            if (value === undefined || element?.kind !== "required" || value.type !== element.type)
              return callerDefect("a finite rest spread must retain its actual required tuple slot", origin);
            parts.push({ kind: "tuple-element", occurrence: actual.occurrence, component, value });
          }
        } else {
          if (position === nextAuthored && nextComponent !== 0)
            return callerDefect("the fixed prefix and rest suffix must project the same finite tuple", origin);
          parts.push({ kind: actual.kind === "value" ? "element" : "spread", occurrence: actual.occurrence, value: actual.value });
        }
      }
      const plan = nativeArrayPlan(deps, occurrence, origin, parts, { kind: "fixed", type: parameter.type, element: array.element }, work);
      if (plan.kind === "refused") return plan;
      const retained = retainTransport();
      if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
      parameters.push({ kind: "array-rest", parameter: index, arguments: positions, passing: parameter.passing, plan: plan.value });
      rest = true;
      continue;
    }
    const next = supplied.next();
    if (next.done) {
      if (byReference) return noApplicableArgument(origin, "A native by-reference parameter requires a supplied storage operand.");
      if (!parameter.acceptsOmission || endpoint.body === null && (omission === "source" || parameter.kind !== "optional" || parameter.initializer !== null))
        return notDecidedYet("the actual selected omission capability of a fixed formal", origin);
      if (omission !== "callable-value") {
        const declared = original.parameters[index];
        if (declared?.declaration !== parameter.declaration || declared.kind !== parameter.kind
          || declared.acceptsOmission !== parameter.acceptsOmission || declared.initializer !== parameter.initializer)
          return callerDefect("an omitted formal must retain its original declaration and initializer", origin);
      }
      if (parameter.kind === "default" && parameter.initializer !== null) {
        const retained = retainTransport();
        if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
        parameters.push({ kind: "default", parameter: index, initializer: parameter.initializer });
        continue;
      }
      if (parameter.kind === "optional" && parameter.initializer === null) {
        if (endpoint.body === null && omission === "provider") {
          const retained = retainTransport();
          if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
          parameters.push({ kind: "native-default", parameter: index, type: parameter.type });
          continue;
        }
        let stop: TypePublicationStop | null = null;
        const domain = optionalValueDomainOf(readType(deps.types, parameter.type), value => readType(deps.types, value),
          (steps, records) => (stop ??= admitTypePublicationStep(work.typeWork, steps, records)) === null);
        if (stop !== null) return refuseTypeConstruction(work.typeWork, stop, origin, work.unit);
        if (domain.kind === "optional-value") {
          const retained = retainTransport();
          if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
          parameters.push({ kind: "omitted", parameter: index, type: parameter.type });
          continue;
        }
      }
      return notDecidedYet("the selected value of an omitted fixed formal", origin);
    }
    const argument = next.value;
    if (argument.placement !== undefined && argument.placement !== parameter.passing)
      return noApplicableArgument(origin, "The native reference marker must match the selected parameter's passing mode.");
    nextComponent = argument.component !== null && argument.component + 1 !== arguments_[argument.index]?.tuple?.length
      ? argument.component + 1 : 0;
    nextAuthored = nextComponent === 0 ? argument.index + 1 : argument.index;
    if (byReference) {
      const admitted = admitTypePublicationStep(work.typeWork, split ? 3 : 2, 1);
      if (admitted !== null) return refuseTypeConstruction(work.typeWork, admitted, origin, work.unit);
      const declared = original.parameters[index];
      const promise = split ? advertised.parameters[index] : parameter;
      if (declared?.kind !== "required" || declared.passing !== parameter.passing
        || promise?.kind !== "required" || promise.passing !== parameter.passing || promise.type !== parameter.type)
        return notDecidedYet("the precise native by-reference correspondence of a selected formal", origin);
      if (argument.component !== null || argument.value.type !== parameter.type)
        return noApplicableArgument(origin, "A native by-reference parameter requires the exact supplied storage type, without a value conversion.");
      const storage = source.nativeArgumentStorage(argument.occurrence);
      const stopped = admitTypePublicationStep(work.typeWork, 0);
      if (stopped !== null) return refuseTypeConstruction(work.typeWork, stopped, origin, work.unit);
      if (storage === null || (storage === "readonly" || storage === "byref-readonly") && parameter.passing !== "byref-readonly")
        return noApplicableArgument(origin, parameter.passing === "byref-readonly"
          ? "A native by-reference argument requires an actual storage operand."
          : "A writable native by-reference argument requires an actual mutable storage operand.");
      if (storage === "byref-readonly" || storage === "byref-readwrite") {
        const mode = admitTypePublicationStep(work.typeWork);
        if (mode !== null) return refuseTypeConstruction(work.typeWork, mode, origin, work.unit);
        parameters.push({ kind: "returned-location", parameter: index, argument: argument.index, component: null,
          passing: parameter.passing, location: storage });
      } else parameters.push({ kind: "argument", parameter: index, argument: argument.index, component: null, passing: parameter.passing });
      continue;
    }
    let advertisedType: TyId | null = null;
    if (split) {
      const admitted = admitTypePublicationStep(work.typeWork);
      if (admitted !== null) return refuseTypeConstruction(work.typeWork, admitted, origin, work.unit);
      const promise = advertised.parameters[index];
      if (promise?.kind !== "required" || parameter.kind !== "required" || promise.passing !== parameter.passing)
        return notDecidedYet("the precise selected formals of an executable overload", origin);
      advertisedType = promise.type;
      if (transport === "inferred") {
        const fit = embeddingForm(deps, argument.value.type, promise.type, work, null);
        if (fit !== null && typeof fit !== "string") return refuseTypeConstruction(work.typeWork, fit, origin, work.unit);
        const viewPossible = fit === null && argument.component === null ? nominalViewTarget(deps, argument.value.type, promise.type, work) : null;
        if (viewPossible !== null && typeof viewPossible !== "number") return refuseTypeConstruction(work.typeWork, viewPossible, origin, work.unit);
        if (viewPossible !== null) {
          const view = yield* nominalArgument(occurrence, argument.occurrence, argument.index, advertised, index, argument.value.type, viewPossible, origin, work);
          if (view.kind === "refused") return view;
          if (view.value === "incompatible") return noNominalArgument(origin);
          if (view.value === "unavailable") return notDecidedYet("the native applicability of the selected overload header", origin);
        } else if (fit === null || fit === "incompatible-domain" || fit === "lossy-numeric")
          return notDecidedYet("the native applicability of the selected overload header", origin);
      }
    }
    const checked = checkedArguments?.[argument.index];
    const operandFlow = checked !== undefined && checked.flowTarget !== null;
    if (operandFlow && (transport !== "inferred" || checked.kind !== "value" || argument.component !== null
      || checked.occurrence.body !== argument.occurrence.body || checked.occurrence.node !== argument.occurrence.node
      || checked.flowTarget !== parameter.type))
      return callerDefect("an authored argument flow must reach its actual selected native formal", origin);
    const referenceShape = !operandFlow && argument.component === null && endpoint.body !== null
      && readType(deps.types, argument.value.type).kind === "shape" && readType(deps.types, parameter.type).kind === "shape";
    const nominalView = !operandFlow && argument.component === null ? nominalViewTarget(deps, argument.value.type, parameter.type, work) : null;
    if (nominalView !== null && typeof nominalView !== "number") return refuseTypeConstruction(work.typeWork, nominalView, origin, work.unit);
    let needsReferenceProof = false;
    let needsInferredValue = false;
    if (!operandFlow && checkedArguments !== null && argument.value.type !== parameter.type) {
      if (checked === undefined) return notDecidedYet("the actual inferred argument embedding contribution", origin);
      if (readType(deps.types, checked.type).kind === "open") {
        if (checked.occurrence.body !== argument.occurrence.body || checked.occurrence.node !== argument.occurrence.node)
          return notDecidedYet("the actual inferred argument embedding contribution", origin);
        if (argument.component !== null) {
          const slotRead = admitTypePublicationStep(work.typeWork);
          if (slotRead !== null) return refuseTypeConstruction(work.typeWork, slotRead, origin, work.unit);
          const slot = checked.kind === "spread" ? checked.tuple?.[argument.component] : undefined;
          if (slot === undefined || slot !== argument.value.type && readType(deps.types, slot).kind !== "open")
            return notDecidedYet("the actual inferred tuple slot embedding contribution", origin);
        } else if (transport === "inferred" || referenceShape) {
          if (checked.kind !== "value") return notDecidedYet("the actual inferred argument embedding contribution", origin);
          needsInferredValue = !referenceShape && nominalView === null;
          needsReferenceProof = referenceShape;
        }
      }
    }
    const form = embeddingForm(deps, argument.value.type, parameter.type, work, null);
    if (form !== null && typeof form !== "string") return refuseTypeConstruction(work.typeWork, form, origin, work.unit);
    if (form === null && nominalView !== null) {
      const view = yield* nominalArgument(occurrence, argument.occurrence, argument.index, signature, index, argument.value.type, nominalView, origin, work);
      if (view.kind === "refused") return view;
      if (view.value === "incompatible") return noNominalArgument(origin);
      if (view.value === "selected") {
        const retained = admitTypePublicationStep(work.typeWork, 1, 2);
        if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
        if (nominalView === parameter.type) {
          parameters.push({ kind: "converted-argument", parameter: index, argument: argument.index, component: null, passing: "by-value",
            conversion: { kind: "nominal-reference-view", from: argument.value.type, to: parameter.type } });
        } else {
          parameters.push({ kind: "sum-argument", parameter: index, argument: argument.index, component: null, passing: "by-value",
            injection: { from: argument.value.type, to: parameter.type, alternative: nominalView, fit: "nominal-reference-view" } });
        }
        continue;
      }
    }
    if ((form === null || form === "identity") && referenceShape) {
      const view = source.referenceArgument({ argument: argument.occurrence, caller: argument.value.type,
        endpoint, ordinal: index, formal: parameter });
      const cut = admitTypePublicationStep(work.typeWork, 0);
      if (cut !== null) return refuseTypeConstruction(work.typeWork, cut, origin, work.unit);
      if (view !== null) {
        const retained = admitTypePublicationStep(work.typeWork, 1, 1);
        if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
        parameters.push({ kind: "reference-argument", parameter: index, argument: argument.index, component: null, passing: "by-value", view });
        continue;
      }
    }
    if (needsReferenceProof) return notDecidedYet("the actual inferred argument embedding contribution", origin);
    if (form === null) {
      const selected = selectNativeSumPayload(deps, argument.value.type, parameter.type, advertisedType, origin, work);
      if (selected === null) return notDecidedYet(needsInferredValue
        ? "the actual inferred argument embedding contribution" : "the actual selected argument embedding contribution", origin);
      if (selected.kind === "refused") return selected;
      if (selected.value !== "unavailable") {
        const retained = admitTypePublicationStep(work.typeWork, 1, 1);
        if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
        parameters.push({ kind: "sum-argument", parameter: index, argument: argument.index, component: argument.component,
          passing: "by-value", injection: selected.value });
        continue;
      }
      return noApplicableArgument(origin, "The supplied value has no native representation in the selected parameter's alternatives.");
    }
    if (form === "incompatible-domain" || form === "lossy-numeric") {
      const parameterType = readType(deps.types, parameter.type);
      return noApplicableArgument(origin, form === "incompatible-domain" && parameterType.kind === "primitive"
          ? parameterType.primitive === "bool" ? "No native call candidate accepts supplied absence for this Boolean parameter."
            : "Possible absence cannot be represented by this required native value parameter."
          : "The supplied value does not fit the selected native parameter.");
    }
    if (needsInferredValue && form !== "callable" && form !== "native-sum-transfer") return notDecidedYet("the actual inferred argument embedding contribution", origin);
    let transfers = form === "native-sum-transfer" || form === "callable" || form === "optional-reference-view" || argument.component !== null || transport !== "inferred";
    if (!operandFlow && !transfers && form === "literal-fit") {
      const room = admitTypePublicationStep(work.typeWork);
      if (room !== null) return refuseTypeConstruction(work.typeWork, room, origin, work.unit);
      const literal = readType(deps.types, argument.value.type);
      if (literal.kind !== "literal") return callerDefect("a literal argument fit requires its actual literal type", origin);
      transfers = literal.base !== parameter.type;
    }
    if (!operandFlow && form !== "identity" && transfers) {
      const retained = admitTypePublicationStep(work.typeWork, 1, form === "callable" || form === "optional-reference-view" ? 2 : 1);
      if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
      parameters.push({ kind: "converted-argument", parameter: index, argument: argument.index,
        component: argument.component, passing: "by-value", conversion: { from: argument.value.type, to: parameter.type, kind: form } });
      continue;
    }
    const retained = retainTransport();
    if (retained !== null) return refuseTypeConstruction(work.typeWork, retained, origin, work.unit);
    parameters.push({ kind: "argument", parameter: index, argument: argument.index, component: argument.component, passing: parameter.passing });
  }
  if (!rest && !supplied.next().done) return notDecidedYet("the actual selected extra or rest formal transport", origin);
  return { kind: "ok", diagnostics: [], value: parameters };
}

function completeCandidate(deps: RulesDeps, input: CallOperands, ready: PreparedCandidate, occurrence: NodeRef, origin: Origin,
  source: CandidateSource, work: RuleWork, context: RuleContext): NominalSelection<ApplicationDecision> {
  return argumentSelection(replay(), origin, work);
  function* replay(): ArgumentSteps<ApplicationDecision> {
    const selected = yield* selectCandidate(deps, input, ready, occurrence, origin, null, source, work, true,
      () => ({ kind: "ok", diagnostics: [], value: context }));
    if (selected.kind === "refused") return selected;
    if (selected.value.kind === "deferred") return notDecidedYet("the bound overload result witness during specialization", origin);
    return { kind: "ok", diagnostics: selected.diagnostics, value: selected.value.decision };
  }
}

function* selectCandidate(deps: RulesDeps, input: CallOperands, ready: PreparedCandidate, occurrence: NodeRef, origin: Origin,
  checkedArguments: CallConstraint["application"]["arguments"] | null, source: CandidateSource, work: RuleWork,
  authored: boolean, contextOf: () => Result<RuleContext>, nativeOmission = false): ArgumentSteps<RuleOutcome<ApplicationDecision>> {
  const { candidate, signature, original, advertised } = ready;
  const parameters = yield* mapParameters(deps, input.arguments, candidate.api, signature, original, advertised, occurrence, origin,
    checkedArguments, source, work, authored || input.receiver !== null ? "selected" : "inferred",
    input.kind === "value-call" && candidate.api.body === null ? "callable-value" : nativeOmission ? "provider" : "source");
  if (parameters.kind === "refused") return parameters;
  const wider = advertised !== signature;
  if (wider) {
    const read = admitTypePublicationStep(work.typeWork);
    if (read !== null) return refuseTypeConstruction(work.typeWork, read, origin, work.unit);
  }
  const pending = wider && advertised.result !== signature.result;
  let suspended: CompletionEndpoint | null = null;
  const body = candidate.api.body;
  let activation: ApplicationDecision["activation"] = null;
  if (body !== null) {
    const paid = admitTypePublicationStep(work.typeWork, 3 + body.length);
    if (paid !== null) return refuseTypeConstruction(work.typeWork, paid, origin, work.unit);
    const checked = source.checkedBodyOf(body);
    if (checked === null || checked.body !== body || checked.owner !== candidate.api.declaration)
      return callerDefect("a selected execution requires its own Checked callable body", origin);
    const header = checked.suspension;
    if (header?.kind === "placed-async") return callerDefect("a selected source call cannot activate a placed initializer", origin);
    if (header !== null) {
      const channels = checkedExecutionChannelsOf(header, original.id, signature, viewTypes(deps.types),
        (count, records) => admitTypePublicationStep(work.typeWork, count, records));
      if (channels.kind === "resource-stop") return refuseTypeConstruction(work.typeWork, channels.stop, origin, work.unit);
      if (channels.kind === "unavailable") return notDecidedYet("the selected executable's checked suspension channels", origin);
      if (channels.kind === "wrong-channel") return callerDefect("an executable channel must project the selected implementation signature", origin);
      suspended = channels.value;
      activation = deps.selectedNativeFacts.handleActivation[header.kind];
    }
  }
  const completion = suspended ?? { signature: signature.id, completion: signature.result, yielded: null, sent: null };
  if (!pending) return { kind: "ok", diagnostics: parameters.diagnostics,
    value: { kind: "decided", decision: { candidate: candidate.ordinal, advertised: candidate.advertised, api: candidate.api,
      bindings: candidate.bindings, implementationBindings: candidate.bindings, parameters: parameters.value,
      completion, result: signature.result, activation } } };
  const retain = admitTypePublicationStep(work.typeWork, 1, 6);
  if (retain !== null) return refuseTypeConstruction(work.typeWork, retain, origin, work.unit);
  const context = contextOf();
  if (context.kind === "refused") return context;
  const selection: ApplicationSelection = { candidate: candidate.ordinal, advertised: candidate.advertised, api: candidate.api,
    bindings: candidate.bindings, implementationBindings: candidate.bindings, parameters: parameters.value,
    completion, activation };
  return { kind: "ok", diagnostics: parameters.diagnostics, value: { kind: "deferred", deferred: {
    invocation: { rule: "overload-result", input: { context: context.value, selection } }, result: advertised.result,
  } } };
}

function actualCandidate(lists: readonly InferenceCandidateList[], constraint: CallConstraint) {
  const list = lists.find(list => list.id === constraint.application.candidates);
  const candidate = list?.candidates[0];
  if (list === undefined || list.candidates.length !== 1 || candidate === undefined)
    return notDecidedYet("the complete ordered candidate contribution inventory", null);
  if (candidate.bindings.kind !== "available" || candidate.conditionalFailure.kind !== "available" || candidate.endpoints.kind !== "available")
    return notDecidedYet("the original candidate bindings and conditional failure", null);
  return { ordinal: candidate.ordinal, declaration: candidate.declaration, ...candidate.endpoints.value,
    bindings: candidate.bindings.value, conditionalFailure: candidate.conditionalFailure.value };
}

function* nativeOfferFit(deps: RulesDeps, arguments_: CandidateInput["arguments"], signature: Signature, occurrence: NodeRef,
  origin: Origin, work: RuleWork): ArgumentSteps<boolean> {
  const take = (count = 1) => admitTypePublicationStep(work.typeWork, count);
  const first = take();
  if (first !== null) return refuseTypeConstruction(work.typeWork, first, origin, work.unit);
  if (signature.kind !== "call" || signature.receiver !== null || signature.typeParameters.length !== 0)
    return notDecidedYet("the native applicability of an authored receiver or generic offer", origin);
  const formals = signature.parameters;
  let fits = formals.length === arguments_.length;
  for (let position = 0; position < formals.length; position += 1) {
    const row = take();
    if (row !== null) return refuseTypeConstruction(work.typeWork, row, origin, work.unit);
    const formal = formals[position];
    if (formal?.kind !== "required" || formal.passing !== "by-value" || formal.acceptsOmission)
      return notDecidedYet("native ordered applicability of a non-fixed authored formal", origin);
    if (!fits) continue;
    const actual = arguments_[position];
    if (actual === undefined || actual.kind !== "value")
      return callerDefect("an authored native offer requires its classified fixed operand", origin);
    if (actual.placement !== undefined) { fits = false; continue; }
    const form = embeddingForm(deps, actual.value.type, formal.type, work, null);
    if (form !== null && typeof form !== "string") return refuseTypeConstruction(work.typeWork, form, origin, work.unit);
    if (form === "lossy-numeric" || form === "incompatible-domain") fits = false;
    else if (form === null) {
      const domains = take();
      if (domains !== null) return refuseTypeConstruction(work.typeWork, domains, origin, work.unit);
      const source = readType(deps.types, actual.value.type);
      const target = readType(deps.types, formal.type);
      const possible = nominalViewTarget(deps, actual.value.type, formal.type, work);
      if (possible !== null && typeof possible !== "number") return refuseTypeConstruction(work.typeWork, possible, origin, work.unit);
      if (possible !== null) {
        const view = yield* nominalArgument(occurrence, actual.occurrence, position, signature, position, actual.value.type, possible, origin, work);
        if (view.kind === "refused") return view;
        if (view.value === "unavailable") return notDecidedYet("the native applicability of a nominal authored offer", origin);
        fits = view.value === "selected";
        if (!fits) break;
        continue;
      }
      const wantsBooleanLiteral = target.kind === "literal" && target.value.kind === "boolean";
      const sourceBoolean = source.kind === "primitive" && source.primitive === "bool"
        || source.kind === "literal" && source.value.kind === "boolean";
      const sourceString = source.kind === "string" || source.kind === "literal" && source.value.kind === "string";
      const sourceNumeric = source.kind === "primitive" && (isNativeIntegerPrimitive(source.primitive) || isNativeBinaryFloatPrimitive(source.primitive))
        || source.kind === "literal" && (source.value.kind === "number" || source.value.kind === "bigint");
      const stringSingleton = target.kind === "literal" && target.value.kind === "string" ? target.value : null;
      const wantsString = target.kind === "string" || stringSingleton !== null;
      const wantsBoolean = wantsBooleanLiteral || target.kind === "primitive" && target.primitive === "bool";
      const wantsNumeric = target.kind === "primitive" && (isNativeIntegerPrimitive(target.primitive) || isNativeBinaryFloatPrimitive(target.primitive))
        || target.kind === "literal" && (target.value.kind === "number" || target.value.kind === "bigint");
      if (wantsBooleanLiteral && sourceBoolean || wantsBoolean && sourceString || wantsString && sourceBoolean
        || wantsNumeric && (sourceString || sourceBoolean) || (wantsBoolean || wantsString) && sourceNumeric
        || stringSingleton !== null && source.kind === "string") fits = false;
      else if (stringSingleton !== null && source.kind === "literal" && source.value.kind === "string") {
        const comparison = take(source.value.value.length + stringSingleton.value.length);
        if (comparison !== null) return refuseTypeConstruction(work.typeWork, comparison, origin, work.unit);
        if (literalTypeValuesEqual(source.value, stringSingleton))
          return notDecidedYet("a native fit between distinct types of the same string singleton", origin);
        fits = false;
      } else return notDecidedYet("a proof of applicability or mismatch for the reached native offer", origin);
    }
    if (!fits) break;
  }
  return { kind: "ok", diagnostics: [], value: fits };
}

function orderedPressure<Value>(deps: RulesDeps, operands: CallOperands, occurrence: NodeRef, origin: Origin, work: RuleWork,
  select: (candidate: CallOfferSelection) => NominalSelection<Value>): CallOfferPressure<Value> {
  return { kind: "call-offer-pressure",
    applicable: signature => argumentSelection(nativeOfferFit(deps, operands.arguments, signature, occurrence, origin, work), origin, work),
    select,
    exhausted: () => {
      const code = hostDiagnosticCode("TSONIC_NO_APPLICABLE_NATIVE_CANDIDATE");
      return { kind: "refused", diagnostics: [{
        code: { kind: "host", name: code, rendered: code }, severity: "error", site: { kind: "source", origin },
        source: "rules", evidence: [], message: "No authored overload accepts the selected native arguments.",
        arguments: [], related: [], fix: null,
      }] };
    },
  };
}

export function replayAuthoredCandidate(deps: RulesDeps, input: AuthoredCandidateInput, source: CandidateSource,
  work: RuleWork): CallOfferPressure<ApplicationDecision> {
  const { context: { origin, occurrence } } = input;
  const operands = { kind: "call", callee: input.callee, receiver: null, typeArguments: [], arguments: input.arguments } satisfies CallOperands;
  return orderedPressure(deps, operands, occurrence, origin, work, candidate => {
    const prepared = originalCandidate(deps, operands, candidate, occurrence, origin, source, work);
    return "kind" in prepared ? prepared : completeCandidate(deps, operands, prepared, occurrence, origin, source, work, input.context);
  });
}

function commonAuthoredResult(deps: RulesDeps, authored: AuthoredExecutableOffers, origin: Origin, work: RuleWork): Result<TyId> {
  const offers = authored.offers.declarations;
  const family = authored.family.headers;
  let result: TyId | null = null;
  if (offers.length !== family.length || offers.length < 2)
    return callerDefect("an ordered result requires its actual complete authored family", origin);
  for (let position = 0; position < offers.length; position += 1) {
    const admission = admitTypePublicationStep(work.typeWork, 3);
    if (admission !== null) return refuseTypeConstruction(work.typeWork, admission, origin, work.unit);
    const offer = offers[position];
    if (offer === undefined || offer.declaration !== family[position])
      return callerDefect("an ordered result requires its actual authored offer", origin);
    const signature = readSignature(deps.types, offer.signature);
    if (signature.kind !== "call" || signature.declaration !== offer.declaration)
      return callerDefect("an ordered result requires its actual checked header", origin);
    const completion = signature.result;
    if (result !== null && result !== completion)
      return notDecidedYet("an ordered generic call with a binding-dependent result carrier", origin);
    result = completion;
  }
  return result === null ? callerDefect("an ordered call requires a result from its actual headers", origin)
    : { kind: "ok", diagnostics: [], value: result };
}

function applicationFootprint(deps: RulesDeps, input: EnumerationInput<CallConstraint | ConstructConstraint>,
  ordinal: number | null, applied: SigId | null, origin: Origin | null, context: RuleWork | null): ReturnType<CallContributionScheme["enumerate"]> {
  const { application, occurrence } = input.constraint;
  if (input.constraint.kind === "construct" && application.receiver !== null)
    return callerDefect("a construction has no authored receiver contribution", origin);
  const reads = new Set<number>();
  const read = (type: typeof application.result): void => {
    const variable = variableOf(deps, type, occurrence, input.group);
    if (variable !== null) reads.add(variable);
  };
  const callee = variableOf(deps, application.callee, occurrence, input.group);
  if (callee !== null) reads.add(callee);
  if (application.receiver !== null) read(application.receiver.type);
  for (const type of application.typeArguments) read(type);
  let rangeAllowed: boolean | null = null;
  let contextual: AtomicContribution[] | null = null;
  for (const [position, argument] of application.arguments.entries()) {
    if (argument.kind === "value" && argument.tuple !== null)
      return notDecidedYet("the argument, receiver and generic contribution footprints", origin);
    if (argument.closure !== null) {
      if (argument.kind !== "value" || context === null || origin === null || ordinal === null)
        return callerDefect("contextual formals belong only to their actual selected call", origin);
      let previous = -1;
      for (let index = 0; index < argument.closure.formals.length; ++index) {
        const offered = admitTypePublicationStep(context.typeWork, 3, contextual === null ? 6 : 5);
        if (offered !== null) return refuseTypeConstruction(context.typeWork, offered, origin, context.unit);
        const formal = argument.closure.formals[index];
        if (formal === undefined || formal.local.body !== argument.closure.body || !Number.isSafeInteger(formal.position)
          || formal.position <= previous || Object.is(formal.position, -0)) return callerDefect("a contextual callback needs ordered actual formal input slots", origin);
        previous = formal.position;
        const variable = variableOf(deps, formal.type, occurrence, input.group);
        const target = variable === null ? undefined : input.variables[variable];
        if (variable === null || target?.kind !== "local" || target.local?.body !== formal.local.body || target.local.local !== formal.local.local
          || variable === callee) return callerDefect("a contextual input contribution must write its own callback formal variable", origin);
        const rows = contextual ??= [];
        const sources = formal.binding?.arguments;
        let dependencies: Set<number> | null = null;
        if (sources !== undefined && sources.length !== 0) {
          for (let index = 0; index < sources.length; ++index) {
            const read = admitTypePublicationStep(context.typeWork, 2);
            if (read !== null) return refuseTypeConstruction(context.typeWork, read, origin, context.unit);
            const source = sources[index];
            const operand = source === undefined ? undefined : application.arguments[source];
            if (source === position || operand?.kind !== "value") return callerDefect("a contextual binder needs its independent source operand", origin);
            const dependency = variableOf(deps, operand.type, occurrence, input.group);
            if (dependency === null || dependency === callee || dependencies?.has(dependency)) continue;
            const reserve = admitTypePublicationStep(context.typeWork, 1, dependencies === null ? 3 : 2);
            if (reserve !== null) return refuseTypeConstruction(context.typeWork, reserve, origin, context.unit);
            (dependencies ??= new Set()).add(dependency);
          }
        }
        if (dependencies !== null && callee !== null) dependencies.add(callee);
        rows.push({ key: { node: occurrence, candidate: ordinal, role: { kind: "context-flow", argument: position, parameter: formal.position } },
          reads: dependencies === null ? callee === null ? [] : [callee] : [...dependencies].sort((left, right) => left - right),
          bounds: [variable], constraint: input.reference });
        if (rows.length > input.remainingContributions) return { kind: "ok", diagnostics: [], value: rows };
      }
    }
    if (argument.kind === "spread" && argument.tuple === null) {
      rangeAllowed ??= applied !== null && readSignature(deps.types, applied).parameters.at(-1)?.kind === "rest";
      if (!rangeAllowed) return notDecidedYet("the argument, receiver and generic contribution footprints", origin);
    }
    read(argument.type);
    if (argument.tuple !== null) for (const type of argument.tuple) read(type);
  }
  const result = variableOf(deps, application.result, occurrence, input.group);
  const selection: AtomicContribution = { key: { node: occurrence, candidate: ordinal,
    role: { kind: ordinal === null ? "selection" : "application-result" } }, reads: [...reads].sort((left, right) => left - right),
    bounds: result === null ? [] : [result], constraint: input.reference };
  if (contextual === null) return { kind: "ok", diagnostics: [], value: [selection] };
  contextual.push(selection);
  return { kind: "ok", diagnostics: [], value: contextual };
}

function callbackParameter(deps: RulesDeps, lexical: Signature, argumentIndex: number, parameterIndex: number, origin: Origin) {
  const argument = lexical.parameters[argumentIndex];
  if (argument?.kind !== "required" || argument.passing !== "by-value") return callerDefect("a contextual callback must use its actual native formal", origin);
  const callback = readType(deps.types, argument.type);
  const signature = callback.kind === "callable" && callback.calls.length === 1 ? callback.calls[0] : undefined;
  if (signature === undefined) return callerDefect("a contextual callback must retain its actual nested signature", origin);
  const parameter = readSignature(deps.types, signature).parameters[parameterIndex];
  if (parameter?.kind !== "required" || parameter.passing !== "by-value") return callerDefect("the projected callback formal is not applicable", origin);
  return parameter;
}

function contextualFormal(deps: RulesDeps, input: ContributionEvaluation<CallConstraint> & RuleWork & { readonly origin: Origin },
  role: Extract<AtomicContribution["key"]["role"], { readonly kind: "context-flow" }>): Result<ContributionOutcome> {
  const { constraint, contribution, origin, typeWork, unit } = input;
  const { application, occurrence } = constraint;
  const pay = (work: number, records = 0) => admitTypePublicationStep(typeWork, work, records);
  const entered = pay(4);
  if (entered !== null) return refuseTypeConstruction(typeWork, entered, origin, unit);
  const option = application.arguments[role.argument];
  if (option?.kind !== "value" || option.closure === null)
    return callerDefect("a contextual formal may open only its actual selected callback", origin);
  let offered: ApplicationClosure["formals"][number] | undefined;
  for (const formal of option.closure.formals) {
    const paid = pay(1);
    if (paid !== null) return refuseTypeConstruction(typeWork, paid, origin, unit);
    if (formal.position === role.parameter) { offered = formal; break; }
  }
  const ready = input.evidence[0];
  const callee = variableOf(deps, application.callee, occurrence, null);
  const resolved = callee === null ? ready : input.reads.find(row => row.variable === callee);
  const target = offered === undefined ? null : variableOf(deps, offered.type, occurrence, null);
  if (ready?.value.type !== application.callee || resolved === undefined || offered === undefined || target === null
    || contribution.bounds.length !== 1 || contribution.bounds[0] !== target || contribution.reads.length !== input.reads.length
    || (offered.binding?.arguments.length ?? 0) === 0 && contribution.reads.length !== (callee === null ? 0 : 1))
    return callerDefect("a contextual input needs its actual callee, independent inputs and own formal slot", origin);
  const declaration = offered.declaration;
  const retain = pay(3, 7);
  if (retain !== null) return refuseTypeConstruction(typeWork, retain, origin, unit);
  const complete = (type: TyId, error: ErrorValue | null): Result<ContributionOutcome> => ({
    kind: "ok", diagnostics: [], value: { selectedCandidate: null, decision: null, bounds: [{
      variable: target, contribution: contribution.key, kind: "producer", error,
      value: { type, component: { kind: "item", value: declaration }, category: { kind: "dynamic" },
        numeric: null, sum: null, nominal: null, pointer: null },
    }] },
  });
  if (resolved.error !== null) return complete(resolved.value.type, resolved.error);
  const carrier = readType(deps.types, resolved.value.type);
  const signatureId = carrier.kind === "callable" && carrier.calls.length === 1 ? carrier.calls[0] : undefined;
  if (signatureId === undefined) return callerDefect("a contextual callback requires its actual callable member", origin);
  const lexical = readSignature(deps.types, signatureId);
  const parameter = callbackParameter(deps, lexical, role.argument, role.parameter, origin);
  const scope = pay(1 + lexical.typeParameters.length, 3);
  if (scope !== null) return refuseTypeConstruction(typeWork, scope, origin, unit);
  const support = readLexicalTypeSupport(viewTypes(deps.types), [parameter.type],
    { classParameters: [], methodParameters: lexical.typeParameters.map(row => row.declaration), capturedParameters: [], selfOwners: [] },
    { work: count => pay(count), retain: count => pay(0, count) });
  if (support.kind !== "complete") return refuseTypeConstruction(typeWork, support, origin, unit);
  if (support.value === "independent") return complete(parameter.type, null);
  if (support.value === "dependent" && application.receiver === null && (offered.binding !== null || application.typeArguments.length === lexical.typeParameters.length)) {
    const selected = actualCandidate(input.candidates, constraint);
    if (selected.ordinal !== contribution.key.candidate || selected.api.signature !== lexical.id
      || selected.declaration !== lexical.declaration || selected.bindings.methodBindings.length !== lexical.typeParameters.length)
      return callerDefect("a callback context belongs to its selected generic declaration", origin);
    for (let position = 0; position < application.typeArguments.length; ++position) {
      const read = pay(3);
      if (read !== null) return refuseTypeConstruction(typeWork, read, origin, unit);
      const type = application.typeArguments[position];
      if (type === undefined || !matchesTypeArgument(selected, lexical, position, type))
        return callerDefect("a callback context must retain its author's exact type argument", origin);
    }
    const placedRead = pay(4);
    if (placedRead !== null) return refuseTypeConstruction(typeWork, placedRead, origin, unit);
    const placed = readSignature(deps.types, selected.apiSignature);
    if (placed.declaration !== lexical.declaration || placed.kind !== "call" || placed.typeParameters.length !== 0)
      return callerDefect("a callback context must use the placed signature of its own declaration", origin);
    const contextual = callbackParameter(deps, placed, role.argument, role.parameter, origin).type;
    const binding = offered.binding;
    if (binding !== null) {
      let independent: TyId | undefined;
      const binder = readType(deps.types, parameter.type);
      if (binder.kind !== "param" || binder.parameter !== binding.parameter || contextual !== binding.type)
        return callerDefect("an independently bound callback input belongs to its actual native formal", origin);
      for (let index = 0; index < binding.arguments.length; ++index) {
        const read = pay(3 + input.reads.length);
        if (read !== null) return refuseTypeConstruction(typeWork, read, origin, unit);
        const position = binding.arguments[index];
        const operand = position === undefined ? undefined : application.arguments[position];
        if (operand?.kind !== "value" || position === role.argument) return callerDefect("a contextual binder needs its own independent argument", origin);
        const dependency = variableOf(deps, operand.type, occurrence, null);
        const value = dependency === null ? null : input.reads.find(row => row.variable === dependency);
        if (value === undefined) return callerDefect("a contextual binder needs the final value of its declared read", origin);
        if (value !== null && value.error !== null) return complete(value.value.type, value.error);
        const actual = value === null ? operand.type : value.value.type;
        if (actual !== contextual) {
          const native = readType(deps.types, actual);
          if (operand.inferredNumber !== contextual || native.kind !== "primitive"
            || native.primitive !== "float64" && !isNativeIntegerPrimitive(native.primitive))
            return notDecidedYet("a contextual callback input without a matching native binder", origin);
        }
        if (independent !== undefined && independent !== actual)
          return noApplicableArgument(origin, "The callback parameter has no single native carrier from its supplied arguments.");
        independent = actual;
      }
      if (independent !== undefined) return complete(independent, null);
    }
    return complete(contextual, null);
  }
  return notDecidedYet("a contextual callback input without an independently settled native carrier", origin);
}

type ApplicationEvaluation = ContributionEvaluation<CallConstraint | ConstructConstraint> & { readonly origin: Origin };

function resolveApplication(deps: RulesDeps, input: ApplicationEvaluation) {
  const { application, occurrence } = input.constraint;
  const capturedCallee = input.evidence[0];
  const result = input.evidence[1];
  const receiverInput = application.receiver;
  const typeArgumentStart = receiverInput === null ? 2 : 3;
  const argumentStart = typeArgumentStart + application.typeArguments.length;
  const evidenceCount = argumentStart + application.arguments.reduce((count, argument) => count + 1 + (argument.tuple?.length ?? 0), 0);
  if (input.evidence.length !== evidenceCount || capturedCallee === undefined || result === undefined
    || capturedCallee.value.type !== application.callee || result.value.type !== application.result)
    return callerDefect("an application contribution requires its actual callee and result evidence", input.origin);
  const finals = input.reads.length === 0 ? null : new Map(input.reads.map(value => [value.variable, value]));
  const resolved = (evidence: InferenceValue): InferenceValue => {
    const variable = variableOf(deps, evidence.value.type, occurrence, null);
    if (variable === null) return evidence;
    const final = finals?.get(variable);
    if (final === undefined) return callerDefect("an application requires the actual final value of every declared variable read", input.origin);
    return { value: { ...final.value, component: evidence.value.component }, error: final.error };
  };
  let receiver: InferenceValue | null = null;
  if (receiverInput !== null) {
    const evidence = input.evidence[2];
    const component = evidence?.value.component;
    if (input.constraint.kind !== "call" || evidence?.value.type !== receiverInput.type || component?.kind !== "body"
      || receiverInput.occurrence.body !== occurrence.body || component.value.body !== receiverInput.occurrence.body
      || component.value.node !== receiverInput.occurrence.node)
      return callerDefect("an application receiver requires its actual qualified operand evidence", input.origin);
    receiver = resolved(evidence);
  }
  const callee = resolved(capturedCallee);
  const typeArguments = application.typeArguments.map((type, index) => {
    const evidence = input.evidence[index + typeArgumentStart];
    if (evidence === undefined || evidence.value.type !== type)
      return callerDefect("a type argument requires its actual checked occurrence evidence", input.origin);
    return resolved(evidence);
  });
  const argumentValues: InferenceValue[] = [];
  let evidenceIndex = argumentStart;
  const arguments_ = application.arguments.map(argument => {
    const evidence = input.evidence[evidenceIndex++];
    if (evidence === undefined || evidence.value.type !== argument.type)
      return callerDefect("an application argument requires its actual selected occurrence evidence", input.origin);
    const value = resolved(evidence);
    argumentValues.push(value);
    const tuple = argument.tuple === null ? null : argument.tuple.map(type => {
      const slot = input.evidence[evidenceIndex++];
      const root = slot?.value.component;
      if (slot?.value.type !== type || root?.kind !== "body" || root.value.body !== argument.occurrence.body || root.value.node !== argument.occurrence.node)
        return callerDefect("an application spread requires its actual ordered slot evidence", input.origin);
      const selected = resolved(slot);
      argumentValues.push(selected);
      return selected.value;
    });
    return { occurrence: argument.occurrence, kind: argument.kind, value: value.value, tuple,
      ...(argument.placement === undefined ? {} : { placement: argument.placement }) };
  });
  const destination = variableOf(deps, application.result, occurrence, null);
  return { callee, receiver, typeArguments, arguments_, destination,
    error: mergeErrors(receiver === null ? [callee, ...typeArguments, ...argumentValues] : [callee, receiver, ...typeArguments, ...argumentValues]) };
}

function applicationError(deps: RulesDeps, input: ApplicationEvaluation, destination: number | null, error: ErrorValue): Result<ContributionOutcome> {
  const evidence: InferenceValue = { value: { type: internType(deps.types, { kind: "error" }),
    component: { kind: "body", value: input.constraint.occurrence }, category: { kind: "dynamic" },
    numeric: null, sum: null, nominal: null, pointer: null }, error };
  return { kind: "ok", diagnostics: [], value: { bounds: destination === null ? [] : [{ contribution: input.contribution.key,
    variable: destination, kind: "producer", ...evidence }], decision: { kind: "error", error }, selectedCandidate: null } };
}

export function constructScheme(deps: RulesDeps): ConstructContributionScheme {
  return {
    enumerate: input => {
      const candidate = input.originalCandidate;
      const applied = readSignature(deps.types, input.appliedSignature);
      if (candidate.ordinal !== 0 || candidate.appliedSignature.kind !== "available"
        || candidate.appliedSignature.value !== applied.id || applied.kind !== "construct" || applied.result !== input.selection.instance
        || candidate.conditionalFailure.kind !== "available" || candidate.conditionalFailure.value !== null)
        return callerDefect("construction requires the actual checked candidate before native endpoint selection", input.origin);
      return applicationFootprint(deps, input, candidate.ordinal, applied.id, input.origin, null);
    },
    evaluate: input => {
      const stop = admitTypePublicationStep(input.typeWork, 0);
      if (stop !== null) return refuseTypeConstruction(input.typeWork, stop, input.origin, input.unit);
      const { arguments_, destination, error } = resolveApplication(deps, input);
      if (error !== null) return applicationError(deps, input, destination, error);
      const { selectedNativeFacts: facts, types } = deps;
      if (facts.constructionIdentity !== "available") {
        const code = hostDiagnosticCode("TSONIC_CONSTRUCTION_IDENTITY");
        return { kind: "refused", diagnostics: [{
          code: { kind: "host", name: code, rendered: code }, severity: "error", site: { kind: "source", origin: input.origin },
          source: "rules", evidence: [], message: "The selected native target does not provide class construction identity.",
          arguments: [], related: [], fix: null,
        }] };
      }
      const retained = admitTypePublicationStep(input.typeWork, 1, 2);
      if (retained !== null) return refuseTypeConstruction(input.typeWork, retained, input.origin, input.unit);
      return { kind: "construction-target-pressure", operands: arguments_,
        complete: target => argumentSelection(completeTarget(target), input.origin, input) };

      function* completeTarget(target: ConstructionTarget): ArgumentSteps<ContributionOutcome> {
        const stopped = admitTypePublicationStep(input.typeWork, 1);
        if (stopped !== null) return refuseTypeConstruction(input.typeWork, stopped, input.origin, input.unit);
        const { selection, appliedSignature, action, origin } = input;
        const { occurrence, application } = input.constraint;
        const original = readSignature(types, selection.originalSignature);
        const owner = target.owner;
        if (owner.owner !== selection.originalOwner.owner || owner.node !== selection.originalOwner.node
          || (target.kind !== "implicit" ? target.endpoint.signature !== input.selection.originalSignature
            : original.declaration !== null))
          return callerDefect("construction requires its actual lexical constructor target", origin);
        const instance = readType(types, target.receiver);
        if (instance.kind !== "declared" || instance.facet !== "instance" || instance.definition !== selection.targetClass.owner)
          return callerDefect("construction requires its actual selected class instance", origin);
        const allocation = action.kind === "allocation";
        let result = target.receiver;
        if (!allocation) {
          const read = admitTypePublicationStep(input.typeWork);
          if (read !== null) return refuseTypeConstruction(input.typeWork, read, origin, input.unit);
          result = action.completion;
          const completion = readType(types, result);
          if (completion.kind !== "intrinsic" || completion.intrinsic !== "void")
            return callerDefect("a base initializer completes with its actual checked void", origin);
        }
        if (destination === null && application.result !== result)
          return callerDefect("construction must have the completion of its selected action", origin);
        const plan = admitTypePublicationStep(input.typeWork, 1, (destination === null ? 5 : 9) + (allocation ? 1 : 0));
        if (plan !== null) return refuseTypeConstruction(input.typeWork, plan, origin, input.unit);
        const { bindings, inherited } = target;
        let invocation: ConstructorInvocation;
        if (target.kind === "implicit") {
          if (arguments_.length !== 0 || original.parameters.length !== 0)
            return callerDefect("an implicit constructor target has no authored formal transport", origin);
          invocation = { kind: "implicit", instance: target.instance, receiver: target.receiver, owner, bindings, inherited };
        } else {
          if (target.signature.kind !== "construct" || target.signature.declaration !== owner.owner
            || target.signature.result !== target.instance || target.signature.typeParameters.length !== 0)
            return callerDefect("a written constructor requires its actual completed lexical signature", origin);
          const operands = admitTypePublicationStep(input.typeWork, 1, target.kind === "native" ? 0 : 1);
          if (operands !== null) return refuseTypeConstruction(input.typeWork, operands, origin, input.unit);
          const parameters = yield* mapParameters(deps, arguments_, target.endpoint, target.signature, original, target.signature,
            occurrence, origin, application.arguments, input, input, "constructor", target.kind === "native" ? "provider" : "source");
          if (parameters.kind === "refused") return parameters;
          if (target.kind === "native") {
            if (!allocation || target.endpoint.role !== "api-signature" || target.endpoint.body !== null
              || inherited.length !== 0 || target.receiver !== target.instance)
              return callerDefect("a selected native constructor must retain its own bodyless allocation", origin);
            if (facts.allocationFailure !== "observable")
              return notDecidedYet("the selected native constructor allocation failure", origin);
            return { kind: "ok", diagnostics: [], value: { selectedCandidate: null,
              bounds: destination === null ? [] : [{ contribution: input.contribution.key, variable: destination, kind: "producer",
                value: { type: result, component: { kind: "body", value: occurrence }, category: { kind: "dynamic" },
                  numeric: null, sum: null, nominal: null, pointer: null }, error: null }],
              decision: { kind: "call", application: { candidate: 0, advertised: target.endpoint, api: target.endpoint,
                bindings, implementationBindings: bindings, parameters: parameters.value, activation: null, result,
                completion: { signature: target.signature.id, completion: result, yielded: null, sent: null } }, operation: null } } };
          }
          invocation = { kind: "declared", instance: target.instance, receiver: target.receiver, owner, bindings, inherited,
            endpoint: target.endpoint, signature: target.signature.id, ordinal: target.request.ordinal, parameters: parameters.value };
        }
        return { kind: "ok", diagnostics: [], value: { selectedCandidate: null,
          bounds: destination === null ? [] : [{ contribution: input.contribution.key, variable: destination, kind: "producer",
            value: { type: result, component: { kind: "body", value: occurrence }, category: { kind: "dynamic" },
              numeric: null, sum: null, nominal: null, pointer: null }, error: null }],
          decision: { kind: "construct", construction: { selection, appliedSignature, target: invocation,
            execution: allocation ? { kind: "allocation", failure: facts.allocationFailure === "abort" ? "abort" : "unwind" } : action,
            derivedFieldInitialization: facts.derivedFieldInitialization } } } };
      }
    },
  };
}

export function callScheme(deps: RulesDeps): CallContributionScheme {
  return {
    enumerate: (input, work) => {
      const candidate = input.authored ? null : actualCandidate(input.candidates, input.constraint);
      return applicationFootprint(deps, input, candidate?.ordinal ?? null, candidate?.apiSignature ?? null, input.origin, work);
    },
    evaluate: input => {
      const constraint = input.constraint;
      const { authored, scope, typeWork, origin, unit } = input;
      const role = input.contribution.key.role;
      if (role.kind === "context-flow") return contextualFormal(deps, input, role);
      if (authored !== null || constraint.application.receiver !== null) {
        const stopped = admitTypePublicationStep(input.typeWork, constraint.application.receiver === null ? 0 : 1);
        if (stopped !== null) return refuseTypeConstruction(input.typeWork, stopped, input.origin, input.unit);
      }
      const { callee, receiver, typeArguments, arguments_, destination, error } = resolveApplication(deps, input);
      if (error !== null) return applicationError(deps, input, destination, error);
      const valueOperand = constraint.application.valueOperand;
      if (valueOperand !== undefined && (callee.value.component.kind !== "body" || callee.value.component.value.body !== constraint.occurrence.body
        || callee.value.component.value.node !== valueOperand))
        return callerDefect("a value call must retain its checked callee occurrence", origin);
      const operands = { kind: valueOperand === undefined ? "call" : "value-call", callee: callee.value, receiver: receiver?.value ?? null,
        typeArguments: typeArguments.map(argument => argument.value), arguments: arguments_ } satisfies CallOperands;
      const scoped = scope.classParameters.length + scope.methodParameters.length + scope.capturedParameters.length + scope.selfOwners.length !== 0;
      const publish = (type: TyId, outcome: ConstraintDecision): Result<ContributionOutcome> => {
        if (destination === null && constraint.application.result !== type)
          return callerDefect("a closed application result must agree with the authoritative completion", null);
        const term = readType(deps.types, type);
        const applicationNumber = outcome.kind === "call" && term.kind === "literal" && term.value.kind === "number";
        const retained = applicationNumber ? admitTypePublicationStep(typeWork, 1, 1) : null;
        if (retained !== null) return refuseTypeConstruction(typeWork, retained, origin, unit);
        let stop: TypePublicationStop | null = null;
        const optional = term.kind === "optional" ? optionalValueDomainOf(term, value => readType(deps.types, value),
          (steps, records) => (stop ??= admitTypePublicationStep(typeWork, steps, records)) === null) : null;
        if (stop !== null) return refuseTypeConstruction(typeWork, stop, origin, unit);
        const category: CategoryEvidence = applicationNumber ? { kind: "known", category: "number" }
          : optional?.kind === "optional-value" ? optional.category
            : term.kind === "primitive" && term.primitive === "bool" ? { kind: "known", category: "boolean" }
            : term.kind === "primitive" && (isNativeIntegerPrimitive(term.primitive) || isNativeBinaryFloatPrimitive(term.primitive))
              ? { kind: "known", category: "number" }
            : term.kind === "string" ? { kind: "known", category: "string" }
            : term.kind === "intrinsic" && term.intrinsic === "absence" ? { kind: "known", category: "absence" }
            : { kind: "dynamic" };
        const evidence: InferenceValue = { value: { type, component: { kind: "body", value: constraint.occurrence }, category,
          numeric: applicationNumber ? { kind: "application", producer: constraint.occurrence, category, authored: null } : null,
          sum: null, nominal: null, pointer: null }, error: null };
        return { kind: "ok", diagnostics: [], value: { bounds: destination === null ? [] : [{ contribution: input.contribution.key,
          variable: destination, kind: "producer", ...evidence }],
          decision: outcome, selectedCandidate: outcome.kind === "call" ? outcome.application.candidate
            : outcome.kind === "deferred" && outcome.deferred.invocation.rule === "overload-result"
              ? outcome.deferred.invocation.input.selection.candidate : null } };
      };
      const complete = (candidate: CallOfferSelection, checked: CandidateEndpoint | null): NominalSelection<ContributionOutcome> =>
        argumentSelection(completeSelected(candidate, checked), origin, input);
      function* completeSelected(candidate: CallOfferSelection, checked: CandidateEndpoint | null): ArgumentSteps<ContributionOutcome> {
        const provider = constraint.application.captured.provider;
        const safety = constraint.application.captured.safety;
        const marker = safety.kind === "available" && safety.value?.family === "unsafe-context" ? safety.value : null;
        const memory = constraint.application.captured.pointerOperation;
        const pointer = memory.kind === "available" && memory.value?.family === "typed-location"
          && (memory.value.operation === "address-of" || memory.value.operation === "load" || memory.value.operation === "store") ? memory.value : null;
        if (provider.kind !== "available" && pointer === null) return notDecidedYet("the actual selected native provider application law", origin);
        if (provider.kind === "available" && provider.value !== null && (candidate.declaration !== provider.value || candidate.api.body !== null))
          return callerDefect("a native application must retain its actual selected bodyless provider endpoint", origin);
        if (pointer !== null) {
          const paid = admitTypePublicationStep(typeWork, 3 + candidate.declaration.length);
          if (paid !== null) return refuseTypeConstruction(typeWork, paid, origin, unit);
          if (pointer.selection !== "applicable" || pointer.declaration !== candidate.declaration
            || candidate.api.declaration !== pointer.declaration || candidate.api.body !== null || operands.receiver !== null)
            return callerDefect("a native memory operation must retain its actual selected declaration", origin);
        }
        const prepared = originalCandidate(deps, operands, candidate, constraint.occurrence, origin, input, input);
        if ("kind" in prepared) return prepared;
        const type = prepared.advertised.result;
        const markers = constraint.application.captured.markers;
        const selectedDefault = markers.kind === "available" ? markers.value.application : null;
        if (selectedDefault?.kind === "available" && selectedDefault.value?.role === "default-value") {
          const paid = admitTypePublicationStep(typeWork, 5, 5);
          if (paid !== null) return refuseTypeConstruction(typeWork, paid, origin, unit);
          const mark = selectedDefault.value;
          const annotation = markers.kind === "available" ? markers.value.defaultValue : null;
          const authoredType = operands.typeArguments[0];
          if (mark.occurrence.body !== constraint.occurrence.body || mark.occurrence.node !== constraint.occurrence.node
            || mark.declaration !== candidate.api.declaration || candidate.api.body !== null || operands.receiver !== null
            || operands.arguments.length !== 0 || prepared.advertised.parameters.length !== 0
            || operands.typeArguments.length !== 1 || authoredType?.component.kind !== "body"
            || annotation?.typeNode.kind !== "body" || annotation.typeNode.value.body !== authoredType.component.value.body
            || annotation.typeNode.value.node !== authoredType.component.value.node
            || annotation.type.kind !== "available" || annotation.type.value !== type || authoredType.type !== type)
            return callerDefect("a native default retains its actual selected result and authored type operand", origin);
          return publish(type, { kind: "op", operation: { kind: "selected", operation: { kind: "native-default" },
            operands: [], result: type, execution: { kind: "pure" } } });
        }
        let dependent = false;
        if (scoped && authored === null) {
          const roots = [type, operands.callee.type, ...operands.typeArguments.map(value => value.type),
            ...operands.arguments.map(argument => argument.value.type)];
          const vector = candidate.bindings;
          for (const family of [vector.classBindings, vector.methodBindings, vector.capturedBindings, vector.selfBindings]) {
            for (let position = 0; position < family.length; position += 1) {
              const stop = admitTypePublicationStep(typeWork);
              if (stop !== null) return refuseTypeConstruction(typeWork, stop, input.origin, input.unit);
              const binding = family[position];
              if (binding === undefined) return callerDefect("a selected candidate requires complete binding rows", input.origin);
              if (binding.kind === "bound") roots.push(binding.type);
            }
          }
          const dependency = hasLexicalTypeDependency(deps.types, roots, scope, typeWork);
          if (dependency.kind !== "complete") return refuseTypeConstruction(typeWork, dependency, input.origin, input.unit);
          dependent = dependency.value;
        }
        let outcome: ConstraintDecision;
        if (dependent) {
          if (pointer !== null || marker !== null) return notDecidedYet("a native memory operation whose selected source type is still open", origin);
          if (checked === null) return callerDefect("a deferred candidate requires its actual original endpoint", origin);
          outcome = { kind: "deferred", deferred: { result: type, invocation: { rule: "candidate",
            input: { ...operands, candidates: [checked],
              context: { occurrence: constraint.occurrence, origin: input.origin, bindings: rigidBindings(scope) } },
          } } };
        } else {
          const selected = yield* selectCandidate(deps, operands, prepared, constraint.occurrence, input.origin,
            constraint.application.arguments, input, input, authored !== null, () => {
              const bindings = scope.classParameters.length + scope.methodParameters.length + scope.capturedParameters.length + scope.selfOwners.length;
              const retained = admitTypePublicationStep(typeWork, 1 + bindings, 6 + bindings);
              if (retained !== null) return refuseTypeConstruction(typeWork, retained, origin, unit);
              return { kind: "ok", diagnostics: [], value: { occurrence: constraint.occurrence, origin, bindings: rigidBindings(scope) } };
            }, provider.kind === "available" && provider.value === candidate.api.declaration && candidate.api.role === "api-signature");
          if (selected.kind === "refused") return selected;
          outcome = selected.value.kind === "deferred" ? selected.value : { kind: "call", application: selected.value.decision, operation: null };
          if (marker !== null) {
            const expression = marker.operation === "expression";
            const count = expression ? 1 : 0;
            const paid = admitTypePublicationStep(typeWork, 2 + count, 5 + count);
            if (paid !== null) return refuseTypeConstruction(typeWork, paid, origin, unit);
            const occurrence = marker.occurrence;
            if (outcome.kind !== "call" || pointer !== null || operands.receiver !== null || operands.arguments.length !== count
              || occurrence.kind !== "body" || occurrence.value.body !== constraint.occurrence.body
              || occurrence.value.node !== constraint.occurrence.node || marker.provider !== candidate.declaration || candidate.api.body !== null)
              return callerDefect("an unsafe scope needs its actual registered call, operands and declaration", origin);
            const applied = readSignature(deps.types, outcome.application.completion.signature);
            if (applied.kind !== "call" || applied.parameters.length !== count)
              return callerDefect("an unsafe scope needs its actual selected arity", origin);
            if (expression) {
              const actual = operands.arguments[0];
              const parameter = applied.parameters[0];
              if (marker.expression.kind !== "body" || actual?.kind !== "value" || marker.expression.value.body !== actual.occurrence.body
                || marker.expression.value.node !== actual.occurrence.node || parameter?.passing !== "by-value"
                || parameter.type !== actual.value.type || actual.value.type !== type)
                return callerDefect("an unsafe expression must return the actual operand's value unchanged", origin);
            } else {
              const result = readType(deps.types, type);
              if (!marker.firstDirectStatement || result.kind !== "intrinsic" || result.intrinsic !== "void" || applied.result !== type)
                return callerDefect("an unsafe block directive must be the first direct statement in its block", origin);
            }
            outcome = { ...outcome, operation: { kind: "decided", decision: {
              kind: "selected", operation: { kind: "unsafe-context" },
              operands: expression ? [type] : [], result: type, execution: { kind: "pure" },
            } } };
          } else if (pointer !== null) {
            const address = pointer.operation === "address-of";
            const read = pointer.operation === "load";
            const count = pointer.operation === "store" ? 2 : 1;
            const paid = admitTypePublicationStep(typeWork, 1 + count, 5 + count);
            if (paid !== null) return refuseTypeConstruction(typeWork, paid, origin, unit);
            const actual = operands.arguments[0];
            const storage = address ? readType(deps.types, type) : actual === undefined ? null : readType(deps.types, actual.value.type);
            if (outcome.kind !== "call" || operands.arguments.length !== count || pointer.arguments.length !== count
              || actual === undefined
              || !operands.arguments.every((argument, position) => {
                const root = pointer.arguments[position];
                return argument.kind === "value" && root?.kind === "body" && root.value.body === constraint.occurrence.body
                  && root.value.body === argument.occurrence.body && root.value.node === argument.occurrence.node;
              }))
              return callerDefect("a native memory operation must retain each actual operand and its selected access mode", origin);
            const applied = readSignature(deps.types, outcome.application.completion.signature);
            const nullable = !address && (storage?.kind === "optional" || storage?.kind === "intrinsic" && storage.intrinsic === "absence");
            let addressOperand = actual.value.type;
            let evidence = storage;
            if (nullable) {
              const view = admitTypePublicationStep(typeWork, 8);
              if (view !== null) return refuseTypeConstruction(typeWork, view, origin, unit);
              const mapping = outcome.application.parameters[0];
              if (mapping?.kind !== "converted-argument" || mapping.conversion.kind !== "optional-reference-view"
                || mapping.conversion.from !== addressOperand || storage.kind === "optional" && storage.value !== mapping.conversion.to)
                return callerDefect("a checked memory address requires its selected pointer view", origin);
              addressOperand = mapping.conversion.to;
              evidence = readType(deps.types, addressOperand);
            }
            const valueType = applied.parameters[1]?.type;
            const result = address ? null : readType(deps.types, type);
            if (evidence?.kind !== "pointer" || applied.kind !== "call" || applied.parameters.length !== count || applied.parameters[0]?.type !== addressOperand
              || (address ? evidence.pointee !== actual.value.type : read ? evidence.pointee !== type
                : evidence.pointee !== valueType || result?.kind !== "intrinsic" || result.intrinsic !== "void"))
              return callerDefect("a native memory operation must use its selected pointee", origin);
            outcome = { ...outcome, operation: { kind: "decided", decision: {
              kind: "selected", operation: { kind: address ? "pointer-address" : read ? "pointer-read" : "pointer-write" },
              operands: count === 1 ? [addressOperand] : [addressOperand, evidence.pointee], result: type,
              execution: address ? { kind: "pure" } : { kind: "invocation", failure: nullable ? deps.selectedNativeFacts.absentAccessFailure : "none", writesStorage: !read },
            } } };
          }
        }
        return publish(type, outcome);
      }
      if (authored === null) {
        const checked = actualCandidate(input.candidates, constraint);
        if (checked.conditionalFailure !== null) return notDecidedYet("the original conditional candidate failure", input.origin);
        const member = input.nativeMethod;
        let nativeCall = member !== null;
        if (!nativeCall && receiver === null && checked.bindings.methodBindings.length > typeArguments.length) {
          for (let position = 0; position < arguments_.length; ++position) {
            const read = admitTypePublicationStep(typeWork, 2);
            if (read !== null) return refuseTypeConstruction(typeWork, read, origin, unit);
            const erased = constraint.application.arguments[position]?.inferredNumber;
            if (erased !== undefined && erased !== arguments_[position]?.value.type) { nativeCall = true; break; }
          }
        }
        if (nativeCall) {
          const retained = admitTypePublicationStep(typeWork, 3, 2);
          if (retained !== null) return refuseTypeConstruction(typeWork, retained, origin, unit);
          if (member !== null && (receiver === null || member.location.kind !== "method" || member.location.call.body !== constraint.occurrence.body
            || member.location.call.node !== constraint.occurrence.node || member.primary !== checked.declaration
            || member.read !== operands.callee.type || member.write !== null))
            return callerDefect("an applied method must retain its actual native member of this call", origin);
          return { kind: "native-call-offer", checked, member, operands: arguments_, typeArguments: operands.typeArguments,
            select: candidate => complete(candidate, checked) };
        }
        return complete(checked, checked);
      }
      if (constraint.application.receiver !== null || typeArguments.length !== 0
        || arguments_.some(argument => argument.kind !== "value"))
        return notDecidedYet("native ordered pressure without a receiver, spread or authored type arguments", input.origin);
      const provider = constraint.application.captured.provider;
      if (provider.kind !== "available" || provider.value !== null)
        return notDecidedYet("ordered authored pressure with an unresolved or provider-owned callee", input.origin);
      if (scoped) {
        const stage = admitTypePublicationStep(typeWork, 1 + arguments_.length, 1);
        if (stage !== null) return refuseTypeConstruction(typeWork, stage, origin, unit);
        const roots = [operands.callee.type];
        for (const argument of arguments_) roots.push(argument.value.type);
        const support = hasLexicalTypeDependency(deps.types, roots, scope, typeWork);
        if (support.kind !== "complete") return refuseTypeConstruction(typeWork, support, origin, unit);
        if (support.value) {
          const result = commonAuthoredResult(deps, authored, origin, input);
          if (result.kind === "refused") return result;
          const bindings = scope.classParameters.length + scope.methodParameters.length + scope.capturedParameters.length + scope.selfOwners.length;
          const retained = admitTypePublicationStep(typeWork, 7 + bindings, 9 + bindings);
          if (retained !== null) return refuseTypeConstruction(typeWork, retained, origin, unit);
          return publish(result.value, { kind: "deferred", deferred: { result: result.value, invocation: {
            rule: "authored-candidate", input: {
              context: { occurrence: constraint.occurrence, origin, bindings: rigidBindings(scope) },
              implementation: authored.family.implementation, callee: operands.callee, arguments: arguments_,
            },
          } } });
        }
      }
      const retained = admitTypePublicationStep(typeWork, 1, 1);
      if (retained !== null) return refuseTypeConstruction(typeWork, retained, origin, unit);
      return orderedPressure(deps, operands, constraint.occurrence, origin, input, candidate => complete(candidate, null));
    },
  };
}
