import type { Cause, CheckerDiagnosticRef, Diagnostic, Result } from "../diag/contract.js";
import type { DefId, DefinitionSegment, LibraryExportIdentity, LibraryModuleIdentity, ModuleId, NodeId, Origin, SourceNodeRef, RawCandidateListId, RawComponentId,
  RawDataLayoutId, RawMemberTableId, RawMemoryFieldId, RawMemoryLayoutId, RawSignatureId, RawSymbolId, RawTypeId, TyId } from "../ids/contract.js";
import type { CheckedClassDescription, DeclaredFacet, DeclaredMemberArms, IntrinsicMemberOrigin, MemberDescriptionRecipe, NativeArgumentPassing, NativePrimitive, NativeResultLocation, PassingMode, ReceiverAccess, TypeEvidence, TypeExpansionLimits, TypeInterner, TypePublicationWork } from "../ir-types/contract.js";
import type { CheckedGuardEdge, CheckedOptionalPropertyStorageOf, CheckedPhase, ElementAccessExpression, ForOfStatement, HirBindingViews, HirModule, HirModuleBinding, HirModuleExport, IntrinsicValueResolution, ModuleEvaluation, NumberConstant, PropertyAccessExpression, SourceFile, SyntaxKind, SyntaxPhase } from "../ir-hir/contract.js";
import type { LibraryModuleModel } from "../libraries/contract.js";
import type { ExtensionReferenceEntry, ImportPreparation, NativeNominalHoldingOf, NativeResultLocationOf, PreparedSource, ProjectSnapshot, SourcePreparationInput } from "../snapshot/contract.js";
import type { CompilerPreparation, ExtensionTable, OpenedProgram } from "./handles.js";
import type { ProgramModuleSet } from "./program-data.js";
export type { ProgramModule, ProgramModuleSet, SessionDocument } from "./program-data.js";
import type { ExtensionReference } from "../snapshot/contract.js";
import type { CompilerExtension, SourceDeclarationProvider, SourceSemanticsModule } from "@tsonic/tsts";

export type CheckerExtensions = ExtensionTable;
export type CheckedProgram = OpenedProgram;
export type SourcePreparationReceipt = CompilerPreparation;

export type CheckerOutput =
  | { readonly kind: "compiler-extension"; readonly value: CompilerExtension }
  | { readonly kind: "declaration-provider"; readonly value: SourceDeclarationProvider;
      readonly nominalHoldingOf?: NativeNominalHoldingOf; readonly resultLocationOf?: NativeResultLocationOf }
  | { readonly kind: "semantics-module"; readonly value: SourceSemanticsModule };

export interface CheckerRegistration {
  readonly reference: ExtensionReference;
  readonly outputs: readonly CheckerOutput[];
}

/** The ordered loaded registrations of one analysis as one opaque table. A registration given twice is a caller defect. */
export type CreateCheckerExtensions = (registrations: readonly CheckerRegistration[]) => CheckerExtensions;
export type ExtensionReferencesOf = (table: CheckerExtensions) => readonly ExtensionReferenceEntry[];

export interface NavigationCaptureLimits {
  readonly maximumCallableExpressionDepth: number;
  readonly maximumCallableSelectionDepth: number;
  readonly maximumCallableAliasDeclarations: number;
  readonly maximumCallableReceiverDeclarations: number;
  readonly maximumCallableReceiverSteps: number;
  readonly maximumCallableMemberReferences: number;
  readonly maximumLexicalEnvironmentSteps: number;
  readonly maximumLexicalEvaluationSteps: number;
  readonly maximumSyntaxDepth: number;
  readonly maximumCapturedNodesPerModule: number;
  readonly maximumCapturedFactsPerModule: number;
  readonly maximumCapturedEdgesPerModule: number;
}

export interface LiteralCaptureLimits {
  readonly maximumIntermediateBits: number;
  readonly maximumResultBits: number;
  readonly maximumArithmeticWork: number;
}

export interface CaptureDeps {
  readonly extensions: CheckerExtensions;
  readonly navigationCapture: NavigationCaptureLimits;
  readonly literalCapture: LiteralCaptureLimits;
}

export interface PreparationDeps {
  readonly navigationCapture: NavigationCaptureLimits;
}

export interface LowerDeps {
  readonly exportsOf: (module: ModuleId) => ModuleExports | null;
  readonly definitionOf: (reference: RawNodeRef) => DefId;
  readonly sourceOccurrenceOf: (reference: RawNodeRef) => ModuleSourceOccurrence | null;
  readonly sourceTextOf: (module: ModuleId) => string;
  readonly types: TypeInterner;
  readonly typeExpansion: TypeExpansionLimits;
  readonly typeWork: TypePublicationWork;
  readonly literalCapture: LiteralCaptureLimits;
}

export interface LowerModuleDeps extends LowerDeps {
  readonly checkedBindings: HirBindingViews;
  readonly checkerDiagnosticOf: (reference: CheckerDiagnosticRef) => Diagnostic | null;
}


export interface RawNodeRef {
  readonly module: ModuleId;
  readonly node: NodeId;
}

export interface RawDiagnosticReference {
  readonly module: ModuleId;
  readonly index: number;
}

export type RawFact<Value> =
  | { readonly kind: "available"; readonly value: Value }
  | { readonly kind: "unavailable";
      readonly reason: "checker-error" | "parameter-dependent" | "not-provided"
        | "missing-original-component" | "incomplete-association" | "unsupported-checked-structure";
      readonly causes: readonly Cause[] };

export interface RawNumericLiteral {
  readonly token: string;
  readonly origin: Origin;
}

export type RawNumericValue =
  | { readonly kind: "authored"; readonly literal: RawNumericLiteral }
  | { readonly kind: "checker-value"; readonly value: number };

export type RawBigintValue =
  | { readonly kind: "authored"; readonly literal: RawNumericLiteral; readonly checked: bigint }
  | { readonly kind: "checker-value"; readonly value: bigint };

export type RawLiteral =
  | { readonly kind: "number"; readonly value: RawNumericValue }
  | { readonly kind: "bigint"; readonly value: RawBigintValue }
  | { readonly kind: "string"; readonly value: string }
  | { readonly kind: "boolean"; readonly value: boolean }
  | { readonly kind: "absence"; readonly spelling: "null" | "undefined" }
  | { readonly kind: "symbol"; readonly declaration: RawNodeRef };

export type RawMemberKey =
  | RawComputedMemberKey
  | { readonly kind: "private"; readonly owner: RawNodeRef; readonly name: string };

export type RawComputedMemberKey =
  | { readonly kind: "text"; readonly value: string }
  | { readonly kind: "numeric"; readonly value: number; readonly origin: Origin }
  | { readonly kind: "symbol"; readonly declaration: RawNodeRef; readonly directGlobalSymbol: boolean };

export type RawComponentStep =
  | { readonly kind: "class-value" | "element" | "optional-value" | "projection-source" | "projection-index"
      | "projection-extends" | "projection-when-true" | "projection-when-false" | "projection-constraint" }
  | { readonly kind: "member"; readonly declaration: RawNodeRef; readonly access: "read" | "write" }
  | Extract<RawMemberOrigin, { readonly kind: "source-member" }>
  | Extract<RawMemberOrigin, { readonly kind: "spread" }>
  | { readonly kind: "intrinsic-member"; readonly symbol: IntrinsicMemberOrigin; readonly access: "read" | "write" }
  | { readonly kind: "class-prototype"; readonly declaration: RawNodeRef }
  | { readonly kind: "mapped-member"; readonly declaration: RawNodeRef; readonly source: RawComponentId;
      readonly key: RawMemberKey; readonly access: "read" | "write" }
  | { readonly kind: "parameter"; readonly signature: RawSignatureId; readonly index: number }
  | { readonly kind: "receiver" | "result"; readonly signature: RawSignatureId }
  | { readonly kind: "inference-context"; readonly signature: RawSignatureId }
  | { readonly kind: "type-argument"; readonly declaration: RawNodeRef; readonly index: number }
  | { readonly kind: "projection-argument" | "template-span"; readonly index: number }
  | { readonly kind: "union-member" | "intersection-member" | "tuple-element" | "argument-place" | "parameter-place"; readonly index: number }
  | { readonly kind: "index-key" | "index-value"; readonly origin: RawNodeRef; readonly key: RawTypeId }
  | { readonly kind: "argument-tail" | "parameter-tail"; readonly start: number }
  | { readonly kind: "tuple-slice"; readonly start: number; readonly endCount: number; readonly readonly: boolean }
  | { readonly kind: "signature-tail"; readonly signature: RawSignatureId; readonly start: number; readonly readonly: boolean };

export interface RawComponent {
  readonly id: RawComponentId;
  readonly root: RawNodeRef;
  readonly path: { readonly prefix: RawComponentId | null; readonly step: RawComponentStep } | null;
}

export interface RawSymbol {
  readonly id: RawSymbolId;
  readonly name: string;
  readonly target: RawSymbolTarget;
}

export interface RawParameter {
  readonly declaration: RawNodeRef | null;
  readonly symbol: RawSymbolId | null;
  readonly kind: "required" | "optional" | "rest" | "variadic";
  readonly component: RawComponentId;
  readonly type: RawTypeId;
  readonly acceptsOmission: boolean;
  readonly initializer: RawNodeRef | null;
  readonly passing: RawFact<PassingMode>;
}

export interface RawSignature {
  readonly id: RawSignatureId;
  readonly target: RawSignatureId | null;
  readonly owner: RawNodeRef | null;
  readonly declaration: RawNodeRef | null;
  readonly kind: "call" | "construct";
  readonly typeParameters: RawFact<readonly RawTypeId[]>;
  readonly receiver: RawFact<RawParameter | null>;
  readonly parameters: readonly RawParameter[];
  readonly result: RawFact<RawTypeId>;
  readonly composition: { readonly kind: "union" | "intersection"; readonly signatures: readonly RawSignatureId[] } | null;
}

export type RawMemberOrigin =
  | { readonly kind: "declaration"; readonly declaration: RawNodeRef; readonly access: "read" | "write" }
  | { readonly kind: "source-member"; readonly occurrence: RawNodeRef; readonly access: "read" | "write" }
  | { readonly kind: "spread"; readonly declaration: RawNodeRef; readonly source: RawComponentId;
      readonly key: RawMemberKey; readonly access: "read" | "write" }
  | { readonly kind: "intrinsic"; readonly symbol: IntrinsicMemberOrigin; readonly access: "read" | "write" }
  | { readonly kind: "class-prototype"; readonly declaration: RawNodeRef; readonly facet: "value" }
  | { readonly kind: "mapped"; readonly declaration: RawNodeRef; readonly source: RawComponentId;
      readonly key: RawMemberKey; readonly access: "read" | "write" };

export interface RawMemberHeader {
  readonly key: RawMemberKey;
  readonly name: string;
  readonly origins: readonly RawMemberOrigin[];
  readonly declarations: readonly RawNodeRef[];
  readonly getters: readonly RawNodeRef[];
  readonly setters: readonly RawNodeRef[];
  readonly optional: boolean;
  readonly readonly: boolean;
  readonly readKind: "property" | "accessor" | "method" | "class-prototype" | "mapped" | "unavailable";
}

export interface RawMember extends RawMemberHeader {
  readonly read: RawFact<RawTypeId | null>;
  readonly write: RawFact<RawTypeId | null>;
}

export interface RawIndexSignature {
  readonly origin: RawNodeRef;
  readonly key: RawTypeId;
  readonly value: RawTypeId;
  readonly readonly: boolean;
}

export interface RawMemberTable {
  readonly id: RawMemberTableId;
  readonly component: RawComponentId;
  readonly members: readonly RawMember[];
  readonly indexes: readonly RawIndexSignature[];
  readonly elementBinders: RawFact<readonly RawNodeRef[]>;
  readonly calls: readonly RawSignatureId[];
  readonly constructs: readonly RawSignatureId[];
}

export interface RawTypeArgument {
  readonly parameter: RawNodeRef;
  readonly declaration: RawNodeRef | null;
  readonly argument: RawFact<RawTypeId>;
  readonly explicitTypeNode: RawNodeRef | null;
  readonly defaultTypeNode: RawNodeRef | null;
  readonly scope: "outer" | "local";
}

export type RawConditionalBranch =
  | { readonly kind: "ready"; readonly type: RawTypeId }
  | { readonly kind: "deferred"; readonly source: RawNodeRef };

export type RawNumericUnionOrigin =
  | { readonly kind: "authored"; readonly annotation: RawNodeRef }
  | { readonly kind: "indexed-read"; readonly annotation: RawNodeRef; readonly sources: readonly RawNodeRef[] };

export type RawTypeForm =
  | { readonly kind: "pointer"; readonly declaration: RawNodeRef; readonly parameter: RawNodeRef;
      readonly pointee: RawTypeId; readonly mutability: "readwrite" }
  | { readonly kind: "scalar"; readonly scalar: "number" | "bigint" | "boolean" | "string" | "symbol"
      | "null" | "undefined" | "void" | "any" | "unknown" | "object" | "never" | "alias-marker" }
  | { readonly kind: "parameter"; readonly parameter: RawNodeRef; readonly constraint: RawTypeId | null; readonly default: RawTypeId | null }
  | { readonly kind: "template-literal"; readonly head: string;
      readonly spans: readonly { readonly type: RawTypeId; readonly tail: string }[] }
  | { readonly kind: "self"; readonly owner: RawNodeRef }
  | { readonly kind: "enum"; readonly declaration: RawNodeRef }
  | { readonly kind: "declared"; readonly declaration: RawNodeRef; readonly facet: DeclaredFacet;
      readonly parameters: readonly RawNodeRef[]; readonly arguments: readonly RawTypeArgument[];
      readonly inventory: RawMemberTableId | null; readonly nativeArrayReadonly: boolean | null;
      readonly extent: RawFact<RawTypeId | null> }
  | { readonly kind: "union"; readonly members: readonly RawTypeId[]; readonly numericOrigin?: RawNumericUnionOrigin }
  | { readonly kind: "intersection"; readonly members: readonly RawTypeId[] }
  | { readonly kind: "tuple"; readonly readonly: boolean; readonly elements: readonly RawParameter[] }
  | { readonly kind: "structure"; readonly inventory: RawMemberTableId }
  | { readonly kind: "source-environment"; readonly members: readonly RawMemberHeader[] }
  | { readonly kind: "merged-interface-dependency"; readonly group: RawInterfaceGroup; readonly arguments: readonly RawTypeId[];
      readonly nativeArrayReadonly: boolean | null }
  | { readonly kind: "merged-interface-backedge"; readonly group: RawInterfaceGroup; readonly application: RawTypeId }
  | { readonly kind: "alias-application"; readonly declaration: RawNodeRef; readonly arguments: readonly RawTypeId[] }
  | { readonly kind: "merged-slot-parameter"; readonly declarations: readonly [RawNodeRef, ...RawNodeRef[]] }
  | { readonly kind: "indexed-access"; readonly operator: RawNodeRef | null; readonly object: RawTypeId; readonly index: RawTypeId }
  | { readonly kind: "keyof"; readonly operator: RawNodeRef; readonly target: RawTypeId }
  | { readonly kind: "indexed-alias-dependency"; readonly operator: RawNodeRef }
  | { readonly kind: "conditional"; readonly operator: RawNodeRef; readonly check: RawTypeId; readonly extends: RawTypeId;
      readonly whenTrue: RawConditionalBranch; readonly whenFalse: RawConditionalBranch; readonly distributive: boolean;
      readonly inferParameters: readonly RawNodeRef[];
      readonly application: readonly { readonly parameter: RawNodeRef; readonly type: RawTypeId }[] | null }
  | { readonly kind: "mapped-projection"; readonly operator: RawNodeRef; readonly parameter: RawNodeRef;
      readonly domain: RawTypeId; readonly remap: RawTypeId | null; readonly value: RawTypeId;
      readonly readonly: "preserve" | "add" | "remove"; readonly optional: "preserve" | "add" | "remove" }
  | { readonly kind: "substitution"; readonly operator: RawNodeRef; readonly base: RawTypeId; readonly constraint: RawTypeId;
      readonly scope: { readonly kind: "conditional" } | { readonly kind: "mapped"; readonly parameter: RawNodeRef } };

export interface RawCheckedType {
  readonly id: RawTypeId;
  readonly component: RawComponentId;
  readonly authoredTypeNode: RawNodeRef | null;
  readonly declaration: RawNodeRef | null;
  readonly definitionOwner: RawNodeRef | null;
  readonly definitionFacet: "instance" | "value" | null;
  readonly definitionParameters: RawFact<readonly RawNodeRef[]>;
  readonly alias: RawFact<{ readonly declaration: RawNodeRef;
    readonly arguments: readonly { readonly parameter: RawNodeRef; readonly type: RawTypeId }[] } | null>;
  readonly instantiatedBases: RawFact<readonly RawTypeId[]>;
  readonly literal: RawFact<RawLiteral | null>;
  readonly primitive: RawFact<{ readonly primitive: NativePrimitive;
    readonly runtimeBase: "number" | "bigint" | "boolean" | "string" | "object" } | null>;
  readonly form: RawFact<RawTypeForm>;
}

export interface RawTypeTable {
  readonly types: readonly RawCheckedType[];
  readonly components: readonly RawComponent[];
  readonly signatures: readonly RawSignature[];
  readonly members: readonly RawMemberTable[];
  readonly symbols: readonly RawSymbol[];
  readonly candidates: readonly RawCandidateList[];
  readonly dataLayouts: readonly RawDataLayout[];
  readonly memoryDescriptors: readonly RawLayoutConstruction[];
  readonly interfaceGroups: readonly RawInterfaceGroup[];
  readonly interfaceDescriptions: readonly RawInterfaceDescription[];
  readonly classDescriptions: readonly RawClassDescription[];
  readonly lexicalTypeSources: readonly RawNodeRef[];
}

export interface RawInterfaceDescription {
  readonly group: RawInterfaceGroup;
  readonly shape: RawTypeId;
}

export interface RawClassDescription {
  readonly owner: RawNodeRef;
  readonly facet: DeclaredFacet;
  readonly template: RawTypeId;
}

export interface RawInterfaceGroup {
  readonly ordinal: number;
  readonly evidence: RawInterfaceGroupEvidence;
}

export interface RawInterfaceGroupEvidence {
  readonly declarations: readonly [RawNodeRef, ...RawNodeRef[]];
  readonly slots: readonly { readonly scope: "outer" | "local"; readonly parameters: readonly [RawNodeRef, ...RawNodeRef[]] }[];
}

export interface RawCheckerViews {
  readonly node: RawNodeRef;
  readonly objectMembers?: readonly RawObjectMemberSlot[];
  readonly guards?: readonly CheckedGuardEdge[];
  readonly read: RawFact<RawTypeId>;
  readonly declared: RawFact<RawTypeId | null>;
  readonly contextual: RawFact<RawTypeId | null>;
  readonly symbol: RawFact<RawSymbolId | null>;
  readonly inferredStorageAlias: RawNodeRef | null;
}

export interface RawObjectMemberSlot {
  readonly element: NodeId;
  readonly declarations: RawFact<readonly RawMemberOrigin[]>;
}

export interface RawAuthoredArgument {
  readonly occurrence: RawNodeRef;
  readonly expression: RawNodeRef;
  readonly kind: "value" | "spread";
  readonly component: RawFact<RawComponentId>;
}

export interface RawArgumentBinding {
  readonly sourceArgument: RawNodeRef;
  readonly sourceArgumentIndex: number;
  readonly effectiveArgumentIndex: number;
  readonly sourceForm: "value" | "spread-element" | "spread-sequence";
  readonly spreadElementIndex: number | null;
  readonly parameterIndex: number;
  readonly parameterForm: "parameter" | "rest-element" | "rest-sequence";
  readonly source: RawFact<RawComponentId>;
  readonly destination: RawFact<RawComponentId>;
}

export interface RawInferenceContribution {
  readonly declaration: RawNodeRef | null;
  readonly origin:
    | { readonly kind: "argument" | "argument-tail"; readonly subject: RawNodeRef;
        readonly effectiveArgumentIndex: number; readonly parameterIndex: number }
    | { readonly kind: "receiver" | "contextual-result"; readonly subject: RawNodeRef };
  readonly source: RawTypeId;
  readonly formal: RawTypeId;
  readonly contextualSource: RawTypeId | null;
}

interface RawApplicationFields {
  readonly invocation: RawNodeRef;
  readonly signature: RawSignatureId;
  readonly callee: RawNodeRef;
  readonly receiver: RawNodeRef | null;
}

export type RawCallReceiverBindings =
  | { readonly kind: "unqualified" }
  | { readonly kind: "unavailable-interface" }
  | { readonly kind: "class"; readonly owner: RawNodeRef; readonly application: RawTypeId | null; readonly arguments: readonly RawTypeArgument[] }
  | { readonly kind: "interface"; readonly fragment: RawNodeRef; readonly group: RawInterfaceGroup;
      readonly arguments: readonly RawTypeArgument[];
      readonly self: { readonly kind: "operand" } | { readonly kind: "mapped"; readonly type: RawTypeId } | null };

interface RawCallApplication extends RawApplicationFields {
  readonly kind: "call";
  readonly receiverBindings: RawCallReceiverBindings;
  readonly signatureArguments: readonly RawTypeArgument[];
}

export type RawApplication = RawCallApplication
  | (RawApplicationFields & { readonly kind: "construct"; readonly classOwner: RawNodeRef | null;
      readonly classArguments: readonly RawTypeArgument[] })
  | (RawApplicationFields & { readonly kind: "base-initialization"; readonly classOwner: RawNodeRef });

export interface RawCallCandidate {
  readonly ordinal: number;
  readonly offer: RawSignatureId;
  readonly application: RawApplication;
  readonly sourceArguments: readonly RawAuthoredArgument[];
  readonly arguments: RawFact<readonly RawArgumentBinding[]>;
  readonly inferenceContributions: RawFact<readonly RawInferenceContribution[]>;
  readonly constraints: readonly RawConstraint[];
  readonly diagnostics: readonly RawDiagnosticReference[];
  readonly diagnosticCoverage: readonly RawDiagnosticCoverage[];
}

export interface RawCandidateList {
  readonly id: RawCandidateListId;
  readonly candidates: readonly RawCallCandidate[];
}

export type RawCallSelection =
  | { readonly kind: "applicable"; readonly invocation: RawNodeRef;
      readonly declarationOrder: RawFact<readonly RawSignatureId[]>; readonly candidates: RawCandidateListId;
      readonly declarationOrdinal: number; readonly result: RawTypeId; readonly parameters: readonly RawParameter[];
      readonly stringSearch: RawNodeRef | null;
      readonly lexicalCallee: RawLexicalCallee | null;
      readonly moduleCallee: RawNodeRef | null }
  | { readonly kind: "conditional-candidates"; readonly invocation: RawNodeRef;
      readonly declarationOrder: RawFact<readonly RawSignatureId[]>; readonly candidates: RawCandidateListId;
      readonly diagnostics: readonly RawDiagnosticReference[] }
  | { readonly kind: "untyped"; readonly invocation: RawNodeRef;
      readonly declarationOrder: RawFact<readonly RawSignatureId[]>; readonly diagnostics: readonly RawDiagnosticReference[] };

export interface RawLexicalCallee {
  readonly declaration: RawNodeRef;
  readonly formal: RawNodeRef;
}

export type RawWriteSite =
  | { readonly kind: "return"; readonly statement: NodeId }
  | { readonly kind: "initializer"; readonly expression: NodeId };

export type RawDiagnosticCoverage =
  | { readonly kind: "unavailable"; readonly root: RawDiagnosticReference; readonly purpose?: RawWriteSite }
  | { readonly kind: "complete"; readonly root: RawDiagnosticReference;
      readonly obligations: readonly RawConstraint[];
      readonly purpose:
        | { readonly kind: "alternative-applicability"; readonly invocation: RawNodeRef }
        | RawWriteSite
        | { readonly kind: "other" } };

export type RawConstraint =
  | { readonly kind: "operator"; readonly site: RawNodeRef; readonly diagnostic: RawDiagnosticReference;
      readonly root: RawDiagnosticReference; readonly application: RawNodeRef | null;
      readonly operation: RawNodeRef; readonly left: RawComponentId; readonly right: RawComponentId }
  | { readonly kind: "index"; readonly site: RawNodeRef; readonly diagnostic: RawDiagnosticReference;
      readonly root: RawDiagnosticReference; readonly application: RawNodeRef | null;
      readonly access: RawNodeRef; readonly receiver: RawComponentId; readonly index: RawComponentId }
  | { readonly kind: "write-fit"; readonly site: RawNodeRef; readonly diagnostic: RawDiagnosticReference;
      readonly root: RawDiagnosticReference; readonly application: RawNodeRef | null;
      readonly source: RawComponentId; readonly destination: RawComponentId };

export interface RawCallableAssociation {
  readonly declaration: RawNodeRef;
  readonly advertised: readonly RawSignatureId[];
  readonly body: RawFact<RawNodeRef>;
  readonly reachesEnd: boolean | null;
  readonly classParameters: RawFact<readonly RawNodeRef[]>;
  readonly advertisedParameters: readonly RawAdvertisedParameters[];
  readonly bodyParameters: RawFact<readonly RawNodeRef[]>;
  readonly captures: RawFact<readonly RawNodeRef[]>;
}

export interface RawAdvertisedParameters {
  readonly signature: RawSignatureId;
  readonly parameters: RawFact<readonly RawNodeRef[]>;
}

export interface RawCallableFamily {
  readonly implementation: RawNodeRef;
  readonly headers: readonly RawNodeRef[];
}

export interface RawProviderDeclaration {
  readonly node: RawNodeRef;
  readonly identity: LibraryExportIdentity;
  readonly nominalHolding?: ReceiverAccess;
  readonly resultLocation?: NativeResultLocation;
  readonly wellKnownDeclaration: RawFact<RawNodeRef | null>;
}

export type RawReference = {
  readonly occurrence: RawNodeRef;
} & (
  | { readonly meaning: "value"; readonly target: RawFact<RawBindingTarget | IntrinsicValueResolution> }
  | { readonly meaning: "type" | "namespace"; readonly target: RawFact<RawBindingTarget> });

export interface RawModuleLink {
  readonly declaration: RawNodeRef;
  readonly specifier: RawNodeRef;
  readonly kind: "import" | "export";
  readonly evaluation: ModuleEvaluation;
  readonly resolution: RawFact<
    | { readonly kind: "project"; readonly module: ModuleId }
    | { readonly kind: "non-project"; readonly module: LibraryModuleIdentity }>;
}

export interface RawModuleExport {
  readonly name: string;
  readonly declarations: readonly [RawNodeRef, ...RawNodeRef[]];
  readonly typeOnlyStar: RawNodeRef | null;
}

export type RawBindingTarget =
  | { readonly kind: "declarations"; readonly declarations: readonly [RawNodeRef, ...RawNodeRef[]] }
  | { readonly kind: "binding"; readonly occurrence: RawNodeRef }
  | { readonly kind: "module"; readonly module: ModuleId }
  | { readonly kind: "member"; readonly through: readonly [RawNodeRef, ...RawNodeRef[]];
      readonly member: RawFact<RawSymbolId>; readonly key: RawFact<RawMemberKey>;
      readonly origins: RawFact<readonly RawMemberOrigin[]> };

export interface RawDeclarationMeanings {
  readonly kind: "declaration-meanings";
  readonly declarations: readonly [RawNodeRef, ...RawNodeRef[]];
  readonly typeDeclarations: readonly [RawNodeRef, ...RawNodeRef[]];
  readonly valueDeclarations: readonly [RawNodeRef, ...RawNodeRef[]];
}

export type RawSymbolTarget = RawFact<RawBindingTarget> | RawDeclarationMeanings;

export interface RawBinding {
  readonly binding: RawNodeRef;
  readonly target: RawSymbolTarget;
}

export interface RawHeritageEdge {
  readonly kind: "extends" | "implements";
  readonly declaration: RawNodeRef;
  readonly heritage: RawNodeRef;
  readonly target: RawReference;
  readonly typeArguments: readonly RawNodeRef[];
  readonly selected: RawNodeRef;
  readonly arguments: readonly RawTypeId[];
}

export interface RawConstructorParameter {
  readonly index: number;
  readonly name: string;
  readonly declaration: RawNodeRef | null;
  readonly authoredTypeNode: RawNodeRef | null;
  readonly component: RawComponentId;
  readonly acceptsOmission: boolean;
  readonly rest: boolean;
}

export interface RawConstructorSignature {
  readonly signature: RawSignatureId;
  readonly base: { readonly declaration: RawNodeRef; readonly signature: RawSignatureId } | null;
  readonly parameters: readonly RawConstructorParameter[];
}

export interface RawConstructor {
  readonly declaration: RawNodeRef;
  readonly witness: "implicit" | "declared";
  readonly signatures: readonly RawConstructorSignature[];
}

export type RawEnumConstant =
  | { readonly kind: "number"; readonly checkerValue: number; readonly authored: RawNumericLiteral | null }
  | { readonly kind: "string"; readonly value: string };

export interface RawEnumMember {
  readonly declaration: RawNodeRef;
  readonly constant: RawFact<RawEnumConstant>;
}

export interface RawEnum {
  readonly declaration: RawNodeRef;
  readonly nominal: RawNodeRef;
  readonly declarations: readonly RawNodeRef[];
  readonly members: readonly RawEnumMember[];
}

export interface RawPropertyName {
  readonly node: RawNodeRef;
  readonly selected: RawFact<RawComputedMemberKey | null>;
  readonly numericIndex: boolean;
}

export interface RawMemberReference {
  readonly table: RawMemberTableId;
  readonly index: number;
}

export type RawIndexSelection =
  | { readonly kind: "array-element" | "index-signature"; readonly declarations: readonly RawNodeRef[] }
  | { readonly kind: "tuple-element"; readonly index: number; readonly declarations: readonly RawNodeRef[] }
  | { readonly kind: "string-character"; readonly receiver: RawComponentId; readonly read: RawComponentId };

export type RawMemberArm =
  | { readonly kind: "mapped"; readonly receiver: RawComponentId; readonly member: number; readonly name: string }
  | { readonly kind: "member"; readonly receiver: RawComponentId; readonly member: RawMemberHeader;
      readonly readDeclarations: readonly RawNodeRef[]; readonly writeDeclarations: readonly RawNodeRef[] }
  | { readonly kind: "index"; readonly receiver: RawComponentId; readonly selection: RawIndexSelection;
      readonly key: RawComponentId; readonly read: RawComponentId | null;
      readonly write: RawComponentId | null; readonly readonly: boolean };

export interface RawStaticFamilyQualifier {
  readonly terminal: RawNodeRef;
  readonly valueDeclaration: RawNodeRef;
  readonly variant: RawNodeRef;
  readonly typeArgumentCount: number;
}

export interface RawPropertyUse {
  readonly kind: "property";
  readonly occurrence: RawNodeRef;
  readonly receiver: RawNodeRef;
  readonly receiverComponent: RawComponentId;
  readonly receiverType: RawTypeId;
  readonly key: RawNodeRef | null;
  readonly access: "read" | "write" | "read-write" | "delete";
  readonly callCallee: boolean;
  readonly optionalChain: boolean;
  readonly selectedDeclaration: RawNodeRef | null;
  readonly selectedDeclarations: readonly RawNodeRef[];
  readonly readDeclarations: readonly RawNodeRef[];
  readonly writeDeclarations: readonly RawNodeRef[];
  readonly read: RawTypeId | null;
  readonly write: RawTypeId | null;
  readonly nativeExtent: "array-extent" | "string-extent" | null;
  readonly staticFamilyQualifier: RawStaticFamilyQualifier | null;
  readonly arms: readonly RawMemberArm[];
}

export interface RawEnumUse {
  readonly kind: "enum";
  readonly occurrence: RawNodeRef;
  readonly receiver: RawNodeRef;
  readonly member: RawNodeRef;
  readonly owner: RawNodeRef;
}

export interface RawNamespaceCallUse {
  readonly kind: "namespace-call";
  readonly occurrence: RawNodeRef;
  readonly receiver: RawNodeRef;
  readonly name: string;
  readonly declarations: readonly RawNodeRef[];
  readonly read: RawTypeId;
}

export type RawMemberUse = RawPropertyUse | RawEnumUse | RawNamespaceCallUse
  | { readonly kind: "number-constant"; readonly occurrence: RawNodeRef; readonly receiver: RawNodeRef;
      readonly member: RawNodeRef; readonly constant: NumberConstant; readonly read: RawTypeId };

export interface RawIteratorWitness {
  readonly declarations: readonly RawNodeRef[];
  readonly receiver: RawComponentId;
  readonly member: RawMemberReference;
  readonly signatures: readonly RawSignatureId[];
}

export interface RawIteratorCall {
  readonly member: RawNodeRef;
  readonly declaration: RawNodeRef;
  readonly signature: RawSignatureId;
  readonly declaringApplication: RawTypeId | null;
}

export interface RawIteratorRead {
  readonly declaration: RawNodeRef;
  readonly type: RawTypeId;
}

export interface RawIteratorResultArm {
  readonly type: RawTypeId;
  readonly done: { readonly kind: "absent" } | { readonly kind: "read"; readonly member: RawIteratorRead; readonly optional: boolean };
  readonly mayComplete: boolean;
  readonly value: RawIteratorRead | null;
}

export type RawSynchronousIteratorExecution =
  | { readonly kind: "type-only" }
  | { readonly kind: "unavailable"; readonly role: "acquire" | "next" | "result" | "close" }
  | { readonly kind: "selected"; readonly acquire: RawIteratorCall; readonly next: RawIteratorCall;
      readonly resultArms: readonly [RawIteratorResultArm, ...RawIteratorResultArm[]];
      readonly close: { readonly kind: "none" } | { readonly kind: "required" | "optional"; readonly call: RawIteratorCall } };

export type RawAtomicIteration = { readonly source: RawTypeId } & (
  | { readonly kind: "synchronous-iterator-protocol"; readonly execution: RawSynchronousIteratorExecution }
  | { readonly kind: "asynchronous-iterator-protocol" | "synchronous-iterator-adapted-to-async"; readonly witness: RawIteratorWitness }
  | { readonly kind: "array-like-index" | "array-like-index-adapted-to-async";
      readonly indexedElement: RawTypeId }
  | { readonly kind: "string-code-points" | "string-code-unit-index" | "string-code-unit-index-adapted-to-async" | "untyped-dynamic-iteration" }
);

export type RawIterationMechanism =
  | RawAtomicIteration
  | { readonly kind: "union"; readonly alternatives: readonly RawAtomicIteration[] }
  | { readonly kind: "property-key-enumeration" };

export interface RawIterationSelection {
  readonly iterable: RawTypeId;
  readonly element: RawTypeId;
  readonly mechanism: RawIterationMechanism;
}

export interface RawDisposalAlternative {
  readonly kind: "sync" | "async";
  readonly declarations: readonly RawNodeRef[];
  readonly signatures: readonly RawSignatureId[];
}

export interface RawFlowCondition {
  readonly expression: RawNodeRef;
  readonly assumed: boolean;
  readonly assignments: readonly RawNodeRef[];
}

export interface RawGeneratorChannelBinding {
  readonly protocolParameter: RawNodeRef;
  readonly resultParameter: RawNodeRef | null;
  readonly directArgument: number | null;
}

export type RawAwaitRoute =
  | { readonly kind: "immediate" }
  | { readonly kind: "native-promise"; readonly group: RawInterfaceGroup; readonly depth: number }
  | { readonly kind: "thenable"; readonly member: RawNodeRef; readonly method: RawSignatureId; readonly callback: RawSignatureId };

export type RawProtocol =
  | { readonly kind: "iteration"; readonly occurrence: RawNodeRef; readonly operand: RawNodeRef;
      readonly form: "for-in" | "for-of" | "for-await-of" | "spread";
      readonly selection: RawFact<RawIterationSelection> }
  | { readonly kind: "async-function"; readonly declaration: RawNodeRef; readonly signature: RawSignatureId;
      readonly completion: RawFact<{ readonly group: RawInterfaceGroup; readonly depth: number }> }
  | { readonly kind: "generator"; readonly declaration: RawNodeRef; readonly form: "sync" | "async";
      readonly signature: RawSignatureId; readonly resultDeclaration: RawNodeRef | null;
      readonly yieldTypeBinding: RawGeneratorChannelBinding | null; readonly returnTypeBinding: RawGeneratorChannelBinding | null;
      readonly nextTypeBinding: RawGeneratorChannelBinding | null }
  | { readonly kind: "yield"; readonly occurrence: RawNodeRef; readonly generator: RawNodeRef;
      readonly form: "value" | "delegate"; readonly operand: RawNodeRef | null;
      readonly mechanism: RawFact<RawIterationMechanism | null> }
  | { readonly kind: "await"; readonly occurrence: RawNodeRef; readonly operand: RawNodeRef;
      readonly completion: RawFact<RawTypeId>; readonly route: RawAwaitRoute }
  | { readonly kind: "resource-management"; readonly declaration: RawNodeRef; readonly form: "using" | "await using";
      readonly acquisition:
        | { readonly kind: "initializer"; readonly expression: RawNodeRef }
        | { readonly kind: "iteration"; readonly statement: RawNodeRef };
      readonly disposal: RawFact<readonly RawDisposalAlternative[]> }
  | { readonly kind: "flow-conditions"; readonly reference: RawNodeRef; readonly conditions: readonly RawFlowCondition[] };

export interface RawProtocolCapture {
  readonly node: RawNodeRef;
  readonly fact: RawFact<RawProtocol | null>;
}

export interface RawStoragePlace {
  readonly expression: RawNodeRef;
  readonly storageExpression: RawNodeRef;
  readonly type: RawTypeId;
  readonly symbol: RawSymbolId | null;
  readonly declaration: RawNodeRef | null;
  readonly writable: boolean;
}

export interface RawStorageCapture {
  readonly node: RawNodeRef;
  readonly fact: RawFact<RawStoragePlace | null>;
}

export interface RawFieldMarker {
  readonly name: string;
  readonly typeNode: RawNodeRef;
  readonly readonly: boolean;
}

export interface RawMarkers {
  readonly struct: { readonly valueType: boolean; readonly fields: RawFact<readonly RawFieldMarker[]> } | null;
  readonly field: RawFieldMarker | null;
  readonly defaultValue: { readonly typeNode: RawNodeRef } | null;
  readonly jsString: boolean;
  readonly application: RawFact<{ readonly role: "struct" | "field" | "default-value"; readonly declaration: RawNodeRef } | null>;
}

export type RawPointerType =
  | { readonly kind: "raw-address" }
  | { readonly kind: "typed-location"; readonly pointee: RawNodeRef; readonly mutability: "readonly" | "readwrite" | "unspecified" }
  | { readonly kind: "native-pointer"; readonly declaration: RawNodeRef }
  | { readonly kind: "function-pointer"; readonly declaration: RawNodeRef;
      readonly parameters: readonly RawComponentId[]; readonly result: RawComponentId; readonly abi: readonly string[] };

export interface RawIntegerOperand {
  readonly runtimeBase: "number" | "bigint";
  readonly signedness: "signed" | "unsigned";
  readonly width: 8 | 16 | 32 | 64 | 128;
}

export type RawAddressInteger =
  | { readonly width: 32; readonly runtimeBase: "number"; readonly signedness: "unsigned" }
  | { readonly width: 64; readonly runtimeBase: "bigint"; readonly signedness: "unsigned" };

export type RawPointerOperation =
  | { readonly family: "typed-location"; readonly operation: "address-of" | "allocate" | "load" | "store"
      | "equal-pointer" | "hash-pointer" | "bind-pointer" | "project-pointer";
      readonly exportName: string; readonly declaration: RawNodeRef;
      readonly arguments: readonly RawNodeRef[]; readonly typeArguments: readonly RawNodeRef[];
      readonly selection: "applicable" | "conditional-candidates" | "untyped" | "unvisited";
      readonly pointee: "available" | "unvisited" | "not-applicable" | "missing" }
  | { readonly family: "typed-location"; readonly operation: "view"; readonly pointer: RawNodeRef;
      readonly read: RawNodeRef; readonly write: RawNodeRef; readonly optional: boolean }
  | { readonly family: "native-pointer"; readonly operation: "load"; readonly pointer: RawNodeRef }
  | { readonly family: "native-pointer"; readonly operation: "store"; readonly pointer: RawNodeRef; readonly value: RawNodeRef }
  | { readonly family: "native-pointer"; readonly operation: "offset"; readonly pointer: RawNodeRef; readonly offset: RawNodeRef }
  | { readonly family: "raw-address"; readonly operation: "bind-raw-pointer"; readonly identity: RawNodeRef }
  | { readonly family: "raw-address"; readonly operation: "equal-raw-pointer"; readonly left: RawNodeRef; readonly right: RawNodeRef }
  | { readonly family: "raw-address"; readonly operation: "hash-raw-pointer"; readonly pointer: RawNodeRef }
  | { readonly family: "raw-memory"; readonly operation: "to-raw"; readonly pointer: RawNodeRef; readonly layout: RawNodeRef }
  | { readonly family: "raw-memory"; readonly operation: "reinterpret"; readonly raw: RawNodeRef; readonly layout: RawNodeRef }
  | { readonly family: "raw-memory"; readonly operation: "byte-offset"; readonly raw: RawNodeRef; readonly offset: RawNodeRef;
      readonly integer: RawIntegerOperand; readonly dataLayout: RawNodeRef }
  | { readonly family: "raw-memory"; readonly operation: "raw-to-address-integer"; readonly raw: RawNodeRef;
      readonly integer: RawAddressInteger; readonly dataLayout: RawNodeRef }
  | { readonly family: "raw-memory"; readonly operation: "address-integer-to-raw"; readonly address: RawNodeRef;
      readonly integer: RawAddressInteger; readonly dataLayout: RawNodeRef }
  | { readonly family: "keep-alive"; readonly operation: "keep-alive"; readonly value: RawNodeRef };

export type RawAttribute = {
  readonly occurrence: RawNodeRef;
  readonly applicationTarget: RawNodeRef;
  readonly selectedMember: { readonly selectedDeclaration: RawNodeRef | null; readonly declarations: readonly RawNodeRef[] } | null;
  readonly applicationMemberKind: "property" | "method" | null;
  readonly applicationPlacement: "declaration" | "constructor" | null;
  readonly applicationParameterName: string | null;
  readonly applicationTargetSpecifier: string | null;
} & (
  | { readonly kind: "builder-state" }
  | { readonly kind: "application"; readonly invocation: RawNodeRef }
);

export type RawSafetySelection =
  | { readonly kind: "selected"; readonly expression: RawNodeRef;
      readonly declaration: RawNodeRef | null; readonly declarations: readonly RawNodeRef[] }
  | { readonly kind: "unavailable"; readonly reason: "function-shape" | "receiver" | "member-evidence" };

export type RawSafety = {
  readonly occurrence: RawNodeRef;
  readonly provider: LibraryExportIdentity;
} & (
  | { readonly family: "unsafe-context"; readonly operation: "expression"; readonly expression: RawNodeRef }
  | { readonly family: "unsafe-context"; readonly operation: "remaining-block"; readonly firstDirectStatement: boolean }
  | { readonly family: "safety"; readonly operation: "root"; readonly form: "type" | "value"; readonly target: RawNodeRef | null }
  | { readonly family: "safety"; readonly operation: "select-member"; readonly predecessor: RawNodeRef | null;
      readonly memberKind: "indexer" | "method" | "property"; readonly selection: RawSafetySelection }
  | { readonly family: "safety"; readonly operation: "placement"; readonly predecessor: RawNodeRef | null;
      readonly placement: "declaration" | "constructor" | "getter" | "setter" }
  | { readonly family: "safety"; readonly operation: "apply"; readonly predecessor: RawNodeRef | null;
      readonly contract: "requires-unsafe" | "safe" }
);

export interface RawDataLayout {
  readonly id: RawDataLayoutId;
  readonly identity: LibraryExportIdentity;
  readonly fingerprint: string;
  readonly byteOrder: "little" | "big";
  readonly addressWidth: 32 | 64;
}

export type RawMemorySource =
  | { readonly kind: "binding"; readonly application: RawNodeRef;
      readonly declaration: RawNodeRef; readonly component: RawComponentId }
  | { readonly kind: "result"; readonly application: RawNodeRef;
      readonly path: readonly RawComponentStep[]; readonly component: RawComponentId };

export type RawMemoryMetadata =
  | { readonly kind: "data-layout"; readonly occurrence: RawNodeRef; readonly dataLayout: RawDataLayoutId }
  | RawLayoutConstruction;

export interface RawLayoutOperand {
  readonly expression: RawNodeRef;
  readonly parent: NodeId;
}

export interface RawLayoutSelector extends RawLayoutOperand {
  readonly formal: RawNodeRef;
  readonly access: RawNodeRef;
  readonly receiver: RawNodeRef;
}

interface RawLayoutGeometry {
  readonly dataLayout: RawLayoutOperand;
  readonly byteSize: RawLayoutOperand;
  readonly byteAlignment: RawLayoutOperand;
  readonly stride: RawLayoutOperand;
}

export type RawLayoutConstruction = {
  readonly kind: "layout-construction";
  readonly application: RawCallApplication;
  readonly declaration: RawNodeRef;
  readonly descriptor: RawNodeRef;
} & (
  | { readonly construction: "value"; readonly geometry: RawLayoutGeometry; readonly fieldList: RawNodeRef; readonly fields: readonly RawLayoutOperand[] }
  | { readonly construction: "array"; readonly geometry: RawLayoutGeometry; readonly element: RawLayoutOperand; readonly length: RawLayoutOperand }
  | { readonly construction: "field"; readonly selector: RawLayoutSelector; readonly byteOffset: RawLayoutOperand;
      readonly byteAlignment: RawLayoutOperand; readonly fieldLayout: RawLayoutOperand }
);

export interface RawLayoutApplication {
  readonly application: RawCallApplication;
  readonly declaration: RawNodeRef;
  readonly operands: readonly RawAuthoredArgument[];
}

export interface RawFieldBinding {
  readonly occurrence: RawNodeRef;
  readonly application: RawNodeRef;
  readonly owner: RawMemorySource;
  readonly pointee: RawMemorySource;
  readonly fieldExpression: RawNodeRef;
  readonly field: RawMemoryFieldId;
  readonly pointerExpression: RawNodeRef;
}

export interface RawRecordFieldBinding {
  readonly expression: RawNodeRef;
  readonly binding: RawNodeRef;
}

export interface RawRecordBinding {
  readonly occurrence: RawNodeRef;
  readonly application: RawNodeRef;
  readonly source: RawMemorySource;
  readonly layoutExpression: RawNodeRef;
  readonly layout: RawMemoryLayoutId;
  readonly fields: readonly RawRecordFieldBinding[];
}

export type RawLayoutQuery = RawLayoutApplication & (
  | { readonly operation: "size" | "alignment" | "stride" }
  | { readonly operation: "field-offset"; readonly selector: RawLayoutSelector }
);

export interface RawCoreCapture {
  readonly node: RawNodeRef;
  readonly provider: RawFact<RawProviderDeclaration | null>;
  readonly markers: RawFact<RawMarkers>;
  readonly pointerType: RawFact<RawPointerType | null>;
  readonly pointerOperation: RawFact<RawPointerOperation | null>;
  readonly metadata: RawFact<RawMemoryMetadata | null>;
  readonly layout: RawFact<RawMemoryLayoutId | null>;
  readonly field: RawFact<RawMemoryFieldId | null>;
  readonly fieldBinding: RawFact<RawFieldBinding | null>;
  readonly recordBinding: RawFact<RawRecordBinding | null>;
  readonly layoutQuery: RawFact<RawLayoutQuery | null>;
  readonly attribute: RawFact<RawAttribute | null>;
  readonly safety: RawFact<RawSafety | null>;
  readonly argumentPassing: RawFact<
    | { readonly role: "declaration"; readonly mode: PassingMode }
    | { readonly role: "argument"; readonly mode: NativeArgumentPassing; readonly storageExpression: RawNodeRef }
    | null>;
  readonly flowState: RawFact<"moved" | "borrowed-shared" | "borrowed-mut" | null>;
}

export interface RawModule {
  readonly module: ModuleId;
  readonly types: RawTypeTable;
  readonly tree: SourceFile<SyntaxPhase>;
  readonly annotations: readonly { readonly node: NodeId; readonly type: RawTypeId; readonly optionalPropertyStorage?: RawTypeId }[];
  readonly checkerViews: readonly RawCheckerViews[];
  readonly calls: readonly RawCallSelection[];
  readonly callableAssociations: readonly RawCallableAssociation[];
  readonly callableFamilies: readonly RawCallableFamily[];
  readonly providerDeclarations: readonly RawProviderDeclaration[];
  readonly providerDeclarationModel: LibraryModuleModel | null;
  readonly references: readonly RawReference[];
  readonly links: readonly RawModuleLink[];
  readonly exports: readonly RawModuleExport[];
  readonly bindings: readonly RawBinding[];
  readonly heritage: readonly RawHeritageEdge[];
  readonly constructors: readonly RawConstructor[];
  readonly enums: readonly RawEnum[];
  readonly propertyNames: readonly RawPropertyName[];
  readonly memberUses: readonly RawMemberUse[];
  readonly protocols: readonly RawProtocolCapture[];
  readonly storage: readonly RawStorageCapture[];
  readonly core: readonly RawCoreCapture[];
  readonly checkerDiagnostics: readonly Diagnostic[];
  readonly diagnosticCoverage: readonly RawDiagnosticCoverage[];
}

export interface ConvertedCheckedType {
  readonly type: TyId;
  readonly evidence: TypeEvidence;
}

export type PrepareSourceImports = (deps: PreparationDeps, input: SourcePreparationInput) => Result<PreparedSource<SourcePreparationReceipt>>;
export type ImportPreparationOf = (receipt: SourcePreparationReceipt) => ImportPreparation;

export type OpenCheckedProgram = (
  deps: CaptureDeps,
  snapshot: ProjectSnapshot<PreparedSource<SourcePreparationReceipt>>,
) => Result<CheckedProgram>;

export type CaptureModules = (
  deps: CaptureDeps,
  program: CheckedProgram,
  modules: readonly ModuleId[],
) => Result<readonly RawModule[]>;

export type CaptureProgramModules = (deps: CaptureDeps, program: CheckedProgram) => ProgramModuleSet;

export interface NativeArrayApplicationSource {
  readonly carrier: TyId;
  readonly readonly: boolean;
  readonly element: TyId;
  readonly application:
    | { readonly kind: "single"; readonly declaration: DefId; readonly parameter: DefId }
    | { readonly kind: "group"; readonly evidence: RawInterfaceGroupEvidence };
}

export interface NativeArrayMemberSource extends NativeArrayApplicationSource {
  readonly role: "member";
  readonly node: PropertyAccessExpression<CheckedPhase> | ElementAccessExpression<CheckedPhase>;
  readonly arms: DeclaredMemberArms;
}

export interface NativeArrayIteratorSource extends NativeArrayApplicationSource {
  readonly role: "iterator-acquire";
  readonly node: ForOfStatement<CheckedPhase>;
  readonly declaration: DefId;
}

export interface LoweredModule {
  readonly module: HirModule;
  readonly optionalPropertyStorageOf: CheckedOptionalPropertyStorageOf | null;
  readonly nativeArrayMemberOf: (node: NodeId) => NativeArrayMemberSource | null;
  readonly nativeArrayIteratorOf: (node: NodeId) => NativeArrayIteratorSource | null;
  readonly interfaceDescriptions: readonly { readonly ordinal: number; readonly recipe: MemberDescriptionRecipe }[];
  readonly classDescriptions: readonly CheckedClassDescription[];
}

export type LowerModule = (
  deps: LowerModuleDeps,
  module: RawModule,
) => Result<LoweredModule>;

/** The definition identity of one declaration node of a module (F-1 with K-3236, K-3250, K-3268, K-3273). */
export interface ModuleDefinitionRow {
  readonly node: NodeId;
  readonly kind: string;
  readonly segments: readonly DefinitionSegment[];
  readonly definition: DefId;
}

export interface ModuleSourceOccurrence {
  readonly node: NodeId;
  readonly parent: NodeId | null;
  readonly kind: SyntaxKind;
  readonly origin: Origin;
  readonly occurrence: SourceNodeRef;
  readonly explicitReceiver?: true;
  readonly parameterAnnotation?: NodeId;
  readonly typeSyntax?: { readonly kind: "keyof"; readonly target: NodeId }
    | { readonly kind: "conditional"; readonly check: NodeId; readonly extends: NodeId; readonly whenTrue: NodeId; readonly whenFalse: NodeId }
    | { readonly kind: "property-annotation"; readonly type: NodeId }
    | { readonly kind: "indexed"; readonly index: NodeId; readonly object: NodeId }
    | { readonly kind: "alias"; readonly result: NodeId; readonly parameters: readonly NodeId[] }
    | { readonly kind: "mapped"; readonly parameter: NodeId; readonly domain: NodeId | null; readonly remap: NodeId | null;
        readonly value: NodeId | null; readonly readonly: "preserve" | "add" | "remove"; readonly optional: "preserve" | "add" | "remove" }
    | { readonly kind: "type-reference"; readonly arguments: readonly NodeId[] }
    | { readonly kind: "tuple"; readonly elements: readonly (NodeId | { readonly spread: NodeId })[] }
    | { readonly kind: "tuple-wrapper"; readonly target: NodeId }
    | { readonly kind: "union" | "intersection"; readonly members: readonly NodeId[] };
}

/** Every definition identity of one module, in the syntax tree's preorder; the module's own row first. */
export interface ModuleDefinitions {
  readonly module: ModuleId;
  readonly rows: readonly ModuleDefinitionRow[];
  readonly sourceOccurrences: readonly ModuleSourceOccurrence[];
}

export interface LowerModuleDefinitionsDeps {
  readonly componentRootsOf: (module: ModuleId) => readonly RawNodeRef[];
}

export type LowerModuleDefinitions = (deps: LowerModuleDefinitionsDeps, modules: readonly RawModule[]) => Result<readonly ModuleDefinitions[]>;

/** The export entries of one module, in ascending order of name. */
export interface ModuleExports {
  readonly module: ModuleId;
  readonly entries: readonly HirModuleExport[];
  readonly bindings: readonly HirModuleBinding[];
}

export type LowerModuleExports = (deps: LowerDeps, module: RawModule) => Result<ModuleExports>;

export type ConvertCheckedType = (
  deps: LowerDeps,
  module: RawModule,
  type: RawTypeId,
) => Result<ConvertedCheckedType>;
