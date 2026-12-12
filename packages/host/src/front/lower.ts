import type { CheckerDiagnosticRef, Diagnostic, InvariantFailure, Result } from "../diag/contract.js";
import { resourceLimitDiagnostic, throwInvariant } from "../diag/index.js";
import type { BodyId, DefId, ItemNodeRef, LocalRef, NodeId, NodeRef, RawSignatureId, RawTypeId, SigId, SourceNodeRef, TyId } from "../ids/contract.js";
import { candidateListId, decodeBodyId, decodeDefId, encodeBodyId, encodeDefId, localId } from "../ids/index.js";
import type * as Hir from "../ir-hir/contract.js";
import { binaryOperatorOf, checkedValueCallOperandOf, collectInferredStorageSources, iterateChildrenOfSyntax, prefixOperatorOf, readLayoutSelector, readSyntaxBindingScope,
  resolveAdmittedModuleBinding, shortCircuitOperatorOf, unparenthesizedExpression } from "../ir-hir/index.js";
import type { BindingScope, BindingVector, MemberInventoryEntry, MemberKey, MemberOrigin, TypeBinding, TypePublicationStop } from "../ir-types/contract.js";
import type { PassingMode } from "../ir-types/contract.js";
import type { RawSymbolTarget } from "./contract.js";
import { admitTypePublicationStep, readSignature, readType, refuseTypeConstruction } from "../ir-types/index.js";
import type { LowerDeps, LoweredModule, LowerModuleDefinitions, LowerModuleDeps, ModuleExports, NativeArrayIteratorSource, NativeArrayMemberSource, RawCallSelection, RawCallableAssociation, RawCheckerViews, RawCoreCapture, RawEnum, RawFact, RawIterationSelection, RawMemberHeader, RawMemberUse, RawModule, RawModuleLink, RawNodeRef, RawNumericLiteral, RawPropertyName, RawPropertyUse, RawProtocolCapture, RawReference, RawStorageCapture, RawTypeForm } from "./contract.js";
import { programIdentities, sourceIdentityName, sourcePropertyNames } from "./identities.js";
import { bindingOccurrence, lowerBindingFact, lowerBindingTarget, lowerBindings, lowerMemberKey, lowerMemberOrigin, sameSource, sourceOccurrence } from "./bindings.js";
import { lowerExportDeclaration } from "./lower-exports.js";
import { childSourceBody, enterSourceBody, layoutSourceRoles } from "./source-bodies.js";
import type { LayoutSelectorRole, LayoutSourceRoles } from "./source-bodies.js";
import type { SourceBodyScope, SourceBodyTransition } from "./source-bodies.js";
import { lowerImportDeclaration } from "./lower-imports.js";
import { lowerIteration } from "./lower-iteration.js";
import type { SuspensionConversion } from "./lower-suspension.js";
import { lowerAwaitRoute, lowerDirectYield, lowerSuspension } from "./lower-suspension.js";
import { withNativeArrayApplication } from "./lower-array-selection.js";
import { constructionMode, lowerCall, lowerRejectedCall, verifyFiniteCallTransport } from "./lower-calls.js";
import { lowerLayoutApplication } from "./lower-layout.js";
import { lowerMemberHeader, lowerObjectProperties, spreadPropertyKeys } from "./lower-members.js";
import { convertRawType, createTypeConversion, signatureOf } from "./type-conversion.js";
import type { ConversionResult, ConversionStop } from "./type-conversion.js";
import { memberDescriptionRecipe } from "./member-description.js";
import { captureBigintLiteral, captureNumericLiteral } from "./literals.js";
import { expressionKinds, typeNodeKinds } from "./syntax-capture.js";
import { numericTypeSpelling, writtenCompoundAssignmentKinds } from "./syntax-support.js";
import { bodylessCallableHeader, declarationName, lowerCheckedAlias, lowerCheckedBodylessFunction, lowerCheckedHeritage, lowerCheckedIndexSignature, lowerCheckedInterface, lowerCheckedModifiers, lowerCheckedParameters, lowerCheckedType, propertyName, typeParameters } from "./checked-declarations.js";
import type { DeclarationLowering, TypeReader } from "./checked-declarations.js";

type Syntax = Hir.SyntaxPhase;
type Checked = Hir.CheckedPhase;
type WrittenClassCallable = Hir.ConstructorDeclaration<Syntax> | Hir.MethodDeclaration<Syntax>
  | Hir.GetAccessorDeclaration<Syntax> | Hir.SetAccessorDeclaration<Syntax>;
type ClosureSyntax = Hir.ArrowFunction<Syntax> | Hir.FunctionExpression<Syntax>;
type WrittenCallable = Hir.FunctionDeclaration<Syntax> | WrittenClassCallable | ClosureSyntax;

function isClassCallable(node: Hir.SyntaxNode<Syntax>): node is WrittenClassCallable {
  return node.kind === "Constructor" || node.kind === "MethodDeclaration" || node.kind === "GetAccessor" || node.kind === "SetAccessor";
}

const invariant = (message: string): InvariantFailure => ({ owner: "front", query: null, origin: null, message });

/**
 * The syntax kinds whose checked annotation is written, and the forms of them it covers: the development frontier
 * of lowering, in one place. A module holding any other kind, or a written kind in another form, is refused by the
 * one check below with a compiler-defect TypeError; no partial HIR is returned.
 */
const writtenKinds: readonly string[] = ["SourceFile", "EndOfFile", "ExportKeyword", "DefaultKeyword", "FunctionDeclaration",
  "ArrowFunction", "FunctionExpression", "EqualsGreaterThanToken", "Parameter", "AsyncKeyword", "AwaitExpression", "YieldExpression",
  "Identifier", "NumberKeyword", "StringKeyword", "BooleanKeyword", "BigIntKeyword", "AnyKeyword", "UnknownKeyword", "NeverKeyword", "ObjectKeyword", "UndefinedKeyword", "VoidKeyword",
  "Block", "ReturnStatement", "ThrowStatement", "IfStatement", "WhileStatement", "DoStatement", "ForStatement", "ForInStatement", "ForOfStatement", "BreakStatement", "ContinueStatement",
  "SwitchStatement", "CaseBlock", "CaseClause", "DefaultClause", "TryStatement", "CatchClause",
  "EmptyStatement", "DebuggerStatement", "LabeledStatement",
  "BinaryExpression", "ConditionalExpression", "ColonToken", "PrefixUnaryExpression", "PostfixUnaryExpression", "PlusToken", "EqualsToken",
  "CallExpression", "NewExpression", "SpreadElement", "ExcludedExpression", "ExpressionStatement", "ParenthesizedExpression", "TypeOfExpression", "VoidExpression",
  "AsExpression", "TypeAssertionExpression", "SatisfiesExpression", "NonNullExpression",
  "MinusToken", "AsteriskToken", "SlashToken", "PercentToken", "EqualsEqualsToken", "EqualsEqualsEqualsToken", "ExclamationEqualsToken", "ExclamationEqualsEqualsToken",
  "LessThanToken", "LessThanEqualsToken", "GreaterThanToken", "GreaterThanEqualsToken", "InstanceOfKeyword",
  "AmpersandToken", "BarToken", "CaretToken", "LessThanLessThanToken", "GreaterThanGreaterThanToken", "GreaterThanGreaterThanGreaterThanToken",
  "AmpersandAmpersandToken", "BarBarToken", "QuestionQuestionToken", "CommaToken",
  "ExportDeclaration", "NamedExports", "ExportSpecifier", "NamespaceExport", "NumericLiteral", "BigIntLiteral", "StringLiteral", "NoSubstitutionTemplateLiteral", "TrueKeyword", "FalseKeyword", "NullKeyword", "ThisKeyword", "SuperKeyword",
  "ImportDeclaration", "ImportClause", "NamedImports", "ImportSpecifier", "NamespaceImport", "QualifiedName",
  "VariableStatement", "VariableDeclarationList", "VariableDeclaration", "ArrayBindingPattern", "ObjectBindingPattern", "BindingElement", "InterfaceDeclaration", "HeritageClause", "ExpressionWithTypeArguments",
  "ClassDeclaration", "PropertyDeclaration", "PrivateIdentifier", "ClassStaticBlockDeclaration", "SemicolonClassElement", "Constructor", "MethodDeclaration",
  "StaticKeyword", "PublicKeyword", "ProtectedKeyword", "PrivateKeyword", "AbstractKeyword", "OverrideKeyword",
  "ModuleDeclaration", "ModuleBlock",
  "TypeAliasDeclaration", "TypeLiteral", "TypeParameter", "PropertySignature",
  "EnumDeclaration", "EnumMember", "ConstKeyword",
  "CallSignature", "ConstructSignature", "FunctionType", "ConstructorType", "MethodSignature", "IndexSignature", "GetAccessor", "SetAccessor", "TypeReference", "TypeQuery", "ImportType", "UnionType", "IntersectionType",
  "ArrayType", "TupleType", "NamedTupleMember", "OptionalType", "RestType", "TypeOperator", "IndexedAccessType", "ConditionalType", "InferType", "ThisType", "TypePredicate", "LiteralType", "ParenthesizedType", "MappedType",
  "TemplateLiteralType", "TemplateLiteralTypeSpan", "TemplateExpression", "TemplateSpan", "TemplateHead", "TemplateMiddle", "TemplateTail",
  "SymbolKeyword", "ReadonlyKeyword", "DeclareKeyword", "ComputedPropertyName", "PropertyAccessExpression", "ElementAccessExpression", "QuestionToken",
  "QuestionDotToken", "ArrayLiteralExpression", "ObjectLiteralExpression", "PropertyAssignment", "ShorthandPropertyAssignment", "SpreadAssignment"];

function unwrittenForm(node: Hir.SyntaxNode<Syntax>, advertised: ReadonlyMap<NodeId, Hir.HirCallableFamily>): string | null {
  if (!writtenKinds.includes(node.kind) && !writtenCompoundAssignmentKinds.includes(node.kind)) return node.kind;
  switch (node.kind) {
    case "YieldExpression": return node.asteriskToken === null ? null : "delegated YieldExpression";
    case "FunctionDeclaration":
      return node.body === null ? advertised.has(node.id) || node.flags.includes("Ambient") || node.modifiers?.nodes.some(modifier => modifier.kind === "DeclareKeyword") === true
        ? null : "FunctionDeclaration without a body or explicit declaration" : null;
    case "ArrowFunction": case "FunctionExpression":
      return node.body === null || node.kind === "ArrowFunction" && node.asteriskToken !== null ? `${node.kind} without an ordinary body` : null;
    case "ModuleDeclaration":
      return node.flags.includes("Ambient") && node.name.kind === "Identifier" && node.asteriskToken === null
        && node.keyword !== "GlobalKeyword" && (node.body?.kind === "ModuleBlock" || node.body?.kind === "ModuleDeclaration")
        ? null : "ModuleDeclaration without a nonexecuting identifier namespace body";
    case "Parameter": return node.dotDotDotToken !== null ? "rest Parameter" : null;
    case "GetAccessor": case "SetAccessor": return node.asteriskToken !== null ? `${node.kind} with a generator marker` : null;
    case "Constructor": case "MethodDeclaration":
      return node.body === null && node.flags.includes("Ambient") && node.asteriskToken === null ? null
        : node.body?.kind !== "Block" || node.kind === "Constructor" && node.asteriskToken !== null ? `${node.kind} without an ordinary block body` : null;
    case "LiteralType":
      return node.literal.kind === "NullKeyword" || node.literal.kind === "TrueKeyword" || node.literal.kind === "FalseKeyword"
        || node.literal.kind === "StringLiteral" || node.literal.kind === "NoSubstitutionTemplateLiteral" || numericTypeSpelling(node.literal) !== null
        ? null : `${node.kind} ${node.literal.kind}`;
    case "PrefixUnaryExpression": case "PostfixUnaryExpression": {
      const operator = prefixOperatorOf(node.operator);
      if (operator !== "++" && operator !== "--") return null;
      const target = unparenthesizedExpression(node.operand);
      return target.kind === "Identifier" || target.kind === "PropertyAccessExpression" || target.kind === "ElementAccessExpression" ? null
        : `${node.kind} without a selected name or member update target`;
    }
    case "VariableDeclaration": return node.exclamationToken !== null ? "definite-assignment VariableDeclaration"
      : node.name.kind !== "Identifier" && node.initializer === null ? "pattern VariableDeclaration" : null;
    case "BindingElement": return node.dotDotDotToken !== null ? "rest BindingElement"
      : node.propertyName !== null && node.propertyName.kind !== "Identifier" && node.propertyName.kind !== "StringLiteral"
        && node.propertyName.kind !== "NumericLiteral" ? "non-static binding property"
        : node.initializer !== null && node.name?.kind !== "Identifier" ? "default on an unnamed binding" : null;
    case "VariableDeclarationList": return node.flags.includes("AwaitUsing") ? "await using declaration"
      : node.flags.includes("Using") ? "using declaration" : null;
    case "BinaryExpression": {
      if (!writtenCompoundAssignmentKinds.includes(node.operatorToken.kind)) return null;
      const target = unparenthesizedExpression(node.left);
      return target.kind === "Identifier" || target.kind === "PropertyAccessExpression" || target.kind === "ElementAccessExpression"
        ? null : "compound assignment without a selected name, property or index target";
    }
    case "CallExpression":
      return node.questionDotToken !== null ? "optional CallExpression" : null;
    case "ForStatement": {
      const initializer = node.initializer;
      return initializer === null || initializer.kind === "VariableDeclarationList" || isExpression(initializer)
        ? null : "ForStatement with a missing initializer declaration";
    }
    case "ForInStatement": {
      const initializer = node.initializer;
      const binding = initializer.kind === "VariableDeclarationList" && initializer.declarations.nodes.length === 1
        ? initializer.declarations.nodes[0] : undefined;
      return binding?.name.kind === "Identifier" && binding.initializer === null
        ? null : "ForInStatement without a supported selected binding target";
    }
    case "ForOfStatement":
      return node.awaitModifier !== null ? "asynchronous ForOfStatement"
        : node.initializer.kind === "VariableDeclarationList" || isExpression(node.initializer) && unparenthesizedExpression(node.initializer).kind === "Identifier"
          ? null : "ForOfStatement without a supported selected binding target";
    case "PropertyAssignment": case "ShorthandPropertyAssignment":
      if (node.kind === "ShorthandPropertyAssignment" && (node.equalsToken !== null || node.objectAssignmentInitializer !== null))
        return "a shorthand destructuring assignment";
      return node.name.kind !== "Identifier" || node.modifiers !== null || node.postfixToken !== null || node.type !== null
        ? "PropertyAssignment without a plain identifier name and initializer" : null;
    case "ExportDeclaration": return node.attributes !== null ? "ExportDeclaration with attributes"
      : node.moduleSpecifier !== null && node.moduleSpecifier.kind !== "StringLiteral" ? "ExportDeclaration with nonliteral module specifier" : null;
    case "ImportDeclaration": return node.attributes !== null ? "ImportDeclaration with attributes"
      : node.modifiers !== null ? "ImportDeclaration with modifiers"
      : node.moduleSpecifier.kind !== "StringLiteral" ? "ImportDeclaration with nonliteral module specifier" : null;
    default: return null;
  }
}

function writtenRestFormal(node: Hir.ParameterDeclaration<Syntax>, owner: Hir.SyntaxNode<Syntax> | undefined): boolean {
  if (owner === undefined) return false;
  switch (owner.kind) {
    case "FunctionDeclaration": case "FunctionExpression": case "ArrowFunction": case "Constructor": case "MethodDeclaration":
      if (owner.body !== null) return owner.parameters.nodes.at(-1) === node && node.name.kind === "Identifier"
        && node.type !== null && node.initializer === null && node.questionToken === null && node.modifiers === null;
      return owner.parameters.nodes.includes(node);
    case "GetAccessor": case "SetAccessor":
      return owner.body === null && owner.parameters.nodes.includes(node);
    case "MethodSignature": case "CallSignature": case "ConstructSignature": case "IndexSignature":
    case "FunctionType": case "ConstructorType":
      return owner.parameters.nodes.includes(node);
    default: return false;
  }
}

/** The one check of lowering's development frontier; it names the first unwritten form in preorder. */
function refuseUnwritten(tree: Hir.SyntaxNode<Syntax>, layout: LayoutSourceRoles | null, advertised: ReadonlyMap<NodeId, Hir.HirCallableFamily>): void {
  const pending: { readonly node: Hir.SyntaxNode<Syntax>; readonly restFormal: boolean;
    readonly children: Generator<Hir.SyntaxNode<Syntax>, void, undefined> }[] = [];
  let next: Hir.SyntaxNode<Syntax> | undefined = tree;
  while (next !== undefined) {
    const enclosing = pending[pending.length - 1];
    const parent = enclosing?.node;
    const loop = pending.at(-2)?.node;
    const form = unwrittenForm(next, advertised);
    const indexedPattern = next.kind === "VariableDeclaration" && next.name.kind === "ArrayBindingPattern"
      && next.initializer === null && next.exclamationToken === null && parent?.kind === "VariableDeclarationList"
      && loop?.kind === "ForOfStatement" && loop.awaitModifier === null && loop.initializer === parent
      && parent.declarations.nodes.length === 1 && parent.declarations.nodes[0] === next;
    const restFormal: boolean = next.kind === "Parameter" && next.dotDotDotToken !== null && writtenRestFormal(next, parent)
      || enclosing?.restFormal === true && (parent?.kind === "Parameter" && (parent.name === next || parent.dotDotDotToken === next)
        || parent?.kind === "ArrayBindingPattern" && next.kind === "BindingElement" && parent.elements.nodes.includes(next));
    const quoted = next.kind === "ArrayLiteralExpression" && layout?.quotes.has(next.id) === true;
    const abstractType = next.kind === "AbstractKeyword" && parent?.kind === "ConstructorType"
      && parent.modifiers?.nodes.some(modifier => modifier === next) === true;
    const varianceModifier = (next.kind === "InKeyword" || next.kind === "OutKeyword") && parent?.kind === "TypeParameter"
      && parent.modifiers?.nodes.some(modifier => modifier === next) === true;
    const assertion = next.kind === "AssertsKeyword" && parent?.kind === "TypePredicate" && parent.assertsModifier === next;
    const intrinsicAlias = next.kind === "IntrinsicKeyword" && parent?.kind === "TypeAliasDeclaration" && parent.type === next;
    const namespaceBody = next.kind !== "ModuleBlock" || parent?.kind === "ModuleDeclaration" && parent.body === next;
    const classMember = next.kind !== "PropertyDeclaration" && next.kind !== "ClassStaticBlockDeclaration" && next.kind !== "SemicolonClassElement"
      && (!isClassCallable(next) || (next.kind === "GetAccessor" || next.kind === "SetAccessor") && next.body === null)
      || parent?.kind === "ClassDeclaration" || next.kind === "MethodDeclaration" && parent?.kind === "ObjectLiteralExpression";
    if ((next.kind === "GetAccessor" || next.kind === "SetAccessor") && parent?.kind === "ClassDeclaration" && next.body?.kind !== "Block")
      throw new TypeError(`front: checked annotation not implemented: ${next.kind} without an ordinary block body`);
    if (!namespaceBody || !classMember || form !== null && !quoted && !restFormal && !abstractType && !varianceModifier && !assertion && !intrinsicAlias && !indexedPattern)
      throw new TypeError(`front: checked annotation not implemented: ${form ?? next.kind}`);
    if (next.kind !== "LiteralType") pending.push({ node: next, restFormal, children: iterateChildrenOfSyntax(next) });
    next = undefined;
    while (pending.length !== 0) {
      const cursor = pending[pending.length - 1];
      const child = cursor?.children.next();
      if (child !== undefined && !child.done) { next = child.value; break; }
      pending.pop();
    }
  }
}

/**
 * One raw fact as HIR's captured fact (K-3340): availability and the reason are kept as captured, each of capture's
 * reasons having its own arm in HIR's captured fact (missing evidence included), never turned into another reason.
 */
function capturedFact<Raw, Value>(raw: RawFact<Raw>, convert: (value: Raw) => Value): Hir.CapturedFact<Value> {
  return raw.kind === "available" ? { kind: "available", value: convert(raw.value) } : { kind: "unavailable", reason: raw.reason, causes: raw.causes };
}

/** A fact whose present value this lowering does not convert yet: a proven absence is kept, a present value is a named frontier. */
function absenceOnly<Value>(name: string): (value: Value | null) => null {
  return value => {
    if (value !== null) throw new TypeError(`front: the lowering of a present fact (${name}) is not implemented`);
    return null;
  };
}

function markerType(lowering: Lowering, reference: RawNodeRef): { readonly typeNode: SourceNodeRef; readonly type: Hir.CapturedFact<TyId> } {
  const source = sourceOccurrence(lowering.deps, reference);
  if (reference.module !== lowering.raw.module || source === null || !typeNodeKinds.includes(source.kind))
    return throwInvariant(invariant("A checked marker must retain its actual authored type occurrence."));
  const id = lowering.authoredTypes.get(reference.node)?.type;
  const row = id === undefined ? undefined : lowering.raw.types.types[id];
  if (row === undefined || row.authoredTypeNode?.module !== reference.module || row.authoredTypeNode.node !== reference.node)
    return throwInvariant(invariant("A checked marker must join its actual authored type answer."));
  if (row.form.kind === "unavailable") return { typeNode: source.occurrence, type: row.form };
  const selected = lowering.convertedTypes.get(row.id);
  if (selected === undefined) return throwInvariant(invariant("A checked marker's authored argument type must already be lowered."));
  return { typeNode: source.occurrence, type: { kind: "available", value: selected.type } };
}

function coreOf(lowering: Lowering, node: NodeId, selected: RawNodeRef | null = null): Hir.HirCoreCapture {
  const raw = lowering.core.get(node);
  if (raw === undefined) return throwInvariant(invariant("A node of a lowered module has no captured core facts."));
  const { markers: rawMarkers, provider, pointerType, pointerOperation, fieldBinding, recordBinding,
    attribute, safety, argumentPassing: rawPassing, flowState } = raw;
  const marker = rawMarkers.kind === "available" ? rawMarkers.value : null;
  const absent = marker !== null && marker.struct === null && marker.field === null && marker.defaultValue === null
    && marker.jsString === false && knownAbsent(marker.application) && knownAbsent(provider) && knownAbsent(pointerType)
    && knownAbsent(pointerOperation) && knownAbsent(fieldBinding) && knownAbsent(recordBinding)
    && knownAbsent(attribute) && knownAbsent(safety) && knownAbsent(rawPassing) && knownAbsent(flowState);
  if (absent && lowering.absentCore !== null) return lowering.absentCore;
  const markers = capturedFact(rawMarkers, (value): Hir.HirMarkersCapture => ({
    struct: value.struct === null ? null : { valueType: value.struct.valueType, fields: capturedFact(value.struct.fields,
      fields => fields.map(field => ({ name: field.name, readonly: field.readonly, ...markerType(lowering, field.typeNode) }))) },
    field: value.field === null ? null : { name: value.field.name, readonly: value.field.readonly, ...markerType(lowering, value.field.typeNode) },
    defaultValue: value.defaultValue === null ? null : markerType(lowering, value.defaultValue.typeNode),
    jsString: value.jsString,
    application: capturedFact(value.application, application => {
      if (application === null) return null;
      const body = lowering.bodyOf.get(node);
      if (body === undefined) return throwInvariant(invariant("A marker application must retain its actual execution body."));
      return { role: application.role, occurrence: { body, node }, declaration: lowering.deps.definitionOf(application.declaration) };
    }),
  }));
  const argumentPassing = capturedFact(rawPassing, (value): Hir.HirArgumentPassingCapture | null => {
    if (value === null) return null;
    if (value.role === "declaration") return { role: "declaration", mode: value.mode };
    const body = lowering.bodyOf.get(node);
    const operand = value.storageExpression;
    if (body === undefined || operand.module !== lowering.raw.module || lowering.bodyOf.get(operand.node) !== body)
      return throwInvariant(invariant("An argument placement and its actual operand must share their executing body."));
    return { role: "argument", mode: value.mode, storageExpression: { kind: "body", value: { body, node: operand.node } } };
  });
  const core: Hir.HirCoreCapture = {
    provider: capturedFact(provider, value => {
      if (value === null) return null;
      if (value.node.module !== raw.node.module || value.node.node !== raw.node.node) {
        if (selected === null || !sameSource(selected, value.node) || value.identity.signatureId === null)
          return throwInvariant(invariant("A native call must retain its actual selected provider signature occurrence."));
      }
      return lowering.deps.definitionOf(value.node);
    }), markers,
    pointerType: capturedFact(pointerType, (value): Hir.HirPointerTypeCapture | null => {
      if (value === null || value.kind === "raw-address") return value;
      if (value.kind !== "typed-location") throw new TypeError("front: the lowering of this present pointer type is not implemented");
      const selected = markerType(lowering, value.pointee);
      return { kind: value.kind, mutability: value.mutability,
        pointee: { type: selected.type, component: { root: selected.typeNode, path: [] } } };
    }),
    pointerOperation: capturedFact(pointerOperation, (operation): Hir.HirPointerOperationCapture | null => {
      if (operation === null) return null;
      if (operation.family !== "typed-location" || !("exportName" in operation))
        throw new TypeError("front: the lowering of this present pointer operation is not implemented");
      if (selected === null) return throwInvariant(invariant("A typed pointer operation requires its actual selected call."));
      const occurrence = (reference: RawNodeRef): SourceNodeRef => {
        const source = sourceOccurrence(lowering.deps, reference);
        if (reference.module !== raw.node.module || source === null)
          return throwInvariant(invariant("A typed pointer operation must retain its actual authored operands."));
        return source.occurrence;
      };
      return { family: operation.family, operation: operation.operation, exportName: operation.exportName,
        declaration: lowering.deps.definitionOf(operation.declaration),
        arguments: operation.arguments.map(occurrence), typeArguments: operation.typeArguments.map(occurrence),
        selection: operation.selection, pointee: operation.pointee };
    }),
    fieldBinding: capturedFact(fieldBinding, absenceOnly("field binding")),
    recordBinding: capturedFact(recordBinding, absenceOnly("record binding")),
    attribute: capturedFact(attribute, absenceOnly("attribute")), safety: capturedFact(safety, (capture): Hir.HirSafetyCapture | null => {
      if (capture === null) return null;
      if (capture.family !== "unsafe-context") throw new TypeError("front: the lowering of this present safety role is not implemented");
      const occurrence = sourceOccurrence(lowering.deps, capture.occurrence);
      if (selected === null || provider.kind !== "available" || provider.value?.identity !== capture.provider
        || capture.occurrence.module !== raw.node.module || capture.occurrence.node !== raw.node.node || occurrence === null)
        return throwInvariant(invariant("An unsafe scope must retain its actual provider and call."));
      const definition = lowering.deps.definitionOf(provider.value.node);
      const actual = { family: capture.family, occurrence: occurrence.occurrence, provider: definition };
      if (capture.operation === "remaining-block")
        return { ...actual, operation: capture.operation, firstDirectStatement: capture.firstDirectStatement };
      const expression = sourceOccurrence(lowering.deps, capture.expression);
      if (expression === null || expression.occurrence.kind !== "body" || occurrence.occurrence.kind !== "body"
        || expression.occurrence.value.body !== occurrence.occurrence.value.body)
        return throwInvariant(invariant("An unsafe expression scope must retain its actual operand in the same execution."));
      return { ...actual, operation: capture.operation, expression: expression.occurrence };
    }),
    argumentPassing, flowState: capturedFact(flowState, absenceOnly("flow state")),
  };
  if (absent) lowering.absentCore = core;
  return core;
}

function knownAbsent<Value>(fact: RawFact<Value>): boolean {
  return fact.kind === "available" && fact.value === null;
}

/** A node's memory fact: its captured memory metadata (K-3340), joined once per node with the core facts. */
function memoryOf(lowering: Lowering, node: NodeId): Hir.CapturedFact<Hir.HirMemoryLayoutCapture | Hir.HirMemoryFieldCapture | null> {
  const raw = lowering.core.get(node);
  if (raw === undefined) return throwInvariant(invariant("A node of a lowered module has no captured core facts."));
  return capturedFact(raw.metadata, value => {
    if (value === null) return null;
    if (value.kind !== "data-layout") throw new TypeError("front: the lowering of a present fact (memory metadata) is not implemented");
    const layout = lowering.raw.types.dataLayouts[value.dataLayout];
    if (!sameSource(value.occurrence, raw.node) || layout?.id !== value.dataLayout ||
      raw.provider.kind !== "available" || raw.provider.value === null || !sameSource(raw.provider.value.node, raw.node) ||
      layout.identity !== raw.provider.value.identity)
      return throwInvariant(invariant("A data layout must retain the registration of its actual canonical provider declaration."));
    const definition = definitionOf(lowering, node);
    return { kind: "data-layout", occurrence: { kind: "item", value: { owner: definition, node } },
      bindings: { kind: "available", value: { classBindings: [], methodBindings: [], capturedBindings: [], selfBindings: [] } },
      declaration: { kind: "available", value: definition }, fingerprint: { kind: "available", value: layout.fingerprint },
      byteOrder: { kind: "available", value: layout.byteOrder }, addressWidth: { kind: "available", value: layout.addressWidth } };
  });
}

/** The definition identities of one module, read from its raw tree alone. */
export const lowerDefinitions: LowerModuleDefinitions = (deps, modules) =>
  ({ kind: "ok", diagnostics: [], value: programIdentities(deps, modules) });

/** The export entries of one module: per exported name its declaration group, in canonical declaration order. */
export function lowerExports(deps: LowerDeps, raw: RawModule): Result<ModuleExports> {
  const lowered = lowerBindings(deps, raw);
  return lowered.kind === "complete" ? { kind: "ok", diagnostics: [], value: lowered.value } : publicationRefusal(raw, lowered);
}

interface StorageDraft {
  readonly candidate: Hir.InferredStorageCandidate;
  readonly bound: { readonly type: TyId; readonly owner: DefId; sources: Hir.InferredStorageBound["sources"] };
}

interface RejectedOperator {
  readonly left: NodeId;
  readonly right: NodeId;
  readonly roots: CheckerDiagnosticRef[];
}

interface Lowering extends SuspensionConversion {
  readonly checkedBindings: Hir.HirBindingViews;
  readonly advertised: ReadonlyMap<NodeId, Hir.HirCallableFamily>;
  readonly enums: ReadonlyMap<NodeId, RawEnum>;
  readonly bodyOf: ReadonlyMap<NodeId, BodyId>;
  readonly receiverArrows: ReadonlySet<NodeId> | null;
  readonly definitionAt: ReadonlyMap<NodeId, DefId>;
  readonly lexicalScopes: ReadonlyMap<NodeId, BindingScope> | null;
  readonly views: ReadonlyMap<NodeId, RawCheckerViews>;
  readonly inferredStorage: Map<NodeId, StorageDraft | RawNodeRef>;
  readonly references: ReadonlyMap<NodeId, RawReference>;
  readonly propertyNames: ReadonlyMap<NodeId, RawPropertyName>;
  readonly memberUses: Map<NodeId, RawMemberUse>;
  readonly enumQualifiers: ReadonlyMap<NodeId, RawNodeRef>;
  readonly links: ReadonlyMap<NodeId, RawModuleLink>;
  readonly locals: Map<NodeId, LocalRef>;
  readonly variableLocals: ReadonlyMap<BodyId, readonly Hir.HirLocal[]>;
  readonly associations: ReadonlyMap<NodeId, RawCallableAssociation>;
  readonly authoredTypes: ReadonlyMap<NodeId, RawModule["annotations"][number]>;
  nativeArrayReferences: Map<NodeId, readonly DefId[]> | null;
  nativeArraySelections: Map<NodeId, NativeArrayMemberSource | NativeArrayIteratorSource> | null;
  readonly bodies: Hir.HirBody[];
  readonly captureParent: ReadonlyMap<BodyId, BodyId>;
  readonly captures: Map<BodyId, { invoked?: Set<LocalRef["local"]>; readonly ordered: LocalRef[]; readonly members: Map<BodyId, Set<LocalRef["local"]>> }>;
  readonly core: ReadonlyMap<NodeId, RawCoreCapture>;
  absentCore: Hir.HirCoreCapture | null;
  readonly storage: Map<NodeId, RawStorageCapture>;
  readonly calls: ReadonlyMap<NodeId, RawCallSelection>;
  readonly protocols: ReadonlyMap<NodeId, RawProtocolCapture> | null;
  readonly writeDiagnostics: ReadonlyMap<NodeId, readonly CheckerDiagnosticRef[]> | null;
  readonly operatorDiagnostics: ReadonlyMap<NodeId, RejectedOperator> | null;
  readonly candidateLists: Map<BodyId, Hir.HirCandidateList[]>;
  readonly expressions: Map<NodeId, Hir.Expression<Checked>>;
  readonly statements: Map<NodeId, Hir.Statement<Checked>>;
  readonly assignmentTargets: ReadonlyMap<NodeId, "write" | "read-write">;
  readonly labelTargets: ReadonlyMap<NodeId, NodeRef>;
  readonly layoutQuotes: ReadonlyMap<NodeId, NodeId> | null;
  readonly layoutSelectors: ReadonlyMap<NodeId, LayoutSelectorRole> | null;
}

interface NodeBodies {
  readonly definitions: ReadonlyMap<NodeId, DefId>;
  readonly lexicalScopes: ReadonlyMap<NodeId, BindingScope> | null;
  readonly bodyOf: ReadonlyMap<NodeId, BodyId>;
  readonly receiverArrows: ReadonlySet<NodeId> | null;
  readonly captureParent: ReadonlyMap<BodyId, BodyId>;
  /** The bodies each body directly encloses, in preorder of their roots. */
  readonly children: ReadonlyMap<BodyId, readonly BodyId[]>;
  readonly locals: ReadonlyMap<NodeId, LocalRef>;
  readonly moduleSuspends: boolean;
  readonly suspendingInitializers: ReadonlySet<BodyId> | null;
  readonly variables: readonly { readonly node: Hir.VariableDeclaration<Syntax> | Hir.BindingElement<Syntax>; readonly mutable: boolean; readonly local: LocalRef;
    readonly role: "binding" | "catch" | "iteration" }[];
  readonly assignmentTargets: ReadonlyMap<NodeId, "write" | "read-write">;
  readonly labelTargets: ReadonlyMap<NodeId, NodeRef>;
  readonly layoutRoots: readonly { readonly node: NodeId; readonly body: BodyId; readonly owner: DefId }[];
}

function nodeBodies(raw: RawModule, moduleBody: BodyId, moduleDefinition: DefId, deps: LowerDeps,
  properties: ReadonlyMap<NodeId, RawPropertyName>, layout: LayoutSourceRoles | null,
  lexicalRoots: ReadonlySet<NodeId> | null): NodeBodies | TypePublicationStop {
  const definitionAt = new Map<NodeId, DefId>([[raw.tree.id, moduleDefinition]]);
  const bodies = new Map<NodeId, BodyId>();
  const captureParent = new Map<BodyId, BodyId>();
  let receiverArrows: Set<NodeId> | null = null;
  const children = new Map<BodyId, BodyId[]>();
  const locals = new Map<NodeId, LocalRef>();
  const localCounts = new Map<BodyId, number>();
  const variables: NodeBodies["variables"][number][] = [];
  const assignmentTargets = new Map<NodeId, "write" | "read-write">();
  const labelTargets = new Map<NodeId, NodeRef>();
  const layoutOperands = layout?.operands ?? null;
  const layoutRoots: NodeBodies["layoutRoots"][number][] = [];
  let lexicalScopes: Map<NodeId, BindingScope> | null = null;
  let moduleSuspends = false;
  let suspendingInitializers: Set<BodyId> | null = null;
  interface LabelBinding {
    readonly declaration: Hir.LabeledStatement<Syntax>;
    readonly target: NodeRef;
    readonly previous: LabelBinding | undefined;
    continuable: boolean;
  }
  const labels = new Map<string, LabelBinding>();
  type Frame = { readonly node: Hir.SyntaxNode<Syntax>; readonly context: SourceBodyTransition;
    readonly children: Generator<Hir.SyntaxNode<Syntax>, void, undefined>; readonly mutable: boolean; readonly label: LabelBinding | null;
    readonly localPattern: boolean; readonly receiverArrow: Frame | null };
  const enter = (node: Hir.SyntaxNode<Syntax>, scope: SourceBodyScope, mutable: boolean, blockVariable: boolean,
    role: "binding" | "catch" | "iteration", localPattern: boolean, receiverArrow: Frame | null): Frame => {
    if (!definitionAt.has(node.id) && sourceIdentityName(node, properties, layout) !== null)
      definitionAt.set(node.id, deps.definitionOf({ module: raw.module, node: node.id }));
    const body = scope.body;
    let label: LabelBinding | null = null;
    if (node.kind === "LabeledStatement") {
      const previous = labels.get(node.label.text);
      label = { declaration: node, target: { body, node: node.id }, previous, continuable: false };
      if (previous?.target.body !== body) labelTargets.set(node.label.id, label.target);
      labels.set(node.label.text, label);
    } else if ((node.kind === "BreakStatement" || node.kind === "ContinueStatement") && node.label !== null) {
      const binding = labels.get(node.label.text);
      if (binding?.target.body === body && (node.kind === "BreakStatement" || binding.continuable))
        labelTargets.set(node.label.id, binding.target);
    }
    if (node.kind === "BinaryExpression") {
      if (node.operatorToken.kind === "EqualsToken") assignmentTargets.set(unparenthesizedExpression(node.left).id, "write");
      else if (writtenCompoundAssignmentKinds.includes(node.operatorToken.kind)) assignmentTargets.set(unparenthesizedExpression(node.left).id, "read-write");
    }
    if (node.kind === "ForOfStatement" && isExpression(node.initializer))
      assignmentTargets.set(unparenthesizedExpression(node.initializer).id, "write");
    if (node.kind === "PostfixUnaryExpression" || node.kind === "PrefixUnaryExpression"
      && (node.operator === "PlusPlusToken" || node.operator === "MinusMinusToken"))
      assignmentTargets.set(unparenthesizedExpression(node.operand).id, "read-write");
    bodies.set(node.id, body);
    const context = enterSourceBody(node, scope, definitionAt, layout);
    const boundary = context.boundary;
    if (boundary?.kind === "function" && (node.kind === "FunctionDeclaration" || node.kind === "ArrowFunction"
      || node.kind === "FunctionExpression" || isClassCallable(node) && node.body !== null)) {
      for (const [index, parameter] of node.parameters.nodes.entries()) locals.set(parameter.id, { body: boundary.body, local: localId(index) });
      localCounts.set(boundary.body, node.parameters.nodes.length);
    } else if (boundary?.kind === "initializer") {
      captureParent.set(boundary.body, boundary.parent);
      const siblings = children.get(context.lexicalBody) ?? [];
      siblings.push(boundary.body);
      children.set(context.lexicalBody, siblings);
    }
    const ownsLocal = body !== moduleBody || blockVariable || role === "catch";
    if (node.kind === "VariableDeclaration" && node.name.kind === "Identifier" && ownsLocal
      || node.kind === "BindingElement" && localPattern && node.name?.kind === "Identifier") {
      const local = { body, local: localId(localCounts.get(body) ?? 0) };
      locals.set(node.id, local);
      localCounts.set(body, local.local + 1);
      variables.push({ node, mutable: role === "catch" || mutable, local, role });
    }
    return { node, context, children: iterateChildrenOfSyntax(node), label, receiverArrow,
      mutable: node.kind === "VariableDeclarationList" ? !node.flags.includes("Const") : mutable,
      localPattern: node.kind === "VariableDeclaration" ? ownsLocal && node.name.kind !== "Identifier" : localPattern };
  };
  const pending: Frame[] = [enter(raw.tree, { body: moduleBody, lexicalBody: moduleBody, callableBody: null }, true, false, "binding", false, null)];
  for (let frame = pending.pop(); frame !== undefined; frame = pending.pop()) {
    const next = frame.children.next();
    if (next.done) {
      if (frame.label !== null) {
        const name = frame.label.declaration.label.text;
        if (frame.label.previous === undefined) labels.delete(name);
        else labels.set(name, frame.label.previous);
      }
      continue;
    }
    const child = next.value;
    pending.push(frame);
    if (child.kind === "WhileStatement" || child.kind === "DoStatement" || child.kind === "ForStatement"
      || child.kind === "ForInStatement" || child.kind === "ForOfStatement") {
      let descendant: Hir.SyntaxNode<Syntax> = child;
      for (let index = pending.length - 1; index >= 0; index -= 1) {
        const binding = pending[index]?.label;
        if (binding === undefined || binding === null || binding.declaration.statement !== descendant) break;
        binding.continuable = true;
        descendant = binding.declaration;
      }
    }
    const scope = childSourceBody(frame.context, child, layoutOperands);
    if (child.kind === "AwaitExpression") {
      let execution = scope.body;
      while (execution !== moduleBody && execution !== scope.callableBody && !suspendingInitializers?.has(execution)) {
        const read = admitTypePublicationStep(deps.typeWork, 1 + execution.length);
        if (read !== null) return read;
        const path = decodeBodyId(execution);
        const parent = captureParent.get(execution);
        if (path.kind !== "decoded" || path.value.role !== "initializer" || parent === undefined) break;
        const retained = admitTypePublicationStep(deps.typeWork, 1, suspendingInitializers === null ? 2 : 1);
        if (retained !== null) return retained;
        (suspendingInitializers ??= new Set()).add(execution);
        execution = parent;
      }
      moduleSuspends ||= execution === moduleBody;
    }
    if (layoutOperands?.has(child.id)) {
      const path = decodeBodyId(scope.body);
      if (path.kind !== "decoded" || path.value.role !== "layout-operand")
        return throwInvariant(invariant("A captured layout operand must receive its actual private constant body."));
      layoutRoots.push({ node: child.id, body: scope.body, owner: path.value.owner });
      captureParent.set(scope.body, frame.context.body);
      const siblings = children.get(frame.context.lexicalBody) ?? [];
      siblings.push(scope.body);
      children.set(frame.context.lexicalBody, siblings);
    }
    const boundary = frame.context.boundary;
    if (boundary?.kind === "function" && child === boundary.root) {
      captureParent.set(boundary.body, boundary.parent);
      const siblings = children.get(frame.context.lexicalBody) ?? [];
      siblings.push(boundary.body);
      children.set(frame.context.lexicalBody, siblings);
    }
    const enclosing = pending.at(-2)?.node;
    const blockVariable = scope.body === moduleBody && child.kind === "VariableDeclaration"
      && frame.node.kind === "VariableDeclarationList" && (frame.node.flags.includes("Let") || frame.node.flags.includes("Const"))
      && (enclosing?.kind !== "VariableStatement" || enclosing.parent !== raw.tree.id);
    const role = frame.node.kind === "CatchClause" && child === frame.node.variableDeclaration ? "catch"
      : (enclosing?.kind === "ForOfStatement" || enclosing?.kind === "ForInStatement")
        && enclosing.initializer === frame.node && child.kind === "VariableDeclaration" ? "iteration" : "binding";
    const localPattern = frame.localPattern && ((frame.node.kind === "ArrayBindingPattern" || frame.node.kind === "ObjectBindingPattern") && child.kind === "BindingElement"
      || (frame.node.kind === "VariableDeclaration" || frame.node.kind === "BindingElement") && frame.node.name === child);
    let receiverArrow = frame.receiverArrow;
    if (boundary?.kind === "function" && (child === boundary.root || child.kind === "Parameter"))
      receiverArrow = frame.node.kind === "ArrowFunction" ? frame : null;
    else if (frame.node.kind === "ArrowFunction" && boundary === null
      || (frame.node.kind === "PropertyDeclaration" || frame.node.kind === "ClassStaticBlockDeclaration") && child === boundary?.root)
      receiverArrow = null;
    if (child.kind === "ThisKeyword" || child.kind === "SuperKeyword") {
      for (let arrow = receiverArrow; arrow !== null; arrow = arrow.receiverArrow) {
        const read = admitTypePublicationStep(deps.typeWork);
        if (read !== null) return read;
        if (receiverArrows?.has(arrow.node.id)) break;
        const keep = admitTypePublicationStep(deps.typeWork, 1, receiverArrows === null ? 2 : 1);
        if (keep !== null) return keep;
        (receiverArrows ??= new Set()).add(arrow.node.id);
      }
    }
    pending.push(enter(child, scope, frame.mutable, blockVariable, role, localPattern, receiverArrow));
    if (lexicalRoots?.has(child.id) === true) {
      const setup = admitTypePublicationStep(deps.typeWork, 2, lexicalScopes === null ? 2 : 1);
      if (setup !== null) return setup;
      const lexical = readSyntaxBindingScope<Syntax, TypePublicationStop>({
        length: pending.length, nodeAt: position => pending[position]?.node,
        definitionOf: node => deps.definitionOf({ module: raw.module, node }),
      }, (work, records) => admitTypePublicationStep(deps.typeWork, work, records));
      if (lexical.kind === "resource-stop") return lexical.stop;
      (lexicalScopes ??= new Map()).set(child.id, lexical.value);
    }
  }
  if (lexicalRoots !== null && lexicalRoots.size !== lexicalScopes?.size)
    return throwInvariant(invariant("Every lexical call scope must name its actual authored node."));
  return { definitions: definitionAt, lexicalScopes, bodyOf: bodies, receiverArrows, captureParent, children, locals, variables, assignmentTargets, labelTargets, layoutRoots, moduleSuspends, suspendingInitializers };
}

function headerOf<P extends Hir.Phase>(node: Hir.NodeHeader): Hir.NodeHeader & Record<never, P> {
  return { id: node.id, origin: node.origin, parent: node.parent, flags: node.flags, loc: node.loc };
}

function typeOf(lowering: Lowering, type: RawTypeId): ConversionResult<TyId> {
  const converted = convertRawType(lowering, type);
  if (converted.kind === "unavailable") throw new TypeError("front: this checked endpoint requires its actual available captured type (" + converted.reason + ")");
  return converted.kind === "complete" ? { kind: "complete", value: converted.value.type } : converted;
}

function typeFactOf(lowering: Lowering, fact: RawFact<RawTypeId>): ConversionResult<Hir.CapturedFact<TyId>>;
function typeFactOf(lowering: Lowering, fact: RawFact<RawTypeId | null>): ConversionResult<Hir.CapturedFact<TyId | null>>;
function typeFactOf(lowering: Lowering, fact: RawFact<RawTypeId | null>): ConversionResult<Hir.CapturedFact<TyId | null>> {
  if (fact.kind === "unavailable") return { kind: "complete", value: fact };
  if (fact.value === null) return { kind: "complete", value: { kind: "available", value: null } };
  const converted = convertRawType(lowering, fact.value);
  if (converted.kind === "unavailable") return { kind: "complete", value: converted };
  return converted.kind === "complete" ? { kind: "complete", value: { kind: "available", value: converted.value.type } } : converted;
}

function optionalPropertySource(lowering: Lowering, node: Pick<Hir.PropertyDeclaration<Syntax> | Hir.PropertySignatureDeclaration<Checked>,
  "id" | "type" | "origin" | "postfixToken">): RawTypeId | TypePublicationStop {
  const paid = admitTypePublicationStep(lowering.typeWork, 4);
  if (paid !== null) return paid;
  const { raw } = lowering;
  const annotation = node.type;
  const fact = annotation === null ? undefined : lowering.authoredTypes.get(annotation.id);
  if (node.origin.module !== raw.module || node.postfixToken?.kind !== "QuestionToken" || annotation?.parent !== node.id
    || fact?.optionalPropertyStorage === undefined)
    return throwInvariant(invariant("An optional property requires its own checked storage occurrence."));
  const selected = fact.optionalPropertyStorage;
  if (selected !== fact.type) {
    const read = admitTypePublicationStep(lowering.typeWork, 3);
    if (read !== null) return read;
    const property = raw.types.types[selected];
    const root = property === undefined ? undefined : raw.types.components[property.component];
    if (root?.path !== null || root.root.module !== raw.module || root.root.node !== node.id)
      return throwInvariant(invariant("The selected storage must come from the same optional property declaration."));
  }
  return selected;
}

/**
 * K-3313.1, the one declaration-target law: a parameter, a local variable or a binding element of an execution body
 * targets its body-local slot (registered in `locals` by its body); every other declaration (module and static
 * declarations, nested functions) targets its definition. The qualified definition identity of a body-local
 * declaration stays its item identity, separate from its target.
 */
function targetOf(lowering: Lowering, declaration: NodeId): { readonly kind: "local"; readonly local: LocalRef } | { readonly kind: "definition"; readonly definition: DefId } {
  const local = lowering.locals.get(declaration);
  return local !== undefined ? { kind: "local", local } : { kind: "definition", definition: definitionOf(lowering, declaration) };
}

/**
 * A use resolves to the target of the declaration it names. A use of an outer body's local is a capture: it resolves
 * to the owner's local, and every body between the use and the owner records it once, in order of first use.
 */
function captureLocal(lowering: Lowering, body: BodyId, local: LocalRef): void {
  const recorded = lowering.captures.get(body) ?? { ordered: [], members: new Map<BodyId, Set<LocalRef["local"]>>() };
  const members = recorded.members.get(local.body) ?? new Set<LocalRef["local"]>();
  if (!members.has(local.local)) {
    members.add(local.local);
    recorded.members.set(local.body, members);
    recorded.ordered.push(local);
  }
  lowering.captures.set(body, recorded);
}

function relayInvokedCaptures(lowering: Lowering, bodies: ReadonlyMap<BodyId, Hir.HirBody>): TypePublicationStop | null {
  for (const [body, row] of lowering.captures) {
    if (row.invoked === undefined) continue;
    const parent = lowering.captureParent.get(body);
    const owner = parent === undefined ? undefined : bodies.get(parent);
    if (parent === undefined || owner === undefined) return throwInvariant(invariant("A captured invocation requires its lexical parent."));
    for (const initial of row.invoked) {
      let index = initial;
      for (let remaining = owner.locals.length; remaining > 0; remaining -= 1) {
        const paid = admitTypePublicationStep(lowering.typeWork, 4);
        if (paid !== null) return paid;
        const local = owner.locals[index];
        if (local?.role !== "binding" || local.mutable || local.declaration.kind !== "item") break;
        const definition = local.declaration.value.owner;
        const lookup = admitTypePublicationStep(lowering.typeWork, definition.length + 2, 1);
        if (lookup !== null) return lookup;
        const root = bodies.get(encodeBodyId({ owner: definition, role: "initializer", ordinal: 0 }))?.root;
        if (root?.kind === "Identifier" && root.tsonic.role === "value") {
          const target = root.tsonic.resolution;
          if (target.kind !== "local" || target.local.body !== parent) break;
          index = target.local.local;
          continue;
        }
        if (root?.kind !== "ArrowFunction" && root?.kind !== "FunctionExpression" || !("captures" in root.tsonic)) break;
        for (let position = 0; position < root.tsonic.captures.length; position += 1) {
          const read = admitTypePublicationStep(lowering.typeWork, 3);
          if (read !== null) return read;
          const capture = root.tsonic.captures[position];
          if (capture === undefined || capture.body !== parent || row.members.get(parent)?.has(capture.local)) continue;
          const binding = owner.locals[capture.local];
          if (binding === undefined) return throwInvariant(invariant("An invoked capture must name its original binding."));
          if (!binding.mutable) {
            const paid = admitTypePublicationStep(lowering.typeWork, 2);
            if (paid !== null) return paid;
            const type = binding.checkerSlot.kind === "available" ? readType(lowering.deps.types, binding.checkerSlot.value) : null;
            if (type?.kind !== "declared" || type.facet !== "instance" || type.extent !== null) continue;
          }
          const reserve = admitTypePublicationStep(lowering.typeWork, 2, 2);
          if (reserve !== null) return reserve;
          captureLocal(lowering, body, capture);
        }
        break;
      }
    }
  }
  return null;
}

function resolutionOf(lowering: Lowering, use: NodeId, meaning: "type" | "value"): ConversionResult<Hir.HirResolution> {
  const reference = lowering.references.get(use);
  const raw = reference?.target;
  if (raw === undefined) return { kind: "complete", value: { kind: "unavailable", reason: "incomplete-association", causes: [] } };
  if (raw.kind === "unavailable") {
    const target = lowerBindingFact(lowering, raw);
    if (target.kind !== "complete") return target;
    return { kind: "complete", value: target.value.kind === "available" ? target.value.value : target.value };
  }
  const selected = raw.value;
  if (selected.kind === "intrinsic-value") {
    if (meaning !== "value" || reference?.meaning !== "value" || lowering.assignmentTargets.has(use))
      return throwInvariant(invariant("An intrinsic value association belongs to its actual value-read occurrence."));
    return { kind: "complete", value: selected };
  }
  const first = selected.kind === "declarations" && selected.declarations.length === 1 ? selected.declarations[0] : undefined;
  const local = first !== undefined && first.module === lowering.raw.module ? lowering.locals.get(first.node) : undefined;
  if (local === undefined) return lowerBindingTarget(lowering, selected);
  if (meaning === "type") return { kind: "complete", value: { kind: "local", local } };
  for (let body = lowering.bodyOf.get(use); body !== undefined && body !== local.body; body = lowering.captureParent.get(body))
    captureLocal(lowering, body, local);
  return { kind: "complete", value: { kind: "local", local } };
}

function definitionOf(lowering: Lowering, node: NodeId): DefId {
  const definition = lowering.definitionAt.get(node);
  return definition ?? throwInvariant(invariant("A declaration node of a written kind has no definition identity."));
}

/**
 * An expression's checked value (K-3340): each view as captured (availability and reason kept), its storage place from
 * its storage row (no row: not provided, never a proven absence), its memory and layout observation from its core facts.
 */
function checkerViewsOf(lowering: Lowering, node: NodeId): ConversionResult<Hir.HirCheckerViews> {
  const views = lowering.views.get(node);
  if (views === undefined) return throwInvariant(invariant("An expression of a written kind has no checker views."));
  const read = typeFactOf(lowering, views.read);
  if (read.kind !== "complete") return read;
  const declared = typeFactOf(lowering, views.declared);
  if (declared.kind !== "complete") return declared;
  const contextual = typeFactOf(lowering, views.contextual);
  if (contextual.kind !== "complete") return contextual;
  return { kind: "complete", value: { read: read.value, declared: declared.value, contextual: contextual.value } };
}

function numericBasesOf(lowering: Lowering, operand: NodeId): ConversionResult<readonly Hir.CheckedNumericBase[]> {
  const paid = admitTypePublicationStep(lowering.typeWork, 5, 1);
  if (paid !== null) return paid;
  const bases: Hir.CheckedNumericBase[] = [];
  const read = lowering.views.get(operand)?.read;
  if (read?.kind !== "available") return { kind: "complete", value: bases };
  const form = lowering.raw.types.types[read.value]?.form;
  const members = form?.kind === "available" && form.value.kind === "union" ? form.value.members : null;
  for (let index = 0; index < (members?.length ?? 1); index += 1) {
    const step = admitTypePublicationStep(lowering.typeWork, 3);
    if (step !== null) return step;
    const member = members === null ? read.value : members[index];
    if (member === undefined) return throwInvariant(invariant("A checked choice requires each actual member."));
    const candidate = lowering.convertedTypes.get(member);
    const category = candidate?.evidence.category;
    if (candidate === undefined || category?.kind !== "known"
      || category.category !== "number" && category.category !== "bigint") continue;
    let term = readType(lowering.deps.types, candidate.type);
    if (term.kind === "literal") {
      const underlying = admitTypePublicationStep(lowering.typeWork, 1);
      if (underlying !== null) return underlying;
      term = readType(lowering.deps.types, term.base);
    }
    if (term.kind !== "primitive") continue;
    const entry = admitTypePublicationStep(lowering.typeWork, 2, 1);
    if (entry !== null) return entry;
    bases.push({ primitive: term.primitive, base: category.category });
  }
  return { kind: "complete", value: bases };
}

function valueOf(lowering: Lowering, node: NodeId): ConversionResult<Hir.CheckedValue> {
  const views = checkerViewsOf(lowering, node);
  if (views.kind !== "complete") return views;
  const core = lowering.core.get(node);
  if (core === undefined) return throwInvariant(invariant("An expression of a written kind has no core facts."));
  const place = storageOf(lowering, node);
  if (place.kind !== "complete") return place;
  const metadata = core.metadata.kind === "available" ? core.metadata.value : null;
  const request = metadata?.kind === "layout-construction" ? metadata : core.layoutQuery.kind === "available" ? core.layoutQuery.value : null;
  if (request !== null) {
    const stop = admitTypePublicationStep(lowering.typeWork);
    if (stop !== null) return stop;
    const call = lowering.calls.get(node);
    const candidate = call?.kind === "applicable" ? lowering.raw.types.candidates[call.candidates]?.candidates[0] : undefined;
    if (candidate?.application !== request.application)
      return throwInvariant(invariant("A checked layout role must retain its actual selected application and original operands."));
    if ("construction" in request) {
      const authored = candidate.sourceArguments[0];
      if (candidate.sourceArguments.length !== 1 || authored?.kind !== "value" || !sameSource(authored.expression, request.descriptor))
        return throwInvariant(invariant("A checked layout descriptor must retain its actual single authored argument."));
    } else if (candidate.sourceArguments !== request.operands)
      return throwInvariant(invariant("A checked layout query must retain its actual authored argument vector."));
  }
  const layout = request === null ? null : lowerLayoutApplication({
    types: { types: lowering.deps.types, work: lowering.typeWork },
    admit: () => admitTypePublicationStep(lowering.typeWork),
    bodyOf: reference => reference.module === lowering.raw.module ? lowering.bodyOf.get(reference.node) ?? null : null,
    typeOf: fact => typeFactOf(lowering, fact),
  }, request, views.value.read);
  if (layout !== null && layout.kind !== "complete") return layout;
  return { kind: "complete", value: {
    views: views.value,
    place: place.value,
    ...(layout === null ? { memory: memoryOf(lowering, node), observation: capturedFact(core.layoutQuery, absenceOnly("layout query")) } : layout.value),
  } };
}

function matchesStorageDeclaration(target: RawSymbolTarget | RawReference["target"] | undefined, reference: RawNodeRef | null): boolean {
  const declarations = target?.kind === "declaration-meanings" ? target.valueDeclarations
    : target?.kind === "available" && target.value.kind === "declarations" ? target.value.declarations : null;
  const declaration = declarations?.length === 1 ? declarations[0] : undefined;
  return declaration !== undefined && reference !== null && declaration.module === reference.module && declaration.node === reference.node;
}

function storageOf(lowering: Lowering, node: NodeId): ConversionResult<Hir.CapturedFact<Hir.HirStoragePlace | null>> {
  const captured = lowering.storage.get(node);
  if (captured === undefined) return { kind: "complete", value: { kind: "unavailable", reason: "not-provided", causes: [] } };
  const fact = captured.fact;
  if (fact.kind === "unavailable") { lowering.storage.delete(node); return { kind: "complete", value: fact }; }
  if (fact.value === null) { lowering.storage.delete(node); return { kind: "complete", value: { kind: "available", value: null } }; }
  const selected = fact.value;
  const local = selected.declaration?.module === lowering.raw.module ? lowering.locals.get(selected.declaration.node) : undefined;
  const resolved = resolutionOf(lowering, node, "value");
  if (resolved.kind !== "complete") return resolved;
  const resolution = resolved.value;
  const symbol = lowering.views.get(node)?.symbol;
  const ownLocal = local !== undefined && resolution.kind === "local"
    && resolution.local.body === local.body && resolution.local.local === local.local
    && (symbol?.kind !== "available" || symbol.value === selected.symbol);
  if (captured.node.module !== lowering.raw.module || captured.node.node !== node
    || selected.expression.module !== lowering.raw.module || selected.expression.node !== node
    || selected.storageExpression.module !== lowering.raw.module || selected.storageExpression.node !== node)
    throw new TypeError("front: a storage capture must retain its actual expression and qualified local or static declaration");
  let rejectedBinding = false;
  if (!ownLocal) {
    const selectedSymbol = selected.symbol === null ? undefined : lowering.raw.types.symbols[selected.symbol];
    const definition = selected.declaration?.module === lowering.raw.module ? lowering.definitionAt.get(selected.declaration.node) : undefined;
    const selectedDeclaration = matchesStorageDeclaration(selectedSymbol?.target, selected.declaration);
    const ownStatic = resolution.kind === "declarations" && resolution.definitions.length === 1
      && definition !== undefined && resolution.definitions[0] === definition && selectedDeclaration
      && matchesStorageDeclaration(lowering.references.get(node)?.target, selected.declaration);
    if (resolution.kind === "binding" && !selected.writable && selectedDeclaration) {
      const rawType = lowering.raw.types.types[selected.type];
      const component = rawType?.component === undefined || rawType.component === null ? undefined : lowering.raw.types.components[rawType.component];
      rejectedBinding = component?.root.module === lowering.raw.module && component.root.node === node && component.path === null
        && rawType?.form.kind === "unavailable" && rawType.form.reason === "checker-error";
    }
    if (!ownStatic && !rejectedBinding)
      throw new TypeError("front: a storage capture must retain its actual expression and qualified local or static declaration");
  }
  const type = typeFactOf(lowering, { kind: "available", value: selected.type });
  if (type.kind !== "complete") return type;
  lowering.storage.delete(node);
  if (rejectedBinding) return type.value.kind === "unavailable" ? { kind: "complete", value: type.value }
    : throwInvariant(invariant("A rejected binding write cannot publish a storage place."));
  return { kind: "complete", value: { kind: "available", value: { base: { kind: "root", resolution }, step: null,
    read: type.value, write: selected.writable ? type.value : { kind: "available", value: null } } } };
}

function token<K extends Hir.TokenSyntaxKind>(node: Hir.Token<Syntax, K>): Hir.Token<Checked, K> {
  return { ...headerOf(node), kind: node.kind, tsonic: null };
}

/** An authored annotation: its type is the one capture read from the checker for that type node. */
function typeNode(lowering: Lowering, node: Hir.TypeNode<Syntax>, owner: DefId): ConversionResult<{ readonly node: Hir.TypeNode<Checked>; readonly type: Hir.CapturedFact<TyId> }> {
  const checked = lowerCheckedType(declarationLowering(lowering), node, owner);
  if (checked.kind !== "complete") return checked;
  return { kind: "complete", value: { node: checked.value, type: checked.value.tsonic.type } };
}

function admitNumericAnnotation(lowering: Lowering, node: NodeId, raw: RawFact<RawTypeId>, source: RawNumericLiteral): void {
  if (raw.kind === "unavailable") return;
  const row = lowering.raw.types.types[raw.value];
  const component = row === undefined ? undefined : lowering.raw.types.components[row.component];
  if (row?.id !== raw.value || component?.root.module !== lowering.raw.module || component.root.node !== node || component.path !== null)
    return throwInvariant(invariant("A numeric annotation must retain its actual checked component."));
  if (row.form.kind === "unavailable") return;
  const selected = row.literal.kind === "available" ? row.literal.value : null;
  const value = selected?.kind === (source.token.endsWith("n") ? "bigint" : "number") ? selected.value : null;
  const authored = value?.kind === "authored" ? value.literal : null;
  if (authored === null || authored.token !== source.token || authored.origin.module !== source.origin.module
    || authored.origin.start !== source.origin.start || authored.origin.length !== source.origin.length
    || authored.origin.derived.length !== 0 || source.origin.derived.length !== 0)
    return throwInvariant(invariant("A numeric annotation must retain its exact authored spelling and source."));
}

function lowerCallableTypeEndpoints(lowering: Lowering, node: Hir.FunctionTypeNode<Syntax> | Hir.ConstructorTypeNode<Syntax>,
  owner: DefId, type: Hir.CapturedFact<TyId>): ConversionResult<readonly Hir.HirCallableEndpoint[]> {
  const account = lowering.typeWork;
  const finish = (signature: SigId | null): ConversionResult<readonly Hir.HirCallableEndpoint[]> => {
    const retained = admitTypePublicationStep(account, 0, signature === null ? 1 : 2);
    return retained ?? { kind: "complete", value: signature === null ? [] :
      [{ declaration: owner, signature, role: "api-signature", body: null }] };
  };
  const header = admitTypePublicationStep(account, 5);
  if (header !== null) return header;
  if (type.kind !== "available") return finish(null);
  const carrier = readType(lowering.deps.types, type.value);
  if (carrier.kind !== "callable") return finish(null);
  const authored = lowering.authoredTypes.get(node.id)?.type;
  const raw = lowering.raw.types;
  const form = authored === undefined ? undefined : raw.types[authored]?.form;
  if (form?.kind !== "available" || form.value.kind !== "structure") return finish(null);
  const vector = admitTypePublicationStep(account, 5);
  if (vector !== null) return vector;
  const inventory = raw.members[form.value.inventory];
  const kind = node.kind === "FunctionType" ? "call" : "construct";
  const selected = kind === "call" ? carrier.calls : carrier.constructs;
  const captured = kind === "call" ? inventory?.calls : inventory?.constructs;
  const rawId = captured?.length === 1 ? captured[0] : undefined;
  if (selected.length !== 1 || rawId === undefined) return finish(null);
  const read = admitTypePublicationStep(account, 4);
  if (read !== null) return read;
  const signature = raw.signatures[rawId];
  const declaration = signature?.declaration;
  if (signature?.kind !== kind || signature.target !== null || declaration === undefined || declaration === null || declaration.node !== node.id)
    return finish(null);
  const converted = lowering.convertedSignatures.get(rawId);
  if (converted === undefined || converted !== selected[0]) return finish(null);
  const qualified = admitTypePublicationStep(account, 3 + declaration.module.length);
  if (qualified !== null) return qualified;
  const source = lowering.deps.sourceOccurrenceOf(declaration);
  return finish(source?.node === node.id && source?.kind === node.kind && source.origin === node.origin ? converted : null);
}

function declarationLowering(lowering: Lowering): DeclarationLowering {
  return {
    core: node => coreOf(lowering, node), definitions: lowering.definitionAt, memory: node => memoryOf(lowering, node),
    nativeArrayReferencesOf: node => {
      const declarations = lowering.nativeArrayReferences?.get(node);
      if (declarations === undefined) return { kind: "complete", value: [] };
      const paid = admitTypePublicationStep(lowering.typeWork, 1 + declarations.length, 1);
      return paid ?? { kind: "complete", value: [...declarations] };
    },
    resolution: node => resolutionOf(lowering, node, "type"),
    heritageBindingOf: occurrence => {
      const resolved = resolveAdmittedModuleBinding(lowering.checkedBindings, occurrence, "type",
        (work, records) => admitTypePublicationStep(lowering.typeWork, work, records));
      return resolved.kind === "resource-stop" ? resolved.stop : { kind: "complete", value: resolved.value.target };
    },
    heritage: node => {
      const stop = admitTypePublicationStep(lowering.typeWork);
      if (stop !== null) return stop;
      const captured = lowering.authoredTypes.get(node)?.type;
      if (captured === undefined)
        return throwInvariant(invariant("A heritage annotation must retain its actual checked base type."));
      const selected = lowering.raw.types.types[captured]?.form;
      if (selected?.kind === "unavailable" && selected.reason === "checker-error")
        return { kind: "complete", value: { type: selected, declarations: selected } };
      const base = typeFactOf(lowering, { kind: "available", value: captured });
      if (base.kind !== "complete") return base;
      const type = base.value;
      if (type.kind === "unavailable") return { kind: "complete", value: { type, declarations: type } };
      const form = selected?.kind === "available" ? selected.value : null;
      const declarations = form?.kind === "merged-interface-dependency" || form?.kind === "merged-interface-backedge"
        ? form.group.evidence.declarations
        : form?.kind === "declared" && form.facet === "instance" || form?.kind === "alias-application" ? [form.declaration] : null;
      if (declarations === null || declarations.length === 0)
        return throwInvariant(invariant("A heritage annotation must retain its actual checked declaration group."));
      const admitted = admitTypePublicationStep(lowering.typeWork, declarations.length + 1);
      if (admitted !== null) return admitted;
      return { kind: "complete", value: { type, declarations: { kind: "available", value: declarations.map(lowering.deps.definitionOf) } } };
    },
    checkedType: (node, inferParameters) => {
      const captured = lowering.authoredTypes.get(node.id)?.type;
      if (captured === undefined) return throwInvariant(invariant("Every checked type annotation retains its actual captured SDK type."));
      const row = lowering.raw.types.types[captured];
      const form = row?.form;
      if (node.kind === "IntrinsicKeyword" && form?.kind === "available"
        && (form.value.kind !== "scalar" || form.value.scalar !== "alias-marker"))
        return throwInvariant(invariant("An intrinsic alias body must retain its actual checker marker."));
      const indexedAlias = form?.kind === "available"
        && (form.value.kind === "indexed-access" || form.value.kind === "indexed-alias-dependency")
        && row?.alias.kind === "available" && row.alias.value !== null;
      if (indexedAlias) {
        const stop = admitTypePublicationStep(lowering.typeWork);
        if (stop !== null) return stop;
        const authored = { module: lowering.raw.module, node: node.id };
        const component = row === undefined ? undefined : lowering.raw.types.components[row.component];
        if (node.kind !== "TypeReference" || !sameSource(row?.authoredTypeNode ?? null, authored)
          || component?.path !== null || !sameSource(component.root, authored))
          return throwInvariant(invariant("A written indexed alias application must retain its actual reference occurrence."));
      } else if (form?.kind === "available" && (form.value.kind === "indexed-access" || form.value.kind === "conditional")) {
        const projection = form.value;
        const operands: readonly (readonly [RawTypeId, Hir.TypeNode<Syntax>])[] | null =
          projection.kind === "indexed-access" && node.kind === "IndexedAccessType"
          ? [[projection.object, node.objectType], [projection.index, node.indexType]]
          : projection.kind === "conditional" && node.kind === "ConditionalType"
            && projection.whenTrue.kind === "ready" && projection.whenFalse.kind === "ready"
            ? [[projection.check, node.checkType], [projection.extends, node.extendsType],
              [projection.whenTrue.type, node.trueType], [projection.whenFalse.type, node.falseType]] : null;
        if (operands === null) return throwInvariant(invariant("A dependent projection must be attached to its actual operator syntax."));
        if (projection.kind === "conditional") {
          const stop = admitTypePublicationStep(lowering.typeWork);
          if (stop !== null) return stop;
          if (projection.inferParameters.length !== inferParameters.length)
            return throwInvariant(invariant("A conditional projection must retain all actual extends inference parameters."));
          for (let index = 0; index < inferParameters.length; ++index) {
            if (index !== 0) {
              const charged = admitTypePublicationStep(lowering.typeWork);
              if (charged !== null) return charged;
            }
            const binder = projection.inferParameters[index];
            if (binder?.module !== lowering.raw.module || binder.node !== inferParameters[index])
              return throwInvariant(invariant("A conditional projection must retain its actual ordered extends inference parameters."));
          }
        }
        for (const [identity, operand] of operands) {
          const stop = admitTypePublicationStep(lowering.typeWork);
          if (stop !== null) return stop;
          const row = lowering.raw.types.types[identity];
          const component = row === undefined ? undefined : lowering.raw.types.components[row.component];
          const source = row?.authoredTypeNode;
          if (row?.id !== identity || source?.node !== operand.id || source.module !== lowering.raw.module
            || component?.root.module !== source.module || component.root.node !== source.node || component.path !== null)
            return throwInvariant(invariant(projection.kind === "indexed-access"
              ? "An indexed projection operand must retain its actual object or index child."
              : "A conditional projection operand must retain its actual checked child."));
        }
      }
      if (node.kind === "InferType" && form?.kind === "available"
        && (form.value.kind !== "parameter" || form.value.parameter.module !== lowering.raw.module
          || form.value.parameter.node !== node.typeParameter.id))
        return throwInvariant(invariant("An InferType annotation must retain its actual parameter type."));
      const numeric = node.kind === "LiteralType" ? numericTypeSpelling(node.literal) : null;
      if (numeric !== null) admitNumericAnnotation(lowering, node.id, { kind: "available", value: captured }, numeric);
      const typed = typeFactOf(lowering, { kind: "available", value: captured });
      const array = node.kind === "ArrayType" ? node
        : node.kind === "TypeOperator" && node.operator === "ReadonlyKeyword" && node.type.kind === "ArrayType" ? node.type : null;
      if (typed.kind !== "complete" || typed.value.kind !== "available" || form?.kind !== "available" || array === null)
        return typed;
      const application = form.value;
      if ((application.kind !== "declared" && application.kind !== "merged-interface-dependency")
        || application.nativeArrayReadonly === null) return typed;
      const store = lowering.nativeArrayReferences;
      const setup = admitTypePublicationStep(lowering.typeWork, 1, store === null ? 3 : 2);
      if (setup !== null) return setup;
      const elementSource = lowering.authoredTypes.get(array.elementType.id)?.type;
      if (elementSource === undefined) return throwInvariant(invariant("A native array retains its actual checked element annotation."));
      const declarations: DefId[] = [];
      if (application.kind === "declared") {
        const read = admitTypePublicationStep(lowering.typeWork);
        if (read !== null) return read;
        declarations.push(lowering.deps.definitionOf(application.declaration));
      } else {
        const group = application.group.evidence.declarations;
        for (let position = 0; position < group.length; ++position) {
          const read = admitTypePublicationStep(lowering.typeWork);
          if (read !== null) return read;
          const declaration = group[position];
          if (declaration === undefined) return throwInvariant(invariant("A native array retains its complete checked declaration group."));
          declarations.push(lowering.deps.definitionOf(declaration));
        }
      }
      const references = store ?? (lowering.nativeArrayReferences = new Map());
      references.set(node.id, declarations);
      return typed;
    },
    numericLiteral: (type, spelling, kind) => {
      if (type.kind === "unavailable") return kind === "number" ? captureNumericLiteral(lowering.deps.literalCapture, spelling)
        : captureBigintLiteral(lowering.deps.literalCapture, spelling);
      const checked = readType(lowering.deps.types, type.value);
      if (checked.kind !== "literal" || checked.value.kind !== kind)
        return throwInvariant(invariant("A numeric annotation must have its actual checked numeric singleton type."));
      return { kind: "complete", value: checked.value };
    },
    numericOperand: node => {
      const raw = lowering.views.get(node.id)?.read;
      if (raw === undefined) return throwInvariant(invariant("A signed annotation requires its actual numeric operand."));
      admitNumericAnnotation(lowering, node.id, raw, { token: node.text, origin: node.origin });
      return typeFactOf(lowering, raw);
    },
    signature: node => {
      const rows = lowering.associations.get(node)?.advertised;
      const selected = rows?.[0];
      if (rows?.length !== 1 || selected === undefined)
        return throwInvariant(invariant("A bodyless callable header requires its actual single checked signature association."));
      return signatureOf(lowering, selected);
    },
    callableTypeEndpoints: (node, owner, type) => lowerCallableTypeEndpoints(lowering, node, owner, type),
    expression: node => expression(lowering, node),
    prepareNameExpression: (node, owner, typeOf) => isExpression(node)
      ? completeExpression(lowering, node, owner, typeOf, "declaration-name") : { kind: "complete", value: undefined },
    property: node => {
      const paid = admitTypePublicationStep(lowering.typeWork);
      if (paid !== null) return paid;
      const row = lowering.propertyNames.get(node.id);
      if (row === undefined) return throwInvariant(invariant("A computed property requires its actual captured property-key state."));
      if (row.selected.kind !== "available") return { kind: "complete", value: { key: row.selected, directGlobalSymbol: false } };
      const key = row.selected.value;
      if (key === null) return { kind: "complete", value: { directGlobalSymbol: false,
        key: { kind: "unavailable", reason: "missing-original-component", causes: [] } } };
      if (key.kind === "numeric") {
        const actual = node.expression.origin;
        if (key.origin.module !== actual.module || key.origin.start !== actual.start || key.origin.length !== actual.length)
          return throwInvariant(invariant("A computed numeric property requires its actual name expression source."));
      }
      const lowered = lowerMemberKey(lowering, key);
      return lowered.kind === "complete" ? { kind: "complete", value: {
        key: { kind: "available", value: lowered.value }, directGlobalSymbol: key.kind === "symbol" && key.directGlobalSymbol,
      } } : lowered;
    },
  };
}

function expression(lowering: Lowering, node: Hir.Expression<Syntax>): Hir.Expression<Checked> {
  return lowering.expressions.get(node.id) ?? throwInvariant(invariant("An expression is not completed before its containing node."));
}

function retainArrayMember(lowering: Lowering, node: Hir.PropertyAccessExpression<Checked> | Hir.ElementAccessExpression<Checked>,
  selected: RawPropertyUse, form: RawTypeForm | null, readOrigins: readonly MemberOrigin[],
  writeOrigins: readonly MemberOrigin[]): ConversionResult<void> {
  if (selected.nativeExtent !== null || form === null
    || (form.kind !== "declared" && form.kind !== "merged-interface-dependency") || form.nativeArrayReadonly === null)
    return { kind: "complete", value: undefined };
  const prior = admitTypePublicationStep(lowering.typeWork, 1, lowering.nativeArraySelections === null ? 4 : 3);
  if (prior !== null) return prior;
  const read = readOrigins.length === 1 && readOrigins[0]?.kind === "declared" ? readOrigins[0].declaration : null;
  const write = writeOrigins.length === 1 && writeOrigins[0]?.kind === "declared" ? writeOrigins[0].declaration : null;
  const access = selected.access;
  if (access === "delete" || (access !== "write" && read === null) || (access !== "read" && write === null))
    return throwInvariant(invariant("A selected native array member requires its actual declared access arms."));
  const arms: NativeArrayMemberSource["arms"] = read === null
    ? { access: "write", write: write ?? throwInvariant(invariant("A writable selection requires its declaration.")) }
    : write === null ? { access: "read", read } : { access: "read-write", read, write };
  if (arms.access !== access)
    return throwInvariant(invariant("A selected native array member retains its exact access and sole actual local argument."));
  return withNativeArrayApplication(lowering, form, selected.receiverType, selected.receiver, (application, carrier, element, readonly) => {
    const selections = lowering.nativeArraySelections ??= new Map();
    selections.set(node.id, { role: "member", node, application, carrier, element, readonly, arms });
  });
}

function retainArrayIterator(lowering: Lowering, node: Hir.ForOfStatement<Checked>, original: RawIterationSelection | null): ConversionResult<Hir.ForOfStatement<Checked>> {
  if (original === null) return { kind: "complete", value: node };
  const mechanismRead = admitTypePublicationStep(lowering.typeWork);
  if (mechanismRead !== null) return mechanismRead;
  const checked = node.tsonic.iteration;
  if (checked.kind !== "available") return throwInvariant(invariant("A qualified iteration needs its actual completed selection."));
  const { mechanism, iterable } = checked.value;
  if (mechanism.kind !== "synchronous-iterator-protocol" || mechanism.execution.kind !== "selected")
    return { kind: "complete", value: node };
  const typeRead = admitTypePublicationStep(lowering.typeWork);
  if (typeRead !== null) return typeRead;
  if (readType(lowering.deps.types, iterable).kind !== "array") return { kind: "complete", value: node };
  const paid = admitTypePublicationStep(lowering.typeWork, 5, lowering.nativeArraySelections === null ? 4 : 3);
  if (paid !== null) return paid;
  const source = lowering.raw.types.types[original.iterable];
  const component = source === undefined ? undefined : lowering.raw.types.components[source.component];
  const receiver = { module: lowering.raw.module, node: node.expression.id };
  const form = source?.form;
  if (source?.id !== original.iterable || component?.path !== null || !sameSource(component.root, receiver)
    || form?.kind !== "available" || (form.value.kind !== "declared" && form.value.kind !== "merged-interface-dependency"))
    return throwInvariant(invariant("A native iterator acquisition needs the actual checked operand application."));
  const declaration = mechanism.execution.acquire.declaration.owner;
  return withNativeArrayApplication(lowering, form.value, original.iterable, receiver, (application, carrier, element, readonly) => {
    const selections = lowering.nativeArraySelections ??= new Map();
    selections.set(node.id, { role: "iterator-acquire", node, application, carrier, element, readonly, declaration });
    return node;
  });
}

function checkedProperty(lowering: Lowering, node: Hir.PropertyAccessExpression<Syntax>, value: Hir.CheckedValue,
  access: "read" | "write" | "read-write", selected: {
  readonly key: Hir.CapturedFact<MemberKey>;
  readonly origins: Hir.CapturedFact<readonly MemberOrigin[]>;
  readonly accessor: Hir.CapturedFact<Hir.HirApplication | null>;
  readonly place: Hir.CapturedFact<Hir.HirStoragePlace>;
  readonly extent: Extract<Hir.CheckedMember, { readonly role: "array-extent" | "string-extent" }> | null;
  readonly staticFamilyQualifier: Hir.CheckedStaticFamilyQualifier | null;
}): Hir.PropertyAccessExpression<Checked> {
  const name = node.name;
  const text = name.text;
  if (selected.key.kind === "available" && (name.kind === "PrivateIdentifier"
    ? selected.key.value.kind !== "private" || selected.key.value.name !== text
    : selected.key.value.kind === "private"))
    return throwInvariant(invariant("A private selection retains its actual authored name."));
  const core = selected.extent?.core ?? coreOf(lowering, node.id);
  const tsonic: Hir.CheckedMember = selected.extent ?? (access === "read"
    ? { core, origins: selected.origins, accessor: selected.accessor, staticFamilyQualifier: selected.staticFamilyQualifier, role: "value", value }
    : { core, origins: selected.origins, accessor: selected.accessor, staticFamilyQualifier: selected.staticFamilyQualifier,
      role: "assignment-target", views: value.views, access, place: selected.place });
  return { ...headerOf(node), kind: node.kind, expression: expression(lowering, node.expression),
    questionDotToken: node.questionDotToken === null ? null : token(node.questionDotToken),
    name: { ...headerOf(name), kind: name.kind, text,
      tsonic: { core: coreOf(lowering, name.id), role: "property-name", key: selected.key, origins: selected.origins } },
    tsonic };
}

function memberUse(lowering: Lowering, node: Hir.PropertyAccessExpression<Syntax> | Hir.ElementAccessExpression<Syntax>, value: Hir.CheckedValue,
  access: "read" | "write" | "read-write"): ConversionResult<Hir.PropertyAccessExpression<Checked> | Hir.ElementAccessExpression<Checked>> {
  const readFact = value.views.read;
  const selected = lowering.memberUses.get(node.id);
  const missing: Hir.CapturedFact<never> = readFact.kind === "unavailable" && readFact.reason === "checker-error" ? readFact
    : { kind: "unavailable", reason: "not-provided", causes: [] };
  if (selected === undefined) {
    if (node.kind !== "PropertyAccessExpression") return throwInvariant(invariant("An element member requires its actual selected property."));
    return { kind: "complete", value: checkedProperty(lowering, node, value, access,
      { key: missing, origins: missing, accessor: missing, place: missing, extent: null, staticFamilyQualifier: null }) };
  }
  if (selected.kind === "namespace-call") {
    if (node.kind !== "PropertyAccessExpression" || node.questionDotToken !== null || node.name.kind !== "Identifier"
      || node.name.text !== selected.name || access !== "read" || node.expression.kind !== "Identifier"
      || !sameSource(selected.receiver, { module: lowering.raw.module, node: node.expression.id }))
      return throwInvariant(invariant("A namespace call must retain its own dot export and actual qualifier."));
    const room = admitTypePublicationStep(lowering.typeWork, 4 + selected.name.length, 5);
    if (room !== null) return room;
    const origins: MemberOrigin[] = [];
    for (let index = 0; index < selected.declarations.length; index += 1) {
      const row = admitTypePublicationStep(lowering.typeWork, 1, 1);
      if (row !== null) return row;
      const declaration = selected.declarations[index];
      if (declaration === undefined || sourceOccurrence(lowering.deps, declaration)?.kind !== "FunctionDeclaration")
        return throwInvariant(invariant("A namespace call retains every actual source export declaration."));
      origins.push({ kind: "declared", declaration: lowering.deps.definitionOf(declaration) });
    }
    if (origins.length === 0 || readFact.kind !== "available")
      return throwInvariant(invariant("A namespace export has an actual callable read and declaration group."));
    lowering.memberUses.delete(node.id);
    return { kind: "complete", value: checkedProperty(lowering, node, value, access, {
      key: { kind: "available", value: { kind: "text", value: selected.name } }, origins: { kind: "available", value: origins },
      accessor: { kind: "available", value: null }, place: missing, extent: null, staticFamilyQualifier: null,
    }) };
  }
  if (selected.kind !== "property") return throwInvariant(invariant("An enum member is not a structural property use."));
  if (selected.receiver.module !== lowering.raw.module || selected.receiver.node !== node.expression.id
    || selected.access !== access || selected.optionalChain !== node.flags.includes("OptionalChain")
    || node.questionDotToken !== null && !selected.optionalChain || selected.arms.length !== 1)
    throw new TypeError("front: a member use requires its actual receiver, access and selected arm");
  if (node.kind === "ElementAccessExpression") {
    const paid = admitTypePublicationStep(lowering.typeWork, 2);
    if (paid !== null) return paid;
    if (!sameSource(selected.key, { module: lowering.raw.module, node: node.argumentExpression.id }) || selected.nativeExtent !== null)
      return throwInvariant(invariant("A named bracket access requires its actual executable key."));
  } else if (selected.key !== null) return throwInvariant(invariant("A dot selection does not have an executable key."));
  const arm = selected.arms[0];
  if (arm === undefined || arm.kind === "index" || arm.receiver !== selected.receiverComponent)
    throw new TypeError("front: a property use requires its actual selected member arm");
  const receiverRow = lowering.raw.types.types[selected.receiverType];
  if (receiverRow?.component !== arm.receiver)
    throw new TypeError("front: a selected member use must name its genuine receiver type");
  const component = lowering.raw.types.components[selected.receiverComponent];
  if (component?.root.module !== selected.receiver.module || component.root.node !== selected.receiver.node || component.path !== null)
    throw new TypeError("front: a selected member must retain its actual receiver component");
  const primary = selected.selectedDeclaration;
  let member: RawMemberHeader;
  let mappedHeader: MemberInventoryEntry | null = null;
  if (arm.kind === "mapped") {
    const admitted = admitTypePublicationStep(lowering.typeWork, 4);
    if (admitted !== null) return admitted;
    const form = receiverRow.form;
    const table = form.kind === "available" && form.value.kind === "structure" ? lowering.raw.types.members[form.value.inventory] : undefined;
    if (table?.component !== arm.receiver || primary !== null || selected.selectedDeclarations.length !== 0
      || selected.readDeclarations.length !== 0 || selected.writeDeclarations.length !== 0
      || selected.nativeExtent !== null || selected.staticFamilyQualifier !== null)
      throw new TypeError("front: a mapped member requires its actual structural receiver inventory");
    const ordinal = arm.member;
    const mapped = Number.isSafeInteger(ordinal) && ordinal >= 0 ? table.members[ordinal] : undefined;
    if (mapped?.readKind !== "mapped") throw new TypeError("front: a mapped member must select a mapped receiver slot");
    const spelling = node.kind === "PropertyAccessExpression" && node.name.kind === "Identifier" ? node.name.text : null;
    const selectedName = arm.name;
    const slotName = mapped.name;
    const names = admitTypePublicationStep(lowering.typeWork, 1 + selectedName.length + slotName.length + (spelling?.length ?? 0));
    if (names !== null) return names;
    if (selectedName !== slotName || spelling !== null && spelling !== slotName)
      throw new TypeError("front: a mapped member ordinal must name the selected key");
    member = mapped;
    const header = lowerMemberHeader(lowering, member, arm.receiver, lowering.typeWork);
    if (!("key" in header)) return header;
    mappedHeader = header;
  } else {
    member = arm.member;
    if (primary === null) {
      const spelling = node.kind === "PropertyAccessExpression" && node.name.kind === "Identifier" ? node.name.text : null;
      const names = admitTypePublicationStep(lowering.typeWork, 2 + member.name.length + (spelling?.length ?? 0));
      if (names !== null) return names;
      if (member.key.kind !== "text" || member.name !== member.key.value || spelling !== null && member.name !== spelling)
        return throwInvariant(invariant("A shared property must retain its actual selected name."));
    }
    const hasSource = primary === null
      ? receiverRow.form.kind === "available" && receiverRow.form.value.kind === "union" && access === "read"
        && member.declarations.length > 1 && selected.readDeclarations.length === member.declarations.length
        && member.readKind === "property" && selected.nativeExtent === null && selected.staticFamilyQualifier === null
      : member.declarations.some(declaration => declaration.module === primary.module && declaration.node === primary.node);
    if (!hasSource
      || selected.selectedDeclarations.length !== member.declarations.length || selected.selectedDeclarations.some((declaration, index) => {
        const actual = member.declarations[index];
        return actual?.module !== declaration.module || actual.node !== declaration.node
          || primary === null && !sameSource(selected.readDeclarations[index], declaration);
      }))
      throw new TypeError("front: a selected member must retain its exact original declaration inventory");
  }
  const actualOrigins = (mode: "read" | "write", type: RawTypeId | null, declarations: readonly RawNodeRef[]): readonly MemberOrigin[] => {
    const originals = arm.kind === "member" ? mode === "read" ? arm.readDeclarations : arm.writeDeclarations : declarations;
    if (access !== mode && access !== "read-write") {
      if (type !== null || declarations.length !== 0 || originals.length !== 0)
        throw new TypeError("front: a member use cannot include an unselected access arm");
      return [];
    }
    const row = type === null ? undefined : lowering.raw.types.types[type];
    const found = row?.component === null || row?.component === undefined ? undefined : lowering.raw.types.components[row.component];
    if (found?.root.module !== selected.occurrence.module || found.root.node !== selected.occurrence.node || found.path !== null
      || arm.kind === "member" && (declarations.length === 0 || declarations.length !== originals.length))
      throw new TypeError("front: a selected member arm requires its actual type component and declarations");
    if (mappedHeader !== null) {
      const origins = mode === "read" ? mappedHeader.readOrigins : mappedHeader.writeOrigins;
      if (origins.length === 0) throw new TypeError("front: a mapped member requires the selected access origin");
      return origins;
    }
    return declarations.map((declaration, index): MemberOrigin => {
      const original = originals[index];
      const captured = member.origins.find(origin => {
        if (origin.kind !== "declaration" && origin.kind !== "source-member") return false;
        const reference = origin.kind === "declaration" ? origin.declaration : origin.occurrence;
        const selectedReadonlyWrite = mode === "write" && member.readonly && member.readKind === "property"
          && origin.kind === "declaration" && sameSource(primary, declaration);
        return (origin.access === mode || selectedReadonlyWrite)
          && reference.module === declaration.module && reference.node === declaration.node;
      });
      if (original?.module !== declaration.module || original.node !== declaration.node || captured === undefined)
        throw new TypeError("front: member origins must retain the exact selected receiver declarations");
      return lowerMemberOrigin(lowering.deps, captured);
    });
  };
  const readOrigins = actualOrigins("read", selected.read, selected.readDeclarations);
  const writeOrigins = actualOrigins("write", selected.write, selected.writeDeclarations);
  const key: ConversionResult<MemberKey> = mappedHeader === null ? lowerMemberKey(lowering, member.key)
    : { kind: "complete", value: mappedHeader.key };
  if (key.kind !== "complete") return key;
  let extent: Extract<Hir.CheckedMember, { readonly role: "array-extent" | "string-extent" }> | null = null;
  if (selected.nativeExtent !== null) {
    if (access !== "read" || selected.callCallee
      || readFact.kind !== "available" && (readFact.reason !== "checker-error" || readFact.causes.length === 0)
      || key.value.kind !== "text"
      || primary === null || selected.readDeclarations.length !== 1 || !sameSource(selected.readDeclarations[0], primary))
      return throwInvariant(invariant("A native extent retains its actual selected read declaration."));
    if (selected.nativeExtent === "array-extent") {
      const representation = typeFactOf(lowering, { kind: "available", value: selected.receiverType });
      if (representation.kind !== "complete") return representation;
      if (representation.value.kind !== "available" || readType(lowering.deps.types, representation.value.value).kind !== "array")
        return throwInvariant(invariant("A native extent read retains its actual array receiver."));
    }
    extent = { core: coreOf(lowering, node.id), role: selected.nativeExtent, value,
      selectedMember: { owner: lowering.deps.definitionOf(primary), node: primary.node } };
  }
  let place: Hir.CapturedFact<Hir.HirStoragePlace> = missing;
  if (access !== "read") {
    const write = selected.write;
    if (write === null) return throwInvariant(invariant("A selected member assignment requires its actual write type."));
    const written = typeFactOf(lowering, { kind: "available", value: write });
    if (written.kind !== "complete") return written;
    const read: ConversionResult<Hir.CapturedFact<TyId>> = selected.read === null
      ? { kind: "complete", value: { kind: "unavailable", reason: "not-provided", causes: [] } }
      : typeFactOf(lowering, { kind: "available", value: selected.read });
    if (read.kind !== "complete") return read;
    const initialization = member.readonly && member.readKind === "property";
    if (initialization) {
      const paid = admitTypePublicationStep(lowering.typeWork);
      if (paid !== null) return paid;
    }
    place = { kind: "available", value: { base: { kind: "receiver", node: node.expression.id },
      step: { kind: "member", key: key.value, origins: writeOrigins, ...(initialization ? { initialization: true } : null) },
      read: read.value, write: written.value } };
  }
  lowering.memberUses.delete(node.id);
  const accessor = readOrigins.length !== 0 && member.readKind === "accessor"
    || selected.writeDeclarations.some(declaration => member.setters.some(setter => setter.module === declaration.module && setter.node === declaration.node));
  const origins = { kind: "available", value: access === "write" ? writeOrigins : readOrigins } satisfies Hir.CapturedFact<readonly MemberOrigin[]>;
  const application: Hir.CapturedFact<Hir.HirApplication | null> = accessor
    ? { kind: "unavailable", reason: "incomplete-association", causes: [] } : { kind: "available", value: null };
  let staticFamilyQualifier: Hir.CheckedStaticFamilyQualifier | null = null;
  const family = selected.staticFamilyQualifier;
  if (family !== null) {
    const paid = admitTypePublicationStep(lowering.typeWork, 5, 1);
    if (paid !== null) return paid;
    const terminal = family.terminal;
    const captured = lowering.expressions.get(terminal.node);
    if (terminal.module !== lowering.raw.module || captured?.kind !== "Identifier" || captured.tsonic.role !== "value"
      || receiverRow.form.kind !== "available" || receiverRow.form.value.kind !== "intersection" || extent !== null)
      return throwInvariant(invariant("A static family qualifier must retain its actual checked name and original receiver type."));
    staticFamilyQualifier = { terminal: terminal.node, valueDeclaration: lowering.deps.definitionOf(family.valueDeclaration),
      variant: lowering.deps.definitionOf(family.variant), typeArgumentCount: family.typeArgumentCount };
  }
  let actual: Hir.PropertyAccessExpression<Checked> | Hir.ElementAccessExpression<Checked>;
  if (node.kind === "PropertyAccessExpression") actual = checkedProperty(lowering, node, value, access,
    { key: { kind: "available", value: key.value }, origins, accessor: application, place, extent, staticFamilyQualifier });
  else {
    const core = coreOf(lowering, node.id);
    const common = { core, key: key.value, origins, accessor: application, staticFamilyQualifier };
    const tsonic: Hir.CheckedElement = access === "read" ? { ...common, role: "value", value }
      : { ...common, role: "assignment-target", views: value.views, access, place };
    actual = { ...headerOf(node), kind: node.kind, questionDotToken: node.questionDotToken === null ? null : token(node.questionDotToken), expression: expression(lowering, node.expression),
      argumentExpression: expression(lowering, node.argumentExpression), tsonic };
  }
  const captured = receiverRow.form;
  const retained = retainArrayMember(lowering, actual, selected,
    captured.kind === "available" ? captured.value : null, readOrigins, writeOrigins);
  return retained.kind === "complete" ? { kind: "complete", value: actual } : retained;
}

function indexedUse(lowering: Lowering, node: Hir.ElementAccessExpression<Syntax>, value: Hir.CheckedValue):
  ConversionResult<Hir.CheckedElement> {
  const access = lowering.assignmentTargets.get(node.id) ?? "read";
  const selected = lowering.memberUses.get(node.id);
  const missing: Hir.CapturedFact<never> = value.views.read.kind === "unavailable" && value.views.read.reason === "checker-error"
    ? value.views.read : { kind: "unavailable", reason: "not-provided", causes: [] };
  let origins: Hir.CapturedFact<readonly MemberOrigin[]> = missing;
  let accessor: Hir.CapturedFact<Hir.HirApplication | null> = missing;
  let place: Hir.CapturedFact<Hir.HirStoragePlace> = missing;
  if (selected !== undefined) {
    const expected = (node: NodeId): RawNodeRef => ({ module: lowering.raw.module, node });
    const components = lowering.raw.types.components;
    const types = lowering.raw.types.types;
    if (selected.kind !== "property" || selected.nativeExtent !== null || selected.access !== access || selected.optionalChain
      || !sameSource(selected.occurrence, expected(node.id)) || !sameSource(selected.receiver, expected(node.expression.id))
      || !sameSource(selected.key, expected(node.argumentExpression.id)) || selected.arms.length !== 1)
      return throwInvariant(invariant("An indexed access requires its actual checked role and operand occurrences."));
    const [arm] = selected.arms;
    if (arm?.kind !== "index" || arm.receiver !== selected.receiverComponent
      || types[selected.receiverType]?.component !== arm.receiver || !sameSource(components[arm.receiver]?.root, selected.receiver)
      || !sameSource(components[arm.key]?.root, expected(node.argumentExpression.id))
      || (selected.read === null ? arm.read !== null : types[selected.read]?.component !== arm.read)
      || (selected.write === null ? arm.write !== null : types[selected.write]?.component !== arm.write))
      return throwInvariant(invariant("An indexed access requires its actual selected index declaration and components."));
    let tupleStorage: Hir.CapturedFact<TyId> | null = null;
    if (arm.selection.kind === "tuple-element") {
      if (arm.selection.declarations.length !== 0 || selected.selectedDeclaration !== null)
        return throwInvariant(invariant("A positional tuple selection is not an index-signature declaration."));
      const receiver = typeFactOf(lowering, { kind: "available", value: selected.receiverType });
      if (receiver.kind !== "complete") return receiver;
      if (receiver.value.kind === "available") {
        const paid = admitTypePublicationStep(lowering.typeWork, 2);
        if (paid !== null) return paid;
        const product = readType(lowering.deps.types, receiver.value.value);
        const slot = product.kind === "tuple" ? product.elements[arm.selection.index] : undefined;
        if (slot === undefined) return throwInvariant(invariant("A checked tuple index requires its actual receiver slot."));
        tupleStorage = { kind: "available", value: slot.type };
        origins = { kind: "available", value: [] };
      } else {
        tupleStorage = receiver.value;
        origins = receiver.value;
      }
    } else {
      const selection = arm.selection;
      if ((selection.kind !== "index-signature" && selection.kind !== "array-element") || selection.declarations.length !== 1
        || selected.selectedDeclaration === null || !sameSource(selection.declarations[0], selected.selectedDeclaration))
        return throwInvariant(invariant("An indexed access requires its actual selected declaration."));
      origins = { kind: "available", value: [{ kind: "declared", declaration: lowering.deps.definitionOf(selected.selectedDeclaration) }] };
    }
    accessor = { kind: "available", value: null };
    if (access !== "read") {
      if (selected.write === null)
        return throwInvariant(invariant("A selected indexed write needs its actual writable domain."));
      const written = typeFactOf(lowering, { kind: "available", value: selected.write });
      if (written.kind !== "complete") return written;
      if (written.value.kind === "unavailable" && written.value.reason === "checker-error") place = written.value;
      else if (tupleStorage?.kind === "unavailable") place = tupleStorage;
      else {
        if (arm.readonly) return throwInvariant(invariant("A selected indexed write needs its actual writable domain."));
        const read: ConversionResult<Hir.CapturedFact<TyId>> = selected.read === null
          ? { kind: "complete", value: { kind: "unavailable", reason: "not-provided", causes: [] } }
          : typeFactOf(lowering, { kind: "available", value: selected.read });
        if (read.kind !== "complete") return read;
        place = { kind: "available", value: { base: { kind: "receiver", node: node.expression.id },
          step: { kind: "index", expression: node.argumentExpression.id },
          read: tupleStorage !== null && read.value.kind === "available" ? tupleStorage : read.value,
          write: tupleStorage !== null && written.value.kind === "available" ? tupleStorage : written.value } };
      }
    }
    lowering.memberUses.delete(node.id);
  }
  const core = coreOf(lowering, node.id);
  return { kind: "complete", value: access === "read" ? { core, origins, accessor, staticFamilyQualifier: null, role: "value", value }
    : { core, origins, accessor, staticFamilyQualifier: null, role: "assignment-target", views: value.views, access, place } };
}

type FieldSelectorContext = {
  readonly kind: "layout-selector";
  readonly role: LayoutSelectorRole;
  readonly use: RawPropertyUse;
};

type ExpressionContext = "execution" | "declaration-name" | FieldSelectorContext;

function selectorBindings(lowering: Lowering, selected: RawPropertyUse, owner: TyId): ConversionResult<BindingVector> {
  const captured = lowering.raw.types.types[selected.receiverType]?.form;
  const type = readType(lowering.deps.types, owner);
  if (captured?.kind !== "available") return throwInvariant(invariant("A field selector requires the checked receiver type."));
  const classBindings: TypeBinding[] = [];
  if (captured.value.kind === "declared" && type.kind === "declared") {
    const { declaration, parameters } = captured.value;
    const selectedDeclaration = selected.selectedDeclaration;
    const path = selectedDeclaration === null ? null : decodeDefId(lowering.deps.definitionOf(selectedDeclaration));
    if (path?.kind !== "decoded" || path.value.segments.length === 0 ||
      encodeDefId({ module: path.value.module, segments: path.value.segments.slice(0, -1) }) !== type.definition ||
      lowering.deps.definitionOf(declaration) !== type.definition || parameters.length !== type.arguments.length)
      return throwInvariant(invariant("A field selector requires its actual declared member scope and bound receiver arguments."));
    for (let index = 0; index < parameters.length; index += 1) {
      const stop = admitTypePublicationStep(lowering.typeWork);
      if (stop !== null) return stop;
      const parameter = parameters[index];
      const argument = type.arguments[index];
      if (parameter === undefined || argument === undefined)
        return throwInvariant(invariant("A declared receiver must retain its complete argument vector."));
      classBindings.push({ kind: "bound", parameter: lowering.deps.definitionOf(parameter), type: argument });
    }
    return { kind: "complete", value: { classBindings, methodBindings: [], capturedBindings: [],
      selfBindings: [{ kind: "bound", owner: type.definition, type: owner }] } };
  }
  if (captured.value.kind !== "structure" || type.kind !== "shape")
    return throwInvariant(invariant("A physical member selection requires its actual declared or structural receiver."));
  return { kind: "complete", value: { classBindings, methodBindings: [], capturedBindings: [], selfBindings: [] } };
}

function buildFieldSelector(lowering: Lowering, node: Hir.ArrowFunction<Syntax>, typeOf: TypeReader,
  context: FieldSelectorContext): ConversionResult<Hir.ArrowFunction<Checked>> {
  const source = readLayoutSelector<Syntax, NonNullable<ReturnType<typeof admitTypePublicationStep>>>(node,
    work => admitTypePublicationStep(lowering.typeWork, work));
  if (source.kind === "resource-stop") return source.stop;
  if (source.kind !== "complete") return throwInvariant(invariant("A field selector requires its actual admitted arrow syntax."));
  const { formal, access, receiver } = source.value;
  const { role, use } = context;
  const { selector, call } = role;
  const body = lowering.bodyOf.get(call.node);
  if (body === undefined || lowering.bodyOf.get(node.id) !== body || node.parent !== selector.parent
    || selector.expression.node !== node.id || selector.formal.node !== formal.id || selector.access.node !== access.id
    || selector.receiver.node !== receiver.id || !sameSource(selector.access, use.occurrence) || !sameSource(selector.receiver, use.receiver))
    return throwInvariant(invariant("A field selector must retain the exact syntax and member association of its actual call."));
  const definition = definitionOf(lowering, node.id);
  const formalDefinition = definitionOf(lowering, formal.id);
  const path = decodeDefId(definition);
  if (path.kind !== "decoded" || path.value.segments.length === 0)
    return throwInvariant(invariant("A field selector must belong to its actual enclosing declaration."));
  const member = expression(lowering, access);
  if (member.kind !== "PropertyAccessExpression" || member.tsonic.role !== "value"
    || member.expression.kind !== "Identifier" || member.expression.tsonic.role !== "value" || member.name.kind !== "Identifier"
    || member.name.tsonic.role !== "property-name" || member.name.tsonic.key.kind !== "available" || member.tsonic.origins.kind !== "available"
    || member.tsonic.accessor.kind !== "available" || member.tsonic.accessor.value !== null
    || member.expression.tsonic.resolution.kind !== "declarations" || member.expression.tsonic.resolution.definitions.length !== 1
    || member.expression.tsonic.resolution.definitions[0] !== formalDefinition || use.selectedDeclaration === null)
    return throwInvariant(invariant("A field selector must read the actual stored member on its own declaration-only formal."));
  const owner = member.expression.tsonic.value.views.read;
  const value = member.tsonic.value.views.read;
  if (owner.kind !== "available" || value.kind !== "available") return throwInvariant(invariant("A field selector requires both actual selected types."));
  const bindings = selectorBindings(lowering, use, owner.value);
  if (bindings.kind !== "complete") return bindings;
  const parameters = lowerCheckedParameters(declarationLowering(lowering), node.parameters, definition, typeOf);
  if (parameters.kind !== "complete") return parameters;
  const views = checkerViewsOf(lowering, node.id);
  if (views.kind !== "complete") return views;
  const result = node.type === null ? null : typeOf(node.type, definition);
  if (result !== null && result.kind !== "complete") return result;
  const selectedDeclarations: DefId[] = [];
  for (const declaration of use.selectedDeclarations) {
    const stop = admitTypePublicationStep(lowering.typeWork);
    if (stop !== null) return stop;
    selectedDeclarations.push(lowering.deps.definitionOf(declaration));
  }
  const parent = encodeDefId({ module: path.value.module, segments: path.value.segments.slice(0, -1) });
  return { kind: "complete", value: { ...headerOf(node), kind: node.kind, modifiers: null, typeParameters: null, parameters: parameters.value,
    type: result?.value ?? null, fullSignature: null, asteriskToken: null, body: member, equalsGreaterThanToken: token(node.equalsGreaterThanToken),
    tsonic: { core: coreOf(lowering, node.id), definition, parent, attributes: [], memory: memoryOf(lowering, node.id),
      role: "layout-selector", call: { body, node: call.node }, views: views.value, formal: { owner: formalDefinition, node: formal.id },
      selection: { body, node: access.id }, ownerType: owner.value, valueType: value.value,
      member: { key: member.name.tsonic.key.value, origins: member.tsonic.origins.value, selectedDeclarations,
        primary: lowering.deps.definitionOf(use.selectedDeclaration), bindings: bindings.value } } } };
}

function buildExpression(lowering: Lowering, node: Hir.Expression<Syntax>, owner: DefId,
  typeOf: TypeReader, context: ExpressionContext): ConversionResult<Hir.Expression<Checked>> {
  if (node.kind === "ExcludedExpression")
    return { kind: "complete", value: { ...headerOf(node), kind: node.kind, form: node.form, tsonic: null } };
  if (node.kind === "ArrowFunction" && typeof context === "object")
    return buildFieldSelector(lowering, node, typeOf, context);
  if (node.kind === "Identifier") {
    const qualifier = lowering.enumQualifiers.get(node.id);
    if (qualifier !== undefined) {
      const resolved = resolutionOf(lowering, node.id, "value");
      if (resolved.kind !== "complete") return resolved;
      if (resolved.value.kind !== "declarations" && resolved.value.kind !== "binding")
        return throwInvariant(invariant("An enum qualifier must resolve to its actual declaration or binding."));
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, text: node.text,
        tsonic: { core: coreOf(lowering, node.id), role: "enum-qualifier", resolution: resolved.value,
          nominal: lowering.deps.definitionOf(qualifier) } } };
    }
  }
  const value = valueOf(lowering, node.id);
  if (value.kind !== "complete") return value;
  switch (node.kind) {
    case "ArrowFunction": case "FunctionExpression":
      return buildClosure(lowering, node, value.value);
    case "TrueKeyword": case "FalseKeyword": case "NullKeyword": case "ThisKeyword": case "SuperKeyword":
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind,
        tsonic: { core: coreOf(lowering, node.id), role: "value", value: value.value } } };
    case "StringLiteral": case "NoSubstitutionTemplateLiteral": {
      const tsonic: Hir.CheckedLiteral = { core: coreOf(lowering, node.id), role: "value", value: value.value,
        literal: { kind: "string", value: node.text } };
      const spelling = { ...headerOf(node), text: node.text, tokenFlags: node.tokenFlags, tsonic };
      return { kind: "complete", value: node.kind === "StringLiteral"
        ? { ...spelling, kind: node.kind }
        : { ...spelling, kind: node.kind, rawText: node.rawText, templateFlags: node.templateFlags } };
    }
    case "NumericLiteral": case "BigIntLiteral": {
      const kind = node.kind === "NumericLiteral" ? "number" : "bigint";
      const views = lowering.views.get(node.id);
      const raw = views?.read.kind === "available" ? lowering.raw.types.types[views.read.value]?.literal : undefined;
      const selected = raw?.kind === "available" ? raw.value : null;
      const authored = selected?.kind === kind && selected.value.kind === "authored" ? selected.value.literal : null;
      const read = value.value.views.read;
      const type = read.kind === "available" ? readType(lowering.deps.types, read.value) : null;
      if (authored === null || authored.token !== node.text || authored.origin.module !== node.origin.module
        || authored.origin.start !== node.origin.start || authored.origin.length !== node.origin.length
        || authored.origin.derived.length !== 0 || node.origin.derived.length !== 0
        || type?.kind !== "literal" || type.value.kind !== kind)
        return throwInvariant(invariant("A checked numeric literal must retain its actual authored token and exact type."));
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, text: node.text, tokenFlags: node.tokenFlags,
        tsonic: { core: coreOf(lowering, node.id), role: "value", value: value.value,
          literal: { ...type.value, token: authored.token } } } };
    }
    case "TypeOfExpression": {
      const subject = expression(lowering, node.expression);
      const numeric = numericBasesOf(lowering, subject.id);
      if (numeric.kind !== "complete") return numeric;
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, expression: subject,
        tsonic: { core: coreOf(lowering, node.id), ...value.value, numericBases: numeric.value } } };
    }
    case "ParenthesizedExpression": case "NonNullExpression": case "VoidExpression":
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, expression: expression(lowering, node.expression),
        tsonic: { core: coreOf(lowering, node.id), ...value.value } } };
    case "YieldExpression": {
      const subject = node.expression;
      const protocol = lowerDirectYield(lowering, owner, node.id, subject?.id ?? null);
      if (protocol.kind !== "complete") return protocol;
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, asteriskToken: null,
        expression: subject === null ? null : expression(lowering, subject), tsonic: { ...value.value, core: coreOf(lowering, node.id), protocol: protocol.value } } };
    }
    case "AwaitExpression": {
      const reached = admitTypePublicationStep(lowering.typeWork, 2);
      if (reached !== null) return reached;
      const fact = lowering.protocols?.get(node.id)?.fact;
      const subject = node.expression;
      let protocol: Hir.CheckedProtocol["protocol"];
      if (fact?.kind === "unavailable") protocol = fact;
      else if (fact?.value?.kind === "await") {
        const identity = admitTypePublicationStep(lowering.typeWork, 4);
        if (identity !== null) return identity;
        const { occurrence, operand } = fact.value;
        if (occurrence.module !== lowering.raw.module || occurrence.node !== node.id || operand.module !== occurrence.module || operand.node !== subject.id)
          return throwInvariant(invariant("An await must retain its own checked result and authored operand."));
        const selected = fact.value.completion;
        if (selected.kind === "unavailable") protocol = selected;
        else {
          const retained = admitTypePublicationStep(lowering.typeWork, 1, 2);
          if (retained !== null) return retained;
          const read = lowering.views.get(node.id)?.read;
          if (read?.kind !== "available" || selected.value !== read.value)
            return throwInvariant(invariant("An await must retain its own checked result and authored operand."));
          const result = value.value.views.read;
          if (result.kind === "unavailable") protocol = result;
          else {
            const route = lowerAwaitRoute(lowering, fact.value, () => lowering.views.get(subject.id)?.read);
            if (route.kind === "unavailable") protocol = route;
            else if (route.kind !== "complete") return route;
            else protocol = { kind: "available", value: { kind: "await", subject: subject.id, completion: result.value, route: route.value } };
          }
        }
      } else
        return throwInvariant(invariant("An await must retain the completion of its actual checked occurrence."));
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, expression: expression(lowering, subject),
        tsonic: { ...value.value, core: coreOf(lowering, node.id), protocol } } };
    }
    case "SpreadElement":
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, expression: expression(lowering, node.expression),
        tsonic: { core: coreOf(lowering, node.id), ...value.value, protocol: { kind: "unavailable", reason: "not-provided", causes: [] } } } };
    case "AsExpression": case "TypeAssertionExpression": case "SatisfiesExpression": {
      const target = typeOf(node.type, owner);
      if (target.kind !== "complete") return target;
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, expression: expression(lowering, node.expression),
        type: target.value, tsonic: { core: coreOf(lowering, node.id), ...value.value } } };
    }
    case "PrefixUnaryExpression": case "PostfixUnaryExpression": {
      const operand = expression(lowering, node.operand);
      const operator = prefixOperatorOf(node.operator);
      const core = coreOf(lowering, node.id);
      const update = operator === "++" || operator === "--";
      const leaf = update ? unparenthesizedExpression<Checked>(operand) : null;
      const target = (leaf?.kind === "Identifier" || leaf?.kind === "PropertyAccessExpression"
        || leaf?.kind === "ElementAccessExpression" && "key" in leaf.tsonic)
        && leaf.tsonic.role === "assignment-target" && leaf.tsonic.access === "read-write"
        ? leaf.tsonic.place : null;
      const checked = { core, value: value.value };
      const tsonic: Hir.CheckedUnary = !update ? { ...checked, role: "value" } : {
        ...checked, role: "update", target: target ?? throwInvariant(invariant("An update requires its actual selected read-write target.")),
      };
      const syntax = { ...headerOf(node), operand, tsonic };
      return node.kind === "PostfixUnaryExpression"
        ? { kind: "complete", value: { ...syntax, kind: node.kind, operator: node.operator } }
        : { kind: "complete", value: { ...syntax, kind: node.kind, operator: node.operator } };
    }
    case "Identifier": {
      const resolved = resolutionOf(lowering, node.id, "value");
      if (resolved.kind !== "complete") return resolved;
      const resolution = resolved.value;
      const access = lowering.assignmentTargets.get(node.id);
      if (access !== undefined) {
        const place = value.value.place;
        let target: Hir.CapturedFact<Hir.HirStoragePlace>;
        if (place.kind === "unavailable") target = place;
        else {
          const selected = place.value;
          if (selected === null) throw new TypeError("front: an assignment target requires its actual captured storage place");
          target = { kind: "available", value: selected };
        }
        return { kind: "complete", value: { ...headerOf(node), kind: "Identifier", text: node.text,
          tsonic: { core: coreOf(lowering, node.id), role: "assignment-target", resolution, views: value.value.views, place: target, access } } };
      }
      const guards = resolution.kind === "local" ? lowering.views.get(node.id)?.guards : undefined;
      return { kind: "complete", value: { ...headerOf(node), kind: "Identifier", text: node.text, tsonic: { core: coreOf(lowering, node.id),
        role: "value", value: value.value, resolution, ...(guards === undefined ? {} : { guards }) } } };
    }
    case "TemplateExpression":
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, head: { ...node.head, tsonic: null },
        templateSpans: { loc: node.templateSpans.loc, nodes: node.templateSpans.nodes.map(span => ({
          ...headerOf(span), kind: span.kind, expression: expression(lowering, span.expression), literal: { ...span.literal, tsonic: null }, tsonic: null })) },
        tsonic: { core: coreOf(lowering, node.id), ...value.value } } };
    case "ConditionalExpression":
      return { kind: "complete", value: { ...headerOf(node), kind: "ConditionalExpression",
        condition: expression(lowering, node.condition), questionToken: token(node.questionToken),
        whenTrue: expression(lowering, node.whenTrue), colonToken: token(node.colonToken),
        whenFalse: expression(lowering, node.whenFalse), tsonic: { core: coreOf(lowering, node.id), ...value.value } } };
    case "BinaryExpression": {
      const rejected = lowering.operatorDiagnostics?.get(node.id);
      if (rejected !== undefined) {
        const paid = admitTypePublicationStep(lowering.typeWork, 3, 1);
        if (paid !== null) return paid;
        if (rejected.left !== node.left.id || rejected.right !== node.right.id)
          return throwInvariant(invariant("A rejected operator requires its actual ordered operands."));
      }
      const diagnostics = rejected === undefined ? undefined : { operatorDiagnostics: rejected.roots };
      if (node.operatorToken.kind === "EqualsToken" || writtenCompoundAssignmentKinds.includes(node.operatorToken.kind)) {
        const left = expression(lowering, node.left);
        const leaf = unparenthesizedExpression<Checked>(left);
        if ((leaf.kind !== "Identifier" && leaf.kind !== "PropertyAccessExpression" && leaf.kind !== "ElementAccessExpression")
          || leaf.tsonic.role !== "assignment-target")
          throw new TypeError("front: an assignment requires its actual selected storage target");
        return { kind: "complete", value: { ...headerOf(node), kind: "BinaryExpression", modifiers: null, left, type: null,
          operatorToken: token(node.operatorToken), right: expression(lowering, node.right),
          tsonic: { core: coreOf(lowering, node.id), role: "assignment", value: value.value, target: leaf.tsonic.place, ...diagnostics } } };
      }
      const operator = binaryOperatorOf(node.operatorToken.kind);
      const logical = shortCircuitOperatorOf(node.operatorToken.kind, "short-circuit");
      const sequence = node.operatorToken.kind === "CommaToken";
      const arithmetic = operator === "+" || operator === "-" || operator === "*" || operator === "/" || operator === "%"
        || operator === "&" || operator === "|" || operator === "^" || operator === "<<" || operator === ">>" || operator === ">>>";
      if (!sequence && logical === null && !arithmetic && operator !== "==" && operator !== "===" && operator !== "!=" && operator !== "!=="
        && operator !== "<" && operator !== "<=" && operator !== ">" && operator !== ">=" && operator !== "instanceof")
        return throwInvariant(invariant("A binary operator of an unwritten kind passed the written-kinds check."));
      return { kind: "complete", value: { ...headerOf(node), kind: "BinaryExpression", modifiers: null, left: expression(lowering, node.left), type: null,
        operatorToken: token(node.operatorToken), right: expression(lowering, node.right),
        tsonic: { core: coreOf(lowering, node.id), role: sequence ? "sequence" : logical !== null ? "short-circuit" : arithmetic ? "arithmetic" : "comparison",
          value: value.value, ...diagnostics } } };
    }
    case "CallExpression": case "NewExpression": {
      let application: Hir.HirApplication | null = null;
      let selectedDeclaration: RawNodeRef | null = null;
      const callee = expression(lowering, node.expression);
      const read = value.value.views.read;
      const passing = node.kind === "CallExpression" ? lowering.core.get(node.id)?.argumentPassing : undefined;
      const placement = passing?.kind === "available" && passing.value?.role === "argument" ? passing.value : null;
      if (placement !== null && (node.kind !== "CallExpression" || node.arguments.nodes.length !== 1
        || node.arguments.nodes[0]?.id !== placement.storageExpression.node || lowering.calls.has(node.id)))
        return throwInvariant(invariant("An argument placement must retain its actual operand and no runtime call."));
      const failure = context === "execution" && read.kind === "unavailable" && read.reason === "checker-error"
        && read.causes.length !== 0 && !lowering.calls.has(node.id) ? read : null;
      if (context === "execution") {
        if (failure === null && placement === null) {
          const selected = applicationOf(lowering, node, callee, value.value.views.contextual, read);
          if (selected.kind !== "complete") return selected;
          application = selected.value;
          selectedDeclaration = selected.declaration;
        }
      } else if (lowering.calls.has(node.id)) {
        return throwInvariant(invariant("A nonexecuting declaration name cannot retain a captured runtime call."));
      }
      const typeArguments: Hir.TypeNode<Checked>[] = [];
      for (const [index, authored] of (node.typeArguments?.nodes ?? []).entries()) {
        const checked = typeOf(authored, owner);
        if (checked.kind !== "complete") return checked;
        const authoredType = checked.value.tsonic.type;
        if (application?.resolvedSignature.kind === "available"
          && (authoredType.kind === "available" ? authoredType.value !== application.typeArguments[index]
            : authoredType.reason !== "checker-error" || authoredType.causes.length === 0))
          return throwInvariant(invariant("A checked call must agree with its actual authored argument types."));
        typeArguments.push(checked.value);
      }
      const metadata: Hir.CheckedApplication = { core: coreOf(lowering, node.id, selectedDeclaration), ...value.value,
        application: application === null ? failure ?? { kind: "unavailable", reason: "not-provided", causes: [] }
          : { kind: "available", value: application } };
      const header = headerOf(node);
      const types = node.typeArguments === null ? null : { loc: node.typeArguments.loc, nodes: typeArguments };
      return { kind: "complete", value: node.kind === "CallExpression"
        ? { ...header, kind: node.kind, expression: callee, questionDotToken: null, typeArguments: types,
          arguments: invocationOperands(lowering, node.arguments), tsonic: metadata }
        : { ...header, kind: node.kind, expression: callee, typeArguments: types,
          arguments: node.arguments === null ? null : invocationOperands(lowering, node.arguments), tsonic: metadata } };
    }
    case "ObjectLiteralExpression": case "ArrayLiteralExpression": {
      const own = value.value.views.read;
      const body = lowering.bodyOf.get(node.id);
      const quote = lowering.layoutQuotes?.get(node.id);
      const core = coreOf(lowering, node.id);
      let aggregate: Hir.CheckedAggregate = { core, role: "value", value: value.value };
      if (quote !== undefined) {
        const owner = lowering.bodyOf.get(quote);
        if (owner === undefined || owner !== body)
          return throwInvariant(invariant("A layout quote must retain its actual checked call scope."));
        aggregate = { core, role: "layout-quote", call: { body: owner, node: quote }, views: value.value.views };
      }
      if (node.kind === "ArrayLiteralExpression") {
        const contextual = value.value.views.contextual;
        if (aggregate.role !== "layout-quote") {
          const source = own.kind === "available" ? readType(lowering.deps.types, own.value) : null;
          const destination = source?.kind === "array" && contextual.kind === "available" && contextual.value !== null
            ? readType(lowering.deps.types, contextual.value) : null;
          if (contextual.kind !== "available" || (source?.kind !== "array" && source?.kind !== "tuple")
            || source.kind === "array" && destination !== null && destination.kind !== "array" && destination.kind !== "union"
              && !(destination.kind === "optional" && readType(lowering.deps.types, destination.value).kind === "union"))
            throw new TypeError("front: a runtime array expression requires its own checked construction source and destination.");
        }
        return { kind: "complete", value: { ...headerOf(node), kind: node.kind, multiLine: node.multiLine,
          elements: { loc: node.elements.loc, nodes: node.elements.nodes.map(operand => expression(lowering, operand)) }, tsonic: aggregate } };
      }
      const shape = own.kind === "available" ? readType(lowering.deps.types, own.value) : null;
      const inventory = shape?.kind === "shape" ? shape.members
        : own.kind === "unavailable" && own.reason === "checker-error" ? own : null;
      if (body === undefined || inventory === null)
        throw new TypeError("front: an object literal requires its actual checked member shape and source body");
      const slots = lowering.views.get(node.id)?.objectMembers ?? null;
      if (quote === undefined && value.value.views.contextual.kind === "available" && value.value.views.contextual.value !== null && slots === null)
        return throwInvariant(invariant("A contextual object literal requires its actual member associations."));
      if (slots !== null && (quote !== undefined || slots.length !== node.properties.nodes.length))
        return throwInvariant(invariant("A contextual object literal must retain the slots of its actual runtime elements."));
      const properties = lowerObjectProperties(node, body, inventory, property => coreOf(lowering, property),
        child => expression(lowering, child), id => spreadPropertyKeys(lowering.raw.types, lowering.views.get(id)?.read, lowering.typeWork),
        lowering.typeWork, (index, element) => {
          if (slots === null) return null;
          const admitted = admitTypePublicationStep(lowering.typeWork, 3);
          if (admitted !== null) return admitted;
          const slot = slots[index];
          if (slot?.element !== element) return throwInvariant(invariant("A contextual object slot must belong to its actual element."));
          const declarations = slot.declarations;
          if (declarations.kind === "unavailable") return declarations;
          const retained = admitTypePublicationStep(lowering.typeWork, 1, 2);
          if (retained !== null) return retained;
          const origins: MemberOrigin[] = [];
          for (let position = 0; position < declarations.value.length; ++position) {
            const reached = admitTypePublicationStep(lowering.typeWork, 1, 2);
            if (reached !== null) return reached;
            const origin = declarations.value[position];
            if (origin === undefined) return throwInvariant(invariant("A selected object member declaration cannot be absent."));
            origins.push(lowerMemberOrigin(lowering.deps, origin));
          }
          return { kind: "available", value: origins };
        }, id => definitionOf(lowering, id), (method, identity, contract) => {
          const parent = nestedCallableParent(lowering, identity);
          if (typeof parent !== "string") return parent;
          const prepared = namedCallableFields(lowering, declarationLowering(lowering), method, identity, parent);
          if (prepared.kind !== "complete") return prepared;
          const field = admitTypePublicationStep(lowering.typeWork, 2, contract === null ? 3 : 1);
          if (field !== null) return field;
          return { ...headerOf(method), kind: method.kind, ...prepared.value,
            tsonic: { ...prepared.value.tsonic, objectMember: contract ?? { kind: "available", value: [] } } };
        });
      if ("kind" in properties) return properties;
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, multiLine: node.multiLine, properties, tsonic: aggregate } };
    }
    case "ElementAccessExpression": {
      const use = lowering.memberUses.get(node.id);
      if (use?.kind === "property" && (use.arms[0]?.kind === "member" || use.arms[0]?.kind === "mapped"))
        return memberUse(lowering, node, value.value, lowering.assignmentTargets.get(node.id) ?? "read");
      const selected = indexedUse(lowering, node, value.value);
      if (selected.kind !== "complete") return selected;
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, expression: expression(lowering, node.expression),
        questionDotToken: node.questionDotToken === null ? null : token(node.questionDotToken),
        argumentExpression: expression(lowering, node.argumentExpression), tsonic: selected.value } };
    }
    case "PropertyAccessExpression": {
      if (context === "declaration-name" && lowering.memberUses.has(node.id))
        return throwInvariant(invariant("A nonexecuting declaration name cannot retain a captured runtime member use."));
      const access = lowering.assignmentTargets.get(node.id) ?? "read";
      const use = lowering.memberUses.get(node.id);
      if (use?.kind === "enum" || use?.kind === "number-constant") {
        const receiver = expression(lowering, node.expression);
        const captured = value.value.views.read;
        const type = captured.kind === "available" ? readType(lowering.deps.types, captured.value) : null;
        if (access !== "read" || node.name.kind !== "Identifier" || node.questionDotToken !== null || receiver.kind !== "Identifier"
          || use.receiver.module !== lowering.raw.module || use.receiver.node !== receiver.id)
          return throwInvariant(invariant("A qualified constant must retain its actual direct receiver and selector."));
        if (use.kind === "enum") {
          if (receiver.tsonic.role !== "enum-qualifier" || type?.kind !== "enum" || type.definition !== receiver.tsonic.nominal)
            return throwInvariant(invariant("An enum read must retain its actual checked qualifier and native owner."));
        } else if (node.name.text !== use.constant || type?.kind !== "primitive" || type.primitive !== "float64")
          return throwInvariant(invariant("A standard numeric read requires its checked binary64 member."));
        const declaration = lowering.deps.definitionOf(use.member);
        const selectedMember = { owner: declaration, node: use.member.node };
        const core = coreOf(lowering, node.id);
        lowering.memberUses.delete(node.id);
        return { kind: "complete", value: { ...headerOf(node), kind: node.kind, expression: receiver, questionDotToken: null,
          name: { ...headerOf(node.name), kind: node.name.kind, text: node.name.text,
            tsonic: { core: coreOf(lowering, node.name.id), role: "property-name", key: { kind: "available", value: { kind: "text", value: node.name.text } },
              origins: { kind: "available", value: [{ kind: "declared", declaration }] } } },
          tsonic: use.kind === "enum" ? { core, role: "enum-member", value: value.value, selectedMember }
            : { core, role: "number-constant", constant: use.constant, value: value.value, selectedMember } } };
      }
      return memberUse(lowering, node, value.value, access);
    }
    default: return throwInvariant(invariant("An expression of an unwritten kind passed the written-kinds check."));
  }
}

function completeExpression(lowering: Lowering, node: Hir.Expression<Syntax>, owner: DefId, typeOf: TypeReader,
  context: ExpressionContext = "execution"): ConversionResult<void> {
  const converted = buildExpression(lowering, node, owner, typeOf, context);
  if (converted.kind !== "complete") return converted;
  lowering.expressions.set(node.id, converted.value);
  return { kind: "complete", value: undefined };
}

type CallApplicationResult = Exclude<ConversionResult<Hir.HirApplication>, { readonly kind: "complete" }> |
  { readonly kind: "complete"; readonly value: Hir.HirApplication; readonly declaration: RawNodeRef | null };

function invocationOperands(lowering: Lowering, source: Hir.NodeList<Hir.Expression<Syntax>>): Hir.NodeList<Hir.Expression<Checked>> {
  return { loc: source.loc, nodes: source.nodes.map(argument => expression(lowering, argument)) };
}

function applicationOf(lowering: Lowering, node: Hir.CallExpression<Syntax> | Hir.NewExpression<Syntax>,
  callee: Hir.Expression<Checked>, contextual: Hir.CapturedFact<TyId | null>, read: Hir.CapturedFact<TyId>): CallApplicationResult {
  const call = lowering.calls.get(node.id);
  if (call === undefined || call.kind === "untyped") return throwInvariant(invariant("A lowered call needs its actual captured selection."));
  const body = lowering.bodyOf.get(node.id);
  if (body === undefined) return throwInvariant(invariant("A lowered call belongs to no body."));
  const lists = lowering.candidateLists.get(body) ?? [];
  const id = candidateListId(lists.length);
  let candidates: readonly Hir.HirCandidate[];
  let typeArguments: readonly TyId[];
  let resolvedSignature: Hir.HirApplication["resolvedSignature"];
  let application: { readonly kind: "call"; readonly authoredOffers: Hir.HirAuthoredOffers | null; readonly valueOperand: NodeId | null;
      readonly stringSearch: ItemNodeRef | null }
    | { readonly kind: "construct" | "base-initialization"; readonly selection: Hir.HirConstructSelection | null };
  let declaration: RawNodeRef | null;
  let receiver: NodeId | null;
  const checkedSource = { callee, bindingOf: lowering.checkedBindings.bindingOf, scopeOf: (node: NodeId) => lowering.lexicalScopes?.get(node) ?? null,
    localOf: (node: NodeId) => lowering.locals.get(node) ?? null, readOperand: (operand: NodeId): ConversionResult<Hir.CapturedFact<TyId>> => {
    const views = checkerViewsOf(lowering, operand);
    return views.kind === "complete" ? { kind: "complete", value: views.value.read } : views;
  } };
  if (call.kind === "applicable") {
    const selected = lowerCall(lowering, node, call, contextual, lowering, read, checkedSource);
    if (selected.kind !== "complete") return selected;
    const candidate = selected.value.candidate;
    candidates = [candidate];
    typeArguments = selected.value.typeArguments;
    resolvedSignature = candidate.appliedSignature;
    receiver = selected.value.receiver;
    if (selected.value.kind === "call") {
      let stopped: TypePublicationStop | null = null;
      const storedName = (reference: Hir.HirResolution): boolean => {
        const declaration = call.moduleCallee;
        if (declaration === null) return false;
        stopped = admitTypePublicationStep(lowering.typeWork);
        if (stopped !== null) return false;
        const actual = sourceOccurrence(lowering.deps, declaration);
        const binding = reference.kind === "binding" ? resolveAdmittedModuleBinding(lowering.checkedBindings,
          reference.occurrence, "value", (work, records) => admitTypePublicationStep(lowering.typeWork, work, records)) : null;
        if (binding?.kind === "resource-stop") {
          stopped = binding.stop;
          return false;
        }
        const target = binding === null ? reference : binding.value.target.kind === "available" ? binding.value.target.value : null;
        const definition = target?.kind === "declarations" && target.definitions.length === 1 ? target.definitions[0] : undefined;
        if (actual?.kind !== "VariableDeclaration" || definition === undefined)
          return throwInvariant(invariant("A module callable must retain its actual checked storage declaration."));
        const storage = lowering.deps.definitionOf(declaration);
        stopped = admitTypePublicationStep(lowering.typeWork, definition.length + storage.length);
        if (stopped !== null) return false;
        if (storage !== definition)
          return throwInvariant(invariant("A module callable must retain its own checked storage binding."));
        return true;
      };
      const valueOperand = receiver !== null ? null : selected.value.valueMember ? callee.id
        : checkedValueCallOperandOf(callee, work => (stopped = admitTypePublicationStep(lowering.typeWork, work)) === null, storedName);
      if (stopped !== null) return stopped;
      if (valueOperand !== null) {
        const name = unparenthesizedExpression<Checked>(callee);
        const target = name.kind === "Identifier" && name.tsonic.role === "value" ? name.tsonic.resolution : null;
        if (target?.kind === "local" && target.local.body === lowering.captureParent.get(body)) {
          const captured = lowering.captures.get(body);
          if (captured === undefined) return throwInvariant(invariant("A call through an enclosing local must capture it."));
          const paid = admitTypePublicationStep(lowering.typeWork, 2, captured.invoked === undefined ? 2 : 1);
          if (paid !== null) return paid;
          (captured.invoked ??= new Set()).add(target.local.local);
        }
      }
      const search = call.stringSearch;
      let stringSearch: ItemNodeRef | null = null;
      if (search !== null) {
        const paid = admitTypePublicationStep(lowering.typeWork, 4, 1);
        if (paid !== null) return paid;
        const access = unparenthesizedExpression<Checked>(callee);
        if (access.kind !== "PropertyAccessExpression" || access.questionDotToken !== null || access.expression.id !== receiver
          || !sameSource(search, selected.value.declaration) || valueOperand !== null)
          return throwInvariant(invariant("A selected string search must retain its own method and receiver."));
        stringSearch = { owner: lowering.deps.definitionOf(search), node: search.node };
      }
      application = { kind: "call", authoredOffers: selected.value.authoredOffers, valueOperand, stringSearch };
    } else application = { kind: selected.value.kind, selection: selected.value.selection };
    declaration = selected.value.declaration;
  } else {
    const rejected = lowerRejectedCall(lowering, node, call, contextual, read, checkedSource);
    if (rejected.kind !== "complete") return rejected;
    candidates = rejected.value.candidates;
    typeArguments = [];
    resolvedSignature = rejected.value.failure;
    receiver = rejected.value.receiver;
    const mode = constructionMode(node);
    application = mode === "call" ? { kind: mode, authoredOffers: null, valueOperand: null, stringSearch: null } : { kind: mode, selection: null };
    declaration = null;
  }
  const arguments_: Hir.HirArgument[] = [];
  let hasSpread = false;
  for (const argument of node.arguments?.nodes ?? []) {
    if (argument.kind !== "SpreadElement") {
      arguments_.push({ kind: "value", expression: argument.id });
      continue;
    }
    hasSpread = true;
    const checked = checkerViewsOf(lowering, argument.expression.id);
    if (checked.kind !== "complete") return checked;
    const read = checked.value.read;
    let tuple: Hir.CapturedFact<readonly TyId[] | null> = read.kind === "unavailable" ? read : { kind: "available", value: null };
    if (read.kind === "available") {
      const term = readType(lowering.deps.types, read.value);
      if (term?.kind === "tuple") {
        const elements: TyId[] = [];
        for (let index = 0; index < term.elements.length; index += 1) {
          const stop = admitTypePublicationStep(lowering.typeWork);
          if (stop !== null) return stop;
          const element = term.elements[index];
          if (element?.kind !== "required") break;
          elements.push(element.type);
        }
        if (elements.length === term.elements.length) tuple = { kind: "available", value: elements };
      }
    }
    arguments_.push({ kind: "spread", expression: argument.expression.id, tuple });
  }
  if (call.kind === "applicable" && hasSpread) {
    const verified = verifyFiniteCallTransport(lowering, call, arguments_);
    if (verified.kind !== "complete") return verified;
  }
  lists.push({ id, candidates });
  lowering.candidateLists.set(body, lists);
  return { kind: "complete", declaration, value: { ...application, receiver, arguments: arguments_,
    typeArguments, candidates: { kind: "available", value: id }, resolvedSignature } };
}

function statement(lowering: Lowering, node: Hir.Statement<Syntax>): Hir.Statement<Checked> {
  return lowering.statements.get(node.id) ?? throwInvariant(invariant("A statement is not completed before its containing node."));
}

function checkedLabel(lowering: Lowering, node: Hir.Identifier<Syntax>): Hir.Identifier<Checked> {
  return { ...headerOf(node), kind: node.kind, text: node.text,
    tsonic: { core: coreOf(lowering, node.id), role: "label", target: lowering.labelTargets.get(node.id) ?? null } };
}

function variableList(lowering: Lowering, list: Hir.VariableDeclarationList<Syntax>, owner: DefId,
  source: "written" | "iteration"): ConversionResult<Hir.VariableDeclarationList<Checked>> {
  const declarations: Hir.VariableDeclaration<Checked>[] = [];
  for (const declaration of list.declarations.nodes) {
    const converted = variableDeclaration(lowering, declaration, owner, source);
    if (converted.kind !== "complete") return converted;
    declarations.push(converted.value);
  }
  return { kind: "complete", value: { ...headerOf(list), kind: list.kind,
    declarations: { loc: list.declarations.loc, nodes: declarations }, tsonic: { core: coreOf(lowering, list.id), disposal: [] } } };
}

function buildStatement(lowering: Lowering, node: Hir.Statement<Syntax>, owner: DefId): ConversionResult<Hir.Statement<Checked>> {
  switch (node.kind) {
    case "VariableStatement": {
      const list = variableList(lowering, node.declarationList, owner, "written");
      if (list.kind !== "complete") return list;
      return { kind: "complete", value: { ...headerOf(node), kind: "VariableStatement", modifiers: lowerCheckedModifiers(node.modifiers),
        declarationList: list.value, tsonic: null } };
    }
    case "ReturnStatement":
      return { kind: "complete", value: { ...headerOf(node), kind: "ReturnStatement", expression: node.expression === null ? null : expression(lowering, node.expression),
        tsonic: lowering.writeDiagnostics?.get(node.id) ?? null } };
    case "ThrowStatement":
      return { kind: "complete", value: { ...headerOf(node), kind: "ThrowStatement", expression: expression(lowering, node.expression), tsonic: null } };
    case "TryStatement": {
      const handler = node.catchClause;
      const variable = handler?.variableDeclaration ?? null;
      const binding = variable === null ? null : variableDeclaration(lowering, variable, owner, "written");
      if (binding !== null && binding.kind !== "complete") return binding;
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, tryBlock: block(lowering, node.tryBlock),
        catchClause: handler === null ? null : { ...headerOf(handler), kind: handler.kind, variableDeclaration: binding?.value ?? null,
          block: block(lowering, handler.block), tsonic: null },
        finallyBlock: node.finallyBlock === null ? null : block(lowering, node.finallyBlock), tsonic: null } };
    }
    case "EmptyStatement": case "DebuggerStatement":
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, tsonic: null } };
    case "BreakStatement": case "ContinueStatement":
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind,
        label: node.label === null ? null : checkedLabel(lowering, node.label), tsonic: null } };
    case "LabeledStatement":
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, label: checkedLabel(lowering, node.label),
        statement: statement(lowering, node.statement), tsonic: null } };
    case "IfStatement":
      return { kind: "complete", value: { ...headerOf(node), kind: "IfStatement", expression: expression(lowering, node.expression),
        thenStatement: statement(lowering, node.thenStatement),
        elseStatement: node.elseStatement === null ? null : statement(lowering, node.elseStatement), tsonic: null } };
    case "SwitchStatement": {
      const { caseBlock } = node;
      const clauses = caseBlock.clauses.nodes.map((clause): Hir.CaseOrDefaultClause<Checked> => {
        const statements = { loc: clause.statements.loc, nodes: clause.statements.nodes.map(child => statement(lowering, child)) };
        const common = { ...headerOf(clause), statements, tsonic: null };
        return clause.kind === "CaseClause" ? { ...common, kind: clause.kind, expression: expression(lowering, clause.expression) }
          : { ...common, kind: clause.kind, expression: null };
      });
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, expression: expression(lowering, node.expression),
        caseBlock: { ...headerOf(caseBlock), kind: caseBlock.kind, clauses: { loc: caseBlock.clauses.loc, nodes: clauses }, tsonic: null }, tsonic: null } };
    }
    case "WhileStatement": case "DoStatement":
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, expression: expression(lowering, node.expression),
        statement: statement(lowering, node.statement), tsonic: null } };
    case "ForStatement": {
      const authored = node.initializer;
      let initializer: Hir.ForInitializer<Checked> | null = null;
      if (authored?.kind === "VariableDeclarationList") {
        const list = variableList(lowering, authored, owner, "written");
        if (list.kind !== "complete") return list;
        initializer = list.value;
      } else if (authored !== null) {
        if (!isExpression(authored)) return throwInvariant(invariant("An unwritten for initializer passed the written-forms check."));
        initializer = expression(lowering, authored);
      }
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind,
        initializer,
        condition: node.condition === null ? null : expression(lowering, node.condition),
        incrementor: node.incrementor === null ? null : expression(lowering, node.incrementor),
        statement: statement(lowering, node.statement), tsonic: null } };
    }
    case "ForInStatement": case "ForOfStatement": {
      if (node.awaitModifier !== null) return throwInvariant(invariant("An unwritten for-await passed the written-forms check."));
      const authored = node.initializer;
      let initializer: Hir.ForInitializer<Checked>;
      if (authored.kind === "VariableDeclarationList") {
        const list = variableList(lowering, authored, owner, "iteration");
        if (list.kind !== "complete") return list;
        initializer = list.value;
      } else if (isExpression(authored)) initializer = expression(lowering, authored);
      else return throwInvariant(invariant("An unwritten for-of initializer passed the written-forms check."));
      const kind = node.kind;
      return lowerIteration<Hir.ForInOrOfStatement<Checked>>(lowering, lowering.protocols, node.id, node.expression.id, kind === "ForInStatement" ? "for-in" : "for-of",
        () => lowering.views.get(node.expression.id)?.read, (iteration, original) => {
          const fields = { ...headerOf(node), awaitModifier: null, initializer,
            expression: expression(lowering, node.expression), statement: statement(lowering, node.statement),
            tsonic: { core: coreOf(lowering, node.id), iteration } };
          return kind === "ForInStatement" ? { kind: "complete", value: { ...fields, kind } }
            : retainArrayIterator(lowering, { ...fields, kind }, original);
        });
    }
    case "ExpressionStatement":
      return { kind: "complete", value: { ...headerOf(node), kind: "ExpressionStatement", expression: expression(lowering, node.expression), tsonic: null } };
    case "Block": return { kind: "complete", value: { ...headerOf(node), kind: "Block", statements: { loc: node.statements.loc,
      nodes: node.statements.nodes.map(child => statement(lowering, child)) }, multiLine: node.multiLine, tsonic: null } };
    case "FunctionDeclaration": return node.body === null ? lowerCheckedBodylessFunction(declarationLowering(lowering), node, owner,
      lowering.advertised.has(node.id) ? "advertised" : "api-signature")
      : functionDeclaration(lowering, node, owner);
    case "ClassDeclaration": return classDeclaration(lowering, node, owner);
    case "InterfaceDeclaration": return lowerCheckedInterface(declarationLowering(lowering), node, owner);
    case "TypeAliasDeclaration": return lowerCheckedAlias(declarationLowering(lowering), node, owner);
    case "ModuleBlock": return { kind: "complete", value: { ...headerOf(node), kind: node.kind,
      statements: { loc: node.statements.loc, nodes: node.statements.nodes.map(child => statement(lowering, child)) }, tsonic: null } };
    case "ModuleDeclaration": {
      const authored = node.body;
      if (node.name.kind !== "Identifier" || authored?.kind !== "ModuleBlock" && authored?.kind !== "ModuleDeclaration")
        return throwInvariant(invariant("An ambient namespace must retain its original identifier and declaration body."));
      const body = statement(lowering, authored);
      if (body.kind !== authored.kind || body.kind !== "ModuleBlock" && body.kind !== "ModuleDeclaration")
        return throwInvariant(invariant("An ambient namespace must retain its own checked declaration body."));
      const definition = definitionOf(lowering, node.id);
      const members: DefId[] = [];
      const record = (member: NodeId): void => {
        const definition = lowering.definitionAt.get(member);
        if (definition !== undefined) members.push(definition);
      };
      if (body.kind === "ModuleDeclaration") record(body.id);
      else for (const child of body.statements.nodes) {
        if (child.kind === "VariableStatement") for (const declaration of child.declarationList.declarations.nodes) record(declaration.id);
        else record(child.id);
      }
      return { kind: "complete", value: { ...headerOf(node), kind: node.kind, modifiers: lowerCheckedModifiers(node.modifiers),
        keyword: node.keyword, asteriskToken: null, name: declarationName(declarationLowering(lowering), node.name, definition), body,
        tsonic: { core: coreOf(lowering, node.id), parent: owner, attributes: [], memory: memoryOf(lowering, node.id), definition, members } } };
    }
    case "EnumDeclaration": return enumDeclaration(lowering, node, owner);
    case "ExportDeclaration": case "ImportDeclaration": {
      const inputs = {
      core: (node: NodeId) => coreOf(lowering, node), memory: (node: NodeId) => memoryOf(lowering, node), definition: (node: NodeId) => definitionOf(lowering, node),
      binding: (node: NodeId) => bindingOccurrence(lowering.deps, { module: lowering.raw.module, node })
        ?? throwInvariant(invariant("A checked binding syntax requires its actual B1 occurrence.")),
      target: (node: NodeId): Hir.CapturedFact<Hir.ImportTarget> => {
        const link = lowering.links.get(node);
        if (link === undefined) return { kind: "unavailable", reason: "incomplete-association", causes: [] };
        const resolution = link.resolution;
        if (resolution.kind === "unavailable") return resolution;
        const target = resolution.value;
        return { kind: "available", value: target.kind === "project" ? { target: "project", module: target.module }
          : { target: "library", module: target.module } };
      },
      };
      return { kind: "complete", value: node.kind === "ExportDeclaration" ? lowerExportDeclaration(inputs, node, owner) : lowerImportDeclaration(inputs, node) };
    }
    default: return throwInvariant(invariant("A statement of an unwritten kind passed the written-kinds check."));
  }
}

function checkedBinding(lowering: Lowering, pattern: Hir.BindingPattern<Syntax>): ConversionResult<Hir.BindingPattern<Checked>> {
  const nodes: Hir.BindingElement<Checked>[] = [];
  for (const element of pattern.elements.nodes) {
    const authored = element.name;
    let name: Hir.BindingName<Checked> | null = null;
    let declaration: Hir.DeclarationTarget | null = null;
    let declaredType: Hir.CapturedFact<TyId | null> = { kind: "available", value: null };
    if (authored?.kind === "Identifier") {
      declaration = targetOf(lowering, element.id);
      const checked = lowering.views.get(element.id);
      if (checked === undefined) return throwInvariant(invariant("A named binding element retains its own checked slot."));
      const type = typeFactOf(lowering, checked.read);
      if (type.kind !== "complete") return type;
      declaredType = type.value;
      name = { ...headerOf(authored), kind: "Identifier", text: authored.text,
        tsonic: { core: coreOf(lowering, authored.id), role: "declaration-name", declaration } };
    } else if (authored !== null) {
      const nested = checkedBinding(lowering, authored);
      if (nested.kind !== "complete") return nested;
      name = nested.value;
    }
    const property = element.propertyName;
    if (property !== null && property.kind !== "Identifier" && property.kind !== "StringLiteral" && property.kind !== "NumericLiteral")
      return throwInvariant(invariant("A written binding property retains its actual static selector."));
    let propertyName: Hir.PropertyName<Checked> | null = null;
    if (property !== null) {
      let key: MemberKey;
      if (property.kind === "NumericLiteral") {
        const captured = lowering.propertyNames.get(property.id)?.selected;
        const source = captured?.kind === "available" ? captured.value : null;
        if (source?.kind !== "numeric" || source.origin.module !== property.origin.module
          || source.origin.start !== property.origin.start || source.origin.length !== property.origin.length)
          return throwInvariant(invariant("A numeric binding property retains its actual selected key and origin."));
        const selected = lowerMemberKey(lowering, source);
        if (selected.kind !== "complete") return selected;
        key = selected.value;
      } else key = { kind: "text", value: property.text };
      const tsonic: Extract<Hir.CheckedName, { readonly role: "property-name" }> = { core: coreOf(lowering, property.id), role: "property-name",
        key: { kind: "available", value: key },
        origins: { kind: "unavailable", reason: "not-provided", causes: [] } };
      const header = headerOf(property);
      propertyName = property.kind === "Identifier" ? { ...header, kind: property.kind, text: property.text, tsonic }
        : { ...header, kind: property.kind, text: property.text, tsonic, tokenFlags: property.tokenFlags };
    }
    const initializer = element.initializer === null ? null : expression(lowering, element.initializer);
    if (initializer !== null) {
      const owner = definitionOf(lowering, element.id);
      const body = lowering.bodyOf.get(initializer.id);
      if (body === undefined) return throwInvariant(invariant("A binding default retains its actual planned initializer body."));
      lowering.bodies.push({ body, owner, params: [], locals: [], root: initializer, captures: [], scopes: [],
        reachesEnd: null, suspension: null, candidateLists: lowering.candidateLists.get(body) ?? [], nestedBodies: [] });
    }
    nodes.push({ ...headerOf(element), kind: element.kind, dotDotDotToken: null, propertyName, name, initializer,
      tsonic: { core: coreOf(lowering, element.id), declaration, declaredType } });
  }
  return { kind: "complete", value: { ...headerOf(pattern), kind: pattern.kind, elements: { loc: pattern.elements.loc, nodes },
    tsonic: { core: coreOf(lowering, pattern.id), declaration: null, declaredType: { kind: "available", value: null } } } };
}

function variableDeclaration(lowering: Lowering, node: Hir.VariableDeclaration<Syntax>, owner: DefId,
  source: "written" | "iteration"): ConversionResult<Hir.VariableDeclaration<Checked>> {
  if (node.name.kind !== "Identifier") {
    if (node.initializer === null && (source !== "iteration" || node.name.kind !== "ArrayBindingPattern"))
      return throwInvariant(invariant("A destructuring variable must have its actual source."));
    const declared = node.type === null ? null : typeNode(lowering, node.type, owner);
    if (declared !== null && declared.kind !== "complete") return declared;
    const name = checkedBinding(lowering, node.name);
    if (name.kind !== "complete") return name;
    return { kind: "complete", value: { ...headerOf(node), kind: node.kind, name: name.value, exclamationToken: null,
      type: declared?.value.node ?? null, initializer: node.initializer === null ? null : expression(lowering, node.initializer),
      tsonic: { core: coreOf(lowering, node.id), parent: owner, declaredType: declared?.value.type ?? { kind: "available", value: null } } } };
  }
  const definition = definitionOf(lowering, node.id);
  const declaration = targetOf(lowering, node.id);
  const declared = node.type === null ? null : typeNode(lowering, node.type, definition);
  if (declared !== null && declared.kind !== "complete") return declared;
  const initializer = node.initializer === null ? null : expression(lowering, node.initializer);
  const checked = lowering.views.get(node.id);
  const bound = declared !== null || initializer === null ? null : typeFactOf(lowering, checked?.read
    ?? { kind: "unavailable", reason: "missing-original-component", causes: [] });
  if (bound !== null && bound.kind !== "complete") return bound;
  const inferred = bound?.value ?? null;
  let inferredTypeBound: Hir.CheckedVariable["inferredTypeBound"] = inferred;
  const ownerSource = lowering.inferredStorage.get(node.id);
  if (ownerSource !== undefined && "module" in ownerSource && inferred?.kind === "available"
    && initializer !== null && declaration.kind === "local") {
    const bound = { type: inferred.value, owner: lowering.deps.definitionOf(ownerSource), sources: null };
    lowering.inferredStorage.set(node.id, { candidate: { local: declaration.local, type: inferred.value, initializer }, bound });
    inferredTypeBound = { kind: "available", value: bound };
  }
  const body = initializer === null ? null : encodeBodyId({ owner: definition, role: "initializer", ordinal: 0 });
  if (body !== null && initializer !== null) lowering.bodies.push({ body, owner: definition, params: [], locals: [],
    root: initializer, captures: [], scopes: [], reachesEnd: null, suspension: null,
    candidateLists: lowering.candidateLists.get(body) ?? [], nestedBodies: [] });
  return { kind: "complete", value: { ...headerOf(node), kind: "VariableDeclaration", name: { ...headerOf(node.name), kind: "Identifier", text: node.name.text,
    tsonic: { core: coreOf(lowering, node.name.id), role: "declaration-name", declaration } }, exclamationToken: null,
    type: declared === null ? null : declared.value.node, initializer,
    tsonic: { core: coreOf(lowering, node.id), parent: owner, attributes: [], memory: memoryOf(lowering, node.id),
      declaration, declaredType: declared === null ? { kind: "available", value: null } : declared.value.type,
      inferredTypeBound, initializer: body } } };
}

function enumDeclaration(lowering: Lowering, node: Hir.EnumDeclaration<Syntax>, parent: DefId): ConversionResult<Hir.EnumDeclaration<Checked>> {
  const context = declarationLowering(lowering);
  const definition = definitionOf(lowering, node.id);
  const captured = lowering.enums.get(node.id);
  if (captured === undefined) return throwInvariant(invariant("An enum declaration needs its actual captured nominal owner."));
  const nominal = lowering.deps.definitionOf(captured.nominal);
  const members: Hir.EnumMember<Checked>[] = [];
  const identities: DefId[] = [];
  let valueSource: Hir.EnumValueSource | null = null;
  for (const member of node.members.nodes) {
    const identity = definitionOf(lowering, member.id);
    const name = propertyName(context, member.name, identity);
    if (name.kind !== "complete") return name;
    const type = typeFactOf(lowering, lowering.views.get(member.id)?.read
      ?? { kind: "unavailable", reason: "missing-original-component", causes: [] });
    if (type.kind !== "complete") return type;
    const initializer = member.initializer === null ? null : expression(lowering, member.initializer);
    const body = initializer === null ? null : encodeBodyId({ owner: identity, role: "enum-member-initializer", ordinal: 0 });
    if (body !== null) valueSource = { definition: identity, body };
    if (body !== null && initializer !== null) lowering.bodies.push({ body, owner: identity, params: [], locals: [], root: initializer,
      captures: [], scopes: [], reachesEnd: null, suspension: null,
      candidateLists: lowering.candidateLists.get(body) ?? [], nestedBodies: [] });
    members.push({ ...headerOf(member), kind: "EnumMember", modifiers: lowerCheckedModifiers(member.modifiers),
      name: name.value, postfixToken: member.postfixToken === null ? null : token(member.postfixToken), initializer,
      tsonic: { core: coreOf(lowering, member.id), parent: definition, attributes: [], memory: memoryOf(lowering, member.id),
        declaration: { kind: "definition", definition: identity }, declaredType: type.value, inferredTypeBound: null, initializer: body, valueSource } });
    identities.push(identity);
  }
  return { kind: "complete", value: { ...headerOf(node), kind: "EnumDeclaration", modifiers: lowerCheckedModifiers(node.modifiers),
    name: declarationName(context, node.name, definition), members: { loc: node.members.loc, nodes: members },
    tsonic: { core: coreOf(lowering, node.id), parent, attributes: [], memory: memoryOf(lowering, node.id), definition, nominal, members: identities } } };
}

function block(lowering: Lowering, node: Hir.Block<Syntax>): Hir.Block<Checked> {
  const lowered = statement(lowering, node);
  return lowered.kind === "Block" ? lowered : throwInvariant(invariant("A checked block has another syntax kind."));
}

function classDeclaration(lowering: Lowering, node: Hir.ClassDeclaration<Syntax>, owner: DefId): ConversionResult<Hir.ClassDeclaration<Checked>> {
  const definition = definitionOf(lowering, node.id);
  const context = declarationLowering(lowering);
  const readType: TypeReader = (node, owner) => lowerCheckedType(context, node, owner);
  const parameters = typeParameters(context, node.typeParameters, definition, readType);
  if (parameters.kind !== "complete") return parameters;
  const bases = lowerCheckedHeritage(context, node, definition, readType);
  if (bases.kind !== "complete") return bases;
  const members: Hir.ClassElement<Checked>[] = [];
  const identities: DefId[] = [];
  const completeBody = (owner: DefId, root: Hir.HirBody["root"]): BodyId => {
    const body = lowering.bodyOf.get(root.id);
    if (body === undefined) return throwInvariant(invariant("A class initializer requires its actual qualified source body."));
    lowering.bodies.push({ body, owner, root, params: [], locals: lowering.variableLocals.get(body) ?? [], captures: [], scopes: [],
      reachesEnd: null, suspension: null, candidateLists: lowering.candidateLists.get(body) ?? [], nestedBodies: [] });
    return body;
  };
  for (const member of node.members.nodes) {
    if (member.kind === "SemicolonClassElement") {
      members.push({ ...headerOf(member), kind: member.kind, tsonic: null });
      continue;
    }
    const identity = definitionOf(lowering, member.id);
    if (member.kind === "IndexSignature") {
      const indexed = lowerCheckedIndexSignature(context, member, definition, identity, readType);
      if (indexed.kind !== "complete") return indexed;
      members.push(indexed.value);
      identities.push(identity);
      continue;
    }
    const common = headerOf(member);
    const facts = { core: coreOf(lowering, member.id), parent: definition, attributes: [], memory: memoryOf(lowering, member.id) };
    if (member.kind === "PropertyDeclaration") {
      const name = propertyName(context, member.name, identity);
      if (name.kind !== "complete") return name;
      const annotation = member.type === null ? null : typeNode(lowering, member.type, identity);
      if (annotation !== null && annotation.kind !== "complete") return annotation;
      let storage: Hir.CapturedFact<TyId | null> = annotation?.value.type ?? { kind: "available", value: null };
      if (annotation !== null && member.postfixToken?.kind === "QuestionToken") {
        const rawType = optionalPropertySource(lowering, member);
        if (typeof rawType !== "number") return rawType;
        const selected = typeFactOf(lowering, { kind: "available", value: rawType });
        if (selected.kind !== "complete") return selected;
        storage = selected.value;
      }
      const initializer = member.initializer === null ? null : expression(lowering, member.initializer);
      const bound = annotation !== null || initializer === null ? null
        : typeFactOf(lowering, lowering.views.get(member.id)?.read ?? { kind: "unavailable", reason: "missing-original-component", causes: [] });
      if (bound !== null && bound.kind !== "complete") return bound;
      const body = initializer === null ? null : completeBody(identity, initializer);
      members.push({ ...common, kind: member.kind, modifiers: lowerCheckedModifiers(member.modifiers), name: name.value,
        postfixToken: member.postfixToken === null ? null : token(member.postfixToken),
        type: annotation?.value.node ?? null, initializer,
        tsonic: { ...facts, declaration: { kind: "definition", definition: identity },
          declaredType: storage, inferredTypeBound: bound?.value ?? null, initializer: body } });
    } else if (member.kind === "ClassStaticBlockDeclaration") {
      const root = block(lowering, member.body);
      const body = completeBody(identity, root);
      members.push({ ...common, kind: member.kind, modifiers: lowerCheckedModifiers(member.modifiers), body: root, tsonic: { ...facts, definition: identity, body } });
    } else if (member.kind === "Constructor") {
      const callable = member.body === null
        ? classCallableHeader(context, member, definition, identity)
        : declaredCallableBody(lowering, member, definition);
      if (callable.kind !== "complete") return callable;
      members.push({ ...common, ...callable.value, fullSignature: null, kind: member.kind });
    } else if (isClassCallable(member)) {
      const prepared = namedCallableFields(lowering, context, member, identity, definition);
      if (prepared.kind !== "complete") return prepared;
      members.push({ ...common, kind: member.kind, ...prepared.value });
    } else {
      return throwInvariant(invariant("A class member of an unwritten kind passed the written-kinds check."));
    }
    identities.push(identity);
  }
  return { kind: "complete", value: { ...headerOf(node), kind: node.kind, modifiers: lowerCheckedModifiers(node.modifiers),
    name: node.name === null ? null : declarationName(context, node.name, definition),
    typeParameters: parameters.value, heritageClauses: bases.value, members: { loc: node.members.loc, nodes: members },
    tsonic: { core: coreOf(lowering, node.id), parent: owner, attributes: [], memory: memoryOf(lowering, node.id),
      definition, parameters: parameters.value?.nodes.map(parameter => parameter.tsonic.parameter) ?? [],
      members: identities } } };
}

type CheckedWork =
  | { readonly kind: "expression"; readonly node: Hir.Expression<Syntax>; readonly owner: DefId }
  | { readonly kind: "statement"; readonly node: Hir.Statement<Syntax>; readonly owner: DefId };

function namedCallableFields(lowering: Lowering, context: DeclarationLowering, member: Exclude<WrittenClassCallable, Hir.ConstructorDeclaration<Syntax>>,
  identity: DefId, parent: DefId): ConversionResult<Omit<Hir.MethodDeclaration<Checked>, keyof Hir.NodeHeader | "kind">> {
  const callable = member.body === null && member.flags.includes("Ambient")
    ? classCallableHeader(context, member, parent, identity)
    : declaredCallableBody(lowering, member, parent);
  if (callable.kind !== "complete") return callable;
  const name = propertyName(context, member.name, identity);
  if (name.kind !== "complete") return name;
  return { kind: "complete", value: { ...callable.value, fullSignature: null, name: name.value,
    postfixToken: member.postfixToken === null ? null : token(member.postfixToken) } };
}

function classCallableHeader(context: DeclarationLowering, node: WrittenClassCallable, owner: DefId, identity: DefId):
  ConversionResult<Omit<Hir.ConstructorDeclaration<Checked>, keyof Hir.NodeHeader | "kind">> {
  const header = bodylessCallableHeader(context, node, owner, identity, (type, typeOwner) => lowerCheckedType(context, type, typeOwner));
  if (header.kind !== "complete") return header;
  return { kind: "complete", value: { ...header.value, modifiers: lowerCheckedModifiers(node.modifiers), asteriskToken: null, body: null } };
}

function isExpression(node: Hir.SyntaxNode<Syntax>): node is Hir.Expression<Syntax> {
  return expressionKinds.includes(node.kind);
}

function* declarationInitializers(list: Hir.VariableDeclarationList<Syntax>, owner: DefId): Generator<CheckedWork, void, undefined> {
  for (const declaration of list.declarations.nodes) {
    const pending = declaration.name.kind === "Identifier" ? [] : [declaration.name.elements.nodes.values()];
    while (pending.length !== 0) {
      const cursor = pending.at(-1);
      if (cursor === undefined) return throwInvariant(invariant("A binding walk requires its actual pending pattern."));
      const next = cursor.next();
      if (next.done) { pending.pop(); continue; }
      const element = next.value;
      if (element.name !== null && element.name.kind !== "Identifier") pending.push(element.name.elements.nodes.values());
      if (element.initializer !== null) yield { kind: "expression", node: element.initializer, owner };
    }
    if (declaration.initializer !== null) yield { kind: "expression", node: declaration.initializer, owner };
  }
}

function* callableChildren(node: WrittenCallable, owner: DefId): Generator<CheckedWork, void, undefined> {
  for (const child of iterateChildrenOfSyntax(node)) {
    if (child.kind === "Parameter") {
      for (const item of iterateChildrenOfSyntax(child))
        if (item === child.initializer && child.initializer !== null)
          yield { kind: "expression", node: child.initializer, owner };
    } else if (child === node.body && node.body !== null) {
      yield node.body.kind === "Block" ? { kind: "statement", node: node.body, owner }
        : { kind: "expression", node: node.body, owner };
    }
  }
}

function* checkedChildren(work: CheckedWork, ownerOf: (node: NodeId) => DefId): Generator<CheckedWork, void, undefined> {
  const { node, owner } = work;
  if (node.kind === "FunctionDeclaration") {
    yield* callableChildren(node, owner);
    return;
  }
  let statementIndex = 0;
  for (const child of iterateChildrenOfSyntax(node)) {
    if (work.kind === "expression") {
      if (node.kind === "TemplateExpression" && child.kind === "TemplateSpan")
        yield { kind: "expression", node: child.expression, owner };
      else if (node.kind === "ObjectLiteralExpression" && child.kind === "PropertyAssignment")
        yield { kind: "expression", node: child.initializer, owner };
      else if (node.kind === "ObjectLiteralExpression" && child.kind === "ShorthandPropertyAssignment" && child.name.kind === "Identifier")
        yield { kind: "expression", node: child.name, owner };
      else if (node.kind === "ObjectLiteralExpression" && child.kind === "SpreadAssignment")
        yield { kind: "expression", node: child.expression, owner };
      else if (node.kind === "ObjectLiteralExpression" && child.kind === "MethodDeclaration") {
        const methodOwner = ownerOf(child.id);
        if (child.name.kind === "ComputedPropertyName") yield { kind: "expression", node: child.name.expression, owner };
        yield* callableChildren(child, methodOwner);
      }
      else if (isExpression(child) && !(node.kind === "PropertyAccessExpression" && child === node.name))
        yield { kind: "expression", node: child, owner };
    } else if (node.kind === "Block" || node.kind === "ModuleBlock") {
      const statement = node.statements.nodes[statementIndex++];
      if (statement === undefined || statement !== child) return throwInvariant(invariant("A block child is not its canonical statement occurrence."));
      yield { kind: "statement", node: statement, owner };
    } else if (node.kind === "LabeledStatement") {
      if (child === node.statement) yield { kind: "statement", node: node.statement, owner };
    } else if (node.kind === "TryStatement") {
      if (child === node.tryBlock || child.kind === "Block" && child === node.finallyBlock)
        yield { kind: "statement", node: child, owner };
      else if (child.kind === "CatchClause" && child === node.catchClause) yield { kind: "statement", node: child.block, owner };
    } else if (node.kind === "ModuleDeclaration") {
      if (child === node.body && (child.kind === "ModuleBlock" || child.kind === "ModuleDeclaration"))
        yield { kind: "statement", node: child, owner };
    } else if (node.kind === "ReturnStatement" || node.kind === "ThrowStatement" || node.kind === "ExpressionStatement") {
      if (child === node.expression && node.expression !== null) yield { kind: "expression", node: node.expression, owner };
    } else if (node.kind === "IfStatement") {
      if (child === node.expression) yield { kind: "expression", node: node.expression, owner };
      else if (child === node.thenStatement) yield { kind: "statement", node: node.thenStatement, owner };
      else if (child === node.elseStatement && node.elseStatement !== null) yield { kind: "statement", node: node.elseStatement, owner };
    } else if (node.kind === "SwitchStatement") {
      if (child === node.expression) yield { kind: "expression", node: node.expression, owner };
      else if (child === node.caseBlock) for (const clause of node.caseBlock.clauses.nodes) {
        if (clause.kind === "CaseClause") yield { kind: "expression", node: clause.expression, owner };
        for (const statement of clause.statements.nodes) yield { kind: "statement", node: statement, owner };
      }
    } else if (node.kind === "WhileStatement" || node.kind === "DoStatement") {
      if (child === node.expression) yield { kind: "expression", node: node.expression, owner };
      else if (child === node.statement) yield { kind: "statement", node: node.statement, owner };
    } else if (node.kind === "ForStatement") {
      if (child === node.statement) yield { kind: "statement", node: node.statement, owner };
      else if (child.kind === "VariableDeclarationList" && child === node.initializer) {
        yield* declarationInitializers(child, owner);
      }
      else if (isExpression(child)) yield { kind: "expression", node: child, owner };
    } else if (node.kind === "ForOfStatement" || node.kind === "ForInStatement") {
      if (child === node.statement) yield { kind: "statement", node: node.statement, owner };
      else if (child === node.expression) yield { kind: "expression", node: node.expression, owner };
      else if (child === node.initializer && isExpression(node.initializer))
        yield { kind: "expression", node: node.initializer, owner };
    } else if (node.kind === "VariableStatement" && child === node.declarationList) {
      yield* declarationInitializers(child, owner);
    } else if (node.kind === "EnumDeclaration" && child.kind === "EnumMember") {
      if (child.name.kind === "ComputedPropertyName") yield { kind: "expression", node: child.name.expression, owner };
      if (child.initializer !== null) yield { kind: "expression", node: child.initializer, owner };
    } else if (node.kind === "ClassDeclaration") {
      if (child.kind === "HeritageClause") {
        for (const operand of child.types.nodes)
          if (operand.expression.kind !== "Identifier") yield { kind: "expression", node: operand.expression, owner };
      } else if (child.kind === "PropertyDeclaration") {
        if (child.name.kind === "ComputedPropertyName") yield { kind: "expression", node: child.name.expression, owner };
        if (child.initializer !== null) yield { kind: "expression", node: child.initializer, owner };
      } else if (child.kind === "ClassStaticBlockDeclaration") yield { kind: "statement", node: child.body, owner: ownerOf(child.id) };
      else if (isClassCallable(child)) {
        const memberOwner = ownerOf(child.id);
        if (child.kind !== "Constructor" && child.name.kind === "ComputedPropertyName")
          yield { kind: "expression", node: child.name.expression, owner: memberOwner };
        yield* callableChildren(child, memberOwner);
      }
    }
  }
}

function lowerStatements(lowering: Lowering, owner: DefId): ConversionResult<void> {
  type Frame = { readonly work: CheckedWork; readonly children: Generator<CheckedWork, void, undefined>;
    readonly context: "execution" | FieldSelectorContext };
  const declarations = declarationLowering(lowering);
  const typeOf: TypeReader = (node, owner) => lowerCheckedType(declarations, node, owner);
  const ownerOf = (node: NodeId) => definitionOf(lowering, node);
  const pending: Frame[] = [];
  const enter = (work: CheckedWork): Frame => {
    const node = work.node;
    if (work.kind === "statement" && (node.kind === "FunctionDeclaration" || node.kind === "ModuleDeclaration" || node.kind === "ClassDeclaration")) {
      const definition = definitionOf(lowering, node.id);
      return { work, children: checkedChildren({ ...work, owner: definition }, ownerOf), context: "execution" };
    }
    const role = node.kind === "ArrowFunction" ? lowering.layoutSelectors?.get(node.id) : undefined;
    if (role === undefined && (node.kind === "ArrowFunction" || node.kind === "FunctionExpression"))
      return { work, children: callableChildren(node, ownerOf(node.id)), context: "execution" };
    if (role === undefined) return { work, children: checkedChildren(work, ownerOf), context: "execution" };
    const use = lowering.memberUses.get(role.selector.access.node);
    if (use?.kind !== "property") return throwInvariant(invariant("A field selector requires the captured actual property use."));
    return { work, children: checkedChildren(work, ownerOf), context: { kind: "layout-selector", role, use } };
  };
  for (const node of lowering.raw.tree.statements.nodes) {
    pending.push(enter({ kind: "statement", node, owner }));
    for (let frame = pending.pop(); frame !== undefined; frame = pending.pop()) {
      const next = frame.children.next();
      if (!next.done) { pending.push(frame, enter(next.value)); continue; }
      if (frame.work.kind === "expression") {
        const converted = completeExpression(lowering, frame.work.node, frame.work.owner, typeOf, frame.context);
        if (converted.kind !== "complete") return converted;
      } else {
        const converted = buildStatement(lowering, frame.work.node, frame.work.owner);
        if (converted.kind !== "complete") return converted;
        lowering.statements.set(frame.work.node.id, converted.value);
      }
    }
  }
  return { kind: "complete", value: undefined };
}

function functionDeclaration(lowering: Lowering, node: Hir.FunctionDeclaration<Syntax>, owner: DefId): ConversionResult<Hir.FunctionDeclaration<Checked>> {
  const callable = declaredCallableBody(lowering, node, owner);
  if (callable.kind !== "complete") return callable;
  const name = node.name;
  return { kind: "complete", value: { ...headerOf(node), ...callable.value, kind: node.kind, fullSignature: null,
    name: name === null ? null : { ...headerOf(name), kind: "Identifier", text: name.text,
      tsonic: { core: coreOf(lowering, name.id), role: "declaration-name", declaration: targetOf(lowering, node.id) } } } };
}

type CallableRoot<Phase extends Hir.Phase> = Hir.Block<Phase> | Hir.Expression<Phase>;
type CheckedCallableBody<Root extends CallableRoot<Checked>, Annotation> = Pick<Hir.FunctionDeclaration<Checked>, "modifiers" | "asteriskToken" | "typeParameters" | "parameters" | "type"> & {
  readonly body: Root;
  readonly tsonic: Annotation;
};

function blockCallableRoot(lowering: Lowering, node: CallableRoot<Syntax>): Hir.Block<Checked> {
  if (node.kind !== "Block") return throwInvariant(invariant("A declaration body must retain its actual block syntax."));
  return block(lowering, node);
}

function closureCallableRoot(lowering: Lowering, node: CallableRoot<Syntax>): CallableRoot<Checked> {
  return node.kind === "Block" ? block(lowering, node) : expression(lowering, node);
}

function declaredCallableBody(lowering: Lowering, node: Hir.FunctionDeclaration<Syntax> | WrittenClassCallable, owner: DefId):
  ConversionResult<CheckedCallableBody<Hir.Block<Checked>, Hir.CheckedCallable>> {
  return callableBody(lowering, node, blockCallableRoot, (definition, body, original, parameters) => {
    const signature = signatureOf(lowering, original);
    if (signature.kind !== "complete") return signature;
    return { kind: "complete", value: callableAnnotation(coreOf(lowering, node.id), memoryOf(lowering, node.id),
      owner, definition, body, signature.value, parameters) };
  });
}

function callableAnnotation(core: Hir.HirCoreCapture, memory: Hir.CheckedCallable["memory"], parent: DefId, definition: DefId,
  body: BodyId, signature: Hir.HirCallableEndpoint["signature"], parameters: Hir.FunctionDeclaration<Checked>["typeParameters"]):
  Hir.CheckedCallable & { readonly body: BodyId } {
  return { core, memory, parent, definition, body, attributes: [],
    parameters: parameters?.nodes.map(parameter => parameter.tsonic.parameter) ?? [],
    signatures: [{ declaration: definition, role: "api-body", signature, body }] };
}

function nestedCallableParent(lowering: Lowering, definition: DefId): DefId | TypePublicationStop {
  const owner = admitTypePublicationStep(lowering.typeWork, 1 + definition.length, 5);
  if (owner !== null) return owner;
  const path = decodeDefId(definition);
  if (path.kind !== "decoded" || path.value.segments.length === 0)
    return throwInvariant(invariant("A nested callable must retain its own declaration path."));
  return encodeDefId({ module: path.value.module, segments: path.value.segments.slice(0, -1) });
}

function buildClosure(lowering: Lowering, node: ClosureSyntax, value: Hir.CheckedValue):
  ConversionResult<Hir.ArrowFunction<Checked> | Hir.FunctionExpression<Checked>> {
  const stop = admitTypePublicationStep(lowering.typeWork, 2, 2);
  if (stop !== null) return stop;
  const prepared = callableBody<CallableRoot<Checked>, Hir.CheckedClosure>(lowering, node, closureCallableRoot,
    (definition, body, original, parameters) => {
      const signature = signatureOf(lowering, original);
      if (signature.kind !== "complete") return signature;
      const parent = nestedCallableParent(lowering, definition);
      if (typeof parent !== "string") return parent;
      if (value.views.read.kind === "available") {
        const paid = admitTypePublicationStep(lowering.typeWork, 3);
        if (paid !== null) return paid;
        const callable = readType(lowering.deps.types, value.views.read.value);
        if ((callable.kind !== "callable" && callable.kind !== "shape") || callable.calls.length !== 1
          || callable.calls[0] !== signature.value
          || readSignature(lowering.deps.types, signature.value).declaration !== definition)
          return throwInvariant(invariant("A closure value must retain its actual authored callable signature."));
      }
      const callable = callableAnnotation(coreOf(lowering, node.id), value.memory, parent, definition, body, signature.value, parameters);
      return { kind: "complete", value: { ...value, ...callable,
        captures: lowering.captures.get(body)?.ordered ?? [], capturesReceiver: lowering.receiverArrows?.has(node.id) === true } };
    });
  if (prepared.kind !== "complete") return prepared;
  const { body, ...parts } = prepared.value;
  const closure = { ...headerOf(node), ...parts, fullSignature: null };
  if (node.kind === "ArrowFunction")
    return { kind: "complete", value: { ...closure, kind: node.kind, body, equalsGreaterThanToken: token(node.equalsGreaterThanToken) } };
  if (body.kind !== "Block") return throwInvariant(invariant("A function expression must retain its actual block body."));
  const name = node.name;
  return { kind: "complete", value: { ...closure, kind: node.kind, body, name: name === null ? null : {
    ...headerOf(name), kind: "Identifier", text: name.text,
    tsonic: { core: coreOf(lowering, name.id), role: "declaration-name", declaration: targetOf(lowering, node.id) },
  } } };
}

function callableBody<Root extends CallableRoot<Checked>, Annotation>(lowering: Lowering, node: WrittenCallable,
  lowerRoot: (lowering: Lowering, node: CallableRoot<Syntax>) => Root,
  annotate: (definition: DefId, body: BodyId, signature: RawSignatureId,
    parameters: Hir.FunctionDeclaration<Checked>["typeParameters"]) => ConversionResult<Annotation>): ConversionResult<CheckedCallableBody<Root, Annotation>> {
  const definition = definitionOf(lowering, node.id);
  const bodyNode = node.body;
  if (bodyNode === null) return throwInvariant(invariant("A callable of a written form must retain its actual authored body."));
  const body = encodeBodyId({ owner: definition, role: "function", ordinal: 0 });
  const declarations = declarationLowering(lowering);
  const own = typeParameters(declarations, node.typeParameters, definition,
    (type, typeOwner) => lowerCheckedType(declarations, type, typeOwner));
  if (own.kind !== "complete") return own;
  // The checked signature: the checker's own parameter and result types from capture's signature row, never another slot's.
  const association = lowering.associations.get(node.id);
  const advertised = association?.advertised[0];
  const rawSignature = advertised === undefined ? undefined : lowering.raw.types.signatures[advertised];
  if (association === undefined || association.advertised.length !== 1 || rawSignature === undefined
    || !sameSource(rawSignature.declaration, { module: lowering.raw.module, node: node.id })
    || association.body.kind !== "available" || !sameSource(association.body.value, { module: lowering.raw.module, node: bodyNode.id })
    || rawSignature.kind !== (node.kind === "Constructor" ? "construct" : "call"))
    return throwInvariant(invariant("A callable must retain its actual captured signature and body."));
  // An explicit this receiver is not an ordinary parameter (K-3361): its lowering is outside the written slice.
  if (rawSignature.receiver.kind !== "available" || rawSignature.receiver.value !== null)
    throw new TypeError("front: a function with an explicit this receiver, or whose receiver is not captured, is not implemented");
  if (rawSignature.parameters.length !== node.parameters.nodes.length)
    return throwInvariant(invariant("A function of a written form has no captured signature with one row per parameter."));
  if (rawSignature.result.kind !== "available") throw new TypeError("front: a function whose checked result type is not captured is not implemented");
  const signatureParameters = node.parameters.nodes;
  const parameters: { readonly lowered: Hir.ParameterDeclaration<Checked>; readonly definition: DefId; readonly role: Hir.HirParam["role"];
    readonly checkedType: TyId; readonly passing: PassingMode; readonly initializer: BodyId | null }[] = [];
  for (const [index, parameter] of signatureParameters.entries()) {
    const parameterDefinition = definitionOf(lowering, parameter.id);
    const declared = parameter.type === null ? null : typeNode(lowering, parameter.type, parameterDefinition);
    if (declared !== null && declared.kind !== "complete") return declared;
    const declaredType: Hir.CapturedFact<TyId | null> = declared === null ? { kind: "available", value: null } : declared.value.type;
    const checkedParameter = rawSignature.parameters[index];
    if (checkedParameter?.declaration?.module !== lowering.raw.module || checkedParameter.declaration.node !== parameter.id)
      return throwInvariant(invariant("A parameter must retain its exact captured signature row."));
    if (checkedParameter.passing.kind !== "available")
      throw new TypeError("front: a callable parameter whose captured passing mode is unavailable is not implemented (" + checkedParameter.passing.reason + ")");
    const checkedType = typeOf(lowering, checkedParameter.type);
    if (checkedType.kind !== "complete") return checkedType;
    const rest = parameter.dotDotDotToken;
    if ((checkedParameter.kind === "rest") !== (rest !== null))
      return throwInvariant(invariant("A rest formal must keep its one authored, unexpanded signature position."));
    if (rest !== null) {
      const stop = admitTypePublicationStep(lowering.typeWork);
      if (stop !== null) return stop;
      if (readType(lowering.deps.types, checkedType.value).kind !== "array")
        throw new TypeError("front: a non-array executable rest formal is not implemented");
    }
    const initializerBody = parameter.initializer === null ? null : encodeBodyId({ owner: parameterDefinition, role: "default-argument", ordinal: 0 });
    const initializer = parameter.initializer === null ? null : expression(lowering, parameter.initializer);
    if (initializerBody !== null && initializer !== null) lowering.bodies.push({
      body: initializerBody, owner: parameterDefinition, params: [], locals: [], root: initializer, captures: [], scopes: [],
      reachesEnd: null, suspension: null, candidateLists: lowering.candidateLists.get(initializerBody) ?? [], nestedBodies: [],
    });
    if (parameter.name.kind !== "Identifier") return throwInvariant(invariant("A parameter of a written form has no identifier name."));
    const target = targetOf(lowering, parameter.id);
    const core = coreOf(lowering, parameter.id);
    const passing = checkedParameter.passing.value;
    if (core.argumentPassing.kind === "available" && core.argumentPassing.value !== null && core.argumentPassing.value.mode !== passing)
      return throwInvariant(invariant("A formal's declaration passing fact must agree with its actual signature."));
    const lowered: Hir.ParameterDeclaration<Checked> = { ...headerOf(parameter), kind: "Parameter", modifiers: lowerCheckedModifiers(parameter.modifiers),
      dotDotDotToken: rest === null ? null : token(rest),
      name: { ...headerOf(parameter.name), kind: "Identifier", text: parameter.name.text, tsonic: { core: coreOf(lowering, parameter.name.id), role: "declaration-name", declaration: target } },
      questionToken: parameter.questionToken === null ? null : token(parameter.questionToken),
      type: declared === null ? null : declared.value.node, initializer,
      tsonic: { core, parent: definition, attributes: [], memory: memoryOf(lowering, parameter.id), declaration: target,
        declaredType, inferredTypeBound: null, initializer: initializerBody } };
    const role = rest !== null ? "rest" : initializerBody !== null ? "default" : checkedParameter.kind === "optional" ? "optional" : "required";
    parameters.push({ lowered, definition: parameterDefinition, role, checkedType: checkedType.value, passing, initializer: initializerBody });
  }
  const returnType = node.type === null ? null : typeNode(lowering, node.type, definition);
  if (returnType !== null && returnType.kind !== "complete") return returnType;
  const item = (target: NodeId, itemOwner: DefId): SourceNodeRef => ({ kind: "item", value: { owner: itemOwner, node: target } });
  const metadata = annotate(definition, body, rawSignature.id, own.value);
  if (metadata.kind !== "complete") return metadata;
  const modifiers = lowerCheckedModifiers(node.modifiers);
  const marker = node.asteriskToken;
  const asteriskToken = marker === null ? null : token(marker);
  const asynchronous = modifiers?.nodes.some(modifier => modifier.kind === "AsyncKeyword") === true;
  let suspension: Hir.HirSuspension | null = null;
  if (asynchronous || asteriskToken !== null) {
    const selected = lowerSuspension(lowering, node.id,
      asteriskToken === null ? "async" : asynchronous ? "async-generator" : "generator");
    if (selected.kind !== "complete") return selected;
    suspension = selected.value;
  }
  const loweredBody = lowerRoot(lowering, bodyNode);
  lowering.bodies.push({
    body, owner: definition,
    params: parameters.map((parameter, index) => ({ local: localId(index), declaration: parameter.definition,
      role: parameter.role, passing: parameter.passing, initializer: parameter.initializer })),
    locals: [...parameters.map((parameter, index): Hir.HirLocal => ({ id: localId(index), declaration: item(parameter.lowered.id, parameter.definition),
      name: parameter.lowered.name.kind === "Identifier" ? parameter.lowered.name.text : "", role: "parameter",
      checkerSlot: { kind: "available", value: parameter.checkedType }, capturedFrom: null, mutable: true })),
      ...lowering.variableLocals.get(body) ?? []],
    root: loweredBody, captures: [], scopes: [], reachesEnd: association.reachesEnd, suspension, candidateLists: lowering.candidateLists.get(body) ?? [], nestedBodies: [],
  });
  return { kind: "complete", value: { modifiers, asteriskToken, typeParameters: own.value,
    parameters: { loc: node.parameters.loc, nodes: parameters.map(parameter => parameter.lowered) },
    type: returnType === null ? null : returnType.value.node, body: loweredBody,
    tsonic: metadata.value } };
}

/**
 * The checked module of one raw capture. The written kinds and forms are the only ones lowered; a module holding
 * any other is refused at once by the one check of the development frontier.
 */
function referenceTargets(raw: RawModule): ReadonlyMap<NodeId, RawReference> {
  const references = new Map<NodeId, RawReference>();
  for (const reference of raw.references) {
    if (reference.occurrence.module !== raw.module || references.has(reference.occurrence.node))
      return throwInvariant(invariant("Each use must retain one complete captured target in its actual module."));
    references.set(reference.occurrence.node, reference);
  }
  return references;
}

function memberUsesOf(raw: RawModule): Pick<Lowering, "memberUses" | "enumQualifiers"> {
  const uses = new Map<NodeId, RawMemberUse>();
  const qualifiers = new Map<NodeId, RawNodeRef>();
  let previous = -1;
  for (const use of raw.memberUses) {
    if (use.occurrence.module !== raw.module || use.occurrence.node <= previous)
      return throwInvariant(invariant("Member uses retain their actual module and unique syntax order."));
    previous = use.occurrence.node;
    uses.set(use.occurrence.node, use);
    if (use.kind === "enum") {
      if (use.receiver.module !== raw.module || qualifiers.has(use.receiver.node))
        return throwInvariant(invariant("An enum qualifier has one actual occurrence in this source module."));
      qualifiers.set(use.receiver.node, use.owner);
    }
  }
  return { memberUses: uses, enumQualifiers: qualifiers };
}

function storageCaptures(raw: RawModule): Map<NodeId, RawStorageCapture> {
  const rows = new Map<NodeId, RawStorageCapture>();
  let previous = -1;
  for (const row of raw.storage) {
    if (row.node.module !== raw.module || row.node.node <= previous)
      throw new TypeError("front: storage captures retain their actual module and unique syntax order");
    previous = row.node.node;
    rows.set(row.node.node, row);
  }
  return rows;
}

function moduleLinks(raw: RawModule): ReadonlyMap<NodeId, RawModuleLink> {
  const links = new Map<NodeId, RawModuleLink>();
  for (const link of raw.links) {
    if (link.specifier.module !== raw.module || links.has(link.specifier.node))
      return throwInvariant(invariant("Each module specifier must retain one actual captured module-link row."));
    links.set(link.specifier.node, link);
  }
  return links;
}

function authoredAnnotations(raw: RawModule) {
  const selected = new Map<NodeId, RawModule["annotations"][number]>();
  let hasOptionalProperties = false;
  let previous = -1;
  for (const annotation of raw.annotations) {
    const { node, type } = annotation;
    const row = raw.types.types[type];
    const source = { module: raw.module, node };
    const component = row === undefined ? undefined : raw.types.components[row.component];
    if (node <= previous || row?.id !== type || !sameSource(row.authoredTypeNode, source)
      || component?.path !== null || !sameSource(component.root, source))
      return throwInvariant(invariant("Each authored annotation must name its own captured source root and answer."));
    if (annotation.optionalPropertyStorage !== undefined) hasOptionalProperties = true;
    selected.set(node, annotation);
    previous = node;
  }
  return { selected, hasOptionalProperties };
}

function lowerCallableFamilies(deps: LowerDeps, raw: RawModule, associations: ReadonlyMap<NodeId, RawCallableAssociation>):
  ConversionResult<{ readonly families: readonly Hir.HirCallableFamily[]; readonly advertised: ReadonlyMap<NodeId, Hir.HirCallableFamily> }> {
  const families: Hir.HirCallableFamily[] = [];
  const advertised = new Map<NodeId, Hir.HirCallableFamily>();
  if (raw.callableFamilies.length === 0) return { kind: "complete", value: { families, advertised } };
  const setup = admitTypePublicationStep(deps.typeWork, 1, 4);
  if (setup !== null) return setup;
  const implementations = new Set<NodeId>();
  const fail = () => throwInvariant(invariant("A callable family must retain its actual ordered checked headers and unique implementation."));
  const associationOf = (reference: RawNodeRef): RawCallableAssociation | null => {
    if (reference.module !== raw.module) return null;
    const association = associations.get(reference.node);
    const signature = association?.advertised[0];
    const source = signature === undefined ? undefined : raw.types.signatures[signature]?.declaration;
    return association?.advertised.length === 1 && source?.module === raw.module && source.node === reference.node
      ? association : null;
  };
  for (let position = 0; position < raw.callableFamilies.length; position += 1) {
    const stop = admitTypePublicationStep(deps.typeWork, 1, 3);
    if (stop !== null) return stop;
    const family = raw.callableFamilies[position];
    if (family === undefined) return fail();
    const implementation = family.implementation;
    const owner = associationOf(implementation);
    if (owner?.body.kind !== "available" || owner.body.value.module !== raw.module || owner.bodyParameters.kind !== "available"
      || implementations.has(implementation.node) || advertised.has(implementation.node) || family.headers.length === 0) return fail();
    implementations.add(implementation.node);
    const headers: DefId[] = [];
    const checkedFamily: Hir.HirCallableFamily = { implementation: deps.definitionOf(implementation), headers };
    let previous = -1;
    for (let index = 0; index < family.headers.length; index += 1) {
      const paid = admitTypePublicationStep(deps.typeWork, 1, 2);
      if (paid !== null) return paid;
      const header = family.headers[index];
      if (header === undefined || header.node <= previous || header.node >= implementation.node
        || advertised.has(header.node) || implementations.has(header.node)) return fail();
      const offered = associationOf(header);
      if (offered?.body.kind !== "available" || !sameSource(offered.body.value, owner.body.value)
        || offered.bodyParameters.kind !== "available" || offered.bodyParameters.value.length !== owner.bodyParameters.value.length)
        return fail();
      for (let formal = 0; formal < owner.bodyParameters.value.length; formal += 1) {
        const paid = admitTypePublicationStep(deps.typeWork);
        if (paid !== null) return paid;
        const expected = owner.bodyParameters.value[formal];
        const actual = offered.bodyParameters.value[formal];
        if (expected === undefined || actual === undefined || !sameSource(actual, expected)) return fail();
      }
      previous = header.node;
      advertised.set(header.node, checkedFamily);
      headers.push(deps.definitionOf(header));
    }
    families.push(checkedFamily);
  }
  return { kind: "complete", value: { families, advertised } };
}

export function lowerRawModule(deps: LowerModuleDeps, raw: RawModule): Result<LoweredModule> {
  const layout = layoutSourceRoles(raw);
  const associations = new Map(raw.callableAssociations.filter(entry => entry.declaration.module === raw.module).map(entry => [entry.declaration.node, entry]));
  const callables = lowerCallableFamilies(deps, raw, associations);
  if (callables.kind !== "complete") return publicationRefusal(raw, callables);
  refuseUnwritten(raw.tree, layout, callables.value.advertised);
  const exported = deps.exportsOf(raw.module);
  if (exported === null || exported.module !== raw.module)
    return throwInvariant(invariant("Checked lowering requires the actual completed B1 module export and binding inventory."));
  const propertyNames = sourcePropertyNames(raw.module, raw.propertyNames);
  const moduleDefinition = deps.definitionOf({ module: raw.module, node: raw.tree.id });
  const moduleBody: BodyId = encodeBodyId({ owner: moduleDefinition, role: "module", ordinal: 0 });
  const calls = new Map<NodeId, RawCallSelection>();
  let lexicalRoots: Set<NodeId> | null = null;
  for (const call of raw.calls) {
    const invocation = call.invocation;
    if (invocation.module !== raw.module) continue;
    calls.set(invocation.node, call);
    if (call.kind !== "applicable") continue;
    const lexicalCallee = call.lexicalCallee;
    if (lexicalCallee === null) continue;
    const paid = admitTypePublicationStep(deps.typeWork, 2, lexicalRoots === null ? 3 : 2);
    if (paid !== null) return publicationRefusal(raw, paid);
    const roots = lexicalRoots ??= new Set();
    if (lexicalCallee.declaration.module !== raw.module || lexicalCallee.formal.module !== raw.module)
      return throwInvariant(invariant("The lexical signature and formal must belong to the actual call module."));
    roots.add(invocation.node);
    roots.add(lexicalCallee.declaration.node);
  }
  const structure = nodeBodies(raw, moduleBody, moduleDefinition, deps, propertyNames, layout, lexicalRoots);
  if ("kind" in structure) return publicationRefusal(raw, structure);
  const definitionAt = structure.definitions;
  const variableLocals = new Map<BodyId, Hir.HirLocal[]>();
  const conversion = createTypeConversion(deps, raw);
  let protocols: Map<NodeId, RawProtocolCapture> | null = null;
  if (raw.protocols.length !== 0) {
    const setup = admitTypePublicationStep(conversion.typeWork, 1, 1);
    if (setup !== null) return publicationRefusal(raw, setup);
    protocols = new Map();
    for (let index = 0; index < raw.protocols.length; index += 1) {
      const stop = admitTypePublicationStep(conversion.typeWork, 1, 1);
      if (stop !== null) return publicationRefusal(raw, stop);
      const row = raw.protocols[index];
      if (row === undefined || row.node.module !== raw.module || protocols.has(row.node.node))
        return throwInvariant(invariant("A captured protocol requires a unique actual local source occurrence."));
      protocols.set(row.node.node, row);
    }
  }
  let writeDiagnostics: Map<NodeId, CheckerDiagnosticRef[]> | null = null;
  let operatorDiagnostics: Map<NodeId, RejectedOperator> | null = null;
  for (let index = 0; index < raw.diagnosticCoverage.length; index += 1) {
    const read = admitTypePublicationStep(deps.typeWork, 1);
    if (read !== null) return publicationRefusal(raw, read);
    const row = raw.diagnosticCoverage[index];
    if (row === undefined) return throwInvariant(invariant("A checked diagnostic requires its coverage row."));
    const purpose = row.purpose;
    if (row.kind === "complete" && purpose?.kind === "other" && row.obligations.length === 1) {
      const inspect = admitTypePublicationStep(deps.typeWork, 1);
      if (inspect !== null) return publicationRefusal(raw, inspect);
      const edge = row.obligations[0];
      if (edge?.kind !== "operator") continue;
      const authenticate = admitTypePublicationStep(deps.typeWork, 12);
      if (authenticate !== null) return publicationRefusal(raw, authenticate);
      const left = raw.types.components[edge.left];
      const right = raw.types.components[edge.right];
      const operation = edge.operation.node;
      if (row.root.module !== raw.module || row.root.index !== index || raw.checkerDiagnostics[index]?.severity !== "error"
        || edge.site.module !== raw.module || edge.operation.module !== raw.module || edge.application !== null
        || edge.diagnostic.module !== raw.module || edge.diagnostic.index !== index || edge.root.module !== raw.module || edge.root.index !== index
        || left?.id !== edge.left || left.path !== null || left.root.module !== raw.module
        || right?.id !== edge.right || right.path !== null || right.root.module !== raw.module
        || edge.site.node !== operation && edge.site.node !== left.root.node && edge.site.node !== right.root.node)
        return throwInvariant(invariant("A rejected operator requires its actual local root and direct operand components."));
      const previous = operatorDiagnostics?.get(operation);
      const retain = admitTypePublicationStep(deps.typeWork, 2, operatorDiagnostics === null ? 5 : previous === undefined ? 4 : 1);
      if (retain !== null) return publicationRefusal(raw, retain);
      if (previous === undefined) (operatorDiagnostics ??= new Map()).set(operation, { left: left.root.node, right: right.root.node, roots: [row.root] });
      else {
        if (previous.left !== left.root.node || previous.right !== right.root.node)
          return throwInvariant(invariant("One rejected operator cannot borrow another operand pair."));
        previous.roots.push(row.root);
      }
      continue;
    }
    if (purpose?.kind !== "return" && purpose?.kind !== "initializer") continue;
    const site = purpose.kind === "return" ? purpose.statement : purpose.expression;
    if (row.root.module !== raw.module || row.root.index !== index)
      return throwInvariant(invariant("A rejected write requires its actual original local diagnostic."));
    const previous = writeDiagnostics?.get(site);
    const retain = admitTypePublicationStep(deps.typeWork, 1, writeDiagnostics === null ? 4 : previous === undefined ? 3 : 1);
    if (retain !== null) return publicationRefusal(raw, retain);
    if (previous === undefined) (writeDiagnostics ??= new Map()).set(site, [row.root]);
    else previous.push(row.root);
  }
  const annotations = authoredAnnotations(raw);
  const lowering: Lowering = {
    suspended: null,
    checkedBindings: deps.checkedBindings,
    ...conversion, bodyOf: structure.bodyOf, receiverArrows: structure.receiverArrows, definitionAt, lexicalScopes: structure.lexicalScopes,
    captureParent: structure.captureParent, captures: new Map(),
    enums: new Map(raw.enums.map(row => [row.declaration.node, row])),
    assignmentTargets: structure.assignmentTargets,
    labelTargets: structure.labelTargets,
    layoutQuotes: layout?.quotes ?? null,
    layoutSelectors: layout?.selectors ?? null,
    core: new Map(raw.core.filter(entry => entry.node.module === raw.module).map(entry => [entry.node.node, entry])), absentCore: null,
    storage: storageCaptures(raw),
    views: new Map(raw.checkerViews.filter(view => view.node.module === raw.module).map(view => [view.node.node, view])),
    references: referenceTargets(raw), links: moduleLinks(raw), ...memberUsesOf(raw),
    propertyNames,
    locals: new Map(structure.locals), variableLocals, inferredStorage: new Map(), bodies: [], expressions: new Map(), statements: new Map(),
    calls, protocols, writeDiagnostics, operatorDiagnostics, candidateLists: new Map(),
    associations, advertised: callables.value.advertised,
    authoredTypes: annotations.selected, nativeArrayReferences: null, nativeArraySelections: null,
  };
  for (const { node, mutable, local, role } of structure.variables) {
    if (node.name?.kind !== "Identifier") return throwInvariant(invariant("A storage declaration has no actual identifier name."));
    const checked = lowering.views.get(node.id);
    if (checked === undefined) return throwInvariant(invariant("A local variable requires its own captured checked type."));
    const checkerSlot = typeFactOf(lowering, checked.read);
    if (checkerSlot.kind !== "complete") return publicationRefusal(raw, checkerSlot);
    if (role === "binding" && mutable && node.kind === "VariableDeclaration" && node.type === null && node.initializer !== null
      && checked.read.kind === "available" && checkerSlot.value.kind === "available") {
      let owner = checked.inferredStorageAlias;
      if (owner === null) {
        const stop = admitTypePublicationStep(lowering.typeWork);
        if (stop !== null) return publicationRefusal(raw, stop);
        const form = raw.types.types[checked.read.value]?.form;
        if (form?.kind === "available" && form.value.kind === "declared" && form.value.facet === "instance"
          && form.value.nativeArrayReadonly === null) owner = form.value.declaration;
      }
      if (owner !== null) lowering.inferredStorage.set(node.id, owner);
    }
    const rows = variableLocals.get(local.body) ?? [];
    rows.push({ id: local.local, declaration: { kind: "item", value: { owner: definitionOf(lowering, node.id), node: node.id } },
      name: node.name.text, role, checkerSlot: checkerSlot.value,
      capturedFrom: null, mutable });
    variableLocals.set(local.body, rows);
  }
  const statements = lowerStatements(lowering, moduleDefinition);
  if (statements.kind !== "complete") return publicationRefusal(raw, statements);
  for (const { node, body, owner } of structure.layoutRoots) {
    const root = lowering.expressions.get(node);
    if (root === undefined) return throwInvariant(invariant("The private Layout operand body must retain its actual lowered expression."));
    lowering.bodies.push({ body, owner, params: [], locals: variableLocals.get(body) ?? [], root, captures: [], scopes: [],
      reachesEnd: null, suspension: null, candidateLists: lowering.candidateLists.get(body) ?? [], nestedBodies: [] });
  }
  if (lowering.memberUses.size !== 0)
    return throwInvariant(invariant("Every captured member use must project to its actual selected syntax."));
  if (lowering.storage.size !== 0)
    throw new TypeError("front: every captured storage row must project to its actual executing expression");
  const suspensionWork = structure.moduleSuspends || structure.suspendingInitializers !== null ? admitTypePublicationStep(lowering.typeWork, 1, 1) : null;
  if (suspensionWork !== null) return publicationRefusal(raw, suspensionWork);
  const suspension: Hir.HirExecutionSuspension | null = structure.moduleSuspends || structure.suspendingInitializers !== null ? { kind: "placed-async" } : null;
  const tree: Hir.SourceFile<Checked> = { ...headerOf(raw.tree), kind: "SourceFile",
    statements: { loc: raw.tree.statements.loc, nodes: raw.tree.statements.nodes.map(child => statement(lowering, child)) },
    endOfFileToken: token(raw.tree.endOfFileToken), languageVariant: raw.tree.languageVariant, scriptKind: raw.tree.scriptKind,
    commentDirectives: raw.tree.commentDirectives, pragmas: raw.tree.pragmas, checkJsDirective: raw.tree.checkJsDirective,
    tsonic: { core: coreOf(lowering, raw.tree.id), parent: null, attributes: [], memory: memoryOf(lowering, raw.tree.id), definition: moduleDefinition, body: moduleBody } };
  // Each body's captures, and its nested bodies: the bodies it directly encloses, in preorder, as the body walk recorded them.
  const actualBodies: Hir.HirBody[] = [{ body: moduleBody, owner: moduleDefinition, params: [], locals: variableLocals.get(moduleBody) ?? [], root: tree, captures: [], scopes: [],
    reachesEnd: null, suspension: structure.moduleSuspends ? suspension : null,
    candidateLists: lowering.candidateLists.get(moduleBody) ?? [], nestedBodies: [] }, ...lowering.bodies]
    .map(body => {
      const diagnostics = writeDiagnostics?.get(body.root.id);
      return { ...body, suspension: structure.suspendingInitializers?.has(body.body) ? suspension : body.suspension,
        captures: lowering.captures.get(body.body)?.ordered ?? [], nestedBodies: structure.children.get(body.body) ?? [],
        ...(diagnostics === undefined ? {} : { initializerDiagnostics: diagnostics }) };
    });
  const bodyRows = new Map(actualBodies.map(body => [body.body, body]));
  const relay = relayInvokedCaptures(lowering, bodyRows);
  if (relay !== null) return publicationRefusal(raw, relay);
  const bodies = actualBodies.map(body => ({ ...body, locals: [...body.locals, ...body.captures.map((reference, index): Hir.HirLocal => {
    const source = bodyRows.get(reference.body)?.locals[reference.local];
    if (source === undefined || !Object.is(source.id, reference.local))
      return throwInvariant(invariant("A captured local requires its actual qualified source storage row."));
    return { ...source, id: localId(body.locals.length + index), role: "capture", capturedFrom: reference };
  })] })).sort((left, right) => left.body < right.body ? -1 : left.body > right.body ? 1 : 0);
  if (lowering.inferredStorage.size > 0) {
    const drafts = [...lowering.inferredStorage.values()].filter(row => "candidate" in row);
    let stop: ReturnType<typeof admitTypePublicationStep> = null;
    const sources = collectInferredStorageSources(drafts.map(draft => draft.candidate),
      lowering.expressions.values(), lowering.expressions.size, bodies, signature => readSignature(deps.types, signature),
      count => { stop ??= admitTypePublicationStep(deps.typeWork, count); return stop === null; });
    if (sources === null) {
      if (stop === null) return throwInvariant(invariant("Inferred storage refusal requires its actual work stop."));
      return publicationRefusal(raw, stop);
    }
    for (const [index, draft] of drafts.entries()) {
      const incoming = sources[index];
      if (incoming === undefined) return throwInvariant(invariant("Inferred storage must close every owned candidate."));
      draft.bound.sources = incoming;
    }
  }
  const items = [...definitionAt].filter(([node]) => node !== raw.tree.id).map(([node, definition]) => ({ definition, node }))
    .sort((left, right) => left.definition < right.definition ? -1 : left.definition > right.definition ? 1 : 0);
  const links: Hir.HirModuleLink[] = [];
  for (const statement of tree.statements.nodes) {
    if ((statement.kind !== "ImportDeclaration" && statement.kind !== "JSImportDeclaration" && statement.kind !== "ExportDeclaration")
      || statement.moduleSpecifier === null) continue;
    const link = lowering.links.get(statement.moduleSpecifier.id);
    if (link === undefined || link.declaration.module !== raw.module || link.declaration.node !== statement.id)
      return throwInvariant(invariant("The checked module edge must retain its own authored declaration."));
    links.push({ declaration: statement.id, evaluation: link.evaluation });
  }
  const interfaceDescriptions: LoweredModule["interfaceDescriptions"][number][] = [];
  for (let index = 0; index < raw.types.interfaceDescriptions.length; ++index) {
    const stop = admitTypePublicationStep(deps.typeWork);
    if (stop !== null) return publicationRefusal(raw, stop);
    const row = raw.types.interfaceDescriptions[index];
    if (row === undefined || raw.types.interfaceGroups[row.group.ordinal] !== row.group)
      return throwInvariant(invariant("A neutral description must belong to its actual native declaration group."));
    const shape = raw.types.types[row.shape];
    if (shape?.id !== row.shape || shape.form.kind !== "available" || shape.form.value.kind !== "structure")
      return throwInvariant(invariant("A neutral interface description must retain its actual complete structure."));
    const inventory = raw.types.members[shape.form.value.inventory];
    if (inventory?.id !== shape.form.value.inventory || inventory.component !== shape.component)
      return throwInvariant(invariant("A neutral description must retain its actual captured member inventory."));
    const root = raw.types.components[shape.component]?.root;
    const origin = root === undefined ? null : sourceOccurrence(deps, root)?.origin;
    if (origin == null) return throwInvariant(invariant("A neutral description must retain its actual source origin."));
    interfaceDescriptions.push({ ordinal: row.group.ordinal, recipe: memberDescriptionRecipe(conversion, inventory, origin, null) });
  }
  const classDescriptions: LoweredModule["classDescriptions"][number][] = [];
  for (let index = 0; index < raw.types.classDescriptions.length; ++index) {
    const stop = admitTypePublicationStep(deps.typeWork, 3, classDescriptions.length === 0 ? 4 : 3);
    if (stop !== null) return publicationRefusal(raw, stop);
    const row = raw.types.classDescriptions[index];
    if (row === undefined) return throwInvariant(invariant("A checked class description requires its actual capture row."));
    const owner = sourceOccurrence(deps, row.owner);
    const template = raw.types.types[row.template];
    if (owner === null || owner.kind !== "ClassDeclaration" && owner.kind !== "ClassExpression"
      || template?.id !== row.template || template.form.kind !== "available" || template.form.value.kind !== "declared")
      return throwInvariant(invariant("A class description must retain its actual checked nominal target."));
    const form = template.form.value;
    if (form.facet !== row.facet || !sameSource(form.declaration, row.owner) || form.inventory === null
      || form.parameters.length !== form.arguments.length || row.facet === "value" && form.parameters.length !== 0)
      return throwInvariant(invariant("A class description must retain its own facet and neutral type arguments."));
    const inventory = raw.types.members[form.inventory];
    if (inventory?.id !== form.inventory || inventory.component !== template.component)
      return throwInvariant(invariant("A class description must retain its actual native member inventory."));
    const parameters: DefId[] = [];
    for (let position = 0; position < form.parameters.length; ++position) {
      const read = admitTypePublicationStep(deps.typeWork, 2, 1);
      if (read !== null) return publicationRefusal(raw, read);
      const parameter = form.parameters[position];
      const supplied = form.arguments[position];
      const type = supplied?.argument.kind === "available" ? raw.types.types[supplied.argument.value]?.form : undefined;
      if (parameter === undefined || !sameSource(supplied?.parameter, parameter) || type?.kind !== "available"
        || type.value.kind !== "parameter" || !sameSource(type.value.parameter, parameter))
        return throwInvariant(invariant("A neutral class description must use its original ordered type parameters."));
      parameters.push(deps.definitionOf(parameter));
    }
    classDescriptions.push({ definition: deps.definitionOf(row.owner), facet: row.facet, parameters,
      recipe: memberDescriptionRecipe(conversion, inventory, owner.origin, row.facet === "value" ? row.owner : null) });
  }
  const nativeArraySelections = lowering.nativeArraySelections;
  return { kind: "ok", diagnostics: [], value: { interfaceDescriptions, classDescriptions,
    optionalPropertyStorageOf: !annotations.hasOptionalProperties ? null : (node, unit) => {
      const selected = optionalPropertySource(lowering, node);
      if (typeof selected !== "number") return refuseTypeConstruction(deps.typeWork, selected, node.origin, unit);
      const storage = convertRawType(conversion, selected);
      if (storage.kind === "complete") return { kind: "ok", diagnostics: [], value: storage.value.type };
      if (storage.kind === "resource-limit") return refuseTypeConstruction(deps.typeWork, storage, node.origin, unit);
      if (storage.kind === "literal-limit") return { kind: "refused", diagnostics: [storage.diagnostic] };
      let diagnostics: [Diagnostic, ...Diagnostic[]] | null = null;
      for (let position = 0; position < storage.causes.length; position += 1) {
        const read = admitTypePublicationStep(deps.typeWork, 1, 1);
        if (read !== null) return refuseTypeConstruction(deps.typeWork, read, node.origin, unit);
        const cause = storage.causes[position];
        const original = cause?.kind === "diagnostic" && cause.diagnostic.kind === "checker" ? cause.diagnostic.diagnostic : null;
        const diagnostic = original === null ? null : deps.checkerDiagnosticOf(original);
        if (diagnostic?.severity !== "error") return throwInvariant(invariant("Unavailable property storage needs its original checker diagnostic."));
        if (diagnostics === null) diagnostics = [diagnostic]; else diagnostics.push(diagnostic);
      }
      return { kind: "refused", diagnostics: diagnostics ?? throwInvariant(invariant("An optional property requires its actual storage type or error.")) };
    },
    nativeArrayMemberOf: node => {
      const selection = nativeArraySelections?.get(node);
      return selection?.role === "member" ? selection : null;
    },
    nativeArrayIteratorOf: node => {
      const selection = nativeArraySelections?.get(node);
      return selection?.role === "iterator-acquire" ? selection : null;
    }, module: {
    module: raw.module, tree, items, bodies, exports: exported.entries,
    bindings: exported.bindings, moduleLinks: links, callableFamilies: callables.value.families,
    checkerDiagnostics: raw.checkerDiagnostics } } };
}

function publicationRefusal(raw: RawModule, stop: ConversionStop): Result<never> {
  if (stop.kind === "literal-limit") return { kind: "refused", diagnostics: [stop.diagnostic] };
  return { kind: "refused", diagnostics: [resourceLimitDiagnostic({ owner: "front",
    limit: stop.dimension === "work" ? "front.typePublication.maximumWork" : "front.typePublication.maximumCreatedRecords",
    maximum: stop.maximum, site: { kind: "source", origin: raw.tree.origin },
    unit: { request: { query: "lowerModule", key: raw.module }, position: { kind: "result" } } })] };
}
