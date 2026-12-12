import type { InvariantFailure, Result, UnitRequest } from "../diag/contract.js";
import { hostDiagnosticCode, requirePresent, throwInvariant } from "../diag/index.js";
import type { BodyId, DefId, ItemNodeRef, LocalId, NodeId, NodeRef, Origin, SigId, SourceNodeRef, TyId } from "../ids/contract.js";
import { intrinsicAwaitRouteOf, scalarEmbeddingOf } from "../ir-infer/index.js";
import { decodeBodyId, encodeBodyId, withAdmittedIntegerWidth } from "../ids/index.js";
import type { ParameterPropertyPlacement } from "../ir-hir/contract.js";
import { binaryOperatorOf, checkedArgumentOperandOf, checkedArgumentPlacementOf, checkedCatchClassViewOf, checkedGuardedReadOf, checkedParameterPropertyPlacementOf } from "../ir-hir/index.js";
import type { BinaryExpression, BindingElement, BindingName, BindingPattern, Block, CallExpression, CheckedPhase, ComputedPropertyName, ElementAccessExpression, Expression, HirBody, HirCallableEndpoint, HirNode, Identifier, NewExpression, NodeHeader, NodeList, ParameterDeclaration, PropertyAccessExpression, PropertyName, Statement, TypeArgumentList, TypeNode, VariableDeclaration, VariableDeclarationList } from "../ir-hir/contract.js";
import { checkedCallableBodyOf, checkedClassCallQualifierOf, checkedClassMemberTemplateOf, checkedClassReceiverOwnerOf, checkedContextualTupleAssertionOf, checkedIterationOwnerOf, checkedLayoutConstructionOf, checkedLayoutGeometryOperands, checkedLayoutRoleOf, checkedMemberStorageOf, checkedSourceObjectFieldsOf, checkedVariableStorageOf, compoundAssignmentOperatorOf, prefixOperatorOf, readWriteRootStorageOf, resolveAdmittedModuleBinding, resolveModuleBinding, shortCircuitOperatorOf, unparenthesizedExpression, visitCheckedClassKeys, walkCheckedModuleExecution, walkSyntaxTree, writableRootStorageOf } from "../ir-hir/index.js";
import { checkedLocalFreeClosureTemplateOf, checkedNamespaceCallDesignatorOf, checkedResultLiteralOf, sameCheckedMemberTarget } from "../ir-hir/index.js";
import type { ApplicationDecision, BodyTyping, ClassConstructionDecision, ClosureCapture, ClosureDecision, ConstraintDecision, EmbeddingDecision, FlowRole, IndexDecision, InferredSignaturePart, IteratorDecision, MemberDecision, NarrowedRefinement, ParameterMapping, RuleOutcome } from "../ir-infer/contract.js";
import type { MemberSelection, TargetAccess, TirAccessorApplication, TirApplication, TirArgument, TirBody, TirCallArguments, TirClosureFormation, TirDefaultInitializer, TirLayoutOperand, TirOrdinaryApplication, TirRestPart, TypedBindingElement,
  TirLocal, TirResolution, TirSelection, TypedBinary, TypedIndex, TypedIteration, TypedMember, TypedOperation, TypedPhase, TypedValue } from "../ir-tir/contract.js";
import type { ForwardedFormalResult, TirBoundReceiver, TirDeclaredReceiver, TirEnumResolution, TirLiteralReceiver } from "../ir-tir/contract.js";
import type { ArtifactBindings, BodyInstance, LiteralValue, MemberKey, ReceiverAccess, Signature, TypeEvidence, TypePublicationStop, TypeTerm } from "../ir-types/contract.js";
import { admitTypePublicationStep, artifactBindingsKey, internTypeGraph, isNativeBinaryFloatPrimitive, isNativeIntegerPrimitive, isNominalInstance, nativeCoalescingResultOf, nativeNumericPeerOf, optionalValueDomainOf, readType, refuseTypeConstruction, rigidBindings, viewTypes } from "../ir-types/index.js";
import type { ElaborateDeps, ElaborateInput, ElaborateSelectedCall, ElaborateSelectedConversion, ElaborationChild, ElaborationNoResult, ElaborationResult, ElaborationResultDemand, SelectedCallDeps, SelectedCallOperands } from "./contract.js";
import { attachDefault, elaborateCatchBinding, elaborateClosure, elaborateIterationBinding, elaborateModuleSyntax, elaborateParameter, elaborateVariable, isInlineModuleStatement, readyMemberCallable } from "./module.js";
import { declarationAlias, declarationInterface, declarationModifiers, declarationNameExpression, declarationType, propertyName as typedPropertyName } from "./declarations.js";
import { inheritedFieldOf, prepareClassConstruction } from "./class-construction.js";

const failure = (kind: string, what: string, origin: Origin | null): InvariantFailure =>
  ({ owner: "elaborate", query: null, origin, message: `${kind}: ${what}` });

const notElaboratedYet = (what: string, origin: Origin | null): never => throwInvariant(failure("not elaborated yet", what, origin));
const callerDefect = (what: string, origin: Origin | null): never => throwInvariant(failure("caller defect", what, origin));
const compilerDefect = (what: string, origin: Origin | null): never => throwInvariant(failure("compiler defect", what, origin));

function literalReceiverView<State>(deps: ElaborateDeps<State>, storage: TyId, view: TyId): boolean | TypePublicationStop {
  if (view === storage) return true;
  const header = admitTypePublicationStep(deps.typeWork, 2);
  if (header !== null) return header;
  const actual = readType(deps.types, storage);
  if (actual.kind !== "intersection") return false;
  const requested = readType(deps.types, view);
  const parts = requested.kind === "intersection" ? requested.members : null;
  const count = parts?.length ?? 1;
  if (count > actual.members.length) return false;
  let matched = 0;
  for (let index = 0; index < actual.members.length; ++index) {
    const paid = admitTypePublicationStep(deps.typeWork, parts === null ? 1 : 2);
    if (paid !== null) return paid;
    const expected = parts === null ? view : parts[matched];
    const member = actual.members[index];
    if (member === undefined || expected === undefined || member > expected) return false;
    if (member === expected && ++matched === count) return true;
  }
  return false;
}

type ClassKeyPlan =
  | { readonly kind: "expression"; readonly root: Expression<CheckedPhase> }
  | { readonly kind: "symbol"; readonly key: Extract<MemberKey, { readonly kind: "symbol" }>;
      readonly expression: PropertyAccessExpression<TypedPhase> };

function* executingClassKeys(keys: Iterable<ClassKeyPlan> | undefined): Generator<Expression<CheckedPhase>> {
  if (keys !== undefined) for (const key of keys)
    if (key.kind === "expression") yield key.root;
}

function symbolKey<State>(deps: ElaborateDeps<State>, name: ComputedPropertyName<CheckedPhase>,
  root: Expression<CheckedPhase>): Extract<ClassKeyPlan, { readonly kind: "symbol" }> {
  const key = name.tsonic.key;
  if (root.kind !== "PropertyAccessExpression" || root.questionDotToken !== null || root.expression.kind !== "Identifier"
    || root.name.kind !== "Identifier" || root.tsonic.role !== "value" || root.tsonic.value.views.read.kind !== "available"
    || key.kind !== "available" || key.value.kind !== "symbol")
    return callerDefect("a native symbol key requires its actual checked global property read", name.origin);
  const type = root.tsonic.value.views.read.value;
  const selected = deps.typeOf(type);
  if (selected.kind !== "literal" || selected.value.kind !== "unique-symbol"
    || selected.value.declaration !== key.value.declaration)
    return callerDefect("a native symbol key must retain its actual selected symbol identity", name.origin);
  return { kind: "symbol", key: key.value, expression: { ...header(root), kind: "PropertyAccessExpression", expression: declarationNameExpression(root.expression),
    name: { ...header(root.name), kind: "Identifier", text: root.name.text, tsonic: { role: "declaration-name-expression" } },
    questionDotToken: null, tsonic: { type, convertedType: type, conversion: { kind: "identity" }, narrowing: null,
      evidenceIndex: null, demand: { kind: "always" }, role: "intrinsic-symbol" } } };
}

function matchesNumericLiteral(node: HirNode | undefined, value: LiteralValue): boolean {
  if (node?.kind === "BigIntLiteral" && node.tsonic.role === "value" && value.kind === "bigint") {
    const actual = node.tsonic.literal;
    return actual.kind === "bigint" && actual.token === node.text && value.token === node.text && value.value === actual.value;
  }
  if (node?.kind !== "NumericLiteral" || node.tsonic.role !== "value" || value.kind !== "number") return false;
  const actual = node.tsonic.literal;
  return actual.kind === "number" && value.token === node.text && actual.token === node.text
    && value.value.numerator === actual.value.numerator && value.value.denominator === actual.value.denominator
    && value.value.negativeZero === actual.value.negativeZero;
}

interface Flow {
  readonly embedding: EmbeddingDecision | Extract<RuleOutcome<EmbeddingDecision>, { readonly kind: "deferred" }>;
  readonly source: TyId;
  readonly destination: TyId;
  readonly role: FlowRole;
}

const header = (node: NodeHeader): NodeHeader =>
  ({ id: node.id, origin: node.origin, parent: node.parent, flags: node.flags, loc: node.loc });

export const elaborateSelectedConversion: ElaborateSelectedConversion = ({ types }, embedding, from, to, role, origin) => {
  if (embedding.kind === "identity") {
    if (from !== to) return callerDefect("an identity flow whose destination is not the value's type", origin);
    return { kind: "identity" };
  }
  if (embedding.kind === "native-sum") {
    if (embedding.injection.from !== from || embedding.injection.to !== to)
      return callerDefect("a native sum injection must retain its source and destination", origin);
    return { kind: "convert", role, operation: { permissionScope: null, decision: {
      kind: "selected", operation: { kind: "conversion", from, to, embedding },
      operands: [from], result: to, execution: { kind: "pure" },
    } } };
  }
  if (embedding.check.kind !== "none" && embedding.conversion !== "numeric") return notElaboratedYet("a checked native conversion", origin);
  const destination = readType(types, to);
  const source = readType(types, from);
  const absence = embedding.conversion === "absence" && destination.kind === "optional"
    && source.kind === "intrinsic" && source.intrinsic === "absence";
  const optionalLiteral = embedding.conversion === "optional-integer-literal" && destination.kind === "optional"
    && source.kind === "literal" && (source.value.kind === "number" || source.value.kind === "bigint");
  const sumTransfer = embedding.conversion === "native-sum-transfer"
    && (source.kind === "union" || source.kind === "optional" && destination.kind === "optional")
    && (destination.kind === "union" || destination.kind === "optional" && readType(types, destination.value).kind === "union");
  const callableView = embedding.conversion === "callable" && source.kind === "callable"
    && (destination.kind === "callable" || destination.kind === "optional" && readType(types, destination.value).kind === "callable");
  const injection = embedding.conversion === "optional-injection" && destination.kind === "optional";
  const nominalView = embedding.conversion === "nominal-reference-view" && source.kind === "declared"
    && isNominalInstance(source) && isNominalInstance(destination);
  const readonlyView = embedding.conversion === "readonly" && source.kind === "shape" && destination.kind === "shape";
  const optionalView = embedding.conversion === "optional-reference-view"
    && (source.kind === "optional" && source.value === to || source.kind === "intrinsic" && source.intrinsic === "absence")
    && (destination.kind === "string" || destination.kind === "pointer" || destination.kind === "callable"
      || destination.kind === "array" || destination.kind === "fixed-array"
      || source.kind === "optional" && (destination.kind === "union"
        || destination.kind === "literal" && destination.value.kind === "string" && readType(types, destination.base).kind === "string")
      || role === "return" && source.kind === "optional" && (destination.kind === "shape" || destination.kind === "declared"));
  if (embedding.conversion !== "string-reference-view" && !absence && !injection && !optionalLiteral && !sumTransfer && !callableView && !nominalView && !readonlyView && !optionalView && embedding.conversion !== "literal-fit" && embedding.conversion !== "integer-to-float"
    && embedding.conversion !== "numeric" && embedding.conversion !== "exact-integer-to-float")
    return notElaboratedYet(`a conversion of kind ${embedding.conversion}`, origin);
  return { kind: "convert", role, operation: { permissionScope: null, decision: {
    kind: "selected", operation: { kind: "conversion", from, to, embedding },
    operands: [from], result: to, execution: { kind: "pure" },
  } } };
};

function prepareSelectedArguments(deps: SelectedCallDeps, selectedSignature: () => SigId,
  mappings: readonly ParameterMapping[], activationBindings: ArtifactBindings | null | "indirect", { argumentAt }: Pick<SelectedCallOperands, "argumentAt">,
  origin: Origin, unit: UnitRequest): Result<readonly TirArgument[]> {
  const { signatureOf, typeWork } = deps;
  let formals: ReturnType<typeof signatureOf>["parameters"] | null = null;
  const operands: TirArgument[] = [];
  for (const [parameter, mapping] of mappings.entries()) {
    if (mapping.parameter !== parameter) return callerDefect("a call must retain its actual selected parameter order", origin);
    if (mapping.kind === "rest") return notElaboratedYet("unselected rest staging at an executable call", origin);
    if (mapping.kind === "array-rest") {
      formals ??= signatureOf(selectedSignature()).parameters;
      const formal = formals[parameter];
      if (formal?.kind !== "rest" || formal.type !== mapping.plan.result || mapping.passing !== "by-value")
        return callerDefect("a rest transport must retain its selected array formal and parts", origin);
      if (mapping.arguments.length === 0) {
        operands.push({ kind: "omitted", parameter, value: { kind: "empty-rest" } });
        continue;
      }
      const parts: TirRestPart[] = [];
      for (const authored of mapping.arguments) {
        const source = argumentAt(authored);
        if (source === undefined)
          return callerDefect("a rest transport must name its actual authored operand", origin);
        if (source.kind === "value") { parts.push(source); continue; }
        let tuple: TyId[] | null = null;
        if (source.tuple !== null) {
          const vector = admitTypePublicationStep(typeWork, 1, 1);
          if (vector !== null) return refuseTypeConstruction(typeWork, vector, origin, unit);
          tuple = [];
          for (let position = 0; position < source.tuple.length; position += 1) {
            const slot = admitTypePublicationStep(typeWork, 1, 1);
            if (slot !== null) return refuseTypeConstruction(typeWork, slot, origin, unit);
            const type = source.tuple.typeAt(position);
            if (type === undefined) return callerDefect("a typed rest spread requires its complete actual tuple", origin);
            tuple.push(type);
          }
        }
        parts.push({ kind: "spread", expression: source.expression, tuple });
      }
      operands.push({ kind: "rest", parameter, parts });
      continue;
    }
    if (mapping.kind !== "argument" && mapping.kind !== "returned-location" && mapping.kind !== "reference-argument"
      && mapping.kind !== "converted-argument" && mapping.kind !== "sum-argument") {
      formals ??= signatureOf(selectedSignature()).parameters;
      const formal = formals?.[parameter];
      if (mapping.kind === "native-default") {
        if (activationBindings !== null || formal?.kind !== "optional" || !formal.acceptsOmission
          || formal.initializer !== null || formal.passing !== "by-value" || mapping.type !== formal.type)
          return callerDefect("A native default retains its exact bodyless optional formal", origin);
        operands.push({ kind: "omitted", parameter, value: { kind: "native-default" } });
        continue;
      }
      if (activationBindings === null || formal === undefined || !formal.acceptsOmission)
        return callerDefect("an omitted argument retains its actual selected omission and callee activation", origin);
      if (mapping.kind === "omitted" && formal.kind === "optional" && formal.initializer === null && mapping.type === formal.type) {
        operands.push({ kind: "omitted", parameter, value: { kind: "absence" } });
        continue;
      }
      if (activationBindings === "indirect" || mapping.kind !== "default" || formal.kind !== "default" || mapping.initializer !== formal.initializer)
        return callerDefect("an omitted argument retains its actual selected default and callee activation", origin);
      operands.push({ kind: "omitted", parameter, value: { kind: "initializer",
        instance: { body: mapping.initializer, bindings: activationBindings } } });
      continue;
    }
    const source = argumentAt(mapping.argument);
    if (source === undefined || (source.kind === "spread") !== (mapping.component !== null))
      return notElaboratedYet("the actual fixed source argument mapping", origin);
    if (mapping.passing !== "by-value") {
      const paid = admitTypePublicationStep(deps.typeWork, formals === undefined ? 2 : 1);
      if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, unit);
      formals ??= signatureOf(selectedSignature()).parameters;
      const formal = formals[parameter];
      if (mapping.kind !== "argument" && mapping.kind !== "returned-location" || source.kind !== "value" || mapping.component !== null
        || formal?.kind !== "required" || mapping.passing !== formal.passing
        || mapping.kind === "returned-location" && mapping.location === "byref-readonly" && mapping.passing !== "byref-readonly"
        || mapping.passing !== "byref-readonly" && mapping.passing !== "byref-readwrite" && mapping.passing !== "byref-writeonly-must-init")
        return notElaboratedYet("the actual fixed native by-reference source argument mapping", origin);
    }
    operands.push({ kind: "provided", parameter, expression: source.expression });
  }
  return { kind: "ok", diagnostics: [], value: operands };
}

export const elaborateSelectedCall: ElaborateSelectedCall = (deps, application, bindings, operands, origin, unit) => {
  const implementation = application.implementationBindings;
  const target = operands.target;
  if (target.kind === "indirect") {
    const reserved = admitTypePublicationStep(deps.typeWork, 1, 2);
    if (reserved !== null) return refuseTypeConstruction(deps.typeWork, reserved, origin, unit);
    const prepared = prepareSelectedArguments(deps, () => application.completion.signature, application.parameters, "indirect", operands, origin, unit);
    if (prepared.kind === "refused") return prepared;
    return { kind: "ok", diagnostics: [], value: { kind: "indirect", callee: { decision: application, operand: target.operand,
      ...(target.presence === undefined ? {} : { presence: target.presence }) },
      arguments: prepared.value } };
  }
  if (target.kind === "virtual") {
    const reserved = admitTypePublicationStep(deps.typeWork, 1, 2);
    if (reserved !== null) return refuseTypeConstruction(deps.typeWork, reserved, origin, unit);
    const prepared = prepareSelectedArguments(deps, () => application.completion.signature, application.parameters,
      { kind: "instantiated", bindings: implementation }, operands, origin, unit);
    if (prepared.kind === "refused") return prepared;
    return { kind: "ok", diagnostics: [], value: { kind: "virtual", callee: { decision: application,
      receiver: target.node, carrier: target.carrier }, arguments: prepared.value } };
  }
  const parametricSelection = bindings.kind === "parametric" && implementation.classBindings.length === 0
    && implementation.methodBindings.length === 0 && implementation.capturedBindings.length === 0
    && implementation.selfBindings.length === 0;
  const activation: BodyInstance | null = application.api.body === null ? null : { body: application.api.body,
    bindings: parametricSelection ? bindings : { kind: "instantiated", bindings: implementation } };
  const prepared = prepareSelectedArguments(deps, () => application.completion.signature, application.parameters,
    activation?.bindings ?? null, operands, origin, unit);
  if (prepared.kind === "refused") return prepared;
  if ("carrier" in target) {
    if (target.kind === "lexical-base") {
      if (activation === null || application.api.role !== "api-body")
        return notElaboratedYet("a lexical base call without an implemented base method", origin);
    } else if (activation !== null || application.api.role !== "api-signature")
      return callerDefect("a bound native method retains its actual declared endpoint", origin);
  }
  const forwarding = "qualifier" in target ? target.forwarding : undefined;
  if (forwarding !== undefined && activation === null)
    return callerDefect("a forwarding result requires its selected implementation activation", origin);
  return { kind: "ok", diagnostics: [], value: {
    callee: forwarding === undefined || activation === null ? { decision: application, activation } : { decision: application, activation, forwarding },
    receiver: "carrier" in target ? target : target.qualifier, arguments: prepared.value } };
};

function signaturePartType<State>(deps: ElaborateDeps<State>, body: HirBody, typing: BodyTyping, part: InferredSignaturePart): TyId {
  const origin = body.root.origin;
  if (part.part.kind === "return" || part.part.kind === "yield") {
    if (part.definition !== body.owner)
      return callerDefect("an inferred callable channel belongs to another declaration", origin);
    const declaration = body.root.parent === null ? null
      : deps.nodeOf({ kind: "item", value: { owner: body.owner, node: body.root.parent } });
    if (declaration === null || declaration.kind !== "FunctionDeclaration" && declaration.kind !== "FunctionExpression"
      && declaration.kind !== "ArrowFunction" && declaration.kind !== "MethodDeclaration" && declaration.kind !== "GetAccessor"
      || declaration.body !== body.root || declaration.type !== null)
      return callerDefect("an inferred callable channel has no matching unannotated checked callable execution", origin);
    return part.part.kind === "return" ? typing.completion
      : typing.yielded ?? callerDefect("an inferred yield part has no solved yield channel", origin);
  }
  const root = body.root;
  if (root.kind === "Block" || root.kind === "SourceFile" || root.parent === null)
    return callerDefect("an inferred initializer part requires its actual checked expression execution", origin);
  const declaration = deps.nodeOf({ kind: "item", value: { owner: body.owner, node: root.parent } });
  if (declaration === null || declaration.kind !== "Parameter" && declaration.kind !== "VariableDeclaration" &&
    declaration.kind !== "PropertyDeclaration" && declaration.kind !== "EnumMember"
    || !("initializer" in declaration.tsonic) || declaration.initializer !== root || declaration.tsonic.initializer !== body.body)
    return callerDefect("an inferred initializer part is not its checked declaration's own expression execution", origin);
  if (part.part.kind === "enum-member-value") {
    if (declaration.kind !== "EnumMember" || part.definition !== body.owner || declaration.tsonic.declaration.kind !== "definition"
      || declaration.tsonic.declaration.definition !== part.definition)
      return callerDefect("an enum value part has no matching checked member and owner", origin);
    return typing.completion;
  }
  if (declaration.kind === "EnumMember") return callerDefect("an enum initializer requires its actual enum value part", origin);
  if (part.part.kind === "parameter-initializer") {
    if (declaration.kind !== "Parameter" || declaration.type !== null || declaration.tsonic.parent !== part.definition)
      return callerDefect("an inferred formal part has no matching checked parameter and callable owner", origin);
    const owner = declaration.parent === null ? null
      : deps.nodeOf({ kind: "item", value: { owner: part.definition, node: declaration.parent } });
    if (owner === null || owner.kind !== "FunctionDeclaration" && owner.kind !== "FunctionExpression" && owner.kind !== "ArrowFunction"
      && owner.kind !== "MethodDeclaration" && owner.kind !== "GetAccessor" && owner.kind !== "Constructor" && owner.kind !== "SetAccessor")
      return callerDefect("an inferred formal part has no actual checked callable parameter inventory", origin);
    const first = owner.parameters.nodes[0];
    const offset = first !== undefined && first.name.kind === "Identifier" && first.name.text === "this" ? 1 : 0;
    const index = part.part.index;
    if (!Number.isSafeInteger(index) || index < 0 || Object.is(index, -0)
      || owner.parameters.nodes[index + offset] !== declaration)
      return callerDefect("an inferred formal part does not name its actual checked formal position", origin);
  } else if (part.definition !== body.owner || declaration.type !== null
    || (part.part.kind === "variable" ? declaration.kind !== "VariableDeclaration" : declaration.kind !== "PropertyDeclaration"))
    return callerDefect("an inferred initializer part has no matching checked declaration kind and owner", origin);
  return typing.completion;
}

type ElaborationAttempt = ElaborationResult | Extract<Result<never>, { readonly kind: "refused" }>;

function finishElaboration(instance: BodyInstance, result: ElaborationAttempt): ElaborationResult {
  return result.kind === "refused"
    ? { kind: "no-result", instance, causes: [{ kind: "producer", refusal: result }], diagnostics: result.diagnostics }
    : result;
}

export function elaborateBody<State>(deps: ElaborateDeps<State>, input: ElaborateInput): ElaborationResult {
  const { instance, body, typing } = input;
  const cut = deps.cuts.body(body.body);
  if (cut !== null) return { kind: "no-result", instance, causes: [{ kind: "form", cut }], diagnostics: [] };
  const childStates = new Map<BodyId, ElaborationChild>();
  const bindings = artifactBindingsKey(instance.bindings);
  const normalize = (refusal: Extract<Result<never>, { readonly kind: "refused" }>): ElaborationNoResult =>
    ({ kind: "no-result", instance, causes: [{ kind: "producer", refusal }], diagnostics: refusal.diagnostics });
  for (const child of input.nestedBodies) {
    const owner = "kind" in child ? child.instance : child;
    if (childStates.has(owner.body))
      return callerDefect("a nested initializer must be its unique completed body or exact no-result under the same actual bindings", body.root.origin);
    if (artifactBindingsKey(owner.bindings) !== bindings) {
      let shared = false;
      if (instance.bindings.kind === "instantiated" && owner.bindings.kind === "parametric"
        && (!("kind" in child) || child.kind === "no-result")) {
        const stopped = admitTypePublicationStep(deps.typeWork, 1 + owner.body.length);
        if (stopped !== null)
          return normalize(refuseTypeConstruction(deps.typeWork, stopped, body.root.origin, { query: "elaborateBody", key: body.body }));
        const actual = deps.bodyOf(owner.body);
        if (actual !== null) {
          const declared = admitTypePublicationStep(deps.typeWork, 1 + actual.owner.length);
          if (declared !== null)
            return normalize(refuseTypeConstruction(deps.typeWork, declared, body.root.origin, { query: "elaborateBody", key: body.body }));
          const authored = deps.itemOf(actual.owner);
          const selected = body.root.kind === "SourceFile" ? checkedClassMemberTemplateOf(body.root, authored, actual, deps.itemOf,
            work => admitTypePublicationStep(deps.typeWork, work) === null)
            : checkedLocalFreeClosureTemplateOf(authored, actual, deps.bindingScopeOf(actual.owner));
          if (selected === null) {
            const stop = admitTypePublicationStep(deps.typeWork, 0)
              ?? compilerDefect("a class template read refused without its Types stop", body.root.origin);
            return normalize(refuseTypeConstruction(deps.typeWork, stop, body.root.origin, { query: "elaborateBody", key: body.body }));
          }
          shared = selected;
        }
      }
      if (!shared) return callerDefect("a nested execution must use the same actual bindings or its actual class declaration template", body.root.origin);
    }
    childStates.set(owner.body, child);
  }
  if (childStates.size !== body.nestedBodies.length || body.nestedBodies.some(nested => !childStates.has(nested)))
    return callerDefect("the nested execution inputs must retain the actual direct body inventory", body.root.origin);
  if (typing.kind === "no-result") {
    if (typing.instance.body !== instance.body || artifactBindingsKey(typing.instance.bindings) !== bindings)
      return callerDefect("an unavailable typing result must retain its actual body instance", body.root.origin);
    if (body.root.kind !== "SourceFile") return typing;
    const produced = elaborateModuleSyntax(deps, body.root, childStates, instance, typing);
    if (produced.kind === "ok") return compilerDefect("a blocked module cannot produce a complete source tree", body.root.origin);
    return produced.kind === "refused" ? normalize(produced) : produced;
  }
  return finishElaboration(instance, elaborateReady(deps, input, typing, childStates));
}

function elaborateReady<State>(deps: ElaborateDeps<State>, input: ElaborateInput,
  ready: Extract<ElaborateInput["typing"], { readonly kind: "ready" }>, childStates: ReadonlyMap<BodyId, ElaborationChild>,
): ElaborationAttempt {
  const { instance, body } = input;
  const { constraints, solution, template } = ready;
  const root = body.root;
  const rootOrigin = root.origin;
  if (instance.body !== body.body) callerDefect("the instance names another body than the checked body", rootOrigin);
  const scope = input.scope;
  const scopeUsesBindings = scope.classParameters.length !== 0 || scope.methodParameters.length !== 0
    || scope.capturedParameters.length !== 0 || scope.selfOwners.length !== 0;
  if (instance.bindings.kind === "instantiated") {
    if (scopeUsesBindings) notElaboratedYet("substitution and decision replay over a nonempty qualified binding scope", rootOrigin);
    if (template === null && input.constantExecution?.kind !== "initializer")
      return callerDefect("a bound instance without its template", rootOrigin);
    const bindings = instance.bindings.bindings;
    if (bindings.classBindings.length !== 0 || bindings.methodBindings.length !== 0 || bindings.capturedBindings.length !== 0 || bindings.selfBindings.length !== 0)
      callerDefect("the selected bindings are not the complete vector of the actual empty scope", rootOrigin);
    if (template !== null && (template.body !== body.body || template.owner !== body.owner || template.bindings.kind !== "parametric"))
      callerDefect("the selected instance does not retain its actual parametric body template", rootOrigin);
  }
  if (instance.bindings.kind === "parametric" && template !== null) callerDefect("a template instance given a template", rootOrigin);
  if (constraints.body !== body.body) callerDefect("the constraint system of another body", rootOrigin);
  if (solution.group !== constraints.group) callerDefect("a solution of another group", rootOrigin);
  const typing = solution.bodies.find(candidate => candidate.body === body.body)
    ?? callerDefect("the solution has no body typing for the body", rootOrigin);
  if (typing.captures.length !== body.captures.length || typing.captures.some((row, index) => {
    const captured = body.captures[index];
    return captured === undefined || row.local.body !== captured.body || !Object.is(row.local.local, captured.local);
  })) return callerDefect("the solved capture modes must retain the actual ordered qualified body captures", rootOrigin);
  if (template !== null && (template.signature !== typing.signature || template.completion !== typing.completion ||
    template.yielded !== typing.yielded || template.sent !== typing.sent))
    callerDefect("the selected closed-scope replay does not retain the solved template body channels", rootOrigin);
  const executionUnit = { query: "elaborateBody", key: body.body };
  let classReceiver: TirDeclaredReceiver | undefined;
  let literalReceiver: TirLiteralReceiver | undefined;
  let constructorClass: Extract<HirNode, { readonly kind: "ClassDeclaration" }> | null = null;
  const lexicalClass = scope.selfOwners.at(-1);
  if (lexicalClass !== undefined) {
    const unit = { query: "elaborateBody", key: body.body };
    let stop: TypePublicationStop | null = null;
    const receiver = checkedClassReceiverOwnerOf(body, lexicalClass, deps.itemOf,
      (work, records) => (stop = admitTypePublicationStep(deps.typeWork, work, records)) === null);
    if (receiver === null) return refuseTypeConstruction(deps.typeWork,
      stop ?? compilerDefect("a class receiver admission did not return its stop", rootOrigin), rootOrigin, unit);
    if (receiver !== false) {
      const { owner, role } = receiver;
      const signature = deps.signatureOf(typing.signature);
      if (owner.tsonic.definition !== lexicalClass || signature.receiver !== null)
        return callerDefect("an implicit class receiver has its own checked lexical class and no authored signature receiver", rootOrigin);
      if (signature.kind === "construct" && owner.kind === "ClassDeclaration") constructorClass = owner;
      const retained = admitTypePublicationStep(deps.typeWork, 1, 2);
      if (retained !== null) return refuseTypeConstruction(deps.typeWork, retained, rootOrigin, unit);
      const table = viewTypes(deps.types);
      const selected = internTypeGraph({ types: deps.types, work: deps.typeWork }, {
        typeBase: table.terms.length, signatureBase: table.signatures.length, terms: [{ kind: "self", owner: lexicalClass }], signatures: [],
      });
      if (selected.kind !== "complete") return refuseTypeConstruction(deps.typeWork, selected, rootOrigin, unit);
      classReceiver = { ...(role === "local-initializer" ? { role, member: receiver.member } : { role }),
        declaration: { owner: lexicalClass, node: owner.id }, storage: requirePresent(selected.value.types[0],
        failure("compiler defect", "the actual receiver type was not retained", rootOrigin)) };
    }
  }
  if (classReceiver === undefined && root.kind === "Block") {
    const receiver = deps.objectLiteralOfMethod(body, (literal, method, owner): TirLiteralReceiver
      | { readonly kind: "refused"; readonly stop: TypePublicationStop } => {
      const paid = admitTypePublicationStep(deps.typeWork, 8 + owner.length, 2);
      if (paid !== null) return { kind: "refused", stop: paid };
      const selected = method.tsonic;
      if (selected.definition !== body.owner || selected.body !== body.body)
        return callerDefect("a literal receiver must belong to its actual checked method body", rootOrigin);
      const payload = literal.tsonic;
      const context = payload.role === "value" ? payload.value.views.contextual : null;
      const contract = selected.objectMember;
      const member = contract?.kind === "available" && contract.value.length === 1 ? contract.value[0] : undefined;
      if (context?.kind !== "available" || context.value === null || member?.kind !== "declared"
        || deps.signatureOf(typing.signature).receiver !== null)
        return notElaboratedYet("a literal method without its selected contextual receiver", rootOrigin);
      return { role: "object-method", literal: { body: owner, node: literal.id }, member: member.declaration, storage: context.value } satisfies TirLiteralReceiver;
    });
    if (receiver !== null && "kind" in receiver) return refuseTypeConstruction(deps.typeWork, receiver.stop, rootOrigin, executionUnit);
    literalReceiver = receiver ?? undefined;
  }
  const moduleStatements = root.kind === "SourceFile" ? root.statements.nodes : null;
  if (moduleStatements !== null && (input.initializers.length !== 0 || body.params.length !== 0
    || body.captures.length !== 0))
    return callerDefect("a module has no formal inputs or captures", rootOrigin);
  const children = new Map<BodyId, TirBody>();
  for (const [id, child] of childStates) if (!("kind" in child)) children.set(id, child);

  const skipped: NodeId[] = [];
  let classKeys: Map<NodeId, ReadonlyMap<NodeId, ClassKeyPlan>> | null = null;
  if (moduleStatements !== null) {
    for (const statement of moduleStatements) {
      if (!isInlineModuleStatement(statement)) skipped.push(statement.id);
      if (statement.kind !== "ClassDeclaration" || deps.cuts.syntax(statement) !== null) continue;
      let expressions: Map<NodeId, ClassKeyPlan> | null = null;
      const stop = visitCheckedClassKeys(statement, work => admitTypePublicationStep(deps.typeWork, work),
        node => deps.cuts.syntax(node) === null, (name, expression) => {
          const role = admitTypePublicationStep(deps.typeWork);
          if (role !== null) return role;
          const direct = name.tsonic.directGlobalSymbol;
          const paid = admitTypePublicationStep(deps.typeWork, direct ? 12 : 1, (expressions === null ? 3 : 2) + (direct ? 6 : 0));
          if (paid !== null) return paid;
          const key: ClassKeyPlan = direct ? symbolKey(deps, name, expression)
            : { kind: "expression", root: expression };
          (expressions ??= new Map()).set(name.id, key);
          return null;
        });
      const unit = { query: "elaborateBody", key: body.body };
      if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, statement.origin, unit);
      if (expressions !== null) {
        const retain = admitTypePublicationStep(deps.typeWork, 1, classKeys === null ? 2 : 1);
        if (retain !== null) return refuseTypeConstruction(deps.typeWork, retain, statement.origin, unit);
        (classKeys ??= new Map()).set(statement.id, expressions);
      }
    }
    for (const child of children.values()) skipped.push(child.root.id);
  } else {
    for (const state of childStates.values()) {
      if ("kind" in state && state.kind === "no-result") continue;
      const child = "kind" in state ? state.body : state;
      const path = decodeBodyId(child.body);
      if (path.kind === "decoded" && path.value.role === "function" && child.root.parent !== null) {
        const stopped = admitTypePublicationStep(deps.typeWork, 1 + child.owner.length);
        if (stopped !== null)
          return refuseTypeConstruction(deps.typeWork, stopped, rootOrigin, { query: "elaborateBody", key: body.body });
        const owner = deps.nodeOf({ kind: "item", value: { owner: child.owner, node: child.root.parent } });
        if ((owner?.kind === "ArrowFunction" || owner?.kind === "FunctionExpression") && !("role" in owner.tsonic)
          && owner.tsonic.body === child.body && owner.body?.id === child.root.id) skipped.push(child.root.id);
      }
      if (path.kind === "decoded" && (path.value.role === "layout-operand"
        || path.value.role === "initializer" && child.root.parent !== null
          && deps.nodeOf({ kind: "item", value: { owner: child.owner, node: child.root.parent } })?.kind === "BindingElement"))
        skipped.push(child.root.id);
    }
  }
  const nodes = root.kind === "SourceFile"
    ? walkCheckedModuleExecution(root, skipped, statement => {
      const keys = classKeys?.get(statement.id);
      return keys === undefined ? null : executingClassKeys(keys.values());
    })
    : walkSyntaxTree(root, skipped);
  const first = root.id;
  const modulePositions = moduleStatements === null && skipped.length === 0 ? null : new Map<NodeId, number>();
  let previous = -1;
  for (const [position, node] of nodes.entries()) {
    if (modulePositions === null) {
      if (node.id !== first + position) callerDefect("the body's node identities are not one preorder range", node.origin);
    } else {
      if (node.id <= previous) return callerDefect(moduleStatements === null
        ? "the body's executing identities must follow source preorder" : "the module's executing identities must follow source preorder", node.origin);
      modulePositions.set(node.id, position);
      previous = node.id;
    }
  }
  const nodePosition = (id: NodeId): number => modulePositions === null ? id - first : modulePositions.get(id) ?? -1;
  const positionOf = (reference: NodeRef): number => {
    if (reference.body !== body.body) callerDefect("an occurrence of another body", rootOrigin);
    const position = nodePosition(reference.node);
    return position >= 0 && position < nodes.length ? position : callerDefect("an occurrence outside the body", rootOrigin);
  };
  const originAt = (position: number): Origin => requirePresent(nodes[position], failure("compiler defect", "a position without a node", rootOrigin)).origin;

  const operations: (TypedOperation | undefined)[] = [];
  let selections: Map<number, TyId | { readonly left: TyId; readonly right: TyId; readonly result: TyId;
    readonly disposition: "left" | "right" | "dynamic" }> | null = null;
  const flows: (Flow | undefined)[] = [];
  const variables: ({ readonly kind: "local" | "literal" | "literal-decision"; readonly id: number; readonly type: TyId }
    | { readonly kind: "signed-literal"; readonly type: TyId; readonly literal: Extract<LiteralValue, { readonly kind: "number" | "bigint" }> }
    | { readonly kind: "contextual-literal"; readonly type: TyId; target: number | null } | undefined)[] = [];
  const applications: ((RuleOutcome<ApplicationDecision> & { readonly forwarding?: ForwardedFormalResult }) | undefined)[] = [];
  let classQualifiers: Map<number, Exclude<NonNullable<TirOrdinaryApplication["receiver"]>, TirBoundReceiver>> | null = null;
  let receiverCalls: Map<number, { readonly kind: "virtual"; readonly node: NodeId; readonly carrier: TyId }
    | TirBoundReceiver> | null = null;
  let classQualifierTypes: Map<number, TyId> | null = null;
  let constructions: Map<number, ClassConstructionDecision> | null = null;
  let iterations: Map<number, IteratorDecision> | null = null;
  let closures: Map<number, ClosureDecision> | null = null;
  const members: (Extract<ConstraintDecision, { readonly kind: "member" }> | undefined)[] = [];
  const indexes: (IndexDecision | undefined)[] = [];
  const calleeTypes = new Map<NodeId, TyId>();
  const read = { operations: new Set<number>(), flows: new Set<number>(), variables: new Set<number>(), applications: new Set<number>(),
    members: new Set<number>(), indexes: new Set<number>() };
  const finals: (TyId | undefined)[] = [];
  for (const final of solution.variables) finals[final.variable] = final.value.type;
  const finalType = (type: TyId, origin: Origin): TyId => {
    const term = deps.typeOf(type);
    if (term.kind !== "open") return type;
    if (term.group !== solution.group) return callerDefect("a flow references an inference variable of another group", origin);
    return finals[term.variable] ?? callerDefect("a flow references an unfinalized inference variable", origin);
  };
  const retainQualifierTerminal = (id: NodeId, carrier: TyId, origin: Origin): Result<never> | null => {
    const admission = admitTypePublicationStep(deps.typeWork, 1, classQualifierTypes === null ? 2 : 1);
    if (admission !== null) return refuseTypeConstruction(deps.typeWork, admission, origin, { query: "elaborateBody", key: body.body });
    const terminal = nodePosition(id);
    const name = nodes[terminal];
    const type = finalType(carrier, origin);
    if (name?.kind !== "Identifier" || name.tsonic.role !== "value" || name.tsonic.value.views.read.kind !== "available"
      || name.tsonic.value.views.read.value !== type)
      return callerDefect("a sequenced class qualifier must retain its actual class name and type", origin);
    (classQualifierTypes ??= new Map()).set(terminal, type);
    return null;
  };
  const storageOf: (TyId | undefined)[] = [];
  const captureLocals = new Map<BodyId, Map<LocalId, LocalId | null>>();
  for (const row of typing.captures) {
    let rows = captureLocals.get(row.local.body);
    if (rows === undefined) { rows = new Map(); captureLocals.set(row.local.body, rows); }
    if (rows.has(row.local.local)) return callerDefect("a body cannot repeat a qualified capture", rootOrigin);
    rows.set(row.local.local, null);
  }
  for (const local of body.locals) if (local.role === "capture") {
    const captured = local.capturedFrom;
    const rows = captured === null ? undefined : captureLocals.get(captured.body);
    if (captured === null || rows === undefined || !rows.has(captured.local))
      return callerDefect("an actual capture slot must name a retained qualified capture", rootOrigin);
    if (rows.get(captured.local) !== null) return callerDefect("a body cannot duplicate its actual captured local slot", rootOrigin);
    rows.set(captured.local, local.id);
  }
  for (const rows of captureLocals.values()) for (const slot of rows.values())
    if (slot === null) return callerDefect("a retained capture requires its actual local slot", rootOrigin);
  for (const solved of solution.constraints) {
    if (solved.constraint.body !== body.body) continue;
    const constraint = constraints.constraints[solved.constraint.index]
      ?? callerDefect("a solved constraint names no constraint of the body", rootOrigin);
    const position = positionOf(constraint.occurrence);
    const origin = originAt(position);
    const decision = solved.decision;
    if (constraint.kind === "op") {
      if (constraint.operator === "conditional" || constraint.operator === "coalesce") {
        const node = nodes[position];
        const conditional = constraint.operator === "conditional";
        const matches = conditional ? node?.kind === "ConditionalExpression"
          : node?.kind === "BinaryExpression" && node.tsonic.role === "short-circuit" && node.operatorToken.kind === "QuestionQuestionToken";
        if (!matches || selections?.has(position) || decision.kind !== (conditional ? "selection" : "coalesce")
          || constraint.operands.length !== (conditional ? 3 : 2) || finalType(constraint.result, origin) !== decision.result)
          return callerDefect("a selection must retain its actual authored roles and solved result", origin);
        const unit = { query: "elaborateBody", key: body.body };
        const paid = admitTypePublicationStep(deps.typeWork, conditional ? 1 : 4, (selections === null ? 2 : 1) + (conditional ? 0 : 1));
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, unit);
        if (decision.kind === "coalesce") {
          const [first, second] = constraint.operands;
          if (first === undefined || second === undefined) return callerDefect("a coalescence needs both solved operands", origin);
          const left = finalType(first, origin);
          const right = finalType(second, origin);
          const fitLeft = decision.literalInputs === "left" || decision.literalInputs === "both";
          const fitRight = decision.literalInputs === "right" || decision.literalInputs === "both";
          const fit = (side: "left" | "right", source: TyId) => {
            const retained = admitTypePublicationStep(deps.typeWork, 1, 3);
            if (retained !== null) return refuseTypeConstruction(deps.typeWork, retained, origin, unit);
            if (node?.kind !== "BinaryExpression") return callerDefect("a coalescing operand requires its binary expression", origin);
            const slot = nodePosition(node[side].id);
            if (flows[slot] !== undefined) return callerDefect("two conversions on the same coalescing operand", origin);
            flows[slot] = { embedding: scalarEmbeddingOf("literal-fit", "value"), source, destination: decision.result, role: "selection" };
            return null;
          };
          const refusal = (fitLeft ? fit("left", left) : null) ?? (fitRight ? fit("right", right) : null);
          if (refusal !== null) return refusal;
          (selections ??= new Map()).set(position, { left: fitLeft ? decision.result : left, right: fitRight ? decision.result : right,
            result: decision.result, disposition: decision.disposition });
        } else (selections ??= new Map()).set(position, decision.result);
        continue;
      }
      if (operations[position] !== undefined) callerDefect("two operator decisions at one occurrence", origin);
      if (decision.kind === "deferred") notElaboratedYet("a retained (deferred) operator decision", origin);
      if (decision.kind !== "op") return callerDefect(`an operator constraint solved by a decision of kind ${decision.kind}`, origin);
      const node = nodes[position];
      if (node?.kind === "PrefixUnaryExpression" && prefixOperatorOf(node.operator) !== constraint.operator)
        return callerDefect("the unary operator constraint must retain its authored operator", origin);
      if (node?.kind === "VoidExpression" && constraint.operator !== "void")
        return callerDefect("the void operator constraint must retain its authored operator", origin);
      if (node?.kind === "TypeOfExpression" && constraint.operator !== "typeof")
        return callerDefect("the typeof constraint must retain its authored operator", origin);
      if (node?.kind === "CaseClause" && constraint.operator !== "===")
        return callerDefect("a case comparison must retain strict equality", origin);
      if (node?.kind === "BinaryExpression") {
        const authored = compoundAssignmentOperatorOf(node.operatorToken.kind);
        if (authored !== null && constraint.operator !== authored)
          return callerDefect("the compound assignment must retain its authored operator", origin);
      }
      const arithmetic = constraint.operator === "++" ? "+" : constraint.operator === "--" ? "-" : constraint.operator;
      if ((decision.operation.operation.kind === "native-operator" || decision.operation.operation.kind === "bigint-operator"
        || decision.operation.operation.kind === "mixed-integer-comparison" || decision.operation.operation.kind === "integer-shift")
        && decision.operation.operation.operator !== constraint.operator
        || decision.operation.operation.kind === "floating-arithmetic" && decision.operation.operation.operator !== arithmetic)
        return callerDefect("the native operator decision must retain its selected operator", origin);
      if (decision.operation.operation.kind === "integer-division" && decision.operation.operation.law.operator !== constraint.operator)
        return callerDefect("the native integer division decision must retain its selected operator", origin);
      const scope = constraint.permissionScope;
      if (scope !== null) positionOf(scope);
      operations[position] = { decision: decision.operation, permissionScope: scope === null ? null : scope.node };
    } else if (constraint.kind === "closure") {
      const source = nodes[position];
      if ((source?.kind !== "ArrowFunction" && source?.kind !== "FunctionExpression") || "role" in source.tsonic
        || source.tsonic.body !== constraint.created || closures?.has(position) || decision.kind !== "closure"
        || finalType(constraint.result, origin) !== decision.closure.carrier)
        return callerDefect("closure elaboration needs the actual solved creator, child and carrier", origin);
      const cut = admitTypePublicationStep(deps.typeWork, 1, closures === null ? 2 : 1);
      if (cut !== null) return refuseTypeConstruction(deps.typeWork, cut, origin, { query: "elaborateBody", key: body.body });
      if (captureLocals.size !== 0) for (let index = 0; index < constraint.captures.length; index += 1) {
        const read = admitTypePublicationStep(deps.typeWork, 3);
        if (read !== null) return refuseTypeConstruction(deps.typeWork, read, origin, executionUnit);
        const capture: ClosureCapture | undefined = constraint.captures[index];
        if (capture === undefined) return callerDefect("a closure constraint has a missing capture", origin);
        if (capture.local.body === body.body) continue;
        const slot = captureLocals.get(capture.local.body)?.get(capture.local.local);
        const storage = finalType(capture.type, origin);
        if (slot === undefined || slot === null || storageOf[slot] !== undefined && storageOf[slot] !== storage)
          return callerDefect("a forwarded capture must retain its exact incoming storage", origin);
        storageOf[slot] = storage;
      }
      (closures ??= new Map()).set(position, decision.closure);
    } else if (constraint.kind === "construct-literal") {
      const node = nodes[position];
      if (decision.kind !== "construct-literal" || operations[position] !== undefined
        || decision.operation.result !== finalType(constraint.inferredResult ?? constraint.destination ?? constraint.result, origin))
        return callerDefect("a literal requires its one actual selected construction operation", origin);
      const { operands, operation } = decision.operation;
      if (node?.kind === "ObjectLiteralExpression") {
        if (operation.kind !== "object-construction" || decision.operation.execution.kind !== "object-initialization")
          return callerDefect("an object literal requires its selected allocation and initialization", origin);
        if (operands.length !== operation.fields.length || constraint.parts.length !== operation.fields.length)
          return callerDefect("an object literal requires one destination for each initializer", origin);
        let fieldIndex = 0;
        for (const property of node.properties.nodes) {
          if (property.kind === "MethodDeclaration") continue;
          const paid = admitTypePublicationStep(deps.typeWork, 4, 1);
          if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, { query: "elaborateBody", key: body.body });
          const source = constraint.parts[fieldIndex];
          const field = operation.fields[fieldIndex];
          const destination = operands[fieldIndex++];
          if (property?.kind === "SpreadAssignment") {
            if (source?.kind !== "property-spread" || field?.kind !== "spread" || field.source.body !== body.body
              || field.source.node !== property.id || source.occurrence.node !== property.id || source.occurrence.body !== body.body
              || destination !== finalType(source.type, property.origin))
              return callerDefect("a spread must consume its own evaluated source and selected property reads", property.origin);
            continue;
          }
          if ((property?.kind !== "PropertyAssignment" && property?.kind !== "ShorthandPropertyAssignment") || source?.kind !== "property" || field === undefined || field.kind === "spread" || destination === undefined
            || source.occurrence.body !== body.body || source.occurrence.node !== property.id
            || field.source.body !== body.body || field.source.node !== property.id || field.embedding.kind === "refused")
            return callerDefect("a selected object field must belong to its authored initializer", origin);
          const operand = property.kind === "ShorthandPropertyAssignment" ? property.name : property.initializer;
          const slot = nodePosition(operand.id);
          if (slot < 0 || nodes[slot] !== operand || flows[slot] !== undefined)
            return callerDefect("an object field needs its actual initializer conversion", property.origin);
          flows[slot] = { embedding: field.embedding, source: finalType(source.type, property.origin), destination, role: "initialization" };
        }
        if (fieldIndex !== operands.length) return callerDefect("an object construction retains its complete data initializer sequence", origin);
        operations[position] = { decision: decision.operation, permissionScope: null };
        continue;
      }
      if (node?.kind !== "ArrayLiteralExpression") return callerDefect("a literal construction must belong to its literal", origin);
      if (operation.kind !== "exact-array-construction" && operation.kind !== "array-construction")
        return callerDefect("an array literal requires its actual selected construction", origin);
      const native = operation.kind === "exact-array-construction";
      if (native ? decision.operation.execution.kind !== "array-initialization"
        : decision.operation.execution.kind !== "pure")
        return callerDefect("an array literal requires its actual fixed or native construction execution", origin);
      if (operation.parts.length !== node.elements.nodes.length || operation.parts.length !== constraint.parts.length
        || operands.length !== operation.parts.length)
        return callerDefect("an array literal retains every authored operand in order", origin);
      for (let index = 0; index < operation.parts.length; index += 1) {
        const part = operation.parts[index];
        const source = constraint.parts[index];
        const element = node.elements.nodes[index];
        const destination = operands[index];
        const spread = element?.kind === "SpreadElement";
        const operand = spread ? element.expression : element;
        if (part === undefined || operand === undefined || destination === undefined
          || (native ? !("kind" in part) || part.kind !== (spread ? "spread" : "element")
            : !("part" in part) || part.part !== index || spread)
          || source?.kind !== (spread ? "spread" : "element")
          || part.source.body !== body.body || part.source.node !== operand.id
          || source.occurrence.body !== body.body || source.occurrence.node !== operand.id)
          return callerDefect("an array part binds its actual authored operand", origin);
        const from = finalType(source.type, operand.origin);
        if (!("embedding" in part)) {
          if (!spread || from !== destination) return callerDefect("a native range must keep its actual array carrier", origin);
          continue;
        }
        const slot = positionOf(part.source);
        if (flows[slot] !== undefined || part.embedding.kind === "refused")
          return callerDefect("an array element requires its one actual initialization fit", operand.origin);
        flows[slot] = { embedding: part.embedding, source: from, destination, role: "initialization" };
      }
      operations[position] = { decision: decision.operation, permissionScope: null };
    } else if (constraint.kind === "eq") {
      const node = nodes[position];
      if (decision.kind !== "eq" || constraint.sourceView !== "optional-present" && !decision.equivalent)
        return callerDefect("a carrier equality requires its actual operand roles", origin);
      const leftType = finalType(constraint.left, origin);
      const rightType = finalType(constraint.right, origin);
      if (constraint.sourceView === "optional-present") {
        if (node?.kind !== "BinaryExpression" || node.tsonic.role !== "short-circuit" || node.operatorToken.kind !== "QuestionQuestionToken")
          return callerDefect("an optional-present demand must belong to an authored coalescence", origin);
        const unit = { query: "elaborateBody", key: body.body };
        const admission = admitTypePublicationStep(deps.typeWork, 4);
        if (admission !== null) return refuseTypeConstruction(deps.typeWork, admission, origin, unit);
        const literal = checkedResultLiteralOf(node.right, "coalescing-fallback", () => admitTypePublicationStep(deps.typeWork));
        if (literal.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, literal.stop, origin, unit);
        const selected = literal.site === null ? undefined : variables[nodePosition(literal.site.id)];
        const target = deps.typeOf(constraint.right);
        const operation = constraints.constraints[solved.constraint.index + 1];
        if (selected?.kind !== "literal-decision" || target.kind !== "open" || target.group !== solution.group || selected.id !== target.variable
          || operation?.kind !== "op" || operation.operator !== "coalesce" || operation.occurrence.body !== constraint.occurrence.body
          || operation.occurrence.node !== node.id || operation.operands.length !== 2 || operation.operands[0] !== constraint.left)
          return callerDefect("a coalescing carrier demand must retain its actual literal and left operand", origin);
        let stop: TypePublicationStop | null = null;
        const carrier = nativeCoalescingResultOf(leftType, rightType, type =>
          (stop ??= admitTypePublicationStep(deps.typeWork)) === null ? deps.typeOf(type) : null,
        (steps, records) => (stop ??= admitTypePublicationStep(deps.typeWork, steps, records)) === null);
        if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, origin, unit);
        if (carrier.kind !== "selected" || (carrier.disposition === "dynamic") !== decision.equivalent
          || decision.equivalent && leftType === rightType)
          return callerDefect("a coalescing carrier demand must retain the left operand's present type", origin);
        continue;
      }
      if (leftType !== rightType) {
        let stop: TypePublicationStop | null = null;
        const read = (type: TyId) => (stop ??= admitTypePublicationStep(deps.typeWork)) === null ? deps.typeOf(type) : null;
        const source = read(leftType);
        let carrier: TyId | null = null;
        if (source?.kind === "literal" && source.value.kind === "bigint" && constraint.sourceView !== "destination-literal")
          carrier = source.base;
        else if (source !== null && (constraint.sourceView === "scalar-equality" || constraint.sourceView === "destination-literal")) {
          const present = nativeNumericPeerOf(source, deps.typeOf,
            (steps, records) => (stop ??= admitTypePublicationStep(deps.typeWork, steps, records)) === null);
          if (present !== "resource-stop") carrier = present;
        }
        if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, origin, { query: "elaborateBody", key: body.body });
        if (carrier !== rightType)
          return callerDefect("a literal carrier demand must retain the actual peer's native carrier", origin);
      }
      if (constraint.sourceView === "destination-literal") {
        let literal = node?.kind === "NumericLiteral" || node?.kind === "BigIntLiteral";
        if (node?.kind === "PrefixUnaryExpression" && (node.operator === "PlusToken" || node.operator === "MinusToken")) {
          const checked = checkedResultLiteralOf(node, "signed-token", () => admitTypePublicationStep(deps.typeWork));
          if (checked.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, checked.stop, origin, { query: "elaborateBody", key: body.body });
          literal = checked.site === node;
        }
        const selected = literal ? variables[position] : undefined;
        const type = deps.typeOf(constraint.right);
        if (selected?.kind !== "literal-decision" || type.kind !== "open" || type.group !== solution.group || selected.id !== type.variable)
          return callerDefect("a destination carrier demand requires its actual solved literal operand", origin);
        continue;
      }
      if (node?.kind !== "BinaryExpression" && node?.kind !== "CaseClause" && node?.kind !== "ConditionalExpression")
        return callerDefect("a peer carrier demand requires its actual binary operator, case or conditional", origin);
      if (node.kind === "CaseClause" || node.kind === "ConditionalExpression" || node.tsonic.role === "arithmetic" || node.tsonic.role === "comparison") {
        const unit = { query: "elaborateBody", key: body.body };
        const admission = admitTypePublicationStep(deps.typeWork, 4);
        if (admission !== null) return refuseTypeConstruction(deps.typeWork, admission, origin, unit);
        const operation = constraints.constraints[solved.constraint.index + 1];
        let left: Expression<CheckedPhase>;
        let right: Expression<CheckedPhase>;
        let writtenOperator: ReturnType<typeof binaryOperatorOf> | "conditional";
        const firstOperand = node.kind === "ConditionalExpression" ? 1 : 0;
        if (node.kind === "CaseClause") {
          const paid = admitTypePublicationStep(deps.typeWork, 2);
          if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, unit);
          const cases = node.parent === null ? undefined : nodes[nodePosition(node.parent)];
          const owner = cases?.kind !== "CaseBlock" || cases.parent === null ? undefined : nodes[nodePosition(cases.parent)];
          if (owner?.kind !== "SwitchStatement" || owner.caseBlock !== cases)
            return callerDefect("a case carrier demand requires its actual enclosing switch subject", origin);
          left = owner.expression;
          right = node.expression;
          writtenOperator = "===";
        } else if (node.kind === "ConditionalExpression") {
          left = node.whenTrue;
          right = node.whenFalse;
          writtenOperator = "conditional";
        } else {
          left = node.left;
          right = node.right;
          writtenOperator = binaryOperatorOf(node.operatorToken.kind);
        }
        while (left.kind === "ParenthesizedExpression") {
          const stopped = admitTypePublicationStep(deps.typeWork);
          if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, origin, unit);
          left = left.expression;
        }
        while (right.kind === "ParenthesizedExpression") {
          const stopped = admitTypePublicationStep(deps.typeWork);
          if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, origin, unit);
          right = right.expression;
        }
        const isLiteral = (operand: Expression<CheckedPhase>) =>
          operand.kind === "NumericLiteral" || operand.kind === "BigIntLiteral" || operand.kind === "PrefixUnaryExpression"
            && variables[nodePosition(operand.id)]?.kind === "literal-decision";
        const leftLiteral = isLiteral(left);
        const rightLiteral = isLiteral(right);
        const literal = leftLiteral === rightLiteral ? null : leftLiteral ? left : right;
        const selected = literal === null ? undefined : variables[nodePosition(literal.id)];
        const target = deps.typeOf(constraint.right);
        if (literal === null || selected?.kind !== "literal-decision" || target.kind !== "open"
          || target.group !== solution.group || selected.id !== target.variable || operation?.kind !== "op"
          || operation.occurrence.body !== constraint.occurrence.body || operation.occurrence.node !== node.id
          || operation.operator !== writtenOperator
          || operation.operator === "in" || operation.operator === "instanceof"
          || constraint.sourceView === "scalar-equality" && operation.operator !== "==" && operation.operator !== "==="
            && operation.operator !== "!=" && operation.operator !== "!=="
          || operation.operands.length !== firstOperand + 2 || operation.operands[firstOperand + (literal === left ? 0 : 1)] !== constraint.right
          || operation.operands[firstOperand + (literal === left ? 1 : 0)] !== constraint.left)
          return callerDefect("an operator carrier equality must name its actual literal and peer operands", origin);
      } else if (constraint.sourceView !== "direct" || node.tsonic.role !== "assignment" || compoundAssignmentOperatorOf(node.operatorToken.kind) === null) {
        return callerDefect("a storage carrier equality requires its actual compound assignment", origin);
      }
    } else if (constraint.kind === "flow") {
      if (flows[position] !== undefined) callerDefect("two flow decisions at one occurrence", origin);
      if (decision.kind === "deferred") {
        const { deferred } = decision;
        if (instance.bindings.kind !== "parametric" || deferred.invocation.rule !== "embed"
          || deferred.invocation.input.from.type !== finalType(constraint.from, origin)
          || deferred.result !== finalType(constraint.to, origin)
          || deferred.invocation.input.to.type !== deferred.result || deferred.invocation.input.role !== constraint.role)
          return callerDefect("a deferred conversion must retain its parametric flow and actual endpoints", origin);
        flows[position] = { embedding: decision, source: deferred.invocation.input.from.type,
          destination: deferred.result, role: constraint.role };
        continue;
      }
      if (decision.kind !== "flow") return callerDefect(`a flow constraint solved by a decision of kind ${decision.kind}`, origin);
      flows[position] = { embedding: decision.embedding, source: finalType(constraint.from, origin),
        destination: finalType(constraint.to, origin), role: constraint.role };
    } else if (constraint.kind === "member") {
      if (decision.kind !== "member" || members[position] !== undefined
        || (constraint.access === "call") !== (decision.member.location.kind === "method"))
        return callerDefect("a member access retains its one actual selected member decision", origin);
      const result = decision.refinement === null
        ? constraint.access === "write" ? decision.member.write : decision.member.read
        : decision.refinement.result;
      if (decision.refinement !== null && (constraint.access !== "read" || decision.refinement.source !== decision.member.read))
        return callerDefect("a refined field value must retain its selected read storage", origin);
      const finalized = finalType(constraint.result, origin);
      const expressionType = constraint.chain === "result" || constraint.chain === "guarded-result" ? deps.typeOf(finalized) : null;
      if (result === null || result !== finalized && (expressionType?.kind !== "optional" || expressionType.value !== result))
        return callerDefect("a selected member access retains its actual finalized result type", origin);
      const location = decision.member.location;
      if (constraint.inferredField !== undefined && (constraint.inferredField.part.definition !== decision.member.primary
        || constraint.inferredField.part.part.kind !== "field" || location.kind !== "data" && location.kind !== "static"
        || deps.typeOf(constraint.result).kind !== "open"))
        return callerDefect("an inferred field must retain its solved declaration and access type", origin);
      if (location.kind === "accessor" && location.receiver === "static") {
        const node = nodes[position];
        if ((node?.kind !== "PropertyAccessExpression" && node?.kind !== "ElementAccessExpression")
          || node.expression.id !== location.qualifier.node)
          return callerDefect("a selected static accessor retains its actual checked qualifier", origin);
        if (location.qualifier.sequenceTerminal !== null) {
          const stopped = retainQualifierTerminal(location.qualifier.sequenceTerminal, constraint.receiver, origin);
          if (stopped !== null) return stopped;
        }
      }
      members[position] = decision;
    } else if (constraint.kind === "index") {
      if (decision.kind !== "index" || indexes[position] !== undefined || nodes[position]?.kind !== "ElementAccessExpression")
        return callerDefect("an index must retain its one actual selected operand decision", origin);
      const result = finalType(constraint.result, origin);
      const selected = decision.index;
      if (selected.receiver !== finalType(constraint.receiver, origin) || selected.key !== finalType(constraint.key, origin)
        || selected.read !== (constraint.access === "write" ? null : result)
        || selected.write !== (constraint.access === "read" ? null : result))
        return callerDefect("an index must retain its finalized receiver, key and reached types", origin);
      indexes[position] = selected;
    } else if (constraint.kind === "call") {
      if (applications[position] !== undefined)
        return callerDefect("a call must retain its one selected application decision", origin);
      const node = nodes[position];
      if (node?.kind !== "CallExpression") return callerDefect("a call decision must name its actual call syntax", origin);
      if (decision.kind === "op" && decision.operation.operation.kind === "native-default") {
        if (operations[position] !== undefined || decision.operation.execution.kind !== "pure"
          || decision.operation.operands.length !== 0 || decision.operation.result !== finalType(constraint.application.result, origin))
          return callerDefect("a native default retains its actual selected type and no runtime operands", origin);
        operations[position] = { decision: decision.operation, permissionScope: null };
        continue;
      }
      if (decision.kind === "call") {
        if (decision.operation !== null) {
          if (decision.operation.kind !== "decided" || operations[position] !== undefined
            || decision.operation.decision.result !== decision.application.result)
            return callerDefect("a native call operation must retain its actual selected application result", origin);
          const scope = constraint.application.permissionScope;
          if (scope !== null) positionOf(scope);
          operations[position] = { decision: decision.operation.decision, permissionScope: scope === null ? null : scope.node };
        }
        applications[position] = { kind: "decided", decision: decision.application };
        const rest = decision.application.parameters.at(-1);
        if (rest?.kind === "array-rest") {
          const fixed = decision.application.parameters[rest.parameter - 1];
          let partIndex = 0;
          for (let argumentIndex = 0; argumentIndex < rest.arguments.length; argumentIndex += 1) {
            const paid = admitTypePublicationStep(deps.typeWork);
            if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, { query: "elaborateBody", key: body.body });
            const authored = rest.arguments[argumentIndex];
            const argument = authored === undefined ? undefined : constraint.application.arguments[authored];
            const field = authored === undefined ? undefined : node.arguments.nodes[authored];
            const operand = field?.kind === "SpreadElement" ? field.expression : field;
            if (operand === undefined || argument === undefined || argument.occurrence.body !== body.body
              || argument.occurrence.node !== operand.id || (argument.kind === "spread") !== (field?.kind === "SpreadElement"))
              return callerDefect("a rest array fit must retain the actual authored argument occurrence", origin);
            if (argument.kind === "spread" && argument.tuple !== null) {
              const first = (fixed?.kind === "argument" || fixed?.kind === "converted-argument" || fixed?.kind === "sum-argument")
                && fixed.argument === authored && fixed.component !== null ? fixed.component + 1 : 0;
              for (let component = first; component < argument.tuple.length; component += 1, partIndex += 1) {
                const slot = admitTypePublicationStep(deps.typeWork);
                if (slot !== null) return refuseTypeConstruction(deps.typeWork, slot, origin, { query: "elaborateBody", key: body.body });
                const part = rest.plan.operation.parts[partIndex];
                if (part?.kind !== "element" || part.component !== component || part.source.body !== body.body || part.source.node !== operand.id
                  || part.embedding.kind === "refused")
                  return callerDefect("a tuple rest element requires its actual selected projection and fit", origin);
              }
              continue;
            }
            const part = rest.plan.operation.parts[partIndex];
            const destination = rest.plan.operands[partIndex++];
            if (part === undefined || destination === undefined || part.source.body !== body.body || part.source.node !== operand.id
              || (part.kind === "spread") !== (argument.kind === "spread"))
              return callerDefect("a rest array fit must retain the actual authored argument occurrence", origin);
            const from = finalType(argument.type, operand.origin);
            if (part.kind === "spread") {
              if (from !== destination) return callerDefect("a rest range must keep its actual selected native array", operand.origin);
              continue;
            }
            const slot = positionOf(part.source);
            if (flows[slot] !== undefined || part.component !== null || part.embedding.kind === "refused")
              return callerDefect("a rest element requires its one actual selected initialization fit", operand.origin);
            const retained = admitTypePublicationStep(deps.typeWork, 0, 1);
            if (retained !== null) return refuseTypeConstruction(deps.typeWork, retained, operand.origin, { query: "elaborateBody", key: body.body });
            flows[slot] = { embedding: part.embedding, source: from, destination, role: "initialization" };
          }
          if (partIndex !== rest.plan.operation.parts.length)
            return callerDefect("an array rest plan must cover exactly the actual reached slots", origin);
        }
      } else if (decision.kind === "deferred" && (decision.deferred.invocation.rule === "authored-candidate" || decision.deferred.invocation.rule === "overload-result"
        || decision.deferred.invocation.rule === "candidate" && (decision.deferred.invocation.input.kind === "call"
          || decision.deferred.invocation.input.kind === "value-call"))) applications[position] = decision;
      else return callerDefect("a call must retain its actual selected or binding-dependent candidate", origin);
      if (constraint.application.receiver !== null) {
        const unit = { query: "elaborateBody", key: body.body };
        const price = admitTypePublicationStep(deps.typeWork, 1);
        if (price !== null) return refuseTypeConstruction(deps.typeWork, price, origin, unit);
        const receiver = constraint.application.receiver;
        const carrier = finalType(receiver.type, origin);
        const term = deps.typeOf(carrier);
        if (term.kind === "array" || term.kind === "self" || term.kind === "merged-interface"
          || term.kind === "intersection" && decision.kind === "call" && decision.application.implementationBindings.selfBindings.at(-1)?.kind === "bound"
          || term.kind === "declared" && term.facet === "instance" && term.extent === null) {
          const read = admitTypePublicationStep(deps.typeWork, 1, receiverCalls === null ? 3 : 2);
          if (read !== null) return refuseTypeConstruction(deps.typeWork, read, origin, unit);
          const operand = nodes[nodePosition(receiver.occurrence.node)];
          if (receiver.occurrence.body !== body.body || operand?.id !== receiver.occurrence.node)
            return callerDefect("a virtual call must retain its actual receiver occurrence", origin);
          let holding: ReceiverAccess | null = term.kind === "array" ? "by-reference" : null;
          const native = deps.nativeMethodHoldingOf;
          const lexical = operand.kind === "SuperKeyword";
          if (lexical && (classReceiver === undefined || term.kind !== "declared"))
            return notElaboratedYet("a base call without its lexical class receiver", origin);
          if (!lexical && term.kind === "declared" && decision.kind === "call" && decision.application.api.role === "api-signature" && native !== null) {
            const endpoint = decision.application.api.declaration;
            const authority = admitTypePublicationStep(deps.typeWork, 2 + endpoint.length + term.definition.length);
            if (authority !== null) return refuseTypeConstruction(deps.typeWork, authority, origin, unit);
            holding = native(endpoint, term.definition);
          }
          (receiverCalls ??= new Map()).set(position, { kind: lexical ? "lexical-base" : holding === null ? "virtual" : holding === "in-place" ? "bound-place" : "bound-reference",
            node: operand.id, carrier });
          calleeTypes.set(node.id, finalType(constraint.application.callee, origin));
          continue;
        }
        const selected = decision.kind === "call" ? decision.application.api : decision.deferred.invocation.rule === "candidate"
          ? decision.deferred.invocation.input.candidates[0]?.api : undefined;
        if (selected === undefined) return callerDefect("a static call needs its actual selected method endpoint", origin);
        let stopped: TypePublicationStop | null = null;
        const qualifier = checkedClassCallQualifierOf(constraint.occurrence, selected.declaration,
          { nodeOf: deps.nodeOf, itemOf: deps.itemOf, bindingOf: deps.bindingOf, typeOf: deps.typeOf,
            admit: (work, records) => (stopped ??= admitTypePublicationStep(deps.typeWork, work, records)) === null }, carrier);
        if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, origin, unit);
        if (qualifier === null)
          return notElaboratedYet("the exact dispatch and evaluation of a computed class-value qualifier", origin);
        if (qualifier.node !== constraint.application.receiver.occurrence.node)
          return callerDefect("a selected static call requires its actual checked class qualifier", origin);
        const retain = admitTypePublicationStep(deps.typeWork, 1, classQualifiers === null ? 2 : 1);
        if (retain !== null) return refuseTypeConstruction(deps.typeWork, retain, origin, unit);
        (classQualifiers ??= new Map()).set(position, qualifier);
        if (qualifier.sequenceTerminal !== null) {
          const stopped = retainQualifierTerminal(qualifier.sequenceTerminal, constraint.application.receiver.type, origin);
          if (stopped !== null) return stopped;
        }
      }
      calleeTypes.set(node.id, finalType(constraint.application.callee, origin));
    } else if (constraint.kind === "construct") {
      const node = nodes[position];
      if (node?.kind === "NewExpression" && decision.kind === "call") {
        const paid = admitTypePublicationStep(deps.typeWork, 1, 1);
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, { query: "elaborateBody", key: body.body });
        if (applications[position] !== undefined || constructions?.has(position) === true || decision.operation !== null
          || decision.application.api.role !== "api-signature" || decision.application.api.body !== null
          || deps.signatureOf(decision.application.completion.signature).kind !== "construct")
          return callerDefect("a native construction needs its one actual placed bodyless constructor", origin);
        applications[position] = { kind: "decided", decision: decision.application };
        calleeTypes.set(node.id, finalType(constraint.application.callee, origin));
        continue;
      }
      if (decision.kind !== "construct" || constructions?.has(position) === true
        || node?.kind !== "NewExpression" && (node?.kind !== "CallExpression" || node.expression.kind !== "SuperKeyword")
        || (node.kind === "NewExpression") !== (decision.construction.execution.kind === "allocation"))
        return callerDefect("a construction must retain its one actual solved allocation or base initialization", origin);
      const paid = admitTypePublicationStep(deps.typeWork, 1, constructions === null ? 2 : 1);
      if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, { query: "elaborateBody", key: body.body });
      (constructions ??= new Map()).set(position, decision.construction);
      if (node.kind === "NewExpression") calleeTypes.set(node.id, finalType(constraint.application.callee, origin));
    } else if (constraint.kind === "default") {
      if (constraint.rule === "signature-producers") {
        if (position !== 0 || root.kind !== "Block" || decision.kind !== "default"
          || decision.type !== constraint.type || decision.type !== finals[constraint.variable] || decision.type !== typing.completion)
          return callerDefect("a no-value default must retain the actual checked body completion", origin);
        continue;
      }
      const node = nodes[position];
      const original = (node?.kind === "BigIntLiteral" || constraint.type !== null && node?.kind === "PrefixUnaryExpression")
        && node.tsonic.role === "value" ? node.tsonic.value.views.read : null;
      const checkedDefault = original?.kind === "available" ? original.value : null;
      if (constraint.rule !== "literal-native-default" || decision.kind !== "default" || constraint.type !== checkedDefault
        || decision.type !== finals[constraint.variable] || node?.kind !== "NumericLiteral" && node?.kind !== "PrefixUnaryExpression" && checkedDefault === null
        || variables[position] !== undefined)
        return callerDefect("a literal default must retain the selected type of its actual solved occurrence", origin);
      variables[position] = { kind: "literal-decision", id: constraint.variable, type: decision.type };
    } else if (constraint.kind === "literal") {
      if (decision.kind !== "literal" || decision.embedding.kind !== "identity" || variables[position] !== undefined
        || !matchesNumericLiteral(nodes[position], constraint.value))
        return callerDefect("a contextual literal requires its one actual decision and exact authored payload", origin);
      variables[position] = { kind: "contextual-literal", type: finalType(constraint.destination, origin), target: null };
    } else if (constraint.kind === "protocol" && constraint.protocol === "await" && decision.kind === "protocol") {
      const paid = admitTypePublicationStep(deps.typeWork, 13, 1);
      if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, { query: "elaborateBody", key: body.body });
      const node = nodes[position];
      const selected = decision.operation;
      const fact = node?.kind === "AwaitExpression" ? node.tsonic.protocol : null;
      if (node?.kind !== "AwaitExpression" || fact?.kind !== "available" || fact.value.kind !== "await"
        || fact.value.subject !== node.expression.id || operations[position] !== undefined
        || body.suspension == null || body.suspension.kind === "generator" || !constraint.asynchronous
        || intrinsicAwaitRouteOf(selected) !== fact.value.route.kind || constraint.subject === null
        || finalType(constraint.subject, origin) !== selected.operands[0] || finalType(constraint.result, origin) !== selected.result)
        return callerDefect("an await requires its own selected operation, operand and result", origin);
      operations[position] = { decision: selected, permissionScope: null };
    } else if (constraint.kind === "protocol" && constraint.protocol === "yield" && decision.kind === "protocol") {
      const paid = admitTypePublicationStep(deps.typeWork, 12, 1);
      if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, { query: "elaborateBody", key: body.body });
      const node = nodes[position];
      const selected = decision.operation;
      const protocol = selected.operation;
      const checked = node?.kind === "YieldExpression" ? node.tsonic.protocol : null;
      if (node?.kind !== "YieldExpression" || node.asteriskToken !== null || checked?.kind !== "available" || checked.value.kind !== "yield"
        || operations[position] !== undefined || checked.value.subject !== (node.expression?.id ?? null)
        || selected.execution.kind !== "suspension" || protocol.kind !== "protocol" || protocol.protocol !== "yield"
        || protocol.steps.length !== 0 || protocol.asynchronous !== (body.suspension?.kind === "async-generator")
        || constraint.asynchronous !== protocol.asynchronous || checked.value.yielded !== typing.yielded || protocol.value !== typing.yielded
        || protocol.yielded !== typing.yielded || checked.value.completion !== typing.completion || protocol.completion !== typing.completion
        || checked.value.sent !== typing.sent || protocol.sent !== typing.sent || selected.result !== typing.sent
        || constraint.result !== selected.result || constraint.subject !== (node.expression === null ? null : protocol.value))
        return callerDefect("a direct yield requires the selected operation and its own checked generator channels", origin);
      operations[position] = { decision: selected, permissionScope: null };
    } else if (constraint.kind === "protocol" && constraint.protocol === "iterate" && !constraint.asynchronous && decision.kind === "iteration") {
      const node = nodes[position];
      if (node?.kind !== "ForOfStatement" || iterations?.has(position) === true
        || constraint.subject !== decision.iteration.receiver)
        return callerDefect("a selected iterator must retain its one actual solved loop", origin);
      const unit = { query: "elaborateBody", key: body.body };
      const paid = admitTypePublicationStep(deps.typeWork, 1, iterations === null ? 2 : 1);
      if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, unit);
      (iterations ??= new Map()).set(position, decision.iteration);
    } else {
      notElaboratedYet(`a solved ${constraint.kind} constraint`, origin);
    }
  }
  let placedSignature: Signature | undefined;
  for (const variable of constraints.variables) {
    const position = positionOf(variable.occurrence);
    const origin = originAt(position);
    if (variable.kind === "signature") {
      if (position !== 0) return callerDefect("an inferred signature part is not at its actual execution root", origin);
      const expected = signaturePartType(deps, body, typing, variable.signature);
      if (finals[variable.id] === undefined || finals[variable.id] !== expected)
        return callerDefect("an inferred signature part and its solved body channel disagree", origin);
      continue;
    }
    if (variable.kind === "literal") {
      const node = nodes[position];
      const selected = variables[position];
      if (selected?.kind !== "literal-decision" || selected.id !== variable.id)
        return callerDefect("a native literal decision requires its actual variable", origin);
      if (node?.kind === "PrefixUnaryExpression" && (variable.value.kind === "number" || variable.value.kind === "bigint")) {
        const unit = { query: "elaborateBody", key: body.body };
        const admit = (steps = 1) => admitTypePublicationStep(deps.typeWork, steps);
        const source = checkedResultLiteralOf(node, "signed-token", admit);
        if (source.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, source.stop, origin, unit);
        const beforeValue = admit();
        if (beforeValue !== null) return refuseTypeConstruction(deps.typeWork, beforeValue, origin, unit);
        const slot = source.site === node ? source.value.tsonic : null;
        const authored = slot?.role === "value" ? slot.literal : null;
        const literal = variable.value;
        if (authored === null || authored.kind !== literal.kind) return callerDefect("a signed literal requires its actual numeric operand", origin);
        const minus = node.operator === "MinusToken";
        const originalToken = authored.token;
        const beforeCompare = admit(1 + originalToken.length + literal.token.length);
        if (beforeCompare !== null) return refuseTypeConstruction(deps.typeWork, beforeCompare, origin, unit);
        const numerator = authored.kind === "bigint" ? authored.value : authored.value.numerator;
        if (minus) {
          const paid = withAdmittedIntegerWidth(numerator, admit, admit);
          if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, origin, unit);
        }
        if (literal.token[0] !== (minus ? "-" : "+") || !literal.token.startsWith(originalToken, 1)
          || literal.token.length !== originalToken.length + 1
          || (literal.kind === "bigint" ? literal.value !== -numerator
            : authored.kind !== "number" || literal.value.numerator !== (minus ? -numerator : numerator)
              || literal.value.denominator !== authored.value.denominator
              || literal.value.negativeZero !== (minus ? numerator === 0n : authored.value.negativeZero)))
          return callerDefect("a signed literal must retain its exact authored token and value", origin);
        const beforeType = admit();
        if (beforeType !== null) return refuseTypeConstruction(deps.typeWork, beforeType, origin, unit);
        const carrier = deps.typeOf(selected.type);
        const integerZero = literal.kind === "number" && literal.value.negativeZero
          && carrier.kind === "primitive" && isNativeIntegerPrimitive(carrier.primitive);
        const keep = admitTypePublicationStep(deps.typeWork, 1, integerZero ? 3 : 1);
        if (keep !== null) return refuseTypeConstruction(deps.typeWork, keep, origin, unit);
        variables[position] = { kind: "signed-literal", type: selected.type,
          literal: integerZero ? { ...literal, value: { ...literal.value, negativeZero: false } } : literal };
        continue;
      }
      if (!matchesNumericLiteral(node, variable.value))
        return callerDefect("a native literal decision requires the actual variable, exact payload and syntax", origin);
      variables[position] = { ...selected, kind: "literal" };
      continue;
    }
    if (variable.kind === "local" && variable.local !== null) {
      const unit = { query: "elaborateBody", key: body.body };
      const read = admitTypePublicationStep(deps.typeWork, 4 + body.owner.length);
      if (read !== null) return refuseTypeConstruction(deps.typeWork, read, origin, unit);
      const local = variable.local;
      const owner = deps.itemOf(body.owner);
      const header = local.body === body.body ? body.locals[local.local]?.declaration : undefined;
      const syntax = header === undefined ? null : deps.nodeOf(header);
      if (position !== 0 || owner.kind !== "ArrowFunction" && owner.kind !== "FunctionExpression"
        || typeof checkedCallableBodyOf(owner, body) === "string" || header?.kind !== "item"
        || syntax?.kind !== "Parameter" || syntax.id !== header.value.node || syntax.tsonic.parent !== body.owner
        || syntax.type !== null || syntax.initializer !== null)
        return callerDefect("a contextual input must retain its actual unannotated callable formal", origin);
      const signature = placedSignature ??= deps.signatureOf(typing.signature);
      let matched = false;
      for (let ordinal = 0; ordinal < body.params.length; ++ordinal) {
        const slot = admitTypePublicationStep(deps.typeWork, 2);
        if (slot !== null) return refuseTypeConstruction(deps.typeWork, slot, origin, unit);
        const row = body.params[ordinal];
        if (row?.local !== local.local) continue;
        const formal = signature.parameters[ordinal];
        if (row.declaration !== header.value.owner || row.role !== "required" || row.initializer !== null
          || row.passing !== "by-value" || formal?.declaration !== row.declaration || formal.type !== finals[variable.id])
          return callerDefect("a contextual input must retain its actual settled signature type", origin);
        matched = true;
        break;
      }
      if (!matched) return callerDefect("a contextual input must be in the actual formal inventory", origin);
      continue;
    }
    if (variable.kind !== "local") notElaboratedYet(`an inference variable of kind ${variable.kind}`, origin);
    if (variables[position] !== undefined) return callerDefect("two inferred values at the same occurrence", origin);
    variables[position] = { kind: "local", id: variable.id,
      type: finals[variable.id] ?? compilerDefect(`open position: variable ${variable.id} has no final value`, origin) };
  }

  const signature = placedSignature ?? deps.signatureOf(typing.signature);
  if (signature.kind === "construct") {
    const unit = { query: "elaborateBody", key: body.body };
    const paid = admitTypePublicationStep(deps.typeWork, 1 + body.owner.length);
    if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, rootOrigin, unit);
    const checked = deps.itemOf(body.owner);
    if (checked.kind !== "Constructor" || typeof checkedCallableBodyOf(checked, body) === "string"
      || signature.declaration !== body.owner || signature.owner?.kind !== "item"
      || signature.owner.value.owner !== body.owner || signature.owner.value.node !== checked.id
      || checked.tsonic.parent === null || scope.methodParameters.length !== 0)
      return callerDefect("a constructor signature must belong to its actual checked constructor endpoint", rootOrigin);
    const classRead = admitTypePublicationStep(deps.typeWork, 1 + checked.tsonic.parent.length);
    if (classRead !== null) return refuseTypeConstruction(deps.typeWork, classRead, rootOrigin, unit);
    const owner = deps.itemOf(checked.tsonic.parent);
    if (owner.kind !== "ClassDeclaration" && owner.kind !== "ClassExpression" || checked.parent !== owner.id
      || owner.tsonic.definition !== checked.tsonic.parent
      || owner.tsonic.parameters.length !== scope.classParameters.length || signature.typeParameters.length !== scope.classParameters.length)
      return callerDefect("a constructor signature must retain its actual class binders", rootOrigin);
    for (let position = 0; position < scope.classParameters.length; position += 1) {
      const row = admitTypePublicationStep(deps.typeWork);
      if (row !== null) return refuseTypeConstruction(deps.typeWork, row, rootOrigin, unit);
      const binder = scope.classParameters[position];
      if (binder === undefined || owner.tsonic.parameters[position]?.declaration !== binder
        || signature.typeParameters[position]?.declaration !== binder)
        return callerDefect("a constructor signature must retain its actual ordered class binders", rootOrigin);
    }
  } else if (signature.typeParameters.length !== 0 && (instance.bindings.kind !== "parametric"
    || signature.typeParameters.length !== scope.methodParameters.length
    || signature.typeParameters.some((parameter, ordinal) => parameter.declaration !== scope.methodParameters[ordinal])))
    callerDefect("the signature must retain the actual ordered callable binders", rootOrigin);
  if (signature.parameters.length !== body.params.length) callerDefect("the signature and the body differ in their parameter count", rootOrigin);
  const params: ParameterDeclaration<TypedPhase>[] = [];
  const expectedInitializers = new Set<BodyId>();
  for (const parameter of body.params) if (parameter.initializer !== null) expectedInitializers.add(parameter.initializer);
  const initializers = new Map<BodyId, Exclude<ElaborationChild, ElaborationNoResult>>();
  const bindingsKey = artifactBindingsKey(instance.bindings);
  for (const child of input.initializers) {
    const initializer = "kind" in child ? child.instance : child;
    if (!expectedInitializers.has(initializer.body) || initializers.has(initializer.body)
      || artifactBindingsKey(initializer.bindings) !== bindingsKey)
      return callerDefect("a formal initializer must be its unique completed body under the same actual bindings", rootOrigin);
    if ("kind" in child && child.kind === "no-result") return { ...child, instance, diagnostics: [] };
    initializers.set(initializer.body, child);
  }
  if (initializers.size !== expectedInitializers.size)
    return callerDefect("the formal initializer inputs must be exactly the actual selected parameter initializers", rootOrigin);
  for (const [position, row] of body.params.entries()) {
    if (row.role === "this") notElaboratedYet(`a parameter of role ${row.role}`, rootOrigin);
    const parameter = requirePresent(signature.parameters[position], failure("compiler defect", "a parameter position past the count", rootOrigin));
    if (parameter.kind !== row.role || parameter.initializer !== row.initializer)
      callerDefect("the selected parameter and its signature disagree on kind or initializer body", rootOrigin);
    storageOf[row.local] = parameter.type;
    const local = body.locals[row.local];
    const header = local === undefined ? null : deps.nodeOf(local.declaration);
    if (header?.kind !== "Parameter" || header.id !== local?.declaration.value.node
      || local.declaration.kind !== "item" || local.declaration.value.owner !== row.declaration
      || header.tsonic.parent !== body.owner || parameter.declaration !== row.declaration)
      return callerDefect("the parameter header is not its actual checked item and owning callable occurrence", rootOrigin);
    const initializer = row.initializer === null ? null : initializers.get(row.initializer)
      ?? callerDefect("the actual formal initializer body is missing", header.origin);
    if (initializer !== null && "kind" in initializer && (initializer.body.root !== header.initializer
      || initializer.body.owner !== row.declaration || header.initializer === null))
      return callerDefect("an unopened default requires its actual checked initializer and formal owner", header.origin);
    const authored = header.initializer;
    const slot: ParameterDeclaration<TypedPhase>["initializer"] = initializer === null ? { kind: "none" }
      : { kind: "checked-default", root: authored ?? callerDefect("an unopened default has no checked root", header.origin) };
    let receiverField: ParameterPropertyPlacement | null = null;
    let inheritedField: DefId | null | undefined;
    if (constructorClass !== null && lexicalClass !== undefined) {
      let stopped: TypePublicationStop | null = null;
      const placement = checkedParameterPropertyPlacementOf(header, lexicalClass, constructorClass, row.declaration, {
        itemOf: deps.itemOf, bodyOf: deps.bodyOf, nodeOf: deps.nodeOf,
        admit: (work, records) => (stopped = admitTypePublicationStep(deps.typeWork, work, records)) === null,
      });
      receiverField = placement === null || placement === "entry" ? placement : "after-base";
      const retained = stopped ?? (receiverField === null ? null : admitTypePublicationStep(deps.typeWork, receiverField === "entry" ? 1 : 3));
      if (retained !== null) return refuseTypeConstruction(deps.typeWork, retained, header.origin, { query: "elaborateBody", key: body.body });
      if (placement !== null && placement !== "entry") {
        const phase = placement.tsonic;
        const base = phase.role === "heritage" ? phase.type : null;
        if (base?.kind === "available") {
          const slot = inheritedFieldOf(deps, lexicalClass, base.value, row.declaration, header.origin, executionUnit);
          if (typeof slot === "object" && slot !== null) return slot;
          inheritedField = slot;
        }
      }
    }
    const selected = elaborateParameter(deps, header, body.body, { local: { body: body.body, local: row.local }, declaration: row.declaration,
      role: row.role, passing: row.passing, initializer: row.initializer, storage: parameter.type,
      ...(inheritedField === undefined ? {} : { inheritedField }), ...(receiverField === null ? {} : { receiverField }) }, slot);
    if (selected.kind === "refused") return selected;
    if (initializer !== null && slot.kind === "checked-default") {
      const formal = selected.value;
      const attach = (ready: TirBody) => attachDefault(deps, formal, slot, ready);
      const stopped = "kind" in initializer ? initializer.onRequired(attach) : attach(initializer);
      if (stopped.kind === "refused") return stopped;
    }
    params.push(selected.value);
  }
  const variablesByNode = new Map<NodeId, VariableDeclaration<TypedPhase>>();
  const readEvidence = new Set<NodeId>();
  const localClassView = (node: Identifier<CheckedPhase>, storage: TyId, result: TyId) => {
    if (storage === result) return null;
    const term = deps.typeOf(storage);
    if (term.kind !== "intrinsic" || term.intrinsic !== "unknown") return null;
    const setup = admitTypePublicationStep(deps.typeWork, 1, 1);
    if (setup !== null) return setup;
    const view = checkedCatchClassViewOf(body, node, {
      nodeOf: deps.nodeOf, itemOf: deps.itemOf, bindingOf: deps.bindingOf, typeOf: deps.typeOf,
      admit: (work, records) => admitTypePublicationStep(deps.typeWork, work, records) === null,
    });
    return admitTypePublicationStep(deps.typeWork, 0) ?? view;
  };
  const referencePresence = (node: HirNode, storage: TyId, present: TyId) => {
    if (storage === present) return null;
    const term = deps.typeOf(storage);
    if (term.kind !== "optional" || term.value !== present || deps.typeOf(present).kind !== "shape") return null;
    const setup = admitTypePublicationStep(deps.typeWork, 1, 3);
    if (setup !== null) return setup;
    const presence = checkedSourceObjectFieldsOf(body, {
      bodyOf: deps.bodyOf, nodeOf: deps.nodeOf, itemOf: deps.itemOf, bindingOf: deps.bindingOf, typeOf: deps.typeOf,
      admit: (work, records) => admitTypePublicationStep(deps.typeWork, work, records) === null,
    }).presence(node);
    const stopped = admitTypePublicationStep(deps.typeWork, 0);
    return stopped ?? (presence?.storage === storage && presence.present === present ? presence : null);
  };
  const localPresence = (node: Identifier<CheckedPhase>, storage: TyId, present: TyId) =>
    node.tsonic.role === "value" && node.tsonic.value.views.read.kind === "available" && node.tsonic.value.views.read.value === present
      ? referencePresence(node, storage, present) : null;
  const refinementOf = (node: HirNode, storage: TyId, present: TyId, view: Parameters<typeof deps.rules.refinement>[1]) => {
    const occurrence = { body: body.body, node: node.id };
    const evidence = (type: TyId): TypeEvidence => ({ type, component: { kind: "body", value: occurrence },
      category: { kind: "dynamic" }, numeric: null, sum: null, nominal: null, pointer: null });
    return deps.rules.refinement({ context: { occurrence, origin: node.origin,
      bindings: instance.bindings.kind === "instantiated" ? instance.bindings.bindings : rigidBindings(input.scope) },
      source: evidence(storage), checked: evidence(present) }, view, { typeWork: deps.typeWork, unit: { query: "elaborateBody", key: body.body } });
  };
  if (captureLocals.size !== 0) for (const evidence of constraints.evidence) {
    const component = evidence.value.component;
    if (component.kind !== "body" || component.value.body !== body.body || readEvidence.has(component.value.node)) continue;
    readEvidence.add(component.value.node);
    let node = nodes[positionOf(component.value)];
    while (node?.kind === "ParenthesizedExpression") {
      const stop = admitTypePublicationStep(deps.typeWork);
      if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, { query: "elaborateBody", key: body.body });
      const operand = node.expression;
      if (nodes[nodePosition(operand.id)] !== operand)
        return callerDefect("a grouped capture operand must retain its actual checked child in this body", node.origin);
      node = operand;
    }
    if (node?.kind !== "Identifier" || node.tsonic.role !== "value" && node.tsonic.role !== "assignment-target"
      || node.tsonic.resolution.kind !== "local") continue;
    const reference = node.tsonic.resolution.local;
    const slot = captureLocals.get(reference.body)?.get(reference.local);
    if (slot === undefined || slot === null) continue;
    const type = finalType(evidence.value.type, node.origin);
    const checkedSlot = body.locals[slot]?.checkerSlot;
    const presence = checkedSlot?.kind === "available" ? localPresence(node, checkedSlot.value, type) : null;
    if (presence !== null && "kind" in presence)
      return refuseTypeConstruction(deps.typeWork, presence, node.origin, { query: "elaborateBody", key: body.body });
    const storage = presence?.storage ?? type;
    if (storageOf[slot] !== undefined && storageOf[slot] !== storage)
      return callerDefect("the actual captured local reads disagree on their finalized storage type", node.origin);
    storageOf[slot] = storage;
  }
  for (const local of body.locals) {
    if (local.role === "parameter" || local.role === "capture") continue;
    if (local.declaration.kind === "item" && deps.cuts.declaration(local.declaration.value.owner) !== null) continue;
    const declaration = deps.nodeOf(local.declaration);
    if (declaration?.kind === "BindingElement" && local.role === "binding") {
      const target = declaration.tsonic.declaration;
      const slot = declaration.tsonic.declaredType;
      if (target?.kind !== "local" || target.local.body !== body.body || target.local.local !== local.id
        || slot.kind !== "available" || slot.value === null || local.checkerSlot.kind !== "available" || local.checkerSlot.value !== slot.value)
        return callerDefect("a destructuring local requires its actual named leaf and checked type", declaration.origin);
      storageOf[local.id] = slot.value;
      continue;
    }
    if (local.role !== "binding" && local.role !== "catch" && local.role !== "iteration" || local.declaration.kind !== "item" || declaration?.kind !== "VariableDeclaration"
      || !("declaration" in declaration.tsonic) || declaration.id !== local.declaration.value.node || declaration.tsonic.declaration.kind !== "local"
      || declaration.tsonic.declaration.local.body !== body.body || !Object.is(declaration.tsonic.declaration.local.local, local.id))
      return notElaboratedYet("the actual checked declaration of a non-parameter local", rootOrigin);
    if (local.role === "iteration") {
      const unit = { query: "elaborateBody", key: body.body };
      const owner = checkedIterationOwnerOf(declaration, { body: body.body, local: local.id }, deps.nodeOf,
        () => admitTypePublicationStep(deps.typeWork));
      if (owner.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, owner.stop, declaration.origin, unit);
      const binding = owner.value === null ? undefined : flows[nodePosition(owner.value.id)];
      if (binding === undefined || binding.role !== "initialization")
        return callerDefect("a typed iteration binding must retain its actual selected initialization", declaration.origin);
      const selected = elaborateIterationBinding(deps, declaration, binding.destination);
      if (selected.kind === "refused") return selected;
      storageOf[local.id] = binding.destination;
      variablesByNode.set(declaration.id, selected.value);
      continue;
    }
    const parent = local.role === "catch" && declaration.parent !== null ? nodes[nodePosition(declaration.parent)] : undefined;
    if (local.role === "catch" && (parent?.kind !== "CatchClause" || parent.variableDeclaration !== declaration))
      return callerDefect("a typed handler binding must retain its actual checked declaration", declaration.origin);
    const initializer = declaration.tsonic.initializer;
    const required = initializer === null ? undefined : childStates.get(initializer);
    if (required !== undefined && "kind" in required && required.kind === "no-result")
      return { ...required, instance, diagnostics: [] };
    const selected = local.role === "catch" ? elaborateCatchBinding(deps, declaration, local)
      : elaborateVariable(deps, declaration, required, local.declaration.value.owner);
    if (selected.kind !== "ok") return selected;
    if (!("storage" in selected.value.tsonic)) return callerDefect("a named variable must retain its selected storage", declaration.origin);
    storageOf[local.id] = selected.value.tsonic.storage;
    variablesByNode.set(declaration.id, selected.value);
  }
  const locals: TirLocal[] = [];
  for (const local of body.locals) {
    if (local.declaration.kind === "item" && deps.cuts.declaration(local.declaration.value.owner) !== null) continue;
    locals.push({ id: local.id, declaration: local.declaration, name: local.name, role: local.role,
      capturedFrom: local.capturedFrom, mutable: local.mutable,
      storage: storageOf[local.id] ?? notElaboratedYet(`the local ${local.name}, which no parameter names`, rootOrigin) });
  }

  const statements: (Statement<TypedPhase> | undefined)[] = [];
  const expressions: (Expression<TypedPhase> | undefined)[] = [];
  const values: (TypedValue | undefined)[] = [];
  const demands: (TypedValue["demand"] | undefined)[] = [];
  const built = (node: HirNode): string => `a ${node.kind} read before it was typed`;
  const statementOf = (node: HirNode): Statement<TypedPhase> => requirePresent(statements[nodePosition(node.id)], failure("compiler defect", built(node), node.origin));
  const expressionOf = (node: HirNode): Expression<TypedPhase> => requirePresent(expressions[nodePosition(node.id)], failure("compiler defect", built(node), node.origin));
  type MemberAccess = PropertyAccessExpression<CheckedPhase> | ElementAccessExpression<CheckedPhase>;
  const selectedAccessors = (node: MemberAccess, member: MemberDecision): Result<MemberSelection> => {
    const unit: UnitRequest = { query: "elaborateBody", key: body.body };
    const refuse = (stop: TypePublicationStop) => refuseTypeConstruction(deps.typeWork, stop, node.origin, unit);
    const open = admitTypePublicationStep(deps.typeWork, 1 + body.body.length, 1);
    if (open !== null) return refuse(open);
    const ready = deps.memberSelectionOf({ body: body.body, node: node.id });
    if (ready?.accessors === undefined || ready.occurrence.body !== body.body || ready.occurrence.node !== node.id)
      return callerDefect("an accessor needs its actual completed member selection", node.origin);
    const accessors = ready.accessors;
    const checked = node.tsonic;
    const access = checked.role === "assignment-target" ? checked.access : "read";
    const location = member.location;
    if (location.kind !== "accessor") return callerDefect("an accessor needs its selected access location", node.origin);
    const receiver = location.receiver === "static" ? location.qualifier.node : expressionOf(node.expression).id;
    const armOf = (role: "getter" | "setter", reached: boolean, endpoint: HirCallableEndpoint | null): Result<TirAccessorApplication | null> => {
      if (!reached) {
        if (endpoint !== null) return callerDefect("an unused accessor role cannot carry a selected endpoint", node.origin);
        return { kind: "ok", value: null, diagnostics: [] };
      }
      const read = admitTypePublicationStep(deps.typeWork, 1);
      if (read !== null) return refuse(read);
      const proof = accessors[role];
      if (endpoint === null || proof == null) return callerDefect("a reached accessor role needs its actual endpoint", node.origin);
      const paid = admitTypePublicationStep(deps.typeWork, 5, 1);
      if (paid !== null) return refuse(paid);
      const { qualified, origin, signature } = proof;
      const { selection, request } = qualified;
      let receiverType = values[nodePosition(receiver)]?.convertedType;
      if (node.questionDotToken !== null && receiverType !== undefined) {
        const room = admitTypePublicationStep(deps.typeWork);
        if (room !== null) return refuse(room);
        const storage = deps.typeOf(receiverType);
        if (storage.kind === "optional") receiverType = storage.value;
      }
      if (qualified.endpoint !== endpoint || selection.role !== role || selection.access !== access
        || selection.occurrence.body !== body.body || selection.occurrence.node !== node.id
        || !("operand" in selection) || selection.operand.body !== body.body || selection.operand.node !== receiver
        || qualified.receiver !== location.receiver
        || (qualified.receiver === "static" && location.receiver === "static"
          ? qualified.qualifier.node !== location.qualifier.node || qualified.qualifier.sequenceTerminal !== location.qualifier.sequenceTerminal
          : receiverType !== proof.receiver)
        || origin.request !== qualified.unit || origin.position.kind !== "result"
        || deps.signatureOf(proof.signatureId) !== signature || signature.declaration !== endpoint.declaration
        || request.bindings.kind !== "instantiated")
        return callerDefect("an accessor needs its actual completed role, receiver and applied signature", node.origin);
      if (role === "getter") {
        if (signature.parameters.length !== 0 || signature.result !== member.read)
          return callerDefect("a getter retains the actual zero-formal read result", node.origin);
      } else {
        const readFormal = admitTypePublicationStep(deps.typeWork);
        if (readFormal !== null) return refuse(readFormal);
        const [formal] = signature.parameters;
        if (signature.parameters.length !== 1 || formal?.kind !== "required" || formal.acceptsOmission || formal.initializer !== null
          || formal.type !== member.write)
          return callerDefect("a setter retains the actual required assigned-value formal", node.origin);
        if (formal.passing !== "by-value")
          return notElaboratedYet("the actual selected accessor setter passing mode", node.origin);
      }
      return { kind: "ok", value: { signature: proof.signatureId, bindings: request.bindings.bindings }, diagnostics: [] };
    };
    const getter = armOf("getter", access !== "write", member.getter);
    if (getter.kind === "refused") return getter;
    const setter = armOf("setter", access !== "read", member.setter);
    if (setter.kind === "refused") return setter;
    return { kind: "ok", value: { decision: member, getter: getter.value, setter: setter.value }, diagnostics: [] };
  };
  const operandType = (node: HirNode): TyId => {
    const position = nodePosition(node.id);
    return requirePresent(values[position]?.convertedType ?? classQualifierTypes?.get(position),
      failure("compiler defect", "an operand without a typed value or qualified declaration", node.origin));
  };

  const valueOf = (position: number, type: TyId, origin: Origin, narrowing: TypedValue["narrowing"] = null): TypedValue => {
    const variable = variables[position]?.type;
    read.variables.add(position);
    if (variable !== undefined && variable !== type) callerDefect("the variable at the occurrence and its decision disagree on its type", origin);
    const flow = flows[position];
    read.flows.add(position);
    let conversion: TypedValue["conversion"] = { kind: "identity" };
    let convertedType = type;
    if (flow !== undefined) {
      if (flow.embedding.kind === "deferred") {
        convertedType = flow.destination;
        conversion = flow.embedding;
      } else if (flow.embedding.kind !== "refused") {
        convertedType = flow.destination;
        conversion = elaborateSelectedConversion(deps, flow.embedding, type, convertedType, flow.role, origin);
      } else notElaboratedYet(`a conversion of kind ${flow.embedding.kind}`, origin);
    }
    const value: TypedValue = { type, convertedType, conversion, narrowing, evidenceIndex: null, demand: demands[position] ?? { kind: "always" } };
    values[position] = value;
    return value;
  };

  const memberPayload = (node: MemberAccess, position: number): Result<TypedMember> => {
    const { member, refinement } = members[position] ?? compilerDefect("a member access has no actual selected member decision", node.origin);
    const selected = member.location.kind === "accessor" ? selectedAccessors(node, member) : null;
    if (selected?.kind === "refused") return selected;
    const selection = { kind: "decided", decision: selected?.value ?? { decision: member, getter: null, setter: null } } satisfies RuleOutcome<MemberSelection>;
    const checked = node.tsonic;
    let tsonic: TypedMember;
    let receiverCheck: NarrowedRefinement | undefined;
    if (member.location.kind === "data" && node.questionDotToken === null) {
      const storage = operandType(node.expression);
      const term = deps.typeOf(storage);
      if (term.kind === "optional") {
        let operand = node.expression;
        while (operand.kind === "ParenthesizedExpression" || operand.kind === "NonNullExpression") {
          const stop = admitTypePublicationStep(deps.typeWork);
          if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, { query: "elaborateBody", key: body.body });
          operand = operand.expression;
        }
        const view = referencePresence(operand, storage, term.value);
        if (view !== null && "kind" in view)
          return refuseTypeConstruction(deps.typeWork, view, node.origin, { query: "elaborateBody", key: body.body });
        const result = refinementOf(node, storage, term.value, view);
        if (result.kind === "refused") return result;
        if (result.value.kind !== "decided" || result.value.decision.kind !== "narrowed")
          return callerDefect("an optional field receiver requires its selected presence check", node.origin);
        receiverCheck = result.value.decision;
      }
    }
    if (checked.role === "assignment-target") {
      const storage = checkedMemberStorageOf(node);
      if (storage === null || member.write === null)
        return callerDefect("a member target requires its actual selected writable type", node.origin);
      const variable = variables[position];
      if (variable !== undefined) {
        if (member.primary === null || member.location.kind !== "data" && member.location.kind !== "static"
          || variable.type !== member.write || storage.read !== null && member.read !== variable.type)
          return callerDefect("an inferred field target requires its actual selected storage", node.origin);
        read.variables.add(position);
      } else if (member.write !== storage.write || storage.read !== null && member.read !== storage.read)
        return callerDefect("a member target must retain its actual checked storage", node.origin);
      const access: TargetAccess = storage.read === null ? { kind: "write", storage: member.write }
        : { kind: "read-write", storage: member.write, read: member.read ?? callerDefect("a read-write field retains its selected read", node.origin), narrowing: null, evidenceIndex: null };
      tsonic = { role: "assignment-target", selection, access, ...(receiverCheck && { receiverCheck }) };
    } else {
      if (checked.role !== "value" || member.read === null) return callerDefect("a member read requires its actual selected type", node.origin);
      const type = node.flags.includes("OptionalChain") ? variables[position]?.type : refinement === null ? member.read : refinement.result;
      if (type === undefined) return callerDefect("an optional member read needs its actual solved result", node.origin);
      tsonic = { role: "value", ...valueOf(position, type, node.origin, refinement), selection, ...(receiverCheck && { receiverCheck }) };
    }
    read.members.add(position);
    return { kind: "ok", value: tsonic, diagnostics: [] };
  };
  const declarationReceiver = (location: MemberDecision["location"] | undefined): boolean =>
    location?.kind === "static" && location.qualifier === "name"
    || location?.kind === "accessor" && location.receiver === "static" && location.qualifier.sequenceTerminal === null
    || location?.kind === "method" && classQualifiers?.get(nodePosition(location.call.node))?.sequenceTerminal === null;

  const block = (node: Block<CheckedPhase>): Block<TypedPhase> => ({ ...header(node), kind: "Block", multiLine: node.multiLine, tsonic: null,
    statements: { loc: node.statements.loc, nodes: node.statements.nodes.map(statementOf) } });
  const blockOf = (node: Block<CheckedPhase>): Block<TypedPhase> => {
    const result = statementOf(node);
    return result.kind === "Block" ? result : callerDefect("a protected block must retain its actual typed block", node.origin);
  };

  const binaryRoles: (TypedBinary["role"] | undefined)[] = [];
  type ShortCircuitOperator = NonNullable<ReturnType<typeof shortCircuitOperatorOf>>;
  const demandArm = (control: NodeId, arm: Expression<CheckedPhase>, when: "true" | "false" | "absent"): void => {
    demands[nodePosition(arm.id)] = { kind: "selected", control, when };
  };
  const demandRight = (node: BinaryExpression<CheckedPhase>, logical: ShortCircuitOperator): void => {
    if (logical === "coalesce" && node.tsonic.role === "short-circuit") {
      const plan = selections?.get(nodePosition(node.id));
      if (typeof plan !== "object") return callerDefect("a coalescing demand needs its selected carriers", node.origin);
      if (plan.disposition !== "dynamic") {
        demands[nodePosition(node.right.id)] = plan.disposition === "left" ? { kind: "never", control: node.left.id } : { kind: "always" };
        return;
      }
    }
    demandArm(node.left.id, node.right, logical === "and" ? "true" : logical === "or" ? "false" : "absent");
  };
  const names: ({ readonly resolution: TirResolution; readonly storage: TyId; readonly role: "value" | "assignment-target";
    readonly narrowing?: TypedValue["narrowing"] } | undefined)[] = [];
  const visited = (node: HirNode): InvariantFailure => failure("compiler defect", `a ${node.kind} built without its visit`, node.origin);

  const enumConstant = (node: HirNode, declaration: ItemNodeRef, aliases: readonly SourceNodeRef[]):
    { readonly resolution: TirEnumResolution; readonly storage: TyId } => {
    const item = deps.itemOf(declaration.owner);
    const parent = item.kind !== "EnumMember" || item.tsonic.parent === null ? null : deps.itemOf(item.tsonic.parent);
    if (item.kind !== "EnumMember" || parent?.kind !== "EnumDeclaration" || item.id !== declaration.node
      || item.tsonic.declaration.kind !== "definition" || item.tsonic.declaration.definition !== declaration.owner)
      return callerDefect("an enum constant read requires its actual closed member", node.origin);
    const storage = deps.enumValueTypeOf(item);
    if (storage === null)
      return callerDefect("an enum constant read requires the completed value type of its actual member", node.origin);
    return { storage, resolution: { kind: "enum-member", declaration,
      bindings: { kind: "instantiated", bindings: { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] } }, aliases } };
  };

  const admitName = (node: Identifier<CheckedPhase>, position: number, calleeOf: NodeId | null):
    void | Extract<Result<never>, { readonly kind: "refused" }> => {
    const execution = input.constantExecution;
    const prior = execution?.admit(1, 0) ?? null;
    if (prior !== null) return prior;
    const checked = node.tsonic;
    if (checked.role !== "value" && checked.role !== "assignment-target") return notElaboratedYet(`a name of role ${checked.role}`, node.origin);
    const alias = input.layoutAlias;
    if (alias !== null && alias.read.body === body.body && alias.read.node === node.id) {
      if (checked.role !== "value" || checked.value.views.read.kind !== "available")
        return callerDefect("a descriptor alias must retain its actual checked read type", node.origin);
      names[position] = { resolution: { kind: "layout-descriptor", descriptor: alias.descriptor },
        storage: checked.value.views.read.value, role: "value" };
      return;
    }
    const original = checked.resolution;
    const borrowed = original.kind === "binding" && execution !== undefined
      ? resolveAdmittedModuleBinding(deps, original.occurrence, "value", execution.admit) : null;
    if (borrowed?.kind === "resource-stop") return borrowed.stop;
    const binding = original.kind !== "binding" ? null : borrowed === null
      ? resolveModuleBinding(deps, original.occurrence, "value") : borrowed.value;
    const resolution = binding === null ? original : binding.target.kind === "available" ? binding.target.value
      : notElaboratedYet("a binding whose actual nearest target is unavailable (" + binding.target.reason + ")", node.origin);
    if (resolution.kind === "intrinsic-value") {
      if (checked.role !== "value" || checked.value.views.read.kind !== "available")
        return callerDefect("an intrinsic value requires its actual checked read type", node.origin);
      names[position] = { resolution, storage: checked.value.views.read.value, role: checked.role };
      return;
    }
    if (resolution.kind === "declarations") {
      const aliases = binding?.aliases ?? [];
      const callee = calleeOf === null ? undefined : calleeTypes.get(calleeOf);
      let definition = resolution.definitions.length === 1 ? resolution.definitions[0] : undefined;
      if (callee !== undefined && checked.role === "value") {
        if (definition === undefined) {
          const owner = calleeOf === null ? -1 : nodePosition(calleeOf);
          const application = applications[owner];
          const authored = application?.kind === "deferred" ? application.deferred.invocation : null;
          if (authored?.rule === "authored-candidate") {
            const implementation = authored.input.implementation;
            for (let index = 0; index < resolution.definitions.length; index += 1) {
              const stop = admitTypePublicationStep(deps.typeWork);
              if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, { query: "elaborateBody", key: body.body });
              if (resolution.definitions[index] === implementation) { definition = implementation; break; }
            }
            if (definition === undefined)
              return callerDefect("a delayed overload must name the actual checked implementation family", node.origin);
            names[position] = { resolution: { kind: "definition", definition, aliases }, storage: callee, role: checked.role };
            return;
          }
          const retained = application?.kind === "deferred" && application.deferred.invocation.rule === "candidate"
            && application.deferred.invocation.input.candidates.length === 1
            ? application.deferred.invocation.input.candidates[0] : undefined;
          const endpoints = application?.kind === "decided" ? application.decision
            : authored?.rule === "overload-result" ? authored.input.selection : retained;
          if (endpoints === undefined)
            return notElaboratedYet("the selected declaration-value type and alias relation", node.origin);
          const selected = endpoints.advertised.declaration;
          const api = endpoints.api;
          const implementation = api.body === null ? null : api.declaration;
          if (implementation !== null && (endpoints.advertised.role !== "advertised" || implementation === selected))
            return callerDefect("a selected executable overload requires its separate advertised declaration", node.origin);
          let foundImplementation = implementation === null;
          for (let index = 0; index < resolution.definitions.length; index += 1) {
            const stop = admitTypePublicationStep(deps.typeWork);
            if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, { query: "elaborateBody", key: body.body });
            const actual = resolution.definitions[index];
            if (actual === selected) definition = selected;
            if (actual === implementation) foundImplementation = true;
            if (definition !== undefined && foundImplementation) break;
          }
          if (definition === undefined || !foundImplementation)
            return callerDefect("a selected callee and its implementation must belong to the actual checked declaration group", node.origin);
          definition = implementation ?? definition;
        }
        names[position] = { resolution: { kind: "definition", definition, aliases }, storage: callee, role: checked.role };
        return;
      }
      if (definition === undefined) return notElaboratedYet("the selected declaration-value type and alias relation", node.origin);
      const sourceRead = execution?.admit(1 + definition.length, 0) ?? null;
      if (sourceRead !== null) return sourceRead;
      const item = deps.itemOf(definition);
      if (item.kind === "EnumMember" && checked.role === "value") {
        names[position] = { ...enumConstant(node, { owner: definition, node: item.id }, aliases), role: checked.role };
        return;
      }
      if (item.kind !== "VariableDeclaration" || !("declaration" in item.tsonic) || item.tsonic.declaration.kind !== "definition"
        || item.tsonic.declaration.definition !== definition)
        return notElaboratedYet("the selected declaration-value type and alias relation", node.origin);
      const declaration = { owner: definition, node: item.id };
      if (checked.role === "value" && execution !== undefined) {
        const selected = execution.initializerOf(declaration);
        if (selected.kind === "refused") return selected;
        if (selected.value !== null) {
          const retained = execution.admit(2 + declaration.owner.length, 2);
          if (retained !== null) return retained;
          const storage = deps.staticStorageOf(declaration);
          if (storage === null) return callerDefect("an immutable initializer read needs the actual completed declaration type", node.origin);
          names[position] = { resolution: { kind: "initializer-constant", declaration, aliases, initializer: selected.value }, storage, role: "value" };
          return;
        }
      }
      const storage = deps.staticStorageOf(declaration);
      if (storage === null) return notElaboratedYet("the actual completed static declaration storage type", node.origin);
      if (checked.role === "assignment-target") {
        const checkedStorage = checkedVariableStorageOf(item);
        const selected = checked.access === "read-write" ? readWriteRootStorageOf(checked.place, checked.resolution)
          : writableRootStorageOf(checked.place, checked.resolution);
        if (checkedStorage === null || selected !== checkedStorage)
          return callerDefect("a static assignment target retains its actual qualified writable storage type", node.origin);
      }
      names[position] = { resolution: { kind: "static", declaration, aliases }, storage, role: checked.role };
      return;
    }
    if (resolution.kind !== "local") return notElaboratedYet(`a name resolving to a ${resolution.kind}`, node.origin);
    const slot = resolution.local.body === body.body ? resolution.local.local
      : captureLocals.get(resolution.local.body)?.get(resolution.local.local);
    const storage = slot === undefined || slot === null ? undefined : storageOf[slot];
    if (storage === undefined) return callerDefect("a name resolving to no actual owned or captured local storage", node.origin);
    if (checked.role === "assignment-target") {
      const checkedSlot = slot === undefined || slot === null ? undefined : body.locals[slot]?.checkerSlot;
      const selected = checked.access === "write" ? writableRootStorageOf(checked.place, checked.resolution)
        : readWriteRootStorageOf(checked.place, checked.resolution);
      if (checkedSlot?.kind !== "available" || selected !== checkedSlot.value)
        return callerDefect("an assignment target retains its actual qualified writable storage type", node.origin);
    }
    if (checked.role === "value" && checked.value.views.read.kind === "available") {
      const present = checked.value.views.read.value;
      if (checked.guards !== undefined) {
        let stop: TypePublicationStop | null = null;
        const guard = checkedGuardedReadOf(body, node, storage, { nodeOf: deps.nodeOf, typeOf: deps.typeOf,
          admit: (work, records) => (stop ??= admitTypePublicationStep(deps.typeWork, work, records)) === null });
        if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, { query: "elaborateBody", key: body.body });
        if (guard !== null) {
          names[position] = { resolution: { kind: "local", local: resolution.local }, storage, role: "value",
            narrowing: { kind: "guarded-read", source: storage, ...guard } };
          return;
        }
      }
      const view = localPresence(node, storage, present) ?? localClassView(node, storage, present);
      const term = view === null && storage !== present && checked.resolution.kind === "local" ? deps.typeOf(storage) : null;
      const pointerPresence = term?.kind === "optional" && term.value === present && deps.typeOf(present).kind === "pointer";
      if (view !== null || pointerPresence) {
        if (view !== null && "kind" in view)
          return refuseTypeConstruction(deps.typeWork, view, node.origin, { query: "elaborateBody", key: body.body });
        const result = refinementOf(node, storage, present, view);
        if (result.kind === "refused") return result;
        const outcome = result.value;
        if (outcome.kind !== "decided" || outcome.decision.kind !== (view !== null && "predicate" in view ? "class-narrowed" : "narrowed"))
          return callerDefect("a qualified local read retains its actual selected narrowing", node.origin);
        names[position] = { resolution: { kind: "local", local: resolution.local }, storage, role: "value", narrowing: outcome.decision };
        return;
      }
    }
    names[position] = { resolution: { kind: "local", local: resolution.local }, storage, role: checked.role };
  };
  const admitBinary = (node: BinaryExpression<CheckedPhase>, position: number): void | Extract<Result<never>, { readonly kind: "refused" }> => {
    if (node.modifiers !== null || node.type !== null) notElaboratedYet("a binary expression with modifiers or a type", node.origin);
    const role = node.tsonic.role;
    if (role !== "arithmetic" && role !== "comparison" && role !== "assignment" && role !== "short-circuit" && role !== "sequence")
      return notElaboratedYet(`a binary expression of role ${role}`, node.origin);
    if (role === "short-circuit") {
      const logical = shortCircuitOperatorOf(node.operatorToken.kind, role);
      if (logical === null) return callerDefect("a short-circuit expression without its authored operator", node.origin);
      demandRight(node, logical);
    } else if (role === "assignment") {
      const logical = shortCircuitOperatorOf(node.operatorToken.kind, "assignment");
      const reads = logical !== null || compoundAssignmentOperatorOf(node.operatorToken.kind) !== null;
      const leaf = unparenthesizedExpression<CheckedPhase>(node.left);
      const name = leaf.kind === "Identifier" ? leaf.tsonic : null;
      const storageOf = reads ? readWriteRootStorageOf : writableRootStorageOf;
      let selected = name?.role === "assignment-target" && name.access === (reads ? "read-write" : "write")
        && (logical === null || name.resolution.kind === "local") ? storageOf(node.tsonic.target, name.resolution) : null;
      if ((leaf.kind === "PropertyAccessExpression" || leaf.kind === "ElementAccessExpression")
        && leaf.tsonic.role === "assignment-target") {
        const member = checkedMemberStorageOf(leaf);
        const place = leaf.tsonic.place;
        const target = node.tsonic.target;
        if (place.kind === "available" && target.kind === "available" && leaf.tsonic.access === (reads ? "read-write" : "write")
          && member !== null && (!reads || member.read === member.write)) {
          let stopped: TypePublicationStop | null = null;
          const same = sameCheckedMemberTarget(leaf.expression.id, target.value, place.value,
            work => (stopped ??= admitTypePublicationStep(deps.typeWork, work)) === null);
          if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, node.origin, { query: "elaborateBody", key: body.body });
          if (same) selected = leaf.kind === "ElementAccessExpression" && !("key" in leaf.tsonic)
            ? member.write : members[nodePosition(leaf.id)]?.member.write ?? null;
        }
      } else if (selected !== null && (name?.role !== "assignment-target" || storageOf(name.place, name.resolution) !== selected)) selected = null;
      if (node.operatorToken.kind !== "EqualsToken" && !reads || selected === null)
        return notElaboratedYet(reads ? "an assignment without its checked read-write root target" : "a plain assignment without its checked writable root target", node.origin);
      if (logical === "coalesce") {
        let stop: TypePublicationStop | null = null;
        const domain = optionalValueDomainOf(deps.typeOf(selected), deps.typeOf,
          (steps, records) => (stop ??= admitTypePublicationStep(deps.typeWork, steps, records)) === null);
        if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, node.origin, { query: "elaborateBody", key: body.body });
        if (domain.kind !== "optional-value") return notElaboratedYet("a logical selection without its selected read and same-carrier result", node.origin);
      }
      if (logical !== null) demandRight(node, logical);
      const reached = checkedResultLiteralOf(node.right, "value-result", () => admitTypePublicationStep(deps.typeWork));
      if (reached.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, reached.stop, node.origin,
        { query: "elaborateBody", key: body.body });
      const literal = reached.value;
      if (literal !== null) {
        const decision = variables[nodePosition(literal.id)];
        if (decision?.kind === "contextual-literal" && decision.target === null) {
          decision.target = nodePosition(leaf.id);
        } else {
          const ordinary = flows[nodePosition(node.right.id)];
          if (decision !== undefined || reads || ordinary?.role !== "assignment"
            || ordinary.embedding.kind !== "conversion"
            || (ordinary.embedding.conversion !== "literal-fit"
              && ((ordinary.embedding.conversion !== "optional-injection" && ordinary.embedding.conversion !== "optional-integer-literal")
                || ordinary.destination !== selected)))
            return callerDefect("a numeric assignment requires its actual contextual literal or exact embedding decision", literal.origin);
        }
      }
    }
    binaryRoles[position] = role;
  };

  const identifier = (node: Identifier<CheckedPhase>, position: number): Identifier<TypedPhase> => {
    const name = requirePresent(names[position], visited(node));
    if (name.role === "assignment-target") {
      const access: TargetAccess = node.tsonic.role === "assignment-target" && node.tsonic.access === "read-write"
        ? { kind: "read-write", storage: name.storage, read: name.storage, narrowing: null, evidenceIndex: null }
        : { kind: "write", storage: name.storage };
      return { ...header(node), kind: "Identifier", text: node.text,
        tsonic: { role: "assignment-target", resolution: name.resolution, access } };
    }
    const narrowed = name.narrowing != null && name.narrowing.kind !== "identity" ? name.narrowing : null;
    return { ...header(node), kind: "Identifier", text: node.text,
      tsonic: { role: "value", resolution: name.resolution, ...valueOf(position, narrowed?.result ?? name.storage, node.origin, narrowed) } };
  };

  const shortCircuitOf = (node: BinaryExpression<CheckedPhase>, logical: ShortCircuitOperator, result: TyId,
    read: TyId | undefined, right: TypedValue | undefined): TirSelection => {
    const type = readType(deps.types, result);
    const checked = node.tsonic.value.views.read;
    const guard = node.tsonic.role === "short-circuit" && logical !== "coalesce" && read !== undefined
      ? read === result ? type : readType(deps.types, read) : null;
    const takesRight = guard?.kind === "literal" && guard.value.kind === "boolean"
      ? guard.value.value === (logical === "and") : null;
    const supported = takesRight !== null
      ? (type.kind === "primitive" && type.primitive === "bool" || type.kind === "literal" && type.value.kind === "boolean")
        && (takesRight ? right?.convertedType === result : read === result)
      : read === result && right?.convertedType === result && (logical === "coalesce"
        ? type.kind === "optional" && right.type === result
          && checked.kind === "available" && checked.value === result
        : type.kind === "primitive" && type.primitive === "bool");
    if (!supported)
      return notElaboratedYet("a logical selection without its selected read and same-carrier result", node.origin);
    return { kind: logical, control: node.left.id, right: node.right.id, disposition: "dynamic" };
  };

  const binary = (node: BinaryExpression<CheckedPhase>, position: number): BinaryExpression<TypedPhase> => {
    const role = requirePresent(binaryRoles[position], visited(node));
    if (role === "sequence") {
      if (node.operatorToken.kind !== "CommaToken") return callerDefect("a sequence without its authored comma", node.origin);
      const type = operandType(node.right);
      return { ...header(node), kind: "BinaryExpression", modifiers: null, type: null,
        left: expressionOf(node.left), operatorToken: { ...header(node.operatorToken), kind: node.operatorToken.kind, tsonic: null },
        right: expressionOf(node.right), tsonic: { role, ...valueOf(position, type, node.origin) } };
    }
    if (role === "short-circuit") {
      const logical = shortCircuitOperatorOf(node.operatorToken.kind, role);
      const checked = node.tsonic.value.views.read;
      const plan = logical === "coalesce" ? selections?.get(position) : undefined;
      const result = logical === "coalesce" ? typeof plan === "object" ? plan.result : undefined : checked.kind === "available" ? checked.value : undefined;
      if (logical === null || result === undefined)
        return callerDefect("a short-circuit expression without its actual operator and selected result", node.origin);
      if (logical === "coalesce") selections?.delete(position);
      const left = values[nodePosition(node.left.id)]?.convertedType;
      const right = values[nodePosition(node.right.id)];
      if (typeof plan === "object" && (plan.left !== left || plan.right !== right?.convertedType))
        return callerDefect("a coalescence requires its actual solved child values", node.origin);
      const selection: TirSelection = typeof plan === "object"
        ? { kind: "coalesce", control: node.left.id, right: node.right.id, disposition: plan.disposition }
        : shortCircuitOf(node, logical, result, left, right);
      return { ...header(node), kind: "BinaryExpression", modifiers: null, type: null, left: expressionOf(node.left),
        operatorToken: { ...header(node.operatorToken), kind: node.operatorToken.kind, tsonic: null }, right: expressionOf(node.right),
        tsonic: { role, selection, ...valueOf(position, result, node.origin) } };
    }
    if (role === "assignment") {
      const left = expressionOf(node.left);
      const target = unparenthesizedExpression<TypedPhase>(left);
      const right = expressionOf(node.right);
      const compound = compoundAssignmentOperatorOf(node.operatorToken.kind) !== null;
      const logical = shortCircuitOperatorOf(node.operatorToken.kind, "assignment");
      if ((target.kind !== "Identifier" && target.kind !== "PropertyAccessExpression" && target.kind !== "ElementAccessExpression")
        || target.tsonic.role !== "assignment-target"
        || target.tsonic.access.kind !== (compound || logical !== null ? "read-write" : "write"))
        return callerDefect("an assignment retains its actual typed storage access", node.origin);
      const access = target.tsonic.access;
      const storage = access.storage;
      let calculation: RuleOutcome<TypedOperation> | null = null;
      let selection: TirSelection | null = null;
      const endpoint = values[nodePosition(node.right.id)];
      if (!compound && logical === null && (target.kind === "PropertyAccessExpression" || target.kind === "ElementAccessExpression")
        && "selection" in target.tsonic && target.tsonic.selection.kind === "decided"
        && target.tsonic.selection.decision.setter !== null && endpoint?.convertedType !== storage)
        return callerDefect("an accessor assignment retains its actual converted assigned value", node.origin);
      if (compound) {
        const operation = operations[position] ?? compilerDefect("open position: no compound assignment decision", node.origin);
        const operands = operation.decision.operands;
        if (access.kind !== "read-write" || operands.length !== 2 || operands[0] !== access.read
          || endpoint === undefined || operands[1] !== endpoint.convertedType || operation.decision.result !== storage)
          return notElaboratedYet("a compound assignment without its selected read, operand and same-storage result", node.origin);
        read.operations.add(position);
        calculation = { kind: "decided", decision: operation };
      } else if (logical !== null) {
        selection = shortCircuitOf(node, logical, storage, access.kind === "read-write" ? access.read : undefined, endpoint);
      }
      return { ...header(node), kind: "BinaryExpression", modifiers: null, type: null, left,
        operatorToken: { ...header(node.operatorToken), kind: node.operatorToken.kind, tsonic: null }, right,
        tsonic: { role, storage, calculation, selection, ...valueOf(position, storage, node.origin) } };
    }
    const operation = operations[position] ?? compilerDefect("open position: no operator decision at the binary expression", node.origin);
    const selected = operation.decision.operation;
    if (selected.kind === "class-test" && (role !== "comparison" || node.operatorToken.kind !== "InstanceOfKeyword"
      || selected.qualifier.body !== body.body || selected.qualifier.node !== node.right.id || operation.permissionScope !== null))
      return callerDefect("a class test retains its original named class operand", node.origin);
    read.operations.add(position);
    const token = node.operatorToken;
    return { ...header(node), kind: "BinaryExpression", modifiers: null, type: null,
      left: expressionOf(node.left), operatorToken: { ...header(token), kind: token.kind, tsonic: null },
      right: selected.kind === "class-test" ? declarationNameExpression(node.right) : expressionOf(node.right),
      tsonic: { role, operation: { kind: "decided", decision: operation }, ...valueOf(position, operation.decision.result, node.origin) } };
  };

  interface Frame { readonly phase: "visit" | "build"; readonly node: HirNode; readonly loop: NodeId | null;
    readonly breakTarget: NodeId | null; readonly parent: NodeId | null; readonly calleeOf?: NodeId }
  const labelOf = (node: Identifier<CheckedPhase>):
    Identifier<TypedPhase> & { readonly tsonic: Extract<Identifier<TypedPhase>["tsonic"], { readonly role: "label" }> } => {
    const checked = node.tsonic;
    if (checked.role !== "label" || checked.target === null || checked.target.body !== body.body)
      return notElaboratedYet("a label without its actual enclosing checked control target", node.origin);
    return { ...header(node), kind: node.kind, text: node.text, tsonic: { role: "label", target: checked.target } };
  };
  const tuplePattern = (pattern: BindingPattern<CheckedPhase>, source: TyId): Result<BindingPattern<TypedPhase>> => {
    interface PatternFrame {
      readonly kind: "pattern";
      readonly pattern: BindingPattern<CheckedPhase>;
      readonly storage: TyId;
      readonly tuple: Extract<TypeTerm, { readonly kind: "tuple" }>;
      readonly through: BindingElement<CheckedPhase> | null;
      readonly nodes: BindingElement<TypedPhase>[];
      index: number;
    }
    const unit = { query: "elaborateBody", key: body.body };
    const enter = (pattern: BindingPattern<CheckedPhase>, storage: TyId, through: BindingElement<CheckedPhase> | null):
      PatternFrame | Extract<Result<never>, { readonly kind: "refused" }> => {
      const stop = admitTypePublicationStep(deps.typeWork);
      if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, pattern.origin, unit);
      const tuple = deps.typeOf(storage);
      if (tuple.kind !== "tuple" || pattern.kind !== "ArrayBindingPattern" || pattern.elements.nodes.length > tuple.elements.length)
        return callerDefect("a destructuring pattern requires its actual selected tuple", pattern.origin);
      return { kind: "pattern", pattern, storage, tuple, through, nodes: [], index: 0 };
    };
    const typedElement = (element: BindingElement<CheckedPhase>, name: BindingName<TypedPhase> | null, tsonic: TypedBindingElement):
      BindingElement<TypedPhase> => ({ ...header(element), kind: element.kind, name, tsonic, initializer: { kind: "none" }, dotDotDotToken: null, propertyName: null });
    const root = enter(pattern, source, null);
    if (root.kind === "refused") return root;
    const pending = [root];
    for (let frame = pending.at(-1); frame !== undefined; frame = pending.at(-1)) {
      const { pattern, tuple, index } = frame;
      if (index === pattern.elements.nodes.length) {
        const image: BindingPattern<TypedPhase> = { ...header(pattern), kind: pattern.kind, tsonic: { storage: frame.storage },
          elements: { loc: pattern.elements.loc, nodes: frame.nodes } };
        if (frame.through === null) return { kind: "ok", value: image, diagnostics: [] };
        pending.pop();
        requirePresent(pending.at(-1), failure("compiler defect", "a nested pattern lost its actual parent", pattern.origin))
          .nodes.push(typedElement(frame.through, image, { role: "pattern" }));
        continue;
      }
      const stop = admitTypePublicationStep(deps.typeWork);
      if (stop !== null) return refuseTypeConstruction(deps.typeWork, stop, pattern.origin, unit);
      frame.index += 1;
      const element = requirePresent(pattern.elements.nodes[index], failure("compiler defect", "a checked pattern slot is absent", pattern.origin));
      const slot = tuple.elements[index];
      if (slot?.kind !== "required" || element.initializer !== null || element.dotDotDotToken !== null || element.propertyName !== null)
        return notElaboratedYet("a destructuring slot requiring a default or non-fixed projection", element.origin);
      const name = element.name;
      if (name === null) { frame.nodes.push(typedElement(element, null, { role: "hole" })); continue; }
      if (name.kind !== "Identifier") {
        const child = enter(name, slot.type, element);
        if (child.kind === "refused") return child;
        pending.push(child);
        continue;
      }
      const target = element.tsonic.declaration;
      const position = nodePosition(element.id);
      const fit = flows[position];
      if (target === null || fit?.role !== "initialization" || fit.source !== slot.type || fit.embedding.kind !== "identity"
        || fit.destination !== slot.type || target.kind === "local" && (target.local.body !== body.body || storageOf[target.local.local] !== fit.destination))
        return notElaboratedYet("a binding slot without its actual solved identity fit and named storage", element.origin);
      read.flows.add(position);
      frame.nodes.push(typedElement(element, { ...header(name), kind: name.kind, text: name.text,
        tsonic: { role: "declaration-name", declaration: target, storage: fit.destination } },
      { role: "binding", declaration: target, storage: fit.destination, initializer: null }));
    }
    return callerDefect("a destructuring pattern must materialize its actual root", pattern.origin);
  };
  const objectPattern = (pattern: BindingPattern<CheckedPhase>, storage: TyId): Result<BindingPattern<TypedPhase>> | ElaborationNoResult => {
    const nodes: BindingElement<TypedPhase>[] = [];
    for (const element of pattern.elements.nodes) {
      const name = element.name;
      const target = element.tsonic.declaration;
      if (name?.kind !== "Identifier" || target === null || element.dotDotDotToken !== null)
        return callerDefect("an object binding must retain its actual named data-field destination", element.origin);
      const position = nodePosition(element.id);
      const fit = flows[position];
      const solved = members[position];
      const member = solved?.member;
      if (member === undefined || solved?.refinement !== null || member.read === null || member.location.kind !== "data" && member.location.kind !== "structural-property"
        || member.getter !== null || member.setter !== null || fit?.role !== "initialization" || fit.embedding.kind !== "identity"
        || fit.destination !== fit.source || target.kind === "local" && (target.local.body !== body.body || storageOf[target.local.local] !== fit.destination))
        return notElaboratedYet("a data-field binding without its actual selected identity fit", element.origin);
      const readStorage = deps.typeOf(member.read);
      const present = element.initializer !== null && readStorage.kind === "optional" ? fit.source : null;
      if (present === null && fit.source !== member.read)
        return callerDefect("a direct member binding requires its actual complete read type", element.origin);
      const authored = element.propertyName;
      if (authored !== null && ((authored.kind !== "Identifier" && authored.kind !== "StringLiteral" && authored.kind !== "NumericLiteral")
        || authored.tsonic.role !== "property-name"))
        return callerDefect("a binding selector must retain its actual authored field", element.origin);
      let propertyName: PropertyName<TypedPhase> | null = null;
      if (authored !== null) {
        const tsonic: { readonly role: "property-name"; readonly key: typeof member.key } = { role: "property-name", key: member.key };
        const source = header(authored);
        propertyName = authored.kind === "Identifier" ? { ...source, kind: authored.kind, text: authored.text, tsonic }
          : { ...source, kind: authored.kind, text: authored.text, tsonic, tokenFlags: authored.tokenFlags };
      }
      const authoredInitializer = element.initializer;
      let initializerBody: BodyId | null = null;
      let initializerChild: ElaborationChild | null = null;
      if (authoredInitializer !== null) {
        const source = target.kind === "local" ? body.locals[target.local.local]?.declaration : null;
        const definition = target.kind === "definition" ? target.definition : source?.kind === "item" ? source.value.owner : null;
        if (definition === null || source?.kind === "item" && source.value.node !== element.id)
          return callerDefect("a binding initializer requires its actual named owner", element.origin);
        initializerBody = encodeBodyId({ owner: definition, role: "initializer", ordinal: 0 });
        initializerChild = childStates.get(initializerBody) ?? callerDefect("a binding default needs its actual placed initializer", element.origin);
        if ("kind" in initializerChild && initializerChild.kind === "no-result")
          return { ...initializerChild, instance, diagnostics: [] };
        if ("kind" in initializerChild && (initializerChild.body.root !== authoredInitializer || initializerChild.body.owner !== definition))
          return callerDefect("an unopened binding default must retain its actual Checked expression and owner", element.origin);
      }
      read.members.add(position);
      read.flows.add(position);
      const initializer: TirDefaultInitializer = authoredInitializer === null
        ? { kind: "none" } : { kind: "checked-default", root: authoredInitializer };
      const destination: BindingElement<TypedPhase> = { ...header(element), kind: element.kind, dotDotDotToken: null, propertyName, initializer,
        name: { ...header(name), kind: name.kind, text: name.text, tsonic: { role: "declaration-name", declaration: target, storage: fit.destination } },
        tsonic: { role: "field-binding", declaration: target, storage: fit.destination, initializer: initializerBody,
          field: { decision: member, getter: null, setter: null }, present } };
      if (initializerChild !== null && initializer.kind === "checked-default" && (instance.bindings.kind === "parametric" || present !== null)) {
        const attach = (ready: TirBody) => attachDefault(deps, destination, initializer, ready);
        const stopped = "kind" in initializerChild ? initializerChild.onRequired(attach) : attach(initializerChild);
        if (stopped.kind === "refused") return stopped;
      }
      nodes.push(destination);
    }
    return { kind: "ok", diagnostics: [], value: { ...header(pattern), kind: pattern.kind,
      elements: { loc: pattern.elements.loc, nodes }, tsonic: { storage } } };
  };
  const variableList = (list: VariableDeclarationList<CheckedPhase>, indexedElement: TyId | null): Result<VariableDeclarationList<TypedPhase>> | ElaborationNoResult => {
    const nodes: VariableDeclaration<TypedPhase>[] = [];
    for (const declaration of list.declarations.nodes) {
      if (!("declaration" in declaration.tsonic)) {
        const source = declaration.initializer;
        if (declaration.name.kind === "Identifier")
          return callerDefect("a typed pattern must retain the checked container and actual source", declaration.origin);
        const storage = source === null ? indexedElement : values[nodePosition(source.id)]?.convertedType;
        if (storage == null || source === null && declaration.name.kind !== "ArrayBindingPattern")
          return callerDefect("a typed pattern requires its actual completed source value", declaration.origin);
        const type = declarationType(deps, declaration.type);
        if (type.kind === "refused") return type;
        const pattern = declaration.name.kind === "ObjectBindingPattern"
          ? objectPattern(declaration.name, storage) : tuplePattern(declaration.name, storage);
        if (pattern.kind !== "ok") return pattern;
        nodes.push({ ...header(declaration), kind: declaration.kind, name: pattern.value,
          exclamationToken: null, type: type.value, initializer: source === null ? null : expressionOf(source), tsonic: { role: "destructuring" } });
        continue;
      }
      const target = declaration.tsonic.declaration;
      if (target.kind === "definition" && moduleStatements !== null) {
        const initializer = declaration.tsonic.initializer;
        const selected = elaborateVariable(deps, declaration, initializer === null ? undefined : childStates.get(initializer), target.definition);
        if (selected.kind === "refused") return selected;
        if (selected.kind === "no-result") return { ...selected, instance, diagnostics: [] };
        nodes.push(selected.value);
      } else nodes.push(requirePresent(variablesByNode.get(declaration.id),
        failure("compiler defect", "a variable has no actual selected local binding", declaration.origin)));
    }
    return { kind: "ok", diagnostics: [], value: { ...header(list), kind: list.kind, tsonic: { role: "ordinary" },
      declarations: { loc: list.declarations.loc, nodes } } };
  };
  const stack: Frame[] = [];
  const blocked = new Map<NodeId, ElaborationNoResult>();
  const blockStatement = (frame: Frame, unavailable: ElaborationNoResult): void => {
    blocked.set(frame.node.id, unavailable);
    if (frame.parent !== null && !blocked.has(frame.parent)) blocked.set(frame.parent, unavailable);
  };
  let enclosingLoop: NodeId | null = null;
  let enclosingBreak: NodeId | null = null;
  let visiting: NodeId | null = null;
  const visit = (node: HirNode, loop = enclosingLoop, breakTarget = enclosingBreak, calleeOf?: NodeId): void => {
    stack.push(calleeOf === undefined ? { phase: "visit", node, loop, breakTarget, parent: visiting }
      : { phase: "visit", node, loop, breakTarget, parent: visiting, calleeOf });
  };
  const visitList = (list: readonly HirNode[], origin: Origin, breakTarget = enclosingBreak): void => {
    for (let index = list.length - 1; index >= 0; index -= 1)
      visit(requirePresent(list[index], failure("compiler defect", "a child index past its list", origin)), enclosingLoop, breakTarget);
  };
  const visitPatternSources = (list: VariableDeclarationList<CheckedPhase>): void => {
    for (let index = list.declarations.nodes.length - 1; index >= 0; index -= 1) {
      const declaration = requirePresent(list.declarations.nodes[index], failure("compiler defect", "a variable list contains a hole", list.origin));
      if (!("declaration" in declaration.tsonic) && declaration.initializer !== null) visit(declaration.initializer);
    }
  };
  const argumentAt = (node: CallExpression<CheckedPhase> | NewExpression<CheckedPhase>, at: number): ReturnType<SelectedCallOperands["argumentAt"]> => {
    const syntax = node.arguments?.nodes[at];
    if (syntax === undefined) return undefined;
    if (syntax.kind !== "SpreadElement") return { kind: "value", expression: syntax.id };
    const actual = node.tsonic.application.kind === "available" ? node.tsonic.application.value.arguments[at] : undefined;
    if (actual?.kind !== "spread" || actual.expression !== syntax.expression.id || actual.tuple.kind !== "available")
      return callerDefect("a selected spread must retain its actual checked operand and tuple inventory", syntax.origin);
    const tuple = actual.tuple.value;
    return { kind: "spread", expression: actual.expression, tuple: tuple === null ? null : {
      length: tuple.length, typeAt: position => {
        const type = tuple[position];
        return type === undefined ? undefined : finalType(type, syntax.origin);
      },
    } };
  };
  const buildArguments = (node: CallExpression<CheckedPhase> | NewExpression<CheckedPhase>,
    source: NodeList<Expression<CheckedPhase>>, rest: ParameterMapping | undefined, deferred: boolean): NodeList<Expression<TypedPhase>> =>
    ({ loc: source.loc, nodes: source.nodes.map((syntax, at): Expression<TypedPhase> => {
      if (syntax.kind !== "SpreadElement") return expressionOf(syntax);
      const checked = node.tsonic.application;
      const argument = checked.kind === "available" ? checked.value.arguments[at] : undefined;
      if (argument?.kind !== "spread" || argument.expression !== syntax.expression.id || argument.tuple.kind !== "available")
        return callerDefect("an application spread must retain its actual checked operand and selected shape", syntax.origin);
      const nativeRange = argument.tuple.value === null && (deferred
        || rest?.kind === "array-rest" && rest.arguments.includes(at));
      if (argument.tuple.value === null && !nativeRange)
        return callerDefect("a native application range must have its actual selected rest transport", syntax.origin);
      return { ...header(syntax), kind: "SpreadElement", expression: expressionOf(syntax.expression),
        tsonic: { role: nativeRange ? "native-array-range" : "finite-call-argument" } };
    }) });
  const buildTypeArguments = (source: TypeArgumentList<CheckedPhase> | null): Result<TypeArgumentList<TypedPhase> | null> => {
    if (source === null) return { kind: "ok", diagnostics: [], value: null };
    const nodes: TypeNode<TypedPhase>[] = [];
    for (const type of source.nodes) {
      const selected = declarationType(deps, type);
      if (selected.kind === "refused") return selected;
      nodes.push(selected.value ?? compilerDefect("a selected application has no typed source argument", type.origin));
    }
    return { kind: "ok", diagnostics: [], value: { loc: source.loc, nodes } };
  };
  const buildConstruction = (node: NewExpression<CheckedPhase> | CallExpression<CheckedPhase>, position: number,
    decision: ClassConstructionDecision): Extract<Result<never>, { readonly kind: "refused" }> | void => {
    const { execution, selection, target } = decision;
    const allocated = execution.kind === "allocation";
    const paid = admitTypePublicationStep(deps.typeWork, 1, allocated ? 4 : 3);
    if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, executionUnit);
    const receiver = allocated ? { declaration: selection.targetClass, storage: target.receiver } : classReceiver;
    if (receiver === undefined) return callerDefect("a base initializer requires its existing physical class receiver", node.origin);
    const bindings: ArtifactBindings = { kind: "instantiated", bindings: target.bindings };
    const operands = target.kind === "implicit" ? null : prepareSelectedArguments(deps, () => target.signature,
      target.parameters, target.endpoint.body === null ? null : bindings, { argumentAt: at => argumentAt(node, at) }, node.origin, executionUnit);
    if (operands?.kind === "refused") return operands;
    const plan = prepareClassConstruction(deps, decision, instance.bindings, receiver, bindings, operands?.value ?? [], node.origin, executionUnit);
    if (plan.kind === "refused") return plan;
    const syntax = node.arguments;
    const arguments_ = syntax === null ? null : buildArguments(node, syntax, target.kind === "implicit" ? undefined : target.parameters.at(-1), false);
    const typeArguments = buildTypeArguments(node.typeArguments);
    if (typeArguments.kind === "refused") return typeArguments;
    const tsonic = { ...valueOf(position, allocated ? target.receiver : execution.completion, node.origin), classConstruction: plan.value };
    if (node.kind === "NewExpression") {
      expressions[position] = { ...header(node), kind: "NewExpression", expression: expressionOf(node.expression),
        typeArguments: typeArguments.value, arguments: arguments_, tsonic };
    } else {
      const base = node.expression;
      if (base.kind !== "SuperKeyword" || arguments_ === null || node.questionDotToken !== null)
        return callerDefect("a base initializer must retain its actual super keyword and arguments", node.origin);
      expressions[position] = { ...header(node), kind: "CallExpression", expression: { ...header(base), kind: "SuperKeyword",
        tsonic: { ...valueOf(nodePosition(base.id), receiver.storage, base.origin), role: "super", owner: receiver.declaration.owner,
          base: target.receiver } }, questionDotToken: null, typeArguments: typeArguments.value, arguments: arguments_, tsonic };
    }
    constructions?.delete(position);
  };
  const visitCall = (node: CallExpression<CheckedPhase>): void => {
    if (checkedLayoutRoleOf(node) === "field-offset") {
      const operand = node.arguments.nodes[0];
      if (operand === undefined) return callerDefect("a field offset requires its actual layout operand", node.origin);
      visit(operand);
    } else if (checkedLayoutConstructionOf(node) === null) {
      for (let at = node.arguments.nodes.length - 1; at >= 0; at -= 1) {
        const argument = requirePresent(node.arguments.nodes[at], failure("caller defect", "a call argument list contains a hole", node.origin));
        visit(argument.kind === "SpreadElement" ? argument.expression : argument);
      }
    }
    if (checkedNamespaceCallDesignatorOf(node) === null) {
      const checked = node.tsonic.application;
      const operand = checked.kind === "available" && checked.value.kind === "call" ? checked.value.valueOperand : null;
      visit(node.expression, enclosingLoop, enclosingBreak, operand === null ? node.id : undefined);
    }
  };
  const step = (frame: Frame): Extract<Result<never>, { readonly kind: "refused" }> | ElaborationResultDemand | void => {
    enclosingLoop = frame.loop;
    enclosingBreak = frame.breakTarget;
    const node = frame.node;
    visiting = node.id;
    const cut = deps.cuts.syntax(node);
    const unavailable: ElaborationNoResult | undefined = cut === null ? blocked.get(node.id)
      : { kind: "no-result", instance, diagnostics: [], causes: [{ kind: "form", cut }] };
    if (unavailable !== undefined) {
      blockStatement(frame, unavailable);
      return;
    }
    const position = nodePosition(node.id);
    const building = frame.phase === "build";
    if (!building) stack.push({ ...frame, phase: "build" });
    switch (node.kind) {
      case "FunctionExpression": case "ArrowFunction":
        if (building) {
          const checked = node.tsonic;
          if ("role" in checked) return callerDefect("a layout selector cannot be built as an executable closure", node.origin);
          const first = admitTypePublicationStep(deps.typeWork);
          if (first !== null) return refuseTypeConstruction(deps.typeWork, first, node.origin, executionUnit);
          const decision = closures?.get(position);
          const child = children.get(checked.body);
          if (decision === undefined || child === undefined)
            return callerDefect("closure creation requires its actual completed child and selected formation", node.origin);
          const paid = admitTypePublicationStep(deps.typeWork, 1 + child.params.length, 5 + child.params.length);
          if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, executionUnit);
          let closure: TirClosureFormation;
          if ("captures" in decision) closure = { kind: "decided", decision };
          else {
            const placement = admitTypePublicationStep(deps.typeWork, 4 + child.body.length + child.owner.length);
            if (placement !== null) return refuseTypeConstruction(deps.typeWork, placement, node.origin, executionUnit);
            const original = deps.bodyOf(child.body);
            if (original === null || checkedCallableBodyOf(node, original) !== checked
              || deps.bindingScopeOf(child.owner).methodParameters.length !== 0
              || checked.captures.length !== child.captures.length || original.captures.length !== child.captures.length)
              return notElaboratedYet("an allocated callable without its actual closed native body", node.origin);
            const signature = deps.signatureOf(child.signature);
            const bound = decision.binding === "receiver";
            if (bound && (classReceiver === undefined || child.receiver?.role !== "bound-closure"
              || child.receiver.declaration.owner !== classReceiver.declaration.owner)
              || !bound && child.receiver !== undefined)
              return notElaboratedYet("a callable with a different native receiver environment", node.origin);
            const kept = admitTypePublicationStep(deps.typeWork, bound ? 2 : 1, 6);
            if (kept !== null) return refuseTypeConstruction(deps.typeWork, kept, node.origin, executionUnit);
            const operands: TyId[] = bound && classReceiver !== undefined ? [classReceiver.storage] : [];
            for (let index = 0; index < child.captures.length; index += 1) {
              const cut = admitTypePublicationStep(deps.typeWork, 4);
              if (cut !== null) return refuseTypeConstruction(deps.typeWork, cut, node.origin, executionUnit);
              const capture = child.captures[index];
              const source = checked.captures[index];
              const slot = original.captures[index];
              if (capture?.capture !== "captured-value" || source === undefined || slot === undefined
                || capture.local.body !== source.body || capture.local.local !== source.local
                || slot.body !== source.body || slot.local !== source.local)
                return callerDefect("a managed callable requires its exact ordered captured values", node.origin);
              const local = source.body === body.body ? source.local : captureLocals.get(source.body)?.get(source.local);
              const storage = local == null ? undefined : storageOf[local];
              if (storage === undefined) return callerDefect("a captured value requires its actual creator storage", node.origin);
              operands.push(storage);
            }
            closure = { kind: "allocated-reference", operation: { permissionScope: null, decision: {
              kind: "selected", operands,
              result: decision.carrier, execution: decision.execution,
              operation: { kind: "closure-allocate", binding: decision.binding, provided: signature.parameters.length,
                instance: { body: child.body, bindings: { kind: "instantiated", bindings: child.lexicalBindings } } },
            } } };
          }
          const selected = elaborateClosure(deps, node, child,
            { ...valueOf(position, decision.carrier, node.origin), closure });
          if (selected.kind === "refused") return selected;
          expressions[position] = selected.value;
          closures?.delete(position);
        }
        return;
      case "Block":
        if (building) statements[position] = block(node);
        else visitList(node.statements.nodes, node.origin);
        return;
      case "TryStatement": {
        const handler = node.catchClause;
        if (building) {
          const variable = handler?.variableDeclaration ?? null;
          const binding = variable === null ? null : requirePresent(variablesByNode.get(variable.id),
            failure("compiler defect", "a handler binding without its actual local declaration", variable.origin));
          statements[position] = { ...header(node), kind: node.kind, tryBlock: blockOf(node.tryBlock),
            catchClause: handler === null ? null : { ...header(handler), kind: handler.kind, variableDeclaration: binding,
              block: blockOf(handler.block), tsonic: null },
            finallyBlock: node.finallyBlock === null ? null : blockOf(node.finallyBlock), tsonic: null };
        } else {
          if (node.finallyBlock !== null) visit(node.finallyBlock);
          if (handler !== null) visit(handler.block);
          visit(node.tryBlock);
        }
        return;
      }
      case "ReturnStatement": {
        const value = node.expression;
        if (value === null) {
          const completion = readType(deps.types, typing.completion);
          if (completion.kind !== "intrinsic" || completion.intrinsic !== "void")
            return callerDefect("a bare return without its actual selected void completion", node.origin);
        }
        if (building) statements[position] = { ...header(node), kind: "ReturnStatement", expression: value === null ? null : expressionOf(value), tsonic: null };
        else if (value !== null) visit(value);
        return;
      }
      case "ExpressionStatement":
        if (building) statements[position] = { ...header(node), kind: "ExpressionStatement", expression: expressionOf(node.expression), tsonic: null };
        else visit(node.expression);
        return;
      case "ThrowStatement":
        if (building) {
          const expression = expressionOf(node.expression);
          let producer = expression;
          while (producer.kind === "ParenthesizedExpression") {
            const child = producer.expression;
            const value = values[nodePosition(child.id)];
            const wrapper = values[nodePosition(producer.id)];
            if (value === undefined || wrapper === undefined || wrapper.type !== value.convertedType)
              return callerDefect("a throw parenthesis does not retain its actual child value endpoint", producer.origin);
            producer = child;
          }
          const slot = nodePosition(producer.id);
          const value = requirePresent(values[slot], failure("compiler defect", "a throw without a selected operand endpoint", node.expression.origin));
          const occurrence = { body: body.body, node: producer.id };
          const application = producer.kind === "CallExpression" ? applications[slot] : undefined;
          if (producer.kind === "CallExpression" && (application === undefined
            || (application.kind === "decided" ? application.decision.result : application.deferred.result) !== value.type))
            return callerDefect("a throw call must retain its actual selected result endpoint", producer.origin);
          const checked = deps.rules.checkThrowOperandUse({ instance, statement: { body: body.body, node: node.id },
            operand: { body: body.body, node: node.expression.id }, origin: node.expression.origin,
            selected: application?.kind === "decided" ? { kind: "application", producer: occurrence, decision: application.decision }
              : { kind: "value", producer: occurrence, type: value.type } });
          if (checked.kind === "refused") return checked;
          statements[position] = { ...header(node), kind: "ThrowStatement", expression, tsonic: null };
        } else visit(node.expression);
        return;
      case "EmptyStatement":
        if (building) statements[position] = { ...header(node), kind: node.kind, tsonic: null };
        return;
      case "InterfaceDeclaration": case "TypeAliasDeclaration":
        if (building) {
          const declaration = node.kind === "InterfaceDeclaration" ? declarationInterface(deps, node) : declarationAlias(deps, node);
          if (declaration.kind === "refused") return declaration;
          statements[position] = declaration.value;
        }
        return;
      case "BreakStatement": case "ContinueStatement": {
        if (node.label !== null) {
          if (building) {
            const label = labelOf(node.label);
            statements[position] = { ...header(node), kind: node.kind, label, tsonic: { target: label.tsonic.target } };
          }
          return;
        }
        const target = node.kind === "ContinueStatement" ? enclosingLoop : enclosingBreak;
        if (target === null) return callerDefect("an unlabelled transfer has no enclosing target in its own execution", node.origin);
        if (building) statements[position] = { ...header(node), kind: node.kind, label: null,
          tsonic: { target: { body: body.body, node: target } } };
        return;
      }
      case "LabeledStatement": {
        if (building) {
          const label = labelOf(node.label);
          if (label.tsonic.target.node !== node.id) return callerDefect("a label does not name its own checked declaration", node.origin);
          statements[position] = { ...header(node), kind: node.kind, label, statement: statementOf(node.statement),
            tsonic: { target: label.tsonic.target } };
        } else visit(node.statement);
        return;
      }
      case "IfStatement":
        if (building) statements[position] = { ...header(node), kind: "IfStatement", expression: expressionOf(node.expression),
          thenStatement: statementOf(node.thenStatement), elseStatement: node.elseStatement === null ? null : statementOf(node.elseStatement), tsonic: null };
        else {
          if (node.elseStatement !== null) visit(node.elseStatement);
          visit(node.thenStatement);
          visit(node.expression);
        }
        return;
      case "SwitchStatement": {
        const { caseBlock } = node;
        if (!building) {
          for (let index = caseBlock.clauses.nodes.length - 1; index >= 0; index -= 1) {
            const clause = requirePresent(caseBlock.clauses.nodes[index], failure("compiler defect", "a switch clause list has a hole", caseBlock.origin));
            visitList(clause.statements.nodes, clause.origin, node.id);
            if (clause.kind === "CaseClause") visit(clause.expression);
          }
          visit(node.expression);
          return;
        }
        statements[position] = { ...header(node), kind: node.kind, expression: expressionOf(node.expression),
          caseBlock: { ...header(caseBlock), kind: caseBlock.kind, tsonic: null, clauses: { loc: caseBlock.clauses.loc,
            nodes: caseBlock.clauses.nodes.map(clause => {
              const statements = { loc: clause.statements.loc, nodes: clause.statements.nodes.map(statementOf) };
              const common = { ...header(clause), statements };
              if (clause.kind === "DefaultClause") return { ...common, kind: clause.kind, expression: null, tsonic: null };
              const casePosition = nodePosition(clause.id);
              const operation = operations[casePosition] ?? compilerDefect("open position: no operator decision at the case", clause.origin);
              if (operation.decision.operands.length !== 2
                || operation.decision.operands[0] !== values[nodePosition(node.expression.id)]?.convertedType
                || operation.decision.operands[1] !== values[nodePosition(clause.expression.id)]?.convertedType)
                return callerDefect("a case comparison must retain its actual switch subject and label", clause.origin);
              read.operations.add(casePosition);
              return { ...common, kind: clause.kind, expression: expressionOf(clause.expression),
                tsonic: { operation: { kind: "decided", decision: operation } } };
            }) } }, tsonic: null };
        return;
      }
      case "WhileStatement": case "DoStatement":
        if (building) statements[position] = { ...header(node), kind: node.kind, expression: expressionOf(node.expression),
          statement: statementOf(node.statement), tsonic: null };
        else if (node.kind === "WhileStatement") {
          visit(node.statement, node.id, node.id);
          visit(node.expression);
        } else {
          visit(node.expression);
          visit(node.statement, node.id, node.id);
        }
        return;
      case "ForStatement": {
        const initializer = node.initializer;
        if (initializer?.kind === "MissingDeclaration")
          return notElaboratedYet("a for initializer with a missing declaration", node.origin);
        if (initializer?.kind === "VariableDeclarationList" && (initializer.flags.includes("Using") || initializer.flags.includes("AwaitUsing")))
          return notElaboratedYet("a disposal declaration in a for initializer", node.origin);
        if (building) {
          let selectedInitializer: Expression<TypedPhase> | VariableDeclarationList<TypedPhase> | null;
          if (initializer?.kind === "VariableDeclarationList") {
            const variables = variableList(initializer, null);
            if (variables.kind === "refused") return variables;
            if (variables.kind === "no-result") { blockStatement(frame, variables); return; }
            selectedInitializer = variables.value;
          } else selectedInitializer = initializer === null ? null : expressionOf(initializer);
          statements[position] = { ...header(node), kind: node.kind,
            initializer: selectedInitializer,
            condition: node.condition === null ? null : expressionOf(node.condition),
            incrementor: node.incrementor === null ? null : expressionOf(node.incrementor),
            statement: statementOf(node.statement), tsonic: null };
        }
        else {
          visit(node.statement, node.id, node.id);
          if (node.incrementor !== null) visit(node.incrementor);
          if (node.condition !== null) visit(node.condition);
          if (initializer?.kind === "VariableDeclarationList") visitPatternSources(initializer);
          else if (initializer !== null) visit(initializer);
        }
        return;
      }
      case "ForInStatement": case "ForOfStatement": {
        const initializer = node.initializer;
        if (node.awaitModifier !== null || initializer.kind !== "VariableDeclarationList")
          return notElaboratedYet("a synchronous iteration without its actual local declaration", node.origin);
        if (!building) {
          visit(node.statement, node.id, node.id);
          visit(node.expression);
          return;
        }
        const unit = { query: "elaborateBody", key: body.body };
        const paid = admitTypePublicationStep(deps.typeWork, 5, 4);
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, unit);
        const checked = node.tsonic.iteration;
        const fit = flows[position];
        if (checked.kind !== "available")
          return notElaboratedYet("the actual selected iteration", node.origin);
        if (fit === undefined || fit.source !== checked.value.element || fit.role !== "initialization")
          return callerDefect("an iteration must retain its exact solved element binding", node.origin);
        const receiver = operandType(node.expression);
        const mechanism = checked.value.mechanism;
        if ((node.kind === "ForInStatement") !== (mechanism.kind === "property-key-enumeration"))
          return callerDefect("a property-key iteration must retain its own for-in", node.origin);
        const indexed = mechanism.kind === "array-like-index" || mechanism.kind === "string-code-points" || mechanism.kind === "property-key-enumeration" ? {
          occurrence: { body: body.body, node: node.id }, origin: node.origin,
          subject: { body: body.body, node: node.expression.id }, checked: checked.value, receiver,
        } : null;
        const index = indexed !== null && mechanism.kind === "array-like-index"
          ? deps.rules.indexedIteration(indexed, { typeWork: deps.typeWork, unit }) : null;
        if (index?.kind === "refused") return index;
        const string = indexed !== null && mechanism.kind === "string-code-points"
          ? deps.rules.stringIteration(indexed, { typeWork: deps.typeWork, unit }) : null;
        if (string?.kind === "refused") return string;
        const keys = indexed !== null && mechanism.kind === "property-key-enumeration"
          ? deps.rules.propertyKeyIteration(indexed, { typeWork: deps.typeWork, unit }) : null;
        if (keys?.kind === "refused") return keys;
        const calls = indexed === null ? iterations?.get(position) : undefined;
        if (indexed === null && (mechanism.kind !== "synchronous-iterator-protocol" || mechanism.execution.kind !== "selected" || calls === undefined))
          return notElaboratedYet("the selected acquire, next, result and close operations of a for-of", node.origin);
        const variables = variableList(initializer, indexed === null ? null : fit.destination);
        if (variables.kind === "refused") return variables;
        if (variables.kind === "no-result") { blockStatement(frame, variables); return; }
        if (fit.embedding.kind === "refused") return notElaboratedYet("a refused iteration binding", node.origin);
        const conversion = fit.embedding.kind === "deferred" ? fit.embedding
          : elaborateSelectedConversion(deps, fit.embedding, fit.source, fit.destination, fit.role, node.origin);
        let plan: TypedIteration;
        if (keys !== null) {
          const operations = admitTypePublicationStep(deps.typeWork, 2, 2);
          if (operations !== null) return refuseTypeConstruction(deps.typeWork, operations, node.origin, unit);
          plan = { role: "property-keys", keys: { permissionScope: null, decision: keys.value.keys },
            index: keys.value.index, advance: { permissionScope: null, decision: keys.value.advance }, storage: fit.destination, conversion };
        } else if (index !== null) {
          const advanceRecord = admitTypePublicationStep(deps.typeWork, 1, 1);
          if (advanceRecord !== null) return refuseTypeConstruction(deps.typeWork, advanceRecord, node.origin, unit);
          plan = { role: "indexed", index: index.value.index, advance: { permissionScope: null, decision: index.value.advance },
            storage: fit.destination, conversion };
        } else if (string !== null) {
          const operations = admitTypePublicationStep(deps.typeWork, 4, 4);
          if (operations !== null) return refuseTypeConstruction(deps.typeWork, operations, node.origin, unit);
          plan = { role: "string", test: { permissionScope: null, decision: string.value.test },
            width: { permissionScope: null, decision: string.value.width }, value: { permissionScope: null, decision: string.value.value },
            advance: { permissionScope: null, decision: string.value.advance }, storage: fit.destination, conversion };
        } else {
          const planRead = admitTypePublicationStep(deps.typeWork, 4);
          if (planRead !== null) return refuseTypeConstruction(deps.typeWork, planRead, node.origin, unit);
          if (calls === undefined || mechanism.kind !== "synchronous-iterator-protocol" || mechanism.execution.kind !== "selected"
            || calls.receiver !== receiver || checked.value.subject !== node.expression.id)
            return callerDefect("a solved iterator must open the actual receiver and selected result arms", node.origin);
          iterations?.delete(position);
          plan = { role: "iterator", calls, results: mechanism.execution.resultArms, storage: fit.destination, conversion };
        }
        read.flows.add(position);
        statements[position] = { ...header(node), kind: node.kind, awaitModifier: null,
          initializer: variables.value, expression: expressionOf(node.expression), statement: statementOf(node.statement),
          tsonic: plan };
        return;
      }
      case "VariableStatement":
        if (building) {
          const variables = variableList(node.declarationList, null);
          if (variables.kind === "refused") return variables;
          if (variables.kind === "no-result") { blockStatement(frame, variables); return; }
          statements[position] = { ...header(node), kind: "VariableStatement", modifiers: declarationModifiers(node.modifiers),
            declarationList: variables.value, tsonic: null };
        } else visitPatternSources(node.declarationList);
        return;
      case "TemplateExpression": {
        const spans = node.templateSpans;
        if (!building) {
          for (let index = spans.nodes.length - 1; index >= 0; index--) {
            const span = spans.nodes[index];
            if (span === undefined) return callerDefect("a runtime template must retain its authored substitution", node.origin);
            visit(span.expression);
          }
          return;
        }
        const operation = operations[position];
        if (operation?.decision.operation.kind !== "string-interpolation" || operation.decision.operands.length !== spans.nodes.length)
          return callerDefect("a runtime template requires its selected substitution operands", node.origin);
        const admitted = admitTypePublicationStep(deps.typeWork, 3 + spans.nodes.length * 2, 4 + spans.nodes.length * 2);
        if (admitted !== null) return refuseTypeConstruction(deps.typeWork, admitted, node.origin, { query: "elaborateBody", key: body.body });
        const nodes = spans.nodes.map((span, index) => {
          const expression = expressionOf(span.expression);
          if (operation.decision.operands[index] !== values[nodePosition(span.expression.id)]?.convertedType)
            return callerDefect("a runtime template must retain its reached operand carrier", span.origin);
          return { ...header(span), kind: span.kind, expression, literal: { ...span.literal, tsonic: null }, tsonic: null };
        });
        read.operations.add(position);
        expressions[position] = { ...header(node), kind: node.kind, head: { ...node.head, tsonic: null }, templateSpans: { loc: spans.loc, nodes },
          tsonic: { ...valueOf(position, operation.decision.result, node.origin), operation: { kind: "decided", decision: operation } } };
        return;
      }
      case "ConditionalExpression": {
        if (!building) {
          demandArm(node.condition.id, node.whenTrue, "true");
          demandArm(node.condition.id, node.whenFalse, "false");
          visit(node.whenFalse);
          visit(node.whenTrue);
          visit(node.condition);
          return;
        }
        const result = selections?.get(position);
        if (typeof result !== "number") return callerDefect("a conditional expression without its actual solved result", node.origin);
        selections?.delete(position);
        const guard = values[nodePosition(node.condition.id)]?.convertedType;
        const control = guard === undefined ? null : readType(deps.types, guard);
        const booleanControl = control?.kind === "primitive" && control.primitive === "bool" || control?.kind === "literal" && control.value.kind === "boolean";
        if (!booleanControl || values[nodePosition(node.whenTrue.id)]?.convertedType !== result
          || values[nodePosition(node.whenFalse.id)]?.convertedType !== result)
          return notElaboratedYet("a conditional expression without its Boolean control and same-carrier arms", node.origin);
        expressions[position] = { ...header(node), kind: "ConditionalExpression", condition: expressionOf(node.condition),
          questionToken: { ...header(node.questionToken), kind: "QuestionToken", tsonic: null }, whenTrue: expressionOf(node.whenTrue),
          colonToken: { ...header(node.colonToken), kind: "ColonToken", tsonic: null }, whenFalse: expressionOf(node.whenFalse),
          tsonic: { ...valueOf(position, result, node.origin), selection: { kind: "conditional", control: node.condition.id,
            whenTrue: node.whenTrue.id, whenFalse: node.whenFalse.id, disposition: "dynamic" } } };
        return;
      }
      case "BinaryExpression":
        if (building) {
          expressions[position] = binary(node, position);
        } else {
          const checked = admitBinary(node, position);
          if (checked !== undefined) return checked;
          if (operations[position]?.decision.operation.kind !== "class-test") visit(node.right);
          visit(node.left);
        }
        return;
      case "AwaitExpression": {
        if (!building) { visit(node.expression); return; }
        const paid = admitTypePublicationStep(deps.typeWork, 9, 6);
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, { query: "elaborateBody", key: body.body });
        const operation = operations[position];
        const selected = operation?.decision;
        const protocol = selected?.operation;
        if (operation === undefined || selected === undefined || protocol?.kind !== "protocol" || protocol.protocol !== "await"
          || selected.operands[0] !== operandType(node.expression))
          return callerDefect("an await must evaluate its selected operand once", node.origin);
        read.operations.add(position);
        expressions[position] = { ...header(node), kind: "AwaitExpression", expression: expressionOf(node.expression),
          tsonic: { ...valueOf(position, selected.result, node.origin), protocol: { kind: "decided", decision: {
            kind: "await", asynchronous: true, value: protocol.value, completion: protocol.completion, sent: null, thrown: protocol.thrown,
            steps: [{ role: "await", operation, callee: null }] } } } };
        return;
      }
      case "YieldExpression": {
        if (node.asteriskToken !== null) return notElaboratedYet("the selected execution of a delegated iterator", node.origin);
        const operand = node.expression;
        if (!building) {
          if (operand !== null) visit(operand);
          return;
        }
        const paid = admitTypePublicationStep(deps.typeWork, 9, 4);
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, { query: "elaborateBody", key: body.body });
        const selected = operations[position]?.decision;
        const protocol = selected?.operation;
        if (protocol?.kind !== "protocol" || protocol.protocol !== "yield" || selected === undefined
          || selected.operands.length !== (operand === null ? 0 : 1)
          || operand !== null && (selected.operands[0] !== protocol.value || operandType(operand) !== protocol.value))
          return callerDefect("a direct yield requires the actual converted operand of its selected protocol", node.origin);
        read.operations.add(position);
        expressions[position] = { ...header(node), kind: "YieldExpression", asteriskToken: null,
          expression: operand === null ? null : expressionOf(operand), tsonic: { ...valueOf(position, selected.result, node.origin),
            protocol: { kind: "decided", decision: { kind: "yield", asynchronous: protocol.asynchronous, value: protocol.value,
              completion: protocol.completion, sent: protocol.sent, thrown: protocol.thrown, steps: [] } } } };
        return;
      }
      case "TypeOfExpression": case "VoidExpression": {
        if (!building) {
          visit(node.expression);
          return;
        }
        const operation = operations[position] ?? compilerDefect("open position: no operator decision at the unary expression", node.origin);
        const checked = node.tsonic.views.read;
        const operand = values[nodePosition(node.expression.id)];
        const { decision } = operation;
        if (checked.kind !== "available" || decision.execution.kind !== "pure"
          || decision.operands.length !== 1 || decision.operands[0] !== operand?.convertedType
          || (node.kind === "VoidExpression" ? decision.operation.kind !== "discard" || checked.value !== decision.result
            : decision.operation.kind !== "runtime-category"))
          return callerDefect("a typed unary expression retains its selected operation and one evaluated operand", node.origin);
        read.operations.add(position);
        expressions[position] = { ...header(node), kind: node.kind, expression: expressionOf(node.expression),
          tsonic: { ...valueOf(position, decision.result, node.origin), operation: { kind: "decided", decision: operation } } };
        return;
      }
      case "PrefixUnaryExpression": case "PostfixUnaryExpression": {
        const signed = variables[position];
        if (node.kind === "PrefixUnaryExpression" && signed?.kind === "signed-literal") {
          if (!building) visit(node.operand);
          else expressions[position] = { ...header(node), kind: node.kind, operator: node.operator, operand: expressionOf(node.operand),
            tsonic: { ...valueOf(position, signed.type, node.origin), role: "signed-literal", literal: signed.literal } };
          return;
        }
        const operator = prefixOperatorOf(node.operator);
        const update = operator === "++" || operator === "--";
        if (update) {
          const leaf = unparenthesizedExpression<CheckedPhase>(node.operand);
          const target = leaf.kind === "Identifier" ? leaf.tsonic : null;
          if (node.tsonic.role !== "update") return notElaboratedYet("the actual checked update role", node.origin);
          if ((leaf.kind === "PropertyAccessExpression" || leaf.kind === "ElementAccessExpression" && "key" in leaf.tsonic)
            && leaf.tsonic.role === "assignment-target" && leaf.tsonic.access === "read-write") {
            const storage = checkedMemberStorageOf(leaf);
            const place = leaf.tsonic.place;
            let stopped: TypePublicationStop | null = null;
            const same = storage !== null && storage.read === storage.write && place.kind === "available" && node.tsonic.target.kind === "available"
              && sameCheckedMemberTarget(leaf.expression.id, node.tsonic.target.value, place.value,
                work => (stopped ??= admitTypePublicationStep(deps.typeWork, work)) === null);
            if (stopped !== null) return refuseTypeConstruction(deps.typeWork, stopped, node.origin, { query: "elaborateBody", key: body.body });
            if (!same) return notElaboratedYet("the actual selected read-write member update target", node.origin);
          } else {
            const storage = target?.role === "assignment-target" && target.access === "read-write"
              ? readWriteRootStorageOf(target.place, target.resolution) : null;
            if (target?.role !== "assignment-target" || storage === null || readWriteRootStorageOf(node.tsonic.target, target.resolution) !== storage)
              return notElaboratedYet("the actual selected read-write root update target", node.origin);
          }
        } else if (node.tsonic.role !== "value")
          return notElaboratedYet(`the unary operator ${node.operator} of role ${node.tsonic.role}`, node.origin);
        if (building) {
          const operation = operations[position] ?? compilerDefect("open position: no operator decision at the unary expression", node.origin);
          read.operations.add(position);
          const operand = expressionOf(node.operand);
          const outcome: RuleOutcome<TypedOperation> = { kind: "decided", decision: operation };
          const selected = { operation: outcome, ...valueOf(position, operation.decision.result, node.origin) };
          if (update) {
            const target = unparenthesizedExpression<TypedPhase>(operand);
            if ((target.kind !== "Identifier" && target.kind !== "PropertyAccessExpression"
              && (target.kind !== "ElementAccessExpression" || !("selection" in target.tsonic)))
              || target.tsonic.role !== "assignment-target" || target.tsonic.access.kind !== "read-write")
              return callerDefect("a typed update retains its actual read-write target", node.origin);
            const { storage, read: operandType } = target.tsonic.access;
            if (operation.decision.result !== storage || operation.decision.operands.length !== 1 || operation.decision.operands[0] !== operandType)
              return callerDefect("a typed update retains its selected read and write endpoints", node.origin);
            expressions[position] = node.kind === "PostfixUnaryExpression"
              ? { ...header(node), kind: node.kind, operator: node.operator, operand, tsonic: { ...selected, storage } }
              : { ...header(node), kind: node.kind, operator: node.operator, operand, tsonic: { ...selected, role: "update", storage } };
          } else if (node.kind === "PrefixUnaryExpression") {
            expressions[position] = { ...header(node), kind: node.kind, operator: node.operator, operand, tsonic: { ...selected, role: "value" } };
          }
        } else visit(node.operand);
        return;
      }
      case "ElementAccessExpression":
        if (!building) {
          if (!declarationReceiver(members[position]?.member.location)) visit(node.expression);
          visit(node.argumentExpression);
          return;
        }
        if (node.questionDotToken !== null)
          return callerDefect("an element access retains its actual nonoptional occurrence", node.origin);
        if ("key" in node.tsonic) {
          const result = memberPayload(node, position);
          if (result.kind === "refused") return result;
          const receiver = declarationReceiver(members[position]?.member.location)
            ? declarationNameExpression(node.expression) : expressionOf(node.expression);
          expressions[position] = { ...header(node), kind: node.kind, expression: receiver, questionDotToken: null,
            argumentExpression: expressionOf(node.argumentExpression), tsonic: result.value };
          return;
        }
        {
          const index = indexes[position] ?? compilerDefect("an element access has no actual selected index decision", node.origin);
          let tsonic: TypedIndex;
          if (node.tsonic.role === "assignment-target") {
            const storage = checkedMemberStorageOf(node);
            if (storage === null || index.write === null || index.read !== (storage.read === null ? null : index.write)
              || variables[position]?.type !== index.write)
              return callerDefect("an index target requires its actual selected storage", node.origin);
            read.variables.add(position);
            const access: TargetAccess = index.read === null ? { kind: "write", storage: index.write }
              : { kind: "read-write", storage: index.write, read: index.read, narrowing: null, evidenceIndex: null };
            tsonic = { role: "assignment-target", index, access };
          } else {
            if (index.read === null || index.write !== null) return callerDefect("an index read requires its selected read alone", node.origin);
            tsonic = { role: "value", index, ...valueOf(position, index.read, node.origin) };
          }
          read.indexes.add(position);
          expressions[position] = { ...header(node), kind: "ElementAccessExpression", expression: expressionOf(node.expression),
            questionDotToken: null, argumentExpression: expressionOf(node.argumentExpression), tsonic };
          return;
        }
      case "PropertyAccessExpression":
        if (node.tsonic.role === "array-extent" || node.tsonic.role === "string-extent") {
          if (!building) { visit(node.expression); return; }
          const operation = operations[position] ?? compilerDefect("a native extent has no selected operation", node.origin);
          const extent = operation.decision.operation;
          const name = node.name;
          if (extent.kind !== node.tsonic.role
            || extent.declaration.owner !== node.tsonic.selectedMember.owner || extent.declaration.node !== node.tsonic.selectedMember.node
            || name.kind !== "Identifier" || name.tsonic.role !== "property-name" || name.tsonic.key.kind !== "available")
            return callerDefect("a native extent must retain its actual checked declaration and selector", node.origin);
          let receiverCheck: NarrowedRefinement | undefined;
          const source = operandType(node.expression);
          const present = operation.decision.operands[0];
          if (present === undefined) return callerDefect("a native extent requires its selected receiver", node.origin);
          if (source !== present && node.questionDotToken === null) {
            const selected = refinementOf(node, source, present, null);
            if (selected.kind === "refused") return selected;
            if (selected.value.kind !== "decided" || selected.value.decision.kind !== "narrowed")
              return callerDefect("a native extent requires its actual present receiver", node.origin);
            receiverCheck = selected.value.decision;
          }
          read.operations.add(position);
          const type = node.flags.includes("OptionalChain") ? variables[position]?.type : operation.decision.result;
          if (type === undefined) return callerDefect("a chained extent needs its actual solved result", node.origin);
          expressions[position] = { ...header(node), kind: node.kind, expression: expressionOf(node.expression),
            questionDotToken: node.questionDotToken === null ? null
              : { ...header(node.questionDotToken), kind: "QuestionDotToken", tsonic: null },
            name: { ...header(name), kind: "Identifier", text: name.text, tsonic: { role: "property-name", key: name.tsonic.key.value } },
            tsonic: { ...valueOf(position, type, node.origin), role: node.tsonic.role,
              operation: { kind: "decided", decision: operation }, ...(receiverCheck && { receiverCheck }) } };
          return;
        }
        if (node.tsonic.role === "number-constant") {
          if (!building) return;
          const checked = node.tsonic;
          const type = checked.value.views.read;
          const name = node.name;
          if (node.questionDotToken !== null || node.expression.kind !== "Identifier" || type.kind !== "available"
            || name.kind !== "Identifier" || name.tsonic.role !== "property-name" || name.tsonic.key.kind !== "available"
            || name.tsonic.key.value.kind !== "text" || name.tsonic.key.value.value !== checked.constant)
            return callerDefect("a numeric constant retains its checked receiver, selector and read type", node.origin);
          expressions[position] = { ...header(node), kind: node.kind, questionDotToken: null,
            expression: declarationNameExpression(node.expression),
            name: { ...header(name), kind: name.kind, text: name.text, tsonic: { role: "property-name", key: name.tsonic.key.value } },
            tsonic: { role: "number-constant", constant: checked.constant, ...valueOf(position, type.value, node.origin) } };
          return;
        }
        if (node.tsonic.role === "enum-member") {
          if (!building) return;
          const qualifier = node.expression;
          const selectedName = node.name;
          if (node.questionDotToken !== null || qualifier.kind !== "Identifier" || qualifier.tsonic.role !== "enum-qualifier"
            || selectedName.kind !== "Identifier" || selectedName.tsonic.role !== "property-name" || selectedName.tsonic.key.kind !== "available")
            return callerDefect("a qualified enum read retains its actual selector and declaration qualifier", node.origin);
          const { nominal, resolution } = qualifier.tsonic;
          const binding = resolution.kind === "binding" ? resolveModuleBinding(deps, resolution.occurrence, "value") : null;
          const target = binding === null ? resolution : binding.target.kind === "available" ? binding.target.value : null;
          const item = deps.itemOf(node.tsonic.selectedMember.owner);
          const part = item.kind !== "EnumMember" || item.tsonic.parent === null ? null : deps.itemOf(item.tsonic.parent);
          if (part?.kind !== "EnumDeclaration" || part.tsonic.nominal !== nominal || target?.kind !== "declarations"
            || !target.definitions.some(definition => {
              const resolved = deps.itemOf(definition);
              return resolved.kind === "EnumDeclaration" && resolved.tsonic.nominal === nominal;
            }))
            return callerDefect("a qualified enum read retains its actual owning declaration group", node.origin);
          const member = enumConstant(node, node.tsonic.selectedMember, binding?.aliases ?? []);
          expressions[position] = { ...header(node), kind: node.kind, questionDotToken: null,
            expression: { ...header(qualifier), kind: qualifier.kind, text: qualifier.text, tsonic: { role: "enum-qualifier", nominal } },
            name: { ...header(selectedName), kind: selectedName.kind, text: selectedName.text,
              tsonic: { role: "property-name", key: selectedName.tsonic.key.value } },
            tsonic: { role: "enum-member", resolution: member.resolution, ...valueOf(position, member.storage, node.origin) } };
          return;
        }
        if (building) {
          if (node.name.tsonic.role !== "property-name")
            return callerDefect("a property access retains its actual checked name", node.origin);
          const result = memberPayload(node, position);
          if (result.kind === "refused") return result;
          const { member } = members[position] ?? compilerDefect("a property access has no actual selected member decision", node.origin);
          const receiver = declarationReceiver(member.location)
            ? declarationNameExpression(node.expression) : expressionOf(node.expression);
          expressions[position] = { ...header(node), kind: "PropertyAccessExpression", expression: receiver,
            questionDotToken: node.questionDotToken === null ? null
              : { ...header(node.questionDotToken), kind: "QuestionDotToken", tsonic: null },
            name: { ...header(node.name), kind: node.name.kind, text: node.name.text,
              tsonic: { role: "property-name", key: member.key } }, tsonic: result.value };
        } else {
          if (!declarationReceiver(members[position]?.member.location)) visit(node.expression);
        }
        return;
      case "NewExpression":
      case "CallExpression": {
        const nativeDefault = operations[position];
        if (node.kind === "CallExpression" && nativeDefault?.decision.operation.kind === "native-default") {
          if (!building) return;
          const paid = admitTypePublicationStep(deps.typeWork, 1, 3);
          if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, executionUnit);
          const type = buildTypeArguments(node.typeArguments);
          if (type.kind === "refused") return type;
          if (node.arguments.nodes.length !== 0 || node.questionDotToken !== null || type.value?.nodes.length !== 1)
            return callerDefect("a native default requires its actual type operand and no runtime argument", node.origin);
          read.operations.add(position);
          expressions[position] = { ...header(node), kind: "CallExpression", expression: declarationNameExpression(node.expression),
            questionDotToken: null, typeArguments: type.value, arguments: { loc: node.arguments.loc, nodes: [] },
            tsonic: { ...valueOf(position, nativeDefault.decision.result, node.origin), nativeDefault } };
          return;
        }
        const placement = checkedArgumentPlacementOf(node);
        if (node.kind === "CallExpression" && placement !== null) {
          const paid = admitTypePublicationStep(deps.typeWork, 1, building ? 3 : 0);
          if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, executionUnit);
          const operand = checkedArgumentOperandOf(node, placement, instance.body);
          if (operand === null) return callerDefect("an argument placement retains its actual checked operand", node.origin);
          if (!building) { visit(operand); return; }
          const types = buildTypeArguments(node.typeArguments);
          if (types.kind === "refused") return types;
          expressions[position] = { ...header(node), kind: "CallExpression", expression: declarationNameExpression(node.expression),
            questionDotToken: null, typeArguments: types.value, arguments: { loc: node.arguments.loc, nodes: [expressionOf(operand)] },
            tsonic: { ...valueOf(position, operandType(operand), node.origin), argumentPlacement: placement.mode } };
          return;
        }
        if (node.kind === "CallExpression" && node.tsonic.application.kind === "available"
          && node.tsonic.application.value.kind === "call" && node.tsonic.application.value.stringSearch !== null) {
          if (!building) { visitCall(node); return; }
          const checked = node.tsonic.application.value;
          const declaration = checked.stringSearch;
          const operation = operations[position];
          const identity = operation?.decision.operation;
          const access = unparenthesizedExpression<CheckedPhase>(node.expression);
          if (declaration === null || operation === undefined || identity?.kind !== "string-search"
            || identity.declaration.owner !== declaration.owner || identity.declaration.node !== declaration.node
            || access.kind !== "PropertyAccessExpression" || access.expression.id !== checked.receiver
            || operation.decision.operands.length !== 1 + node.arguments.nodes.length || node.questionDotToken !== null)
            return callerDefect("a typed string search must retain its own checked method and operands", node.origin);
          const paid = admitTypePublicationStep(deps.typeWork, 2, 3);
          if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, executionUnit);
          const source = operandType(access.expression);
          const present = operation.decision.operands[0];
          if (present === undefined) return callerDefect("a string search requires its selected receiver", node.origin);
          let receiverCheck: NarrowedRefinement | undefined;
          if (source !== present) {
            const selected = refinementOf(node, source, present, null);
            if (selected.kind === "refused") return selected;
            if (selected.value.kind !== "decided" || selected.value.decision.kind !== "narrowed")
              return callerDefect("a string search requires its actual present receiver", node.origin);
            receiverCheck = selected.value.decision;
          }
          read.operations.add(position);
          expressions[position] = { ...header(node), kind: "CallExpression", expression: expressionOf(node.expression),
            questionDotToken: null, typeArguments: null, arguments: buildArguments(node, node.arguments, undefined, false),
            tsonic: { ...valueOf(position, operation.decision.result, node.origin), stringSearch: operation,
              ...(receiverCheck === undefined ? {} : { receiverCheck }) } };
          return;
        }
        if (!building && node.kind === "CallExpression" && instance.bindings.kind === "instantiated") {
          const selected = applications[position];
          if (selected?.kind === "deferred" && selected.deferred.invocation.rule === "overload-result") {
            const paid = admitTypePublicationStep(deps.typeWork, 1, 2);
            if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, executionUnit);
            const { input: request } = selected.deferred.invocation;
            const promised = selected.deferred.result;
            let waiting = true;
            return { kind: "result-demand", caller: instance, request, promised, resume: answer => {
              if (!waiting) return compilerDefect("an overload result may resume only its actual current caller", node.origin);
              waiting = false;
              if (answer.kind === "refused") return finishElaboration(instance, answer);
              const received = admitTypePublicationStep(deps.typeWork, 2, 2);
              if (received !== null) return finishElaboration(instance, refuseTypeConstruction(deps.typeWork, received, node.origin, executionUnit));
              const confirmed = answer.value;
              if (confirmed.result !== promised || confirmed.evidence.physical !== request.selection.completion.completion ||
                confirmed.evidence.returned.body !== request.selection.api.body)
                return compilerDefect("a completed overload result must answer the actual pending result", node.origin);
              applications[position] = { kind: "decided", decision: { ...request.selection, result: promised }, forwarding: confirmed.evidence };
              visitCall(node);
              return finishElaboration(instance, drive());
            } };
          }
        }
        if (node.kind === "NewExpression" || node.expression.kind === "SuperKeyword") {
          const decision = constructions?.get(position);
          if (decision === undefined) {
            const selected = applications[position];
            if (node.kind !== "NewExpression" || selected?.kind !== "decided" || selected.forwarding !== undefined
              || selected.decision.api.role !== "api-signature" || selected.decision.api.body !== null
              || deps.signatureOf(selected.decision.completion.signature).kind !== "construct")
              return callerDefect("a construction expression has no solved construction", node.origin);
            if (building) {
              const paid = admitTypePublicationStep(deps.typeWork, 1, 4);
              if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, executionUnit);
              const applied = elaborateSelectedCall(deps, selected.decision, instance.bindings,
                { target: { kind: "ordinary", qualifier: null }, argumentAt: at => argumentAt(node, at) }, node.origin, executionUnit);
              if (applied.kind === "refused") return applied;
              const typeArguments = buildTypeArguments(node.typeArguments);
              if (typeArguments.kind === "refused") return typeArguments;
              read.applications.add(position);
              expressions[position] = { ...header(node), kind: "NewExpression", expression: expressionOf(node.expression),
                typeArguments: typeArguments.value,
                arguments: node.arguments === null ? null : buildArguments(node, node.arguments, selected.decision.parameters.at(-1), false),
                tsonic: { ...valueOf(position, selected.decision.result, node.origin), operation: null,
                  application: { kind: "decided", decision: applied.value } } };
              return;
            }
          } else if (building) return buildConstruction(node, position, decision);
          const arguments_ = node.arguments;
          if (arguments_ !== null) for (let at = arguments_.nodes.length - 1; at >= 0; at -= 1) {
            const argument = requirePresent(arguments_.nodes[at], failure("caller defect", "a construction argument list contains a hole", node.origin));
            visit(argument.kind === "SpreadElement" ? argument.expression : argument);
          }
          if (node.kind === "NewExpression") visit(node.expression, enclosingLoop, enclosingBreak, node.id);
          return;
        }
        if (building) {
          const application = applications[position] ?? compilerDefect("a call has no solved selected application", node.origin);
          if (node.questionDotToken !== null)
            return notElaboratedYet("the selected argument and receiver transport of this call", node.origin);
          const result = application.kind === "decided" ? application.decision.result : application.deferred.result;
          let selected: RuleOutcome<TirApplication>;
          if (application.kind === "deferred") {
            if (instance.bindings.kind === "instantiated" && application.deferred.invocation.rule === "overload-result")
              return notElaboratedYet("the independently settled result of this selected overload", node.origin);
            selected = application;
          }
          else {
            const qualifier = classQualifiers?.get(position) ?? null;
            const receiverCall = receiverCalls?.get(position);
            const checked = node.tsonic.application;
            const operand = checked.kind === "available" && checked.value.kind === "call" ? checked.value.valueOperand : null;
            if (operand !== null && (qualifier !== null || receiverCall !== undefined || operand !== node.expression.id))
              return callerDefect("an indirect call must evaluate its own callee without a method receiver", node.origin);
            let presence: NarrowedRefinement | undefined;
            if (operand !== null) {
              const storage = operandType(node.expression);
              const type = deps.typeOf(storage);
              if (type.kind === "optional") {
                const selected = refinementOf(node, storage, type.value, null);
                if (selected.kind === "refused") return selected;
                if (selected.value.kind !== "decided" || selected.value.decision.kind !== "narrowed")
                  return callerDefect("an optional invocation requires the selected present callable", node.origin);
                presence = selected.value.decision;
              }
            }
            const forwarding = application.forwarding;
            if (forwarding !== undefined && (receiverCall !== undefined || qualifier !== null || operand !== null))
              return callerDefect("the selected forwarding result requires its actual direct ordinary invocation", node.origin);
            const applied = elaborateSelectedCall(deps, application.decision, instance.bindings,
              { target: receiverCall ?? (operand === null ? { kind: "ordinary", qualifier, ...(forwarding === undefined ? {} : { forwarding }) }
                : { kind: "indirect", operand, ...(presence === undefined ? {} : { presence }) }),
                argumentAt: at => argumentAt(node, at) }, node.origin, executionUnit);
            if (applied.kind === "refused") return applied;
            selected = { kind: "decided", decision: applied.value };
          }
          const layout = checkedLayoutRoleOf(node);
          const construction = checkedLayoutConstructionOf(node);
          const operation = operations[position];
          if (operation !== undefined) {
            if (layout !== null || construction !== null || application.kind !== "decided")
              return callerDefect("a native call operation must have its actual runtime application", node.origin);
            read.operations.add(position);
          }
          let arguments_: TirCallArguments;
          if (layout === "field-offset") {
            const operand = node.arguments.nodes[0];
            const selector = node.arguments.nodes[1];
            if (node.arguments.nodes.length !== 2 || operand === undefined || selector?.kind !== "ArrowFunction"
              || !("role" in selector.tsonic) || selector.tsonic.call.body !== body.body || selector.tsonic.call.node !== node.id)
              return callerDefect("a field offset requires its actual selected layout operand and checked selector", node.origin);
            arguments_ = { kind: "field-offset-quote", loc: node.arguments.loc, layout: expressionOf(operand), selector };
          } else if (construction === null) {
            const rest = selected.kind === "decided" ? selected.decision.callee.decision.parameters.at(-1) : undefined;
            arguments_ = buildArguments(node, node.arguments, rest, selected.kind === "deferred");
          } else {
            const descriptor = node.arguments.nodes[0];
            if (node.arguments.nodes.length !== 1 || descriptor?.kind !== "ObjectLiteralExpression" ||
              descriptor.tsonic.role !== "layout-quote" || descriptor.tsonic.call.body !== body.body || descriptor.tsonic.call.node !== node.id)
              return callerDefect("a layout construction requires its actual checked descriptor quotation", node.origin);
            const geometry = checkedLayoutGeometryOperands(construction);
            if (geometry.length !== (construction.kind === "field" ? 2 : construction.kind === "array" ? 4 : 3))
              return callerDefect("a layout construction requires its full checked geometry operand inventory", node.origin);
            const operands: TirLayoutOperand[] = [];
            for (const reference of geometry) {
              if (reference.kind !== "body")
                return callerDefect("a checked layout operand must retain its actual qualified source", node.origin);
              const root = children.get(reference.value.body)?.root;
              if (root === undefined || root.id !== reference.value.node || root.kind === "Block" || root.kind === "SourceFile")
                return callerDefect("a checked layout operand must borrow its own ready expression body", node.origin);
              operands.push({ source: reference.value, root });
            }
            arguments_ = { kind: "layout-quote", loc: node.arguments.loc, descriptor, operands };
          }
          read.applications.add(position);
          const typeArguments = buildTypeArguments(node.typeArguments);
          if (typeArguments.kind === "refused") return typeArguments;
          const designator = checkedNamespaceCallDesignatorOf(node);
          let expression: Expression<TypedPhase>;
          if (designator !== null) {
            const paid = admitTypePublicationStep(deps.typeWork, 4, 6);
            if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, designator.origin, executionUnit);
            const qualifier = designator.expression;
            const name = designator.name;
            const captured = node.tsonic.application;
            const offers = captured.kind === "available" && captured.value.kind === "call" ? captured.value.authoredOffers : null;
            const decision = selected.kind === "decided" ? selected.decision : null;
            if (qualifier.kind !== "Identifier" || qualifier.tsonic.role !== "value" || qualifier.tsonic.resolution.kind !== "binding"
              || name.kind !== "Identifier" || name.tsonic.role !== "property-name" || name.tsonic.key.kind !== "available"
              || offers === null || decision !== null && ("kind" in decision || decision.receiver !== null))
              return callerDefect("a namespace call designates its actual checked export without a receiver", designator.origin);
            const declaration = decision?.callee.decision.advertised.declaration ?? offers.declarations[offers.selected]?.declaration;
            if (declaration === undefined || designator.tsonic.role !== "value" || designator.tsonic.origins.kind !== "available")
              return callerDefect("a namespace call retains its actual selected export declaration", designator.origin);
            let found = false;
            const origins = designator.tsonic.origins.value;
            for (let index = 0; index < origins.length; index += 1) {
              const row = admitTypePublicationStep(deps.typeWork);
              if (row !== null) return refuseTypeConstruction(deps.typeWork, row, designator.origin, executionUnit);
              const origin = requirePresent(origins[index], failure("caller defect", "a checked export origin group contains a hole", designator.origin));
              if (origin.kind !== "declared") continue;
              const identity = admitTypePublicationStep(deps.typeWork, origin.declaration.length + declaration.length);
              if (identity !== null) return refuseTypeConstruction(deps.typeWork, identity, designator.origin, executionUnit);
              if (origin.declaration === declaration) { found = true; break; }
            }
            if (!found) return callerDefect("a namespace callee differs from its selected export declaration", designator.origin);
            expression = { ...header(designator), kind: "PropertyAccessExpression", questionDotToken: null,
              expression: { ...header(qualifier), kind: "Identifier", text: qualifier.text,
                tsonic: { role: "binding-name", binding: qualifier.tsonic.resolution.occurrence } },
              name: { ...header(name), kind: "Identifier", text: name.text, tsonic: { role: "property-name", key: name.tsonic.key.value } },
              tsonic: { role: "namespace-call-designator", declaration } };
          } else expression = expressionOf(node.expression);
          expressions[position] = { ...header(node), kind: "CallExpression", expression,
            arguments: arguments_, typeArguments: typeArguments.value, questionDotToken: null,
            tsonic: layout === null ? { ...valueOf(position, result, node.origin),
              operation: operation === undefined ? null : { kind: "decided", decision: operation }, application: selected }
              : { ...valueOf(position, result, node.origin), layout, application: selected } };
        } else visitCall(node);
        return;
      }
      case "ParenthesizedExpression":
        if (building) {
          const expression = expressionOf(node.expression);
          const type = expression.kind === "Identifier" && expression.tsonic.role === "assignment-target"
            ? expression.tsonic.access.storage : operandType(node.expression);
          expressions[position] = { ...header(node), kind: "ParenthesizedExpression", expression, tsonic: valueOf(position, type, node.origin) };
        } else {
          visit(node.expression, enclosingLoop, enclosingBreak, frame.calleeOf);
        }
        return;
      case "NonNullExpression":
        if (building) {
          if (node.tsonic.views.read.kind !== "available")
            return notElaboratedYet("a non-null assertion without its actual checked result", node.origin);
          expressions[position] = { ...header(node), kind: node.kind, expression: expressionOf(node.expression),
            tsonic: valueOf(position, operandType(node.expression), node.origin) };
        } else visit(node.expression, enclosingLoop, enclosingBreak, frame.calleeOf);
        return;
      case "AsExpression": case "TypeAssertionExpression": case "SatisfiesExpression": {
        if (!building) {
          visit(node.expression);
          return;
        }
        const type = declarationType(deps, node.type);
        if (type.kind === "refused") return type;
        const result = node.tsonic.views.read;
        const target = node.type.tsonic.type;
        const operand = values[nodePosition(node.expression.id)];
        if (target.kind !== "available" || result.kind !== "available" || target.value !== result.value || operand === undefined)
          return notElaboratedYet("an assertion without the same selected operand, target and result type", node.origin);
        let selected = result.value;
        if (operand.convertedType !== selected && node.kind !== "SatisfiesExpression") {
          const unit = { query: "elaborateBody", key: body.body };
          const reached = admitTypePublicationStep(deps.typeWork);
          if (reached !== null) return refuseTypeConstruction(deps.typeWork, reached, node.origin, unit);
          const destination = readType(deps.types, selected);
          if (isNominalInstance(destination)) selected = operand.convertedType;
          else if (destination.kind === "primitive" && (isNativeIntegerPrimitive(destination.primitive) || isNativeBinaryFloatPrimitive(destination.primitive))) {
            const paid = admitTypePublicationStep(deps.typeWork);
            if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, unit);
            const source = readType(deps.types, operand.convertedType);
            if (source.kind === "primitive" && (isNativeIntegerPrimitive(source.primitive) || isNativeBinaryFloatPrimitive(source.primitive)))
              selected = operand.convertedType;
          } else if (destination.kind === "tuple") {
            const contextual = checkedContextualTupleAssertionOf(node, type => readType(deps.types, type).kind === "tuple",
              () => admitTypePublicationStep(deps.typeWork));
            if (contextual.kind === "resource-stop") return refuseTypeConstruction(deps.typeWork, contextual.stop, node.origin, unit);
            if (contextual.value?.product === operand.convertedType) selected = operand.convertedType;
          }
        }
        if (operand.convertedType !== selected)
          return notElaboratedYet("an assertion without the same selected operand, target and result type", node.origin);
        expressions[position] = { ...header(node), kind: node.kind, expression: expressionOf(node.expression),
          type: type.value ?? compilerDefect("an assertion has no typed annotation", node.origin),
          tsonic: valueOf(position, selected, node.origin) };
        return;
      }
      case "Identifier":
        if (classQualifierTypes?.has(position) === true) {
          if (building) {
            const type = variables[position]?.type;
            if ((type !== undefined && type !== classQualifierTypes.get(position)) || flows[position] !== undefined)
              return callerDefect("a class name used only as a qualifier cannot carry a value conversion", node.origin);
            read.variables.add(position);
            expressions[position] = declarationNameExpression(node);
          }
          return;
        }
        if (building) expressions[position] = identifier(node, position);
        else return admitName(node, position, frame.calleeOf ?? null);
        return;
      case "ObjectLiteralExpression": {
        const construction = operations[position];
        if (node.tsonic.role !== "value" || construction?.decision.operation.kind !== "object-construction")
          return notElaboratedYet("an object literal without its actual selected allocation", node.origin);
        const properties = node.properties.nodes;
        if (!building) {
          for (let index = properties.length - 1; index >= 0; index--) {
            const field = properties[index];
            if (field?.kind === "MethodDeclaration") continue;
            if (field?.kind === "SpreadAssignment") { visit(field.expression); continue; }
            if (field?.kind === "ShorthandPropertyAssignment" && field.name.kind === "Identifier") { visit(field.name); continue; }
            if (field?.kind !== "PropertyAssignment") return notElaboratedYet("an object member without a selected initializer", node.origin);
            visit(field.initializer);
          }
          return;
        }
        const retained = admitTypePublicationStep(deps.typeWork, 2 + properties.length * 3, 3 + properties.length * 2);
        if (retained !== null) return refuseTypeConstruction(deps.typeWork, retained, node.origin, executionUnit);
        const fields: Extract<Expression<TypedPhase>, { readonly kind: "ObjectLiteralExpression" }>["properties"]["nodes"][number][] = [];
        let fieldIndex = 0;
        for (const field of properties) {
          if (field.kind === "MethodDeclaration") {
            if (field.name.kind === "ComputedPropertyName" || field.tsonic.body === null)
              return notElaboratedYet("a literal method without its selected body and static name", field.origin);
            const child = childStates.get(field.tsonic.body);
            if (child !== undefined && "kind" in child) {
              if (child.kind !== "no-result") return callerDefect("a literal method requires a demanded body", field.origin);
              blockStatement(frame, { ...child, instance, diagnostics: [] });
              return;
            }
            const receiver = child?.receiver;
            if (child === undefined || receiver?.role !== "object-method" || receiver.literal.body !== body.body
              || receiver.literal.node !== node.id || receiver.storage !== construction.decision.result)
              return callerDefect("a literal method retains the selected allocating occurrence and storage", field.origin);
            const result = readyMemberCallable(deps, field, child, typedPropertyName(field.name));
            if (result.kind === "refused") return result;
            if (result.value.kind !== "MethodDeclaration") return callerDefect("a literal method retains its actual typed role", field.origin);
            fields.push(result.value);
            continue;
          }
          const index = fieldIndex++;
          if (field.kind === "SpreadAssignment") {
            if (operandType(field.expression) !== construction.decision.operands[index])
              return callerDefect("a spread must evaluate its selected source object", field.origin);
            fields.push({ ...header(field), kind: field.kind, expression: expressionOf(field.expression), tsonic: null });
            continue;
          }
          if ((field.kind !== "PropertyAssignment" && field.kind !== "ShorthandPropertyAssignment") || field.modifiers !== null || field.type !== null || field.postfixToken !== null)
            return notElaboratedYet("an object field other than an initialized data property", field.origin);
          if (field.kind === "ShorthandPropertyAssignment") {
            const name = expressionOf(field.name);
            if (name.kind !== "Identifier" || field.equalsToken !== null || field.objectAssignmentInitializer !== null
              || operandType(field.name) !== construction.decision.operands[index])
              return callerDefect("a shorthand initializer requires its selected identifier value", field.origin);
            fields.push({ ...header(field), kind: field.kind, name, modifiers: null, type: null, postfixToken: null,
              equalsToken: null, objectAssignmentInitializer: null, tsonic: null });
            continue;
          }
          const name = field.name;
          if ((name.kind !== "Identifier" && name.kind !== "StringLiteral" && name.kind !== "NumericLiteral")
            || name.tsonic.role !== "property-name" || name.tsonic.key.kind !== "available")
            return notElaboratedYet("an object initializer without its checked static key", name.origin);
          if (operandType(field.initializer) !== construction.decision.operands[index])
            return callerDefect("an object initializer must use its selected storage", field.origin);
          const tsonic: { readonly role: "property-name"; readonly key: MemberKey } = { role: "property-name", key: name.tsonic.key.value };
          const propertyName: PropertyName<TypedPhase> = name.kind === "Identifier"
            ? { ...header(name), kind: name.kind, text: name.text, tsonic }
            : { ...header(name), kind: name.kind, text: name.text, tokenFlags: name.tokenFlags, tsonic };
          fields.push({ ...header(field), kind: field.kind, name: propertyName, modifiers: null, type: null, postfixToken: null,
            initializer: expressionOf(field.initializer), tsonic: null });
        }
        read.operations.add(position);
        expressions[position] = { ...header(node), kind: node.kind, multiLine: node.multiLine,
          properties: { loc: node.properties.loc, nodes: fields }, tsonic: { role: "value",
            construction: { kind: "decided", decision: construction }, ...valueOf(position, construction.decision.result, node.origin) } };
        return;
      }
      case "ArrayLiteralExpression": {
        if (!building) {
          for (const part of node.elements.nodes) visit(part.kind === "SpreadElement" ? part.expression : part);
          return;
        }
        const construction = operations[position];
        if (node.tsonic.role !== "value" || construction === undefined
          || construction.decision.operation.kind !== "array-construction" && construction.decision.operation.kind !== "exact-array-construction")
          return notElaboratedYet("an array literal without its actual constructor decision and authored parts", node.origin);
        const elements = node.elements.nodes.map((part, index) => {
          const operand = part.kind === "SpreadElement" ? part.expression : part;
          const value = values[nodePosition(operand.id)];
          if (value === undefined || value.convertedType !== construction.decision.operands[index])
            return callerDefect("an array operand must use its selected type", part.origin);
          if (part.kind === "SpreadElement") {
            if (construction.decision.operation.kind !== "exact-array-construction") return callerDefect("a native range requires its exact plan", part.origin);
            return { ...header(part), kind: "SpreadElement", expression: expressionOf(operand), tsonic: { role: "native-array-range" } } satisfies Expression<TypedPhase>;
          }
          return expressionOf(part);
        });
        read.operations.add(position);
        expressions[position] = { ...header(node), kind: node.kind, multiLine: node.multiLine,
          elements: { loc: node.elements.loc, nodes: elements },
          tsonic: { role: "value", construction: { kind: "decided", decision: construction },
            ...valueOf(position, construction.decision.result, node.origin) } };
        return;
      }
      case "SuperKeyword": {
        if (!building) return;
        const paid = admitTypePublicationStep(deps.typeWork, 3, 1);
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, executionUnit);
        const location = node.parent === null ? null : members[nodePosition(node.parent)]?.member.location;
        const target = location?.kind === "method" ? receiverCalls?.get(nodePosition(location.call.node)) : null;
        if (target?.kind !== "lexical-base" || target.node !== node.id || classReceiver === undefined)
          return notElaboratedYet("super outside its selected base call", node.origin);
        expressions[position] = { ...header(node), kind: "SuperKeyword", tsonic: { role: "super",
          ...valueOf(position, classReceiver.storage, node.origin), owner: classReceiver.declaration.owner, base: target.carrier } };
        return;
      }
      case "ThisKeyword": {
        if (!building) return;
        const unit = { query: "elaborateBody", key: body.body };
        const paid = admitTypePublicationStep(deps.typeWork, 1, 2);
        if (paid !== null) return refuseTypeConstruction(deps.typeWork, paid, node.origin, unit);
        const read = node.tsonic.role === "value" ? node.tsonic.value.views.read : null;
        if (read?.kind !== "available") return callerDefect("a receiver occurrence requires its actual checked type", node.origin);
        if (literalReceiver !== undefined) {
          const view = literalReceiverView(deps, literalReceiver.storage, read.value);
          if (typeof view !== "boolean") return refuseTypeConstruction(deps.typeWork, view, node.origin, unit);
          if (!view) {
            const keep = admitTypePublicationStep(deps.typeWork, 1, 9);
            if (keep !== null) return refuseTypeConstruction(deps.typeWork, keep, node.origin, unit);
            const code = hostDiagnosticCode("TSONIC_INCOMPATIBLE_NATIVE_FLOW");
            return { kind: "refused", diagnostics: [{
              code: { kind: "host", name: code, rendered: code }, severity: "error", site: { kind: "source", origin: node.origin },
              source: "elaborate", evidence: [], message: "The checked receiver requires an interface not supplied by the constructed object.",
              arguments: [], related: [], fix: null,
            }] };
          }
          expressions[position] = { ...header(node), kind: "ThisKeyword",
            tsonic: { role: "receiver", owner: body.owner, ...valueOf(position, read.value, node.origin) } };
          return;
        }
        const selected = readType(deps.types, read.value);
        if (selected.kind !== "self") return notElaboratedYet("a receiver outside a polymorphic instance scope", node.origin);
        const owner = admitTypePublicationStep(deps.typeWork, scope.selfOwners.length);
        if (owner !== null) return refuseTypeConstruction(deps.typeWork, owner, node.origin, unit);
        if (!scope.selfOwners.includes(selected.owner))
          return callerDefect("a receiver must belong to the actual lexical instance scope", node.origin);
        expressions[position] = { ...header(node), kind: "ThisKeyword",
          tsonic: { role: "receiver", owner: selected.owner, ...valueOf(position, read.value, node.origin) } };
        return;
      }
      case "TrueKeyword": case "FalseKeyword": case "NumericLiteral": case "BigIntLiteral": case "StringLiteral":
      case "NoSubstitutionTemplateLiteral": case "NullKeyword": {
        if (node.tsonic.role !== "value" || node.tsonic.value.views.read.kind !== "available")
          return callerDefect("a literal has no actual checked value type", node.origin);
        if (building) {
          const variable = variables[position];
          if (variable?.kind === "literal-decision") return callerDefect("a literal decision has no actual declared variable", node.origin);
          if (variable?.kind === "contextual-literal") {
            const target = variable.target === null ? undefined : nodes[variable.target];
            const storage = variable.target === null ? null : target?.kind === "Identifier" ? names[variable.target]?.storage
              : target?.kind === "ElementAccessExpression" ? "key" in target.tsonic ? members[variable.target]?.member.write : indexes[variable.target]?.write
              : target?.kind === "PropertyAccessExpression" ? members[variable.target]?.member.write : null;
            if (storage !== variable.type)
              return callerDefect("a contextual literal must use its actual qualified assignment destination", node.origin);
          }
          const value = valueOf(position, variable?.kind === "literal" || variable?.kind === "contextual-literal"
            ? variable.type : node.tsonic.value.views.read.value, node.origin);
          if (node.kind === "NumericLiteral") {
            if (node.tsonic.literal.kind !== "number" || node.tsonic.literal.token !== node.text)
              return callerDefect("a numeric occurrence has no actual captured exact token and value", node.origin);
            expressions[position] = { ...header(node), kind: "NumericLiteral", text: node.text, tokenFlags: node.tokenFlags,
              tsonic: { role: "value", value: node.tsonic.literal.value, ...value } };
          } else if (node.kind === "BigIntLiteral") {
            if (node.tsonic.literal.kind !== "bigint" || node.tsonic.literal.token !== node.text)
              return callerDefect("a bigint occurrence has no actual captured exact token and value", node.origin);
            expressions[position] = { ...header(node), kind: "BigIntLiteral", text: node.text, tokenFlags: node.tokenFlags,
              tsonic: { role: "value", value: node.tsonic.literal.value, ...value } };
          } else if (node.kind === "StringLiteral" || node.kind === "NoSubstitutionTemplateLiteral") {
            if (node.tsonic.literal.kind !== "string")
              return callerDefect("a string occurrence has no actual captured string value", node.origin);
            const tsonic: TypedPhase["StringLiteral"] = { role: "value", value: node.tsonic.literal.value, ...value };
            const spelling = { ...header(node), text: node.text, tokenFlags: node.tokenFlags, tsonic };
            expressions[position] = node.kind === "StringLiteral" ? { ...spelling, kind: node.kind }
              : { ...spelling, kind: node.kind, rawText: node.rawText, templateFlags: node.templateFlags };
          } else expressions[position] = { ...header(node), kind: node.kind, tsonic: { role: "value", ...value } };
        }
        return;
      }
      default:
        notElaboratedYet(`a ${node.kind}`, node.origin);
    }
  };
  visiting = root.id;
  if (moduleStatements !== null) {
    for (let index = moduleStatements.length - 1; index >= 0; index -= 1) {
      const statement = moduleStatements[index];
      if (statement === undefined) continue;
      if (isInlineModuleStatement(statement)) visit(statement);
      else if (statement.kind === "ClassDeclaration") {
        const expressions = classKeys?.get(statement.id);
        if (expressions === undefined) continue;
        const stackStart = stack.length;
        for (const expression of executingClassKeys(expressions.values())) visit(expression);
        for (let begin = stackStart, end = stack.length - 1; begin < end; ++begin, --end) {
          const earlier = requirePresent(stack[begin], failure("compiler defect", "a class key was not scheduled", statement.origin));
          stack[begin] = requirePresent(stack[end], failure("compiler defect", "a class key was not scheduled", statement.origin));
          stack[end] = earlier;
        }
      }
    }
  }
  else if (root.kind === "Block") visitList(root.statements.nodes, root.origin);
  else { visiting = null; visit(root); }
  function drive(): ElaborationAttempt {
    for (let frame = stack.pop(); frame !== undefined; frame = stack.pop()) {
      const pending = step(frame);
      if (pending !== undefined) return pending;
    }
    return assemble();
  }
  return drive();

  function assemble(): ElaborationAttempt {
    const lexicalBindings = instance.bindings.kind === "instantiated" ? instance.bindings.bindings : rigidBindings(scope);
    const dependence = "parametric";
    const moduleRoot = root.kind === "SourceFile" ? elaborateModuleSyntax(deps, root, childStates, instance, {
      kind: "ready", template: { body: body.body, lexicalBindings, dependence },
      statementOf: statement => blocked.get(statement.id) ?? statementOf(statement),
      classKeyOf: (owner, name): ComputedPropertyName<TypedPhase> | ElaborationNoResult | null => {
        const planned = classKeys?.get(owner.id)?.get(name.id);
        if (planned === undefined) return null;
        if (planned.kind === "symbol")
          return { ...header(name), kind: "ComputedPropertyName", expression: planned.expression, tsonic: { kind: "constant", key: planned.key } };
        const unavailable = blocked.get(planned.root.id);
        if (unavailable !== undefined) return unavailable;
        const expression = expressionOf(planned.root);
        const value = expression.tsonic;
        if (name.tsonic.key.kind !== "available" || value === null || !("convertedType" in value))
          return notElaboratedYet("a computed class key without its selected name and executable value", name.origin);
        return { ...header(name), kind: "ComputedPropertyName", expression, tsonic: { kind: "computed", type: value.convertedType } };
      },
    }) : null;
    if (moduleRoot !== null && moduleRoot.kind !== "ok") return moduleRoot;
    const rootBlock = blocked.get(root.id);
    if (rootBlock !== undefined) return rootBlock;
    for (const child of childStates.values()) if ("kind" in child) {
      if (child.kind === "no-result") return { ...child, instance, diagnostics: [] };
      if (root.kind !== "SourceFile") {
        const parent = child.body.root.parent;
        if (parent === null || deps.nodeOf({ kind: "item", value: { owner: child.body.owner, node: parent } })?.kind !== "BindingElement")
          return callerDefect("an unopened execution must retain its actual placed binding default", rootOrigin);
      }
    }
    const typedRoot = moduleRoot === null ? root.kind === "Block" ? block(root) : expressionOf(root) : moduleRoot.value;
    const refuseUnread = (entries: readonly unknown[], seen: ReadonlySet<number>, label: string): void => {
      for (const [position, entry] of entries.entries()) {
        if (entry !== undefined && !seen.has(position)) {
          const node = requirePresent(nodes[position], failure("compiler defect", "a decision position without a node", rootOrigin));
          callerDefect(`a solved ${label} at a ${node.kind}, which the typed body does not read`, node.origin);
        }
      }
    };
    refuseUnread(operations, read.operations, "operator decision");
    refuseUnread(flows, read.flows, "flow decision");
    refuseUnread(variables, read.variables, "variable");
    refuseUnread(applications, read.applications, "application decision");
    if (constructions !== null && constructions.size !== 0)
      return callerDefect("a solved construction was not consumed by its typed expression", rootOrigin);
    if (iterations !== null && iterations.size !== 0)
      return callerDefect("a solved iterator was not consumed by its typed loop", rootOrigin);
    if (closures !== null && closures.size !== 0)
      return callerDefect("a solved closure was not consumed by its typed creation", rootOrigin);
    refuseUnread(members, read.members, "member decision");
    refuseUnread(indexes, read.indexes, "index decision");

    return { kind: "ok", diagnostics: [], value: {
      body: body.body, owner: body.owner, bindings: instance.bindings,
      lexicalBindings,
      dependence, signature: typing.signature, completion: typing.completion, yielded: typing.yielded, sent: typing.sent,
      ...(classReceiver !== undefined ? { receiver: classReceiver } : literalReceiver === undefined ? {} : { receiver: literalReceiver }),
      params, locals, root: typedRoot, nestedBodies: body.nestedBodies, captures: typing.captures, scopes: body.scopes, evidence: [],
      asynchronous: body.suspension !== null && body.suspension.kind !== "generator",
      reachesEnd: body.reachesEnd, generator: body.suspension?.kind === "generator" || body.suspension?.kind === "async-generator" } };
  }
}
