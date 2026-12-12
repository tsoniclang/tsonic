import type { DataflowResult, DataflowStop } from "../../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork, refuseAccount } from "../../dataflow/index.js";
import { requirePresent, resourceLimitDiagnostic } from "../../diag/index.js";
import { unparenthesizedExpression } from "../../ir-hir/index.js";
import type { BlockId, BoundProducerId, ConstId, LocalId, NodeId, NodeRef, OriginsId, PlaceId, ProjectionPathId, TyId } from "../../ids/contract.js";
import { boundProducerId, originsId, producerId, valueContextId } from "../../ids/index.js";
import type { BoundInitializationRow, BoundProducer, CaptureBinding, CaptureLocation, EffectPaths, InitializationPoint, InitializationRow, LogicalCellRow, MirPoint, OpenBoundary, Origins, Producer, ProjectionPath, Summary, ValueArgument, ValueContext, ValueEntryBinding } from "../../ir-facts/contract.js";
import type { SummaryApplicationInput } from "../../ir-facts/contract.js";
import type { InitializationWitness } from "../../ir-facts/contract.js";
import type { ReferenceArgumentView } from "../../ir-types/contract.js";
import type { InputKey } from "./formed-fields.js";
import type { CallbackExchange, FieldInputSubject } from "../../ir-facts/contract.js";
import { admitSummaryIdentity } from "../../ir-facts/index.js";
import type { MirLocal, MirOperand, MirPlace, MirTerminator } from "../../ir-mir/contract.js";
import { localOwnershipOfMir } from "../../ir-mir/index.js";
import type { MemberSelection, TirArgument, TirSelectedArguments, TirSyntaxOccurrence, TypedPhase } from "../../ir-tir/contract.js";
import { classConstructionOf } from "../../ir-tir/index.js";
import { fixedFormalCount, sameInstance } from "../../ir-types/index.js";
import type { BodyRoundDeps, BodyRoundInput, BodyRoundResult } from "./contract.js";
import type { CallCaptureTransport, CallError, IncomingValue, ReadAppliedValue, ReadCallSource, ResolveIncoming } from "./calls.js";
import type { CreatedCompletion, CreatedReturn, ImmutableCompletion, ReadImmutableCompletion, ReceivedHandles } from "./created-results.js";
import { admitCreatedCompletion, bindReceivedEffects, calleeValueRole, completionImage, completionOriginAt, createdCompletionSource, iteratorCompletion, receiveHandleContexts, receiveHandleSubjects, receivedImage, visitSavedFieldInputs } from "./created-results.js";
import { applyScalarCall, bindIncomingValue, bindCallInitialization, callArgumentInput, callCaptureBindings, callCellBinding, callReceiverOrigins,
  capturedFieldInput, hasPhysicalReceiver, isCallError, isHandleFormation, isLeastCall, isOpenCall, scalarArgument, selectedReceiverOrigins } from "./calls.js";
import { selectedCallDecision, orderedRows, selectedOperandPresence, selectedSourceApplication, sourceOccurrences } from "./source.js";
import { assignedEntry, selectedCallAt, solveAssigned, statementOperands, terminatorOperands, transferAssigned, unwrittenCause } from "./storage.js";
import type { AssignedState, AwaitAssignments } from "./storage.js";
import { capturesAt, prepareCallCaptures } from "./captures.js";
import { callbackCompletionImage, noCallBoundary, openCallTransport } from "./open-calls.js";
import { bodyFrontier, inlineSlotOf, isFieldInitialization, staticCells, readSlot, rootSlot } from "./places.js";
import { type IncomingFamily, callFieldView, referenceAlternatives, caughtValueKind, projectionEffects as createProjectionEffects, fieldHolding, heldProjections, objectReferenceOperand, localReferenceProducerKind, localReferenceProducers, trackedFieldHolding } from "./projection-effects.js";
import type { LocalReferenceProducers } from "./projection-effects.js";
import { bindCompletionProjections, finishCompletionProjections, joinCompletionFields, projectedFields } from "./projected-fields.js";
import type { CompletedFields, IncomingFieldExits, ProjectedState, ProjectedStore } from "./projected-fields.js";
import { formedInputs } from "./formed-fields.js";
import { exposedLocals } from "./held-aliases.js";
import { heldAt } from "./drive-holdings.js";
import type { StaticCells, StorageSlot } from "./places.js";
import { staticCallInventory, staticHasIncomingValue } from "./static-calls.js";
import type { StaticCalleeCells, StaticCallInventory, StaticEntryContents } from "./static-calls.js";
import { absenceValueOrigins, appliedOrigins, appliedRetentionValue, disjointAllocations, outsideAllocatedField, exactValueOrigins, hasValueOrigins, inlineTupleSlots, isOriginFreeProduct, joinOrigins, openValueOrigins, presentOrigins, staticValueKind, unknownValueOrigins, valueKind, valueOrigins, visitValueSubjects } from "./values.js";
import type { ReadCodeValue, ReadStoredValue, ReferenceRead } from "./value-flow.js";
import type { CompletionImage } from "./created-results.js";
import { appliedStoredOrigins, applyExitContents, applyHeldExit, collectExitContents, operandOrigins, removeUnchangedContents, solveValueOrigins, transferValue } from "./value-flow.js";
import { awaitedExitAssigned, callExitAssigned, cellMustAtExit, creditAssigned, initializationError, recordHandleCompletions, recordInitializationPoint, recordUninitializedField, recordUninitializedRead, sourceNeedAssigned } from "./initialization.js";
import type { FormedHandle, PlacedInitializationRead, UninitializedRead } from "./initialization.js";
import { collectCellWrites, recordCellWrite } from "./writes.js";
import { collectRetainedValues, retainCallCaptures, retainValue } from "./exits.js";
import type { ValueRetention } from "./exits.js";
import { enterHeldComputations, nativeAwaitStorages, prepareSuspensions, retainSuspensionSurvivors } from "./suspension.js";
import type { ReachedSuspension } from "./suspension.js";
import type { EscapeTarget } from "../../ir-facts/contract.js";
import { projectSummaryContexts, projectSummarySubjects } from "./summary-subjects.js";

function directReceiverField(summary: Summary, id: ProjectionPathId, access: "read" | "write" | "entry"): MemberSelection | null {
  const path = summary.arena.projections[id];
  if (path?.id !== id || path.parent !== null || path.projection.kind !== "field") return null;
  const { member } = path.projection;
  const { location } = member.decision;
  const storage = access === "write" ? member.decision.write
    : access === "read" ? member.decision.read : member.decision.read ?? member.decision.write;
  return location.kind === "data" && location.receiver === "by-reference" && location.check.kind === "none"
    && storage !== null ? member : null;
}

function operandSite(node: TirSyntaxOccurrence | undefined, position: number, dispatch: boolean): TirSyntaxOccurrence | undefined {
  if (dispatch) {
    switch (node?.kind) {
      case "IfStatement": case "WhileStatement": case "DoStatement": case "SwitchStatement": return node.expression;
      case "ForStatement": return node.condition ?? undefined;
      case "ConditionalExpression": return node.condition;
    }
  }
  if (node?.kind === "BinaryExpression") {
    if (!dispatch && node.tsonic.role === "assignment" && node.tsonic.calculation === null) return node.right;
    if (!dispatch && node.tsonic.role === "sequence") return node;
    return position === 0 ? node.left : node.right;
  }
  if (node?.kind === "PrefixUnaryExpression" || node?.kind === "PostfixUnaryExpression") return node.operand;
  if (node?.kind === "PropertyAccessExpression" && (node.tsonic.role === "array-extent" || node.tsonic.role === "string-extent")) return node.expression;
  if (node?.kind === "CallExpression" && "stringSearch" in node.tsonic) {
    if (position !== 0 && !("kind" in node.arguments)) return node.arguments.nodes[position - 1];
    const callee = unparenthesizedExpression<TypedPhase>(node.expression);
    return callee.kind === "PropertyAccessExpression" ? callee.expression : node;
  }
  if (node?.kind === "ReturnStatement" && node.expression !== null) return node.expression;
  if (node?.kind === "ArrayLiteralExpression") return node.elements.nodes[position];
  if (node?.kind === "ThrowStatement") return node.expression;
  return node;
}

export function analyzeRound(deps: BodyRoundDeps, input: BodyRoundInput): BodyRoundResult {
  const { account } = deps;
  const prior = accountFailure(account);
  if (prior !== null) return prior;
  const { execution, mir, tir } = input;
  const identity = admitSummaryIdentity({ kind: "body", execution }, account)
    ?? admitSummaryIdentity({ kind: "body", execution: { instance: { body: mir.body, bindings: mir.bindings }, provided: execution.provided } }, account)
    ?? admitSummaryIdentity({ kind: "body", execution }, account)
    ?? admitSummaryIdentity({ kind: "body", execution: { instance: { body: tir.body, bindings: tir.bindings }, provided: execution.provided } }, account);
  if (identity !== null) return identity;
  if (!sameInstance(execution.instance, { body: mir.body, bindings: mir.bindings })
    || !sameInstance(execution.instance, { body: tir.body, bindings: tir.bindings }) || mir.bindings.kind !== "instantiated")
    return bodyFrontier("A body round requires the same complete selected execution, MIR and TIR.");
  const setup = chargeWork(account, mir.locals.length + mir.places.length + mir.constants.length + tir.captures.length)
    ?? chargeResultEntries(account, 15 + mir.locals.length + mir.constants.length);
  if (setup !== null) return setup;
  const capturedLocals = new Map<number, CaptureLocation>();
  const capturedEntries: { readonly local: LocalId; readonly mode: "captured-value" | "captured-location" }[] = [];
  let capturesChecked = 0;
  let locationCaptureCount = 0;
  const cells: LogicalCellRow[] = [];
  const boundProducers: BoundProducer[] = [];
  const cellLocals: number[] = [];
  const empty = originsId(0);
  const absent = originsId(1);
  const localOrigins: OriginsId[] = [];
  const constantOrigins: OriginsId[] = [];
  let literalStrings: { readonly constant: ConstId; readonly text: string }[] | null = null;
  const parameterOrigins: OriginsId[] = [];
  const valueEntries: { readonly local: LocalId; readonly role: Extract<MirLocal["role"], { readonly kind: "parameter" | "receiver" }>;
    readonly copied: boolean }[] = [];
  let copiedEntries: Set<BoundProducerId> | null = null;
  const retainCopiedEntry = (bound: BoundProducerId): DataflowStop | null => {
    const copy = chargeWork(account, 1) ?? chargeResultEntries(account, copiedEntries === null ? 2 : 1);
    if (copy !== null) return copy;
    copiedEntries ??= new Set();
    copiedEntries.add(bound);
    return null;
  };
  let receiverOrigins: OriginsId | null = null;
  let hasAbsence = false;
  let hasReference = false;
  let hasOptional = false;
  let valueCaptureCount = 0;
  let staticPlaces: MirPlace[] | null = null;
  let projectedPlaces: MirPlace[] | null = null;
  let referenceViews: MirPlace[] | null = null;
  let inlinePlaces: MirPlace[] | null = null;
  for (const place of mir.places) {
    if (place.base.kind === "static") {
      const growth = chargeResultEntries(account, staticPlaces === null ? 2 : 1);
      if (growth !== null) return growth;
      staticPlaces ??= [];
      staticPlaces.push(place);
    } else if (place.base.kind === "place" && (place.base.projection.kind === "field"
      || place.base.projection.kind === "initialization-field" && place.base.projection.placement === "formal")
      || place.base.kind === "checked" && place.base.projection.kind === "index") {
      const growth = chargeResultEntries(account, projectedPlaces === null ? 2 : 1);
      if (growth !== null) return growth;
      projectedPlaces ??= [];
      projectedPlaces.push(place);
    } else if (place.base.kind === "place" && place.base.projection.kind === "element") {
      const growth = chargeResultEntries(account, inlinePlaces === null ? 2 : 1);
      if (growth !== null) return growth;
      inlinePlaces ??= [];
      inlinePlaces.push(place);
    } else if (place.base.kind === "checked" && place.base.projection.kind === "refined"
      && mir.places[place.base.place]?.base.kind === "local") {
      const storage = valueKind(deps, place.storage);
      const cut = accountFailure(account);
      if (cut !== null) return cut;
      if (storage !== "primitive") {
        const growth = chargeResultEntries(account, referenceViews === null ? 2 : 1);
        if (growth !== null) return growth;
        referenceViews ??= [];
        referenceViews.push(place);
      }
    } else if (place.base.kind !== "local" && (place.base.kind !== "place" || place.base.projection.kind !== "initialization-field"))
      return bodyFrontier("BodyAnalysis requires the actual selected projection or static-cell producer for this place.");
  }
  const requiredSource = projectedPlaces === null && staticPlaces === null && referenceViews === null ? null : sourceOccurrences(tir, account);
  if (requiredSource !== null && requiredSource.kind !== "complete") return requiredSource;
  let preparedSource = requiredSource;
  const readySource = (): ReturnType<typeof sourceOccurrences> => {
    const selected = preparedSource ?? sourceOccurrences(tir, account);
    if (selected.kind === "complete") preparedSource = selected;
    return selected;
  };
  const preparedProjections = preparedSource === null || projectedPlaces === null && referenceViews === null ? null
    : heldProjections(deps, input, preparedSource.value, projectedPlaces ?? [], referenceViews, inlinePlaces);
  if (preparedProjections !== null && preparedProjections.kind !== "complete") return preparedProjections;
  let projections = preparedProjections?.value ?? null;
  if (projections?.includesAbsence === true) {
    hasAbsence = true;
    hasOptional = true;
  }
  let referenceFormals: Map<number, IncomingFamily> | null = null;
  let awaitedStorages: ReadonlySet<TyId> | null | undefined;
  let hasFieldFormals = false;
  let referenceCaptures: Set<number> | null = null;
  let referenceReceiver = false;
  let receiverLocal: LocalId | null = null;
  let arrayLocals: Set<LocalId> | null = null;
  let objectValues: Map<LocalId, "reference" | "reference-optional"> | null = null;
  let referenceProducers: LocalReferenceProducers | null = null;
  let uncountedArray: MirLocal | null = null;
  let uncountedIndex = -1;
  for (const local of mir.locals) {
    if (local.role.kind === "capture") {
      const captureWork = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
      if (captureWork !== null) return captureWork;
      const capture = tir.captures[local.role.index];
      if (capture === undefined || capture.capture === null || local.mode !== capture.capture
        || local.source === null || local.source.body !== capture.local.body || local.source.local !== capture.local.local)
        return bodyFrontier("A capture retains its actual selected mode and qualified source storage.");
      if (capturedEntries[local.role.index] !== undefined)
        return bodyFrontier("An incoming capture has one actual executing local.");
      if (local.mode === "captured-location") locationCaptureCount += 1;
      capturedEntries[local.role.index] = { local: local.id, mode: capture.capture };
      capturesChecked += 1;
    } else if (local.role.kind === "returned-location") {
      const read = chargeWork(account, 2);
      if (read !== null) return read;
      if (local.source !== null || local.mode !== "byref-readonly" && local.mode !== "byref-readwrite")
        return bodyFrontier("A native returned location keeps its own access mode, not a caller-cell binding.");
    } else if (localOwnershipOfMir(local.mode) !== "body")
      return bodyFrontier("BodyAnalysis requires the actual caller-cell binding of this external storage mode.");
    let kind: ReturnType<typeof valueKind>;
    if (local.role.kind === "receiver" && tir.receiver !== undefined) {
      const admit = chargeWork(account, 1);
      if (admit !== null) return admit;
      if (local.storage !== tir.receiver.storage || local.mode !== "by-value" || local.source !== null)
        return bodyFrontier("An incoming class receiver retains its actual reference storage, not an authored local.");
      referenceReceiver = true;
      receiverLocal = local.id;
      kind = "reference";
    } else if (local.role.kind === "exception") {
      const caught = caughtValueKind(deps, input, local);
      if (caught === null)
        return bodyFrontier("A caught payload retains its actual typed exception binding and selected storage.");
      if (typeof caught !== "string") return caught;
      kind = caught;
    } else kind = projections?.references.get(local.id) ?? projections?.copies?.get(local.id)?.value
      ?? (projections?.optionalValues?.has(local.id) === true || projections?.saved?.has(local.id) === true
        ? "reference-optional" : valueKind(deps, local.storage));
    const afterKind = accountFailure(account);
    if (afterKind !== null) return afterKind;
    if (kind === "reference" && projections?.needsReferenceEffects === true
      && local.role.kind === "parameter" && local.mode === "by-value" && local.source?.body === tir.body) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const storage = deps.typeOf(local.storage);
      const stopped = accountFailure(account);
      if (stopped !== null) return stopped;
      if (storage.kind === "declared" && storage.facet === "instance") {
        const keep = chargeResultEntries(account, referenceFormals === null ? 2 : 1);
        if (keep !== null) return keep;
        (referenceFormals ??= new Map()).set(local.role.index, "field");
        hasFieldFormals = true;
      }
    }
    if ((kind === "reference" || kind === "reference-optional") && local.role.kind === "temporary" && projections?.resultOf != null) {
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      if (projections.resultOf(local.id) !== null) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const carrier = deps.typeOf(local.storage);
        const stopped = accountFailure(account);
        if (stopped !== null) return stopped;
        if (carrier.kind === "declared" && carrier.facet === "instance" || carrier.kind === "optional" && kind === "reference-optional") {
          const retained = chargeResultEntries(account, objectValues === null ? 2 : 1);
          if (retained !== null) return retained;
          (objectValues ??= new Map()).set(local.id, kind);
        }
      }
    }
    if (kind === null && local.role.kind === "temporary") {
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      const storage = deps.typeOf(local.storage);
      const cut = accountFailure(account);
      if (cut !== null) return cut;
      if (storage.kind === "optional" && projections === null) {
        const ready = readySource();
        if (ready.kind !== "complete") return ready;
        const selected = heldProjections(deps, input, ready.value, [], null, null);
        if (selected.kind !== "complete") return selected;
        projections = selected.value;
        hasAbsence ||= projections.includesAbsence;
        hasOptional ||= projections.includesAbsence;
        if (projections.optionalValues?.has(local.id) === true) kind = "reference-optional";
      }
      if (kind === null && (storage.kind === "shape" || storage.kind === "optional" || storage.kind === "merged-interface" || storage.kind === "intersection"
        || storage.kind === "declared" && storage.facet === "instance" || storage.kind === "intrinsic" && (storage.intrinsic === "unknown" || storage.intrinsic === "any"))) {
        if (referenceProducers === null) {
          const prepared = localReferenceProducers(mir, account);
          if (prepared.kind !== "complete") return prepared;
          referenceProducers = prepared.value;
        }
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const offered = referenceProducers.get(local.id);
        const producer = localReferenceProducerKind(deps, input, readySource, offered, local, referenceProducers);
        if (producer.kind !== "complete") return producer;
        kind = producer.value;
        if ((kind === "reference" || kind === "reference-optional") && (offered?.kind === "call" || offered?.kind === "allocate-reference"
          || offered?.kind === "assign" && objectReferenceOperand(offered.value, local.storage) !== null)) {
          const retained = chargeResultEntries(account, objectValues === null ? 2 : 1);
          if (retained !== null) return retained;
          objectValues ??= new Map();
          objectValues.set(local.id, kind);
        }
      }
    }
    if (kind === null && local.source !== null && (local.role.kind === "capture" ||
      local.source.body === tir.body && (local.role.kind === "parameter" && local.mode === "by-value" || local.role.kind === "user" && local.mode === "local"))) {
      const formal = deps.sourceObjectHolding(account, input.execution.instance, local.source, local.storage);
      if (formal.kind !== "complete") return formal;
      const holding = formal.value;
      if (holding !== null) {
        if (local.role.kind === "parameter") {
          const retained = chargeResultEntries(account, referenceFormals === null ? 2 : 1);
          if (retained !== null) return retained;
          referenceFormals ??= new Map();
          referenceFormals.set(local.role.index, "field");
          hasFieldFormals = true;
        }
        if (local.role.kind !== "parameter"
          || local.role.index >= execution.provided && holding === "reference-optional") {
          const retained = chargeResultEntries(account, objectValues === null ? 2 : 1);
          if (retained !== null) return retained;
          objectValues ??= new Map();
          objectValues.set(local.id, holding);
          if (local.role.kind === "capture") {
            const retained = chargeResultEntries(account, referenceCaptures === null ? 2 : 1);
            if (retained !== null) return retained;
            referenceCaptures ??= new Set();
            referenceCaptures.add(local.role.index);
          }
        }
        kind = holding;
      } else if (local.role.kind === "user") {
        const read = chargeWork(account, 3);
        if (read !== null) return read;
        const slot = tir.locals[local.source.local];
        if (slot?.id === local.source.local && slot.storage === local.storage && slot.role === "binding") {
          const ready = readySource();
          if (ready.kind !== "complete") return ready;
          const row = chargeWork(account, 6);
          if (row !== null) return row;
          const declaration = ready.value.get(slot.declaration.value.node);
          if (declaration?.kind === "VariableDeclaration" && "declaration" in declaration.tsonic) {
            const binding = declaration.tsonic.declaration;
            if (binding.kind === "local" && binding.local.body === local.source.body && binding.local.local === local.source.local
              && declaration.tsonic.storage === local.storage && declaration.initializer?.kind === "CallExpression") {
              const app = chargeWork(account, 4);
              if (app !== null) return app;
              const callee = selectedSourceApplication(declaration.initializer)?.callee;
              if (callee !== undefined && "activation" in callee && callee.decision.activation !== null && callee.decision.result === local.storage) {
                const selected = deps.sourceCallResultOf(account, callee);
                if (selected.kind !== "complete") return selected;
                if (selected.value === "handle") kind = selected.value;
              }
            }
          }
        }
      }
    }
    let family: IncomingFamily | null = kind === "array-reference" ? "array" : null;
    if ((kind === "reference-sum" || kind === "reference-optional") && local.role.kind === "parameter" && local.mode === "by-value") {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      family = referenceAlternatives<IncomingFamily>(deps, deps.typeOf(local.storage), (array, field) =>
        field ? array === null ? "field" : "field-and-array" : array === null ? null : "array");
      const stopped = accountFailure(account);
      if (stopped !== null) return stopped;
    }
    if (family !== null && local.role.kind === "parameter" && local.mode === "by-value") {
      const retained = chargeResultEntries(account, referenceFormals === null ? 2 : 1);
      if (retained !== null) return retained;
      referenceFormals ??= new Map();
      referenceFormals.set(local.role.index, family);
      hasFieldFormals ||= family !== "array";
    }
    if (kind === "array-reference" && local.role.kind !== "parameter") {
      const retained = chargeResultEntries(account, arrayLocals === null ? 2 : 1);
      if (retained !== null) return retained;
      arrayLocals ??= new Set();
      arrayLocals.add(local.id);
    }
    if (kind === null && local.role.kind === "parameter" && local.mode === "by-value" && local.source?.body === tir.body
      && input.suspensionEdges.length !== 0) {
      if (awaitedStorages === undefined) {
        const selected = nativeAwaitStorages(input, account);
        if (selected.kind !== "complete") return selected;
        awaitedStorages = selected.value;
      }
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      if (awaitedStorages?.has(local.storage) === true) kind = "handle";
    }
    if (kind === null) return bodyFrontier("BodyAnalysis requires the actual Origins reference/cell producer for this selected local.");
    if (kind === "primitive-optional" || kind === "reference-optional") {
      if (local.role.kind === "receiver")
        return bodyFrontier("BodyAnalysis requires the actual optional receiver value binding.");
      hasOptional = true;
    }
    if (hasValueOrigins(kind)) {
      hasReference ||= kind !== "primitive-optional";
      if (local.role.kind === "capture") valueCaptureCount += 1;
      const entry = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
      if (entry !== null) return entry;
      if (local.role.kind === "parameter" && (local.role.index < 0 || !Number.isSafeInteger(local.role.index)
        || Object.is(local.role.index, -0) || local.role.index >= tir.params.length))
        return bodyFrontier("An incoming value retains its actual signature formal or receiver producer.");
      if (local.role.kind === "parameter" && local.role.index < execution.provided || local.role.kind === "receiver")
        valueEntries.push({ local: local.id, role: local.role, copied: kind === "primitive-optional" });
      else if (local.role.kind === "parameter" && kind === "array-reference" && local.role.index > uncountedIndex) {
        uncountedArray = local;
        uncountedIndex = local.role.index;
      }
    }
    const origins = kind === "absence" ? absent : empty;
    hasAbsence ||= kind === "absence";
    localOrigins.push(origins);
    if (local.role.kind === "parameter") {
      const slot = chargeResultEntries(account, 1);
      if (slot !== null) return slot;
      parameterOrigins[local.role.index] = origins;
    } else if (local.role.kind === "receiver") receiverOrigins = origins;
  }
  let localViewSlots: Map<PlaceId, StorageSlot> | null = projections?.keySlots ?? null;
  let hasStringSlots = localViewSlots !== null;
  if (inlinePlaces !== null) {
    const slots = inlineTupleSlots(deps, input, inlinePlaces, projections?.places ?? null, localViewSlots);
    if (slots.kind !== "complete") return slots;
    localViewSlots = slots.value.slots;
    hasStringSlots ||= slots.value.includesString;
    hasAbsence ||= slots.value.includesAbsence;
  }
  let statics: StaticCells | null = null;
  let staticEntries: Map<number, StaticEntryContents> | null = null;
  let hasTrackedStatics = false;
  if (staticPlaces !== null) {
    const source = requirePresent(preparedSource ?? undefined, { owner: "analyses/body", query: null, origin: tir.root.origin,
      message: "Selected static places require their actual source occurrences." });
    const prepared = staticCells(deps, input, source.value, locationCaptureCount, localViewSlots);
    if (prepared.kind !== "complete") return prepared;
    statics = prepared.value;
    for (const place of staticPlaces) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const kind = staticValueKind(deps, place.storage);
      const stop = accountFailure(account);
      if (stop !== null) return stop;
      if (kind === null)
        return bodyFrontier("BodyAnalysis requires the actual selected non-scalar static content and retention producer.");
      if (kind === "primitive-optional" && statics.external.has(place.id))
        return bodyFrontier("An optional static read requires its actual incoming value contents.");
      const reference = kind === "reference" || kind === "reference-optional";
      hasTrackedStatics ||= reference;
      let incoming = false;
      if (reference && statics.external.has(place.id)) {
        if (place.base.kind !== "static") return bodyFrontier("An incoming static cell retains its actual declaration.");
        const selected = staticHasIncomingValue(deps, input, place.base.definition);
        if (typeof selected !== "boolean") return selected;
        incoming = selected;
      }
      const entry = kind === "absence" ? "absence" : incoming ? "tracked-value" : null;
      if (entry !== null) {
        const retain = chargeResultEntries(account, staticEntries === null ? 2 : 1);
        if (retain !== null) return retain;
        const slot = rootSlot(mir, place.id, statics.slots);
        staticEntries ??= new Map();
        staticEntries.set(slot, entry);
        hasAbsence = true;
      }
    }
  }
  const storageSlots = statics?.slots ?? localViewSlots;
  if (capturesChecked !== tir.captures.length || capturedEntries.length !== capturesChecked)
    return bodyFrontier("BodyAnalysis requires the actual association for every selected captured execution slot.");
  for (const constant of mir.constants) {
    const kind = valueKind(deps, constant.type);
    const stopped = accountFailure(account);
    if (stopped !== null) return stopped;
    const materialized = constant.value;
    if (materialized.kind === "number-constant") {
      if (kind !== "primitive") return bodyFrontier("A standard number constant requires the selected primitive carrier.");
      constantOrigins.push(empty);
      continue;
    }
    if (materialized.kind === "native-default") {
      const nominal = kind === null ? deps.sourceNominalHoldingOf(account, constant.type) : null;
      if (nominal !== null && nominal.kind !== "complete") return nominal;
      const holding = kind ?? nominal?.value ?? null;
      if (holding === null || holding === "primitive-sum" || holding === "reference-sum")
        return bodyFrontier("A native default requires its actual defaultable storage and value relation.");
      const missing = holding === "absence" || holding === "primitive-optional" || holding === "reference-optional"
        || holding === "reference" || holding === "array-reference" || holding === "callable";
      hasAbsence ||= missing;
      hasOptional ||= missing;
      constantOrigins.push(missing ? absent : empty);
      continue;
    }
    if (materialized.kind === "constant" && materialized.reference.context === "enum-member") {
      const stopped = accountFailure(account) ?? chargeWork(account, 1);
      if (stopped !== null) return stopped;
      const ready = deps.enumValueOf(account, materialized.reference);
      if (ready.kind !== "complete") return ready;
      const value = ready.value;
      if (value === null || value.type !== constant.type || kind !== "primitive"
        || value.kind !== "number" && value.kind !== "floating" && value.kind !== "bigint")
        return bodyFrontier("BodyAnalysis requires the completed numeric enum constant at its actual selected carrier.");
      constantOrigins.push(empty);
      continue;
    }
    if (materialized.kind === "observation") {
      const stopped = accountFailure(account) ?? chargeWork(account, 1);
      if (stopped !== null) return stopped;
      const at = materialized.at;
      if (at.body !== execution.instance.body) return bodyFrontier("An observation operand must belong to the exact executing body.");
      const ready = deps.observationOf(account, execution.instance, at);
      if (ready.kind !== "complete") return ready;
      if (ready.value === null || ready.value.node !== at.node || ready.value.result !== constant.type || kind !== "primitive")
        return bodyFrontier("BodyAnalysis requires the completed scalar observation at its actual qualified use.");
      constantOrigins.push(empty);
      continue;
    }
    const literal = materialized.kind === "literal" ? materialized.value : null;
    if (kind === "reference" && literal?.kind === "string") {
      const reserve = chargeWork(account, 1) ?? chargeResultEntries(account, literalStrings === null ? 3 : 2);
      if (reserve !== null) return reserve;
      (literalStrings ??= []).push({ constant: constant.id, text: literal.value });
      hasReference = true;
      constantOrigins.push(empty);
      continue;
    }
    const isAbsence = literal?.kind === "absence";
    if (isAbsence && kind === null) {
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
      const storage = deps.typeOf(constant.type);
      if (storage.kind === "optional" || storage.kind === "intrinsic" && (storage.intrinsic === "any" || storage.intrinsic === "unknown")) {
        hasAbsence = true;
        constantOrigins.push(absent);
        continue;
      }
    }
    if (literal === null || kind === null || kind === "reference" || kind === "array-reference"
      || (isAbsence ? kind !== "absence" && kind !== "primitive-optional" && kind !== "reference-optional"
        : kind === "absence" || kind === "reference-optional")) {
      const stop = accountFailure(account);
      return stop ?? bodyFrontier("BodyAnalysis requires the actual selected non-scalar constant relation.");
    }
    hasAbsence ||= isAbsence;
    constantOrigins.push(isAbsence ? absent : empty);
  }
  const signatureWork = chargeWork(account, 1);
  if (signatureWork !== null) return signatureWork;
  const signature = deps.signatureOf(tir.signature);
  const signatureStop = accountFailure(account);
  if (signatureStop !== null) return signatureStop;
  const hasReceiver = tir.receiver !== undefined || signature.receiver !== null;
  const fixed = fixedFormalCount(signature);
  const rest = fixed === signature.parameters.length ? null : fixed;
  if (rest !== null) {
    if (uncountedArray?.role.kind !== "parameter" || uncountedIndex !== rest
      || uncountedArray.storage !== signature.parameters[rest]?.type)
      return bodyFrontier("A rest entry retains its actual incoming native array formal.");
    valueEntries.push({ local: uncountedArray.id, role: uncountedArray.role, copied: false });
  }
  const summaryWork = chargeResultEntries(account, 40 + signature.parameters.length * 4);
  if (summaryWork !== null) return summaryWork;
  const bounded = (limit: "maximumRelationalRecordsPerBody" | "maximumRelationalReferencesPerBody" | "maximumConditionAlternatives" | "maximumOriginAlternatives" | "maximumProjectionDepth",
    size: number, retained = 0): DataflowStop | null =>
    size <= deps.limits[limit] - retained ? null : refuseAccount(account, { kind: "refused", diagnostics: [
      resourceLimitDiagnostic({ owner: "analyses/body", limit: `analysis.${limit}`, maximum: deps.limits[limit],
        site: { kind: "source", origin: tir.root.origin }, unit: { request: deps.unit, position: { kind: "result" } } })] });
  const formalCount = signature.parameters.length + (hasReceiver ? 1 : 0);
  const directStatics = statics?.cells ?? [];
  const copyCaptureCount = capturedEntries.length - locationCaptureCount;
  const baseRecords = 2 + formalCount + locationCaptureCount * 3 + copyCaptureCount * 2 + valueEntries.length * 2 + valueCaptureCount;
  let contextReferences = formalCount + locationCaptureCount * 5 + copyCaptureCount * 3 + valueEntries.length * 3 + valueCaptureCount;
  const bound = bounded("maximumRelationalRecordsPerBody", baseRecords + directStatics.length + (hasAbsence ? 1 : 0))
    ?? bounded("maximumRelationalReferencesPerBody", contextReferences)
    ?? bounded("maximumConditionAlternatives", 1)
    ?? (valueEntries.length + valueCaptureCount === 0 ? null : bounded("maximumOriginAlternatives", 1));
  if (bound !== null) return bound;
  const source = readySource();
  if (source.kind !== "complete") return source;
  const callSource: ReadCallSource = at => at.body === tir.body ? source.value.get(at.node) : undefined;
  const imported: { value: StaticCallInventory | null } = { value: null };
  const calledSlot: StaticCalleeCells = (summary, sourceCell) => imported.value?.slotOf(summary, sourceCell);
  let hasOpenCalls = false;
  let appliesCallbacks = false;
  let hasHeldCalls = false;
  let hasCapturedCells = false;
  let hasIncomingFieldCalls = false;
  let hasFieldPlacements = false;
  let hasArgumentFieldNeeds = false;
  let receivedFieldNeeds = false;
  let receivesHandles = false;
  let hasThrownReference = false;
  let appliedReceiverFields: Set<MemberSelection> | null = null;
  const rememberReceiverFields = (summary: Summary, paths: readonly ProjectionPathId[], access: "read" | "write"): DataflowStop | null => {
    for (const path of paths) {
      const paid = chargeWork(account, 2);
      if (paid !== null) return paid;
      const member = directReceiverField(summary, path, access);
      const storage = access === "read" ? member?.decision.read : member?.decision.write;
      if (member === null || storage == null || appliedReceiverFields?.has(member) === true) continue;
      const kind = fieldHolding(valueKind(deps, storage));
      const stop = accountFailure(account);
      if (stop !== null) return stop;
      if (!trackedFieldHolding(kind)) continue;
      const keep = chargeResultEntries(account, appliedReceiverFields === null ? 2 : 1);
      if (keep !== null) return keep;
      (appliedReceiverFields ??= new Set()).add(member);
    }
    return null;
  };
  const order = input.suspensionEdges.length === 0 ? "immediate" : "after-origins";
  const activation = order === "after-origins" ? deps.nativeFacts.handleActivation : null;
  const mayReceiveDeferred = activation !== null
    && (activation.async === "when-first-driven" || activation.generator === "when-first-driven" || activation["async-generator"] === "when-first-driven");
  const solved = solveAssigned(deps, input, callSource, rest, order, storageSlots, directStatics.length, (summary, call) => {
    if (mayReceiveDeferred && !receivedFieldNeeds && call.destination !== null && summary.returns) {
      const paid = chargeWork(account, 4);
      if (paid !== null) return paid;
      if (summary.initialization.points.at(-1)?.kind === "completed") {
        receivesHandles = true;
        receivedFieldNeeds = summary.arena.projections.length !== 0;
      }
    }
    if (summary.unwinds && !hasThrownReference) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      hasThrownReference = (summary.arena.origins[summary.thrown]?.producers.length ?? 0) !== 0;
    }
    if (call.callee.kind === "construction" && call.destination !== null) {
      const placement = chargeWork(account, 1);
      if (placement !== null) return placement;
      hasFieldPlacements ||= isFieldInitialization(mir, call.destination);
    }
    const receiver = hasPhysicalReceiver(call) ? call.receiver : call.callee.kind === "indirect" && summary.arena.contexts[0]?.receiver != null
      ? call.callee.operand : null;
    if (receiver?.kind === "place") for (const parameter of summary.parameters) {
      const row = chargeWork(account, 1);
      if (row !== null) return row;
      if (parameter.slot.kind !== "receiver") continue;
      const paths = rememberReceiverFields(summary, parameter.reads.paths, "read")
        ?? rememberReceiverFields(summary, parameter.writes.paths, "write");
      if (paths !== null) return paths;
      if (!hasIncomingFieldCalls && call.callee.kind !== "indirect" && receiverLocal !== null && appliedReceiverFields !== null) {
        const paid = chargeWork(account, 1);
        if (paid !== null) return paid;
        const base = mir.places[receiver.place]?.base;
        hasIncomingFieldCalls = base?.kind === "local" && base.local === receiverLocal;
      }
    }
    if (objectValues !== null && !hasArgumentFieldNeeds && projections === null && appliedReceiverFields === null
      && !hasFieldPlacements && !hasHeldCalls) {
      const header = chargeWork(account, 2);
      if (header !== null) return header;
      if ((call.arguments.length !== 0 || call.callee.kind === "body" && call.callee.captures.length !== 0) && summary.arena.projections.length !== 0) {
        const table = chargeWork(account, 1);
        if (table !== null) return table;
        const points = summary.initialization.points;
        for (let index = 0; index < points.length; index += 1) {
          const read = chargeWork(account, 1);
          if (read !== null) return read;
          const point = points[index];
          if (point?.kind !== "field-need" || point.subject.kind === "receiver") continue;
          if (point.subject.kind === "capture") {
            const captured = capturedFieldInput(deps, call, point.subject.index);
            if (captured.kind !== "complete") return captured;
            hasArgumentFieldNeeds = true;
            break;
          }
          const operand = scalarArgument(deps, call, point.subject.index);
          if (operand.kind !== "complete") return operand;
          if (operand.value.kind === "place") { hasArgumentFieldNeeds = true; break; }
        }
      }
    }
    hasOpenCalls ||= summary.arena.boundaries.length !== 0;
    appliesCallbacks ||= summary.callbacks.length !== 0;
    if (summary.arena.cells.length === 0) return null;
    if (imported.value === null) {
      const inventory = staticCallInventory(deps, input, directStatics, locationCaptureCount,
        (additional, storage) => {
          const stop = bounded("maximumRelationalRecordsPerBody",
            baseRecords + directStatics.length + additional + (hasAbsence || storage !== "primitive" ? 1 : 0));
          if (stop === null) {
            hasAbsence ||= storage !== "primitive";
            hasTrackedStatics ||= storage === "tracked-value";
          }
          return stop;
        },
        role => {
          hasHeldCalls ||= role.kind === "projected" && role.anchor.kind === "held";
          hasCapturedCells ||= role.kind === "capture";
        });
      if (inventory.kind !== "complete") return inventory;
      imported.value = inventory.value;
    }
    return imported.value.include(summary);
  }, calledSlot);
  if (solved.kind !== "complete") return solved;
  hasOpenCalls ||= solved.value.hasValueCalls;
  let effectsReady = solved.value.error === null;
  const calledStatics = imported.value?.additional ?? [];
  const staticCount = directStatics.length + calledStatics.length;
  const staticCallees = imported.value?.cellOf ?? null;
  const producers: Producer[] = [];
  if (hasReceiver) {
    const receiverWork = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (receiverWork !== null) return receiverWork;
    producers.push({ id: producerId(0), path: null, kind: "receiver" });
  }
  for (let index = 0; index < signature.parameters.length; index += 1) {
    const formalWork = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
    if (formalWork !== null) return formalWork;
    producers.push({ id: producerId(producers.length), path: null, kind: "parameter", index });
  }
  const originRows: Origins[] = [{ id: empty, kind: "complete", producers: [], includesAbsence: false }];
  if (hasAbsence) originRows.push({ id: absent, kind: "complete", producers: [], includesAbsence: true });
  const staticCaptureCount = staticCount === 0 ? 0 : locationCaptureCount;
  const initialWork = chargeWork(account, localOrigins.length + staticCount + staticCaptureCount)
    ?? chargeResultEntries(account, localOrigins.length + staticCount * 5 + staticCaptureCount);
  if (initialWork !== null) return initialWork;
  const boundarySlots: number[] = [];
  let incomingRecords = 0;
  for (let position = 0; position < staticCount; position += 1) {
    const slot = localOrigins.length;
    const entry = staticEntries?.get(slot) ?? imported.value?.entries.get(slot);
    if (entry !== "tracked-value" || !effectsReady) {
      localOrigins.push(entry === "absence" ? absent : empty);
      continue;
    }
    const retained = bounded("maximumRelationalRecordsPerBody", 3, baseRecords + staticCount + incomingRecords + (hasAbsence ? 1 : 0))
      ?? bounded("maximumRelationalReferencesPerBody", 3, contextReferences) ?? bounded("maximumOriginAlternatives", 1)
      ?? chargeWork(account, 1) ?? chargeResultEntries(account, 5);
    if (retained !== null) return retained;
    incomingRecords += 3;
    contextReferences += 3;
    const producer = producerId(producers.length);
    const bound = boundProducerId(boundProducers.length);
    const origins = originsId(originRows.length);
    producers.push({ id: producer, path: null, kind: "cell-content", cell: locationCaptureCount + position, phase: "entry" });
    boundProducers.push({ id: bound, producer, bindings: mir.bindings.bindings, context: valueContextId(0) });
    originRows.push({ id: origins, kind: "complete", producers: [bound], includesAbsence: true });
    localOrigins.push(origins);
  }
  const staticCell = (slot: number): number | null => slot < mir.locals.length ? null : locationCaptureCount + slot - mir.locals.length;
  const initialOrigins = [...localOrigins];
  for (const local of valueEntries) {
    const entry = chargeWork(account, 1) ?? chargeResultEntries(account, 5);
    if (entry !== null) return entry;
    const producer = local.role.kind === "receiver" ? 0 : local.role.index + (hasReceiver ? 1 : 0);
    if (producers[producer]?.kind !== local.role.kind)
      return bodyFrontier("An incoming value retains its actual signature formal or receiver producer.");
    const bound = boundProducerId(boundProducers.length);
    if (local.copied) {
      const copy = retainCopiedEntry(bound);
      if (copy !== null) return copy;
    }
    const origins = originsId(originRows.length);
    boundProducers.push({ id: bound, producer: producerId(producer), bindings: mir.bindings.bindings, context: valueContextId(0) });
    originRows.push({ id: origins, kind: "complete", producers: [bound], includesAbsence: false });
    localOrigins[local.local] = origins;
    if (local.role.kind === "parameter") parameterOrigins[local.role.index] = origins;
    else receiverOrigins = origins;
  }
  const entryCaptures: CaptureBinding[] = [];
  for (let index = 0; index < capturedEntries.length; index += 1) {
    const captureWork = chargeWork(account, 1) ?? chargeResultEntries(account, 9);
    if (captureWork !== null) return captureWork;
    const { local, mode } = requirePresent(capturedEntries[index], { owner: "analyses/body", query: null, origin: null,
      message: "A verified selected capture inventory retains every actual incoming MIR local." });
    const producer = producerId(producers.length);
    const location = boundProducerId(boundProducers.length);
    if (mode === "captured-location") {
      const cell = cells.length;
      cells.push({ id: cell, role: { kind: "capture", index }, occurrence: { kind: "entry", execution, local } });
      cellLocals.push(local);
      boundarySlots.push(local);
      const binding = { index, location, cell };
      capturedLocals.set(local, binding);
      entryCaptures.push(binding);
    }
    producers.push({ id: producer, path: null, kind: "capture", index });
    boundProducers.push({ id: location, producer, bindings: tir.lexicalBindings, context: valueContextId(0) });
    const holdingRead = objectValues === null ? null : chargeWork(account, 1);
    if (holdingRead !== null) return holdingRead;
    const kind = objectValues?.get(local) ?? valueKind(deps, requirePresent(mir.locals[local], { owner: "analyses/body", query: null, origin: null,
      message: "An actual capture retains its selected local storage." }).storage);
    const classified = accountFailure(account);
    if (classified !== null) return classified;
    if (hasValueOrigins(kind)) {
      const growth = chargeWork(account, 1) ?? chargeResultEntries(account, 2);
      if (growth !== null) return growth;
      if (kind === "primitive-optional") {
        const copy = retainCopiedEntry(location);
        if (copy !== null) return copy;
      }
      const origins = originsId(originRows.length);
      originRows.push({ id: origins, kind: "complete", producers: [location], includesAbsence: false });
      localOrigins[local] = origins;
    }
    if (mode === "captured-value")
      entryCaptures.push({ index, origins: requirePresent(localOrigins[local], { owner: "analyses/body", query: null,
        origin: null, message: "A copied entry captures its actual value Origins." }) });
  }
  if (staticCount !== 0) {
    for (const rows of [directStatics, calledStatics]) for (const cell of rows) {
      const local = mir.locals.length + cell.id - locationCaptureCount;
      boundarySlots.push(local);
      cellLocals.push(local);
      cells.push(cell);
    }
  }
  const argumentWork = chargeWork(account, signature.parameters.length) ?? chargeResultEntries(account, hasAbsence ? 1 : 0);
  if (argumentWork !== null) return argumentWork;
  const contexts: ValueContext[] = [{ id: valueContextId(0), receiver: !hasReceiver ? null
    : requirePresent(receiverOrigins, { owner: "analyses/body", query: null, origin: null, message: "A selected receiver retains its actual scalar origins." }),
    arguments: signature.parameters.map((_, index) => index !== rest && index >= execution.provided ? { kind: "omitted" }
      : { kind: "provided", origins: requirePresent(parameterOrigins[index],
        { owner: "analyses/body", query: null, origin: null, message: "Every supplied formal retains its entry origins." }) }), captures: entryCaptures }];
  const referenceInput = referenceFormals !== null || referenceCaptures !== null
    || referenceReceiver && (projections !== null || hasHeldCalls || hasFieldPlacements || hasIncomingFieldCalls);
  const tracksAppliedFields = appliedReceiverFields !== null || hasArgumentFieldNeeds || receivedFieldNeeds;
  const ownedProjection = (projections !== null || tracksAppliedFields || hasFieldPlacements || hasHeldCalls)
    && (solved.value.allocations !== null || objectValues !== null || projections?.caught === true);
  const projectionSetup = referenceInput || ownedProjection ? chargeResultEntries(account, 3) : null;
  if (projectionSetup !== null) return projectionSetup;
  const boundaries: OpenBoundary[] = [];
  const projectionPaths: ProjectionPath[] = [];
  const arena = { cells, projections: projectionPaths, producers, boundProducers, boundaries, contexts,
    origins: originRows } satisfies Summary["arena"];
  const admitRelations = (records: number, references: number): DataflowStop | null => {
    const stop = bounded("maximumRelationalRecordsPerBody", records, arena.cells.length + arena.boundProducers.length
      + arena.producers.length + arena.contexts.length + arena.origins.length + arena.boundaries.length + arena.projections.length)
      ?? bounded("maximumRelationalReferencesPerBody", references, contextReferences);
    if (stop !== null) return stop;
    contextReferences += references;
    return null;
  };
  if (literalStrings !== null && effectsReady) {
    const setup = chargeResultEntries(account, 1);
    if (setup !== null) return setup;
    const strings = new Map<string, OriginsId>();
    for (let position = 0; position < literalStrings.length; position += 1) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const source = requirePresent(literalStrings[position], { owner: "analyses/body", query: null, origin: tir.root.origin,
        message: "An immutable constant retains its actual admitted MIR row." });
      const { text, constant } = source;
      const width = chargeWork(account, text.length);
      if (width !== null) return width;
      let origins = strings.get(text);
      if (origins === undefined) {
        const growth = bounded("maximumOriginAlternatives", 1) ?? admitRelations(3, 3) ?? chargeResultEntries(account, 5);
        if (growth !== null) return growth;
        const producer = producerId(producers.length);
        const bound = boundProducerId(boundProducers.length);
        origins = originsId(originRows.length);
        producers.push({ id: producer, path: null, kind: "immutable-string", text });
        boundProducers.push({ id: bound, producer, bindings: tir.lexicalBindings, context: valueContextId(0) });
        originRows.push({ id: origins, kind: "complete", producers: [bound], includesAbsence: false });
        strings.set(text, origins);
      }
      constantOrigins[constant] = origins;
    }
  }
  const staged = solved.value.arrays;
  const suspensionInputs = !effectsReady || order === "immediate" ? null
    : prepareSuspensions(deps, input, solved.value.entry, empty, absent, referenceProducers, (term, block, channel, includesAbsence) => {
      const room = bounded("maximumOriginAlternatives", 1) ?? admitRelations(3, 3) ?? chargeResultEntries(account, 4);
      if (room !== null) return room;
      const producer = producerId(producers.length);
      const bound = boundProducerId(boundProducers.length);
      const origins = originsId(originRows.length);
      producers.push({ id: producer, kind: "suspension-input", path: null, at: term.tir, block, channel });
      boundProducers.push({ id: bound, producer, bindings: tir.lexicalBindings, context: valueContextId(0) });
      originRows.push({ id: origins, kind: "complete", producers: [bound], includesAbsence });
      return origins;
    });
  if (suspensionInputs !== null && suspensionInputs.kind !== "complete") return suspensionInputs;
  const suspensions = suspensionInputs?.value ?? null;
  const allocationAt = (at: NodeRef): OriginsId | DataflowStop => {
    const growth = bounded("maximumOriginAlternatives", 1) ?? admitRelations(3, 3) ?? chargeResultEntries(account, 6);
    if (growth !== null) return growth;
    const producer = producerId(producers.length);
    const bound = boundProducerId(boundProducers.length);
    const origins = originsId(originRows.length);
    producers.push({ id: producer, path: null, kind: "allocation", at: { kind: "node", node: { kind: "body", value: at } } });
    boundProducers.push({ id: bound, producer, bindings: tir.lexicalBindings, context: valueContextId(0) });
    originRows.push({ id: origins, kind: "complete", producers: [bound], includesAbsence: false });
    return origins;
  };
  const reachedOperations = solved.value.immutableOperations;
  let formedHandles: Map<BlockId, FormedHandle> | null = null;
  let formsDeferred = false;
  let capturesFields = receivedFieldNeeds;
  if (effectsReady && solved.value.hasHandleCalls && solved.value.calls !== null) {
    const setup = chargeResultEntries(account, 1);
    if (setup !== null) return setup;
    formedHandles = new Map();
    for (let index = 0; index < mir.blocks.length; index += 1) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const block = mir.blocks[index];
      if (block === undefined) return bodyFrontier("A handle creator retains its actual MIR block.");
      const selected = solved.value.calls.get(block.id);
      if (selected === undefined || !isHandleFormation(selected)) continue;
      const call = selected.call;
      if (block.terminator !== call) return bodyFrontier("A handle creator retains its reached MIR call.");
      if (call.destination === null) continue;
      const growth = bounded("maximumOriginAlternatives", 1) ?? admitRelations(4, 4) ?? chargeWork(account, 3) ?? chargeResultEntries(account, 7);
      if (growth !== null) return growth;
      const context = valueContextId(contexts.length);
      contexts.length += 1;
      const producer = producerId(producers.length);
      const bound = boundProducerId(boundProducers.length);
      const origins = originsId(originRows.length);
      producers.push({ id: producer, path: null, kind: "handle-formation", at: call.tir, block: block.id });
      boundProducers.push({ id: bound, producer, bindings: tir.lexicalBindings, context });
      originRows.push({ id: origins, kind: "complete", producers: [bound], includesAbsence: false });
      const summary = isLeastCall(selected.computation) ? null : selected.computation;
      const deferred = selected.activation === "when-first-driven";
      formsDeferred ||= deferred;
      const inputs = summary === null || suspensions === null || !deferred ? null
        : formedInputs(deps, call, summary);
      if (inputs !== null && inputs.kind !== "complete") return inputs;
      capturesFields ||= inputs?.value != null;
      formedHandles.set(block.id, { block: block.id, origins, context, call, bound, summary, computation: selected.execution, activation: selected.activation,
        inputs: inputs?.value ?? null, cells: null, exits: null });
    }
  }
  let immutableOperations: Map<BlockId, OriginsId> | null = null;
  let receivedHandles: Map<BlockId, ReceivedHandles> | null = null;
  const prepareReceived = (block: BlockId, factory: Summary): DataflowResult<ReceivedHandles | null> => {
    const paid = chargeWork(account, 2);
    if (paid !== null) return paid;
    const known = receivedHandles?.get(block);
    if (known !== undefined) return known.summary === factory ? { kind: "complete", value: known }
      : bodyFrontier("A received handle retains the same actual selected factory at its physical call.");
    const call = mir.blocks[block]?.terminator;
    if (call?.kind !== "call") return bodyFrontier("A received handle retains its reached caller block.");
    const received = receiveHandleSubjects(deps, factory, source => {
      const keep = bounded("maximumOriginAlternatives", 1) ?? admitRelations(3, 3)
        ?? chargeWork(account, 4) ?? chargeResultEntries(account, 5);
      if (keep !== null) return keep;
      const context = valueContextId(contexts.length);
      contexts.length++;
      const producer = producerId(producers.length);
      const bound = boundProducerId(boundProducers.length);
      producers.push({ id: producer, path: null, kind: "returned-handle", at: call.tir, block, source: source.id });
      boundProducers.push({ id: bound, producer, bindings: tir.lexicalBindings, context });
      return { factory, call, block, producer: bound, context, saved: source.context, effects: null, inputs: null };
    });
    if (received.kind !== "complete") return received;
    if (received.value !== null) {
      const keep = chargeResultEntries(account, receivedHandles === null ? 2 : 1);
      if (keep !== null) return keep;
      (receivedHandles ??= new Map()).set(block, received.value);
    }
    return received;
  };
  if (effectsReady && reachedOperations !== null) {
    const setup = chargeResultEntries(account, 1);
    if (setup !== null) return setup;
    immutableOperations = new Map();
    for (const [block, term] of reachedOperations) {
      const retained = bounded("maximumOriginAlternatives", 1) ?? admitRelations(3, 3)
        ?? chargeWork(account, 2) ?? chargeResultEntries(account, 5);
      if (retained !== null) return retained;
      const producer = producerId(producers.length);
      const bound = boundProducerId(boundProducers.length);
      const origins = originsId(originRows.length);
      const formation = term.kind === "invoke" ? term.operation.decision.operation : null;
      if (term.kind === "invoke" && formation?.kind === "closure-allocate" && formation.binding === "receiver") {
        const paid = chargeWork(account, 4) ?? admitRelations(0, 1);
        if (paid !== null) return paid;
        const operand = term.operands[0];
        const base = operand?.kind === "place" ? mir.places[operand.place]?.base : undefined;
        if (base?.kind !== "local" || base.local !== receiverLocal || receiverOrigins === null)
          return bodyFrontier("A lexical delegate captures the evaluated MIR receiver.");
        producers.push({ id: producer, path: null, kind: "immutable-operation-result", at: term.tir, block, callableReceiver: receiverOrigins });
      } else producers.push({ id: producer, path: null, kind: "immutable-operation-result", at: term.tir, block });
      boundProducers.push({ id: bound, producer, bindings: tir.lexicalBindings, context: valueContextId(0) });
      originRows.push({ id: origins, kind: "complete", producers: [bound], includesAbsence: false });
      immutableOperations.set(block, origins);
    }
  }
  let arrays: Map<BlockId, OriginsId> | null = null;
  const firstScalarArray = producers.length;
  if (staged !== null && effectsReady) {
    const setup = chargeResultEntries(account, 1);
    if (setup !== null) return setup;
    arrays = new Map();
    for (const [block, start] of staged) {
      const work = chargeWork(account, 3);
      if (work !== null) return work;
      const place = mir.places[start.place];
      if (place === undefined) return bodyFrontier("A new array allocation retains its actual result place.");
      const type = deps.typeOf(place.storage);
      const node = source.value.get(start.tir.node);
      const cut = accountFailure(account);
      if (cut !== null) return cut;
      const construction = node?.kind === "ArrayLiteralExpression" && node.tsonic.role === "value" ? node.tsonic.construction : null;
      const mapping = selectedSourceApplication(node)?.callee.decision.parameters.at(-1);
      const packed = mapping?.kind === "array-rest" ? mapping : null;
      const operation = packed?.plan.operation ?? (construction?.kind === "decided" ? construction.decision.decision.operation : null);
      if (type.kind !== "array" || operation?.kind !== "exact-array-construction")
        return bodyFrontier("A new array allocation retains the original selected construction.");
      const elements = valueKind(deps, type.element);
      const kindStop = accountFailure(account);
      if (kindStop !== null) return kindStop;
      if (elements !== "primitive" && !isOriginFreeProduct(elements)) {
        const elementRead = chargeWork(account, 1);
        if (elementRead !== null) return elementRead;
        const element = deps.typeOf(type.element);
        const elementStop = accountFailure(account);
        if (elementStop !== null) return elementStop;
        let noElements = false;
        if (element.kind === "intrinsic" && element.intrinsic === "never") {
          const count = chargeWork(account, 1);
          if (count !== null) return count;
          if (start.fixedCount === 0) {
            const range = chargeWork(account, 1);
            if (range !== null) return range;
            noElements = start.range === null;
          }
        }
        if (!noElements && element.kind !== "string") return bodyFrontier("A native array with reference elements requires its actual element retention relation.");
      }
      const origins = allocationAt(start.tir);
      if (typeof origins !== "number") return origins;
      arrays.set(block, origins);
    }
  }
  const endScalarArrays = producers.length;
  const completedAllocations = solved.value.allocations;
  let classAllocation = false;
  let referenceAllocations: Map<BlockId, OriginsId> | null = null;
  if (completedAllocations !== null && effectsReady) {
    const setup = chargeResultEntries(account, 1);
    if (setup !== null) return setup;
    referenceAllocations = new Map();
    for (const [block, allocation] of completedAllocations) {
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
      classAllocation ||= allocation.formation === "class";
      const origins = allocationAt(allocation.tir);
      if (typeof origins !== "number") return origins;
      referenceAllocations.set(block, origins);
    }
  }
  let createdReturns: Map<BlockId, CreatedReturn> | null = null;
  let createdUnwinds: Map<BlockId, CreatedCompletion<"unwind">> | null = null;
  let appliesCompletionFields = false;
  const observeCompletion = (summary: Summary, exit: "return" | "unwind"): DataflowStop | null => {
    if (appliesCompletionFields) return null;
    const open = chargeWork(account, 1);
    if (open !== null) return open;
    for (let index = 0; index < summary.completionValues.length; index += 1) {
      const read = chargeWork(account, 1);
      if (read !== null) return read;
      const entry = summary.completionValues[index];
      if (entry?.exit === exit && (entry.kind === "class-default" || entry.path !== null)) {
        appliesCompletionFields = true;
        break;
      }
    }
    return null;
  };
  const rememberCompleted = (call: Extract<MirTerminator, { readonly kind: "call" }>, block: BlockId,
    ready: Pick<CreatedCompletion<"return" | "unwind">, "exit" | "declaration" | "bindings" | "origin">,
    retained: "origin-only" | "existing-index" | "new-index"): BoundProducerId | DataflowStop => {
    const growth = admitRelations(2, 2) ?? chargeResultEntries(account, retained === "origin-only" ? 3 : retained === "new-index" ? 6 : 5);
    if (growth !== null) return growth;
    const producer = producerId(producers.length);
    const bound = boundProducerId(boundProducers.length);
    if (call.callee.kind === "accessor") {
      const paid = chargeWork(account, 2) ?? chargeResultEntries(account, 2);
      if (paid !== null) return paid;
    }
    const iterator = call.callee.kind === "iterator" ? iteratorCompletion(account, call.callee, block, ready.declaration) : null;
    if (iterator !== null && iterator.kind !== "iterator") return iterator;
    producers.push({ id: producer, path: null, kind: ready.origin, at: call.tir, exit: ready.exit,
      callee: iterator ?? (call.callee.kind === "accessor" ? { kind: "accessor", role: call.callee.role, definition: call.callee.endpoint.declaration, block }
        : { kind: "direct", definition: ready.declaration }) });
    boundProducers.push({ id: bound, producer, bindings: ready.bindings, context: valueContextId(0) });
    return bound;
  };
  let immutableReturns: Map<MirTerminator, ImmutableCompletion> | null = null;
  let immutableUnwinds: Map<MirTerminator, ImmutableCompletion> | null = null;
  const immutableOf = (call: MirTerminator, exit: "return" | "unwind") =>
    (exit === "return" ? immutableReturns : immutableUnwinds)?.get(call);
  const immutable: ReadImmutableCompletion = (call, point, summary, exit) => {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const existing = exit === "return" ? immutableReturns : immutableUnwinds;
    const known = immutableOf(call, exit);
    if (known !== undefined) return known.summary === summary ? { kind: "complete", value: known }
      : bodyFrontier("An immutable completion keeps its actual selected summary at the same physical call.");
    if (point.statement !== null || mir.blocks[point.block]?.terminator !== call)
      return bodyFrontier("An immutable completion requires the actual qualified MIR call point.");
    const ready = createdCompletionSource(deps, call, summary, exit, "immutable-call-result");
    if (ready.kind !== "complete") return ready;
    if (ready.value === null) return { kind: "complete", value: null };
    const paid = chargeResultEntries(account, existing === null ? 3 : 2);
    if (paid !== null) return paid;
    const bound = ready.value.boundCallables;
    const producer = bound === ready.value.origins.size ? null : rememberCompleted(call, point.block, ready.value, "origin-only");
    if (producer !== null && typeof producer !== "number") return producer;
    const image = bound === 0 ? null : chargeResultEntries(account, 1);
    if (image !== null) return image;
    const value: ImmutableCompletion = { ...ready.value, producer, boundValue: bound === 0 ? null : (application, alternative, boundary) =>
      storedValue(call, application, alternative, createdReturns?.get(point.block) ?? null, createdUnwinds?.get(point.block) ?? null, boundary) };
    if (exit === "return") (immutableReturns ??= new Map()).set(call, value);
    else (immutableUnwinds ??= new Map()).set(call, value);
    return { kind: "complete", value };
  };
  let completedArray = false;
  if ((arrayLocals !== null || objectValues !== null || hasTrackedStatics || hasThrownReference)
    && solved.value.calls !== null && effectsReady) {
    for (const [block, selected] of solved.value.calls) {
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      if (isCallError(selected) || isLeastCall(selected) || isOpenCall(selected) || isHandleFormation(selected)) continue;
      const call = mir.blocks[block]?.terminator;
      if (call?.kind !== "call") continue;
      if (hasThrownReference && selected.unwinds) {
        const ready = createdCompletionSource(deps, call, selected, "unwind", "created-call-result");
        if (ready.kind !== "complete") return ready;
        if (ready.value !== null) {
          const producer = rememberCompleted(call, block, ready.value, createdUnwinds === null ? "new-index" : "existing-index");
          if (typeof producer !== "number") return producer;
          const retainsCells = ready.value.origin === "created-call-result" && call.unwind.kind !== "abort";
          if (retainsCells) {
            const offered = observeCompletion(selected, "unwind");
            if (offered !== null) return offered;
          }
          (createdUnwinds ??= new Map()).set(block, { ...ready.value, producer, retainsCells, projected: null });
        }
      }
      if (call.destination === null) continue;
      const place = mir.places[call.destination];
      if (place === undefined) continue;
      const destination = place.base;
      let trackedStatic = false;
      if (destination.kind === "static" && hasTrackedStatics) {
        const kind = staticValueKind(deps, place.storage);
        const cut = accountFailure(account);
        if (cut !== null) return cut;
        trackedStatic = kind === "reference" || kind === "reference-optional";
      }
      if (!trackedStatic && destination.kind !== "local") continue;
      const local = destination.kind === "local" ? destination.local : null;
      const arrayResult = local !== null && arrayLocals?.has(local) === true;
      if (local !== null && !arrayResult) {
        if (objectValues === null) continue;
        const holding = chargeWork(account, 1);
        if (holding !== null) return holding;
        if (!objectValues.has(local)) continue;
      }
      const ready = createdCompletionSource(deps, call, selected, "return", "created-call-result");
      if (ready.kind !== "complete") return ready;
      if (ready.value === null) continue;
      const retainsCells = ready.value.origin === "created-call-result";
      if (arrayResult && ready.value.presentCreated) completedArray = true;
      if (retainsCells && !appliesCompletionFields && (trackedStatic || local !== null && objectValues?.has(local) === true)) {
        const offered = observeCompletion(selected, "return");
        if (offered !== null) return offered;
      }
      const producer = rememberCompleted(call, block, ready.value, createdReturns === null ? "new-index" : "existing-index");
      if (typeof producer !== "number") return producer;
      createdReturns ??= new Map();
      createdReturns.set(block, { ...ready.value, producer, retainsCells, projected: null });
    }
  }
  const admitDepth = (depth: number) => bounded("maximumProjectionDepth", depth);
  const callBindings = { lexical: tir.lexicalBindings, scopeOf: deps.bindingScopeOf };
  const createdProjection = completedArray && (projections !== null || hasHeldCalls);
  if (projections?.needsReferenceEffects === true && !referenceInput && !ownedProjection && !createdProjection)
    return bodyFrontier("A held projection needs its independently verified incoming reference.");
  if ((classAllocation || appliesCompletionFields || createdProjection) && !referenceInput && !ownedProjection) {
    const setup = chargeResultEntries(account, 3);
    if (setup !== null) return setup;
  }
  let projectionEffects = !classAllocation && !appliesCompletionFields && !referenceInput && !ownedProjection && !createdProjection && (arrays === null || projections === null) ? null
    : createProjectionEffects(deps, referenceFormals, referenceCaptures, referenceReceiver,
      arena.projections, admitRelations, admitDepth, callBindings);
  const localEffects = projectionEffects;
  const incomingReceiver = tir.receiver !== undefined
    && (projections !== null || hasHeldCalls || hasFieldPlacements || hasIncomingFieldCalls) ? receiverLocal : null;
  const incomingFormals = hasFieldFormals && (projections?.needsReferenceEffects === true || capturesFields) ? referenceFormals : null;
  const incomingCaptures = projections?.needsReferenceEffects === true || capturesFields ? referenceCaptures : null;
  const retainFieldEntry = (origins: OriginsId, path: ProjectionPathId, written: ProjectedStore): OriginsId | DataflowStop => {
    if (localEffects === null || values.kind !== "complete")
      return bodyFrontier("A conditional field write retains its original relative entry value.");
    const entry = localEffects.fieldAtEntry(path, origins, values.value, boundProducers, producers, admitUnion, projections?.writtenHolding ?? null,
      written.source.kind === "write" ? written.source.place : null);
    return typeof entry === "number" ? joinContents(entry, written.value) : entry;
  };
  const fieldFlow = localEffects === null || incomingReceiver === null && incomingFormals === null && incomingCaptures === null && !classAllocation && !appliesCompletionFields && !hasFieldPlacements && (projections === null && !tracksAppliedFields && !hasHeldCalls
    || referenceAllocations === null && (createdReturns === null || objectValues === null) && projections?.caught !== true) ? null
    : projectedFields(mir, account, projections, empty, (field, bindings, storage) => {
      const kind = fieldHolding(valueKind(deps, storage));
      const stopped = accountFailure(account);
      if (stopped !== null) return stopped;
      if (!trackedFieldHolding(kind))
        return { kind: "complete", value: null };
      const key = deps.initializerFieldKeyOf(account, field);
      if (key.kind !== "complete") return key;
      if (key.value === null) return bodyFrontier("An initialized field retains its actual checked key.");
      const retained = chargeResultEntries(account, 9);
      return retained ?? { kind: "complete", value: {
        decision: { key: key.value, primary: field.owner, origins: [{ kind: "declared", declaration: field.owner }],
          selectedDeclarations: [field.owner], bindings, location: { kind: "data", receiver: "by-reference", check: { kind: "none" } },
          read: null, write: storage, getter: null, setter: null },
        getter: null, setter: null,
      } };
    }, localEffects.heldFieldPath, retainFieldEntry,
    storage => {
      const kind = fieldHolding(valueKind(deps, storage));
      const stopped = accountFailure(account);
      return stopped ?? (kind === "reference" || kind === "reference-optional");
    }, path => {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const field = arena.projections[path];
      if (field?.id !== path || field.parent !== null || field.projection.kind !== "field") return null;
      const decision = field.projection.member.decision;
      if (decision.primary === null || decision.location.kind !== "data" || decision.location.receiver !== "by-reference") return null;
      const storage = decision.write ?? decision.read;
      if (storage === null) return null;
      const stopped = chargeWork(account, 1);
      if (stopped !== null) return stopped;
      const term = deps.typeOf(storage);
      if (term.kind !== "optional" && !(term.kind === "intrinsic" && term.intrinsic === "absence")) return null;
      const owned = deps.authoredInstanceField(account, decision.primary, null);
      if (owned.kind !== "complete") return owned;
      if (owned.value !== "instance") return null;
      return "absent";
    }, absentFieldValue);
  if (fieldFlow !== null && fieldFlow.kind !== "complete") return fieldFlow;
  const localFields = fieldFlow?.value ?? null;
  const finiteIncomingWrites = incomingReceiver !== null || projections?.writtenHolding != null || hasHeldCalls;
  const inputFields = incomingReceiver === null && incomingFormals === null && incomingCaptures === null ? null
    : localFields?.incoming(incomingReceiver, incomingFormals, valueEntries, localOrigins, incomingCaptures, capturedEntries, finiteIncomingWrites) ?? null;
  if (inputFields !== null && inputFields.kind !== "complete") return inputFields;
  const boundarySetup = hasOpenCalls ? chargeResultEntries(account, 3) : null;
  if (boundarySetup !== null) return boundarySetup;
  const transport = hasOpenCalls ? openCallTransport(deps, input, producers, boundaries, contexts, admitRelations, firstScalarArray, endScalarArrays,
    signature, capturedEntries) : null;
  const values = valueOrigins(deps, originRows);
  if (values.kind !== "complete") return values;
  let fieldAbsence: OriginsId | null = hasAbsence ? absent : null;
  function absentFieldValue(): OriginsId | DataflowStop {
    if (fieldAbsence !== null) return fieldAbsence;
    if (values.kind !== "complete") return values;
    const value = absenceValueOrigins(deps, values.value, admitUnion);
    if (typeof value === "number") fieldAbsence = value;
    return value;
  }
  const firstLocalProducer = producers.length;
  const firstLocalBound = boundProducers.length;
  const callLocations = prepareCallCaptures(deps, input, arena, source.value, solved.value.entry, solved.value.reachable,
    solved.value.calls, capturedLocals, cellLocals, bounded, contextReferences);
  if (callLocations.kind !== "complete") return callLocations;
  contextReferences = callLocations.value.references;
  const firstAppliedField = cells.length;
  const appliedProjections = !appliesCompletionFields || createdReturns === null || localEffects === null ? null
    : bindCompletionProjections(account, execution, createdReturns, cells, localEffects.resultPath, admitRelations);
  if (appliedProjections !== null) return appliedProjections;
  if (appliesCompletionFields && createdUnwinds !== null && localEffects !== null) {
    const applied = bindCompletionProjections(account, execution, createdUnwinds, cells, localEffects.resultPath, admitRelations);
    if (applied !== null) return applied;
  }
  const heldPath = (operation: Extract<MirTerminator, { readonly kind: "call" }>, summary: Summary, root: IncomingValue, path: ProjectionPathId) => {
    if (localEffects === null) return bodyFrontier("A finite field write requires its actual caller projection.");
    const view = callFieldView(deps, operation, root.kind, root.kind === "receiver" ? 0 : root.index);
    return localEffects.callerPath(summary.arena.projections, path, view, null);
  };
  type StoredBinding = BoundProducerId | Map<OriginsId, BoundProducerId>;
  let storedCalls: Map<BlockId, Map<BoundProducerId, StoredBinding>> | null = null;
  const storedValue: ReadStoredValue = (operation, application, value, returned, thrown, boundary) => {
    const debit = chargeWork(account, 4);
    if (debit !== null) return debit;
    const site = application.at;
    const summary = application.source;
    const source = value.producer;
    if (site.execution !== execution || site.point.statement !== null || mir.blocks[site.point.block]?.terminator !== operation
      || value.at !== site || value.context !== application.context || source.owner.kind !== "summary" || source.owner.key !== summary.key
      || summary.key.kind !== "body")
      return bodyFrontier("A stored call value retains the actual applied operation and body-qualified producer.");
    for (const completion of [returned, thrown]) {
      if (completion === null) continue;
      const matched = admitCreatedCompletion(deps, completion, completion.exit, summary, value, site, application.context);
      if (typeof matched !== "boolean") return matched;
      if (matched) return completion.producer;
    }
    const target = value.callableReceiver;
    const receiver = target === undefined ? null : appliedStoredOrigins(deps, operation, application, target, values.value, admitUnion,
      boundary, storedValue, returned, thrown);
    if (receiver !== null && typeof receiver !== "number") return receiver;
    const entries = storedCalls?.get(site.point.block);
    const binding = entries?.get(source.producer);
    const existing = typeof binding === "number" ? binding : receiver === null ? undefined : binding?.get(receiver);
    if (existing !== undefined) return existing;
    const read = chargeWork(account, 2);
    if (read !== null) return read;
    const row = summary.arena.boundProducers[source.producer];
    const selected = row?.id === source.producer ? summary.arena.producers[row.producer] : undefined;
    const role = calleeValueRole(summary, selected);
    if (role !== "value" && role !== "open")
      return bodyFrontier("A stored call value requires its actual materialized value producer.");
    const retained = admitRelations(2, receiver === null ? 2 : 3) ?? chargeResultEntries(account, 3 + (entries === undefined ? 2 : 0)
      + (storedCalls === null ? 1 : 0) + (receiver !== null && binding === undefined ? 2 : 0));
    if (retained !== null) return retained;
    const id = producerId(producers.length);
    const bound = boundProducerId(boundProducers.length);
    producers.push({ id, path: null, kind: "stored-call-value", at: operation.tir, block: site.point.block, callee: summary.key,
      source: source.producer, completion: completionOriginAt(summary.key.execution.instance.body, selected),
      ...(receiver === null ? {} : { callableReceiver: receiver }) });
    boundProducers.push({ id: bound, producer: id, bindings: tir.lexicalBindings, context: valueContextId(0) });
    const group = entries ?? new Map<BoundProducerId, StoredBinding>();
    if (entries === undefined) (storedCalls ??= new Map()).set(site.point.block, group);
    if (receiver === null) group.set(source.producer, bound);
    else if (binding instanceof Map) binding.set(receiver, bound);
    else group.set(source.producer, new Map([[receiver, bound]]));
    return bound;
  };
  const needsStoredValues = hasHeldCalls || hasTrackedStatics || hasCapturedCells || appliesCompletionFields || appliesCallbacks || suspensions !== null;
  const hasPreparedOrigins = arrays !== null || createdReturns !== null || needsStoredValues || createdUnwinds !== null
    || immutableOperations !== null || formedHandles !== null || solved.value.nativeContentWrites !== null;
  const referenceProof = hasPreparedOrigins ? chargeResultEntries(account, 1) : null;
  if (referenceProof !== null) return referenceProof;
  const tracksDrives = (receivesHandles || formsDeferred) && suspensions !== null;
  const escaped = tracksDrives && localFields === null ? exposedLocals(mir, account) : null;
  if (escaped !== null && escaped.kind !== "complete") return escaped;
  const preparedReferenceOrigins = !hasPreparedOrigins ? null
    : { arrayStages: arrays, returns: createdReturns, immutableOperations, formedHandles, ...(hasHeldCalls ? { heldPath } : {}),
      ...(needsStoredValues ? { storedValue } : {}),
      ...(solved.value.nativeContentWrites === null ? {} : { nativeContentWrites: solved.value.nativeContentWrites }),
      ...(createdUnwinds === null ? {} : { unwinds: createdUnwinds }), ...(suspensions === null ? {} : { suspensions }),
      ...(tracksDrives ? { driveExposures: localFields?.exposed ?? escaped?.value ?? null } : {}) };
  const localSubjects = boundProducers.length - firstLocalBound;
  const callbacks: Extract<CallbackExchange, { readonly kind: "known" }>[] = [];
  const retention: ValueRetention[] = [];
  let suspends = false;
  let returnAssigned: ReadonlySet<number> | null = null;
  let unwindAssigned: ReadonlySet<number> | null = null;
  const writeInventory = chargeResultEntries(account, 3);
  if (writeInventory !== null) return writeInventory;
  const cellWrites = new Map<number, OriginsId>();
  const normalContents = new Map<number, OriginsId>();
  const unwindContents = new Map<number, OriginsId>();
  let resultOrigins = empty;
  let thrownOrigins = empty;
  let returnedFields: CompletedFields | null | undefined;
  let thrownFields: CompletedFields | null | undefined;
  let incomingExits: Map<BoundProducerId, IncomingFieldExits> | null = null;
  let sawReturnedFields = false;
  let sawUnwoundFields = false;
  const retainIncomingExit = (exit: "return" | "unwind", state: ProjectedState): DataflowStop | null => {
    if (!finiteIncomingWrites) return null;
    const sawExit = exit === "return" ? sawReturnedFields : sawUnwoundFields;
    const stop = localFields?.eachIncoming(inputFields?.value ?? null, state, (entry, fields, initial) => {
      if (fields.size === 0 && incomingExits === null) return null;
      const work = chargeWork(account, 2);
      if (work !== null) return work;
      const actual = arena.origins[entry];
      const producer = actual?.kind === "complete" && !actual.includesAbsence && actual.producers.length === 1 ? actual.producers[0] : undefined;
      if (producer === undefined) return bodyFrontier("A completed incoming field retains its exact original reference.");
      let row = incomingExits?.get(producer);
      if (row === undefined) {
        if (fields.size === 0) return null;
        const retained = chargeResultEntries(account, incomingExits === null ? 3 : 2);
        if (retained !== null) return retained;
        row = { returned: undefined, unwound: undefined };
        (incomingExits ??= new Map()).set(producer, row);
      }
      const target = exit === "return" ? "returned" : "unwound";
      const merged = joinCompletionFields(account, row[target] ?? (sawExit ? initial : undefined), fields, joinContents,
        (path, written) => retainFieldEntry(entry, path, written));
      if (merged.kind !== "complete") return merged;
      row[target] = merged.value;
      return null;
    }) ?? null;
    if (stop !== null) return stop;
    if (exit === "return") sawReturnedFields = true;
    else sawUnwoundFields = true;
    return null;
  };
  const admitUnion = (count: number, retain: boolean): DataflowStop | null => {
    const alternatives = bounded("maximumOriginAlternatives", count);
    if (alternatives !== null || !retain) return alternatives;
    const bound = bounded("maximumRelationalRecordsPerBody", 1, arena.cells.length + arena.boundProducers.length
        + arena.producers.length + arena.contexts.length + arena.origins.length + arena.boundaries.length + arena.projections.length)
      ?? bounded("maximumRelationalReferencesPerBody", count, contextReferences);
    if (bound !== null) return bound;
    contextReferences += count;
    return null;
  };
  const joinContents = (before: OriginsId, after: OriginsId) => joinOrigins(deps, values.value, before, after, admitUnion);
  const initializationPoints: InitializationPoint[] = [];
  const initializationState: InitializationRow[] = [];
  const need = (cell: number, point: MirPoint, witness: Extract<InitializationPoint, { readonly kind: "need" }>["witness"],
    assigned: ReadonlySet<number>): DataflowStop | null => recordInitializationPoint(deps, initializationPoints, initializationState,
      { kind: "need", at: { kind: "body", execution, point, edge: null }, cell, witness }, boundarySlots, assigned);
  let currentOrigins: readonly OriginsId[] = localOrigins;
  let currentFields: ProjectedState = null;
  const retainAcrossSuspension = (term: MirTerminator, point: MirPoint, site: ReachedSuspension): DataflowStop | null => {
    const target: EscapeTarget = { kind: "suspension", at: { kind: "node", node: { kind: "body", value: term.tir } } };
    const held = retainSuspensionSurvivors(deps, input, site, currentOrigins,
      origins => retainValue(deps, execution, term, point, target, origins, arena, retention, copiedEntries));
    if (held === null) suspends = true;
    return held;
  };
  const referenceRead: ReferenceRead | null = projections === null && !hasStringSlots ? null : (place, state, fields, text) => {
    const prior = chargeWork(account, 1);
    if (prior !== null) return prior;
    if (text !== null) {
      if (text.origins !== null) return text.origins;
      const keep = admitRelations(2, 2) ?? chargeResultEntries(account, 2);
      if (keep !== null) return keep;
      const producer = producerId(producers.length);
      const bound = boundProducerId(boundProducers.length);
      producers.push({ id: producer, path: null, kind: "immutable-string-read", at: text.at, place });
      boundProducers.push({ id: bound, producer, bindings: tir.lexicalBindings, context: valueContextId(0) });
      const origins = exactValueOrigins(deps, values.value, bound, admitUnion, text.optional);
      if (typeof origins === "number") text.origins = origins;
      return origins;
    }
    if (projections === null) return bodyFrontier("A reference field read requires its selected projection.");
    const saved = projections.refined?.get(place);
    if (saved !== undefined) {
      const origins = requirePresent(state[saved], { owner: "analyses/body", query: null, origin: null,
        message: "A refined operand retains its actual saved local." });
      return presentOrigins(deps, values.value, origins, admitUnion);
    }
    const projection = projections.places.get(place);
    if (projection === undefined || projectionEffects === null)
      return bodyFrontier("A reference field operand retains its actual admitted projection.");
    let opened: OriginsId | null = null;
    if (projection.kind === "field" && localFields !== null) {
      const loaded = localFields.content(fields, projection);
      if (loaded.kind !== "complete") return loaded;
      if (typeof loaded.value === "number") return loaded.value;
      if (loaded.value === "absent") return absentFieldValue();
      if (loaded.value === "uninitialized") return empty;
      if (loaded.value === "unknown") return bodyFrontier("A held reference field needs its actual completed projected contents.");
      if (typeof loaded.value === "object") opened = loaded.value.value;
    }
    const receiver = requirePresent(state[projection.holder], { owner: "analyses/body", query: null, origin: null,
      message: "A reference field retains its actual receiver slot." });
    const value = projectionEffects.value(projection, receiver, values.value, boundProducers, producers, admitUnion);
    return opened === null || typeof value !== "number" ? value : joinContents(value, opened);
  };
  const originsOf = (operand: MirOperand): OriginsId | DataflowStop =>
    operandOrigins(input, constantOrigins, currentOrigins, operand, storageSlots, projections, referenceRead, currentFields);
  const projectAppliedValue: ReadAppliedValue<ProjectedState> = (fields, call, summary, producer, path, actual, holding) => {
    const effects = projectionEffects;
    if (effects === null) return bodyFrontier("An applied projected entry requires its actual caller reference inventory.");
    let opened: OriginsId | null = null;
    const saved = producer.kind === "receiver" && call.callee.kind === "indirect" ? call.callee.operand : null;
    const place = saved?.kind === "place" ? saved.place : holding;
    const projected = effects.appliedValue(call, summary, producer, path, actual, values.value, boundProducers, producers, admitUnion,
      fields === null || localFields === null || place === null ? null : identify => {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        if (directReceiverField(summary, path, "entry") === null) return null;
        const loaded = localFields.contentAt(fields, place, saved === null ? null : "callable-receiver", identify);
        if (loaded.kind !== "complete") return loaded;
        if (typeof loaded.value === "number") return loaded.value;
        if (loaded.value === "absent") return absentFieldValue();
        if (loaded.value === "uninitialized") return empty;
        if (loaded.value === "unknown") return bodyFrontier("An applied field read needs its actual completed projected contents.");
        if (typeof loaded.value === "object") opened = loaded.value.value;
        return null;
      });
    return opened === null || typeof projected !== "number" ? projected : joinContents(projected, opened);
  };
  let callableOrigins: Map<BlockId, Map<number, OriginsId>> | null = null;
  const codeValue: ReadCodeValue = (statement, block, position) => {
    const read = chargeWork(account, 2);
    if (read !== null) return read;
    const points = callableOrigins?.get(block);
    const existing = points?.get(position);
    if (existing !== undefined) return existing;
    const fields = chargeWork(account, 3);
    if (fields !== null) return fields;
    const value = statement.value;
    if (value.kind !== "closure" || value.captures.length !== 0 || value.instance.bindings.kind !== "parametric"
      || deps.nativeFacts.nativeCallableCreation !== "native-value" || statement.tir.body !== tir.body
      || mir.blocks[block]?.statements[position] !== statement)
      return bodyFrontier("A native code Origin requires its actual capture-free closure formation.");
    const growth = admitRelations(2, 2) ?? chargeResultEntries(account, 3 + (points === undefined ? 2 : 0) + (callableOrigins === null ? 1 : 0));
    if (growth !== null) return growth;
    const producer = producerId(producers.length);
    const bound = boundProducerId(boundProducers.length);
    producers.push({ id: producer, path: null, kind: "code-value", at: statement.tir, block, statement: position, creator: value.instance.body });
    boundProducers.push({ id: bound, producer, bindings: tir.lexicalBindings, context: valueContextId(0) });
    const origins = exactValueOrigins(deps, values.value, bound, admitUnion);
    if (typeof origins !== "number") return origins;
    if (points === undefined) (callableOrigins ??= new Map()).set(block, new Map([[position, origins]]));
    else points.set(position, origins);
    return origins;
  };
  const flow = effectsReady && (hasReference || hasOptional || hasThrownReference || suspensions !== null || solved.value.hasValueCalls || cellLocals.length !== 0) ? solveValueOrigins(deps, input, arena, values.value, constantOrigins, initialOrigins,
    localOrigins, solved.value.reachable, admitUnion, callLocations.value.calls, cellLocals, solved.value.calls,
    storageSlots, staticCallees, projections, objectValues, transport, preparedReferenceOrigins, immutable, prepareReceived, referenceRead, projectAppliedValue, codeValue, referenceAllocations,
    localFields, inputFields?.value ?? null, solved.value.hasValueCalls ? (producer, boundary, includesAbsence) => {
      if (producer === null) return unknownValueOrigins(deps, values.value, boundary, includesAbsence, admitUnion);
      const room = admitRelations(1, 2) ?? chargeResultEntries(account, 2);
      if (room !== null) return room;
      const bound = boundProducerId(boundProducers.length);
      boundProducers.push({ id: bound, producer, bindings: tir.lexicalBindings, context: valueContextId(0) });
      return openValueOrigins(deps, values.value, bound, boundary, includesAbsence, admitUnion);
    } : null) : null;
  if (flow !== null && flow.kind !== "complete") return flow;
  const handles = formedHandles;
  const awaited: AwaitAssignments | null = flow === null || handles === null && receivedHandles === null ? null : (block, term, exit, before) => {
    const read = chargeWork(account, 5);
    if (read !== null) return read;
    const state = flow.value.exit[block];
    if (state == null || suspensions?.get(block)?.term !== term)
      return bodyFrontier("An await uses the stable input at its own reached suspension.");
    const value = operandOrigins(input, constantOrigins, state.origins, term.operand, storageSlots, projections, referenceRead, state.projected ?? null);
    return typeof value === "number" ? awaitedExitAssigned(deps, mir, arena, value, handles, receivedHandles, exit, before, calledSlot) : value;
  };
  const deferred = solved.value.kind === "reached" ? solved.value.assign(awaited) : null;
  if (deferred !== null && deferred.kind !== "complete") return deferred;
  const assignments = solved.value.kind === "assigned" ? solved.value.entry : requirePresent(deferred?.value, {
    owner: "analyses/body", query: null, origin: tir.root.origin, message: "A suspension retains its completed assignment solution." });
  let causalNeed: CallError | null = null;
  let directFailures: Map<NodeId, UninitializedRead> | null = null;
  let placedFailure: PlacedInitializationRead | null = null;
  const absorbTaint = (assigned: AssignedState, local: number): boolean => {
    if (assigned.taint === null) return false;
    const cause = unwrittenCause(assigned, local);
    if (cause === null) return false;
    causalNeed ??= cause;
    return true;
  };
  const eachFieldInput = (origins: Origins | undefined, visit: (subject: FieldInputSubject, prefix: ProjectionPathId | null) => DataflowStop | null): DataflowStop | null => {
    if (origins?.kind !== "complete" || origins.producers.length === 0 && !origins.includesAbsence)
      return bodyFrontier("A field requirement needs the complete set of actual incoming object producers.");
    for (let index = 0; index < origins.producers.length; index++) {
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const id = origins.producers[index];
      const bound = id === undefined ? undefined : boundProducers[id];
      const producer = bound === undefined ? undefined : producers[bound.producer];
      if (producer?.kind !== "parameter" && producer?.kind !== "receiver"
        && !(producer?.kind === "capture" && capturedEntries[producer.index] !== undefined))
        return bodyFrontier("A field requirement needs its actual receiver, supplied formal or lexical entry value.");
      const keep = chargeResultEntries(account, 1);
      if (keep !== null) return keep;
      const stop = visit(producer.kind === "receiver" ? { kind: "receiver" } : { kind: producer.kind, index: producer.index }, producer.path);
      if (stop !== null) return stop;
    }
    return null;
  };
  const read = (operand: MirOperand, site: TirSyntaxOccurrence | NodeId | undefined, assigned: AssignedState, point: MirPoint): DataflowStop | null => {
    const admission = chargeWork(account, 1);
    if (admission !== null) return admission;
    if (operand.kind === "constant") return null;
    let witness = requirePresent(typeof site === "number" ? source.value.get(site) : site, {
      owner: "analyses/body", query: null, origin: null, message: "A verified read retains its actual source occurrence." });
    for (;;) {
      if (witness.kind === "ParenthesizedExpression" || witness.kind === "AsExpression" || witness.kind === "TypeAssertionExpression"
        || witness.kind === "SatisfiesExpression" || witness.kind === "NonNullExpression") {
        const step = chargeWork(account, 1);
        if (step !== null) return step;
        witness = witness.expression;
      } else if (witness.kind === "BinaryExpression" && witness.tsonic.role === "sequence") {
        const step = chargeWork(account, 1);
        if (step !== null) return step;
        witness = witness.right;
      } else break;
    }
    const node = witness.id;
    const projection = projections?.places.get(operand.place);
    if (projection?.value === "write-only") return bodyFrontier("A write-only field place cannot supply a value operand.");
    const slot = projection?.holder ?? readSlot(mir, operand.place, storageSlots);
    const local = typeof slot === "number" ? slot : slot.root;
    const present = assigned.written.has(local);
    const owned = present && projection?.kind === "field" ? localFields?.read(currentFields, projection) : undefined;
    if (owned !== undefined && owned.kind !== "complete") return owned;
    if (owned?.value === "unknown" && effectsReady)
      return bodyFrontier("A returned reference field needs its actual completed projected exit contents.");
    if (owned?.value === "uninitialized") {
      const retained = recordUninitializedField(deps, directFailures, node, operand.place, witness.origin);
      if (retained.kind !== "complete") return retained;
      directFailures = retained.value;
      effectsReady = false;
      return null;
    }
    const unavailable = !present && !absorbTaint(assigned, local);
    const cell = unavailable ? capturedLocals.get(local)?.cell ?? staticCell(local) : null;
    if (unavailable && cell === null) {
      const retained = recordUninitializedRead(deps, mir, directFailures, node, local, witness.origin);
      if (retained.kind !== "complete") return retained;
      directFailures = retained.value;
      effectsReady = false;
      return null;
    }
    if (effectsReady) {
      if (projection !== undefined && projection.value !== "inline-scalar" && present && owned?.value !== "initialized") {
        const effect = requirePresent(projectionEffects ?? undefined, { owner: "analyses/body", query: null, origin: witness.origin,
          message: "A held projection read requires its actual read effect inventory." });
        const held = requirePresent(arena.origins[requirePresent(currentOrigins[local], { owner: "analyses/body", query: null,
          origin: witness.origin, message: "A held receiver requires its actual local Origins." })], { owner: "analyses/body",
          query: null, origin: witness.origin, message: "A held reference requires its actual Origins row." });
        const read = effect.observe("read", projection, held, boundProducers, producers);
        if (read !== null) return read;
        if (owned?.value === "incoming" && projection.kind === "field") {
          const required = eachFieldInput(held, (subject, prefix) => {
            const path = effect.remember({ kind: "field", member: projection.member }, prefix);
            if (typeof path !== "number") return path;
            const retained = chargeResultEntries(account, 5);
            if (retained !== null) return retained;
            return recordInitializationPoint(deps, initializationPoints, initializationState, {
              kind: "field-need", at: { kind: "body", execution, point, edge: null }, subject, path, place: operand.place,
              witness: { read: { kind: "body", value: { body: tir.body, node } }, via: [] },
            }, [], assigned.written);
          });
          if (required !== null) return required;
        }
      }
    }
    if (cell === null || !effectsReady) return null;
    const retained = chargeResultEntries(account, 2);
    return retained ?? need(cell, point, { read: { kind: "body", value: { body: tir.body, node } }, via: [] }, assigned.written);
  };
  const sourceTransport = (operation: Extract<MirTerminator, { readonly kind: "call" }>): TirSelectedArguments => {
    const node = callSource(operation.tir);
    if (operation.callee.kind === "construction") {
      const plan = classConstructionOf(node);
      const target = plan?.decision.target;
      if (target?.kind === "declared" && plan !== null)
        return { arguments: plan.arguments, parameters: target.parameters, signature: target.signature };
      return bodyFrontier("A construction call retains its actual source argument transport and target signature.");
    }
    const application = selectedSourceApplication(node);
    if (application === null)
      return bodyFrontier("A selected direct call retains its actual source application and argument occurrences.");
    return { arguments: application.arguments, parameters: application.callee.decision.parameters,
      signature: application.callee.decision.completion.signature };
  };
  const readCallArgument = (operation: Extract<MirTerminator, { readonly kind: "call" }>, sourceArguments: readonly TirArgument[],
    index: number, assigned: AssignedState, point: MirPoint, retain?: (operand: MirOperand | null) => DataflowStop | null): DataflowStop | null => {
    const operand = callArgumentInput(deps, operation, index);
    if (operand !== null && operand.kind !== "place" && operand.kind !== "constant") return operand;
    const argument = sourceArguments[index];
    if (argument?.kind !== "provided" || argument.parameter !== index)
      return bodyFrontier("A selected fixed argument retains its actual provided occurrence and formal declaration.");
    const stopped = operand === null ? null : read(operand, argument.expression, assigned, point);
    if (stopped !== null) return stopped;
    return effectsReady ? retain?.(operand) ?? null : null;
  };
  const callCells = (operation: Extract<MirTerminator, { readonly kind: "call" }>, summary: Summary, captures: readonly CallCaptureTransport[],
    returned: CreatedReturn | null, unwound: CreatedCompletion<"unwind"> | null,
    formed: FormedHandle | null): SummaryApplicationInput["cells"] | DataflowStop => {
    if (formed !== null) {
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
      if (formed.cells !== null) return formed.cells;
    }
    const cells: SummaryApplicationInput["cells"][number][] = [];
    for (const cell of summary.arena.cells) {
      const work = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (work !== null) return work;
      if (!effectsReady && cell.role.kind === "projected") continue;
      const actual = callCellBinding(operation, summary, cell.id, captures, staticCallees, returned, unwound);
      if (actual === undefined) return bodyFrontier("A selected callee cell requires its actual static, capture or created-cell binding.");
      cells.push(actual);
    }
    if (formed !== null && effectsReady) {
      const keep = chargeResultEntries(account, 1);
      if (keep !== null) return keep;
      formed.cells = cells;
    }
    return cells;
  };
  type DrivenInput = { readonly handle: FormedHandle; readonly operand: MirOperand };
  const consumeField = (summary: Summary, requiredPath: ProjectionPathId, view: ReferenceArgumentView | null,
    operand: Extract<MirOperand, { readonly kind: "place" }>, capture: InputKey | undefined, driven: boolean,
    original: InitializationWitness, sourceRow: () => DataflowResult<number>, assigned: AssignedState, point: MirPoint, site: MirTerminator): DataflowStop | null => {
    if (localEffects === null) return bodyFrontier("A field requirement needs its actual held reference and field path.");
    const selected = summary.arena.projections[requiredPath];
    if (selected?.projection.kind !== "field" || selected.projection.member.decision.read === null)
      return bodyFrontier("A field requirement retains its exact applied field.");
    let mapped: ProjectionPathId | null = null;
    const identify = (): ProjectionPathId | DataflowStop => {
      if (mapped !== null) return mapped;
      const image = localEffects.callerPath(summary.arena.projections, requiredPath, view, null);
      if (typeof image === "number") mapped = image;
      return image;
    };
    if (driven && (capture === undefined || localFields === null))
      return bodyFrontier("A driven field requirement needs the evaluated binding of the actual formed handle.");
    const sampled = capture === undefined ? undefined : localFields?.readInput(currentFields, operand.place, capture, identify);
    if (sampled !== undefined && sampled.kind !== "complete") return sampled;
    const live = !driven ? localFields?.readPathAt(currentFields, operand.place, identify) : undefined;
    if (live !== undefined && live.kind !== "complete") return live;
    const status = sampled?.value.status ?? live?.value;
    if (status === "initialized" || status === "initialized-relative") return null;
    if (status === "unknown") return bodyFrontier("A field requirement needs its actual completed projected contents.");
    if (status === "uninitialized") {
      const field = selected.projection.member.decision.primary;
      if (selected.parent === null && field !== null && capture === undefined) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const origins = originsOf(operand);
        if (typeof origins !== "number") return origins;
        const outside = outsideAllocatedField(deps, arena, createdReturns, origins, field);
        if (typeof outside !== "boolean") return outside;
        if (outside) return null;
      }
      if (placedFailure === null) {
        const origin = deps.sourceOriginOf(account, original.read);
        if (origin.kind !== "complete") return origin;
        if (origin.value === null) return bodyFrontier("An unmet field requirement retains its original qualified read.");
        const retained = chargeResultEntries(account, 1);
        if (retained !== null) return retained;
        placedFailure = { node: site.tir, point, origin: origin.value };
      }
      effectsReady = false;
      return null;
    }
    if (!effectsReady) return null;
    const originRead = chargeWork(account, 1);
    if (originRead !== null) return originRead;
    const origins = sampled === undefined ? originsOf(operand) : sampled.value.entry;
    if (origins === null) return bodyFrontier("A driven incoming field needs its captured entry subject.");
    if (typeof origins !== "number") return origins;
    const holding = arena.origins[origins];
    if (summary.key.kind === "body" && summary.key.execution === execution) return null;
    const route = chargeWork(account, original.via.length);
    if (route !== null) return route;
    if (original.via.some(entry => entry.key.kind === "body" && entry.key.execution === execution)) return null;
    const source = sourceRow();
    if (source.kind !== "complete") return source;
    return eachFieldInput(holding, (subject, prefix) => {
      const path = prefix === null ? identify() : localEffects.callerPath(summary.arena.projections, requiredPath, view, prefix);
      if (typeof path !== "number") return path;
      const retained = chargeWork(account, original.via.length + 1) ?? chargeResultEntries(account, original.via.length + 5);
      if (retained !== null) return retained;
      return recordInitializationPoint(deps, initializationPoints, initializationState, {
        kind: "field-need", at: { kind: "body", execution, point, edge: null }, subject, path, place: null,
        witness: { read: original.read, via: [{ key: summary.key, row: source.value }, ...original.via] },
      }, [], assigned.written);
    });
  };
  const absentFieldInput = (arguments_: readonly ValueArgument[] | null, index: number): boolean | DataflowStop => {
    if (arguments_ === null) return false;
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const slot = arguments_[index];
    return slot?.kind === "provided" && slot.origins === absent;
  };
  const callNeeds = (summary: Summary, rows: readonly BoundInitializationRow[], operation: Extract<MirTerminator, { readonly kind: "call" }>,
    bindings: SummaryApplicationInput["cells"], assigned: AssignedState, point: MirPoint, site: MirTerminator, driven: DrivenInput | null,
    possiblyAbsent: readonly ValueArgument[] | null): DataflowStop | null => {
    let witnessRows: Map<InitializationPoint, number> | null = null;
    const sourceRow = (point: InitializationPoint): DataflowResult<number> => {
      if (witnessRows === null) {
        const setup = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
        if (setup !== null) return setup;
        witnessRows = new Map();
        for (let index = 0; index < summary.initialization.rows.length; index += 1) {
          const work = chargeWork(account, 1);
          if (work !== null) return work;
          const source = requirePresent(summary.initialization.rows[index], { owner: "analyses/body", query: null, origin: operation.origin,
            message: "A verified summary retains every actual initialization row." });
          const sourcePoint = requirePresent(summary.initialization.points[source.point], { owner: "analyses/body", query: null, origin: operation.origin,
            message: "A verified initialization row retains its actual point." });
          if (source.cell !== null || sourcePoint.kind !== "need" && sourcePoint.kind !== "field-need") continue;
          const growth = chargeResultEntries(account, 1);
          if (growth !== null) return growth;
          witnessRows.set(sourcePoint, index);
        }
      }
      return { kind: "complete", value: requirePresent(witnessRows.get(point), { owner: "analyses/body", query: null,
        origin: operation.origin, message: "An applied need retains its actual source summary read-point row." }) };
    };
    for (const row of rows) {
      const work = chargeWork(account, 1);
      if (work !== null) return work;
      if (row.point.kind === "field-need" && row.condition.alternatives.length === 0) {
        const paid = chargeWork(account, 2);
        if (paid !== null) return paid;
        const incoming = row.point.subject;
        if (incoming.kind === "parameter") {
          const absentInput = absentFieldInput(possiblyAbsent, incoming.index);
          if (typeof absentInput !== "boolean") return absentInput;
          if (absentInput) continue;
        }
        const view = callFieldView(deps, operation, incoming.kind, incoming.kind === "receiver" ? 0 : incoming.index);
        if (view === "outside") continue;
        if (view !== null && "kind" in view) return view;
        const lexical = driven === null && incoming.kind === "capture" ? capturedFieldInput(deps, operation, incoming.index) : null;
        if (lexical !== null && lexical.kind !== "complete") return lexical;
        const actual = driven === null && incoming.kind === "parameter" ? scalarArgument(deps, operation, incoming.index) : null;
        if (actual !== null && actual.kind !== "complete") return actual;
        const savedReceiver = driven === null && incoming.kind === "receiver" && operation.callee.kind === "indirect" ? operation.callee.operand : null;
        const operand: MirOperand | null = savedReceiver ?? (driven !== null ? driven.operand : lexical !== null
          ? { kind: "place", place: lexical.value.place } : actual === null ? operation.receiver : actual.value);
        if (operand?.kind !== "place" || localEffects === null)
          return bodyFrontier("A field requirement needs its actual held reference and field path.");
        const capture = incoming.kind === "capture" ? undefined : driven?.handle.inputs?.get(incoming.kind === "receiver" ? "receiver" : incoming.index);
        const required = consumeField(summary, row.point.path, view,
          operand, savedReceiver === null ? capture : "callable-receiver", driven !== null || savedReceiver !== null, row.point.witness, () => sourceRow(row.point), assigned, point, site);
        if (required !== null) return required;
        continue;
      }
      if (row.point.kind !== "need" || row.condition.alternatives.length !== 0) continue;
      const read = chargeWork(account, 3);
      if (read !== null) return read;
      const sourceCell = requirePresent(summary.initialization.cells[row.point.cell], { owner: "analyses/body", query: null, origin: operation.origin,
        message: "An applied need retains its actual source cell selector." });
      const binding = requirePresent(bindings[sourceCell], { owner: "analyses/body", query: null, origin: operation.origin,
        message: "An applied need retains its actual caller cell binding." });
      if (binding.kind !== "cell") return bodyFrontier("An applied need requires a real caller location.");
      const local = requirePresent(cellLocals[binding.index], { owner: "analyses/body", query: null, origin: operation.origin,
        message: "An applied need retains its actual executing local." });
      if (assigned.written.has(local) || absorbTaint(assigned, local)) continue;
      const incoming = capturedLocals.get(local)?.cell ?? staticCell(local);
      if (incoming === null) {
        if (placedFailure === null) {
          const retained = chargeResultEntries(account, 1);
          if (retained !== null) return retained;
          placedFailure = { node: site.tir, point, origin: site.origin };
        }
        effectsReady = false;
        return null;
      }
      if (!effectsReady) continue;
      const source = sourceRow(row.point);
      if (source.kind !== "complete") return source;
      const witness = row.point.witness;
      const state = sourceNeedAssigned(deps, summary, source.value, cell => {
        const bound = bindings[cell];
        const local = bound?.kind === "cell" ? cellLocals[bound.index] : undefined;
        return local === undefined ? bodyFrontier("A read point retains its actual bound sibling cell.") : { kind: "complete", value: local };
      }, assigned.written);
      if (state.kind !== "complete") return state;
      const growth = chargeWork(account, witness.via.length + 1) ?? chargeResultEntries(account, witness.via.length + 2);
      if (growth !== null) return growth;
      const propagated = need(incoming, point, { read: witness.read, via: [{ key: summary.key, row: source.value }, ...witness.via] }, state.value);
      if (propagated !== null) return propagated;
    }
    return null;
  };
  const boundCallNeeds = (summary: Summary, operation: Extract<MirTerminator, { readonly kind: "call" }>,
    bindings: SummaryApplicationInput["cells"], assigned: AssignedState, point: MirPoint, site: MirTerminator, driven: DrivenInput | null): DataflowStop | null => {
    const bound = bindCallInitialization(deps, operation, summary, arena, bindings);
    return bound.kind === "complete" ? callNeeds(summary, bound.value, operation, bindings, assigned, point, site, driven, null) : bound;
  };
  for (const block of mir.blocks) {
    const blockWork = chargeWork(account, 1);
    if (blockWork !== null) return blockWork;
    if (solved.value.reachable[block.id] !== true) continue;
    if (assignments[block.id] === null) continue;
    if (effectsReady && flow?.value.entry[block.id] === null) continue;
    if (effectsReady) currentOrigins = flow === null ? localOrigins : requirePresent(flow.value.entry[block.id]?.origins, {
      owner: "analyses/body", query: null, origin: block.origin, message: "A reached block retains its actual solved value-flow entry." });
    currentFields = flow?.value.entry[block.id]?.projected ?? null;
    let assigned = assignedEntry(assignments, block.id);
    let position = 0;
    for (const row of block.statements) {
      const statementWork = chargeWork(account, 4) ?? chargeResultEntries(account, 3);
      if (statementWork !== null) return statementWork;
      const statement = requirePresent(row, { owner: "analyses/body", query: null, origin: null,
        message: "A verified block retains its actual statement." });
      const operands = statementOperands(statement);
      let index = 0;
      for (const operand of operands) {
        const site = source.value.get(statement.tir.node);
        const result = read(operand, statement.kind === "array-element" || statement.kind === "initialize-property" ? site : operandSite(site, index, false), assigned,
          { block: block.id, statement: position });
        if (result !== null) return result;
        index += 1;
      }
      const projection = statement.kind === "assign" ? projections?.places.get(statement.place) : undefined;
      const inline = statement.kind === "assign" ? inlineSlotOf(storageSlots, statement.place) : null;
      let storedValue: OriginsId | null = null;
      if (statement.kind === "assign" && inline !== null) {
        const base = mir.places[statement.place]?.base;
        const target = base?.kind === "place" ? source.value.get(base.tir.node) : undefined;
        const owner = mir.locals[inline.root];
        if (target?.kind !== "ElementAccessExpression" || owner === undefined || localOwnershipOfMir(owner.mode) !== "body")
          return bodyFrontier("A fixed tuple slot store needs its actual index and owned product location.");
        const held = read({ kind: "place", place: statement.place }, target.expression, assigned, { block: block.id, statement: position });
        if (held !== null) return held;
        if (effectsReady && inline.kind === "string") {
          const transferred = transferValue(deps, input, constantOrigins, initialOrigins, currentOrigins, statement, arrays, storageSlots,
            projections, referenceRead, currentFields, codeValue, block.id, position, values.value, admitUnion);
          if (transferred.kind !== "complete") return transferred;
          currentOrigins = transferred.value;
        }
      } else if (effectsReady && statement.kind === "assign" && projection !== undefined) {
        if (statement.value.kind !== "use")
          return bodyFrontier("A held projection write requires its actual assigned value and projection inventory.");
        const receiver = currentOrigins[projection.holder];
        const held = receiver === undefined ? undefined : arena.origins[receiver];
        if (held === undefined) return bodyFrontier("A held projection write requires its actual receiver Origins.");
        const incoming = originsOf(statement.value.operand);
        if (typeof incoming !== "number") return incoming;
        storedValue = incoming;
        if (projection.value === "write-only") {
          const work = chargeWork(account, 1);
          if (work !== null) return work;
          const written = arena.origins[incoming];
          if (written?.kind !== "complete" || !written.includesAbsence || written.producers.length !== 0) {
            const writable = projection.kind === "field" ? localFields?.writableHolding(currentFields, projection) : undefined;
            if (writable !== undefined && writable.kind !== "complete") return writable;
            if (writable?.value !== true) return bodyFrontier("A stored reference requires its actual field retention and projected Origins.");
          }
        }
        const owned = projection.kind === "field" ? localFields?.read(currentFields, projection) : undefined;
        if (owned !== undefined && owned.kind !== "complete") return owned;
        if (projection.value !== "inline-scalar" && (owned === undefined || owned.value === "outside" || owned.value === "incoming" || owned.value === "initialized-relative")) {
          if (projectionEffects === null) return bodyFrontier("A shared projection requires its actual receiver effects.");
          const reference = projection.kind === "field" && (projection.value === "reference" || projection.value === "reference-optional"
            || projection.value === "write-only");
          const observed = projectionEffects.observe("write", projection, held, boundProducers, producers, !reference || incoming === empty ? null
            : (producer, path) => {
              const retained = chargeResultEntries(account, 2);
              if (retained !== null) return retained;
              return retainValue(deps, execution, statement, { block: block.id, statement: position },
                producer.kind === "receiver" ? { kind: "receiver", path } : { kind: producer.kind, index: producer.index, path },
                incoming, arena, retention, copiedEntries);
            });
          if (observed !== null) return observed;
        }
      } else if (effectsReady && statement.kind === "assign") {
        const value = statement.value;
        const tuple = value.kind === "aggregate" && value.aggregate.kind === "tuple";
        if (value.kind !== "use" && value.kind !== "closure" && value.kind !== "address-of" && !tuple
          && (value.kind !== "unary" && value.kind !== "binary" && value.kind !== "convert"
          || value.operation.decision.kind !== "selected" || value.operation.decision.execution.kind !== "pure"))
          return bodyFrontier("BodyAnalysis requires the actual selected operation effect and Origins transport.");
        const place: Extract<MirOperand, { readonly kind: "place" }> = { kind: "place", place: statement.place };
        const local = rootSlot(mir, statement.place, storageSlots);
        const capture = capturedLocals.get(local);
        const transferred = transferValue(deps, input, constantOrigins, initialOrigins, currentOrigins, statement, arrays, storageSlots,
          projections, referenceRead, currentFields, codeValue, block.id, position, values.value, admitUnion);
        if (transferred.kind !== "complete") return transferred;
        currentOrigins = transferred.value;
        const staticTarget = staticCell(local);
        const storedOrigins = capture === undefined && staticTarget === null ? empty : originsOf(place);
        if (typeof storedOrigins !== "number") return storedOrigins;
        if (capture !== undefined) {
          const retained = recordCellWrite(deps, capture.cell, storedOrigins, cellWrites, values.value, admitUnion);
          if (retained !== null) return retained;
          const escaped = retainValue(deps, execution, statement, { block: block.id, statement: position },
            { kind: "capture", index: capture.index, path: null }, storedOrigins, arena, retention, copiedEntries);
          if (escaped !== null) return escaped;
        }
        if (staticTarget !== null) {
          const retained = recordCellWrite(deps, staticTarget, storedOrigins, cellWrites, values.value, admitUnion);
          if (retained !== null) return retained;
        }
      }
      if (effectsReady && statement.kind !== "assign" && (hasReference || hasOptional)) {
        const transferred = transferValue(deps, input, constantOrigins, initialOrigins, currentOrigins, statement, arrays, storageSlots,
          projections, referenceRead, currentFields, codeValue, block.id, position, values.value, admitUnion);
        if (transferred.kind !== "complete") return transferred;
        currentOrigins = transferred.value;
      }
      if (localFields !== null) {
        const next = localFields.statement(currentFields, statement, block.id, position, operand => storedValue ?? originsOf(operand), joinContents,
          (first, second) => disjointAllocations(deps, arena, currentOrigins[first], currentOrigins[second]), currentOrigins,
          transport === null ? null : (value, visit) => visitValueSubjects(deps, arena.origins, value, visit));
        if (next.kind !== "complete") return next;
        currentFields = next.value;
      }
      const next = transferAssigned(mir, statement, assigned, account, storageSlots);
      const transferStop = accountFailure(account);
      if (transferStop !== null) return transferStop;
      assigned = next;
      position += 1;
    }
    const terminatorWork = chargeWork(account, 3) ?? chargeResultEntries(account, 2);
    if (terminatorWork !== null) return terminatorWork;
    const terminator = block.terminator;
    if (terminator.kind === "call") {
      const callRead = chargeWork(account, 1);
      if (callRead !== null) return callRead;
      const reached = selectedCallAt(solved.value.calls, block.id);
      const formed = isHandleFormation(reached) ? reached : null;
      const selected = isHandleFormation(reached) ? reached.computation : reached;
      const point = { block: block.id, statement: null };
      const joinedPlacement = terminator.callee.kind === "body" && terminator.callee.completion === "join";
      if (effectsReady && joinedPlacement) {
        const paid = chargeWork(account, 5) ?? chargeResultEntries(account, 3);
        if (paid !== null) return paid;
        const prepared = suspensions?.get(block.id);
        if (!tir.asynchronous || prepared?.term !== terminator)
          return bodyFrontier("A joined initializer requires the suspension edges of its actual enclosing body.");
        const held = retainAcrossSuspension(terminator, point, prepared);
        if (held !== null) return held;
      }
      if (formed !== null && terminator.unwind.kind === "escape" && effectsReady) {
        const initialized = cellMustAtExit(deps, boundarySlots, assigned.written, unwindAssigned);
        if (initialized.kind !== "complete") return initialized;
        unwindAssigned = initialized.value;
        const receiver = retainIncomingExit("unwind", currentFields);
        if (receiver !== null) return receiver;
        if (flow !== null) {
          const state = requirePresent(flow.value.exit[block.id] ?? undefined, { owner: "analyses/body", query: null, origin: terminator.origin,
            message: "The escaping edge of handle formation retains its entering storage contents." });
          const contents = collectExitContents(deps, state.origins, localOrigins, state.contents, cellLocals, boundarySlots.length, unwindContents, values.value, admitUnion);
          if (contents !== null) return contents;
        }
      }
      if (isOpenCall(selected)) {
        const site = selected.kind === "property-call" ? selected.receiverNode
          : terminator.callee.kind === "indirect" ? terminator.callee.resolution.operand
          : bodyFrontier("A callable-value obligation retains the actual MIR callee and operand.");
        const readTarget = read(selected.operand, site, assigned, point);
        if (readTarget !== null) return readTarget;
        const actual = selected.kind === "property-call" ? null : sourceTransport(terminator);
        const contextRoom = !effectsReady ? null : admitRelations(0, terminator.arguments.length)
          ?? chargeResultEntries(account, 3 + 2 * terminator.arguments.length);
        if (contextRoom !== null) return contextRoom;
        const argumentOrigins: ValueArgument[] = [];
        for (let index = 0; index < terminator.arguments.length; index += 1) {
          const paid = chargeWork(account, 1);
          if (paid !== null) return paid;
          const argument = terminator.arguments[index];
          const source = actual?.arguments[index];
          if (argument?.kind === "omitted") {
            if (source?.kind !== "omitted") return bodyFrontier("An open callable retains its actual omitted formal.");
            if (effectsReady) argumentOrigins.push({ kind: "omitted" });
            continue;
          }
          if (argument?.kind !== "value" || argument.passing !== "by-value" || actual !== null && (source === undefined || source.kind === "omitted"))
            return bodyFrontier("An open callable retains its actual evaluated value argument.");
          const readArgument = read(argument.operand, source?.kind === "provided" ? source.expression : terminator.tir.node, assigned, point);
          if (readArgument !== null) return readArgument;
          if (!effectsReady) continue;
          const value = originsOf(argument.operand);
          if (typeof value !== "number") return value;
          argumentOrigins.push({ kind: "provided", origins: value });
        }
        if (!effectsReady) continue;
        const readEffect = chargeWork(account, 3) ?? chargeResultEntries(account, 3);
        if (readEffect !== null) return readEffect;
        const output = transport?.valueAt(terminator);
        if (output == null || transport === null)
          return bodyFrontier("An actual indirect call needs its settled open result and throw Origins.");
        const target = originsOf(selected.operand);
        if (typeof target !== "number") return target;
        const context: ValueContext = { id: output.context, receiver: selected.kind === "property-call" ? target : null, arguments: argumentOrigins, captures: [] };
        contexts[context.id] = context;
        const exchange = selected.kind === "property-call" ? null : transport.recordExchange({ kind: "direct", output, subject: target, signature: selected.signature.id,
          provided: selected.provided, at: { kind: "body", execution, point, edge: null }, context, firstLocalBound }, arena,
        callback => {
          const before = recordInitializationPoint(deps, initializationPoints, initializationState,
            { kind: "before", at: callback.at, subject: callback.subject }, boundarySlots, assigned.written);
          if (before !== null) return before;
          callbacks.push(callback);
          return null;
        });
        if (exchange !== null) return exchange;
        const retained = transport.retainOpenInputs(output, context, arena, (origins, boundary) => retainValue(deps, execution, terminator, point, { kind: "external", boundary }, origins,
          arena, retention, copiedEntries));
        if (retained !== null) return retained;
        if (terminator.unwind.kind === "escape") {
          const initialized = cellMustAtExit(deps, boundarySlots, assigned.written, unwindAssigned);
          if (initialized.kind !== "complete") return initialized;
          unwindAssigned = initialized.value;
          const unwound = joinOrigins(deps, values.value, thrownOrigins, output.thrown, admitUnion);
          if (typeof unwound !== "number") return unwound;
          thrownOrigins = unwound;
          const retained = retainValue(deps, execution, terminator, point, { kind: "throw" }, output.thrown, arena, retention, copiedEntries);
          if (retained !== null) return retained;
        }
        continue;
      }
      if (terminator.callee.kind === "indirect") {
        const paid = chargeWork(account, 1);
        if (paid !== null) return paid;
        const readTarget = read(terminator.callee.operand, terminator.callee.resolution.operand, assigned, point);
        if (readTarget !== null) return readTarget;
      }
      const ordinaryCall = terminator.callee.kind === "direct" || terminator.callee.kind === "virtual" || terminator.callee.kind === "indirect";
      const setter = terminator.callee.kind === "accessor" && terminator.callee.role === "setter";
      const least = isLeastCall(selected);
      const summary = least || isCallError(selected) ? null : selected;
      let fieldInitialization = false;
      let construction: TirSelectedArguments | null = null;
      if (terminator.receiver !== null) {
        const paid = chargeWork(account, 1);
        if (paid !== null) return paid;
        const seen = read(terminator.receiver, terminator.tir.node, assigned, point);
        if (seen !== null) return seen;
      }
      if (terminator.callee.kind === "construction") {
        const paid = chargeWork(account, 2);
        if (paid !== null) return paid;
        if (terminator.receiver?.kind !== "place") return bodyFrontier("A construction call requires its actual receiver place.");
        fieldInitialization = isFieldInitialization(mir, terminator.destination);
        if (!fieldInitialization) construction = sourceTransport(terminator);
      }
      if ((!effectsReady || least) && (ordinaryCall || construction !== null)) {
        const provided = least ? selected.execution.provided : isCallError(selected) ? selected.provided : selected.key.execution.provided;
        const source = (construction ?? sourceTransport(terminator)).arguments;
        for (let index = 0; index < provided; index += 1) {
          const stopped = readCallArgument(terminator, source, index, assigned, point);
          if (stopped !== null) return stopped;
        }
      }
      if ((!effectsReady || least) && setter) {
        const argument = scalarArgument(deps, terminator, 0);
        if (argument.kind !== "complete") return argument;
        const seen = read(argument.value, terminator.tir.node, assigned, point);
        if (seen !== null) return seen;
      }
      const callCaptures = capturesAt(callLocations.value.calls, block.id, terminator);
      for (let position = 0; position < callCaptures.length; position += 1) {
        const captureRead = chargeWork(account, 1);
        if (captureRead !== null) return captureRead;
        const capture = requirePresent(callCaptures[position], { owner: "analyses/body", query: null, origin: terminator.origin,
          message: "A body call retains its actual capture transport." });
        if (capture.kind === "value") {
          const stopped = read({ kind: "place", place: capture.place }, terminator.tir.node, assigned, point);
          if (stopped !== null) return stopped;
        }
      }
      if (summary === null) {
        if (effectsReady && formed !== null && least && terminator.destination !== null) {
          const reserve = chargeWork(account, 1) ?? chargeResultEntries(account, 3);
          if (reserve !== null) return reserve;
          const ready = formedHandles?.get(block.id);
          if (ready === undefined) return bodyFrontier("The least computation has a distinct reached handle-creation context.");
          const arguments_: ValueArgument[] = [];
          for (let index = 0; index < terminator.arguments.length; index += 1) {
            const take = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
            if (take !== null) return take;
            const argument = terminator.arguments[index];
            if (argument?.kind === "omitted") arguments_.push({ kind: "omitted" });
            else {
              if (argument?.kind !== "value") return bodyFrontier("A private handle creation requires its evaluated argument.");
              const actual = originsOf(argument.operand);
              if (typeof actual !== "number") return actual;
              arguments_.push({ kind: "provided", origins: actual });
            }
          }
          const receiver = callReceiverOrigins(deps, terminator, originsOf);
          if (receiver !== null && typeof receiver !== "number") return receiver;
          const captures = callCaptureBindings(deps, terminator, callCaptures, originsOf);
          if (captures.kind !== "complete") return captures;
          contexts[ready.context] = { id: ready.context, receiver, arguments: arguments_, captures: captures.value };
        }
        continue;
      }
      const createdReturn = createdReturns?.get(block.id) ?? null;
      const createdUnwind = createdUnwinds?.get(block.id) ?? null;
      const held = formed === null ? null : formedHandles?.get(block.id);
      const cellBindings = callCells(terminator, summary, callCaptures, createdReturn, createdUnwind, held ?? null);
      if ("kind" in cellBindings) return cellBindings;
      if (!effectsReady) {
        if (formed?.activation === "when-first-driven") continue;
        const unmet = boundCallNeeds(summary, terminator, cellBindings, assigned, point, terminator, null);
        if (unmet !== null) return unmet;
        continue;
      }
      const provided = summary.key.execution.provided;
      const selectedRest = terminator.callee.kind === "body" || terminator.callee.kind === "accessor" || terminator.callee.kind === "structural-property" || terminator.callee.kind === "iterator" ? null : terminator.callee.kind === "construction"
        ? construction?.parameters.at(-1) : (terminator.callee.kind === "virtual"
          ? terminator.callee.slot.decision : terminator.callee.resolution.decision).parameters.at(-1);
      let contextArguments = provided + (selectedRest?.kind === "array-rest" ? 1 : 0);
      if (terminator.callee.kind === "iterator" && terminator.arguments.length !== 0) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        if (terminator.arguments.at(-1)?.kind === "value") ++contextArguments;
      }
      let receiverPlace: PlaceId | null = null;
      const receiver = selectedReceiverOrigins(deps, terminator, summary, arena, operand => {
        if (terminator.callee.kind !== "indirect" && operand.kind === "place") receiverPlace = operand.place;
        return originsOf(operand);
      }, joinContents);
      if (receiver !== null && typeof receiver !== "number") return receiver;
      const references = contextArguments + (receiver === null ? 0 : 1);
      const openContext = summary.arena.boundaries.length === 0 ? null : transport?.contextOf(terminator) ?? null;
      if (openContext !== null && typeof openContext !== "number") return openContext;
      const bound = bounded("maximumRelationalRecordsPerBody", arena.cells.length + arena.boundProducers.length
        + arena.producers.length + arena.contexts.length + arena.origins.length + arena.boundaries.length + (openContext === null ? 1 : 0))
        ?? bounded("maximumRelationalReferencesPerBody", references, contextReferences);
      if (bound !== null) return bound;
      contextReferences += references;
      const growth = chargeWork(account, 1) ?? chargeResultEntries(account, 5);
      if (growth !== null) return growth;
      const arguments_: ValueArgument[] = [];
      let suppliedAbsence = false;
      const retainArgument = (origins: OriginsId): void => {
        suppliedAbsence ||= hasAbsence && origins === absent;
        arguments_.push({ kind: "provided", origins });
      };
      const entryBindings: ValueEntryBinding[] = [];
      const captureOrigins = (place: PlaceId) => originsOf({ kind: "place", place });
      const parameterOrigins = (index: number, resolve: ResolveIncoming) => {
        const operand = callArgumentInput(deps, terminator, index);
        if (operand === null) return resolve(empty, null);
        if (operand.kind !== "place" && operand.kind !== "constant") return operand;
        return resolve(originsOf(operand), operand.kind === "place" ? operand.place : null);
      };
      let hasFactorySubject = false;
      for (const bound of summary.arena.boundProducers) {
        const work = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
        if (work !== null) return work;
        const producer = summary.arena.producers[bound.producer];
        const role = calleeValueRole(summary, producer);
        if (role !== null) {
          hasFactorySubject ||= role === "handle";
          continue;
        }
        const actual = bindIncomingValue(deps, projectAppliedValue, currentFields, terminator, summary, producer, callCaptures, captureOrigins,
          parameterOrigins, receiver, receiverPlace, staticCallees, cellLocals, currentOrigins);
        if (typeof actual !== "number") return actual;
        entryBindings.push({ formal: bound.id, actual });
      }
      if (ordinaryCall || construction !== null) {
        const actual = construction ?? sourceTransport(terminator);
        const signatureRead = chargeWork(account, 1);
        if (signatureRead !== null) return signatureRead;
        const signature = deps.signatureOf(actual.signature);
        const signatureStop = accountFailure(account);
        if (signatureStop !== null) return signatureStop;
        for (let index = 0; index < signature.parameters.length; index += 1) {
          const argumentWork = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
          if (argumentWork !== null) return argumentWork;
          const parameter = requirePresent(signature.parameters[index], { owner: "analyses/body", query: null, origin: terminator.origin,
            message: "An actual fixed call retains every selected signature parameter." });
          if (parameter.kind === "rest") {
            const selected = actual.parameters[index];
            if (selected?.kind !== "array-rest" || selected.parameter !== index)
              return bodyFrontier("A native rest entry requires the actual passed array ABI operand.");
            const value = scalarArgument(deps, terminator, index);
            if (value.kind !== "complete") return value;
            const seen = read(value.value, terminator.tir.node, assigned, point);
            if (seen !== null) return seen;
            if (!effectsReady) break;
            const origins = originsOf(value.value);
            if (typeof origins !== "number") return origins;
            retainArgument(origins);
            continue;
          }
          if (index >= provided) {
            const sourceArgument = actual.arguments[index];
            if (sourceArgument?.kind !== "omitted" || sourceArgument.parameter !== index)
              return bodyFrontier("An omitted formal retains its exact selected omitted disposition.");
            arguments_.push({ kind: "omitted" });
            continue;
          }
          const readResult = readCallArgument(terminator, actual.arguments, index, assigned, point, argument => {
            const paid = chargeWork(account, 1);
            if (paid !== null) return paid;
            const mapping = actual.parameters[index];
            if (mapping?.kind !== "argument" && mapping?.kind !== "returned-location" && mapping?.kind !== "reference-argument"
              && mapping?.kind !== "converted-argument" && mapping?.kind !== "sum-argument"
              || mapping.parameter !== index || mapping.passing !== parameter.passing)
              return bodyFrontier("A provided formal retains its actual authored argument and selected component.");
            const origins = argument === null ? empty : originsOf(argument);
            if (typeof origins !== "number") return origins;
            retainArgument(origins);
            return null;
          });
          if (readResult !== null) return readResult;
        }
      }
      if (setter) {
        const argument = scalarArgument(deps, terminator, 0);
        if (argument.kind !== "complete") return argument;
        const seen = read(argument.value, terminator.tir.node, assigned, point);
        if (seen !== null) return seen;
        const actual = originsOf(argument.value);
        if (typeof actual !== "number") return actual;
        const retained = chargeResultEntries(account, 1);
        if (retained !== null) return retained;
        retainArgument(actual);
      }
      if (!effectsReady) {
        if (formed?.activation === "when-first-driven") continue;
        const unmet = boundCallNeeds(summary, terminator, cellBindings, assigned, point, terminator, null);
        if (unmet !== null) return unmet;
        continue;
      }
      if (held === undefined && terminator.destination !== null) return bodyFrontier("A handle formation retains its own bound context.");
      const context = held?.context ?? openContext ?? valueContextId(contexts.length);
      const environment = callCaptureBindings(deps, terminator, callCaptures, originsOf);
      if (environment.kind !== "complete") return environment;
      contexts[context] = { id: context, receiver, arguments: arguments_, captures: environment.value };
      if (formed !== null) {
        if (terminator.callee.kind !== "direct") return bodyFrontier("A qualified handle retains its actual source application.");
        if (formed.activation === "at-creation") {
          const unmet = boundCallNeeds(summary, terminator, cellBindings, assigned, point, terminator, null);
          if (unmet !== null) return unmet;
          const selected = chargeWork(account, 1);
          if (selected !== null) return selected;
          if (terminator.callee.resolution.activation === null) return bodyFrontier("An activated handle retains its selected body.");
        }
        continue;
      }
      const receivedProof = hasFactorySubject ? prepareReceived(block.id, summary) : null;
      if (receivedProof !== null && receivedProof.kind !== "complete") return receivedProof;
      const received = receivedProof?.value ?? null;
      const possiblyAbsent = suppliedAbsence ? arguments_ : null;
      const applied = applyScalarCall(deps, input, terminator, point, summary, arena, context, entryBindings, cellBindings,
        (access, parameter) => {
          if ("slot" in parameter.source && parameter.source.slot.kind === "parameter") {
            const absentInput = absentFieldInput(possiblyAbsent, parameter.source.slot.index);
            if (typeof absentInput !== "boolean") return absentInput;
            if (absentInput) return null;
          }
          const receiver = terminator.callee.kind === "indirect" ? terminator.callee.operand : hasPhysicalReceiver(terminator) ? terminator.receiver : null;
          if (receiver?.kind === "place"
            && "slot" in parameter.source && parameter.source.slot.kind === "receiver" && localFields !== null) {
            let bound = false;
            const paths = access === "read" ? parameter.source.reads.paths : parameter.source.writes.paths;
            for (const path of paths) {
              const paid = chargeWork(account, 2);
              if (paid !== null) return paid;
              const field = directReceiverField(summary, path, access);
              if (field === null) return bodyFrontier("An applied owned field effect retains its actual direct field.");
              let retained = appliedReceiverFields?.has(field) === true;
              if (!retained && access === "write") for (const cell of cellBindings) {
                const read = chargeWork(account, 1);
                if (read !== null) return read;
                const role = cell.kind === "held-projection" ? cell.cell.role : undefined;
                if (role?.kind === "projected" && role.path === path) {
                  retained = true;
                  break;
                }
              }
              if (!retained)
                return bodyFrontier("An applied owned field effect retains its actual direct field.");
              const admitted = terminator.callee.kind === "indirect" && localEffects !== null
                ? localFields.readInput(currentFields, receiver.place, "callable-receiver", () => localEffects.heldFieldPath(field))
                : localFields.readAt(currentFields, receiver.place, field);
              if (admitted.kind !== "complete") return admitted;
              const status = typeof admitted.value === "string" ? admitted.value : admitted.value.status;
              if (status === "outside" || status === "incoming" || status === "initialized-relative") {
                if (bound) return bodyFrontier("An applied owned field read retains the same actual receiver throughout its field paths.");
                break;
              }
              bound = true;
            }
            if (bound) return null;
          }
          if (projectionEffects === null) {
            const slot = "slot" in parameter.source ? parameter.source.slot : null;
            const mapping = slot?.kind === "parameter" ? selectedCallDecision(terminator.callee)?.parameters[slot.index] : undefined;
            if (!(slot?.kind === "receiver" && referenceReceiver) && !(slot?.kind === "parameter" && (arrays !== null || completedArray || mapping?.kind === "sum-argument")))
              return bodyFrontier("An applied field access has no verified caller reference producer.");
            const setup = chargeResultEntries(account, 3);
            if (setup !== null) return setup;
            projectionEffects = createProjectionEffects(deps, referenceFormals, referenceCaptures, referenceReceiver,
              arena.projections, admitRelations, admitDepth, callBindings);
          }
          const held = currentFields;
          let holding: PlaceId | null = null;
          if (localFields !== null && held !== null) {
            const source = parameter.source;
            if (!("slot" in source) && terminator.callee.kind === "body") {
              const read = chargeWork(account, 1);
              if (read !== null) return read;
              holding = callCaptures[source.index]?.place ?? null;
            } else if ("slot" in source && source.slot.kind === "parameter" && terminator.callee.kind !== "body") {
              const value = scalarArgument(deps, terminator, source.slot.index);
              if (value.kind !== "complete") return value;
              if (value.value.kind === "place") holding = value.value.place;
            }
          }
          const place = holding;
          return projectionEffects.call(terminator, access, parameter, summary, arena,
            localFields === null || held === null || place === null ? null : identify => {
              const load = localFields.readPathAt(held, place, identify);
              return load.kind === "complete" ? load.value === "initialized" || load.value === "uninitialized" : load;
            });
        }, createdReturn, createdUnwind, immutable, received, (target, root, subject, application) => {
          const value = appliedRetentionValue(deps, values.value, application, subject, createdReturn, createdUnwind, admitUnion);
          if (value === null) return null;
          if (typeof value !== "number") return value;
          return visitValueSubjects(deps, arena.origins, root, identity => {
            const debit = chargeWork(account, 2);
            if (debit !== null) return debit;
            const bound = boundProducers[identity];
            const actual = bound === undefined ? undefined : producers[bound.producer];
            if (actual?.kind !== "parameter" && actual?.kind !== "receiver" && actual?.kind !== "capture") return null;
            if (projectionEffects === null) return bodyFrontier("An applied field retention requires its actual caller field correspondence.");
            const view = callFieldView(deps, terminator, target.kind, target.kind === "receiver" ? 0 : target.index);
            if (view === "outside") return null;
            const path = projectionEffects.callerPath(summary.arena.projections, target.path, view, actual.path);
            if (typeof path !== "number") return path;
            const retained = chargeResultEntries(account, 2);
            if (retained !== null) return retained;
            return retainValue(deps, execution, terminator, point,
              actual.kind === "receiver" ? { kind: "receiver", path } : { kind: actual.kind, index: actual.index, path },
              value, arena, retention, copiedEntries);
          });
        });
      if (applied.kind !== "complete") return applied;
      const boundary = transport?.forCall(block.id, terminator, summary, context) ?? noCallBoundary;
      if (typeof boundary !== "function") return boundary;
      const unmet = callNeeds(summary, applied.value.initialization, terminator, cellBindings, assigned, point, terminator, null, possiblyAbsent);
      if (unmet !== null) return unmet;
      if (!effectsReady) continue;
      if (applied.outcomes !== undefined) {
        const room = chargeResultEntries(account, 3);
        if (room !== null) return room;
        if (transport === null) return bodyFrontier("Applied callbacks require their source invocation transport.");
        const relayed = transport.relayExchanges(terminator, context, applied.outcomes, arena, firstLocalBound,
          value => storedValue(terminator, applied.value, value, createdReturn, createdUnwind, boundary),
          value => appliedStoredOrigins(deps, terminator, applied.value, value, values.value, admitUnion, boundary,
            storedValue, createdReturn, createdUnwind),
          (callback, before) => {
            const state = sourceNeedAssigned(deps, summary, before, source => {
              const binding = cellBindings[source];
              const local = binding?.kind === "cell" ? cellLocals[binding.index] : undefined;
              return local === undefined ? bodyFrontier("A before-call state needs its actual bound cell.") : { kind: "complete", value: local };
            }, assigned.written);
            if (state.kind !== "complete") return state;
            const stopped = recordInitializationPoint(deps, initializationPoints, initializationState,
              { kind: "before", at: callback.at, subject: callback.subject }, boundarySlots, state.value);
            if (stopped === null) callbacks.push(callback);
            return stopped;
          });
        if (relayed !== null) return relayed;
      }
      const captureRetention = (summary.arena.boundaries.length === 0 ? null : transport?.retainEffects(applied.value, arena, boundary))
        ?? retainCallCaptures(deps, input, terminator, point, applied.value, callCaptures, capturedLocals,
          arena, retention, copiedEntries, boundary, value => {
            if (value.kind === "caller") return appliedRetentionValue(deps, values.value, applied.value,
              value, createdReturn, createdUnwind, admitUnion);
            const producer = storedValue(terminator, applied.value, value.value, createdReturn, createdUnwind, boundary);
            return typeof producer !== "number" ? producer : exactValueOrigins(deps, values.value, producer, admitUnion);
          });
      if (captureRetention !== null) return captureRetention;
      if (summary.unwinds && terminator.unwind.kind === "escape") {
        const joinRoom = joinedPlacement ? chargeResultEntries(account, 1) : null;
        if (joinRoom !== null) return joinRoom;
        let thrownProducer: CompletionImage = joinedPlacement
          ? value => storedValue(terminator, applied.value, value, createdReturn, createdUnwind, boundary)
          : completionImage(createdUnwind ?? immutableOf(terminator, "unwind") ?? null, applied.value, boundary);
        if (applied.outcomes !== undefined) {
          const paid = chargeResultEntries(account, 2);
          if (paid !== null) return paid;
          thrownProducer = callbackCompletionImage(deps, applied.outcomes, thrownProducer,
            value => storedValue(terminator, applied.value, value, createdReturn, createdUnwind, boundary));
        }
        const callThrown = appliedOrigins(deps, values.value, applied.value.thrown, admitUnion, boundary, thrownProducer);
        if (typeof callThrown !== "number") return callThrown;
        const fields = localFields === null || !hasHeldCalls ? null
          : applyHeldExit(deps, terminator, applied.value, "unwind", currentFields, localFields, arena, currentOrigins, callCaptures,
            heldPath, values.value, admitUnion, boundary, value => storedValue(terminator, applied.value, value, createdReturn, createdUnwind, boundary));
        if (fields !== null && fields.kind !== "complete") return fields;
        const receiverExit = retainIncomingExit("unwind", fields === null ? currentFields : fields.value);
        if (receiverExit !== null) return receiverExit;
        if (localFields !== null) {
          let projected: CompletedFields | null = null;
          if (createdUnwind?.presentCreated === true && applied.value.completionValues.length !== 0) {
            const opened = localFields.rebind(null, "carried", "unknown");
            if (opened.kind !== "complete") return opened;
            const appliedFields = localFields.apply(opened.value, "carried", createdUnwind, applied.value, arena, "unwind",
              value => appliedStoredOrigins(deps, terminator, applied.value, value, values.value, admitUnion, boundary,
                storedValue, createdReturn, createdUnwind));
            if (appliedFields.kind !== "complete") return appliedFields;
            const payload = localFields.completed(appliedFields.value, "carried");
            if (payload.kind !== "complete") return payload;
            projected = payload.value;
          }
          const merged = localFields.mergeCompleted(thrownFields, projected, joinContents);
          if (merged.kind !== "complete") return merged;
          thrownFields = merged.value;
        }
        const joined = joinOrigins(deps, values.value, thrownOrigins, callThrown, admitUnion);
        if (typeof joined !== "number") return joined;
        thrownOrigins = joined;
        const exited = callExitAssigned(deps, mir, terminator, summary, assigned.written, "unwind", calledSlot);
        if (exited.kind !== "complete") return exited;
        const initialized = cellMustAtExit(deps, boundarySlots, exited.value, unwindAssigned);
        if (initialized.kind !== "complete") return initialized;
        unwindAssigned = initialized.value;
        if (flow !== null && cellLocals.length !== 0) {
          const contents = applyExitContents(deps, terminator, applied.value, cellLocals, "unwind", flow.value.exit[block.id], values.value,
            admitUnion, null, boundary, thrownProducer, arena, preparedReferenceOrigins?.storedValue, createdReturn, createdUnwind);
          if (contents.kind !== "complete") return contents;
          const collected = collectExitContents(deps, contents.value.origins, localOrigins, contents.value.contents,
            cellLocals, boundarySlots.length, unwindContents, values.value, admitUnion);
          if (collected !== null) return collected;
        }
        const retained = retainValue(deps, execution, terminator, point, { kind: "throw" }, callThrown, arena, retention, copiedEntries);
        if (retained !== null) return retained;
      }
      for (const write of applied.value.writes) {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const target = write.target.targets[0];
        const value = appliedStoredOrigins(deps, terminator, applied.value, write.value, values.value, admitUnion, boundary,
          preparedReferenceOrigins?.storedValue, createdReturn, createdUnwind);
        if (typeof value !== "number") return value;
        const previous = cellWrites.get(target.cell);
        const joined = previous === undefined ? value : joinOrigins(deps, values.value, previous, value, admitUnion);
        if (typeof joined !== "number") return joined;
        const growth = chargeResultEntries(account, previous === undefined ? 1 : 0);
        if (growth !== null) return growth;
        cellWrites.set(target.cell, joined);
      }
      const joinRoom = joinedPlacement ? chargeResultEntries(account, 1) : null;
      if (joinRoom !== null) return joinRoom;
      let returnedProducer: CompletionImage = joinedPlacement
        ? value => storedValue(terminator, applied.value, value, createdReturn, createdUnwind, boundary)
        : completionImage(createdReturn ?? immutableOf(terminator, "return") ?? null, applied.value, boundary);
      if (applied.outcomes !== undefined) {
        const paid = chargeResultEntries(account, 2);
        if (paid !== null) return paid;
        returnedProducer = callbackCompletionImage(deps, applied.outcomes, returnedProducer,
          value => storedValue(terminator, applied.value, value, createdReturn, createdUnwind, boundary));
      }
      if (received !== null) {
        const effects = terminator.destination === null ? null : bindReceivedEffects(deps, received, applied.value, cellLocals, null);
        if (effects !== null) return effects;
        const saved = receiveHandleContexts(deps, received, applied.value, arena, contexts, count => admitRelations(0, count),
          value => appliedOrigins(deps, values.value, value, admitUnion, boundary, null));
        if (saved !== null) return saved;
        returnedProducer = receivedImage(deps, received, applied.value, returnedProducer);
      }
      if (summary.returns && fieldInitialization) {
        const pay = chargeWork(account, 1);
        if (pay !== null) return pay;
        const target = receiver === null ? undefined : arena.origins[receiver];
        if (target?.kind !== "complete" || target.includesAbsence || target.producers.length === 0)
          return bodyFrontier("A placed field initialization requires its actual initialized reference receiver.");
      } else if (summary.returns && terminator.destination !== null) {
        const local = rootSlot(mir, terminator.destination, storageSlots);
        const capture = capturedLocals.get(local);
        const staticTarget = staticCell(local);
        if (capture === undefined && staticTarget === null) continue;
        const callResult = hasReference || hasOptional || returnedProducer !== null || applied.value.result.includesAbsence
          ? appliedOrigins(deps, values.value, applied.value.result, admitUnion, boundary, returnedProducer) : empty;
        if (typeof callResult !== "number") return callResult;
        if (capture !== undefined) {
          const retained = recordCellWrite(deps, capture.cell, callResult, cellWrites, values.value, admitUnion);
          if (retained !== null) return retained;
          const escaped = retainValue(deps, execution, terminator, point, { kind: "capture", index: capture.index, path: null },
            callResult, arena, retention, copiedEntries);
          if (escaped !== null) return escaped;
        }
        if (staticTarget !== null) {
          const retained = recordCellWrite(deps, staticTarget, callResult, cellWrites, values.value, admitUnion);
          if (retained !== null) return retained;
        }
      }
      continue;
    }
    if (terminator.kind === "check" || terminator.kind === "indexed-test") {
      const work = chargeWork(account, 3) ?? chargeResultEntries(account, 2);
      if (work !== null) return work;
      const place = mir.places[terminator.place];
      const syntax = source.value.get(terminator.tir.node);
      const point = { block: block.id, statement: null };
      if (place?.base.kind !== "checked") return bodyFrontier("A check must retain its actual selected view.");
      const operandCheck = place.base.projection.kind === "refined" && syntax !== undefined ? selectedOperandPresence(syntax) : undefined;
      let stopped: DataflowStop | null;
      if (terminator.kind === "indexed-test") {
        if (place.base.projection.kind !== "index" || !(syntax?.kind === "ForOfStatement" && syntax.tsonic.role === "indexed"
          || syntax?.kind === "ForInStatement" && syntax.tsonic.role === "property-keys"))
          return bodyFrontier("An indexed iteration test requires its actual admitted receiver and cursor.");
        stopped = read({ kind: "place", place: place.base.place }, syntax.expression, assigned, point)
          ?? read(place.base.projection.operand, syntax, assigned, point);
      } else if (place.base.projection.kind === "index" && syntax?.kind === "ElementAccessExpression" && projections?.places.has(place.id) === true) {
        stopped = read({ kind: "place", place: place.base.place }, syntax.expression, assigned, point)
          ?? read(place.base.projection.operand, syntax.argumentExpression, assigned, point);
      } else if (place.base.projection.kind === "refined" && (syntax?.kind === "CallExpression" ||
        syntax?.kind === "PropertyAccessExpression" || syntax?.kind === "ElementAccessExpression") && operandCheck?.result === place.storage) {
        const parent = mir.places[place.base.place];
        if (parent?.base.kind !== "local" || operandCheck.source !== parent.storage
          || place.base.tir.node !== syntax.id || place.base.tir.body !== tir.body)
          return bodyFrontier("A presence check retains its selected operand, source storage and result view.");
        if (projections?.refined?.has(place.id) !== true) {
          const carrier = valueKind(deps, place.storage);
          const cut = accountFailure(account);
          if (cut !== null) return cut;
          if (carrier !== "primitive") return bodyFrontier("A checked reference requires its actual held reference producer.");
        }
        const subject = syntax.kind === "CallExpression" && "stringSearch" in syntax.tsonic ? operandSite(syntax, 0, false) : syntax.expression;
        stopped = read({ kind: "place", place: place.base.place }, subject, assigned, point);
      } else if (place.base.projection.kind === "refined" &&
        (syntax?.kind === "PropertyAccessExpression" || syntax?.kind === "Identifier" && projections?.refined?.has(place.id) === true)
        && syntax.tsonic.role === "value"
        && syntax.tsonic.narrowing !== null && syntax.tsonic.narrowing.kind !== "identity" && mir.places[place.base.place]?.base.kind === "local") {
        stopped = read({ kind: "place", place: place.base.place }, syntax, assigned, point);
      } else if (place.base.projection.kind === "refined" && syntax?.kind === "Identifier" && syntax.tsonic.role === "value"
        && syntax.tsonic.resolution.kind === "local" && syntax.tsonic.narrowing?.kind === "narrowed") {
        const parent = mir.places[place.base.place];
        const local = parent?.base.kind === "local" ? mir.locals[parent.base.local] : undefined;
        const selected = syntax.tsonic.narrowing;
        const source = syntax.tsonic.resolution.local;
        if (local?.source?.body !== source.body || local.source.local !== source.local || local.storage !== selected.source
          || parent?.storage !== selected.source || selected.result !== place.storage
          || place.base.tir.node !== syntax.id || place.base.tir.body !== tir.body)
          return bodyFrontier("A narrowed pointer requires its actual local storage and selected present view.");
        const storage = deps.typeOf(selected.source);
        const cut = accountFailure(account);
        if (cut !== null) return cut;
        if (storage.kind !== "optional" || storage.value !== selected.result)
          return bodyFrontier("A narrowed pointer requires its actual optional storage and present carrier.");
        const present = deps.typeOf(selected.result);
        const refused = accountFailure(account);
        if (refused !== null) return refused;
        if (present.kind !== "pointer")
          return bodyFrontier("A narrowed pointer requires its actual optional storage and present carrier.");
        stopped = read({ kind: "place", place: place.base.place }, syntax, assigned, point);
      } else return bodyFrontier("A check requires its actual admitted typed receiver and index or selected narrowing.");
      if (stopped !== null) return stopped;
    }
    let operandIndex = 0;
    for (const operand of terminatorOperands(terminator)) {
      let site = source.value.get(terminator.tir.node);
      if (terminator.kind === "array-start") {
        const work = chargeWork(account, 1);
        if (work !== null) return work;
        const construction = site?.kind === "ArrayLiteralExpression" && site.tsonic.role === "value" ? site.tsonic.construction : null;
        const mapping = selectedSourceApplication(site)?.callee.decision.parameters.at(-1);
        const operation = mapping?.kind === "array-rest" ? mapping.plan.operation
          : construction?.kind === "decided" ? construction.decision.decision.operation : null;
        if (operation?.kind !== "exact-array-construction") return bodyFrontier("A range read retains its actual verified operand.");
        site = undefined;
        for (let index = 0; index < operation.parts.length; index += 1) {
          const work = chargeWork(account, 1);
          if (work !== null) return work;
          const part = operation.parts[index];
          if (part?.kind !== "spread") continue;
          site = source.value.get(part.source.node);
          break;
        }
      } else if ((terminator.kind === "yield" || terminator.kind === "delegate") && site?.kind === "YieldExpression") site = site.expression ?? undefined;
      else if (terminator.kind === "await" && site?.kind === "AwaitExpression") site = site.expression;
      else site = operandSite(site, operandIndex, terminator.kind === "switch" || terminator.kind === "absence-test");
      const result = read(operand, site, assigned,
        { block: block.id, statement: null });
      if (result !== null) return result;
      operandIndex += 1;
    }
    if (!effectsReady) continue;
    const event = terminator.kind === "await" || terminator.kind === "yield" || terminator.kind === "delegate";
    if (event) {
      const paid = chargeWork(account, 5) ?? chargeResultEntries(account, 4);
      if (paid !== null) return paid;
      const prepared = suspensions?.get(block.id);
      if (prepared === undefined || prepared.term !== terminator)
        return bodyFrontier("A reached suspension must retain the successor evidence for its own MIR position.");
      const point = { block: block.id, statement: null };
      if ((formsDeferred || mayReceiveDeferred && receivedHandles !== null) && terminator.kind !== "yield") {
        const read = chargeWork(account, 1);
        if (read !== null) return read;
        const source = terminator.kind === "await" ? terminator.operand : terminator.iterator;
        const operand = originsOf(source);
        if (typeof operand !== "number") return operand;
        const groups = flow?.value.exit[block.id]?.drives;
        const lookup = groups === undefined ? null : chargeWork(account, 2);
        if (lookup !== null) return lookup;
        const dormant = groups === undefined ? undefined : heldAt(mir, groups, source);
        const driven = enterHeldComputations(deps, arena, handles, receivedHandles, operand, dormant, (formed, summary) => {
          const pull = chargeWork(account, 1);
          if (pull !== null) return pull;
          const cells = formed.cells ?? callCells(formed.call, summary, [], createdReturns?.get(formed.block) ?? null,
            createdUnwinds?.get(formed.block) ?? null, formed);
          return "kind" in cells ? cells : boundCallNeeds(summary, formed.call, cells, assigned, point, terminator, { handle: formed, operand: source });
        }, handle => {
          const inspect = chargeWork(account, 2);
          if (inspect !== null) return inspect;
          const obligations = handle.effects?.needs;
          if (obligations === undefined) return bodyFrontier("A received handle retains its selected deferred effects.");
          const factory = handle.factory;
          const sourceRow = (selected: InitializationPoint): DataflowResult<number> => {
            const table = factory.initialization;
            for (let ordinal = 0; ordinal < table.rows.length; ordinal++) {
              const read = chargeWork(account, 4);
              if (read !== null) return read;
              const row = table.rows[ordinal];
              if (row?.cell === null && row.condition === 0 && table.points[row.point] === selected) return { kind: "complete", value: ordinal };
            }
            return bodyFrontier("A received read retains its independently applied factory row.");
          };
          for (let index = 0; index < obligations.length; index++) {
            const check = chargeWork(account, 5);
            if (check !== null) return check;
            const field = obligations[index];
            if (field === undefined) return bodyFrontier("A driven requirement has its actual held obligation.");
            if (field.kind === "cell") {
              const local = field.slot;
              if (assigned.written.has(local) || field.credited.has(local) || absorbTaint(assigned, local)) continue;
              const incoming = capturedLocals.get(local)?.cell ?? staticCell(local);
              if (incoming === null) {
                const origin = deps.sourceOriginOf(account, field.point.read);
                if (origin.kind !== "complete") return origin;
                if (origin.value === null) return bodyFrontier("An unmet driven cell retains its original qualified read.");
                const keep = chargeResultEntries(account, 1);
                if (keep !== null) return keep;
                placedFailure ??= { node: terminator.tir, point, origin: origin.value };
                effectsReady = false;
                break;
              }
              const row = sourceRow(field.point);
              if (row.kind !== "complete") return row;
              const before = creditAssigned(deps, assigned.written, field.credited);
              if (before.kind !== "complete") return before;
              const keep = chargeResultEntries(account, 3);
              if (keep !== null) return keep;
              const recorded = need(incoming, point, { read: field.point.read, via: [{ key: factory.key, row: row.value }] }, before.value);
              if (recorded !== null) return recorded;
              continue;
            }
            if (source.kind !== "place" || localEffects === null) return bodyFrontier("A delayed field requires its actual held object and source.");
            const input = field.input;
            const capture = handle.inputs?.get(input.kind === "receiver" ? "receiver" : input.kind === "capture" ? `capture:${input.index}` : input.index);
            const value = visitSavedFieldInputs(deps, factory, handle, input, subject => {
              const view = callFieldView(deps, handle.call, subject.kind, subject.kind === "receiver" ? 0 : subject.index);
              if (view === "outside") return null;
              if (view !== null && "kind" in view) return view;
              const keep = chargeResultEntries(account, 2);
              if (keep !== null) return keep;
              return consumeField(factory, field.path, view, source, capture, true, { read: field.read, via: [] },
                () => sourceRow(field), assigned, point, terminator);
            });
            if (value !== null) return value;
            if (!effectsReady) break;
          }
          return null;
        });
        if (driven !== null) return driven;
      }
      if (!effectsReady) continue;
      const held = retainAcrossSuspension(terminator, point, prepared);
      if (held !== null) return held;
    }
    const escapesExecution = terminator.kind === "array-start"
      ? terminator.extentFailure.kind === "escape" || terminator.allocationFailure.kind === "escape"
      : (terminator.kind === "throw" || terminator.kind === "invoke" || terminator.kind === "check" || terminator.kind === "unwind-propagate"
        || terminator.kind === "allocate-reference" || terminator.kind === "interpolate" || event)
        && terminator.unwind.kind === "escape";
    if (flow !== null && (terminator.kind === "return" || escapesExecution)) {
      const state = flow.value.exit[block.id];
      const origins = requirePresent(state?.origins, { owner: "analyses/body", query: null, origin: terminator.origin,
        message: "An actual finite exit retains its solved current cell values." });
      const contents = requirePresent(state?.contents, { owner: "analyses/body", query: null, origin: terminator.origin,
        message: "An actual finite exit retains its solved current cell contents." });
      const collected = collectExitContents(deps, origins, localOrigins, contents, cellLocals, boundarySlots.length,
        terminator.kind === "return" ? normalContents : unwindContents, values.value, admitUnion);
      if (collected !== null) return collected;
    }
    if (terminator.kind === "return") {
      const receiverExit = retainIncomingExit("return", currentFields);
      if (receiverExit !== null) return receiverExit;
      const state = cellMustAtExit(deps, boundarySlots, assigned.written, returnAssigned);
      if (state.kind !== "complete") return state;
      returnAssigned = state.value;
      if (localFields !== null) {
        const returned = terminator.value?.kind === "place"
          ? localFields.completed(flow?.value.exit[block.id]?.projected ?? null, terminator.value.place) : null;
        if (returned !== null && returned.kind !== "complete") return returned;
        const merged = localFields.mergeCompleted(returnedFields, returned?.value ?? null, joinContents);
        if (merged.kind !== "complete") return merged;
        returnedFields = merged.value;
      }
      if (terminator.value !== null) {
        const origins = originsOf(terminator.value);
        if (typeof origins !== "number") return origins;
        const joined = joinOrigins(deps, values.value, resultOrigins, origins, admitUnion);
        if (typeof joined !== "number") return joined;
        resultOrigins = joined;
        const retained = retainValue(deps, execution, terminator, { block: block.id, statement: null },
          { kind: "return" }, origins, arena, retention, copiedEntries);
        if (retained !== null) return retained;
      }
    } else if (escapesExecution) {
      const receiverExit = retainIncomingExit("unwind", currentFields);
      if (receiverExit !== null) return receiverExit;
      const unwound = terminator.kind === "await" && awaited !== null ? awaited(block.id, terminator, "unwind", assigned.written) : null;
      if (unwound !== null && unwound.kind !== "complete") return unwound;
      const state = cellMustAtExit(deps, boundarySlots, unwound?.value ?? assigned.written, unwindAssigned);
      if (state.kind !== "complete") return state;
      unwindAssigned = state.value;
      if (terminator.kind === "invoke" || terminator.kind === "interpolate" || terminator.kind === "check" || terminator.kind === "array-start" || terminator.kind === "allocate-reference") continue;
      if (localFields !== null) {
        const thrown = terminator.kind === "unwind-propagate" ? "carried"
          : terminator.kind === "throw" && terminator.operand.kind === "place" ? terminator.operand.place : null;
        const fields = thrown === null ? null : localFields.completed(currentFields, thrown);
        if (fields !== null && fields.kind !== "complete") return fields;
        const merged = localFields.mergeCompleted(thrownFields, fields?.value ?? null, joinContents);
        if (merged.kind !== "complete") return merged;
        thrownFields = merged.value;
      }
      const origins = terminator.kind === "throw" ? originsOf(terminator.operand) : event
        ? requirePresent(suspensions?.get(block.id)?.thrown ?? undefined, { owner: "analyses/body", query: null, origin: terminator.origin,
          message: "An escaping suspension failure retains its own thrown input." }) : flow?.value.exit[block.id]?.completion?.carried ?? empty;
      if (typeof origins !== "number") return origins;
      const joined = joinOrigins(deps, values.value, thrownOrigins, origins, admitUnion);
      if (typeof joined !== "number") return joined;
      thrownOrigins = joined;
      const retained = retainValue(deps, execution, terminator, { block: block.id, statement: null },
        { kind: "throw" }, origins, arena, retention, copiedEntries);
      if (retained !== null) return retained;
    }
  }
  if (!effectsReady) return initializationError(deps, execution, directFailures, placedFailure, (causalNeed ?? solved.value.error)?.grounds ?? []);
  const retained = collectRetainedValues(deps, retention);
  if (retained.kind !== "complete") return retained;
  const completion = chargeWork(account, boundarySlots.length + boundProducers.length)
    ?? chargeResultEntries(account, capturedEntries.length * 6 + staticCount + 3);
  if (completion !== null) return completion;
  const returns = returnAssigned !== null;
  if (returnAssigned !== null) {
    const returned = recordInitializationPoint(deps, initializationPoints, initializationState, { kind: "return" }, boundarySlots, returnAssigned);
    if (returned !== null) return returned;
  }
  if (unwindAssigned !== null) {
    const unwound = recordInitializationPoint(deps, initializationPoints, initializationState, { kind: "unwind" }, boundarySlots, unwindAssigned);
    if (unwound !== null) return unwound;
  }
  const written = collectCellWrites(deps, boundarySlots.length, cellWrites);
  if (written.kind !== "complete") return written;
  const unchanged = removeUnchangedContents(deps, normalContents, cellLocals, localOrigins, values.value)
    ?? removeUnchangedContents(deps, unwindContents, cellLocals, localOrigins, values.value);
  if (unchanged !== null) return unchanged;
  const completedProjections = finishCompletionProjections(account, execution, arena, cells, boundarySlots.length, resultOrigins,
    returnedFields, thrownOrigins, thrownFields, cells.length !== firstAppliedField, incomingExits, admitRelations);
  if (completedProjections.kind !== "complete") return completedProjections;
  const projectedCells = completedProjections.value;
  let summaryReturnContents: readonly Summary["contentsOnReturn"][number][] | null = null;
  let summaryUnwindContents: readonly Summary["contentsOnUnwind"][number][] | null = null;
  const normal = collectCellWrites(deps, boundarySlots.length, normalContents);
  if (normal.kind !== "complete") return normal;
  const unwound = collectCellWrites(deps, boundarySlots.length, unwindContents);
  if (unwound.kind !== "complete") return unwound;
  const summaryBoundCount = boundProducers.length - localSubjects;
  const projected = contexts.length === 1 ? null : chargeWork(account, formalCount + boundarySlots.length + summaryBoundCount)
    ?? chargeResultEntries(account, formalCount + boundarySlots.length + summaryBoundCount + 1);
  if (projected !== null) return projected;
  const subjectProjection = localSubjects === 0 || (boundProducers.length === firstLocalBound + localSubjects && boundaries.length === 0)
    ? null : projectSummarySubjects(deps, arena,
      { firstProducer: firstLocalProducer, firstBound: firstLocalBound, length: localSubjects }, retained.value);
  if (subjectProjection !== null && subjectProjection.kind !== "complete") return subjectProjection;
  const summarySubjects = subjectProjection?.value;
  if (projectedCells !== null && projectedCells.contents.length !== 0) {
    const length = normal.value.length + projectedCells.contents.length;
    const growth = chargeWork(account, length) ?? chargeResultEntries(account, length + 1);
    if (growth !== null) return growth;
    summaryReturnContents = [...normal.value, ...projectedCells.contents];
  }
  if (projectedCells?.unwound !== undefined) {
    const length = unwound.value.length + projectedCells.unwound.length;
    const growth = chargeWork(account, length) ?? chargeResultEntries(account, length + 1);
    if (growth !== null) return growth;
    summaryUnwindContents = [...unwound.value, ...projectedCells.unwound];
  }
  const summaryBindings = summarySubjects?.boundProducers ?? (contexts.length === 1 ? boundProducers : boundProducers.slice(0, summaryBoundCount));
  const summaryBoundaries = summarySubjects?.boundaries ?? boundaries;
  const callbackImage = callbacks.length === 0 && formedHandles === null && receivedHandles === null && summaryBoundaries.length === 0 ? null
    : projectSummaryContexts(deps, contexts, formedHandles?.size ?? 0, callbacks, receivedHandles, summaryBindings, localSubjects, summaryBoundaries, cells);
  if (callbackImage !== null && callbackImage.kind !== "complete") return callbackImage;
  const summaryArena = contexts.length === 1 && projectedCells === null ? arena : { ...arena,
    cells: projectedCells?.cells ?? cells.slice(0, boundarySlots.length),
    producers: summarySubjects?.producers ?? (contexts.length === 1 ? producers : producers.slice(0, producers.length - localSubjects)),
    boundProducers: summaryBindings,
    origins: summarySubjects?.origins ?? arena.origins, boundaries: callbackImage?.value.boundaries ?? summaryBoundaries,
    contexts: callbackImage?.value.contexts ?? [requirePresent(contexts[0],
      { owner: "analyses/body", query: null, origin: null, message: "A scalar boundary projection retains its actual entry context." })] };
  const summary: Summary = { key: { kind: "body", execution }, signature: tir.signature, arena: summaryArena,
    parameters: [], captures: [],
    result: resultOrigins, thrown: thrownOrigins, writes: written.value, retention: summarySubjects?.retention ?? retained.value,
    callbacks: callbackImage?.value.callbacks ?? callbacks,
    concurrentWrites: [], contentsOnReturn: summaryReturnContents ?? normal.value,
    contentsOnUnwind: summaryUnwindContents ?? unwound.value,
    returns, unwinds: unwindAssigned !== null,
    initialization: { cells: boundarySlots.map((_, index) => index), events: [], conditions: [{ alternatives: [] }, { alternatives: [[]] }],
      points: initializationPoints, rows: initializationState },
    completionValues: projectedCells?.results ?? [], suspends, bindingDependent: tir.dependence === "binding-dependent" };
  const completed = formedHandles === null && receivedHandles === null ? null
    : recordHandleCompletions(deps, mir, summary, formedHandles, receivedHandles, localSubjects, initializationPoints, initializationState, boundarySlots, calledSlot,
      local => capturedLocals.get(local)?.cell ?? staticCell(local),
      (call, computation, path, input) => {
        if (projectionEffects === null) {
          const setup = chargeResultEntries(account, 2);
          if (setup !== null) return setup;
          projectionEffects = createProjectionEffects(deps, referenceFormals, referenceCaptures, referenceReceiver,
            arena.projections, admitRelations, admitDepth, callBindings);
        }
        const view = callFieldView(deps, call, input.kind, input.kind === "receiver" ? 0 : input.index);
        return projectionEffects.callerPath(computation.arena.projections, path, view, null);
      });
  if (completed !== null) return completed;
  const effects: Summary["parameters"][number][] = [];
  const captureEffects: Summary["captures"][number][] = [];
  if (hasReceiver) {
    const read = effectPaths("read", "receiver", 0);
    if (read.kind !== "complete") return read;
    const write = effectPaths("write", "receiver", 0);
    if (write.kind !== "complete") return write;
    effects.push({ slot: { kind: "receiver" }, reads: read.value, writes: write.value });
  }
  for (let index = 0; index < signature.parameters.length; index += 1) {
    const read = effectPaths("read", "parameter", index);
    if (read.kind !== "complete") return read;
    const write = effectPaths("write", "parameter", index);
    if (write.kind !== "complete") return write;
    effects.push({ slot: { kind: "parameter", index }, reads: read.value, writes: write.value });
  }
  for (let index = 0; index < capturedEntries.length; index += 1) {
    const read = effectPaths("read", "capture", index);
    if (read.kind !== "complete") return read;
    const write = effectPaths("write", "capture", index);
    if (write.kind !== "complete") return write;
    captureEffects.push({ index, reads: read.value, writes: write.value });
  }
  const value: Summary = { ...summary, parameters: effects, captures: captureEffects };
  return { kind: "complete", value: { kind: "ok", value, diagnostics: [], emissions: [], positions: [{ position: { kind: "result" }, error: null }] } };

  function effectPaths(access: "read" | "write", kind: "parameter" | "receiver" | "capture", index: number): DataflowResult<EffectPaths> {
    const selected = projectionEffects?.paths(access, kind, index);
    let paths: readonly ProjectionPathId[] = [];
    if (selected !== undefined) {
      const stopped = chargeWork(account, selected.size) ?? chargeResultEntries(account, selected.size + 1);
      if (stopped !== null) return stopped;
      const ordered = orderedRows([...selected], (left, right) => left - right, account);
      if (ordered.kind !== "complete") return ordered;
      paths = ordered.value;
    }
    const opened = transport?.effectsOf(access, kind, index) ?? null;
    if (opened === null) return { kind: "complete", value: { kind: "complete", paths } };
    const reserve = chargeWork(account, opened.size * 2) ?? chargeResultEntries(account, 2 + opened.size * 2);
    if (reserve !== null) return reserve;
    const ordered = orderedRows([...opened], (left, right) => left - right, account);
    if (ordered.kind !== "complete") return ordered;
    const [first, ...rest] = ordered.value;
    if (first === undefined) return bodyFrontier("An open effect retains its actual nonempty boundary inventory.");
    return { kind: "complete", value: { kind: "open", paths, boundaries: [first, ...rest] } };
  }
}
