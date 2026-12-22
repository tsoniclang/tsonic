// Owner-only assertions use the indicated grants when compiled into Tsonic.
// JavaScript drives the calls through their emitted entry conventions.
import type { CheckedProgram, Diagnostics, InputIssue, LimitIssue, ModuleKey, ProjectLimits, ReferenceIssue, SourceProject, Span } from "../reader/client.mjs";
import type { TokenKind, TypeKind, UseKind } from "../reader/vocabulary.js";
import type { Authority, Credential, Choice, List } from "./providers.mjs";
export { Accepted, CheckedProgram, Diagnostics, EvaluationLimits, InputIssue, LimitIssue, Location, ModuleKey, ModuleMapping, ProjectLimits, ProjectRoot, ReferenceIssue, Rejected, SourceInput, SourceProject, Span, checkSource } from "../reader/client.mjs";
export type { TokenKind } from "../reader/vocabulary.js";
export * from "./constants.mjs";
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
export type ExternalRules = { readonly owner: "ExternalRules" };
export type LoanPath = { readonly owner: "LoanPath" };
export type PassingMode = { readonly owner: "PassingMode" };
export type ResultBindingId = { readonly owner: "ResultBindingId" };
export type ScopeTableId = { readonly owner: "ScopeTableId" };
export type ValueRequirements = { readonly owner: "ValueRequirements" };

export class Action {
    private constructor(); private readonly brand: void;
    readonly kind: ActionKind;
    readonly position: uint32;
}
export class ActionKind {
    private constructor(); private readonly brand: void;
    same(other: ActionKind): boolean;
}
export class Actions {
    private readonly brand: void; constructor();
    addStaticRead(this: mut<Actions>, type: TypeId, variable: TypeId): Action;
    addNumericAction(this: mut<Actions>, type: TypeId, bits: NumericBits): Action;
    mark(): uint32;
    number: Column;
    rewind(this: mut<Actions>, mark: uint32): void;
}
export class AdmittedProject {
    private constructor(); private readonly brand: void;
    limits(): ProjectLimits;
    readonly prelude: boolean;
    rootCount(): uint32;
    count(): uint32;
    keyAt(position: uint32): ModuleKey;
    unit(id: owned<ModuleId>): borrow<UnitSource>;
    rootAt(index: uint32): ModuleKey;
}
export class ArithmeticPolicy {
    private constructor(); private readonly brand: void;
    same(other: ArithmeticPolicy): boolean;
}
export class Bindings {
    private constructor(); private readonly brand: void;
    syntax(): borrow<Syntax>;
    count(): uint32;
    declarationAt(position: uint32): DeclarationId;
    expressionValue(owner: DeclarationId, node: NodeId): ValueBinding | null;
    definition(id: DeclarationId): NodeId;
    blockScope(id: DeclarationId): ScopeId;
    blockNode(scope: ScopeId): NodeId;
    scopeOf(block: NodeId): ScopeId;
    scopeCount(): uint32;
    ownerOf(scope: ScopeId): DeclarationId | null;
    value(scope: ScopeId, node: NodeId): ValueBinding | null;
    moduleScope(id: DeclarationId): ScopeId;
    nameNode(id: DeclarationId): NodeId;
    family(name: NameId): Family | null;
    overload(family: Family, position: uint32): DeclarationId;
    exported(id: DeclarationId): boolean;
    parameterPosition(scope: ScopeId, name: NameId): uint32 | null;
    initializer(owner: DeclarationId): DeclarationId | null;
    parent(id: DeclarationId): DeclarationId | null;
    instanceMember(owner: DeclarationId, site: NodeId): DeclarationId | null;
}
export class Bodies {
    private constructor(); private readonly brand: void;
    context(id: ContextId): CheckedContext;
    scopes(id: owned<ScopeTableId>): borrow<CheckedScopes>;
    entryFor(declaration: DeclarationId): EntryId | null;
    entry(id: EntryId): CheckedBody;
    contextFor(node: NodeId): ContextId | null;
    count(): uint32;
    contextOf(entry: EntryId): ContextId;
    actionAt(node: owned<NodeId>): Action | null;
}
export class Calculation {
    private readonly brand: void;
    takeFault(this: mut<Calculation>): Fault | null;
    constructor();
    compare(this: mut<Calculation>, operator: NumericOperator, domain: NumericDomain, first: NumericBits, second: NumericBits): boolean;
    calculate(this: mut<Calculation>, operator: NumericOperator, domain: NumericDomain, mode: ArithmeticPolicy, first: NumericBits, second: NumericBits | null): NumericBits | null;
    convert(this: mut<Calculation>, bits: NumericBits, source: NumericDomain, destination: NumericDomain, mode: ArithmeticPolicy): NumericBits | null;
    equal(this: mut<Calculation>, left: NumericBits, right: NumericBits, domain: NumericDomain): boolean;
}
export class Charge {
    private constructor(); private readonly brand: void;
    static at(key: ModuleKey | null, span: Span | null, operation: Activity, requests: owned<List<Span> | null>, depth: uint32): Charge;
    static diagnostic(code: DiagnosticCode, span: Span): Charge;
    readonly span: Span | null;
    readonly key: ModuleKey | null;
}
export class CheckedBody {
    private constructor(); private readonly brand: void;
    body(): NodeId;
    callableType(): TypeId;
    resultType(): TypeId;
    declaration(): DeclarationId;
}
export class CheckedContext {
    private constructor(); private readonly brand: void;
    readonly inventory: ScopeTableId | null;
}
export class CheckedScopes {
    private constructor(); private readonly brand: void;
    exitPosition(scope: ScopeId): uint32 | null;
    rangeAt(position: owned<uint32>): borrow<ScopeExits>;
    exit(range: ScopeExits, position: uint32): Completion;
}
export class Closure {
    private readonly brand: void; constructor();
    discover(this: mut<Closure>, input: owned<AdmittedProject>, roots: Uint32Vector, paths: ModulePaths, positions: mut<Uint32Vector>, reports: mut<Reports>): Syntax | null;
}
export class Column {
    private constructor(); private readonly brand: void;
    get(action: owned<Action>): borrow<NumericAction>;
}
export class Completion {
    private constructor(); private readonly brand: void;
    readonly kind: ExitReason;
    readonly source: NodeId;
}
export class Components {
    private readonly brand: void; constructor(syntax: Syntax, closure: Closure);
    count(): uint32;
    start(group: uint32): uint32;
    end(group: uint32): uint32;
    file(position: uint32): uint32;
}
export class ContextId {
    private constructor(); private readonly brand: void;
    index(): uint32;
}
export class Counter {
    private readonly brand: void; constructor(dimension: Budget, ceiling: uint32);
    used(): uint32;
    remaining(): uint32;
    admit(this: mut<Counter>, request: uint32, site: owned<Charge>): LimitIssue | null;
    capacity(request: uint32, site: owned<Charge>): LimitIssue;
}
export class DeclarationId {
    private readonly brand: void;
    index(): uint32;
    constructor(ordinal: uint32);
}
export class EntryId {
    constructor(ordinal: uint32); private readonly brand: void;
    index(): uint32;
}
export class ExitReason {
    private constructor(); private readonly brand: void;
    same(other: ExitReason): boolean;
}
export class Family {
    private constructor(); private readonly brand: void;
    count(): uint32;
}
export class Fault {
    private constructor(); private readonly brand: void;
    same(other: Fault): boolean;
}
export class Finding {
    private constructor(); private readonly brand: void;
    static fallthrough(span: Span, result: Span, expected: Kind): Finding;
    static entryResult(span: Span, actual: Kind): Finding;
    static duplicate(span: Span, first: Span): Finding;
}
export class Headers {
    private constructor(); private readonly brand: void;
    callableType(syntax: Syntax, id: DeclarationId): TypeId;
    resultType(syntax: Syntax, id: DeclarationId): TypeId;
    count(): uint32;
    types(): borrow<Types>;
    annotation(syntax: Syntax, id: DeclarationId): NodeId;
    implementation(head: NodeId, requirement: DeclarationId): DeclarationId | null;
    declaredType(syntax: Syntax, id: DeclarationId): TypeId;
    resolved(syntax: Syntax, id: DeclarationId): boolean;
    editTypes(this: mut<Headers>): borrow<Types>;
}
export class Kind {
    private constructor(); private readonly brand: void;
    same(other: Kind): boolean;
}
export class LineLookup {
    private constructor(); private readonly brand: void;
    ordinal(): uint32 | null;
    scannedLimit(): uint32 | null;
}
export class Literal {
    private readonly brand: void; constructor(floating: boolean);
}
export class ModuleId {
    private readonly brand: void; constructor(ordinal: uint32);
    index(): uint32;
}
export class ModulePaths {
    private constructor(); private readonly brand: void;
    static create(input: AdmittedProject, issues: mut<Problems>): ModulePaths | null;
}
export class NameId {
    private constructor(); private readonly brand: void;
    index(): uint32;
}
export class NodeId {
    constructor(ordinal: uint32); private readonly brand: void;
    index(): uint32;
}
export class NumericAction {
    private constructor(); private readonly brand: void;
    readonly bits: NumericBits;
}
export class NumericBits {
    private readonly brand: void; constructor(high: uint32, low: uint32);
    readonly low: uint32;
    readonly high: uint32;
}
export class NumericDomain {
    private constructor(); private readonly brand: void;
    same(other: NumericDomain): boolean;
}
export class NumericOperator {
    private constructor(); private readonly brand: void;
    same(other: NumericOperator): boolean;
}
export class OrderedPositions {
    private readonly brand: void; constructor(count: uint32, compare: Compare);
    count(): uint32;
    at(index: uint32): uint32;
}
export class Origin {
    private constructor(); private readonly brand: void;
    readonly parameter: uint32 | null;
    readonly shape: OriginExtent;
    readonly access: ResultMode;
    fieldCount(): uint32;
}
export class OriginExtent {
    private constructor(); private readonly brand: void;
    leaf(): boolean;
    common(): boolean;
}
export class OriginLayouts {
    private constructor(); private readonly brand: void;
    expand(types: Types, root: TypeId, reports: mut<Reports>, site: Span): List<LoanPath> | null;
}
export class PairIndex {
    private readonly brand: void; constructor();
    lookup(left: uint32, right: uint32): uint32 | null;
    insert(this: mut<PairIndex>, left: uint32, right: uint32, value: uint32): uint32 | null;
    count(): uint32;
}
export class ParameterList {
    private readonly brand: void; constructor();
    append(this: mut<ParameterList>, type: TypeId, access: PassingMode): void;
    clear(this: mut<ParameterList>): void;
}
export class ParsedFile {
    private constructor(); private readonly brand: void;
    unit(): borrow<UnitSource>;
    complete(): boolean;
    pathCount(): uint32;
    pathText(position: uint32): string;
}
export class PendingLiteral {
    private readonly brand: void; constructor(floating: boolean);
    read(this: mut<PendingLiteral>, syntax: Syntax, node: NodeId, reports: mut<Reports>): boolean;
    rank(types: Types, destination: TypeId, reports: mut<Reports>, site: Span): uint32 | null;
}
export class Problems {
    private readonly brand: void; constructor();
    takeWork(this: owned<Problems>): Counter;
    issue(this: owned<Problems>): Choice<InputIssue, LimitIssue>;
    stopped(): boolean;
    admitModules(this: mut<Problems>, limits: ProjectLimits, count: uint32): boolean;
    admitBytes(this: mut<Problems>, key: ModuleKey, count: ByteWidth): uint32 | null;
    capacity(this: mut<Problems>, key: ModuleKey, count: uint32): null;
    remainingBytes(): uint32;
}
export class References {
    private readonly brand: void; constructor();
    readonly node: Authority<NodeId>;
}
export class Reports {
    private readonly brand: void; constructor(limits: ProjectLimits, work: owned<Counter>);
    hasErrors(): boolean;
    errorCount(): uint32;
    rejection(lines: Syntax): Diagnostics;
    stopped(): boolean;
    limit(this: owned<Reports>): LimitIssue;
    report(this: mut<Reports>, finding: owned<Finding>): boolean;
    admitNodes(this: mut<Reports>, site: SyntaxCharge, count: uint32, span: Span): boolean;
    nodeCount(): uint32;
}
export class ResultBinding {
    private constructor(); private readonly brand: void;
    count(): uint32;
    at(position: owned<uint32>): borrow<Origin>;
    field(position: uint32, depth: uint32): DeclarationId;
}
export class ResultMode {
    private constructor(); private readonly brand: void;
    read(): boolean;
    value(): boolean;
}
export class Scanner {
    private readonly brand: void; constructor(key: owned<ModuleKey>, source: owned<SourceText>, cursor: mut<SourceCursor>);
    scan(this: mut<Scanner>, reports: mut<Reports>): boolean;
    kind(): Token;
    start(): uint32;
    end(): uint32;
    stringValue(): string;
    position(): uint32;
    lineBefore(): boolean;
}
export class ScopeExits {
    private constructor(); private readonly brand: void;
    exitCount(): uint32;
}
export class ScopeId {
    private constructor(); private readonly brand: void;
    index(): uint32;
}
export class SourceCursor {
    private readonly brand: void; constructor(source: SourceText);
    read(this: mut<SourceCursor>): uint32 | null;
    lineAt(offset: uint32): LineLookup;
    columnAt(offset: uint32): uint32 | null;
    position(): uint32;
    bytePosition(): uint32;
}
export class SourceText {
    private constructor(); private readonly brand: void;
    readonly byteLength: uint32;
    scalarAt(offset: uint32): uint32 | null;
    matches(start: uint32, end: uint32, expected: string): boolean;
    readonly length: uint32;
    content(): string;
    slice(start: uint32, end: uint32): string | null;
}
export class Substitutions {
    private readonly brand: void; constructor(obligations: owned<ValueRequirements | null>);
    apply(this: mut<Substitutions>, types: mut<Types>, owner: DeclarationId, template: TypeId, actuals: TypeList, reports: mut<Reports>, site: Span): TypeId | null;
}
export class Syntax {
    private readonly brand: void; constructor(sources: owned<List<ParsedFile>>);
    body(definition: NodeId): NodeId;
    definition(position: uint32): NodeId;
    child(node: NodeId, position: uint32): NodeId;
    argument(call: NodeId, slot: uint32): NodeId;
    parameter(definition: NodeId, position: uint32): NodeId;
    arrowBody(node: NodeId): NodeId;
    constantValue(definition: NodeId): NodeId;
    definitionCount(): uint32;
    spelling(node: NodeId): string;
    definitionName(definition: NodeId): NodeId;
    subtreeEnd(node: NodeId): uint32;
    count(): uint32;
    fileOf(node: owned<NodeId>): borrow<SyntaxFile>;
    nameId(node: NodeId): NameId;
    file(position: owned<uint32>): borrow<SyntaxFile>;
    childCount(node: NodeId): uint32;
    span(node: NodeId): Span;
    implementations(definition: NodeId): NodeId | null;
    constraintHead(constraint: NodeId): NodeId;
    kind(node: NodeId): SyntaxForm;
    isExported(node: NodeId): boolean;
    definitionEnd(position: uint32): uint32;
    readonlyField(field: NodeId): boolean;
    typeArguments(call: NodeId): NodeId | null;
    argumentCount(call: NodeId): uint32;
    containingDeclaration(position: uint32): uint32 | null;
    receiver(definition: NodeId): NodeId | null;
    parameterCount(definition: NodeId): uint32;
    result(definition: NodeId): NodeId;
    localType(node: NodeId): NodeId | null;
    arrowResult(node: NodeId): NodeId | null;
}
export class SyntaxCharge {
    private constructor(); private readonly brand: void;
    readonly syntax: Activity;
}
export class SyntaxFile {
    private constructor(); private readonly brand: void;
    readonly parsed: ParsedFile;
    root(): NodeId;
    findName(text: string): NameId | null;
}
export class SyntaxForm {
    private constructor(); private readonly brand: void;
    same(other: SyntaxForm): boolean;
}
export class TextIndex {
    private readonly brand: void; constructor(limit: uint32);
    lookup(key: string): uint32 | null;
    intern(this: mut<TextIndex>, key: string): uint32 | null;
    key(index: uint32): string;
    count(): uint32;
}
export class Token {
    private constructor(); private readonly brand: void;
    same(other: Token): boolean;
}
export class TypeId {
    constructor(ordinal: uint32); private readonly brand: void;
    index(): uint32;
}
export class TypeList {
    private readonly brand: void; constructor();
    append(this: mut<TypeList>, type: TypeId): void;
}
export class Types {
    private readonly brand: void; constructor();
    primitive(this: mut<Types>, kind: Kind): TypeId;
    declareSelf(this: mut<Types>, contract: DeclarationId): TypeId;
    selfOwner(id: TypeId): DeclarationId;
    count(): uint32;
    kind(id: TypeId): Kind;
    resultType(id: TypeId): TypeId;
    parameterType(id: TypeId, position: uint32): TypeId;
    nominalOwner(id: TypeId): DeclarationId;
    argument(id: TypeId, position: uint32): TypeId;
    resultBinding(id: owned<TypeId>): borrow<ResultBinding>;
    callable(this: mut<Types>, parameters: ParameterList, result: TypeId, binding: ResultBindingId): TypeId;
    ownedBinding(): ResultBindingId;
    parameterCount(id: TypeId): uint32;
    domain(id: TypeId): uint32;
    hasMutableInput(id: TypeId): boolean;
    parameterAccess(id: TypeId, position: uint32): PassingMode;
    library(this: mut<Types>, kind: Kind, actuals: TypeList): TypeId;
    layouts: OriginLayouts;
}
export class Uint32Vector {
    private readonly brand: void; constructor(limit: uint32);
    count(): uint32;
    at(index: uint32): uint32;
    append(this: mut<Uint32Vector>, value: uint32): void;
    clear(this: mut<Uint32Vector>): void;
    reserve(this: mut<Uint32Vector>, count: uint32): boolean;
}
export class UnitSource {
    private readonly brand: void; constructor(id: ModuleId, key: ModuleKey, logicalPath: string, diagnosticPath: string, text: SourceText, contracts: owned<List<ExternalRules> | null>);
    text(): SourceText;
    id(): ModuleId;
    key(): ModuleKey;
    logicalPath(): string;
    diagnosticPath(): string;
}
export class ValueBinding {
    private constructor(); private readonly brand: void;
    absence(): boolean;
    slot(): uint32 | null;
    local(): NodeId | null;
    constant(): DeclarationId | null;
}

export function admit(project: SourceProject, problems: mut<Problems>): AdmittedProject | null;
export function bindProject(syntax: owned<Syntax>, closure: Closure, prelude: boolean, reports: mut<Reports>): Bindings | null;
export function checkBodies(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): Bodies | null;
export function comparison(operator: NumericOperator): boolean;
export function decodeSource(bytes: InputBytes, byteLimit: uint32): Choice<SourceText, boolean>;
export function encodeLiteral(value: Literal, negative: boolean, domain: NumericDomain): NumericBits | null;
export function finish(roots: owned<Uint32Vector>, bindings: owned<Bindings>, headers: owned<Headers>, bodies: owned<Bodies>, selected: DeclarationId | null): CheckedProgram;
export function fits(start: uint32, width: uint32, length: uint32): boolean;
export function unitRejection(reports: Reports, unit: owned<UnitSource>, cursor: owned<SourceCursor>): Diagnostics;
export function newSpan(key: ModuleKey, start: uint32, end: uint32): Span;
export function parseModule(unit: owned<UnitSource>, reports: mut<Reports>): ParsedFile | null;
export function policy(operator: NumericOperator, domain: NumericDomain, checked: boolean): ArithmeticPolicy;
export function readLiteral(value: mut<Literal>, source: SourceText, span: Span): boolean;
export function resolveHeaders(bindings: Bindings, reports: mut<Reports>): Headers | null;
export function selectApplication(syntax: Syntax, file: SyntaxFile, bindings: Bindings, headers: Headers, reports: mut<Reports>): DeclarationId | null;
export function selectRoots(input: AdmittedProject, issues: mut<Problems>): Uint32Vector | null;
export function shift(operator: NumericOperator): boolean;
export function tokenName(token: Token): TokenKind;
export function typeName(kind: Kind): TypeKind;
export function useKind(bodies: Bodies, site: NodeId, context: ContextId): UseKind | null;
export function validate(authority: Authority<NodeId>, reference: Credential<NodeId>, count: uint32): Choice<uint32, ReferenceIssue>;
