import { move } from "../../platform/core.js";
import type { ImplicitlyCopyable, origins, owned, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { NumericOperation } from "../../types/domains/operators.js";
import type { PassingMode } from "../../types/rows/type-rows.js";
import type { ConstantId } from "../storage/constant.js";
import type { BindingRef, Point, ScopeRef, StatementRef } from "./structure.js";

export class Sequence {
    readonly scope: ScopeRef;
    readonly children: List<StatementRef>;
    readonly enter: Point;
    readonly fallthrough: Point;

    constructor(scope: ScopeRef, children: owned<List<StatementRef>>, enter: Point, fallthrough: Point) {
        this.scope = scope;
        this.children = move(children);
        this.enter = enter;
        this.fallthrough = fallthrough;
    }
}

export class Evaluate<U> {
    readonly value: origins<U, value>;

    constructor(value: owned<U>) {
        this.value = move(value);
    }
}

export class Declare<U> {
    readonly binding: BindingRef;
    readonly initial: origins<U | null, initial>;
    readonly complete: Point;

    constructor(binding: BindingRef, initial: owned<U | null>, complete: Point) {
        this.binding = binding;
        this.initial = move(initial);
        this.complete = complete;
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
        this.field = field;
        this.selector = move(selector);
        this.binding = binding;
        this.rest = rest;
        this.acquire = acquire;
    }
}

export class Destructure<U> {
    readonly source: origins<U, source>;
    readonly parts: origins<List<Part<U>>, parts>;
    readonly complete: Point;

    readonly count: BindingRef | null;
    readonly skipped: BindingRef | null;

    constructor(
        source: owned<U>,
        parts: owned<List<Part<U>>>,
        complete: Point,
        count: BindingRef | null,
        skipped: BindingRef | null,
    ) {
        this.count = count;
        this.skipped = skipped;
        this.source = move(source);
        this.parts = move(parts);
        this.complete = complete;
    }
}

export class PatternDelivery implements ImplicitlyCopyable {
    readonly staged: BindingRef;
    readonly binding: BindingRef;
    readonly acquire: Point;

    constructor(staged: BindingRef, binding: BindingRef, acquire: Point) {
        this.staged = staged;
        this.binding = binding;
        this.acquire = acquire;
    }
}

export class PatternCheck<U> {
    readonly limit: origins<U, limit>;
    readonly index: uint32;
    readonly check: Point;

    readonly delivery: PatternDelivery | null;

    constructor(limit: owned<U>, index: uint32, check: Point, delivery: PatternDelivery | null) {
        this.delivery = delivery;
        this.limit = move(limit);
        this.index = index;
        this.check = check;
    }
}

export class StoreCondition implements ImplicitlyCopyable {
    readonly old: Point;
    readonly presence: boolean;
    readonly decision: Point;
    readonly when: boolean;

    constructor(old: Point, presence: boolean, decision: Point, when: boolean) {
        this.old = old;
        this.presence = presence;
        this.decision = decision;
        this.when = when;
    }
}

export class StoreOperand implements ImplicitlyCopyable {
    readonly old: Point;
    readonly saved: BindingRef;

    constructor(old: Point, saved: BindingRef) {
        this.old = old;
        this.saved = saved;
    }
}

export class StorePoints implements ImplicitlyCopyable {
    readonly replace: Point;
    readonly install: Point;

    constructor(replace: Point, install: Point) {
        this.replace = replace;
        this.install = install;
    }
}

export class Store<U> {
    readonly place: origins<U, place>;
    readonly value: origins<U, value>;
    readonly replace: Point;
    readonly install: Point;

    readonly condition: StoreCondition | null;
    readonly previous: StoreOperand | null;

    constructor(
        place: owned<U>,
        value: owned<U>,
        points: StorePoints,
        condition: StoreCondition | null,
        previous: StoreOperand | null,
    ) {
        this.condition = condition;
        this.previous = previous;
        this.place = move(place);
        this.value = move(value);
        this.replace = points.replace;
        this.install = points.install;
    }
}

export class UpdatePoints implements ImplicitlyCopyable {
    readonly compute: Point;
    readonly replace: Point;
    readonly install: Point;

    readonly saved: BindingRef | null;

    constructor(compute: Point, replace: Point, install: Point, saved: BindingRef | null) {
        this.saved = saved;
        this.compute = compute;
        this.replace = replace;
        this.install = install;
    }
}

export class Update<U> {
    readonly place: origins<U, place>;
    readonly old: Point;
    readonly saved: BindingRef | null;
    readonly right: origins<U, right>;
    readonly operation: NumericOperation;
    readonly compute: Point;
    readonly replace: Point;
    readonly install: Point;

    constructor(place: owned<U>, old: Point, right: owned<U>, operation: NumericOperation, points: UpdatePoints) {
        this.place = move(place);
        this.old = old;
        this.right = move(right);
        this.operation = operation;
        this.saved = points.saved;
        this.compute = points.compute;
        this.replace = points.replace;
        this.install = points.install;
    }
}

export class SplitBindings implements ImplicitlyCopyable {
    readonly left: BindingRef;
    readonly right: BindingRef;
    readonly mode: PassingMode;

    constructor(left: BindingRef, right: BindingRef, mode: PassingMode) {
        this.left = left;
        this.right = right;
        this.mode = mode;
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

    constructor(source: owned<U>, at: owned<U>, bindings: SplitBindings, begin: Point, end: Point) {
        this.source = move(source);
        this.at = move(at);
        this.left = bindings.left;
        this.right = bindings.right;
        this.mode = bindings.mode;
        this.begin = begin;
        this.end = end;
    }
}

export class Branch<U> {
    readonly test: origins<U, test>;
    readonly yes: StatementRef;
    readonly no: StatementRef | null;

    constructor(test: owned<U>, yes: StatementRef, no: StatementRef | null) {
        this.test = move(test);
        this.yes = yes;
        this.no = no;
    }
}

export class ArmRoute implements ImplicitlyCopyable {
    readonly decision: Point | null;
    readonly body: StatementRef;

    constructor(decision: Point | null, body: StatementRef) {
        this.decision = decision;
        this.body = body;
    }
}

export class Arm<U> {
    readonly keys: origins<List<U>, keys>;
    readonly constants: List<ConstantId> | null;
    readonly labelPoints: List<Point> | null;
    readonly decision: Point | null;
    readonly guard: origins<U | null, guard>;
    readonly body: StatementRef;

    constructor(
        keys: owned<List<U>>,
        guard: owned<U | null>,
        route: ArmRoute,
        constants: owned<List<ConstantId> | null>,
        labelPoints: owned<List<Point> | null>,
    ) {
        this.keys = move(keys);
        this.constants = move(constants);
        this.labelPoints = move(labelPoints);
        this.decision = route.decision;
        this.guard = move(guard);
        this.body = route.body;
    }
}

export class Choose<U> {
    readonly subject: origins<U, subject>;
    readonly arms: origins<List<Arm<U>>, arms>;
    readonly miss: StatementRef | null;

    constructor(subject: owned<U>, arms: owned<List<Arm<U>>>, miss: StatementRef | null) {
        this.subject = move(subject);
        this.arms = move(arms);
        this.miss = miss;
    }
}

export class LoopControl implements ImplicitlyCopyable {
    readonly label: string | null;
    readonly body: StatementRef;
    readonly onContinue: Point;
    readonly onBreak: Point;

    constructor(body: StatementRef, onContinue: Point, onBreak: Point, label: owned<string | null>) {
        this.label = label;
        this.body = body;
        this.onContinue = onContinue;
        this.onBreak = onBreak;
    }
}

export class LoopTest implements ImplicitlyCopyable {
    readonly testAfterBody: boolean;
    readonly exhausted: Point | null;

    constructor(testAfterBody: boolean, exhausted: Point | null) {
        this.testAfterBody = testAfterBody;
        this.exhausted = exhausted;
    }
}

export class Loop<U> {
    readonly label: string | null;
    readonly initial: StatementRef | null;
    readonly test: origins<U | null, test>;
    readonly exhausted: Point | null;
    readonly testAfterBody: boolean;
    readonly body: StatementRef;
    readonly step: StatementRef | null;
    readonly onContinue: Point;
    readonly onBreak: Point;

    constructor(
        initial: StatementRef | null,
        test: owned<U | null>,
        controlTest: LoopTest,
        control: LoopControl,
        step: StatementRef | null,
    ) {
        this.label = control.label;
        this.initial = initial;
        this.test = move(test);
        this.exhausted = controlTest.exhausted;
        this.testAfterBody = controlTest.testAfterBody;
        this.body = control.body;
        this.step = step;
        this.onContinue = control.onContinue;
        this.onBreak = control.onBreak;
    }
}

export class Elements implements ImplicitlyCopyable {
    readonly index: BindingRef | null;

    constructor(index: BindingRef | null) {
        this.index = index;
    }
}

export class Scalars implements ImplicitlyCopyable {
    readonly index: BindingRef | null;

    constructor(index: BindingRef | null) {
        this.index = index;
    }
}

export class Cursor<U> {
    readonly advance: origins<U, advance>;

    constructor(advance: owned<U>) {
        this.advance = move(advance);
    }
}

export class Producer implements ImplicitlyCopyable {}

export type Protocol<U> = Elements | Scalars | Cursor<U> | Producer;

export class TraversalBounds<D extends ImplicitlyCopyable> implements ImplicitlyCopyable {
    readonly request: Point;
    readonly item: BindingRef;
    readonly deliver: origins<D, deliver>;
    readonly exhausted: Point;
    readonly control: LoopControl;

    constructor(request: Point, item: BindingRef, deliver: D, exhausted: Point, control: LoopControl) {
        this.request = request;
        this.item = item;
        this.deliver = deliver;
        this.exhausted = exhausted;
        this.control = control;
    }
}

export class Traversal<U, W, D extends ImplicitlyCopyable> {
    readonly label: string | null;
    readonly source: origins<U, source>;
    readonly protocol: origins<Protocol<U>, protocol>;
    readonly request: Point;
    readonly waiting: origins<W | null, waiting>;
    readonly item: BindingRef;
    readonly deliver: origins<D, bounds>;
    readonly body: StatementRef;
    readonly onContinue: Point;
    readonly onBreak: Point;
    readonly exhausted: Point;
    readonly close: origins<U | null, close>;

    constructor(
        source: owned<U>,
        protocol: owned<Protocol<U>>,
        waiting: owned<W | null>,
        bounds: TraversalBounds<D>,
        close: owned<U | null>,
    ) {
        this.label = bounds.control.label;
        this.source = move(source);
        this.protocol = move(protocol);
        this.request = bounds.request;
        this.waiting = move(waiting);
        this.item = bounds.item;
        this.deliver = bounds.deliver;
        this.body = bounds.control.body;
        this.onContinue = bounds.control.onContinue;
        this.onBreak = bounds.control.onBreak;
        this.exhausted = bounds.exhausted;
        this.close = move(close);
    }
}

export class Handler implements ImplicitlyCopyable {
    readonly error: BindingRef | null;
    readonly body: StatementRef;

    constructor(error: BindingRef | null, body: StatementRef) {
        this.error = error;
        this.body = body;
    }
}

export class ProtectedOffers implements ImplicitlyCopyable {
    readonly body: boolean;
    readonly handler: boolean;

    constructor(body: boolean, handler: boolean) {
        this.body = body;
        this.handler = handler;
    }
}

export class ProtectedParts implements ImplicitlyCopyable {
    readonly body: StatementRef;
    readonly handler: Handler | null;
    readonly finalizer: StatementRef | null;
    readonly pending: BindingRef | null;

    constructor(
        body: StatementRef,
        handler: Handler | null,
        finalizer: StatementRef | null,
        pending: BindingRef | null,
    ) {
        this.body = body;
        this.handler = handler;
        this.finalizer = finalizer;
        this.pending = pending;
    }
}

export class Protected implements ImplicitlyCopyable {
    readonly body: StatementRef;
    readonly handler: Handler | null;
    readonly finalizer: StatementRef | null;
    readonly pending: BindingRef | null;
    readonly offers: ProtectedOffers;
    readonly after: Point;

    constructor(parts: ProtectedParts, offers: ProtectedOffers, after: Point) {
        this.body = parts.body;
        this.handler = parts.handler;
        this.finalizer = parts.finalizer;
        this.pending = parts.pending;
        this.offers = offers;
        this.after = after;
    }
}

export class ReturnValue<U> {
    readonly value: origins<U | null, value>;
    readonly leave: Point;
    readonly install: Point | null;

    constructor(value: owned<U | null>, leave: Point, install: Point | null) {
        this.value = move(value);
        this.leave = leave;
        this.install = install;
    }
}

export class ThrowValue<U> {
    readonly error: origins<U, error>;
    readonly leave: Point;

    constructor(error: owned<U>, leave: Point) {
        this.error = move(error);
        this.leave = leave;
    }
}

export class BreakLoop implements ImplicitlyCopyable {
    readonly loop: StatementRef;
    readonly leave: Point;

    constructor(loop: StatementRef, leave: Point) {
        this.loop = loop;
        this.leave = leave;
    }
}

export class ContinueLoop implements ImplicitlyCopyable {
    readonly loop: StatementRef;
    readonly leave: Point;

    constructor(loop: StatementRef, leave: Point) {
        this.loop = loop;
        this.leave = leave;
    }
}

export class CloseBody implements ImplicitlyCopyable {
    readonly leave: Point;

    constructor(leave: Point) {
        this.leave = leave;
    }
}

export class Offer<U, W> {
    readonly value: origins<U, value>;
    readonly transfer: Point;
    readonly waiting: origins<W, waiting>;

    constructor(value: owned<U>, transfer: Point, waiting: owned<W>) {
        this.value = move(value);
        this.transfer = transfer;
        this.waiting = move(waiting);
    }
}

export type StatementKind<U, W, D extends ImplicitlyCopyable> =
    | Sequence
    | Evaluate<U>
    | Declare<U>
    | Destructure<U>
    | PatternCheck<U>
    | Store<U>
    | Update<U>
    | Split<U>
    | Branch<U>
    | Choose<U>
    | Loop<U>
    | Traversal<U, W, D>
    | Protected
    | ReturnValue<U>
    | ThrowValue<U>
    | BreakLoop
    | ContinueLoop
    | CloseBody
    | Offer<U, W>;
