import { design } from "../../design.js";
import type { MachineMethod, IndexedMethod } from "./operator.js";
import { NumericBits } from "@platform/bits";
import type { ImplicitlyCopyable } from "@platform/core";
import type { NumericMethod } from "./operator.js";
import type { Type } from "./type.js";

export class Member implements ImplicitlyCopyable {
    product: uint32 | null;
    inline: boolean;
    readonly name: string;
    readonly position: uint32 | null;
    armType: Type | null;
    payload: uint32 | null;
    index: uint32 | null;
    constructor(name: string, position: uint32 | null) {
        design();
    }
}

/** [lld] A native variable or constant and its ordered field or element selectors. */
export class Reference {
    descriptor: boolean;
    /** [lld] Read the existing typed loan from its home. Conversion to a union descriptor is an explicit operation. */
    lend: boolean;
    scalarArm: boolean;
    arm: uint32 | null;
    materialize: uint32 | null;
    constant: boolean;
    readonly slot: uint32;
    fields: Member[];
    borrowed: boolean;
    address: boolean;
    constructor(slot: uint32) {
        design();
    }

    /** [lld] A direct use of this local without a load through a projection, alias, transfer, payload extraction or representation change. */
    plainLocal(): boolean {
        design();
    }
}

export class Literal implements ImplicitlyCopyable {
    digits: string;
    readonly type: Type;
    readonly bits: NumericBits;

    constructor(type: Type, bits: NumericBits) {
        design();
    }
}

export function localLiteral(type: Type, high: uint32, value: uint32): Literal {
    design();
}

/** [lld] Index of a child in the same routine. Constants retain only literal, aggregate or constant reference operands. */
export class Child implements ImplicitlyCopyable {
    readonly index: uint32;
    constructor(index: uint32) {
        design();
    }
}

export type Operand = TextLiteral | Reference | Literal | Aggregate | Child;

/** [lld] Keep the two alternatives at their C# conditional evaluation points. */
export class Conditional {
    /** [lld] Both arms provide a place. */
    byRef: boolean;
    readonly condition: uint32;
    readonly yes: uint32;
    readonly no: uint32;
    constructor(condition: uint32, yes: uint32, no: uint32) {
        design();
    }
}

/** [lld] Await one selected native operation, with its continuation in the containing block. */
export class Await {
    readonly value: uint32;
    /** [lld] A language job needs its owner's gate. Native iteration supplies its own awaitable. */
    readonly job: boolean;
    constructor(value: uint32, job: boolean) {
        design();
    }
}

export class Binary {
    left: Operand;
    readonly operator: string;
    right: Operand;
    readonly cast: Type | null;
    /** [lld] This C# expression requires an unchecked scope, including its result cast. */
    readonly modular: boolean;
    pointerIdentity: boolean;
    floating: boolean;
    text: boolean;

    constructor(left: owned<Operand>, operator: string, right: owned<Operand>, cast: Type | null, modular: boolean) {
        design();
    }
}

export class Negated {
    value: Operand;
    constructor(value: owned<Operand>) {
        design();
    }
}

export class View implements ImplicitlyCopyable {
    readonly armIndex: uint32;
    /** [lld] Actual source home. A borrow uses the prepared managed descriptor or range. */
    readonly source: uint32;
    readonly own: boolean;
    readonly type: Type;
    readonly concrete: uint32;
    constructor(armIndex: uint32, source: uint32, own: boolean, type: Type, concrete: uint32) {
        design();
    }
}

export class Obligation implements ImplicitlyCopyable {
    readonly owner: uint32;
    readonly contract: uint32;
    readonly member: uint32;
    constructor(owner: uint32, contract: uint32, member: uint32) {
        design();
    }
}

export class Invoke {
    constructed: string;
    /** [lld] Selected owner, contract and member from the open requirement at this expression occurrence. The closed witness still supplies the concrete call. */
    requirement: Obligation | null;
    /** [lld] For a constrained static method the open receiver qualifies the call. An empty qualifier keeps ordinary instance dispatch. */
    qualifier: string;
    openArguments: uint32[];
    typeArguments: string;
    /** [lld] Use the selected external demand for adapters and Invocation.requiresExecutor for other calls. A lexical function closes over the caller. Synthetic ends and reports use their selected callee contract. */
    readonly requiresExecutor: boolean;
    /** [lld] Body number selected for the worker at this bounded submission. Null keeps the plain dispatch. */
    scopedWorker: uint32 | null;
    /** [lld] A direct call of the named local declaration has no receiver, dispatch or stored callable. */
    lexical: boolean;
    retainsTask: boolean;
    slot: uint32 | null;
    native: boolean;
    direct: boolean;
    callee: Operand | null;
    method: uint32;
    arguments: Operand[];
    /** [lld] A projected receiver keeps the copyable handle as the source of a stored field loan. */
    modes: string[];
    /** [lld] The result does not outlive its statement or its ref struct local. */
    callOnly: boolean;
    constructor(method: uint32, requiresExecutor: boolean) {
        design();
    }
}

export class DefaultValue implements ImplicitlyCopyable {
    /** [lld] Use the explicit native type when overload selection requires it. Empty in a target-typed position. */
    keyword: string;
    constructor() {
        design();
    }
}

export class Allocate implements ImplicitlyCopyable {
    readonly type: Type;
    constructor(type: Type) {
        design();
    }
}

export class MachineUnit {
    readonly method: MachineMethod;
    /** [lld] The native container. A shared definition writes it with its type parameters. */
    owner: string;
    readonly element: string;
    readonly instrument: boolean;
    booleanWord: boolean;
    pointerWord: boolean;
    release: uint32 | null;
    arguments: Operand[];

    constructor(method: MachineMethod, owner: string, element: string, instrument: boolean) {
        design();
    }
}

/** [lld] Native member access, index, conversion or call. Spelling fragments alternate with child indices. No statement or shared row is stored here. */
export class Syntax {
    /** [lld] Apply the file spelling to a projection type argument or to a static call receiver only when the file and routine are known. */
    typeArgument: string;
    /** [lld] Syntax before a named type, such as new or an opening cast. Only an unprefixed static qualifier can be captured by a local expression. */
    typePrefix: string;
    qualifier: string;
    transfer: boolean;
    readonly parts: string[];
    readonly children: uint32[];
    /** [lld] A place step has its receiver first and optionally a checked index. Other fragments cannot extend a stored path. */
    projection: boolean;
    constructor(parts: owned<string[]>, children: owned<uint32[]>) {
        design();
    }
}

/** [lld] Retain a type key until file imports are known. Member syntax and brackets follow the key. */
export function typedSyntax(prefix: string, type: string, parts: owned<string[]>, children: owned<uint32[]>): Syntax {
    design();
}

/** [lld] Keep the payload key separate from the Place method until file binding, for both loop and ordinary loans. */
export function loanPlace(receiver: uint32, keyword: string): Syntax {
    design();
}

/** [lld] Read through the selected union representation. */
export function readUnion(keyword: string, source: uint32): Syntax {
    design();
}

/** [lld] Mark a location projection at construction. Its first operand supplies the base. */
export function placeStep(parts: owned<string[]>, children: owned<uint32[]>): Syntax {
    design();
}

export class FieldAccess {
    readonly receiver: uint32;
    readonly owner: string;
    readonly field: uint32;
    /** [lld] Select the concrete cell itself for a whole loan or its installation. */
    physical: boolean;
    constructor(receiver: uint32, owner: string, field: uint32) {
        design();
    }
}

export type Expression =
    | FieldAccess
    | Syntax
    | Conditional
    | Await
    | CheckedElement
    | BoundFailure
    | TaskStart
    | AsyncReader
    | MachineUnit
    | View
    | Environment
    | TextCall
    | OptionalElement
    | CollectionCall
    | Widening
    | ArmTest
    | Allocate
    | NumericCall
    | Cast
    | DefaultValue
    | Operand
    | Binary
    | Negated
    | Invoke;

export class NumericCall {
    readonly method: NumericMethod;
    readonly type: Type;
    readonly left: Operand;
    readonly right: Operand;

    constructor(method: NumericMethod, type: Type, left: owned<Operand>, right: owned<Operand>) {
        design();
    }
}

export class Cast {
    readonly type: Type;
    readonly symbol: string;
    value: Operand;
    readonly truncating: boolean;
    /** [lld] The selected unary operation or conversion requires unchecked syntax. */
    readonly modular: boolean;
    via: string;

    constructor(type: Type, symbol: string, value: owned<Operand>, truncating: boolean, modular: boolean) {
        design();
    }
}

export class Aggregate {
    receiver: uint32 | null;
    parameter: string;
    fill: boolean;
    extent: uint32 | null;
    indices: uint32[];
    readonly type: Type;
    armIndex: uint32 | null;
    items: Operand[];
    constructor(type: Type) {
        design();
    }
}

export class ArmTest {
    readonly source: Operand;
    tags: uint32[];
    constructor(source: owned<Operand>) {
        design();
    }
}

export class Widening {
    /** [lld] A nullable source is matched by presence, without reading a tag or evaluating the operand twice. */
    nullableSource: boolean;
    readonly source: Operand;
    readonly destination: Type | null;
    tags: uint32[];
    constructor(source: owned<Operand>, destination: Type | null) {
        design();
    }
}

export class CollectionCall {
    indexed: IndexedMethod | null;
    cloneInput: string;
    view: string;
    readonly slot: uint32 | null;
    readonly owner: string;
    readonly method: string;
    arguments: Operand[];
    constructor(slot: uint32 | null, owner: string, method: string) {
        design();
    }
}

export class OptionalElement {
    tags: uint32[];
    readonly source: uint32;
    readonly index: uint32 | null;
    readonly type: Type;
    readonly armIndex: uint32;
    constructor(source: uint32, index: uint32 | null, type: Type, armIndex: uint32) {
        design();
    }
}

export class TextLiteral implements ImplicitlyCopyable {
    readonly value: string;
    constructor(value: string) {
        design();
    }
}

export class TextCall {
    formats: string[];
    arguments: Operand[];
    constructor() {
        design();
    }
}

export class Environment {
    readonly method: uint32;
    /** [lld] Prepared slot in capture order. Borrowed fields use an actual managed descriptor. */
    captures: uint32[];
    constructor(method: uint32) {
        design();
    }
}

export function fieldMember(product: uint32, index: uint32): Member {
    design();
}

/** [lld] Transfer the evaluated producer to a native asynchronous reader using this routine's flow. */
export class AsyncReader {
    readonly cursor: uint32;
    constructor(cursor: uint32) {
        design();
    }
}

/** [lld] Transfer an already evaluated job to the selected background root. An ordinary start is its task expression. */
export class TaskStart {
    readonly task: uint32;
    constructor(task: uint32) {
        design();
    }
}

/** [lld] A bounds failure at the supplied expression site, before the invalid access. */
/** [lld] A one-time ref projection over a runtime list block or slice. The node site belongs to the check. */
export class CheckedElement {
    readonly receiver: uint32;
    readonly index: uint32;
    constructor(receiver: uint32, index: uint32) {
        design();
    }
}

export class BoundFailure {}

/** [lld] Attach a runtime type to a static operation, keeping its receiver out of the syntax fragments. The first fragment begins with the member separator. */
export function runtimeCall(owner: string, parts: owned<string[]>, children: owned<uint32[]>): Syntax {
    design();
}
