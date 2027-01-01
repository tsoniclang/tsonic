import type { Id } from "../../base/identity/id.js";
import { type ImplicitlyCopyable, is, move, type owned, type uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { SelectedOperation } from "../../types/builtins/open-numbers.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { ExpressionId } from "./expressions.js";
import type { LocalId } from "./locals.js";

export type StatementId = Id<TypedStatement>;

export class Sequence implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;
    // A pattern. Its names belong to the block around it, and only the locals without a name end with it.
    readonly open: boolean;

    constructor(first: uint32, count: uint32, open: boolean) {
        this.first = first;
        this.count = count;
        this.open = open;
    }
}

// Takes a record or an object apart. The parts are locals without a name that follow each other, in the order of the layout.
export class Unpacking implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly first: uint32;
    readonly count: uint32;

    constructor(source: ExpressionId, first: uint32, count: uint32) {
        this.source = source;
        this.first = first;
        this.count = count;
    }
}

// What a pattern takes out of an array or a list. The locals without a name follow each other: the number of elements of a
// list, the elements with a name, those that are left out, and the rest.
export class ListParts implements ImplicitlyCopyable {
    // The number of positions in the pattern.
    readonly width: uint32;
    // The positions of the elements with a name, among those of the body.
    readonly first: uint32;
    readonly count: uint32;
    readonly skips: boolean;
    readonly rest: boolean;

    constructor(width: uint32, first: uint32, count: uint32, skips: boolean, rest: boolean) {
        this.width = width;
        this.first = first;
        this.count = count;
        this.skips = skips;
        this.rest = rest;
    }
}

export class UnpackingList implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly first: uint32;
    // Whether the source is a list, which says how many elements it had.
    readonly counted: boolean;
    readonly parts: ListParts;

    constructor(source: ExpressionId, first: uint32, counted: boolean, parts: ListParts) {
        this.source = source;
        this.first = first;
        this.counted = counted;
        this.parts = parts;
    }

    // How many locals it fills.
    filled(): uint32 {
        let count = this.parts.count;
        if (this.counted) {
            count += 1;
        }
        if (this.parts.skips) {
            count += 1;
        }
        if (this.parts.rest) {
            count += 1;
        }
        return count;
    }
}

// Two loans of the halves of an array, a list or a slice. The call has the source and the position. Null is a half without a name.
export class Splitting implements ImplicitlyCopyable {
    readonly call: ExpressionId;
    readonly first: LocalId | null;
    readonly second: LocalId | null;
    readonly fails: boolean;

    constructor(call: ExpressionId, first: LocalId | null, second: LocalId | null, fails: boolean) {
        this.call = call;
        this.first = first;
        this.second = second;
        this.fails = fails;
    }
}

// The value that is taken apart has an element at this position.
export class Expecting implements ImplicitlyCopyable {
    // The count of a list, which fails as an index does, or the length of an array, which each instance decides.
    readonly limit: LocalId | TypeId;
    readonly position: uint32;
    readonly source: NodeId;

    constructor(limit: LocalId | TypeId, position: uint32, source: NodeId) {
        this.limit = limit;
        this.position = position;
        this.source = source;
    }
}

export class Declaration implements ImplicitlyCopyable {
    readonly local: LocalId;
    readonly initializer: ExpressionId | null;

    readonly reserved: ExpressionId | null;

    constructor(local: LocalId, initializer: ExpressionId | null, reserved: ExpressionId | null) {
        this.reserved = reserved;
        this.local = local;
        this.initializer = initializer;
    }
}

export class Store implements ImplicitlyCopyable {
    readonly target: ExpressionId;
    readonly value: ExpressionId;
    // What is known of the type of the value that was there. Null if that is only the type of the target.
    readonly view: TypeId | null;

    constructor(target: ExpressionId, value: ExpressionId, view: TypeId | null) {
        this.target = target;
        this.value = value;
        this.view = view;
    }
}

// Writes only if the value of the place is as asked. The place is evaluated once.
export class Settling implements ImplicitlyCopyable {
    // For `??=` whether there is a value, otherwise the value itself.
    readonly test: ExpressionId;
    // The answer that leads to the write.
    readonly when: boolean;
    readonly store: Store;

    constructor(test: ExpressionId, when: boolean, store: Store) {
        this.test = test;
        this.when = when;
        this.store = store;
    }
}

export class Update implements ImplicitlyCopyable {
    readonly target: ExpressionId;
    readonly operation: SelectedOperation;
    readonly value: ExpressionId;
    readonly fails: boolean;

    constructor(target: ExpressionId, operation: SelectedOperation, value: ExpressionId, fails: boolean) {
        this.target = target;
        this.operation = operation;
        this.value = value;
        this.fails = fails;
    }
}

// `text += value`.
export class Extend implements ImplicitlyCopyable {
    readonly target: ExpressionId;
    readonly value: ExpressionId;

    constructor(target: ExpressionId, value: ExpressionId) {
        this.target = target;
        this.value = value;
    }
}

// Installs the result of a declared operator. The target is the first input of the call.
export class Combine implements ImplicitlyCopyable {
    readonly target: ExpressionId;
    readonly call: ExpressionId;

    constructor(target: ExpressionId, call: ExpressionId) {
        this.target = target;
        this.call = call;
    }
}

export class Evaluation implements ImplicitlyCopyable {
    readonly expression: ExpressionId;

    constructor(expression: ExpressionId) {
        this.expression = expression;
    }
}

export class Branch implements ImplicitlyCopyable {
    readonly test: ExpressionId;
    readonly yes: StatementId;
    readonly no: StatementId | null;

    constructor(test: ExpressionId, yes: StatementId, no: StatementId | null) {
        this.test = test;
        this.yes = yes;
        this.no = no;
    }
}

export class CaseKey implements ImplicitlyCopyable {
    readonly subject: ExpressionId;
    readonly test: ExpressionId;

    constructor(subject: ExpressionId, test: ExpressionId) {
        this.subject = subject;
        this.test = test;
    }
}

export class CaseArm {
    readonly node: NodeId;
    readonly keys: List<CaseKey>;
    readonly otherwise: boolean;
    readonly body: StatementId;

    constructor(node: NodeId, keys: owned<List<CaseKey>>, otherwise: boolean, body: StatementId) {
        this.node = node;
        this.keys = move(keys);
        this.otherwise = otherwise;
        this.body = body;
    }
}

export class SwitchChoice implements ImplicitlyCopyable {
    readonly subject: ExpressionId;
    readonly arms: Id<List<CaseArm>>;

    constructor(subject: ExpressionId, arms: Id<List<CaseArm>>) {
        this.subject = subject;
        this.arms = arms;
    }
}

export class LoopBody implements ImplicitlyCopyable {
    readonly statement: StatementId;
    readonly label: string | null;

    constructor(statement: StatementId, label: owned<string | null>) {
        this.statement = statement;
        this.label = label;
    }
}

export class Loop implements ImplicitlyCopyable {
    readonly label: string | null;
    readonly initializer: StatementId | null;
    readonly test: ExpressionId | null;
    readonly body: StatementId;
    readonly step: StatementId | null;
    // The test comes behind the body.
    readonly late: boolean;

    constructor(
        initializer: StatementId | null,
        test: ExpressionId | null,
        body: LoopBody,
        step: StatementId | null,
        late: boolean,
    ) {
        this.label = body.label;
        this.late = late;
        this.initializer = initializer;
        this.test = test;
        this.body = body.statement;
        this.step = step;
    }
}

// The cursor is the result of the first call. The second call advances that receiver each round.
export class CursorCalls implements ImplicitlyCopyable {
    readonly iterate: ExpressionId;
    readonly next: ExpressionId;
    readonly item: TypeId;
    readonly lent: boolean;

    constructor(iterate: ExpressionId, next: ExpressionId, item: TypeId, lent: boolean) {
        this.iterate = iterate;
        this.next = next;
        this.item = item;
        this.lent = lent;
    }
}

// A built-in walk carries its extent or source type. An owned sequence uses its own close protocol.
export type Bound = TypeId | CursorCalls;

export function asks(bound: Bound | null): boolean {
    return bound === null || is<CursorCalls>(bound);
}

export class Iteration implements ImplicitlyCopyable {
    readonly label: string | null;
    readonly source: ExpressionId;
    readonly item: LocalId;
    readonly bound: Bound | null;
    readonly body: StatementId;
    // The loop owns something whose release can fail.
    readonly holds: boolean;

    constructor(source: ExpressionId, item: LocalId, bound: Bound | null, body: LoopBody, holds: boolean) {
        this.label = body.label;
        this.source = source;
        this.item = item;
        this.bound = bound;
        this.body = body.statement;
        this.holds = holds;
    }
}

// `yield* source`.
export class Relaying implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly element: TypeId;
    readonly copy: boolean;

    constructor(source: ExpressionId, element: TypeId, copy: boolean) {
        this.source = source;
        this.element = element;
        this.copy = copy;
    }
}

export class Return implements ImplicitlyCopyable {
    readonly value: ExpressionId | null;

    constructor(value: ExpressionId | null) {
        this.value = value;
    }
}

export class Break implements ImplicitlyCopyable {
    // The number of loops that it passes.
    readonly loops: uint32;

    constructor(loops: uint32) {
        this.loops = loops;
    }
}

export class Continue implements ImplicitlyCopyable {
    // The number of loops that it passes.
    readonly loops: uint32;

    constructor(loops: uint32) {
        this.loops = loops;
    }
}

export class Throw implements ImplicitlyCopyable {
    readonly value: ExpressionId;

    constructor(value: ExpressionId) {
        this.value = value;
    }
}

export class Yielding implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly element: TypeId;

    constructor(value: ExpressionId, element: TypeId) {
        this.value = value;
        this.element = element;
    }
}

export class Handler implements ImplicitlyCopyable {
    // Null for `catch { … }`.
    readonly error: LocalId | null;
    readonly body: StatementId;

    constructor(error: LocalId | null, body: StatementId) {
        this.error = error;
        this.body = body;
    }
}

export class Protect implements ImplicitlyCopyable {
    readonly body: StatementId;
    readonly handler: Handler | null;
    readonly finalizer: StatementId | null;
    readonly error: TypeId;

    constructor(body: StatementId, handler: Handler | null, finalizer: StatementId | null, error: TypeId) {
        this.body = body;
        this.handler = handler;
        this.finalizer = finalizer;
        this.error = error;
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
    | SwitchChoice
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

// The selected place of a write, including the single selection of a compound write.
export function assigned(action: Store | Settling | Update | Extend | Combine): ExpressionId {
    if (is<Store>(action)) {
        return action.target;
    }
    if (is<Settling>(action)) {
        return action.store.target;
    }
    if (is<Update>(action)) {
        return action.target;
    }
    if (is<Extend>(action)) {
        return action.target;
    }
    return action.target;
}

// The value that a simple statement evaluates last, or null for one that contains statements or leaves its scope.
export function installed(action: Action): ExpressionId | null {
    if (is<Declaration>(action)) {
        return action.initializer;
    }
    if (is<Store>(action)) {
        return action.value;
    }
    if (is<Settling>(action)) {
        return action.store.value;
    }
    if (is<Update>(action)) {
        return action.value;
    }
    if (is<Extend>(action)) {
        return action.value;
    }
    if (is<Yielding>(action)) {
        return action.value;
    }
    if (is<Combine>(action)) {
        return action.call;
    }
    if (is<Evaluation>(action)) {
        return action.expression;
    }
    if (is<Unpacking>(action)) {
        return action.source;
    }
    if (is<UnpackingList>(action)) {
        return action.source;
    }
    if (is<Splitting>(action)) {
        return action.call;
    }
    return is<Relaying>(action) ? action.source : null;
}

export class TypedStatement implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly action: Action;

    constructor(node: NodeId, action: owned<Action>) {
        this.node = node;
        this.action = move(action);
    }
}
