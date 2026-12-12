import type { CallerRefusal, DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork } from "../../dataflow/index.js";
import type { UnitRef } from "../../diag/contract.js";
import { requirePresent, resourceLimitDiagnostic, throwInvariant } from "../../diag/index.js";
import type { AppliedSubject, AppliedSummary, BoundInitializationRow, CaptureBinding, CapturedValue, CaptureLocation, EscapeTarget, MirPoint, Producer, RelationalArena, Summary, SummaryApplicationInput, SummaryKey, ValueEntryBinding } from "../../ir-facts/contract.js";
import { admitArtifactIdentity, admitSummaryIdentity, applySummary, bindInitialization, summaryKey } from "../../ir-facts/index.js";
import type { MirBody, MirClosureCapture, MirOperand, MirTerminator } from "../../ir-mir/contract.js";
import { mirDispatchRoleOf } from "../../ir-mir/index.js";
import type { LocalId, NodeId, NodeRef, OriginsId, PlaceId, ProjectionPathId, TyId, ValueContextId } from "../../ids/contract.js";
import { valueContextId } from "../../ids/index.js";
import type { BodyInstance, HandleActivation, Signature } from "../../ir-types/contract.js";
import type { TirApplication, TirIndirectCallee, TirSyntaxOccurrence } from "../../ir-tir/contract.js";
import { classConstructionOf } from "../../ir-tir/index.js";
import { bindingVectorKey, nativeSignatureAbiFlow } from "../../ir-types/index.js";
import type { BodyRoundDeps, BodyRoundInput, RoundCallRead, RoundLeast } from "./contract.js";
import { hasValueOrigins, valueKind } from "./values.js";
import { callWrites, primitiveExitLocals } from "./writes.js";
import type { StaticCalleeCells } from "./static-calls.js";
import type { DriveHoldings, ReturnedInput } from "./drive-holdings.js";
import type { CreatedCompletion, CreatedCompletionSource, CreatedReturn, ReadImmutableCompletion, ReceiveHandles, ReceivedHandle, ReceivedHandles } from "./created-results.js";
import { admitCreatedCompletion, calleeValueRole, receivedSubject } from "./created-results.js";
import { selectedCallDecision, selectedSourceApplication } from "./source.js";
import { callbackOutcomes } from "./open-calls.js";
import type { CallbackOutcomes } from "./open-calls.js";

export type CallCaptureTransport =
  | { readonly kind: "value"; readonly place: PlaceId }
  | { readonly kind: "location"; readonly place: PlaceId; readonly binding: CaptureLocation }
  | { readonly kind: "held"; readonly place: null; readonly binding: CapturedValue };

type Call = Extract<MirTerminator, { readonly kind: "call" }>;
export type IncomingValue = Extract<Producer, { readonly kind: "parameter" | "capture" | "receiver" }>;
export type RetainedFieldTarget = Extract<EscapeTarget, { readonly kind: "parameter" | "receiver" | "capture" }>
  & { readonly path: ProjectionPathId };
export interface AppliedFieldRetention {
  readonly target: RetainedFieldTarget;
  readonly root: OriginsId;
  readonly value: AppliedSubject;
}
export type ReadAppliedValue<State> = (state: State, call: Call, summary: Summary, producer: IncomingValue,
  path: ProjectionPathId, actual: OriginsId, place: PlaceId | null) => OriginsId | DataflowStop;

export type ResolveIncoming = (actual: OriginsId | DataflowStop, place: PlaceId | null) => OriginsId | DataflowStop;
type HeldArgument = { readonly kind: "omitted" } | { readonly kind: "provided"; readonly origins: OriginsId; readonly place: PlaceId | null };

export function bindIncomingValue<State>(deps: BodyRoundDeps, project: ReadAppliedValue<State>, state: State, call: Call, summary: Summary, producer: Producer | undefined,
  captures: readonly CallCaptureTransport[], readCapture: (place: PlaceId) => OriginsId | DataflowStop,
  readParameter: (index: number, resolve: ResolveIncoming) => OriginsId | DataflowStop,
  receiver: OriginsId | null, receiverPlace: PlaceId | null, statics: StaticCalleeCells | null, cells: readonly number[],
  origins: readonly OriginsId[]): OriginsId | DataflowStop {
  if (producer?.kind === "cell-content" && producer.phase === "entry" && producer.path === null)
    return incomingStaticValue(deps, call, summary, producer.cell, statics, cells, origins);
  if (producer?.kind !== "capture" && producer?.kind !== "parameter" && producer?.kind !== "receiver")
    return frontier(call, "A selected callee entry value requires its actual argument or capture transport.");
  const resolve: ResolveIncoming = (actual, place) => typeof actual !== "number" || producer.path === null
    ? actual : project(state, call, summary, producer, producer.path, actual, place);
  if (producer.kind === "capture" && (call.callee.kind === "body" || call.callee.kind === "indirect")) {
    const capture = captures[producer.index];
    if (capture === undefined) return frontier(call, "An incoming capture value requires its actual prepared capture transport.");
    const place = capture.place;
    if (capture.kind === "held" && call.callee.kind === "indirect" && producer.path === null) return capture.binding.origins;
    if (place === null || call.callee.kind !== "body" && capture.kind !== "location") return frontier(call, "An incoming capture requires its actual call role.");
    return resolve(readCapture(place), place);
  }
  if (producer.kind === "parameter" && call.callee.kind !== "body")
    return readParameter(producer.index, resolve);
  if (producer.kind === "receiver" && (hasPhysicalReceiver(call) || call.callee.kind === "indirect" && receiver !== null))
    return resolve(receiver ?? frontier(call, "An incoming receiver requires the actual construction reference."), receiverPlace);
  return frontier(call, "A selected callee entry value requires its actual argument or capture transport.");
}

function incomingStaticValue(deps: BodyRoundDeps, call: Call, summary: Summary, source: number, statics: StaticCalleeCells | null,
  cells: readonly number[], origins: readonly OriginsId[]): OriginsId | DataflowStop {
  const work = chargeWork(deps.account, 4);
  if (work !== null) return work;
  const declared = summary.arena.cells[source];
  const mapped = declared?.id === source && declared.role.kind === "static" ? statics?.(summary, source) : undefined;
  const caller = mapped === undefined ? undefined : cells[mapped];
  const actual = caller === undefined ? undefined : origins[caller];
  return actual ?? frontier(call, "An incoming static value requires the actual caller's contents of the qualified cell.");
}

export interface CallError {
  readonly kind: "error";
  readonly key: string;
  readonly grounds: readonly [UnitRef, ...UnitRef[]];
  readonly provided: number;
}

export interface ValueCall {
  readonly kind: "value-call";
  readonly operand: MirOperand;
  readonly signature: Signature;
  readonly provided: number;
}

interface PropertyCall {
  readonly kind: "property-call";
  readonly operand: MirOperand;
  readonly receiverNode: NodeId;
  readonly result: TyId | null;
}

export interface HandleFormation {
  readonly kind: "handle-formation";
  readonly activation: HandleActivation;
  readonly computation: Summary | RoundLeast;
  readonly execution: Extract<SummaryKey, { readonly kind: "body" }>["execution"];
  readonly call: Call;
}

export type SelectedCall = Summary | CallError | RoundLeast | ValueCall | PropertyCall | HandleFormation;
export type ReadCallSource = (at: NodeRef) => TirSyntaxOccurrence | undefined;
export type NativeContentWrite = "native-aggregate-write" | "native-reference-write";
export type ObserveCallOutput = (place: PlaceId, effect: "initialize-on-return" | NativeContentWrite) => DataflowStop | null;

function isAdmittedLeast(selected: Summary | RoundLeast, least: RoundLeast | null): selected is RoundLeast {
  return selected === least;
}

function frontier(operation: MirTerminator, message: string): never {
  return throwInvariant({ owner: "analyses/body", query: null, origin: operation.origin, message });
}

export function isCallError(value: SelectedCall): value is CallError {
  return "kind" in value && value.kind === "error";
}

export function isLeastCall(value: SelectedCall): value is RoundLeast {
  return "kind" in value && value.kind === "least";
}

export function isOpenCall(value: SelectedCall): value is ValueCall | PropertyCall {
  return "kind" in value && (value.kind === "value-call" || value.kind === "property-call");
}

export function isHandleFormation(value: SelectedCall): value is HandleFormation {
  return "kind" in value && value.kind === "handle-formation";
}

function callInstance(operation: Extract<MirTerminator, { readonly kind: "call" }>): BodyInstance {
  if (operation.callee.kind === "body") {
    return operation.callee.instance;
  } else if (operation.callee.kind === "construction") {
    return operation.callee.execution.instance;
  } else if (operation.callee.kind === "direct" && operation.callee.resolution.activation !== null) return operation.callee.resolution.activation;
  return frontier(operation, "BodyAnalysis requires the actual selected argument, receiver and capture transport for this call.");
}

export function scalarArgument(deps: BodyRoundDeps, operation: Extract<MirTerminator, { readonly kind: "call" }>,
  index: number): DataflowResult<MirOperand> {
  const operand = callArgumentInput(deps, operation, index);
  if (operand === null) return frontier(operation, "A write-only native argument does not supply an input operand.");
  return operand.kind === "place" || operand.kind === "constant" ? { kind: "complete", value: operand } : operand;
}

export function callArgumentInput(deps: BodyRoundDeps, operation: Call, index: number): MirOperand | DataflowStop | null {
  const read = chargeWork(deps.account, 1);
  if (read !== null) return read;
  const operand = admittedArgumentInput(deps, operation.arguments[index]);
  return operand === undefined
    ? frontier(operation, "BodyAnalysis requires the actual selected argument, receiver and capture transport for this call.") : operand;
}

function admittedArgumentInput(deps: BodyRoundDeps, argument: Call["arguments"][number] | undefined): MirOperand | DataflowStop | null | undefined {
  if (argument?.kind === "place") {
    if (argument.passing === "byref-writeonly-must-init") return null;
    if (argument.passing === "byref-readonly" || argument.passing === "byref-readwrite")
      return chargeResultEntries(deps.account, 1) ?? { kind: "place", place: argument.place };
  }
  return argument?.kind === "value" && argument.passing === "by-value" ? argument.operand : undefined;
}

export function capturedFieldInput(deps: BodyRoundDeps, operation: Call, index: number): DataflowResult<MirClosureCapture> {
  const read = chargeWork(deps.account, 3);
  if (read !== null) return read;
  const capture = operation.callee.kind === "body" ? operation.callee.captures[index] : undefined;
  if (capture?.capture !== "captured-value" && capture?.capture !== "captured-location")
    return frontier(operation, "A captured field input requires its actual lexical transport.");
  return { kind: "complete", value: capture };
}

export function callReceiverOrigins(deps: BodyRoundDeps, operation: Call,
  readValue: (operand: MirOperand) => OriginsId | DataflowStop): OriginsId | DataflowStop | null {
  if (!hasPhysicalReceiver(operation)) return null;
  const read = chargeWork(deps.account, 1);
  if (read !== null) return read;
  const receiver = operation.receiver;
  if (receiver?.kind !== "place")
    return frontier(operation, "A receiver call requires its actual physical receiver place.");
  return readValue(receiver);
}

export function hasPhysicalReceiver(operation: Call): boolean {
  return operation.callee.kind === "construction" || operation.callee.kind === "virtual" || operation.callee.kind === "iterator"
    || (operation.callee.kind === "direct" || operation.callee.kind === "body" || operation.callee.kind === "accessor"
      || operation.callee.kind === "structural-property") && operation.receiver !== null;
}

type JoinOrigins = (left: OriginsId, right: OriginsId) => OriginsId | DataflowStop;

export function selectedReceiverOrigins(deps: BodyRoundDeps, operation: Call, summary: Summary, arena: RelationalArena,
  readValue: (operand: MirOperand) => OriginsId | DataflowStop, join: JoinOrigins): OriginsId | DataflowStop | null {
  if (operation.callee.kind !== "indirect") return callReceiverOrigins(deps, operation, readValue);
  const read = chargeWork(deps.account, 2);
  if (read !== null) return read;
  if (summary.arena.contexts[0]?.receiver == null) return null;
  const operand = readValue(operation.callee.operand);
  if (typeof operand !== "number") return operand;
  const value = arena.origins[operand];
  if (value?.kind !== "complete" || value.includesAbsence || value.producers.length === 0)
    return frontier(operation, "A reached bound callable needs its actual present callable operand.");
  let result: OriginsId | null = null;
  for (const id of value.producers) {
    const paid = chargeWork(deps.account, 3);
    if (paid !== null) return paid;
    const bound = arena.boundProducers[id];
    const source = bound === undefined ? undefined : arena.producers[bound.producer];
    if (source === undefined || !("callableReceiver" in source))
      return frontier(operation, "A reached bound callable needs its saved receiver from the actual callable operand.");
    const selected: OriginsId | DataflowStop = result === null ? source.callableReceiver : join(result, source.callableReceiver);
    if (typeof selected !== "number") return selected;
    result = selected;
  }
  return result;
}

function checkFixedCallTransport(deps: BodyRoundDeps, operation: Call, ordinary: TirIndirectCallee["decision"],
  signature: Signature, provided: number, source: ReadCallSource): DataflowStop | null {
  let authored = -1;
  let component: number | null = null;
  let application: TirApplication | null = null;
  for (let index = 0; index < provided; index += 1) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    const mapping = ordinary.parameters[index];
    const formal = signature.parameters[index];
    if (mapping?.kind !== "argument" && mapping?.kind !== "returned-location" && mapping?.kind !== "reference-argument"
      && mapping?.kind !== "converted-argument" && mapping?.kind !== "sum-argument"
      || mapping.parameter !== index || formal?.passing !== mapping.passing
      || !Number.isSafeInteger(mapping.argument) || Object.is(mapping.argument, -0) || mapping.argument < 0
      || (mapping.argument === authored
        ? component === null || mapping.component !== component + 1
        : mapping.argument < authored || mapping.component !== null && !Object.is(mapping.component, 0)))
      return frontier(operation, "BodyAnalysis requires the actual fixed by-value mapping for each selected argument.");
    if (mapping.passing !== "by-value" && (mapping.kind !== "argument" && mapping.kind !== "returned-location"
      || mapping.component !== null || formal.kind !== "required"))
      return frontier(operation, "A fixed by-reference mapping requires its actual required formal and authored location.");
    if (mapping.argument !== index || mapping.component !== null) {
      const use = chargeWork(deps.account, application === null ? 2 : 1);
      if (use !== null) return use;
      application ??= selectedSourceApplication(source(operation.tir));
      const stopped = accountFailure(deps.account);
      if (stopped !== null) return stopped;
      const selected = application?.callee.decision.parameters[index];
      if (selected?.kind !== mapping.kind || selected.parameter !== index || selected.argument !== mapping.argument
        || selected.component !== mapping.component || selected.passing !== mapping.passing)
        return frontier(operation, "BodyAnalysis requires the actual fixed by-value mapping for each selected argument.");
    }
    authored = mapping.argument;
    component = mapping.component;
  }
  return null;
}

export function callSummary(deps: BodyRoundDeps, body: MirBody,
  operation: Extract<MirTerminator, { readonly kind: "call" }>, source: ReadCallSource, observeOutput: ObserveCallOutput,
  answers?: Map<string, RoundCallRead>): DataflowResult<SelectedCall> {
  const prior = accountFailure(deps.account);
  if (prior !== null) return prior;
  const admission = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 3);
  if (admission !== null) return admission;
  const callee = operation.callee;
  if (callee.kind === "structural-property") {
    const paid = chargeWork(deps.account, 5) ?? chargeResultEntries(deps.account, 1);
    if (paid !== null) return paid;
    const node = source(operation.tir);
    const stopped = accountFailure(deps.account);
    if (stopped !== null) return stopped;
    if ((node?.kind !== "PropertyAccessExpression" && node?.kind !== "ElementAccessExpression"
      && !((node?.kind === "SpreadAssignment" || node?.kind === "BindingElement" && node.tsonic.role === "field-binding") && callee.role === "getter"))
      || operation.receiver === null || operation.step !== null || operation.arguments.length !== (callee.role === "getter" ? 0 : 1))
      return frontier(operation, "A structural property invocation needs its original receiver and property operands.");
    const result = operation.destination === null ? null : body.places[operation.destination]?.storage;
    if (result === undefined || callee.role === "setter" && result !== null)
      return frontier(operation, "A property result requires the actual getter destination storage.");
    return { kind: "complete", value: { kind: "property-call", operand: operation.receiver, receiverNode: node.kind === "BindingElement" ? node.id : node.expression.id,
      result } };
  }
  const receiverRole = mirDispatchRoleOf(callee);
  const role = callee.kind === "indirect" ? "code" : receiverRole;
  const dispatch = role === null ? null : deps.dispatchAt(operation.tir, role);
  if (dispatch !== null && dispatch.kind !== "complete") return dispatch;
  const virtual = dispatch?.value ?? null;
  const reached = virtual?.target;
  if (receiverRole !== null && virtual === null || reached?.kind === "declared"
    && callee.kind !== "iterator" && callee.kind !== "virtual" && callee.kind !== "accessor")
    return frontier(operation, "BodyAnalysis requires the actual applied implementation and receiver effects of the selected dispatch.");
  const declaredEndpoint = callee.kind === "direct" && callee.resolution.activation === null
    && callee.resolution.decision.activation === null ? callee.resolution.decision.api
    : callee.kind === "accessor" && (callee.endpoint.role === "api-signature" || reached?.kind === "declared") ? callee.endpoint
    : callee.kind === "virtual" && reached?.kind === "declared" ? callee.slot.decision.api : null;
  const instance = declaredEndpoint === null && callee.kind !== "indirect" && reached?.kind !== "declared"
    ? reached?.execution.instance ?? callInstance(operation) : null;
  let declared: ReturnType<BodyRoundDeps["declaredAt"]> = null;
  if (declaredEndpoint !== null) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    declared = reached?.kind === "declared" ? reached : deps.declaredAt(operation.tir, callee.kind === "accessor" ? callee.role : "call");
    const stopped = accountFailure(deps.account);
    if (stopped !== null) return stopped;
    if (declared === null || declaredEndpoint.role !== "api-signature"
      && !(reached?.kind === "declared" && declaredEndpoint.role === "api-body" && declaredEndpoint.body !== null)
      || declared.execution.request.endpoint !== declaredEndpoint.role
      || declared.execution.request.definition !== declaredEndpoint.declaration)
      return frontier(operation, "BodyAnalysis requires the actual selected argument, receiver and capture transport for this call.");
    if (callee.kind === "direct" && operation.receiver !== null) {
      const paid = chargeWork(deps.account, 4);
      if (paid !== null) return paid;
      const applied = selectedSourceApplication(source(operation.tir));
      const stopped = accountFailure(deps.account);
      if (stopped !== null) return stopped;
      const bindings = declared.execution.request.bindings;
      const self = bindings.kind === "instantiated" ? bindings.bindings.selfBindings[0] : undefined;
      if (applied === null || "kind" in applied || applied.receiver === null || !("kind" in applied.receiver)
        || self?.kind !== "bound" || self.type !== applied.receiver.carrier
        || applied.callee.decision.api.declaration !== declaredEndpoint.declaration
        || applied.callee.decision.completion.signature !== callee.resolution.decision.completion.signature)
        return frontier(operation, "A declared receiver call must retain its actual bound method and selected receiver.");
      if (applied.receiver.kind === "bound-place") {
        if (operation.receiver.kind !== "place") return frontier(operation, "An in-place receiver requires its actual selected place.");
        const tracked = observeOutput(operation.receiver.place, "native-aggregate-write");
        if (tracked !== null) return tracked;
      }
    }
  }
  if (operation.callee.kind === "body") for (let index = 0; index < operation.callee.captures.length; index += 1) {
    const work = chargeWork(deps.account, 1);
    if (work !== null) return work;
    const capture = operation.callee.captures[index];
    if (capture?.capture !== "captured-location" && capture?.capture !== "captured-value")
      return frontier(operation, "BodyAnalysis requires the actual selected argument, receiver and capture transport for this call.");
  }
  const receiver = operation.receiver;
  if (callee.kind === "body" ? operation.arguments.length !== 0 || receiver !== null && receiver.kind !== "place"
    : hasPhysicalReceiver(operation) ? receiver?.kind !== "place" : receiver !== null)
    return frontier(operation, "BodyAnalysis requires the actual selected argument, receiver and capture transport for this call.");
  let construction = null;
  if (callee.kind === "construction") {
    const read = chargeWork(deps.account, 3);
    if (read !== null) return read;
    const plan = classConstructionOf(source(operation.tir));
    const target = plan?.decision.target;
    const step = plan?.steps[callee.placement];
    if (step === undefined || step.kind === "invoke-constructor" && target?.kind !== "declared")
      return frontier(operation, "A construction call retains its actual placed constructor and physical receiver.");
    if (step.kind === "initialize-field") {
      if (operation.arguments.length !== 0 || operation.destination === null || callee.execution.provided !== 0)
        return frontier(operation, "A field initializer retains its actual zero-argument entry and projected destination.");
    } else if (target?.kind === "declared") construction = target;
  }
  const ordinary = selectedCallDecision(callee);
  const parameters = construction?.parameters ?? ordinary?.parameters;
  const selectedSignature = construction?.signature ?? ordinary?.completion.signature;
  let provided = 0;
  let signature: Signature | null = null;
  if (callee.kind === "iterator") {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    signature = deps.signatureOf(callee.selection.signature);
    const stopped = accountFailure(deps.account);
    if (stopped !== null) return stopped;
    if (signature.id !== callee.selection.signature || signature.parameters.length !== operation.arguments.length)
      return frontier(operation, "An iterator requires the original applied zero-operand signature.");
  }
  if (operation.callee.kind !== "body") for (let index = 0; index < operation.arguments.length; index += 1) {
    const work = chargeWork(deps.account, 1);
    if (work !== null) return work;
    const argument = operation.arguments[index];
    if (callee.kind === "iterator") {
      const formal = signature?.parameters[index];
      if (formal?.kind === "rest" ? index + 1 !== operation.arguments.length || argument?.kind !== "value"
        || argument.passing !== "by-value" || argument.operand.kind !== "place" : !formal?.acceptsOmission || argument?.kind !== "omitted")
        return frontier(operation, "An iterator call uses its original omitted fixed formals and its own empty rest.");
      continue;
    }
    const selected = parameters?.[index];
    if (selected?.kind === "array-rest") {
      if (selected.parameter !== index || index !== operation.arguments.length - 1 || argument?.kind !== "value"
        || argument.operand.kind !== "place" || argument.passing !== "by-value")
        return frontier(operation, "The rest formal requires its actual staged array ABI operand.");
      continue;
    }
    if (argument?.kind === "omitted") {
      const mapping = selected;
      if (selectedSignature === undefined || mapping?.parameter !== index
        || mapping.kind !== "default" && mapping.kind !== "omitted" && mapping.kind !== "native-default")
        return frontier(operation, "BodyAnalysis requires the actual selected argument omission and default mapping.");
      if (signature === null) {
        const signatureRead = chargeWork(deps.account, 1);
        if (signatureRead !== null) return signatureRead;
        signature = deps.signatureOf(selectedSignature);
        const stopped = accountFailure(deps.account);
        if (stopped !== null) return stopped;
      }
      const formalRead = chargeWork(deps.account, 1);
      if (formalRead !== null) return formalRead;
      const formal = signature.parameters[index];
      if (mapping.kind === "omitted" || mapping.kind === "native-default") {
        if (formal?.kind !== "optional" || !formal.acceptsOmission || formal.passing !== "by-value"
          || formal.initializer !== null || mapping.type !== formal.type || mapping.kind === "native-default" && declared === null)
          return frontier(operation, "BodyAnalysis requires the actual absence omission of a selected formal without an initializer.");
      } else if (formal?.kind !== "default" || !formal.acceptsOmission || formal.passing !== "by-value"
          || formal.initializer !== mapping.initializer)
        return frontier(operation, "BodyAnalysis requires the actual default of each omitted fixed formal.");
      continue;
    }
    if (index !== provided || argument === undefined)
      return frontier(operation, "BodyAnalysis requires the actual selected argument, receiver and capture transport for this call.");
    if (argument.kind === "place") {
      const admitted = chargeWork(deps.account, 3);
      if (admitted !== null) return admitted;
      const place = body.places[argument.place];
      if (callee.kind !== "direct" || declared === null || selected?.kind !== "argument" && selected?.kind !== "returned-location"
        || selected.component !== null
        || selected.parameter !== index || selected.passing !== argument.passing
        || place?.base.kind !== "local" && place?.base.kind !== "static"
        || argument.passing !== "byref-readonly" && argument.passing !== "byref-readwrite" && argument.passing !== "byref-writeonly-must-init")
        return frontier(operation, "BodyAnalysis requires the actual selected by-reference transport for this call.");
      if (selected.kind === "returned-location") {
        const paid = chargeWork(deps.account, 2);
        if (paid !== null) return paid;
        const local = place.base.kind === "local" ? body.locals[place.base.local] : undefined;
        if (local?.role.kind !== "returned-location" || local.mode !== selected.location)
          return frontier(operation, "A native by-reference argument must retain its actual returned location.");
      }
      let kind = valueKind(deps, place.storage);
      const stopped = accountFailure(deps.account);
      if (stopped !== null) return stopped;
      if (kind === null) {
        const holding = deps.sourceNominalHoldingOf(deps.account, place.storage);
        if (holding.kind !== "complete") return holding;
        kind = holding.value;
      }
      const reference = kind === "reference" || kind === "reference-optional" || kind === "array-reference" || kind === "callable";
      if (kind !== "primitive" && kind !== "native-aggregate" && !reference)
        return frontier(operation, "A native by-reference call requires its actual selected storage carrier.");
      if (place.base.kind === "local" && (kind === "native-aggregate" || reference) && argument.passing !== "byref-readonly") {
        const tracked = observeOutput(argument.place, reference ? "native-reference-write" : "native-aggregate-write");
        if (tracked !== null) return tracked;
      }
      if (argument.passing === "byref-writeonly-must-init") {
        const retained = observeOutput(argument.place, "initialize-on-return");
        if (retained !== null) return retained;
      }
    } else if (argument.passing !== "by-value") {
      return frontier(operation, "BodyAnalysis requires the actual selected argument, receiver and capture transport for this call.");
    }
    provided += 1;
  }
  if (callee.kind === "construction" && callee.execution.provided !== provided)
    return frontier(operation, "A construction call retains the actual constructor entry and provided count.");
  if (reached !== undefined && reached.execution.provided !== provided)
    return frontier(operation, "A virtual call retains the actual reached implementation entry and provided count.");
  if (callee.kind === "accessor" && provided !== (callee.role === "getter" ? 0 : 1))
    return frontier(operation, "An accessor retains its actual role and provided value count.");
  if (callee.kind === "iterator" && (provided !== 0 || reached?.kind === "declared"
    && reached.execution.request.definition !== callee.selection.endpoint.declaration))
    return frontier(operation, "An iterator retains its actual selected method and zero authored arguments.");
  if (callee.kind === "indirect") {
    const operand = ordinary === null ? undefined : callee.operand;
    if (ordinary === null || operand === undefined)
      return frontier(operation, "BodyAnalysis requires the actual selected argument, receiver and capture transport for this call.");
    const decision = ordinary;
    if (signature === null) {
      const read = chargeWork(deps.account, 1);
      if (read !== null) return read;
      signature = deps.signatureOf(decision.completion.signature);
      const stopped = accountFailure(deps.account);
      if (stopped !== null) return stopped;
    }
    if (signature.id !== decision.completion.signature || signature.kind !== "call" || signature.receiver !== null
      || signature.parameters.length !== operation.arguments.length || decision.parameters.length !== operation.arguments.length
      || decision.result !== signature.result || operation.step !== null
      || operation.destination !== null && body.places[operation.destination]?.storage !== signature.result)
      return frontier(operation, "A callable-value invocation retains its selected signature and actual destination.");
    const invalid = checkFixedCallTransport(deps, operation, decision, signature, provided, source);
    if (invalid !== null) return invalid;
    if (virtual === null) return { kind: "complete", value: { kind: "value-call", operand, signature, provided } };
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    const target = deps.signatureOf(virtual.signature);
    const stopped = accountFailure(deps.account);
    if (stopped !== null) return stopped;
    const compatible = nativeSignatureAbiFlow(deps.types, target, signature, amount => chargeWork(deps.account, amount));
    if (typeof compatible !== "boolean") return compatible;
    if (!compatible)
      return frontier(operation, "A reached native code call requires its actual fixed physical signature.");
    signature = target;
  }
  let key: SummaryKey;
  if (declared !== null) key = declared;
  else if (reached !== undefined) key = reached;
  else if (callee.kind === "construction") {
    const placed = deps.entryPlacementAt(operation.tir, callee.execution);
    if (placed.kind !== "complete") return placed;
    key = { kind: "body", execution: placed.value ?? callee.execution };
  }
  else if (instance !== null) {
    const entry = { instance, provided };
    const placement = callee.kind === "direct" ? deps.entryPlacementAt(operation.tir, entry) : null;
    if (placement !== null && placement.kind !== "complete") return placement;
    key = { kind: "body", execution: placement?.value ?? entry };
  }
  else return frontier(operation, "A body call retains its actual selected instance.");
  const identity = admitSummaryIdentity(key, deps.account);
  if (identity !== null) return identity;
  if (declaredEndpoint !== null && key.kind === "declared") {
    const { request } = key.execution;
    if (key.execution.provided !== provided || request.bindings.kind !== "instantiated")
      return frontier(operation, "A declared call retains its actual selected binding environment and provided entry.");
    const bindings = callee.kind === "accessor" ? callee.application.bindings
      : callee.kind === "direct" ? callee.resolution.decision.implementationBindings
      : callee.kind === "virtual" ? callee.slot.decision.implementationBindings : null;
    if (bindings === null) return frontier(operation, "A declared call retains an actual direct or accessor application.");
    if (bindings !== request.bindings.bindings) {
      const read = admitArtifactIdentity({ kind: "instantiated", bindings }, deps.account);
      if (read !== null) return read;
      if (bindingVectorKey(bindings) !== bindingVectorKey(request.bindings.bindings))
        return frontier(operation, "A declared call retains its actual selected binding environment and provided entry.");
    }
  }
  const requested = summaryKey(key);
  const read = chargeWork(deps.account, 1);
  if (read !== null) return read;
  let answer = answers?.get(requested);
  if (answer === undefined) {
    const retain = chargeResultEntries(deps.account, answers === undefined ? 0 : 1);
    if (retain !== null) return retain;
    answer = deps.summaryOf(key, requested);
    const stopped = accountFailure(deps.account);
    if (stopped !== null) return stopped;
    answers?.set(requested, answer);
  }
  let admittedRead: Summary | RoundLeast;
  let leastRead: RoundLeast | null = null;
  if ("kind" in answer) {
    switch (answer.kind) {
      case "prior-error":
        return { kind: "complete", value: { kind: "error", key: requested, grounds: answer.grounds, provided } };
      case "prior-summary":
        admittedRead = answer.summary;
        break;
      case "least":
        admittedRead = answer;
        leastRead = answer;
        break;
    }
  } else {
    if ("kind" in answer.value) {
      const growth = chargeResultEntries(deps.account, 1);
      return growth ?? { kind: "complete", value: { kind: "error", key: requested, grounds: [answer.unit], provided } };
    }
    admittedRead = answer.value;
  }
  const selected = admittedRead;
  const least = isAdmittedLeast(selected, leastRead);
  const offered: SummaryKey = least ? { kind: "body", execution: selected.execution } : selected.key;
  const returned = admitSummaryIdentity(offered, deps.account);
  if (returned !== null) return returned;
  if (summaryKey(offered) !== requested)
    return frontier(operation, "A call reads the Summary of its exact complete selected execution and provided count.");
  if (least && (selected.entry.provided !== provided || operation.step !== null))
    return frontier(operation, "A private least relation requires the actual selected ordinary entry and provided count.");
  const signatureId = selected.signature;
  if (signature === null || signature.id !== signatureId) {
    const signatureRead = chargeWork(deps.account, 1);
    if (signatureRead !== null) return signatureRead;
    signature = deps.signatureOf(signatureId);
    const signatureStop = accountFailure(deps.account);
    if (signatureStop !== null) return signatureStop;
  }
  if (signature.receiver !== null || signature.parameters.length !== operation.arguments.length)
    return frontier(operation, "BodyAnalysis requires the actual selected argument mapping of this callee signature.");
  const physical = callee.kind === "direct" ? callee.resolution.forwarding?.physical : undefined;
  if ((callee.kind === "direct" || callee.kind === "virtual") && ordinary !== null && (ordinary.parameters.length !== operation.arguments.length
    || (virtual?.signature ?? ordinary.completion.signature) !== signatureId || (physical ?? ordinary.result) !== signature.result))
    return frontier(operation, "A direct call retains its actual selected completion and result association.");
  if (construction !== null && (construction.signature !== signatureId || construction.parameters.length !== operation.arguments.length))
    return frontier(operation, "A construction call retains its actual selected constructor signature.");
  if (callee.kind === "accessor" && (virtual?.signature ?? callee.application.signature) !== signatureId)
    return frontier(operation, "An accessor retains the signature of its actual reached implementation.");
  if (callee.kind === "indirect" && virtual?.signature !== signatureId)
    return frontier(operation, "A reached native code call retains the Summary of its actual implementation.");
  if ((callee.kind === "direct" || callee.kind === "virtual") && ordinary !== null) {
    const invalid = checkFixedCallTransport(deps, operation, ordinary, signature, provided, source);
    if (invalid !== null) return invalid;
  }
  const activation = callee.kind === "direct" ? callee.resolution.decision.activation : null;
  if (callee.kind === "direct" && activation !== null) {
    const read = chargeWork(deps.account, 3);
    if (read !== null) return read;
    const site = source(operation.tir);
    const stopped = accountFailure(deps.account);
    if (stopped !== null) return stopped;
    if (key.kind !== "body" || selectedSourceApplication(site)?.callee !== callee.resolution || operation.step !== null
      || operation.destination !== null && body.places[operation.destination]?.storage !== signature.result)
      return frontier(operation, "A created handle requires its selected source application and immediate result storage.");
    const proved = deps.sourceCallResultOf(deps.account, callee.resolution);
    if (proved.kind !== "complete") return proved;
    if (proved.value !== "handle") return frontier(operation, "A created handle requires its actual suspended execution and activation policy.");
    const retained = chargeResultEntries(deps.account, 1);
    return retained ?? { kind: "complete", value: { kind: "handle-formation", activation, computation: selected, execution: key.execution, call: operation } };
  }
  if (least) return { kind: "complete", value: selected };
  if (callee.kind !== "indirect" && operation.destination !== null && body.places[operation.destination]?.storage !== signature.result)
    return frontier(operation, "A placed initializer retains its actual selected destination storage and result type.");
  if (selected.suspends && !(callee.kind === "body" && callee.completion === "join"))
    return frontier(operation, "BodyAnalysis requires the actual suspension transport of this selected callee.");
  if (selected.unwinds && operation.unwind.kind !== "escape" && operation.unwind.kind !== "handler" && operation.unwind.kind !== "carry")
    return frontier(operation, "BodyAnalysis requires the actual selected callee failure continuation and its handled state transport.");
  return { kind: "complete", value: selected };
}

function callRelationRefusal(deps: BodyRoundDeps, operation: MirTerminator,
  limit: "maximumOriginAlternatives" | "maximumConditionAlternatives"): CallerRefusal {
  return { kind: "refused", diagnostics: [
    resourceLimitDiagnostic({ owner: "analyses/body", limit: `analysis.${limit}`, maximum: deps.limits[limit],
      site: { kind: "source", origin: operation.origin }, unit: { request: deps.unit, position: { kind: "result" } } }),
  ] };
}

export function bindCallInitialization(deps: BodyRoundDeps, operation: Extract<MirTerminator, { readonly kind: "call" }>,
  summary: Summary, caller: RelationalArena, bindings: SummaryApplicationInput["cells"]):
  DataflowResult<readonly BoundInitializationRow[]> {
  const setup = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 12);
  if (setup !== null) return setup;
  const table = summary.initialization;
  const formals = table.cells;
  const cells = [];
  for (let index = 0; index < formals.length; index += 1) {
    const read = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 1);
    if (read !== null) return read;
    const cell = formals[index];
    const binding = cell === undefined ? undefined : bindings[cell];
    if (binding?.kind !== "cell") return frontier(operation, "A callee initialization formal retains its actual caller cell binding.");
    cells.push(binding);
  }
  return bindInitialization({ application: { owner: { kind: "summary", key: summary.key }, arena: summary.arena,
    table, binding: { cells, events: [] } }, caller, events: [] },
  { account: deps.account, maximumConditionAlternatives: deps.limits.maximumConditionAlternatives,
    refusal: callRelationRefusal(deps, operation, "maximumConditionAlternatives"), eventCount: 0 });
}

export function applyScalarCall(deps: BodyRoundDeps, input: BodyRoundInput,
  operation: Extract<MirTerminator, { readonly kind: "call" }>, point: MirPoint,
  summary: Summary, arena: RelationalArena, context: ValueContextId,
  entries: readonly ValueEntryBinding[], cells: SummaryApplicationInput["cells"],
  onProjectionEffect: (access: "read" | "write", subject: AppliedSummary["parameters"][number] | AppliedSummary["captures"][number]) => DataflowStop | null,
  createdReturn: CreatedReturn | null, createdUnwind: CreatedCompletion<"unwind"> | null,
  immutable: ReadImmutableCompletion, received: ReceivedHandles | null,
  onFieldRetention: ((target: RetainedFieldTarget, root: OriginsId, retained: AppliedSubject, application: AppliedSummary) => DataflowStop | null) | null): DataflowResult<AppliedSummary> & { readonly outcomes?: CallbackOutcomes } {
  const admission = chargeWork(deps.account, 2) ?? chargeResultEntries(deps.account, 24);
  if (admission !== null) return admission;
  if (summary.arena.cells.length !== cells.length)
    return frontier(operation, "BodyAnalysis requires the actual caller-cell bindings of this selected callee.");
  const at = { execution: input.execution, point };
  const applied = applySummary({ summary, callee: summary.key, at, context,
    caller: arena, entries, cells, events: [], eventBindings: [] }, {
    account: deps.account, maximumOriginAlternatives: deps.limits.maximumOriginAlternatives,
    maximumConditionAlternatives: deps.limits.maximumConditionAlternatives,
    originRefusal: callRelationRefusal(deps, operation, "maximumOriginAlternatives"),
    conditionRefusal: callRelationRefusal(deps, operation, "maximumConditionAlternatives"),
  });
  if (applied.kind !== "complete") return applied;
  const value = applied.value;
  const inspection = chargeWork(deps.account, 16);
  if (inspection !== null) return inspection;
  const relayed = value.callbacks.length === 0 ? null : callbackOutcomes(deps, value);
  if (relayed !== null && relayed.kind !== "complete") return relayed;
  const outcomes = relayed?.value;
  const joined = operation.callee.kind === "body" && operation.callee.completion === "join";
  const transportsJoinedValue = (value: AppliedSummary["result"]["callee"][number]): boolean | DataflowStop => {
    if (!joined) return false;
    const read = chargeWork(deps.account, 3);
    if (read !== null) return read;
    const source = value.producer;
    const bound = summary.arena.boundProducers[source.producer];
    return value.at === at && value.context === context && source.owner.kind === "summary" && source.owner.key === summary.key
      && bound?.id === source.producer && calleeValueRole(summary, summary.arena.producers[bound.producer]) === "value";
  };
  const checkCompletion = (exit: "return" | "unwind", proof: CreatedCompletionSource<"return" | "unwind"> | null,
    origins: AppliedSummary["result"]): DataflowStop | null => {
    if (origins.callee.length === 0) return null;
    const handles = exit === "return" ? received : null;
    if (!joined && proof === null && handles === null && outcomes === undefined) {
      const selected = immutable(operation, point, summary, exit);
      if (selected.kind !== "complete") return selected;
      if (selected.value === null)
        return frontier(operation, "BodyAnalysis requires the actual Origins result and thrown-value binding of this call.");
      proof = selected.value;
    }
    for (const created of origins.callee) {
      const transported = transportsJoinedValue(created);
      if (typeof transported !== "boolean") return transported;
      if (transported) continue;
      if (outcomes !== undefined) {
        const read = chargeWork(deps.account, 1);
        if (read !== null) return read;
        if (outcomes.values.has(created)) continue;
      }
      if (handles !== null) {
        const actual = receivedSubject(deps, handles, value, created);
        if (actual !== null) {
          if ("kind" in actual) return actual;
          continue;
        }
      }
      if (proof === null) {
        const selected = immutable(operation, point, summary, exit);
        if (selected.kind !== "complete") return selected;
        if (selected.value === null) return frontier(operation, "A returned alternative retains its actual normal completion.");
        proof = selected.value;
      }
      const accepted = admitCreatedCompletion(deps, proof, exit, summary, created, at, context);
      if (typeof accepted !== "boolean") return accepted;
      if (!accepted) return frontier(operation, "A created reference completion retains its actual caller application and exit.");
    }
    return null;
  };
  const completion = (operation.destination === null ? null : checkCompletion("return", createdReturn, value.result))
    ?? checkCompletion("unwind", createdUnwind, value.thrown);
  if (completion !== null) return completion;
  const effects = value.events.length + value.concurrentWrites.length;
  if (effects !== 0)
    return frontier(operation, "BodyAnalysis requires the actual caller cell, event, callback or backing producer for these applied effects.");
  for (let index = 0; index < value.completionValues.length; index += 1) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    const result = value.completionValues[index];
    if (result?.kind === "class-default") continue;
    const completed = result?.source.exit === "return" ? createdReturn : createdUnwind;
    if (result?.cell.kind !== "located" || result.cell.same === null
      || completed?.projected?.get(result.source.cell) !== result.cell.same.cell)
      return frontier(operation, "An applied completion cell requires its actual projected binding on that exit.");
  }
  const written = callWrites(deps, operation, cells, summary.writes, value.writes, summary)
    ?? callWrites(deps, operation, cells, summary.contentsOnReturn, value.contentsOnReturn, summary, "return")
    ?? callWrites(deps, operation, cells, summary.contentsOnUnwind, value.contentsOnUnwind, summary, "unwind");
  if (written !== null) return written;
  for (let index = 0; index < value.subjects.length; index += 1) {
    const work = chargeWork(deps.account, 1);
    if (work !== null) return work;
    const bound = requirePresent(summary.arena.boundProducers[index], { owner: "analyses/body", query: null, origin: operation.origin,
      message: "Canonical application retains every actual source bound subject." });
    const producer = summary.arena.producers[bound.producer];
    const role = calleeValueRole(summary, producer);
    const subject = value.subjects[index];
    if (role !== null && subject?.kind === "callee" && (role !== "open" || outcomes?.values.has(subject.value))) continue;
    if (producer?.kind === "cell-content") {
      const read = chargeWork(deps.account, 1);
      if (read !== null) return read;
      if (producer.phase === "entry" && producer.path === null && cells[producer.cell]?.kind === "cell"
        && value.subjects[index]?.kind === "caller") continue;
    }
    if (producer === undefined || producer.kind !== "parameter" && producer.kind !== "capture"
      && !(producer.kind === "receiver" && (hasPhysicalReceiver(operation) && operation.receiver !== null
        || operation.callee.kind === "indirect" && arena.contexts[context]?.receiver != null))
      || value.subjects[index]?.kind !== "caller")
      return frontier(operation, "BodyAnalysis requires the actual caller cell, event, callback or backing producer for these applied effects.");
  }
  for (const parameter of value.parameters) {
    const work = chargeWork(deps.account, 1);
    if (work !== null) return work;
    if ((parameter.source.reads.paths.length !== 0 || parameter.source.writes.paths.length !== 0) && parameter.source.slot.kind === "receiver"
      && !(hasPhysicalReceiver(operation) && operation.receiver?.kind === "place"
        || operation.callee.kind === "indirect" && arena.contexts[context]?.receiver != null))
      return frontier(operation, "An applied receiver field effect requires its actual physical caller receiver.");
    if (parameter.source.reads.paths.length !== 0) {
      const stopped = onProjectionEffect("read", parameter);
      if (stopped !== null) return stopped;
    }
    if (parameter.source.writes.paths.length !== 0) {
      const stopped = onProjectionEffect("write", parameter);
      if (stopped !== null) return stopped;
    }
  }
  for (const retained of value.retention) {
    const work = chargeWork(deps.account, 1);
    if (work !== null) return work;
    const target = retained.into;
    if (joined && target.kind === "suspension") continue;
    if ((target.kind === "receiver" || target.kind === "parameter" || target.kind === "capture") && target.path !== null) {
      const paid = chargeWork(deps.account, 2) ?? chargeResultEntries(deps.account, 1);
      if (paid !== null) return paid;
      const path = summary.arena.projections[target.path];
      if (onFieldRetention === null || path?.id !== target.path || path.projection.kind !== "field")
        return frontier(operation, "An applied field retention requires its actual selected field and caller transport.");
      const effects = target.kind === "capture" ? value.captures : value.parameters;
      let found = false;
      for (const effect of effects) {
        const inspect = chargeWork(deps.account, 2);
        if (inspect !== null) return inspect;
        const source = effect.source;
        if ("slot" in source ? source.slot.kind !== target.kind || source.slot.kind === "parameter" &&
          (target.kind !== "parameter" || source.slot.index !== target.index) : target.kind !== "capture" || source.index !== target.index) continue;
        let written = false;
        for (const field of source.writes.paths) {
          const admit = chargeWork(deps.account, 1);
          if (admit !== null) return admit;
          if (field === target.path) {
            written = true;
            break;
          }
        }
        if (!written || effect.values.length === 0)
          return frontier(operation, "An applied field retention requires the actual written path of its bound incoming root.");
        const qualified = { ...target, path: target.path };
        for (const subject of effect.values) {
          const resolve = chargeWork(deps.account, 3);
          if (resolve !== null) return resolve;
          if (subject.kind !== "caller" || subject.value.owner.kind !== "body" || subject.value.owner.execution !== input.execution
            || arena.origins[subject.value.origins]?.id !== subject.value.origins)
            return frontier(operation, "An applied field retention requires the actual qualified caller root.");
          const stopped = onFieldRetention(qualified, subject.value.origins, retained.value, value);
          if (stopped !== null) return stopped;
        }
        found = true;
        break;
      }
      if (!found) return frontier(operation, "An applied field retention requires its actual caller receiver, formal or capture.");
      continue;
    }
    if (retained.value.kind === "callee" && (retained.into.kind === "return" || retained.into.kind === "throw")) {
      const transported = transportsJoinedValue(retained.value.value);
      if (typeof transported !== "boolean") return transported;
      if (transported) continue;
      if (outcomes?.values.has(retained.value.value)) continue;
      const exit = retained.into.kind === "return" ? "return" : "unwind";
      if (exit === "return" && operation.destination === null) continue;
      if (exit === "return" && received !== null) {
        const actual = receivedSubject(deps, received, value, retained.value.value);
        if (actual !== null) {
          if ("kind" in actual) return actual;
          continue;
        }
      }
      let proof: CreatedCompletionSource<"return" | "unwind"> | null = exit === "return" ? createdReturn : createdUnwind;
      if (proof === null) {
        const selected = immutable(operation, point, summary, exit);
        if (selected.kind !== "complete") return selected;
        proof = selected.value;
      }
      const accepted = proof !== null && admitCreatedCompletion(deps, proof, exit, summary, retained.value.value, at, context);
      if (typeof accepted !== "boolean") return accepted;
      if (accepted) continue;
    }
    if (retained.into.kind === "external") continue;
    if (retained.into.kind === "capture" && retained.into.path === null) {
      const slot = chargeWork(deps.account, 2);
      if (slot !== null) return slot;
      const binding = arena.contexts[context]?.captures[retained.into.index];
      if (binding?.index === retained.into.index && "location" in binding) continue;
    }
    if (retained.into.kind !== "return" && retained.into.kind !== "throw" || retained.value.kind !== "caller")
      return frontier(operation, "BodyAnalysis requires the actual external retention transport for these applied effects.");
  }
  for (const capture of value.captures) {
    const work = chargeWork(deps.account, 1);
    if (work !== null) return work;
    if (summary.arena.boundaries.length === 0 && (capture.source.reads.kind === "open" || capture.source.writes.kind === "open"))
      return frontier(operation, "BodyAnalysis requires the actual captured subobject read/write transport for these applied effects.");
    if (capture.source.reads.paths.length !== 0) {
      const stopped = onProjectionEffect("read", capture);
      if (stopped !== null) return stopped;
    }
    if (capture.source.writes.paths.length !== 0) {
      const stopped = onProjectionEffect("write", capture);
      if (stopped !== null) return stopped;
    }
  }
  for (const row of value.initialization) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    if (row.point.kind === "field-need" || row.point.kind === "drive-field-need" ? row.cell !== null
      : row.point.kind === "need" ? row.cell?.kind !== "cell"
      : row.point.kind !== "return" && row.point.kind !== "unwind" && row.point.kind !== "completed" && row.point.kind !== "drive-cell-need"
        && !(row.point.kind === "before" && outcomes !== undefined) || row.cell !== null && row.cell.kind !== "cell")
      return frontier(operation, "BodyAnalysis requires the actual supplied cell and completion-event bindings of these initialization obligations.");
  }
  if (outcomes === undefined) return applied;
  const output = chargeResultEntries(deps.account, 1);
  return output ?? { kind: "complete", value, outcomes };
}

export type ReturnedOperand = ReturnedInput | ReceivedHandle | null;

export type CallValueEffects =
  | { readonly kind: "primitive"; readonly contents: readonly number[]; readonly unwound: readonly number[] | null }
  | { readonly kind: "applied"; readonly value: AppliedSummary; readonly received: ReceivedHandles | null;
      readonly outcomes?: CallbackOutcomes;
      readonly returnedInputs: readonly ReturnedOperand[] | null; readonly retainedFields: readonly AppliedFieldRetention[] | null };

function returnedInputPlaces(deps: BodyRoundDeps, arena: RelationalArena, applied: AppliedSummary, args: readonly HeldArgument[],
  captures: readonly CallCaptureTransport[], receiver: PlaceId | null, received: ReceivedHandles | null, heldFields: boolean): DataflowResult<readonly ReturnedOperand[] | null> {
  const account = deps.account;
  const start = chargeWork(account, 1);
  if (start !== null) return start;
  const caller = applied.result.caller;
  let hasHandle = false;
  for (let index = 0; !heldFields && index < caller.length; index++) {
    const read = chargeWork(account, 3);
    if (read !== null) return read;
    const source = caller[index];
    const bound = source === undefined ? undefined : arena.boundProducers[source.producer];
    const kind = bound === undefined ? undefined : arena.producers[bound.producer]?.kind;
    if (kind === "handle-formation" || kind === "returned-handle") {
      hasHandle = true;
      break;
    }
  }
  if (!heldFields && !hasHandle && received === null) return { kind: "complete", value: null };
  const header = chargeWork(account, 3);
  if (header !== null) return header;
  const summary = applied.source;
  const origins = summary.arena.origins[summary.result];
  if (origins?.id !== summary.result) return throwInvariant({ owner: "analyses/body", query: null, origin: null,
    message: "A normal return retains its selected Summary result Origins." });
  let places: ReturnedOperand[] | null = null;
  let other = origins.kind === "open" || origins.includesAbsence;
  for (let position = 0; position < origins.producers.length; position++) {
    const read = chargeWork(account, 4);
    if (read !== null) return read;
    const bound = origins.producers[position];
    const subject = bound === undefined ? undefined : applied.subjects[bound];
    const binding = bound === undefined ? undefined : summary.arena.boundProducers[bound];
    if (subject === undefined || binding === undefined || binding.id !== bound)
      return throwInvariant({ owner: "analyses/body", query: null, origin: null, message: "A returned value names its actual applied subject." });
    if (subject.kind === "callee") {
      const pull = received === null ? null : chargeWork(account, 1);
      if (pull !== null) return pull;
      const handle = received?.subjects.get(binding.id);
      if (handle === undefined) other = true;
      else {
        const keep = chargeResultEntries(account, places === null ? 2 : 1);
        if (keep !== null) return keep;
        (places ??= []).push(handle);
      }
      continue;
    }
    const source = summary.arena.producers[binding.producer];
    let place: PlaceId | null = null;
    let saved: ReturnedInput | null = null;
    if (source?.path === null) {
      if (source.kind === "parameter") {
        const take = chargeWork(account, 1);
        if (take !== null) return take;
        const argument = args[source.index];
        if (argument?.kind === "provided") saved = argument;
      } else if (source.kind === "capture") {
        const take = chargeWork(account, 1);
        if (take !== null) return take;
        place = captures[source.index]?.place ?? null;
      } else if (source.kind === "receiver") place = receiver;
    }
    const keep = chargeResultEntries(account, (places === null ? 2 : 1) + (saved === null ? 1 : 0));
    if (keep !== null) return keep;
    (places ??= []).push(saved ?? { place, origins: subject.value.origins });
  }
  if (other && places !== null) {
    const keep = chargeResultEntries(account, 1);
    if (keep !== null) return keep;
    places.push(null);
  }
  return { kind: "complete", value: places };
}

const boundCell = (index: number | undefined): SummaryApplicationInput["cells"][number] | undefined =>
  index === undefined ? undefined : { kind: "cell", index };

export function callCellBinding(operation: Call, summary: Summary, source: number, captures: readonly CallCaptureTransport[],
  statics: StaticCalleeCells | null, returned: CreatedReturn | null, unwound: CreatedCompletion<"unwind"> | null): SummaryApplicationInput["cells"][number] | undefined {
  const cell = summary.arena.cells[source];
  const role = cell?.role;
  if (role?.kind === "capture") {
    const transport = captures[role.index];
    return transport?.kind === "location" ? boundCell(transport.binding.cell) : undefined;
  }
  if (role?.kind === "static" && statics !== null) return boundCell(statics(summary, source));
  if (cell === undefined || role?.kind !== "projected") return undefined;
  if (role.anchor.kind === "held") return { kind: "held-projection", cell };
  const { exit } = role.anchor;
  if (exit === "return" ? operation.destination === null : operation.unwind.kind === "abort")
    return { kind: "discarded-completion", exit };
  const created = exit === "return" ? returned : unwound;
  return created?.summary === summary ? boundCell(created.projected?.get(source)) : undefined;
}

export function callCaptureBindings(deps: BodyRoundDeps, operation: Extract<MirTerminator, { readonly kind: "call" }>,
  selected: readonly CallCaptureTransport[],
  copy: (place: Extract<MirOperand, { readonly kind: "place" }>) => OriginsId | DataflowStop,
): DataflowResult<readonly CaptureBinding[]> {
  if (selected.length === 0) return { kind: "complete", value: [] };
  const setup = chargeResultEntries(deps.account, 1);
  if (setup !== null) return setup;
  const captures: CaptureBinding[] = [];
  for (let position = 0; position < selected.length; position += 1) {
    const read = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 1);
    if (read !== null) return read;
    const capture = requirePresent(selected[position], { owner: "analyses/body", query: null, origin: operation.origin,
      message: "A body call retains every actual prepared capture transport." });
    if (capture.kind !== "value") captures.push(capture.binding);
    else {
      const growth = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 2);
      if (growth !== null) return growth;
      const origins = copy({ kind: "place", place: capture.place });
      if (typeof origins !== "number") return origins;
      captures.push({ index: position, origins });
    }
  }
  return { kind: "complete", value: captures };
}

export function callValueEffects<State>(deps: BodyRoundDeps, input: BodyRoundInput,
  operation: Extract<MirTerminator, { readonly kind: "call" }>, point: MirPoint, summary: Summary,
  arena: RelationalArena, readValue: (operand: MirOperand) => OriginsId | DataflowStop, current: readonly OriginsId[], cellSlots: readonly number[],
  captures: readonly CallCaptureTransport[], statics: StaticCalleeCells | null, objectValues: ReadonlyMap<LocalId, "reference" | "reference-optional"> | null,
  createdReturn: CreatedReturn | null, project: ReadAppliedValue<State>, state: State,
  createdUnwind: CreatedCompletion<"unwind"> | null,
  immutable: ReadImmutableCompletion, heldInputs: DriveHoldings, receive: ReceiveHandles, tracksDrives: boolean, join: JoinOrigins): DataflowResult<CallValueEffects> {
  let usePrimitiveContents = createdUnwind === null;
  let handles: ReceivedHandles | null = null;
  let returnsHolding = false;
  if (operation.destination !== null) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    const signature = deps.signatureOf(summary.signature);
    const stopped = accountFailure(deps.account);
    if (stopped !== null) return stopped;
    const holdingRead = objectValues === null ? null : chargeWork(deps.account, 2);
    if (holdingRead !== null) return holdingRead;
    const place = objectValues === null ? undefined : input.mir.places[operation.destination];
    const holding = place?.base.kind === "local" && place.storage === signature.result ? objectValues?.get(place.base.local) : undefined;
    let kind = holding ?? valueKind(deps, signature.result);
    returnsHolding = holding !== undefined || kind === "callable";
    const classified = accountFailure(deps.account);
    if (classified !== null) return classified;
    if (kind === null) {
      const qualified = chargeWork(deps.account, 4);
      if (qualified !== null) return qualified;
      const destination = place ?? input.mir.places[operation.destination];
      if (destination?.base.kind === "static" && destination.storage === signature.result) {
        const storage = deps.sourceNominalHoldingOf(deps.account, destination.storage);
        if (storage.kind !== "complete") return storage;
        kind = storage.value;
      }
    }
    if (kind === null) {
      const returned = summary.arena.origins[summary.result];
      if (returned?.kind !== "complete" || returned.includesAbsence || returned.producers.length === 0)
        return frontier(operation, "BodyAnalysis requires the actual selected call-result representation and Origins producer.");
      for (const identity of returned.producers) {
        const read = chargeWork(deps.account, 2);
        if (read !== null) return read;
        const bound = summary.arena.boundProducers[identity];
        if (bound?.id !== identity || calleeValueRole(summary, summary.arena.producers[bound.producer]) !== "handle")
          return frontier(operation, "BodyAnalysis requires the actual selected call-result representation and Origins producer.");
      }
      const received = receive(point.block, summary);
      if (received.kind !== "complete") return received;
      if (received.value?.summary !== summary || received.value.subjects.size !== returned.producers.length)
        return frontier(operation, "BodyAnalysis requires the actual selected call-result representation and Origins producer.");
      handles = received.value;
      usePrimitiveContents = false;
    } else usePrimitiveContents &&= !hasValueOrigins(kind);
  }
  const unwind = operation.unwind;
  const handled = summary.unwinds && unwind.kind === "handler";
  if (usePrimitiveContents) for (const row of summary.retention) {
    const read = chargeWork(deps.account, 1);
    if (read !== null) return read;
    const target = row.into;
    if ((target.kind === "receiver" || target.kind === "parameter" || target.kind === "capture") && target.path !== null) {
      usePrimitiveContents = false;
      break;
    }
  }
  if (usePrimitiveContents && !(summary.unwinds && unwind.kind === "carry") && (!handled || unwind.exception === null)) {
    const contents = primitiveExitLocals(deps, input, operation, summary, "return");
    if (contents.kind !== "complete") return contents;
    if (contents.value !== null) {
      const unwound = handled ? primitiveExitLocals(deps, input, operation, summary, "unwind") : null;
      if (unwound !== null && unwound.kind !== "complete") return unwound;
      if (unwound === null || unwound.value !== null) {
        const output = chargeResultEntries(deps.account, 1);
        if (output !== null) return output;
        return { kind: "complete", value: { kind: "primitive", contents: contents.value, unwound: unwound?.value ?? null } };
      }
    }
  }
  const provided = summary.key.execution.provided;
  const setup = chargeWork(deps.account, operation.arguments.length + arena.contexts.length)
    ?? chargeResultEntries(deps.account, operation.arguments.length + arena.contexts.length + 3);
  if (setup !== null) return setup;
  const arguments_: HeldArgument[] = [];
  for (let index = 0; index < operation.arguments.length; index += 1) {
    const argument = operation.arguments[index];
    const omitted = operation.callee.kind === "construction" || operation.callee.kind === "iterator" ? argument?.kind === "omitted"
      : index >= provided && (operation.callee.kind === "body" || operation.callee.kind === "accessor" || operation.callee.kind === "structural-property" || (operation.callee.kind === "virtual"
        ? operation.callee.slot.decision : operation.callee.resolution.decision).parameters[index]?.kind !== "array-rest");
    if (omitted) {
      arguments_.push({ kind: "omitted" });
      continue;
    }
    const operand = admittedArgumentInput(deps, argument);
    if (operand === undefined) return frontier(operation, "A selected by-value call retains its actual operand.");
    if (operand === null) {
      const paid = chargeWork(deps.account, 1);
      if (paid !== null) return paid;
      const empty = arena.origins[0];
      if (empty?.kind !== "complete" || empty.includesAbsence || empty.producers.length !== 0)
        return frontier(operation, "A primitive write-only native argument has no incoming value Origins.");
      arguments_.push({ kind: "provided", origins: empty.id, place: null });
      continue;
    }
    if (operand.kind !== "place" && operand.kind !== "constant") return operand;
    const origins = readValue(operand);
    if (typeof origins !== "number") return origins;
    arguments_.push({ kind: "provided", origins, place: operand.kind === "place" ? operand.place : null });
  }
  const entries: ValueEntryBinding[] = [];
  let receiverPlace: PlaceId | null = null;
  const receiver = selectedReceiverOrigins(deps, operation, summary, arena, operand => {
    if (operation.callee.kind !== "indirect" && operand.kind === "place") receiverPlace = operand.place;
    return readValue(operand);
  }, join);
  if (receiver !== null && typeof receiver !== "number") return receiver;
  const captureOrigins = (place: PlaceId) => readValue({ kind: "place", place });
  const parameterOrigins = (index: number, resolve: ResolveIncoming) => {
    const slot = arguments_[index];
    return slot?.kind === "provided" ? resolve(slot.origins, slot.place) : frontier(operation, "An incoming formal value requires an actual provided argument.");
  };
  let hasFactorySubject = false;
  for (const bound of summary.arena.boundProducers) {
    const work = chargeWork(deps.account, 1) ?? chargeResultEntries(deps.account, 1);
    if (work !== null) return work;
    const producer = summary.arena.producers[bound.producer];
    const role = calleeValueRole(summary, producer);
    if (role !== null) {
      hasFactorySubject ||= role === "handle";
      continue;
    }
    const actual = bindIncomingValue(deps, project, state, operation, summary, producer, captures, captureOrigins, parameterOrigins,
      receiver, receiverPlace, statics, cellSlots, current);
    if (typeof actual !== "number") return actual;
    entries.push({ formal: bound.id, actual });
  }
  const cellWork = chargeWork(deps.account, summary.arena.cells.length) ?? chargeResultEntries(deps.account, summary.arena.cells.length);
  if (cellWork !== null) return cellWork;
  const cells: SummaryApplicationInput["cells"][number][] = [];
  for (const cell of summary.arena.cells) {
    const location = callCellBinding(operation, summary, cell.id, captures, statics, createdReturn, createdUnwind);
    if (location === undefined) return frontier(operation, "A selected callee cell requires its actual static, capture or created-cell binding.");
    cells.push(location);
  }
  if (handles === null && hasFactorySubject && operation.destination !== null) {
    const received = receive(point.block, summary);
    if (received.kind !== "complete") return received;
    handles = received.value;
  }
  const context = valueContextId(arena.contexts.length);
  const environment = callCaptureBindings(deps, operation, captures, readValue);
  if (environment.kind !== "complete") return environment;
  const caller = { ...arena, contexts: [...arena.contexts, { id: context, receiver, arguments: arguments_, captures: environment.value }] };
  let retainedFields: AppliedFieldRetention[] | null = null;
  const applied = applyScalarCall(deps, input, operation, point, summary, caller, context, entries, cells, () => null, createdReturn, createdUnwind, immutable, handles,
    (target, root, value) => {
      const retained = chargeResultEntries(deps.account, retainedFields === null ? 3 : 2);
      if (retained !== null) return retained;
      (retainedFields ??= []).push({ target, root, value });
      return null;
    });
  if (applied.kind !== "complete") return applied;
  const heldFields = returnsHolding && state != null && applied.value.result.caller.length !== 0;
  const inputs = (heldFields || heldInputs !== null || tracksDrives && handles !== null) && operation.destination !== null && summary.returns
    ? returnedInputPlaces(deps, arena, applied.value, arguments_, captures, receiverPlace, handles, heldFields) : null;
  if (inputs !== null && inputs.kind !== "complete") return inputs;
  const output = chargeResultEntries(deps.account, 1);
  if (output !== null) return output;
  return { kind: "complete", value: { kind: "applied", value: applied.value, received: handles, returnedInputs: inputs?.value ?? null, retainedFields,
    ...(applied.outcomes === undefined ? {} : { outcomes: applied.outcomes }) } };
}
