import type { DataflowAccount, DataflowResult, DataflowStop } from "../dataflow/contract.js";
import { accountFailure, chargeResultEntries, chargeWork, refuseAccount } from "../dataflow/index.js";
import type { Result, UnitRequest } from "../diag/contract.js";
import { throwInvariant } from "../diag/index.js";
import type { BodyId, DefId, ItemNodeRef, ModuleId, NodeId, NodeRef, SourceNodeRef, TyId } from "../ids/contract.js";
import type { CallExpression, CheckedPhase, ClassDeclaration, ClassExpression, Expression, HirApplication, HirCoreCarrier, Identifier } from "../ir-hir/contract.js";
import { checkedCallableBodyOf, checkedClassCallQualifierOf, checkedClassFieldPlacementOf, checkedImmutableInitializerOf,
  isCalleeWrapper, resolveAdmittedModuleBinding } from "../ir-hir/index.js";
import type { ExecutionEntryPlacementAt, ExecutionDependency, ExecutionDispatchAt, SummaryKey } from "../ir-facts/contract.js";
import type { ApplicationDecision, AppliedIteratorCall, ParameterMapping, PlacedSignature, ReadyMemberSelection, RuleTable } from "../ir-infer/contract.js";
import { admitArtifactIdentity, admitBindingIdentity, admitSummaryIdentity, summaryKey } from "../ir-facts/index.js";
import type { ResolvedCallee, TirApplication, TirArgument, TirBody, TypedPhase } from "../ir-tir/contract.js";
import type { ArtifactBindings, BindingScope, BodyInstance, DeclaredExecution, Execution, ExecutionDispatchRole, ReachedClass, ReachedCode, ReachedFormal, ReachedInput, Signature, SignatureRequest } from "../ir-types/contract.js";
import { artifactBindingsKey, bindingVectorKey, fixedFormalCount, instanceKey, prepareClassBindings, readSignature, readType, nativeCallableAbiFlow, nativeSignatureAbiFlow, signatureRequestKey, viewTypes } from "../ir-types/index.js";
import type { AdmittedNativeGuarantee } from "../libraries/contract.js";
import type { ElaborationNoResult } from "../elaborate/contract.js";
import type { DeclaredParameterTransport } from "../summaries/contract.js";
import type { SourceBarrier } from "./source-barrier.js";
import type { CheckedSourceViews } from "./checked-inputs.js";
import { analysisStop } from "./analysis-stop.js";
import type { EntryPlacementIndex, DispatchIndex, DispatchQueries } from "./receiver-dispatch.js";
import { entryPlacementReader, constructedFormalClass, dispatchReader, localDispatchValue, resolveAccessorDispatch, resolveVirtualDispatch, retainEntryPlacement, retainDispatch, withReturnedExpression } from "./receiver-dispatch.js";
import { classDeclarationEntries, inheritedMemberSlot, type AuthoredMemberSlot } from "./class-member-slot.js";
import { prepareIteratorEntries } from "./iterator-executions.js";
import { pipelineWiring } from "./wiring.js";
import { readyOperationCut, settleReturnedCode, type ReturnedCodeUse } from "./ready-executions.js";

function fail(message: string): never {
  return throwInvariant({ owner: "pipeline", query: null, origin: null, message });
}

function codeFormation(source: SourceBarrier, sources: CheckedSourceViews, account: DataflowAccount,
  sourceArgument: Expression<CheckedPhase>, actual: Expression<TypedPhase>, from: TyId, to: TyId, environment: Execution["environment"]):
  DataflowResult<Extract<ReachedInput, { readonly kind: "code" }> | null> {
  if (sourceArgument.kind !== "ArrowFunction" && sourceArgument.kind !== "FunctionExpression") return { kind: "complete", value: null };
  if (actual.kind !== sourceArgument.kind || !("body" in sourceArgument.tsonic))
    return fail("A supplied native code value requires its actual Checked formation.");
  const checked = sourceArgument.tsonic;
  const chosen = actual.tsonic;
  const template = chosen.callable.template;
  const formation = chosen.closure;
  if (formation.kind === "deferred" || chosen.type !== from || template?.dependence !== "parametric"
    || template.body !== checked.body || chosen.callable.definition !== checked.definition)
    return fail("A supplied native code value retains its actual selected callable template.");
  if (formation.kind === "decided" && (formation.decision.carrier !== from || formation.decision.captures.length !== 0 || checked.captures.length !== 0))
    return fail("A supplied native code value retains its actual selected carrier and captures.");
  const childRead = chargeWork(account, 2 + template.body.length);
  if (childRead !== null) return childRead;
  const child = sources.bodies.get(template.body);
  const scope = source.descriptions.get(checked.definition)?.generics;
  const type = readType(source.types, from);
  const childSignature = type.kind === "callable" ? type.calls[0] : undefined;
  if (child === undefined || scope === undefined || checkedCallableBodyOf(sourceArgument, child) !== checked
    || scope.methodParameters.length !== 0 || child.captures.length !== checked.captures.length || childSignature === undefined)
    return fail("A supplied native code value requires its independently owned body and physical signature.");
  const abi = nativeCallableAbiFlow(viewTypes(source.types), from, to, "present",
    amount => chargeWork(account, amount));
  if (typeof abi !== "boolean") return abi;
  if (!abi) return fail("A supplied native code value retains the actual callee formal's physical ABI.");
  if (formation.kind === "allocated-reference") {
    const paid = chargeWork(account, 5) ?? chargeResultEntries(account, 2);
    if (paid !== null) return paid;
    const { result, operation, operands } = formation.operation.decision;
    if (operands.length !== child.captures.length + (operation.binding === "receiver" ? 1 : 0)
      || result !== from || operation.instance.body !== template.body || operation.instance.bindings.kind !== "instantiated")
      return fail("A supplied managed delegate retains its actual selected allocation and code entry.");
    const receiver = operation.binding === "receiver" ? environment?.receiver ?? null : null;
    return { kind: "complete", value: { kind: "code", reached: { instance: operation.instance, signature: childSignature, receiver } } };
  }
  const keep = chargeResultEntries(account, 4);
  return keep ?? { kind: "complete", value: { kind: "code", reached: {
    instance: { body: template.body, bindings: { kind: "instantiated", bindings: template.lexicalBindings } }, signature: childSignature, receiver: null,
  } } };
}

function placedCodeFormation(source: SourceBarrier, sources: CheckedSourceViews, account: DataflowAccount,
  original: Expression<CheckedPhase>, value: Expression<TypedPhase>, destination: TyId | null, environment: Execution["environment"]):
  DataflowResult<Extract<ReachedInput, { readonly kind: "code" }> | null> {
  if (value.kind !== "ArrowFunction" && value.kind !== "FunctionExpression") return { kind: "complete", value: null };
  const read = chargeWork(account, 4);
  return read ?? codeFormation(source, sources, account, original, value, value.tsonic.type, destination ?? value.tsonic.type, environment);
}

function staticCodeFormation(source: SourceBarrier, sources: CheckedSourceViews, account: DataflowAccount,
  readyBodyOf: DispatchQueries["readyBodyOf"], declaration: ItemNodeRef, to: TyId):
  DataflowResult<Extract<ReachedInput, { readonly kind: "code" }> | null> {
  const original = checkedImmutableInitializerOf<DataflowStop>({ nodeOf: sources.nodeOf, parentOf: sources.parentOf,
    bodyOf: body => sources.bodies.get(body) ?? null,
    admit: (work, records) => chargeWork(account, work) ?? (records === 0 ? null : chargeResultEntries(account, records)) }, declaration);
  if (original.kind === "resource-stop") return original.stop;
  const initializer = original.value?.body;
  if (initializer === undefined) return { kind: "complete", value: null };
  const paid = chargeWork(account, 5 + initializer.owner.length + initializer.body.length) ?? chargeResultEntries(account, 7);
  if (paid !== null) return paid;
  const scope = source.descriptions.get(initializer.owner)?.generics;
  if (scope === undefined || scope.classParameters.length + scope.methodParameters.length + scope.capturedParameters.length + scope.selfOwners.length !== 0)
    return { kind: "complete", value: null };
  const ready = readyBodyOf({ body: initializer.body, bindings: { kind: "instantiated", bindings: {
    classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [],
  } } });
  if (ready === null || ready.owner !== initializer.owner) return { kind: "complete", value: null };
  let checked = initializer.root;
  let typed = ready.root;
  while (checked.kind === "ParenthesizedExpression" && typed.kind === "ParenthesizedExpression" && checked.id === typed.id) {
    const wrapper = chargeWork(account, 2);
    if (wrapper !== null) return wrapper;
    checked = checked.expression;
    typed = typed.expression;
  }
  if ((checked.kind !== "ArrowFunction" && checked.kind !== "FunctionExpression")
    || (typed.kind !== "ArrowFunction" && typed.kind !== "FunctionExpression") || checked.id !== typed.id)
    return { kind: "complete", value: null };
  return codeFormation(source, sources, account, checked, typed, typed.tsonic.type, to, undefined);
}

function staticCodeReference(source: SourceBarrier, sources: CheckedSourceViews, account: DataflowAccount,
  readyBodyOf: DispatchQueries["readyBodyOf"], original: Expression<CheckedPhase>, operand: Identifier<TypedPhase>, to: TyId):
  DataflowResult<Extract<ReachedInput, { readonly kind: "code" }> | null> {
  const name = operand.tsonic;
  if (name.role !== "value" || name.resolution.kind !== "static") return { kind: "complete", value: null };
  const declaration = name.resolution.declaration;
  const read = chargeWork(account, 1 + declaration.owner.length);
  if (read !== null) return read;
  if (original.kind !== "Identifier" || original.id !== operand.id || original.tsonic.role !== "value")
    return fail("A reached static callable retains its actual Checked occurrence.");
  const reference = original.tsonic.resolution;
  const binding = reference.kind !== "binding" ? reference
    : resolveAdmittedModuleBinding<DataflowStop>(source, reference.occurrence, "value",
      (work, records) => chargeWork(account, work) ?? (records === 0 ? null : chargeResultEntries(account, records)));
  if (binding.kind === "resource-stop") return binding.stop;
  const selected = binding.kind === "complete" ? binding.value.target : { kind: "available", value: binding };
  const definition = selected.kind === "available" && selected.value.kind === "declarations"
    && selected.value.definitions.length === 1 ? selected.value.definitions[0] : undefined;
  if (definition !== declaration.owner) return fail("A reached static callable retains its actual Checked value binding.");
  return staticCodeFormation(source, sources, account, readyBodyOf, declaration, to);
}

type BodyOperation = Extract<SummaryKey, { readonly kind: "body" }>;
type DeclaredPlacement = PlacedSignature & { readonly request: SignatureRequest; readonly body: BodyId | null };

export type ReadyDeclaredExecution = DeclaredParameterTransport & {
  readonly execution: DeclaredExecution;
  readonly placement: DeclaredPlacement;
  readonly source: SourceNodeRef;
  readonly scope: BindingScope;
  readonly guarantee: AdmittedNativeGuarantee | null;
};

interface RequiredInstanceEntries {
  readonly inheritedMember?: DefId | null;
  readonly provided: readonly number[];
  readonly operationOrdinals: ReadonlyMap<number, number | readonly number[]>;
}

export interface RequiredExecutions {
  readonly unavailable: ElaborationNoResult | null;
  readonly operations: readonly SummaryKey[];
  readonly operationIdentities: readonly string[];
  readonly operationsByBody: ReadonlyMap<BodyId, readonly BodyOperation[]>;
  readonly dependencies: readonly ExecutionDependency[];
  readonly dispatchAt: ExecutionDispatchAt | null;
  readonly entryPlacementAt: ExecutionEntryPlacementAt | null;
  readonly moduleExecutions: ReadonlyMap<ModuleId, Execution>;
  readonly entriesByInstance: ReadonlyMap<string, RequiredInstanceEntries>;
  readonly exposedClasses: ReadonlySet<ClassDeclaration<CheckedPhase> | ClassExpression<CheckedPhase>> | null;
  readonly internalClasses: ReadonlySet<ClassDeclaration<CheckedPhase> | ClassExpression<CheckedPhase>> | null;
  readonly declared: ReadonlyMap<string, ReadyDeclaredExecution> | null;
  readonly declaredPlacements: ReadonlyMap<string, DeclaredPlacement> | null;
}

export type RequiredBody = Result<TirBody> | ElaborationNoResult;

export function visitCallableEntries(signature: Signature, account: DataflowAccount,
  visit: (provided: number) => DataflowStop | null): DataflowStop | null {
  for (let provided = fixedFormalCount(signature); ; provided -= 1) {
    const stopped = visit(provided);
    if (stopped !== null || provided === 0) return stopped;
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const formal = signature.parameters[provided - 1];
    if (formal === undefined) return fail("The selected signature has a dense ordinary formal inventory.");
    if (!formal.acceptsOmission) return null;
  }
}

type FormalArgument = Extract<ParameterMapping, { readonly kind: "argument" | "converted-argument" | "sum-argument" }>;
type FormalInputRead = (at: NodeId, mapping: FormalArgument, role: ReachedInput["kind"]) => DataflowResult<ReachedInput | null>;
interface RequiredProvided {
  readonly count: number;
  readonly formals: readonly ReachedFormal[] | null;
}

function providedAt(account: DataflowAccount, types: SourceBarrier["types"], captured: HirApplication, decision: ApplicationDecision,
  signature: Signature, formalInput: FormalInputRead | null,
  virtual?: { readonly arguments: readonly TirArgument[]; readonly bindings: ArtifactBindings }): RequiredProvided | DataflowStop | null {
  let provided = 0;
  let formals: ReachedFormal[] | null = null;
  let authored = 0;
  let component = 0;
  for (let parameter = 0; parameter < decision.parameters.length; parameter += 1) {
    const read = chargeWork(account, 1);
    if (read !== null) return read;
    const mapping = decision.parameters[parameter];
    const formal = signature.parameters[parameter];
    let transport: TirArgument | undefined;
    if (virtual !== undefined) {
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
      transport = virtual.arguments[parameter];
      if (transport?.parameter !== parameter) return null;
    }
    if (mapping?.kind === "array-rest") {
      if (parameter !== fixedFormalCount(signature) || parameter !== mapping.parameter || formal?.kind !== "rest"
        || mapping.plan.result !== formal.type || mapping.passing !== "by-value"
        || authored + mapping.arguments.length !== captured.arguments.length) return null;
      if (component !== 0) {
        const stopped = chargeWork(account, 1);
        if (stopped !== null) return stopped;
        const split = captured.arguments[authored];
        if (split?.kind !== "spread" || split.tuple.kind !== "available" || split.tuple.value === null
          || component >= split.tuple.value.length || mapping.arguments[0] !== authored) return null;
      }
      const length = mapping.arguments.length;
      if (transport !== undefined && (length === 0 ? transport.kind !== "omitted" || transport.value.kind !== "empty-rest"
        : transport.kind !== "rest" || transport.parts.length !== length)) return null;
      for (let position = 0; position < length; position += 1) {
        const stopped = chargeWork(account, 1);
        if (stopped !== null) return stopped;
        if (mapping.arguments[position] !== authored) return null;
        if (transport?.kind === "rest") {
          const partRead = chargeWork(account, 2);
          if (partRead !== null) return partRead;
          const original = captured.arguments[authored];
          const part = transport.parts[position];
          if (original === undefined || part?.kind !== original.kind || part.expression !== original.expression) return null;
        }
        authored += 1;
      }
      component = 0;
      continue;
    }
    if (mapping?.kind !== "argument" && mapping?.kind !== "returned-location" && mapping?.kind !== "reference-argument"
      && mapping?.kind !== "converted-argument" && mapping?.kind !== "sum-argument") {
      if (mapping?.parameter !== parameter || formal === undefined || !formal.acceptsOmission)
        return fail("The omitted typed disposition requires the actual selected omission capability.");
      if (mapping.kind === "omitted" || mapping.kind === "native-default") {
        if (formal.kind !== "optional" || formal.initializer !== null || mapping.type !== formal.type
          || mapping.kind === "native-default" && (decision.api.body !== null || decision.api.role !== "api-signature"))
          return fail("The selected omission requires its actual formal type without an initializer.");
        const kind = mapping.kind === "native-default" ? "native-default" : "absence";
        if (transport !== undefined && (transport.kind !== "omitted" || transport.value.kind !== kind)) return null;
      } else if (mapping.kind !== "default" || formal.kind !== "default" || formal.initializer !== mapping.initializer)
        return fail("The omitted typed disposition must name its actual selected default.");
      else if (virtual !== undefined) {
        if (transport?.kind !== "omitted" || transport.value.kind !== "initializer"
          || transport.value.instance.body !== mapping.initializer) return null;
        const actual = transport.value.instance.bindings;
        if (actual !== virtual.bindings) {
          const keys = admitArtifactIdentity(actual, account) ?? admitArtifactIdentity(virtual.bindings, account);
          if (keys !== null) return keys;
          if (artifactBindingsKey(actual) !== artifactBindingsKey(virtual.bindings)) return null;
        }
      }
      continue;
    }
    if (virtual !== undefined) {
      const paid = chargeWork(account, 1);
      if (paid !== null) return paid;
    }
    let original = captured.arguments[authored];
    while (original?.kind === "spread" && original.tuple.kind === "available" && original.tuple.value?.length === 0) {
      const stopped = chargeWork(account, 1);
      if (stopped !== null) return stopped;
      original = captured.arguments[++authored];
    }
    if (parameter !== provided || mapping.parameter !== parameter || mapping.argument !== authored
      || original === undefined || formal?.passing !== mapping.passing) return null;
    if (mapping.passing !== "by-value" &&
      (mapping.kind !== "argument" && mapping.kind !== "returned-location" || formal.kind !== "required"
        || original.kind !== "value" || mapping.component !== null)) return null;
    if (transport !== undefined && (transport.kind !== "provided" || transport.expression !== original.expression)) return null;
    if (original.kind === "value") {
      if (mapping.component !== null) return null;
      if (formalInput !== null && mapping.passing === "by-value" && (mapping.kind === "argument" || mapping.kind === "converted-argument" || mapping.kind === "sum-argument")) {
        let role: ReachedInput["kind"] | null;
        if (mapping.kind === "argument") {
          const paid = chargeWork(account, 1);
          if (paid !== null) return paid;
          const term = readType(types, formal.type);
          role = term.kind === "callable" ? "code" : term.kind === "declared" && term.facet === "instance" && term.extent === null ? "class" : null;
        } else if (mapping.kind === "sum-argument") {
          const paid = chargeWork(account, 2);
          if (paid !== null) return paid;
          role = readType(types, mapping.injection.alternative).kind === "callable" ? "code" : null;
        } else role = mapping.conversion.kind === "nominal-reference-view" ? "class" : mapping.conversion.kind === "callable" ? "code" : null;
        if (role !== null) {
          const selected = formalInput(original.expression, mapping, role);
          if (selected.kind !== "complete") return selected;
          if (selected.value !== null) {
            const retained = chargeResultEntries(account, formals === null ? 3 : 2);
            if (retained !== null) return retained;
            (formals ??= []).push({ formal: parameter, ...selected.value });
          }
        }
      }
      authored += 1;
    } else {
      const slots = original.tuple.kind === "available" ? original.tuple.value : null;
      if (slots === null || component >= slots.length || mapping.component !== component) return null;
      component += 1;
      if (component === slots.length) { authored += 1; component = 0; }
    }
    provided += 1;
  }
  for (; authored < captured.arguments.length; authored += 1) {
    const stopped = chargeWork(account, 1);
    if (stopped !== null) return stopped;
    const trailing = captured.arguments[authored];
    if (trailing?.kind !== "spread" || trailing.tuple.kind !== "available" || trailing.tuple.value?.length !== 0) return null;
  }
  return { count: provided, formals };
}

export function prepareRequiredExecutions(source: SourceBarrier, sources: CheckedSourceViews, roots: Iterable<TirBody>,
  namedClasses: readonly ClassDeclaration<CheckedPhase>[] | null,
  requireBody: (instance: BodyInstance) => RequiredBody, readDeclared: (request: SignatureRequest) => Signature | null,
  memberSelection: (instance: BodyInstance, body: TirBody, node: NodeId) => ReadyMemberSelection | null,
  correspond: RuleTable<never>["correspondImplementation"], dispatchQueries: DispatchQueries,
  account: DataflowAccount, unit: UnitRequest): Result<RequiredExecutions> {
  const setup = chargeResultEntries(account, 7);
  if (setup !== null) return analysisStop(setup, unit);
  let operations: SummaryKey[] = [];
  let operationIdentities: string[] = [];
  let operationsByBody = new Map<BodyId, BodyOperation[]>();
  const known = new Set<string>();
  let dependencies: ExecutionDependency[] = [];
  let dispatch: DispatchIndex | null = null;
  let entryPlacements: EntryPlacementIndex | null = null;
  const moduleExecutions = new Map<ModuleId, Execution>();
  let counts = new Map<string, { readonly operations: Map<number, number | number[]>; minimum: number; maximum: number; slot?: AuthoredMemberSlot | null }>();
  let declared: Map<string, ReadyDeclaredExecution> | null = null;
  let declaredPlacements: Map<string, DeclaredPlacement> | null = null;
  const declaredOf = (identity: string): ReadyDeclaredExecution | undefined => declared?.get(identity);
  const discardDeclared = (identity: string): void => { declared?.delete(identity); };
  const retainDeclared = (request: SignatureRequest, provided: number, signature: Signature, site: SourceNodeRef,
    scope: BindingScope, checked: HirCoreCarrier | null, kind: DeclaredParameterTransport["kind"],
    transport: readonly ParameterMapping[] | AppliedIteratorCall | "static" | "physical", body: BodyId | null = null): SummaryKey | null => {
    const execution: DeclaredExecution = { request, provided };
    const key: SummaryKey = { kind: "declared", execution };
    const stop = admitSummaryIdentity(key, account);
    if (stop !== null) return null;
    const construction = signature.kind === "construct" ? dispatchQueries.signatureOf(request) : null;
    if (construction?.kind === "refused") {
      refuseAccount(account, construction);
      return null;
    }
    const actual = construction === null ? readDeclared(request) : construction.value;
    if (actual !== signature) return fail("A declared execution must borrow its actual completed Decls signature.");
    const identity = summaryKey(key);
    const previous = declaredOf(identity);
    if (previous !== undefined) {
      if (previous.kind !== kind && !(previous.kind === "bound-method" && kind === "iterator"
        || previous.kind === "iterator" && kind === "bound-method")) return fail("A declared entry cannot borrow another invocation transport.");
      if ((previous.kind === "getter" || previous.kind === "setter") && previous.receiver !== transport)
        return fail("A declared accessor cannot borrow a different receiver transport.");
      return { kind: "declared", execution: previous.execution };
    }
    const claim = chargeWork(account, 2 * request.definition.length) ?? admitArtifactIdentity(request.bindings, account);
    if (claim !== null) return null;
    const placementKey = signatureRequestKey(request);
    const previousPlacement = declaredPlacements?.get(placementKey);
    if (previousPlacement !== undefined && (previousPlacement.signature !== actual || previousPlacement.body !== body))
      return fail("A declared request retains one actual completed signature.");
    const guarantee = body === null ? source.nativeGuaranteeOf(request.definition) : null;
    if (guarantee !== null && (checked === null || checked.core.provider.kind !== "available"
      || checked.core.provider.value !== guarantee.declaration))
      return fail("A selected native guarantee borrows its actual checked canonical declaration.");
    const retain = chargeWork(account, guarantee === null ? 1 : 4) ?? chargeResultEntries(account, 4 + (declared === null ? 1 : 0)
      + (previousPlacement === undefined ? 4 : 0) + (declaredPlacements === null ? 1 : 0));
    if (retain !== null) return null;
    declared ??= new Map();
    declaredPlacements ??= new Map();
    const placement = previousPlacement ?? { request, signature: actual, body };
    if (previousPlacement === undefined) declaredPlacements.set(placementKey, placement);
    const ready: DeclaredExecution = { request: placement.request, provided };
    declared.set(identity, kind === "getter" || kind === "setter"
      ? { kind, receiver: typeof transport === "string" ? transport : fail("A declared accessor retains its selected receiver transport."),
        execution: ready, placement, source: site, scope, guarantee }
      : kind === "iterator" ? { kind, execution: ready, placement, source: site, scope, guarantee,
        application: typeof transport !== "string" && "call" in transport ? transport : fail("An iterator retains its applied declared method.") }
      : { kind, execution: ready, placement, source: site, scope, guarantee,
        parameters: typeof transport !== "string" && !("call" in transport) ? transport : fail("A selected declared call retains its actual parameters.") });
    return { kind: "declared", execution: ready };
  };

  const retainOperation = (key: SummaryKey, identity: string): DataflowStop | null => {
    let offered: BodyOperation[] | undefined;
    if (key.kind === "body") {
      const indexWork = chargeWork(account, 1);
      if (indexWork !== null) return indexWork;
      offered = operationsByBody.get(key.execution.instance.body);
    }
    const growth = chargeResultEntries(account, 3 + (key.kind !== "body" ? 0 : offered === undefined ? 3 : 1));
    if (growth !== null) return growth;
    known.add(identity);
    operations.push(key);
    operationIdentities.push(identity);
    if (key.kind === "body") {
      if (offered === undefined) operationsByBody.set(key.execution.instance.body, [key]);
      else offered.push(key);
      const admitted = chargeWork(account, 1);
      if (admitted !== null) return admitted;
      const selected = instanceKey(key.execution.instance);
      const group = counts.get(selected);
      const { provided } = key.execution;
      const ordinals = group?.operations.get(provided);
      const retain = chargeResultEntries(account, group === undefined ? 4 : typeof ordinals === "number" ? 3 : 1);
      if (retain !== null) return retain;
      const ordinal = operations.length - 1;
      if (group === undefined) counts.set(selected, { operations: new Map([[provided, ordinal]]), minimum: provided, maximum: provided });
      else if (ordinals === undefined) {
        group.operations.set(provided, ordinal);
        group.minimum = Math.min(group.minimum, provided);
        group.maximum = Math.max(group.maximum, provided);
      } else if (typeof ordinals === "number") group.operations.set(provided, [ordinals, ordinal]);
      else ordinals.push(ordinal);
    }
    return null;
  };
  const add = (key: SummaryKey): DataflowStop | null => {
    const paid = chargeWork(account, 1) ?? admitSummaryIdentity(key, account);
    if (paid !== null) return paid;
    const identity = summaryKey(key);
    return known.has(identity) ? null : retainOperation(key, identity);
  };

  const offerEntries = (instance: BodyInstance, signature: Signature, receiver: ReachedClass | null): DataflowStop | null => {
    return visitCallableEntries(signature, account, provided => {
      const retained = receiver === null ? null : chargeResultEntries(account, 2);
      if (retained !== null) return retained;
      const execution: Execution = receiver === null ? { instance, provided } : { instance, provided, environment: { receiver, formals: [] } };
      return add({ kind: "body", execution });
    });
  };
  const classEntries = classDeclarationEntries(source, sources, account, unit, dispatchQueries.heritageOf, offerEntries, fail);
  if (namedClasses !== null) for (let index = 0; index < namedClasses.length; index++) {
    const read = chargeWork(account, 1);
    if (read !== null) return analysisStop(read, unit);
    const node = namedClasses[index] ?? fail("An exposed class requires its selected declaration.");
    const stop = classEntries.exposedDeclaration(node);
    if (stop !== null) return analysisStop(stop, unit);
  }
  for (const body of roots) {
    if (body.bindings.kind !== "instantiated") continue;
    const instance = { body: body.body, bindings: body.bindings };
    const signatureWork = chargeWork(account, 1);
    if (signatureWork !== null) return analysisStop(signatureWork, unit);
    const stopped = offerEntries(instance, readSignature(source.types, body.signature), null) ?? classEntries.exposed(body);
    if (stopped !== null) return analysisStop(stopped, unit);
  }

  const callableEntriesAt = (at: NodeRef, definition: DefId): readonly SummaryKey[] | null => {
    if (sources.nodeOf({ kind: "body", value: at }) === null) return null;
    const itemSource = sources.declarationSourceOf(definition);
    const declaration = itemSource === null ? null : sources.nodeOf(itemSource);
    if (declaration?.kind !== "FunctionDeclaration" || declaration.tsonic.definition !== definition) return null;
    const body = declaration.tsonic.body;
    if (body === null || sources.bodies.get(body)?.owner !== definition) return null;
    const scope = source.descriptions.get(definition)?.generics;
    if (scope === undefined || scope.classParameters.length + scope.capturedParameters.length + scope.methodParameters.length
      + scope.selfOwners.length !== 0) return null;
    for (let index = 0; index < declaration.tsonic.signatures.length; index += 1) {
      if (chargeWork(account, 1) !== null) return null;
      const endpoint = declaration.tsonic.signatures[index];
      if (endpoint === undefined) return fail("The checked callable's signature inventory is dense.");
      if (endpoint.role !== "api-body" || endpoint.body !== body || endpoint.declaration !== definition) continue;
      const setup = chargeWork(account, 1) ?? chargeResultEntries(account, 7);
      if (setup !== null) return null;
      const signature = readSignature(source.types, endpoint.signature);
      const instance: BodyInstance = { body, bindings: { kind: "instantiated",
        bindings: { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] } } };
      const entries: SummaryKey[] = [];
      for (let provided = fixedFormalCount(signature); ; provided -= 1) {
        if (chargeWork(account, 1) ?? chargeResultEntries(account, 2)) return null;
        entries.push({ kind: "body", execution: { instance, provided } });
        if (provided === 0 || !signature.parameters[provided - 1]?.acceptsOmission) break;
      }
      return entries;
    }
    return null;
  };
  const rootCount = operations.length;
  let unavailable: { readonly cause: ElaborationNoResult; readonly ordinals: number[] } | null = null;
  let returnedCode: ReturnedCodeUse[] | null = null;
  for (let index = 0; index < operations.length || returnedCode !== null; ++index) {
    if (index === operations.length) {
      const pending: ReturnedCodeUse[] | null = returnedCode;
      returnedCode = null;
      if (pending !== null) {
        const stop = settleReturnedCode(account, dependencies, pending);
        if (stop !== null) return analysisStop(stop, unit);
      }
      if (index === operations.length) break;
    }
    const operation = operations[index];
    if (operation === undefined) return fail("The required execution inventory must be dense.");
    if (operation.kind === "declared") {
      const identity = operationIdentities[index];
      if (identity === undefined || declaredOf(identity) === undefined)
        return fail("A declared required operation needs its actual completed signature and scope.");
      continue;
    }
    const required = requireBody(operation.execution.instance);
    if (required.kind === "refused") return required;
    if (required.kind === "no-result") {
      const retain = chargeResultEntries(account, unavailable === null ? 3 : 1);
      if (retain !== null) return analysisStop(retain, unit);
      (unavailable ??= { cause: required, ordinals: [] }).ordinals.push(index);
      continue;
    }
    const body = required.value;
    if (body.receiver !== undefined && body.receiver.role !== "object-method") {
      const receiver = body.receiver;
      const lookup = chargeWork(account, 2 + receiver.declaration.owner.length);
      if (lookup !== null) return analysisStop(lookup, unit);
      const klass = sources.nodeOf({ kind: "item", value: receiver.declaration });
      if ((klass?.kind === "ClassDeclaration" || klass?.kind === "ClassExpression") && klass.heritageClauses !== null) {
        const paid = chargeWork(account, 1 + body.body.length) ?? admitArtifactIdentity(body.bindings, account);
        if (paid !== null) return analysisStop(paid, unit);
        const group = counts.get(instanceKey(operation.execution.instance));
        if (group === undefined) return fail("A selected method belongs to its admitted callable entry group.");
        if (group.slot === undefined) {
          const slot = inheritedMemberSlot(source, sources, account, body, klass.tsonic.definition, unit, dispatchQueries.heritageOf, fail);
          if (slot.kind !== "complete") return analysisStop(slot, unit);
          group.slot = slot.value;
        }
        if (group.slot?.kind === "override") {
          const reserve = chargeResultEntries(account, 2);
          if (reserve !== null) return analysisStop(reserve, unit);
          const stop = add({ kind: "body", execution: { instance: group.slot.body, provided: operation.execution.provided } });
          if (stop !== null) return analysisStop(stop, unit);
        }
      }
    }
    if (body.root.kind === "SourceFile") {
      const admit = chargeWork(account, 1) ?? chargeResultEntries(account, 1);
      if (admit !== null) return analysisStop(admit, unit);
      if (operation.execution.provided !== 0 || moduleExecutions.has(body.root.origin.module)) return fail("A source module must have one actual initializer execution.");
      moduleExecutions.set(body.root.origin.module, operation.execution);
    }
    const initializerAt: Parameters<typeof pipelineWiring.summaries.dependenciesOf>[0]["initializerAt"] = (at, initializer) => {
      if (at.body !== body.body) return fail("An initializer occurrence must belong to the requesting actual selected execution.");
      let occurrence = sources.nodeOf({ kind: "body", value: at });
      if (occurrence === null && typeof initializer === "string") {
        const checked = sources.bodies.get(body.body);
        for (let index = 0; index < (checked?.params.length ?? 0); index += 1) {
          if (chargeWork(account, 1) !== null) return null;
          const parameter = checked?.params[index];
          if (parameter?.initializer !== initializer) continue;
          occurrence = sources.nodeOf({ kind: "item", value: { owner: parameter.declaration, node: at.node } });
          break;
        }
      }
      let bindings = operation.execution.instance.bindings;
      if (occurrence?.kind === "ClassStaticBlockDeclaration") {
        if (typeof initializer !== "string" || occurrence.tsonic.body !== initializer) return null;
        const checked = sources.bodies.get(initializer);
        if (checked === undefined || checked.params.length !== 0 || checked.root !== occurrence.body
          || checked.owner !== occurrence.tsonic.definition)
          return fail("A class static block requires its actual parameterless checked execution.");
        return { kind: "body", execution: { instance: { body: initializer, bindings }, provided: 0 } };
      }
      if (typeof initializer !== "string") {
        if (occurrence?.kind !== "CallExpression" || occurrence.tsonic.application.kind !== "available") return null;
        const captured = occurrence.tsonic.application.value;
        const { instance, parameter, callee: { activation, decision } } = initializer;
        if (activation === null || captured.kind !== "call") return null;
        const keys = admitArtifactIdentity(instance.bindings, account) ?? admitArtifactIdentity(activation.bindings, account);
        if (keys !== null || artifactBindingsKey(instance.bindings) !== artifactBindingsKey(activation.bindings)) return null;
        const mappingRead = chargeWork(account, 1);
        if (mappingRead !== null) return null;
        const mapping = decision.parameters[parameter];
        if (mapping?.kind !== "default" || mapping.parameter !== parameter
          || mapping.initializer !== instance.body) return null;
        const formalRead = chargeWork(account, 1);
        if (formalRead !== null) return null;
        const formal = readSignature(source.types, decision.completion.signature).parameters[parameter];
        if (formal?.kind !== "default" || !formal.acceptsOmission || formal.initializer !== instance.body) return null;
        bindings = activation.bindings;
        const reference = sources.declarationSourceOf(formal.declaration);
        occurrence = reference === null ? null : sources.nodeOf(reference);
        if (reference?.kind !== "item" || reference.value.owner !== formal.declaration || occurrence?.kind !== "Parameter"
          || occurrence.tsonic.parent !== decision.api.declaration) return null;
      }
      if (occurrence === null || occurrence.kind !== "Parameter" && occurrence.kind !== "VariableDeclaration"
        && occurrence.kind !== "PropertyDeclaration" && occurrence.kind !== "BindingElement") return null;
      if (occurrence.kind === "PropertyDeclaration"
        && checkedClassFieldPlacementOf(occurrence, () => chargeWork(account, 1) === null) !== "static") return null;
      const instance: BodyInstance = typeof initializer === "string"
        ? { body: initializer, bindings } : initializer.instance;
      if (occurrence.kind !== "BindingElement" && (!("initializer" in occurrence.tsonic) || instance.body !== occurrence.tsonic.initializer))
        return null;
      const checked = sources.bodies.get(instance.body);
      if (checked === undefined || checked.params.length !== 0 || checked.root !== occurrence.initializer)
        return fail("A placed initializer requires its actual separately owned parameterless source.");
      if (occurrence.kind === "BindingElement") {
        const admit = chargeWork(account, 1 + checked.owner.length);
        if (admit !== null) return null;
        if (typeof initializer !== "string" || sources.nodeOf({ kind: "item", value: { owner: checked.owner, node: occurrence.id } }) !== occurrence)
          return fail("A selected binding default requires its actual checked named leaf and lexical execution.");
      }
      return { kind: "body", execution: { instance, provided: 0 } };
    };
    const formalInputAt = (at: NodeRef, original: CallExpression<CheckedPhase>, typedCall: CallExpression<TypedPhase>,
      expected: TirApplication | ResolvedCallee, signature: Signature): FormalInputRead => (node, mapping, role) => {
      const read = chargeWork(account, 4 + at.body.length);
      if (read !== null) return read;
      const phase = typedCall.tsonic;
      const application = "application" in phase && phase.application.kind === "decided" ? phase.application.decision : null;
      if (typedCall.id !== at.node || application === null || ("arguments" in expected
        ? application !== expected : "kind" in application || application.callee !== expected))
        return fail("A contextual argument retains its actual typed call occurrence.");
      const arguments_ = typedCall.arguments;
      if (arguments_ === null || !("nodes" in arguments_)) return fail("A contextual argument needs its ordinary typed argument list.");
      const actual = arguments_.nodes[mapping.argument];
      const sourceNode = sources.nodeOf({ kind: "body", value: { body: at.body, node } });
      const transported = application.arguments[mapping.parameter];
      const formal = signature.parameters[mapping.parameter];
      if (actual?.id !== node || sourceNode?.id !== node || transported?.kind !== "provided"
        || transported.parameter !== mapping.parameter || transported.expression !== node
        || formal === undefined || mapping.kind === "converted-argument" && formal.type !== mapping.conversion.to
        || mapping.kind === "sum-argument" && mapping.injection.to !== formal.type)
        return fail("A contextual argument retains its actual checked, typed and formal positions.");
      const sourceArgument = original.arguments?.nodes[mapping.argument];
      if (sourceArgument === undefined || sourceArgument !== sourceNode)
        return fail("A contextual argument belongs to the actual authored argument slot.");
      const from = mapping.kind === "argument" ? formal.type : mapping.kind === "sum-argument" ? mapping.injection.from : mapping.conversion.from;
      const to = mapping.kind === "sum-argument" ? mapping.injection.alternative : formal.type;
      if (role === "class") {
        const selected = constructedFormalClass(source, sources, account, dispatchQueries.readyBodyOf, body, sourceArgument, actual, from);
        return selected.kind !== "complete" ? selected : { kind: "complete", value: selected.value === null ? null
          : { kind: "class", reached: selected.value } };
      }
      const admitted = chargeWork(account, 4);
      if (admitted !== null) return admitted;
      if (actual.kind === "Identifier" && sourceArgument.kind === "Identifier" && actual.tsonic.role === "value") {
        if (actual.tsonic.resolution.kind === "static")
          return staticCodeReference(source, sources, account, dispatchQueries.readyBodyOf, sourceArgument, actual, to);
        return localDispatchValue(sources, account, dispatchQueries.readyBodyOf, body, sourceArgument, actual, "code", null,
          () => fail("A saved callable argument requires its actual immutable local and initializer."),
          (owner, root, value) => placedCodeFormation(source, sources, account, root, value, to,
            owner === body ? operation.execution.environment : undefined));
      }
      return codeFormation(source, sources, account, sourceArgument, actual, from, to, operation.execution.environment);
    };
    const calleeAt: Parameters<typeof pipelineWiring.summaries.dependenciesOf>[0]["calleeAt"] = (at, callee, typedCall) => {
      if (at.body !== body.body) return fail("A selected call occurrence belongs to its actual requesting execution.");
      const original = sources.nodeOf({ kind: "body", value: at });
      if ((original?.kind !== "CallExpression" && original?.kind !== "NewExpression") || original.tsonic.application.kind !== "available") return null;
      const captured = original.tsonic.application.value;
      const decision = callee.decision;
      const activation = callee.activation;
      const construction = original.kind === "NewExpression";
      if (construction ? captured.kind !== "construct" || captured.selection?.originalOwner.owner !== decision.api.declaration
        || captured.selection.originalSignature !== decision.api.signature || captured.receiver !== null || activation !== null
        : captured.kind !== "call") return null;
      if (activation === null ? decision.api.body !== null : activation.body !== decision.api.body) return null;
      let callKind: "ordinary" | "bound-method" = "ordinary";
      let baseReceiver: ReachedClass | null = null;
      if (captured.receiver !== null && typedCall !== null && "application" in typedCall.tsonic && typedCall.tsonic.application.kind === "decided") {
        const selected = typedCall.tsonic.application.decision;
        if (!("kind" in selected) && selected.receiver !== null && "kind" in selected.receiver) {
          const enter = chargeWork(account, 9 + at.body.length);
          if (enter !== null) return null;
          const applied = selected.receiver;
          let access = original.expression;
          while (access.kind === "ParenthesizedExpression") {
            if (chargeWork(account, 1) !== null) return null;
            access = access.expression;
          }
          if (typedCall.id !== at.node || selected.callee !== callee || (applied.kind === "lexical-base"
            ? activation === null || decision.api.role !== "api-body"
            : activation !== null || decision.api.role !== "api-signature" || decision.api.body !== null)
            || access.kind !== "PropertyAccessExpression" || access.expression.id !== captured.receiver || applied.node !== captured.receiver) return null;
          const instance = operation.execution.instance;
          if (admitArtifactIdentity(instance.bindings, account) !== null) return null;
          const ready = memberSelection(instance, body, access.id);
          const carrier = readType(source.types, applied.carrier);
          if (ready?.occurrence.body !== at.body || ready.occurrence.node !== access.id || ready.inventory?.receiver !== applied.carrier) return null;
          if (applied.kind === "lexical-base") {
            const lexical = body.receiver;
            if (access.expression.kind !== "SuperKeyword" || lexical === undefined || lexical.role === "object-method"
              || carrier.kind !== "declared" || carrier.facet !== "instance") return null;
            baseReceiver = operation.execution.environment?.receiver ?? null;
            if (baseReceiver === null) {
              const paid = chargeWork(account, 3 + lexical.declaration.owner.length);
              if (paid !== null) return null;
              const term = readType(source.types, lexical.storage);
              if (term.kind !== "declared" || term.definition !== lexical.declaration.owner || term.facet !== "instance" || term.extent !== null) return null;
              const bindings = prepareClassBindings(body.lexicalBindings, definition => source.descriptions.get(definition)?.generics
                ?? fail("A lexical base invocation requires its enclosing class."), (work = 1, records = 0) =>
                chargeWork(account, work) ?? (records === 0 ? null : chargeResultEntries(account, records)), fail)(lexical.storage, term.definition, term.arguments);
              if ("kind" in bindings || chargeResultEntries(account, 1) !== null) return null;
              baseReceiver = { type: lexical.storage, bindings };
            }
          } else {
            const self = decision.implementationBindings.selfBindings[0];
            if (self?.kind !== "bound" || self.type !== applied.carrier) return null;
            if (carrier.kind === "array") {
              const element = decision.implementationBindings.classBindings[0];
              if (applied.kind !== "bound-reference" || element?.kind !== "bound" || element.type !== carrier.element) return null;
            } else {
              const native = source.nativeMethodHoldingOf;
              if (carrier.kind !== "declared" || carrier.facet !== "instance" || carrier.extent !== null || native === null
                || self.owner !== carrier.definition || chargeWork(account, 2 + decision.api.declaration.length + carrier.definition.length) !== null
                || native(decision.api.declaration, carrier.definition) !== (applied.kind === "bound-place" ? "in-place" : "by-reference")) return null;
            }
            callKind = "bound-method";
          }
        }
      }
      if (captured.receiver !== null && baseReceiver === null && callKind === "ordinary" && checkedClassCallQualifierOf(at, decision.api.declaration, {
        nodeOf: sources.nodeOf, bindingOf: source.bindingOf, typeOf: type => readType(source.types, type),
        itemOf: definition => {
          const item = sources.declarationSourceOf(definition);
          return item?.kind !== "item" || item.value.owner !== definition ? null : sources.nodeOf(item);
        }, admit: (work, records) => (chargeWork(account, work) ?? chargeResultEntries(account, records)) === null,
      }, null) === null) return null;
      const signatureRead = chargeWork(account, 1);
      if (signatureRead !== null) return null;
      const checked = sources.bodies.get(body.body);
      const list = captured.candidates.kind === "available" ? checked?.candidateLists[captured.candidates.value] : undefined;
      const offers = captured.kind === "call" && decision.advertised.declaration !== decision.api.declaration && (captured.authoredOffers?.declarations.length ?? 0) > 1
        ? captured.authoredOffers : null;
      if (offers !== null && (!Number.isSafeInteger(decision.candidate) || decision.candidate < 0 || Object.is(decision.candidate, -0))) return null;
      if (offers !== null && chargeWork(account, 1) !== null) return null;
      const matched = offers === null ? list?.candidates[decision.candidate] : offers.declarations[decision.candidate];
      if (captured.candidates.kind !== "available" || list?.id !== captured.candidates.value
        || matched === undefined || matched.declaration !== decision.advertised.declaration
        || ("ordinal" in matched ? matched.ordinal !== decision.candidate : matched.signature !== decision.advertised.signature)
        || activation !== null && (activation.bindings.kind !== "instantiated" || activation.bindings.bindings !== decision.implementationBindings)) return null;
      const signature = readSignature(source.types, decision.completion.signature);
      if (construction) {
        const nativeRead = chargeWork(account, 1 + decision.api.declaration.length);
        if (nativeRead !== null) return null;
        if (signature.result !== decision.result || source.nativeSignatureOf?.(decision.api.declaration) == null)
          return fail("A native construction retains its actual qualified provider signature and result.");
      }
      if (activation !== null && sources.bodies.get(activation.body)?.owner !== decision.api.declaration || signature.declaration !== decision.api.declaration
        || signature.parameters.length !== decision.parameters.length || signature.receiver !== null || construction !== (signature.kind === "construct"))
        return fail("A selected call retains its actual API body, authoritative signature and offered entry.");
      const select = original.kind !== "CallExpression" || typedCall === null || activation === null ? null
        : formalInputAt(at, original, typedCall, callee, signature);
      const selection = providedAt(account, source.types, captured, decision, signature, select);
      if (selection === null || "kind" in selection) return null;
      const provided = selection.count;
      if (activation === null) {
        if (decision.api.role !== "api-signature" || matched.declaration !== decision.api.declaration) return null;
        const witnessRead = chargeWork(account, 1);
        if (witnessRead !== null) return null;
        const site = sources.declarationSourceOf(decision.api.declaration);
        const item = site === null ? null : sources.nodeOf(site);
        const endpoint = item?.tsonic;
        const scope = source.descriptions.get(decision.api.declaration)?.generics;
        if (site === null || endpoint === undefined || endpoint === null || !("signatures" in endpoint)
          || endpoint.definition !== decision.api.declaration || scope === undefined) return null;
        let ordinal = 0;
        for (let position = 0; position < endpoint.signatures.length; position += 1) {
          const read = chargeWork(account, 1);
          if (read !== null) return null;
          const selected = endpoint.signatures[position];
          if (selected === undefined) return fail("A declared endpoint inventory must be dense.");
          if (selected.role !== decision.api.role) continue;
          if (selected.declaration === decision.api.declaration && selected.body === null && selected.signature === decision.api.signature) {
            const request: SignatureRequest = { definition: selected.declaration, endpoint: selected.role, ordinal,
              bindings: { kind: "instantiated", bindings: decision.implementationBindings } };
            if (callKind === "bound-method") {
              if (chargeWork(account, 4 + at.body.length) !== null) return null;
              const placement = dispatchQueries.nativeMethodOf(at);
              const captured = list.candidates[decision.candidate];
              if (captured?.declaration !== selected.declaration || captured.bindings.kind !== "available") return null;
              if (placement !== null && (placement.signature !== signature || placement.request?.definition !== selected.declaration
                || placement.request.ordinal !== ordinal || placement.request.endpoint !== selected.role || placement.request.bindings.kind !== "instantiated")) return null;
              const supplied = placement?.request?.bindings;
              const actual = supplied?.kind === "instantiated" ? supplied.bindings : captured.bindings.value;
              if (actual !== decision.implementationBindings) {
                if ((admitBindingIdentity(actual, account) ?? admitBindingIdentity(decision.implementationBindings, account)) !== null) return null;
                if (bindingVectorKey(actual) !== bindingVectorKey(decision.implementationBindings)) return null;
              }
            }
            return retainDeclared(request, provided, signature, site, scope, "core" in endpoint ? endpoint : null, callKind, decision.parameters);
          }
          ordinal += 1;
        }
        return null;
      }
      if (selection.formals !== null || baseReceiver !== null) {
        const keep = chargeResultEntries(account, selection.formals === null ? 2 : 1);
        if (keep !== null) return null;
      }
      const execution: Execution = selection.formals === null && baseReceiver === null ? { instance: activation, provided }
        : { instance: activation, provided, environment: { receiver: baseReceiver, formals: selection.formals ?? [] } };
      const stop = admitSummaryIdentity({ kind: "body", execution }, account);
      if (stop !== null) return null;
      return { kind: "body", execution };
    };
    const recordDispatch = <Target extends SummaryKey>(at: NodeRef, role: ExecutionDispatchRole, target: Target, signature: Signature,
      lexicalOwner?: BodyId): DataflowResult<Target> => {
      const retained = retainDispatch(account, dispatch, operation.execution, at, role, target, signature.id, lexicalOwner);
      if (retained.kind !== "complete") return retained;
      dispatch = retained.value;
      return { kind: "complete", value: target };
    };
    const reachedDispatch = (at: NodeRef, role: ExecutionDispatchRole, instance: BodyInstance, provided: number, signature: Signature,
      reachedClass: ReachedClass | undefined, formals: readonly ReachedFormal[] | null, lexicalOwner?: BodyId): DataflowResult<BodyOperation> => {
      const contextual = reachedClass !== undefined || formals !== null;
      const allocate = chargeResultEntries(account, contextual ? 5 : 3);
      if (allocate !== null) return allocate;
      const execution: Execution = contextual ? { instance, provided, environment: { receiver: reachedClass ?? null, formals: formals ?? [] } }
        : { instance, provided };
      return recordDispatch(at, role, { kind: "body", execution }, signature, lexicalOwner);
    };
    const accessorAt: Parameters<typeof pipelineWiring.summaries.dependenciesOf>[0]["accessorAt"] = (at, node, role, application, formalClassOf) => {
      const absent = () => fail("A selected accessor requires its actual complete qualified role and endpoint.");
      const reached = chargeWork(account, 1 + at.body.length);
      if (reached !== null) return reached;
      if (at.body !== body.body || at.node !== node.id) return fail("An accessor belongs to its actual requesting execution and member.");
      const original = sources.nodeOf({ kind: "body", value: at });
      if ((original?.kind !== "PropertyAccessExpression" && original?.kind !== "ElementAccessExpression")
        || original.kind !== node.kind || original.expression.id !== node.expression.id) return absent();
      if (original.kind === "ElementAccessExpression") {
        const key = chargeWork(account, 2 + at.body.length);
        if (key !== null) return key;
        if (node.kind !== "ElementAccessExpression" || !("key" in original.tsonic)
          || original.argumentExpression.id !== node.argumentExpression.id
          || sources.nodeOf({ kind: "body", value: { body: at.body, node: original.argumentExpression.id } }) !== original.argumentExpression)
          return absent();
      }
      const checked = original.tsonic;
      const access = checked.role === "value" ? "read" : checked.role === "assignment-target" ? checked.access : null;
      if (access === null || (role === "getter" ? access === "write" : access === "read")) return absent();
      const current = operation.execution.instance;
      const proofRead = chargeWork(account, 1 + current.body.length) ?? admitArtifactIdentity(current.bindings, account);
      if (proofRead !== null) return proofRead;
      const ready = memberSelection(current, body, at.node);
      const proof = ready?.accessors?.[role];
      if (ready === null || proof == null || ready.occurrence.body !== at.body || ready.occurrence.node !== at.node) return absent();
      const arm = chargeWork(account, 7);
      if (arm !== null) return arm;
      const { qualified, origin } = proof;
      const { request, selection, endpoint } = qualified;
      if (selection.role !== role || selection.access !== access || selection.occurrence.body !== at.body || selection.occurrence.node !== at.node
        || !("operand" in selection) || selection.operand.body !== at.body || selection.operand.node !== original.expression.id
        || (ready.inventory === null ? endpoint.body !== null : proof.receiver !== ready.inventory.receiver)
        || (endpoint.role === "api-body" ? endpoint.body === null : endpoint.role !== "api-signature" || endpoint.body !== null)
        || origin.request !== qualified.unit || origin.position.kind !== "result"
        || request.bindings.kind !== "instantiated" || proof.signatureId !== application.signature)
        return absent();
      const bindings = application.bindings;
      const expected = request.bindings.bindings;
      if (bindings !== expected) {
        const stop = admitBindingIdentity(bindings, account) ?? admitBindingIdentity(expected, account);
        if (stop !== null) return stop;
        if (bindingVectorKey(bindings) !== bindingVectorKey(expected)) return absent();
      }
      const declaration = chargeWork(account, 2 + request.definition.length);
      if (declaration !== null) return declaration;
      const site = sources.declarationSourceOf(request.definition);
      const item = site === null ? null : sources.nodeOf(site);
      const scope = source.descriptions.get(request.definition)?.generics;
      if (site === null || item === null || scope === undefined) return absent();
      const endpointRead = chargeWork(account, 1);
      if (endpointRead !== null) return endpointRead;
      let actual: typeof endpoint | null | undefined;
      if (item.kind === "PropertyDeclaration" || item.kind === "PropertySignature") {
        const native = source.nativeProperties?.ready(request.definition);
        if (native?.node !== item || request.ordinal !== (role === "getter" ? 0 : 1) || endpoint.declaration !== request.definition)
          return absent();
        actual = native[role];
      } else {
        if (ready.inventory === null || item.kind !== (role === "getter" ? "GetAccessor" : "SetAccessor") || item.tsonic.definition !== endpoint.declaration
          || request.ordinal !== 0) return absent();
        actual = item.tsonic.signatures.length === 1 ? item.tsonic.signatures[0] : undefined;
      }
      if (actual?.declaration !== endpoint.declaration || actual.role !== endpoint.role
        || actual.signature !== endpoint.signature || actual.body !== endpoint.body) return absent();
      const signature = readSignature(source.types, application.signature);
      const provided = role === "getter" ? 0 : 1;
      if (signature.declaration !== request.definition || signature.parameters.length !== provided) return absent();
      if (role === "setter") {
        const slot = chargeWork(account, 1);
        if (slot !== null) return slot;
        const formal = signature.parameters[0];
        if (formal?.kind !== "required" || formal.acceptsOmission || formal.initializer !== null || formal.passing !== "by-value")
          return absent();
      }
      if (endpoint.body === null) {
        const target = retainDeclared(request, provided, signature, site, scope, item.tsonic, role,
          qualified.receiver === "static" ? "static" : "physical");
        if (target === null) return accountFailure(account) ?? absent();
        return { kind: "complete", value: target };
      }
      const typed = node.tsonic;
      if (ready.inventory === null || !("selection" in typed) || (typed.role !== "assignment-target" && typed.role !== "value") || typed.selection.kind !== "decided"
        || typed.selection.decision[role] !== application || typed.selection.decision.decision.location.kind !== "accessor")
        return absent();
      const result = resolveAccessorDispatch({ account, source, sources, readDeclared, correspond, unit, queries: dispatchQueries,
        receiverCallAt: (at, callee, call) => selectCallee(at, callee, "receiver-producer", call),
        memberInventory: node => memberSelection(current, body, node)?.inventory ?? null },
      operation.execution, body, at, node, original, role, typed.selection.decision.decision.key, proof, ready.inventory, formalClassOf);
      if (result.kind !== "complete") return result;
      if ("request" in result.value) {
        const slot = result.value;
        const target = retainDeclared(slot.request, provided, slot.signature, slot.site, slot.scope, slot.checked, role, "physical", endpoint.body);
        return target === null ? accountFailure(account) ?? absent() : recordDispatch(at, role, target, slot.signature);
      }
      const { instance, signature: implementation, reachedClass } = result.value;
      return reachedDispatch(at, role, instance, provided, implementation, reachedClass, null);
    };
    let receiverCalls: Map<NodeId, { readonly callee: ResolvedCallee; readonly target: BodyOperation }> | null = null;
    const selectCallee = (at: NodeRef, callee: ResolvedCallee, use: "occurrence" | "receiver-producer",
      call: Parameters<typeof calleeAt>[2]): SummaryKey | null => {
      if (receiverCalls !== null) {
        const read = chargeWork(account, 1);
        if (read !== null) return null;
        const ready = receiverCalls.get(at.node);
        if (ready !== undefined) {
          if (at.body !== body.body || ready.callee !== callee)
            return fail("A returned receiver must borrow its exact selected producer call.");
          return ready.target;
        }
      }
      const ready = calleeAt(at, callee, call);
      if (use === "occurrence" || ready?.kind !== "body") return ready;
      const retained = chargeResultEntries(account, receiverCalls === null ? 3 : 2);
      if (retained !== null) return null;
      (receiverCalls ??= new Map()).set(at.node, { callee, target: ready });
      return ready;
    };
    const discovered = pipelineWiring.summaries.dependenciesOf({ account, callableEntriesAt, allocatedClass: classEntries.allocated,
      testedClass: classEntries.tested,
      literalMethodAt: (at, method) => {
        const open = chargeWork(account, 1 + at.body.length);
        if (open !== null) return open;
        const original = sources.nodeOf({ kind: "body", value: at });
        if (original?.kind !== "MethodDeclaration" || original.tsonic.definition !== method.tsonic.definition)
          return fail("A selected method has its actual qualified checked declaration.");
        if (original.tsonic.objectMember === undefined) return { kind: "complete", value: null };
        const child = method.tsonic.template?.body;
        if (child === undefined || child !== original.tsonic.body || original.parent === null)
          return fail("A constructed method retains its own selected body and literal.");
        const bindings = operation.execution.instance.bindings;
        const paid = chargeWork(account, 2 + child.length) ?? admitArtifactIdentity(bindings, account) ?? chargeResultEntries(account, 4);
        if (paid !== null) return paid;
        const instance = { body: child, bindings };
        const ready = dispatchQueries.readyBodyOf(instance);
        if (ready?.receiver?.role !== "object-method" || ready.receiver.literal.body !== at.body
          || ready.receiver.literal.node !== original.parent || ready.owner !== original.tsonic.definition)
          return fail("A constructed method cannot borrow a peer implementation.");
        const signature = readSignature(source.types, ready.signature);
        const arity = chargeWork(account, 1 + signature.parameters.length);
        if (arity !== null) return arity;
        return { kind: "complete", value: { kind: "body", execution: { instance, provided: fixedFormalCount(signature) } } };
      },
      signatureOf: signature => readSignature(source.types, signature),
      capturesOf: bodyId => sources.bodies.get(bodyId)?.captures ?? null,
      calleeAt: (at, callee, call) => selectCallee(at, callee, "occurrence", call), accessorAt, initializerAt,
      iteratorAt: (at, loop, acquire) => {
        const setup = chargeResultEntries(account, 5);
        if (setup !== null) return setup;
        return prepareIteratorEntries({ account, source, sources, readDeclared, correspond, unit, queries: dispatchQueries,
          receiverCallAt: (at, callee, call) => selectCallee(at, callee, "receiver-producer", call),
          memberInventory: node => memberSelection(operation.execution.instance, body, node)?.inventory ?? null },
        operation.execution, body, at, loop, acquire, (role, request, signature, site, scope, method, application) => {
          const target = typeof role === "string" ? retainDeclared(request, 0, signature, site, scope, method, "iterator",
            application ?? fail("An iterator retains its applied declared method."))
            : retainDeclared(request, 0, signature, site, scope, method, "getter", "physical");
          return target === null ? accountFailure(account) ?? fail("A declared iterator requires its selected entry.")
            : recordDispatch(at, role, target, signature);
        },
        (role, instance, signature, reached) => reachedDispatch(at, role, instance, 0, signature, reached, null));
      },
      virtualAt: (at, call, application, formalClassOf) => {
        const setup = chargeResultEntries(account, 2);
        if (setup !== null) return setup;
        const resolved = resolveVirtualDispatch({ account, source, sources, readDeclared, correspond, unit, queries: dispatchQueries,
          receiverCallAt: (at, callee, call) => selectCallee(at, callee, "receiver-producer", call),
          memberInventory: node => memberSelection(operation.execution.instance, body, node)?.inventory ?? null },
        operation.execution, body, at, call, application, formalClassOf);
        if (resolved.kind !== "complete") return resolved;
        const selected = resolved.value;
        const { signature, authored, decision } = selected;
        const transportRead = chargeWork(account, 1);
        if (transportRead !== null) return transportRead;
        const arguments_ = application.arguments;
        if (signature.parameters.length !== decision.parameters.length || signature.parameters.length !== arguments_.length || signature.receiver !== null)
          return fail("A virtual entry requires its actual placed fixed-argument transport.");
        const provided = providedAt(account, source.types, authored, decision, signature, "request" in selected ? null : (node, mapping, role) => {
          const read = chargeWork(account, 1);
          if (read !== null) return read;
          const original = sources.nodeOf({ kind: "body", value: at });
          if (original?.kind !== "CallExpression")
            return fail("A virtual argument belongs to its actual Checked call.");
          return formalInputAt(at, original, call, application, signature)(node, mapping, role);
        }, { arguments: arguments_, bindings: "request" in selected ? selected.request.bindings : selected.instance.bindings });
        if (provided === null) return fail("A virtual entry requires its actual checked supplied arguments.");
        if ("kind" in provided) return provided;
        if ("request" in selected) {
          const target = retainDeclared(selected.request, provided.count, signature, selected.site, selected.scope, selected.checked,
            "bound-method", decision.parameters, decision.api.body);
          return target === null ? accountFailure(account) ?? fail("An incoming receiver requires its actual declared method.")
            : recordDispatch(at, "method", target, signature);
        }
        return reachedDispatch(at, "method", selected.instance, provided.count, signature, selected.reachedClass, provided.formals);
      },
      codeAt: (at, call, application, code) => {
        const read = chargeWork(account, 5 + at.body.length);
        if (read !== null) return read;
        const original = sources.nodeOf({ kind: "body", value: at });
        let operand = call.expression;
        let other = original?.kind === "CallExpression" ? original.expression : null;
        const checked = original?.kind === "CallExpression" && original.tsonic.application.kind === "available"
          ? original.tsonic.application.value : null;
        if (at.body !== body.body || call.id !== at.node || checked?.kind !== "call" || checked.receiver !== null
          || other === null || checked.valueOperand !== other.id || other.id !== operand.id || operand.id !== application.callee.operand)
          return fail("A reached native code call belongs to its actual qualified Checked and Typed operand.");
        while (isCalleeWrapper<TypedPhase>(operand)) {
          if (!isCalleeWrapper<CheckedPhase>(other) || other.kind !== operand.kind)
            return fail("A reached native code call retains the same callee wrappers in both phases.");
          const child = chargeWork(account, 2);
          if (child !== null) return child;
          operand = operand.expression;
          other = other.expression;
          if (operand.id !== other.id) return fail("A reached native code call retains the same wrapped operand.");
        }
        const invoke = (reached: ReachedCode, lexicalOwner?: BodyId): DataflowResult<BodyOperation> => {
          const decision = application.callee.decision;
          const signatures = chargeWork(account, 2);
          if (signatures !== null) return signatures;
          const selected = readSignature(source.types, decision.completion.signature);
          const child = readSignature(source.types, reached.signature);
          const abi = nativeSignatureAbiFlow(viewTypes(source.types), child, selected, amount => chargeWork(account, amount));
          if (typeof abi !== "boolean") return abi;
          if (!abi) return fail("A reached native code call retains the actual closure ABI.");
          const provided = providedAt(account, source.types, checked, decision, selected, null, { arguments: application.arguments, bindings: reached.instance.bindings });
          if (provided === null || !("kind" in provided) && provided.count !== child.parameters.length)
            return fail("A reached native code call supplies its actual fixed argument list.");
          if ("kind" in provided) return provided;
          return reachedDispatch(at, "code", reached.instance, provided.count, child, reached.receiver ?? undefined, null, lexicalOwner);
        };
        const queueReturn = (producer: CallExpression<TypedPhase>, view: TyId | null,
          placement: { readonly initializer: TirBody; readonly declaration: NodeId } | null): DataflowResult<null> => {
          const step = chargeWork(account, 4);
          if (step !== null) return step;
          const phase = producer.tsonic;
          if (!("type" in phase)) return { kind: "complete", value: null };
          const storage = view ?? phase.type;
          const applied = "application" in phase ? phase.application : null;
          if (applied?.kind !== "decided") return { kind: "complete", value: null };
          const reason = "kind" in applied.decision ? applied.decision.kind === "virtual" ? "dispatch" : "code" : "call";
          const keep = chargeResultEntries(account, returnedCode === null ? 5 : 4);
          if (keep !== null) return keep;
          const finish = (factory: BodyOperation): DataflowStop | null => {
            const read = chargeWork(account, 3) ?? admitArtifactIdentity(factory.execution.instance.bindings, account);
            if (read !== null) return read;
            const typed = dispatchQueries.readyBodyOf(factory.execution.instance);
            if (typed === null) return null;
            const result = withReturnedExpression(account, sources, factory, typed.owner, "code", (original, statement) => {
              const slots = chargeWork(account, 4);
              if (slots !== null) return slots;
              if (typed.root.kind !== "Block" || typed.root.statements.nodes.length !== 1) return { kind: "complete", value: null };
              const last = typed.root.statements.nodes[0];
              if (last?.kind !== "ReturnStatement" || last.id !== statement) return { kind: "complete", value: null };
              let value = last.expression;
              while (value?.kind === "ParenthesizedExpression") {
                const paid = chargeWork(account, 1);
                if (paid !== null) return paid;
                value = value.expression;
              }
              if ((value?.kind !== "ArrowFunction" && value?.kind !== "FunctionExpression" && value?.kind !== "Identifier")
                || value.id !== original.id || !("convertedType" in value.tsonic) || value.tsonic.convertedType !== typed.completion)
                return { kind: "complete", value: null };
              const formation = value.kind === "Identifier"
                ? staticCodeReference(source, sources, account, dispatchQueries.readyBodyOf, original, value, storage)
                : codeFormation(source, sources, account, original, value, value.tsonic.type, storage, factory.execution.environment);
              if (formation.kind !== "complete") return formation;
              return formation.value === null ? { kind: "complete", value: null } : invoke(formation.value.reached);
            });
            if (result.kind !== "complete") return result;
            if (result.value === null) return null;
            const stop = add(result.value) ?? chargeResultEntries(account, 2);
            if (stop !== null) return stop;
            dependencies.push({ dependent: operation.execution, at, reason: "code", target: result.value });
            return null;
          };
          if (placement === null) {
            (returnedCode ??= []).push({ kind: "inline", caller: operation, producer: producer.id, reason, invoke: finish });
          } else {
            const { initializer, declaration } = placement;
            (returnedCode ??= []).push({ kind: "placed", caller: operation, declaration, producer: producer.id, reason, invoke: finish,
              placed: placed => {
                const read = chargeWork(account, 2) ?? admitArtifactIdentity(placed.execution.instance.bindings, account);
                return read ?? { kind: "complete", value: placed.execution.provided === 0
                  && dispatchQueries.readyBodyOf(placed.execution.instance) === initializer };
              } });
          }
          return { kind: "complete", value: null };
        };
        if (operand.kind === "CallExpression" && other.kind === "CallExpression" && operand.id === other.id && code === null)
          return queueReturn(operand, null, null);
        if (operand.kind !== "Identifier" || other.kind !== "Identifier" || operand.tsonic.role !== "value" || other.tsonic.role !== "value")
          return fail("A reached native code call belongs to its actual qualified Checked and Typed operand.");
        const local = operand.tsonic.resolution, checkedLocal = other.tsonic.resolution;
        if (local.kind === "static") {
          if (code !== null) return fail("A reached static callable cannot use a formal's code selection.");
          const formation = staticCodeReference(source, sources, account, dispatchQueries.readyBodyOf, other, operand, operand.tsonic.type);
          if (formation.kind !== "complete") return formation;
          return formation.value === null ? { kind: "complete", value: null } : invoke(formation.value.reached);
        }
        if (local.kind !== "local" || checkedLocal.kind !== "local" || local.local.body !== checkedLocal.local.body
          || code !== null && local.local.body !== at.body || checkedLocal.local.local !== local.local.local)
          return fail("A reached native code call must read its actual local or by-value formal.");
        if (code === null) {
          let lexicalOwner: BodyId | undefined;
          const selected = localDispatchValue(sources, account, dispatchQueries.readyBodyOf, body, other, operand, "code", null,
            () => fail("A saved native code value requires its actual immutable local and initializer."), (owner, root, formed, view, initializer, declaration) => {
              if (root.kind === "CallExpression" && formed.kind === "CallExpression" && owner === body)
                return queueReturn(formed, view, { initializer, declaration });
              lexicalOwner = owner.body;
              return placedCodeFormation(source, sources, account, root, formed, view,
                owner === body ? operation.execution.environment : undefined);
            });
          if (selected.kind !== "complete") return selected;
          if (selected.value === null) return { kind: "complete", value: null };
          return invoke(selected.value.reached, lexicalOwner);
        }
        return invoke(code);
      },
      operationEntriesAt: () => null },
    { execution: operation.execution, tir: body });
    if (discovered.kind !== "complete") return analysisStop(discovered, unit);
    for (const key of discovered.value.operations) {
      const stop = add(key);
      if (stop !== null) return analysisStop(stop, unit);
    }
    for (const edge of discovered.value.dependencies) {
      const stop = chargeResultEntries(account, 1);
      if (stop !== null) return analysisStop(stop, unit);
      if ((edge.reason === "constructor" || edge.reason === "initializer" || edge.reason === "call")
        && edge.target.kind === "body" && edge.target.execution.environment !== undefined) {
        const retained = retainEntryPlacement(account, entryPlacements, edge.dependent, edge.at, edge.target.execution);
        if (retained.kind !== "complete") return analysisStop(retained, unit);
        entryPlacements = retained.value;
      }
      dependencies.push(edge);
    }
  }

  if (unavailable !== null) {
    const selected = readyOperationCut(account, operationIdentities, rootCount, dependencies, unavailable.ordinals);
    if (selected.kind !== "complete") return analysisStop(selected, unit);
    const setup = chargeResultEntries(account, 5);
    if (setup !== null) return analysisStop(setup, unit);
    const candidates = operations;
    const keys = operationIdentities;
    const relation = dependencies;
    operations = [];
    operationIdentities = [];
    operationsByBody = new Map();
    counts = new Map();
    dependencies = [];
    known.clear();
    for (let position = 0; position < candidates.length; position += 1) {
      const paid = chargeWork(account, 1);
      if (paid !== null) return analysisStop(paid, unit);
      const operation = candidates[position];
      const key = keys[position];
      if (key === undefined || operation === undefined) return fail("A ready operation cut needs its original dense candidate row.");
      if (selected.value.operations[position] !== true) {
        if (operation.kind === "declared") discardDeclared(key);
        else {
          const original = sources.bodies.get(operation.execution.instance.body);
          if (original?.root.kind === "SourceFile") moduleExecutions.delete(original.root.origin.module);
        }
        continue;
      }
      const retained = retainOperation(operation, key);
      if (retained !== null) return analysisStop(retained, unit);
    }
    const discoveredDispatch = dispatchReader(dispatch);
    dispatch = null;
    entryPlacements = null;
    for (let position = 0; position < relation.length; position += 1) {
      const paid = chargeWork(account, 1);
      if (paid !== null) return analysisStop(paid, unit);
      if (!selected.value.dependencies.has(position)) continue;
      const keep = chargeResultEntries(account, 1);
      if (keep !== null) return analysisStop(keep, unit);
      const edge = relation[position];
      if (edge === undefined) return fail("A ready relation cut needs its original dense dependency row.");
      dependencies.push(edge);
      if (edge.target.kind === "body" && (edge.reason === "constructor" || edge.reason === "initializer" || edge.reason === "call")
        && edge.target.execution.environment !== undefined) {
        const reached = edge.target.execution;
        const retained = retainEntryPlacement(account, entryPlacements, edge.dependent, edge.at, reached);
        if (retained.kind !== "complete") return analysisStop(retained, unit);
        entryPlacements = retained.value;
      }
      const role = edge.reason === "dispatch" ? "method" : typeof edge.reason !== "string" || edge.reason === "code" || edge.reason === "getter" || edge.reason === "setter"
        || edge.reason === "acquire" || edge.reason === "next" || edge.reason === "close" ? edge.reason : null;
      if (role === null) continue;
      const read = discoveredDispatch(account, edge.dependent, edge.at, role);
      if (read.kind !== "complete") return analysisStop(read, unit);
      if (read.value === null) continue;
      if (read.value.target !== edge.target) return fail("A surviving dispatch retains its original reached execution.");
      const retained = retainDispatch(account, dispatch, edge.dependent, edge.at, role, edge.target, read.value.signature, read.value.lexicalOwner);
      if (retained.kind !== "complete") return analysisStop(retained, unit);
      dispatch = retained.value;
    }
  }
  const retain = chargeResultEntries(account, 1);
  if (retain !== null) return analysisStop(retain, unit);
  const entriesByInstance = new Map<string, RequiredInstanceEntries>();
  for (const [key, group] of counts) {
    const row = chargeResultEntries(account, 3 + group.operations.size);
    if (row !== null) return analysisStop(row, unit);
    const ordered: number[] = [];
    for (let count = group.maximum; count >= group.minimum; count -= 1) {
      const stop = chargeWork(account, 1);
      if (stop !== null) return analysisStop(stop, unit);
      if (group.operations.has(count)) ordered.push(count);
    }
    entriesByInstance.set(key, { provided: ordered, operationOrdinals: group.operations,
      ...(group.slot == null ? {} : { inheritedMember: group.slot.kind === "new" ? null : group.slot.definition }) });
  }
  return { kind: "ok", diagnostics: [], value: { unavailable: unavailable?.cause ?? null,
    operations, operationIdentities, operationsByBody, dependencies, moduleExecutions, entriesByInstance,
    exposedClasses: classEntries.exposedDeclarations(), internalClasses: classEntries.internalDeclarations(),
    dispatchAt: dispatch === null ? null : dispatchReader(dispatch),
    entryPlacementAt: entryPlacements === null ? null : entryPlacementReader(entryPlacements),
    declared, declaredPlacements } };
}
