// Owner-only assertions use the indicated grants when compiled into Tsonic.
// JavaScript drives the calls through their emitted entry conventions.
import type { TokenKind, TypeKind } from "./vocabulary.js";
import type { Choice, List } from "./providers.mjs";
export type { TokenKind } from "./vocabulary.js";
export { PairIndex, TextIndex, Uint32Vector } from "./collections.mjs";
export * from "./constants.mjs";
export * from "./headers.mjs";
export * from "./providers.mjs";
type uint32 = number;
type int32 = number;
type ByteWidth = bigint;
type InputBytes = Uint8Array;
type owned<T> = T;
type mut<T> = T;
type borrow<T> = T;
type Compare = (a: number, b: number) => number;
export type Activity = { readonly owner: "Activity" };
export type Budget = { readonly owner: "Budget" };
export type DiagnosticCode = { readonly owner: "DiagnosticCode" };
export class Items {
    private readonly brand: void;
    constructor();
}
export type LoanPath = { readonly owner: "LoanPath" };
export type PassingMode = { readonly owner: "PassingMode" };
export type ResultBindingId = { readonly owner: "ResultBindingId" };
export type ValueRequirements = { readonly owner: "ValueRequirements" };

export class SourceProject {
    private constructor();
    private readonly brand: void;
    readonly input: ProjectInput;
    finish(this: mut<SourceProject>): Progress | null;
}
export class ProjectInput {
    private constructor();
    private readonly brand: void;
}
export class Progress {
    private constructor();
    private readonly brand: void;
    readonly reports: Reports | null;
    readonly collection: Collection;
}
export class Collection {
    private constructor();
    private readonly brand: void;
    readonly admitted: Admitted;
    readonly discovery: Discovery;
}
export class Discovery {
    private constructor();
    private readonly brand: void;
    close(
        this: mut<Discovery>,
        catalog: Catalog,
        paths: ModulePaths,
        closure: mut<Closure>,
        items: owned<Items>,
        reports: mut<Reports>,
    ): Syntax | null;
}
export class ModuleIds {
    private constructor();
    private readonly brand: void;
    count(): uint32;
    at(position: uint32): ModuleId;
}
export class Extent {
    private constructor();
    private readonly brand: void;
    readonly start: uint32;
    readonly end: uint32;
}
export class MadeTexts {
    private readonly brand: void;
    constructor();
}
export class MadePlaces {
    private readonly brand: void;
    constructor(made: MadeTexts);
}
export class Extents {
    private readonly brand: void;
    constructor(catalog: Catalog);
}
export class Catalog {
    private readonly brand: void;
    constructor();
    count(): uint32;
    key(id: ModuleId): ModuleKey;
    unit(id: owned<ModuleId>): borrow<UnitSource>;
}
export class SourceLimits {
    constructor(modules: uint32, bytes: uint32, nodes: uint32, diagnostics: uint32);
    readonly modules: uint32;
    readonly bytes: uint32;
    readonly nodes: uint32;
    readonly diagnostics: uint32;
}
export class AnalysisLimits {
    constructor(depth: uint32, work: uint32, instances: uint32);
    readonly depth: uint32;
    readonly work: uint32;
    readonly instances: uint32;
}
export class EvaluationLimits {
    constructor(steps: uint32, frames: uint32, bytes: uint32);
    readonly steps: uint32;
    readonly frames: uint32;
    readonly bytes: uint32;
}
export class ProjectLimits {
    constructor(source: SourceLimits, analysis: AnalysisLimits, evaluation: EvaluationLimits);
    readonly source: SourceLimits;
    readonly analysis: AnalysisLimits;
    readonly evaluation: EvaluationLimits;
}
export class ModuleKey {
    constructor(instance: string, module: string, number: uint32);
    readonly instance: string;
    readonly module: string;
    valid(): boolean;
    compare(other: ModuleKey): int32;
}
export class Span {
    private constructor();
    private readonly brand: void;
    key(): ModuleKey;
    start(): uint32;
    end(): uint32;
    within(length: uint32): boolean;
}
export class InputIssue {
    private constructor();
    private readonly brand: void;
    readonly code: string;
    readonly field: string;
    readonly key: ModuleKey | null;
    readonly path: string | null;
}
export class Usage {
    private constructor();
    private readonly brand: void;
    readonly dimension: { readonly name: string };
    readonly used: uint32;
    readonly ceiling: uint32;
}
export class LimitIssue {
    private constructor();
    private readonly brand: void;
    readonly reason: string;
    readonly usage: Usage;
    readonly requested: ByteWidth;
    readonly charge: Charge;
}
export interface SiteRow {
    readonly instance: string;
    readonly module: string;
    readonly path: string;
    readonly line: uint32;
    readonly column: uint32;
    readonly start: uint32;
    readonly end: uint32;
}
export interface DiagnosticRow {
    readonly code: string;
    readonly site: SiteRow;
    readonly spelling: string | null;
    readonly production: string | null;
    readonly expected: string | uint32 | null;
    readonly actual: string | uint32 | null;
    readonly reason: string | null;
    readonly related: readonly SiteRow[];
}
export interface TrailRow {
    readonly instance: string | null;
    readonly module: string | null;
    readonly start: uint32 | null;
    readonly end: uint32 | null;
}
export class Check {
    private constructor();
    private readonly brand: void;
    readonly assembly: { readonly program: object } | null;
    readonly issue: {
        readonly code: string;
        readonly field: string;
        readonly instance: string | null;
        readonly module: string | null;
        readonly path: string | null;
    } | null;
    readonly diagnostics: readonly DiagnosticRow[];
    readonly limit: {
        readonly kind: string;
        readonly dimension: string;
        readonly used: uint32;
        readonly requested: ByteWidth;
        readonly ceiling: uint32;
        readonly operation: string;
        readonly trail: readonly TrailRow[];
    } | null;
    static invalid(issue: InputIssue): Check;
    static limited(issue: LimitIssue): Check;
}
export class Admitted {
    private readonly brand: void;
    constructor();
    admit(
        this: mut<Admitted>,
        input: ProjectInput,
        last: boolean,
        problems: mut<Problems>,
        reports: mut<Reports>,
    ): boolean;
    take(this: mut<Admitted>): Items;
    readonly wrappers: { readonly registration: ModuleKey; readonly start: boolean; readonly launch: string } | null;
    readonly catalog: Catalog;
    readonly paths: ModulePaths;
    readonly roots: ModuleIds;
}
export class ArithmeticPolicy {
    private constructor();
    private readonly brand: void;
    same(other: ArithmeticPolicy): boolean;
}
export class Bindings {
    private constructor();
    private readonly brand: void;
    syntax(): borrow<Syntax>;
    count(): uint32;
    declarationAt(position: uint32): DeclarationId;
    expressionValue(owner: DeclarationId, node: NodeId): ValueBinding | null;
    definition(id: DeclarationId): NodeId;
    ownerOf(node: NodeId): DeclarationId | null;
    value(node: NodeId): ValueBinding | null;
    nameNode(id: DeclarationId): NodeId;
    family(name: NameId): Family | null;
    overload(family: Family, position: uint32): DeclarationId;
    originParameter(signature: NodeId, name: NodeId): uint32 | null;
    initializer(owner: DeclarationId): DeclarationId | null;
    parent(id: DeclarationId): DeclarationId | null;
    instanceMember(owner: DeclarationId, site: NodeId): DeclarationId | null;
}
export function fitInteger(bits: NumericBits, source: NumericDomain, destination: NumericDomain): NumericBits | null;
export class IntegerOverflow {
    readonly domain: NumericDomain;
}
export class Calculation {
    private readonly brand: void;
    takeFault(this: mut<Calculation>): Fault | null;
    constructor();
    compare(
        this: mut<Calculation>,
        operator: NumericOperator,
        domain: NumericDomain,
        first: NumericBits,
        second: NumericBits,
    ): boolean;
    calculate(
        this: mut<Calculation>,
        operation: NumericOperation,
        first: NumericBits,
        second: NumericBits | null,
    ): NumericBits | IntegerOverflow | null;
    convert(
        this: mut<Calculation>,
        bits: NumericBits,
        source: NumericDomain,
        destination: NumericDomain,
    ): NumericBits | null;
    equal(this: mut<Calculation>, left: NumericBits, right: NumericBits, domain: NumericDomain): boolean;
}
export class Charge {
    private constructor();
    private readonly brand: void;
    static inventory(): Charge;
    static decode(key: ModuleKey): Charge;
    static at(span: Span, operation: Activity): Charge;
    static diagnostic(code: DiagnosticCode, span: Span): Charge;
    depth(): uint32;
    operation(): string;
    key(position: uint32): ModuleKey | null;
    shown(place: Span | null, made: MadePlaces, places: Extents): Charge;
    extent(position: uint32): Extent | null;
}
export class Closure {
    private readonly brand: void;
    constructor();
}
export class Components {
    private readonly brand: void;
    constructor(syntax: Syntax, closure: Closure);
    count(): uint32;
    start(group: uint32): uint32;
    end(group: uint32): uint32;
    file(position: uint32): uint32;
}
export class TypeBounds {
    private constructor();
    declareTransfer(this: mut<TypeBounds>, owner: DeclarationId, capability: TransferCapability): void;
}
export class TransferCapability {
    private constructor();
    private readonly brand: void;
}
export class CopyRequirement {
    readonly grant: TransferCapability;
    private constructor();
    private readonly brand: void;
}
export class Counter {
    private readonly brand: void;
    constructor(dimension: Budget, ceiling: uint32);
    used(): uint32;
    remaining(): uint32;
    admit(this: mut<Counter>, request: uint32, site: owned<Charge>): LimitIssue | null;
    capacity(request: uint32, site: owned<Charge>): LimitIssue;
}
export class DeclarationId {
    private readonly brand: void;
    readonly position: uint32;
    constructor(ordinal: uint32);
}
export class Family {
    private constructor();
    private readonly brand: void;
    count(): uint32;
}
export class Fault {
    private constructor();
    private readonly brand: void;
}
export class Finding {
    private constructor();
    private readonly brand: void;
    static fallthrough(span: Span, result: Span, expected: Kind): Finding;
    static entryResult(span: Span, actual: Kind): Finding;
    static duplicate(span: Span, first: Span): Finding;
}
export class Kind {
    private constructor();
    private readonly brand: void;
    same(other: Kind): boolean;
}
export class LineLookup {
    private constructor();
    private readonly brand: void;
    ordinal(): uint32 | null;
    column(): uint32 | null;
    scannedLimit(): uint32 | null;
}
export class Literal {
    private readonly brand: void;
    constructor(floating: boolean);
}
export class ModuleId {
    private readonly brand: void;
    constructor(ordinal: uint32);
    readonly position: uint32;
}
export class ModulePaths {
    private constructor();
    private readonly brand: void;
}
export class NameId {
    private constructor();
    private readonly brand: void;
    readonly position: uint32;
}
export class NodeId {
    constructor(ordinal: uint32);
    private readonly brand: void;
    readonly position: uint32;
}
export class NumericBits {
    private readonly brand: void;
    constructor(word0: uint32, word1: uint32, word2: uint32, word3: uint32);
    readonly word0: uint32;
    readonly word1: uint32;
    readonly word2: uint32;
    readonly word3: uint32;
    same(other: NumericBits): boolean;
}
export class NumericDomain {
    private constructor();
    private readonly brand: void;
    same(other: NumericDomain): boolean;
}
export class NumericOperator {
    private constructor();
    private readonly brand: void;
    same(other: NumericOperator): boolean;
}
export class OrderedPositions {
    private readonly brand: void;
    constructor(count: uint32, compare: Compare);
    count(): uint32;
    at(index: uint32): uint32;
}
export class Origin {
    private constructor();
    private readonly brand: void;
    readonly parameter: uint32 | null;
    readonly shape: OriginExtent;
    readonly access: ResultMode;
    readonly inputDepth: uint32 | null;
    fieldCount(): uint32;
}
export class OriginExtent {
    private constructor();
    private readonly brand: void;
    leaf(): boolean;
    common(): boolean;
}
export class OriginLayouts {
    private constructor();
    private readonly brand: void;
    close(this: mut<OriginLayouts>, node: NodeId, paths: owned<List<LoanPath>>): void;
    reopen(this: mut<OriginLayouts>, start: uint32, end: uint32): void;
    closing(node: NodeId): uint32 | null;
    expand(types: Types, root: TypeId, reports: mut<Reports>, site: Span): List<LoanPath> | null;
}
export class ParameterList {
    private readonly brand: void;
    constructor();
    append(this: mut<ParameterList>, type: TypeId, access: PassingMode): void;
    clear(this: mut<ParameterList>): void;
}
export class ParsedFile {
    private constructor();
    private readonly brand: void;
    unit(): borrow<UnitSource>;
    complete(): boolean;
    pathCount(): uint32;
    pathText(position: uint32): string;
}
export class Problems {
    private readonly brand: void;
    constructor();
    issue(this: owned<Problems>): Stop;
    stopped(): boolean;
    begin(this: mut<Problems>, limits: ProjectLimits): void;
    admitModules(this: mut<Problems>, count: uint32): boolean;
    admitBytes(this: mut<Problems>, key: ModuleKey, count: ByteWidth): uint32 | null;
    capacity(this: mut<Problems>, key: ModuleKey, count: uint32): null;
    remainingBytes(): uint32;
}
export class Reports {
    private readonly brand: void;
    constructor(limits: ProjectLimits, work: owned<Counter>);
    hasErrors(): boolean;
    errorCount(): uint32;
    rejection(lines: Syntax): Check;
    stopped(): boolean;
    limit(this: owned<Reports>, catalog: Catalog): LimitIssue;
    report(this: mut<Reports>, finding: owned<Finding>): boolean;
    admitNodes(this: mut<Reports>, site: Activity, count: uint32, span: Span): boolean;
    nodeCount(): uint32;
}
export class Stop {
    private constructor();
    private readonly brand: void;
    readonly issue: InputIssue | null;
    readonly limit: LimitIssue | null;
}
export class ResultBinding {
    private constructor();
    private readonly brand: void;
    count(): uint32;
    at(position: owned<uint32>): borrow<Origin>;
    field(position: uint32, depth: uint32): StepId;
}
export class ResultMode {
    private constructor();
    private readonly brand: void;
    read(): boolean;
    value(): boolean;
}
declare class Bookmark {
    private constructor();
    private readonly brand: void;
}
declare class Following {
    private constructor();
    readonly terminal: Terminal;
}
export class Scanner {
    private readonly brand: void;
    constructor(key: owned<ModuleKey>, source: owned<SourceText>, cursor: mut<SourceCursor>);
    scan(this: mut<Scanner>, reports: mut<Reports>): boolean;
    kind(): borrow<Terminal>;
    spelling(): string;
    bookmark(): Bookmark;
    restore(this: mut<Scanner>, saved: Bookmark): void;
    followingWord(this: mut<Scanner>): Following | null;
    start(): uint32;
    end(): uint32;
    stringValue(): string;
    position(): uint32;
    lineBefore(): boolean;
}
export class StepId {
    private constructor();
    private readonly brand: void;
    readonly position: uint32;
}
export class CursorMark {
    private constructor();
    private readonly brand: void;
    readonly bytes: uint32;
}
export class SourceCursor {
    private readonly brand: void;
    constructor(source: SourceText);
    read(this: mut<SourceCursor>): uint32 | null;
    lineAt(offset: uint32): LineLookup;
    position(): uint32;
    mark(): CursorMark;
}
export class SourceText {
    private constructor();
    private readonly brand: void;
    readonly byteLength: uint32;
    scalarAt(offset: uint32): uint32 | null;
    matches(start: uint32, end: uint32, expected: string): boolean;
    readonly length: uint32;
    content(): string;
    slice(start: uint32, end: uint32): string | null;
}
export type Environment = {
    readonly scope: uint32;
    readonly actuals: { readonly start: uint32; readonly count: uint32 };
};
export class Substitutions {
    private readonly brand: void;
    constructor(obligations: owned<ValueRequirements | null>);
    bind(
        this: mut<Substitutions>,
        types: mut<Types>,
        owner: DeclarationId,
        actuals: TypeList,
        reports: mut<Reports>,
        site: Span,
    ): Environment | null;
    project(
        this: mut<Substitutions>,
        types: mut<Types>,
        environment: Environment,
        template: TypeId,
        reports: mut<Reports>,
        site: Span,
    ): TypeId | null;
}
export class Syntax {
    private readonly brand: void;
    constructor(sources: owned<List<ParsedFile>>, items: owned<Items>);
    definition(position: uint32): NodeId;
    child(node: NodeId, position: uint32): NodeId;
    spelling(node: NodeId): string;
    nameId(node: NodeId): NameId;
    definitionName(node: NodeId): NodeId;
    isExported(node: NodeId): boolean;
    role(node: NodeId): string;
    operator(node: NodeId): string;
    leaf(node: NodeId): string;
    kind(node: NodeId): string;
    body(node: NodeId): NodeId;
    result(node: NodeId): NodeId;
    parameterCount(node: NodeId): uint32;
    parameter(node: NodeId, index: uint32): NodeId;
    receiver(node: NodeId): NodeId | null;
    arrowResult(node: NodeId): NodeId | null;
    arrowBody(node: NodeId): NodeId;
    localType(node: NodeId): NodeId | null;
    typeArguments(node: NodeId): NodeId | null;
    argumentCount(node: NodeId): uint32;
    argument(node: NodeId, index: uint32): NodeId;
    implementations(node: NodeId): NodeId | null;
    constraintHead(node: NodeId): NodeId;
    constantValue(node: NodeId): NodeId;
    readonlyField(node: NodeId): boolean;
    isModule(node: NodeId): boolean;
    isBlock(node: NodeId): boolean;
    isCall(node: NodeId): boolean;
    isIndex(node: NodeId): boolean;
    isMember(node: NodeId): boolean;
    isArrow(node: NodeId): boolean;
    isConditional(node: NodeId): boolean;
    isReturn(node: NodeId): boolean;
    isModuleConstant(node: NodeId): boolean;
    isTypeApplication(node: NodeId): boolean;
    isFunctionType(node: NodeId): boolean;
    isUnionType(node: NodeId): boolean;
    isBranch(node: NodeId): boolean;
    isForLoop(node: NodeId): boolean;
    definitionCount(): uint32;
    subtreeEnd(node: NodeId): uint32;
    count(): uint32;
    fileOf(node: owned<NodeId>): borrow<SyntaxFile>;
    file(position: owned<uint32>): borrow<SyntaxFile>;
    childCount(node: NodeId): uint32;
    span(node: NodeId): Span;
    definitionEnd(position: uint32): uint32;
    containingDeclaration(position: uint32): uint32 | null;
}
export class SyntaxFile {
    private constructor();
    private readonly brand: void;
    readonly parsed: ParsedFile;
    root(): NodeId;
    findName(text: string): NameId | null;
}
export class Terminal {
    private constructor();
    private readonly brand: void;
    same(other: Terminal): boolean;
}
export class TypeId {
    constructor(ordinal: uint32);
    private readonly brand: void;
    readonly position: uint32;
}
export class RecordFields {
    private readonly brand: void;
    constructor();
    append(this: mut<RecordFields>, name: string, type: TypeId): void;
}
export class TypeList {
    private readonly brand: void;
    constructor();
    append(this: mut<TypeList>, type: TypeId): void;
    count(): uint32;
    at(position: uint32): TypeId;
}
export class Types {
    private readonly brand: void;
    constructor();
    primitive(this: mut<Types>, kind: Kind): TypeId;
    bodyEnvironment(this: mut<Types>, owner: DeclarationId, values: TypeList): Environment;
    answers(this: mut<Types>, owner: DeclarationId, values: TypeList): Environment;
    declareSelf(this: mut<Types>, contract: DeclarationId): TypeId;
    selfOwner(id: TypeId): DeclarationId;
    count(): uint32;
    kind(id: TypeId): Kind;
    resultType(id: TypeId): TypeId;
    parameterType(id: TypeId, position: uint32): TypeId;
    readonly bounds: TypeBounds;
    nominal(this: mut<Types>, owner: DeclarationId, actuals: TypeList, kind: Kind): TypeId;
    nominalOwner(id: TypeId): DeclarationId;
    argument(id: TypeId, position: uint32): TypeId;
    resultBinding(id: owned<TypeId>): borrow<ResultBinding>;
    callable(this: mut<Types>, parameters: ParameterList, result: TypeId, binding: ResultBindingId): TypeId;
    ownedBinding(): ResultBindingId;
    parameterCount(id: TypeId): uint32;
    domain(id: TypeId): uint32;
    parameterAccess(id: TypeId, position: uint32): PassingMode;
    library(this: mut<Types>, kind: Kind, actuals: TypeList): TypeId;
    record(this: mut<Types>, fields: RecordFields, reports: mut<Reports>, span: Span): TypeId | null;
    fieldName(record: TypeId, position: uint32): string;
    fieldPosition(record: TypeId, name: string): uint32 | null;
    stepName(step: StepId): string | null;
    memberCount(id: TypeId): uint32;
    member(id: TypeId, position: uint32): TypeId;
    alternativeCount(id: TypeId): uint32;
    withoutAbsence(id: TypeId): TypeId;
    alternative(id: TypeId, position: uint32): TypeId;
    union(this: mut<Types>, members: TypeList, reports: mut<Reports>, span: Span): TypeId | null;
    layouts: OriginLayouts;
}
export class SourcePaths {
    private readonly brand: void;
    constructor(logical: string, physical: string, diagnostic: string);
}
export class UnitSource {
    private readonly brand: void;
    constructor(id: ModuleId, key: ModuleKey, paths: SourcePaths, text: SourceText, references: null);
    text(): SourceText;
    id(): ModuleId;
    key(): ModuleKey;
    logicalPath(): string;
    physicalPath(): string;
    diagnosticPath(): string;
}
export class ValueBinding {
    private constructor();
    private readonly brand: void;
    slot(): uint32 | null;
    local(): NodeId | null;
    constant(): DeclarationId | null;
}

export function placeItems(input: ProjectInput, syntax: mut<Syntax>): InputIssue | null;
export function createProject(application: boolean): SourceProject;
export function limitSource(
    project: mut<SourceProject>,
    modules: uint32,
    bytes: uint32,
    nodes: uint32,
    diagnostics: uint32,
): void;
export function limitAnalysis(project: mut<SourceProject>, depth: uint32, work: uint32, instances: uint32): void;
export function limitEvaluation(project: mut<SourceProject>, steps: uint32, frames: uint32, bytes: uint32): void;
export function addModule(
    project: mut<SourceProject>,
    instance: string,
    module: string,
    bytes: owned<InputBytes>,
): void;
export function nameModule(project: mut<SourceProject>, logical: string, physical: string, diagnostic: string): void;
export function addRoot(project: mut<SourceProject>, instance: string, module: string): void;
export function addDriver(
    project: mut<SourceProject>,
    slot: string,
    instance: string,
    module: string,
    exported: string,
): void;
export function mapModule(
    project: mut<SourceProject>,
    owner: string,
    specifier: string,
    instance: string,
    module: string,
): void;
export function describeModule(
    project: mut<SourceProject>,
    instance: string,
    module: string,
    native: string,
    content: string,
): void;
export function declareItem(project: mut<SourceProject>, id: string, name: string, native: string, text: string): void;
export function declareType(project: mut<SourceProject>, id: string, name: string, native: string, head: string): void;
export function declareMember(project: mut<SourceProject>, id: string, native: string, text: string): void;
export function referTo(project: mut<SourceProject>, name: string, id: string): void;
export function passOn(project: mut<SourceProject>, name: string, id: string): void;
export function omitItem(
    project: mut<SourceProject>,
    id: string,
    owner: string | null,
    name: string,
    count: uint32 | null,
    reason: string,
): void;
export function omittedInput(project: mut<SourceProject>, id: string, position: uint32, type: string): void;
export function omittedKind(project: mut<SourceProject>, id: string, position: uint32, name: string): void;
export function stateFact(
    project: mut<SourceProject>,
    id: string,
    subject: string,
    position: uint32,
    fact: string,
    value: string,
): void;
export function stateWrites(
    project: mut<SourceProject>,
    id: string,
    subject: string,
    position: uint32,
    success: string,
    error: string,
): void;
export function stateCalls(
    project: mut<SourceProject>,
    id: string,
    subject: string,
    position: uint32,
    how: string,
): void;
export function stateRequires(
    project: mut<SourceProject>,
    id: string,
    subject: string,
    position: uint32,
    condition: string,
    text: string | null,
): void;
export function stateThread(project: mut<SourceProject>, id: string, place: string, position: uint32): void;
export function stateText(project: mut<SourceProject>, id: string, position: uint32, value: string): void;
export function stateNumber(project: mut<SourceProject>, id: string, position: uint32, value: string): void;
export function stateTruth(project: mut<SourceProject>, id: string, position: uint32, value: boolean): void;
export function admitLimits(input: ProjectInput, problems: mut<Problems>): ProjectLimits | null;
export function admitAttributes(bindings: mut<Bindings>, reports: mut<Reports>): boolean;
export function bindProject(syntax: owned<Syntax>, closure: mut<Closure>, reports: mut<Reports>): Bindings | null;
export function supportsPlain(types: Types, type: TypeId, reports: mut<Reports>, site: Span): boolean;
export function supportsCopy(
    types: Types,
    type: TypeId,
    requirement: CopyRequirement,
    reports: mut<Reports>,
    site: Span,
): boolean;
export function comparison(operator: NumericOperator): boolean;
export function decodeSource(bytes: InputBytes, byteLimit: uint32): Choice<SourceText, boolean>;
export function encodeLiteral(value: Literal, negative: boolean, domain: NumericDomain): NumericBits | null;
export function exported(syntax: Syntax, node: NodeId): boolean;
export function fits(start: uint32, width: uint32, length: uint32): boolean;
export function unitRejection(reports: Reports, unit: owned<UnitSource>, cursor: owned<SourceCursor>): Check;
export function newSpan(key: ModuleKey, start: uint32, end: uint32): Span;
export function parseModule(unit: owned<UnitSource>, reports: mut<Reports>): ParsedFile | null;
export class NumericOperation {
    constructor(operator: NumericOperator, domain: NumericDomain, policy: ArithmeticPolicy);
}
export function arithmeticFails(operation: NumericOperation, right: NumericBits | null): boolean;
export class NumericConversion {
    constructor(from: NumericDomain, to: NumericDomain, policy: ArithmeticPolicy);
}
export function conversionFails(conversion: NumericConversion, operand: NumericBits | null): boolean;
export function policy(operator: NumericOperator, domain: NumericDomain): ArithmeticPolicy;
export function identifierPart(scalar: uint32): boolean;
export function identifierStart(scalar: uint32): boolean;
export function readLiteral(value: mut<Literal>, source: SourceText, begin: uint32, end: uint32): boolean;
export function shift(operator: NumericOperator): boolean;
export function tokenName(token: Terminal): TokenKind;
export function typeName(kind: Kind): TypeKind;
