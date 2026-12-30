import type {
    Bindings,
    DeclarationId,
    NodeId,
    NumericBits,
    NumericDomain,
    PassingMode,
    Reports,
    ResultMode,
    Span,
    Syntax,
    TypeId,
    TypeList,
    Types,
} from "./client.mjs";
type uint32 = number;
type mut<T> = T;
type borrow<T> = T;
type origins<T, From> = T & (From extends unknown ? unknown : never);

export class HeaderId {
    private constructor();
    private readonly brand: void;
    readonly position: uint32;
}
export class Pending {
    private constructor();
    private readonly brand: void;
    readonly task: HeaderId;
    readonly position: uint32;
    site(): NodeId;
    constant(): DeclarationId | null;
    dependency(): HeaderId | null;
    withDependency(key: HeaderId): Pending;
    withConstant(id: DeclarationId): Pending;
}
export class HeaderState {
    private constructor();
    private readonly brand: void;
    pending(): Pending | null;
    finished(): DeclarationId | null;
    failure(): NodeId | null;
}
export class PrerequisiteAnswer {
    private constructor();
    private readonly brand: void;
    static constant(request: Pending, id: DeclarationId, term: TypeId): PrerequisiteAnswer;
    static dependency(request: Pending, key: HeaderId): PrerequisiteAnswer;
}
export class Header {
    private constructor();
    private readonly brand: void;
    alias(): TypeId | null;
    callable(): TypeId | null;
    constant(): TypeId | null;
    field(): TypeId | null;
    aggregate(): TypeId | null;
}
export class Headers {
    private constructor();
    private readonly brand: void;
    hasAnnotationWork(): boolean;
    constructorNamed(this: mut<Headers>, bindings: Bindings, written: NodeId, reports: mut<Reports>): TypeId | null;
    types(): borrow<Types>;
    at(id: DeclarationId): Header | null;
    typeAt(node: NodeId): TypeId | null;
    loanAccess(node: NodeId): ResultMode;
    bodyResult(id: DeclarationId): TypeId | null;
    receiverAccess(id: DeclarationId): PassingMode | null;
    dropHook(id: DeclarationId): DeclarationId | null;
    // Why the program cannot use an operation of a library, or null.
    refusal(id: DeclarationId): string | null;
    sendable(syntax: Syntax, type: TypeId, reports: mut<Reports>, site: Span): boolean;
    requiresFinish(id: DeclarationId): boolean;
    implementation(head: NodeId, required: DeclarationId): DeclarationId | null;
    boundMethod(
        this: mut<Headers>,
        bindings: Bindings,
        declaration: DeclarationId,
        required: DeclarationId,
        reports: mut<Reports>,
    ): TypeId | null;
    component(type: TypeId, field: DeclarationId): TypeId | null;
}
export class HeaderTasks {
    private constructor();
    private readonly brand: void;
    callableType(syntax: Syntax, id: DeclarationId): TypeId;
    resultType(syntax: Syntax, id: DeclarationId): TypeId;
    count(): uint32;
    types(): borrow<Types>;
    implementation(head: NodeId, requirement: DeclarationId): DeclarationId | null;
    declaredType(syntax: Syntax, id: DeclarationId): TypeId;
    resolved(syntax: Syntax, id: DeclarationId): boolean;
    editTypes(this: mut<HeaderTasks>): borrow<Types>;
    taskCount(): uint32;
    dependency(id: DeclarationId): HeaderId | null;
    state(key: HeaderId): HeaderState;
    at(id: DeclarationId): Header | null;
    complete(
        this: mut<HeaderTasks>,
        bindings: Bindings,
        key: HeaderId,
        reply: PrerequisiteAnswer,
        reports: mut<Reports>,
    ): HeaderState;
    validate(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean;
    finishDomains(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean;
    finishStorage(this: mut<HeaderTasks>, bindings: Bindings, reports: mut<Reports>): boolean;
    publish(this: mut<HeaderTasks>, reports: Reports): origins<Headers, this>;
    inferConstant(this: mut<HeaderTasks>, syntax: Syntax, id: DeclarationId, type: TypeId): void;
}
export class ShapeField {
    private constructor();
    private readonly brand: void;
    readonly position: uint32;
    readonly type: TypeId;
}
export function prepareShape(
    bindings: Bindings,
    headers: mut<Headers>,
    type: TypeId,
    site: Span,
    reports: mut<Reports>,
): boolean;
export function shapeField(bindings: Bindings, headers: Headers, type: TypeId, name: string): ShapeField | null;
export function meetsFields(bindings: Bindings, headers: Headers, type: TypeId, shape: TypeId): boolean;
export function resolveHeaders(bindings: Bindings, reports: mut<Reports>): HeaderTasks | null;
export function numericTerm(types: mut<Types>, domain: NumericDomain, bits: NumericBits): TypeId;
