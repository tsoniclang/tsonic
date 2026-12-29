/** [lld]
 * Owns: Named statement children before and after selection, in evaluation order
 * Excludes: Selecting the use U or the suspension answer W
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, origins, owned, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { NumericOperation } from "../../types/domains/operators.js";
import type { PassingMode } from "../../types/rows/type-rows.js";
import type { BindingRef, Point, ScopeRef, StatementRef } from "./structure.js";

export class Sequence {
    readonly scope: ScopeRef;
    readonly children: List<StatementRef>;
    readonly enter: Point;
    readonly fallthrough: Point;

    constructor(scope: ScopeRef, children: owned<List<StatementRef>>, enter: Point, fallthrough: Point) {
        design();
    }
}

export class Evaluate<U> {
    readonly value: origins<U, value>;

    constructor(value: owned<U>) {
        design();
    }
}

export class Declare<U> {
    readonly binding: BindingRef;
    readonly initial: origins<U | null, initial>;
    readonly complete: Point;

    constructor(binding: BindingRef, initial: owned<U | null>, complete: Point) {
        design();
    }
}

export class Part<U> {
    readonly field: uint32 | null;
    readonly selector: origins<U | null, selector>;
    readonly binding: BindingRef | null;
    readonly rest: boolean;
    readonly acquire: Point;

    constructor(
        field: uint32 | null,
        selector: owned<U | null>,
        binding: BindingRef | null,
        rest: boolean,
        acquire: Point,
    ) {
        design();
    }
}

export class Destructure<U> {
    readonly source: origins<U, source>;
    readonly parts: List<Part<U>>;
    readonly complete: Point;

    constructor(source: owned<U>, parts: owned<List<Part<U>>>, complete: Point) {
        design();
    }
}

export class Store<U> {
    readonly place: origins<U, place>;
    readonly value: origins<U, value>;
    readonly replace: Point;
    readonly install: Point;

    constructor(place: owned<U>, value: owned<U>, replace: Point, install: Point) {
        design();
    }
}

export class Update<U> {
    readonly place: origins<U, place>;
    readonly old: Point;
    readonly right: origins<U, right>;
    readonly operation: NumericOperation;
    readonly compute: Point;
    readonly replace: Point;
    readonly install: Point;

    constructor(
        place: owned<U>,
        old: Point,
        right: owned<U>,
        operation: NumericOperation,
        compute: Point,
        replace: Point,
        install: Point,
    ) {
        design();
    }
}

export class Split<U> {
    readonly source: origins<U, source>;
    readonly at: origins<U, at>;
    readonly left: BindingRef;
    readonly right: BindingRef;
    readonly mode: PassingMode;
    readonly begin: Point;
    readonly end: Point;

    constructor(
        source: owned<U>,
        at: owned<U>,
        left: BindingRef,
        right: BindingRef,
        mode: PassingMode,
        begin: Point,
        end: Point,
    ) {
        design();
    }
}

export class Branch<U> {
    readonly test: origins<U, test>;
    readonly yes: StatementRef;
    readonly no: StatementRef | null;

    constructor(test: owned<U>, yes: StatementRef, no: StatementRef | null) {
        design();
    }
}

export class Arm<U> {
    readonly keys: List<U>;
    readonly guard: origins<U | null, guard>;
    readonly body: StatementRef;

    constructor(keys: owned<List<U>>, guard: owned<U | null>, body: StatementRef) {
        design();
    }
}

export class Choose<U> {
    readonly subject: origins<U, subject>;
    readonly arms: List<Arm<U>>;
    readonly miss: StatementRef | null;

    constructor(subject: owned<U>, arms: owned<List<Arm<U>>>, miss: StatementRef | null) {
        design();
    }
}

export class Loop<U> {
    readonly initial: StatementRef | null;
    readonly test: origins<U | null, test>;
    readonly testAfterBody: boolean;
    readonly body: StatementRef;
    readonly step: StatementRef | null;
    readonly onContinue: Point;
    readonly onBreak: Point;

    constructor(
        initial: StatementRef | null,
        test: owned<U | null>,
        testAfterBody: boolean,
        body: StatementRef,
        step: StatementRef | null,
        onContinue: Point,
        onBreak: Point,
    ) {
        design();
    }
}

export class Elements implements ImplicitlyCopyable {
    readonly index: BindingRef | null;

    constructor(index: BindingRef | null) {
        design();
    }
}

export class Scalars implements ImplicitlyCopyable {}

export class Cursor<U> {
    readonly advance: origins<U, advance>;

    constructor(advance: owned<U>) {
        design();
    }
}

export class Producer implements ImplicitlyCopyable {}

export type Protocol<U> = Elements | Scalars | Cursor<U> | Producer;

export class Traversal<U, W> {
    readonly source: origins<U, source>;
    readonly protocol: origins<Protocol<U>, protocol>;
    readonly request: Point;
    readonly waiting: origins<W | null, waiting>;
    readonly item: BindingRef;
    readonly deliver: Point;
    readonly body: StatementRef;
    readonly onContinue: Point;
    readonly onBreak: Point;
    readonly exhausted: Point;
    readonly close: origins<U | null, close>;

    constructor(
        source: owned<U>,
        protocol: owned<Protocol<U>>,
        request: Point,
        waiting: owned<W | null>,
        item: BindingRef,
        deliver: Point,
        body: StatementRef,
        onContinue: Point,
        onBreak: Point,
        exhausted: Point,
        close: owned<U | null>,
    ) {
        design();
    }
}

export class Handler implements ImplicitlyCopyable {
    readonly error: BindingRef | null;
    readonly body: StatementRef;

    constructor(error: BindingRef | null, body: StatementRef) {
        design();
    }
}

export class Protected implements ImplicitlyCopyable {
    readonly body: StatementRef;
    readonly handler: Handler | null;
    readonly finalizer: StatementRef | null;
    readonly after: Point;

    constructor(body: StatementRef, handler: Handler | null, finalizer: StatementRef | null, after: Point) {
        design();
    }
}

export class ReturnValue<U> {
    readonly value: origins<U | null, value>;

    constructor(value: owned<U | null>) {
        design();
    }
}

export class ThrowValue<U> {
    readonly error: origins<U, error>;

    constructor(error: owned<U>) {
        design();
    }
}

export class BreakLoop implements ImplicitlyCopyable {
    readonly loop: StatementRef;

    constructor(loop: StatementRef) {
        design();
    }
}

export class ContinueLoop implements ImplicitlyCopyable {
    readonly loop: StatementRef;

    constructor(loop: StatementRef) {
        design();
    }
}

export class CloseBody implements ImplicitlyCopyable {}

export class Offer<U, W> {
    readonly value: origins<U, value>;
    readonly delegated: boolean;
    readonly transfer: Point;
    readonly waiting: origins<W, waiting>;

    constructor(value: owned<U>, delegated: boolean, transfer: Point, waiting: owned<W>) {
        design();
    }
}

export type StatementKind<U, W> =
    | Sequence
    | Evaluate<U>
    | Declare<U>
    | Destructure<U>
    | Store<U>
    | Update<U>
    | Split<U>
    | Branch<U>
    | Choose<U>
    | Loop<U>
    | Traversal<U, W>
    | Protected
    | ReturnValue<U>
    | ThrowValue<U>
    | BreakLoop
    | ContinueLoop
    | CloseBody
    | Offer<U, W>;
