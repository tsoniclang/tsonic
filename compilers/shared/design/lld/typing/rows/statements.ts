/** [lld]
 * Owns: Typed actions, branches, jumps and loop phases
 * Excludes: Core blocks
 */

import { design } from "../../design.js";
import type { Id } from "../../base/identity/id.js";
import { type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { SelectedOperation } from "../../types/builtins/open-numbers.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { ExpressionId } from "./expressions.js";
import type { LocalId } from "./locals.js";

export type StatementId = Id<TypedStatement>;

export class Sequence implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;
    readonly open: boolean;

    constructor(first: uint32, count: uint32, open: boolean) {
        design();
    }
}

export class Unpacking implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly first: uint32;
    readonly count: uint32;

    constructor(source: ExpressionId, first: uint32, count: uint32) {
        design();
    }
}

export class ListParts implements ImplicitlyCopyable {
    readonly width: uint32;
    readonly first: uint32;
    readonly count: uint32;
    readonly skips: boolean;
    readonly rest: boolean;

    constructor(width: uint32, first: uint32, count: uint32, skips: boolean, rest: boolean) {
        design();
    }
}

export class UnpackingList implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly first: uint32;
    readonly counted: boolean;
    readonly parts: ListParts;

    constructor(source: ExpressionId, first: uint32, counted: boolean, parts: ListParts) {
        design();
    }

    filled(): uint32 {
        design();
    }
}

export class Splitting implements ImplicitlyCopyable {
    readonly call: ExpressionId;
    readonly first: LocalId | null;
    readonly second: LocalId | null;
    readonly fails: boolean;

    constructor(call: ExpressionId, first: LocalId | null, second: LocalId | null, fails: boolean) {
        design();
    }
}

export class Expecting implements ImplicitlyCopyable {
    readonly limit: LocalId | TypeId;
    readonly position: uint32;
    readonly source: NodeId;

    constructor(limit: LocalId | TypeId, position: uint32, source: NodeId) {
        design();
    }
}

export class Declaration implements ImplicitlyCopyable {
    readonly local: LocalId;
    readonly initializer: ExpressionId | null;

    constructor(local: LocalId, initializer: ExpressionId | null) {
        design();
    }
}

export class Store implements ImplicitlyCopyable {
    readonly target: ExpressionId;
    readonly value: ExpressionId;
    readonly view: TypeId | null;

    constructor(target: ExpressionId, value: ExpressionId, view: TypeId | null) {
        design();
    }
}

export class Settling implements ImplicitlyCopyable {
    readonly test: ExpressionId;
    readonly when: boolean;
    readonly store: Store;

    constructor(test: ExpressionId, when: boolean, store: Store) {
        design();
    }
}

export class Update implements ImplicitlyCopyable {
    readonly target: ExpressionId;
    readonly operation: SelectedOperation;
    readonly value: ExpressionId;
    readonly fails: boolean;

    constructor(target: ExpressionId, operation: SelectedOperation, value: ExpressionId, fails: boolean) {
        design();
    }
}

export class Extend implements ImplicitlyCopyable {
    readonly target: ExpressionId;
    readonly value: ExpressionId;

    constructor(target: ExpressionId, value: ExpressionId) {
        design();
    }
}

export class Combine implements ImplicitlyCopyable {
    readonly target: ExpressionId;
    readonly call: ExpressionId;

    constructor(target: ExpressionId, call: ExpressionId) {
        design();
    }
}

export class Evaluation implements ImplicitlyCopyable {
    readonly expression: ExpressionId;

    constructor(expression: ExpressionId) {
        design();
    }
}

export class Branch implements ImplicitlyCopyable {
    readonly test: ExpressionId;
    readonly yes: StatementId;
    readonly no: StatementId | null;

    constructor(test: ExpressionId, yes: StatementId, no: StatementId | null) {
        design();
    }
}

export class Loop implements ImplicitlyCopyable {
    readonly initializer: StatementId | null;
    readonly test: ExpressionId | null;
    readonly body: StatementId;
    readonly step: StatementId | null;
    readonly late: boolean;

    constructor(
        initializer: StatementId | null,
        test: ExpressionId | null,
        body: StatementId,
        step: StatementId | null,
        late: boolean,
    ) {
        design();
    }
}

export class CursorCalls implements ImplicitlyCopyable {
    readonly iterate: ExpressionId;
    readonly next: ExpressionId;
    readonly item: TypeId;
    readonly lent: boolean;

    constructor(iterate: ExpressionId, next: ExpressionId, item: TypeId, lent: boolean) {
        design();
    }
}

export type Bound = TypeId | CursorCalls;

export function asks(bound: Bound | null): boolean {
    design();
}

export class Iteration implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly item: LocalId;
    readonly bound: Bound | null;
    readonly body: StatementId;
    readonly holds: boolean;

    constructor(source: ExpressionId, item: LocalId, bound: Bound | null, body: StatementId, holds: boolean) {
        design();
    }
}

export class Relaying implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly element: TypeId;

    constructor(source: ExpressionId, element: TypeId) {
        design();
    }
}

export class Return implements ImplicitlyCopyable {
    readonly value: ExpressionId | null;

    constructor(value: ExpressionId | null) {
        design();
    }
}

export class Break implements ImplicitlyCopyable {
    readonly loops: uint32;

    constructor(loops: uint32) {
        design();
    }
}

export class Continue implements ImplicitlyCopyable {
    readonly loops: uint32;

    constructor(loops: uint32) {
        design();
    }
}

export class Throw implements ImplicitlyCopyable {
    readonly value: ExpressionId;

    constructor(value: ExpressionId) {
        design();
    }
}

export class Yielding implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly element: TypeId;

    constructor(value: ExpressionId, element: TypeId) {
        design();
    }
}

export class Handler implements ImplicitlyCopyable {
    readonly error: LocalId | null;
    readonly body: StatementId;

    constructor(error: LocalId | null, body: StatementId) {
        design();
    }
}

export class Protect implements ImplicitlyCopyable {
    readonly body: StatementId;
    readonly handler: Handler | null;
    readonly finalizer: StatementId | null;
    readonly error: TypeId;

    constructor(body: StatementId, handler: Handler | null, finalizer: StatementId | null, error: TypeId) {
        design();
    }
}

export type Action =
    | Sequence
    | Declaration
    | Store
    | Settling
    | Update
    | Extend
    | Combine
    | Evaluation
    | Branch
    | Loop
    | Iteration
    | Return
    | Break
    | Continue
    | Throw
    | Yielding
    | Relaying
    | Protect
    | Unpacking
    | UnpackingList
    | Expecting
    | Splitting;

export function assigned(action: Store | Settling | Update | Extend | Combine): ExpressionId {
    design();
}

export function installed(action: Action): ExpressionId | null {
    design();
}

export class TypedStatement implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly action: Action;

    constructor(node: NodeId, action: Action) {
        design();
    }
}
