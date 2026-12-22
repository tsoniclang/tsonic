// The Node assertions use these test-owned views. Each method is also a
// typed call in the independent Tsonic reader compiled from this contract.
import type * as Vocabulary from "./vocabulary.js";

export const owners: Readonly<Record<string, unknown>>;
import type {
    CheckedExit, CheckedNode, CheckedProgram,
} from "./checked.mjs";
export * from "./checked.mjs";

export type owned<T> = T;
export type borrow<T> = T;
export type origins<T, From> = T & (From extends unknown ? unknown : never);
export type uint32 = number;
type uint64 = number;
export type int32 = number;
export type InputBytes = Uint8Array;
export type InputList<T> = readonly T[];
export type Expected = string | number;
export type Actual = string | number;
export type ArgumentAccess = Vocabulary.ArgumentAccess;
export type ArithmeticPolicy = Vocabulary.ArithmeticPolicy;
export type BranchOutcome = Vocabulary.BranchOutcome;
export type CallArgument = Vocabulary.CallArgument;
export type CallReceiver = Vocabulary.CallReceiver;
export type CallableAccess = Vocabulary.CallableAccess;
export type ConstantKind = Vocabulary.ConstantKind;
export type ConversionRule = Vocabulary.ConversionRule;
export type CoreKind = Vocabulary.CoreKind;
export type Dimension = Vocabulary.Dimension;
export type ExitKind = Vocabulary.ExitKind;
export type ExternalAffinity = Vocabulary.ExternalAffinity;
export type ExternalCallback = Vocabulary.ExternalCallback;
export type ExternalCondition = Vocabulary.ExternalCondition;
export type ExternalFailure = Vocabulary.ExternalFailure;
export type ExternalWrite = Vocabulary.ExternalWrite;
export type FunctionKind = Vocabulary.FunctionKind;
export type IndexMode = Vocabulary.IndexMode;
export type InputCode = Vocabulary.InputCode;
export type InvalidField = Vocabulary.InvalidField;
export type InvocationEndpoint = Vocabulary.InvocationEndpoint;
export type LiveRole = Vocabulary.LiveRole;
export type NodeKind = Vocabulary.NodeKind;
export type NumericKind = Vocabulary.NumericKind;
export type NumericOperator = Vocabulary.NumericOperator;
export type Operation = Vocabulary.Operation;
export type OriginShape = Vocabulary.OriginShape;
export type OutcomeKind = Vocabulary.OutcomeKind;
export type PlacePart = Vocabulary.PlacePart;
export type Production = Vocabulary.Production;
export type ReceiverAccess = Vocabulary.ReceiverAccess;
export type ReferenceCode = Vocabulary.ReferenceCode;
export type RefusalKind = Vocabulary.RefusalKind;
export type ReleaseKind = Vocabulary.ReleaseKind;
export type ReleaseRole = Vocabulary.ReleaseRole;
export type ResourceOperation = Vocabulary.ResourceOperation;
export type ResultAccess = Vocabulary.ResultAccess;
export type RootKind = Vocabulary.RootKind;
export type SourceCode = Vocabulary.SourceCode;
export type StandardModule = Vocabulary.StandardModule;
export type ThreadCapability = Vocabulary.ThreadCapability;
export type TransferCapability = Vocabulary.TransferCapability;
export type TypeKind = Vocabulary.TypeKind;
export type UseKind = Vocabulary.UseKind;

export const Accepted: "Accepted";
export const Rejected: "Rejected";
export const Invalid: "Invalid";
export const Limited: "Limited";
export function checkSource(project: SourceProject): Outcome;

export class ChargeSite {
    private constructor();
    private readonly owner: void;
    key(): ModuleKey | null;
    span(): Span | null;
    request(): ChargeSite | null;
    operation(): Operation;
}

export class ChildRange {
    private constructor();
    private readonly owner: void;
    count(): uint32;
    at(position: owned<uint32>): NodeRef;
}

export class ContextRange {
    private constructor();
    private readonly owner: void;
    count(): uint32;
    at(position: uint32): ContextRef;
}

export class ContextRef {
    private constructor();
    private readonly owner: void;
    same(other: ContextRef): boolean;
}

export class CoreRef {
    private constructor();
    private readonly owner: void;
    same(other: CoreRef): boolean;
}

export class DeclarationRange {
    private constructor();
    private readonly owner: void;
    count(): uint32;
    at(position: uint32): DeclarationRef;
}

export class DeclarationRef {
    private constructor();
    private readonly owner: void;
    same(other: DeclarationRef): boolean;
}

export class Diagnostic {
    private constructor();
    private readonly owner: void;
    code(): SourceCode;
    key(): ModuleKey;
    diagnosticPath(): string;
    span(): Span;
    line(): uint32;
    column(): uint32;
    related(): borrow<RelatedSites>;
    expected(): Expected | null;
    actual(): Actual | null;
    production(): Production | null;
    spelling(): string | null;
}

export class Diagnostics {
    private constructor();
    private readonly owner: void;
    count(): uint32;
    at(position: owned<uint32>): borrow<Diagnostic>;
}

export class EntryRange {
    private constructor();
    private readonly owner: void;
    count(): uint32;
    at(position: uint32): EntryRef;
}

export class EntryRef {
    private constructor();
    private readonly owner: void;
    same(other: EntryRef): boolean;
}

export class EvaluationLimits {
    private readonly owner: void;
    constructor(steps: uint32, frames: uint32, bytes: uint32);
    steps(): uint32;
    frames(): uint32;
    bytes(): uint32;
}

export class ExitRange {
    private constructor();
    private readonly owner: void;
    cleanupCount(): uint32;
    cleanupSource(index: owned<uint32>): NodeRef;
    cleanupKind(index: uint32): ReleaseKind;
    count(): uint32;
    at(position: owned<uint32>): CheckedExit;
}

export class ExternalContract {
    private constructor();
    private readonly owner: void;
    revision(): string;
    start(): uint32;
    parameterCount(): uint32;
    parameter(slot: uint32): ExternalParameter;
    failure(): ExternalFailure;
    affinity(): ExternalAffinity;
    reentrant(): boolean;
    obligation(): string | null;
    unsafe(): boolean;
}

export class ExternalModule {
    private readonly owner: void;
    constructor(key: ModuleKey, revision: string, text: string, operations: owned<InputList<ExternalOperation>>);
    key(): ModuleKey;
    revision(): string;
    text(): string;
    operations(): borrow<InputList<ExternalOperation>>;
}

export class ExternalOperation {
    private readonly owner: void;
    constructor(start: uint32, parameters: owned<InputList<ExternalParameter>>, failure: ExternalFailure, affinity: ExternalAffinity, reentrant: boolean, obligation: string | null);
    start(): uint32;
    parameters(): borrow<InputList<ExternalParameter>>;
    failure(): ExternalFailure;
    affinity(): ExternalAffinity;
    reentrant(): boolean;
    obligation(): string | null;
}

export class ExternalParameter {
    private readonly owner: void;
    constructor(normal: ExternalWrite, failure: ExternalWrite, retained: boolean, callback: ExternalCallback, condition: ExternalCondition, obligation: string | null);
    normalWrite(): ExternalWrite;
    failureWrite(): ExternalWrite;
    retained(): boolean;
    callback(): ExternalCallback;
    condition(): ExternalCondition;
    obligation(): string | null;
}

export class InputIssue {
    private constructor();
    private readonly owner: void;
    code(): InputCode;
    field(): InvalidField;
    key(): ModuleKey | null;
    diagnosticPath(): string | null;
}

export class InputIssues {
    private constructor();
    private readonly owner: void;
    count(): uint32;
    at(position: owned<uint32>): borrow<InputIssue>;
}

export class LimitIssue {
    private constructor();
    private readonly owner: void;
    kind(): RefusalKind;
    dimension(): Dimension;
    used(): uint32;
    requested(): uint64;
    ceiling(): uint32;
    site(): ChargeSite;
}

export class Location {
    private constructor();
    private readonly owner: void;
    key(): ModuleKey;
    diagnosticPath(): string;
    span(): Span;
    line(): uint32;
    column(): uint32;
}

export class ModuleKey {
    private readonly owner: void;
    constructor(packageInstance: string, module: string);
    static valid(value: ModuleKey): boolean;
    packageInstance(): string;
    module(): string;
    compare(other: ModuleKey): int32;
}

export class ModuleMapping {
    private readonly owner: void;
    constructor(packageInstance: string, specifier: string, destination: ModuleKey);
    packageInstance(): string;
    specifier(): string;
    destination(): ModuleKey;
}

export class ModuleRange {
    private constructor();
    private readonly owner: void;
    count(): uint32;
    at(position: uint32): ModuleRef;
}

export class ModuleRef {
    private constructor();
    private readonly owner: void;
    same(other: ModuleRef): boolean;
}

export class NodeRange {
    private constructor();
    private readonly owner: void;
    count(): uint32;
    at(position: uint32): NodeRef;
}

export class NodeRef {
    private constructor();
    private readonly owner: void;
    same(other: NodeRef): boolean;
}

export class Outcome {
    private constructor();
    private readonly owner: void;
    kind(): OutcomeKind;
    program(): borrow<CheckedProgram>;
    diagnostics(): borrow<Diagnostics>;
    inputIssues(): borrow<InputIssues>;
    limit(): borrow<LimitIssue>;
}

export class ProjectLimits {
    private readonly owner: void;
    constructor(modules: uint32, bytes: uint32, nodes: uint32, diagnostics: uint32, depth: uint32, work: uint32, instances: uint32, evaluation: EvaluationLimits);
    static present(value: ProjectLimits): boolean;
    modules(): uint32;
    bytes(): uint32;
    nodes(): uint32;
    diagnostics(): uint32;
    depth(): uint32;
    instances(): uint32;
    evaluation(): EvaluationLimits;
    work(): uint32;
}

export class ProjectRoot {
    private constructor();
    private readonly owner: void;
    isApplication(): boolean;
    keys(): borrow<InputList<ModuleKey>>;
    static application(entry: ModuleKey): ProjectRoot;
    static library(exports: owned<InputList<ModuleKey>>): ProjectRoot;
}

export class Read<Value> {
    private constructor();
    private readonly owner: void;
    ok(): boolean;
    value(): borrow<Value>;
    issue(): borrow<ReferenceIssue>;
}

export class ReferenceIssue {
    private constructor();
    private readonly owner: void;
    code(): ReferenceCode;
}

export class RelatedSites {
    private constructor();
    private readonly owner: void;
    count(): uint32;
    at(position: owned<uint32>): borrow<Location>;
}

export class ScopeRef {
    private constructor();
    private readonly owner: void;
    same(other: ScopeRef): boolean;
}

export class SourceInput {
    private readonly owner: void;
    constructor(key: ModuleKey, logicalPath: string, diagnosticPath: string, utf8: owned<InputBytes>, external?: owned<ExternalModule | null>);
    key(): ModuleKey;
    logicalPath(): string;
    diagnosticPath(): string;
    external(): borrow<ExternalModule | null>;
    utf8(): borrow<InputBytes>;
}

export class SourceProject {
    private readonly owner: void;
    constructor(root: owned<ProjectRoot>, inputs: owned<InputList<SourceInput>>, mappings: owned<InputList<ModuleMapping>>, limits: ProjectLimits, prelude?: boolean);
    root(): borrow<ProjectRoot>;
    inputs(): borrow<InputList<SourceInput>>;
    mappings(): borrow<InputList<ModuleMapping>>;
    prelude(): boolean;
    limits(): ProjectLimits;
}

export class SourceUnit {
    private constructor();
    private readonly owner: void;
    key(): ModuleKey;
    logicalPath(): string;
    diagnosticPath(): string;
    text(): string;
    lineAt(offset: uint32): uint32 | null;
    columnAt(offset: uint32): uint32 | null;
    root(): NodeRef;
    nodes(): NodeRange;
    node(reference: NodeRef): origins<Read<CheckedNode>, this>;
}

export class Span {
    private constructor();
    private readonly owner: void;
    key(): ModuleKey;
    start(): uint32;
    end(): uint32;
    within(length: uint32): boolean;
}

export class TypeRef {
    private constructor();
    private readonly owner: void;
    same(other: TypeRef): boolean;
}
