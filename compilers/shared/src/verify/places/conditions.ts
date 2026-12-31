import { OperationInputs } from "../../core/bodies/inputs.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Block } from "../../core/storage/block.js";
import type { Body } from "../../core/bodies/body.js";
import { Not, Test } from "../../core/operations/compute.js";
import type { Constant, ConstantId } from "../../core/storage/constant.js";
import { Choose, Leave, Scope } from "../../core/operations/control.js";
import { Fillers, wholeSlot } from "../../core/bodies/fillers.js";
import type { Operation, OperationId } from "../../core/operations/operation.js";
import {
    ArmStep,
    FieldStep,
    type Operand,
    Place,
    type PlaceId,
    type Step,
    stepType,
    type Taken,
    TargetStep,
} from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Borrow, Move, Write } from "../../core/operations/transfer.js";
import { blocksOf, Cursor } from "../../core/bodies/walk.js";
import { chargeFlow } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { named } from "../state/arms.js";
import type { Course } from "../effects/course.js";
import { dutyFinish, dutyNothing, type Duty, type Evidence } from "../state/evidence.js";
import { outcomeOf } from "../effects/outcome.js";
import { greater, idle, lesser, loose, type StateId } from "../state/state.js";

// The place that a test has asked about, and the state of a value in the arms that are left. The rows of a list are linked, and
// lists share their ends.
export class Found implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly state: StateId;
    readonly rest: Id<Found> | null;

    constructor(place: PlaceId, state: StateId, rest: Id<Found> | null) {
        this.place = place;
        this.state = state;
        this.rest = rest;
    }
}

// What holds if a condition has one of its two answers.
export class Way implements ImplicitlyCopyable {
    // Whether control can get there.
    readonly reached: boolean;
    readonly first: Id<Found> | null;
    readonly count: uint32;

    constructor(reached: boolean, first: Id<Found> | null, count: uint32) {
        this.reached = reached;
        this.first = first;
        this.count = count;
    }
}

const open = new Way(true, null, 0);
const shut = new Way(false, null, 0);

class Ways implements ImplicitlyCopyable {
    readonly yes: Way;
    readonly no: Way;

    constructor(yes: Way, no: Way) {
        this.yes = yes;
        this.no = no;
    }

    of(taken: boolean): Way {
        return taken ? this.yes : this.no;
    }
    // Whether it says more than that there are two ways.
    tells(): boolean {
        return !this.yes.reached || !this.no.reached || this.yes.count !== 0 || this.no.count !== 0;
    }
}

function decided(answer: boolean | null): Ways {
    if (answer === null) {
        return new Ways(open, open);
    }
    return answer ? new Ways(open, shut) : new Ways(shut, open);
}

// The slot with the answer of a condition.
class Answer implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly ways: Ways;

    constructor(slot: SlotId, ways: Ways) {
        this.slot = slot;
        this.ways = ways;
    }
}

// How a block ends. The answer is null if nobody knows what its last operation has to do with a condition.
class End implements ImplicitlyCopyable {
    readonly reached: boolean;
    readonly answer: Answer | null;

    constructor(reached: boolean, answer: Answer | null) {
        this.reached = reached;
        this.answer = answer;
    }
}

const nowhere = new End(false, null);
const unknown = new End(true, null);

// Goes on after the block of a scope.
class Resumed implements ImplicitlyCopyable {
    readonly next: Cursor;
    constructor(next: Cursor) {
        this.next = next;
    }
}

// Another block of an operation, or what follows an operation with blocks that is no choice.
class Afresh implements ImplicitlyCopyable {
    readonly next: Cursor;
    constructor(next: Cursor) {
        this.next = next;
    }
}

// An arm of a choice. `other` is the arm that is still to be walked, or else `end` is how the first one has ended.
class Chosen implements ImplicitlyCopyable {
    readonly next: Cursor;
    readonly ways: Ways;
    readonly other: Block | null;
    readonly end: End;
    // How many changes there were when the arm began.
    readonly since: uint32;

    constructor(next: Cursor, ways: Ways, other: Block | null, end: End, since: uint32) {
        this.next = next;
        this.ways = ways;
        this.other = other;
        this.end = end;
        this.since = since;
    }
}

type Level = Resumed | Afresh | Chosen;

// Whether the place is what this loan refers to.
function behind(body: Body, id: PlaceId, loan: SlotId): boolean {
    const place = body.rows.places.at(id);
    const root = place.root;
    if (!is<Id<Slot>>(root) || place.steps.count !== 1 || !root.same(loan)) {
        return false;
    }
    return is<TargetStep>(body.rows.steps.at(body.rows.pool.at(place.steps, 0)));
}

// How many fields are on the way to the union in the place. Null if the place has no state. A union can be seen as fewer arms.
function depth(body: Body, id: PlaceId): uint32 | null {
    const steps = body.rows.places.at(id).steps;
    let fields: uint32 = 0;
    for (let position: uint32 = 0; position < steps.count; position += 1) {
        const step = body.rows.steps.at(body.rows.pool.at(steps, position));
        if (is<FieldStep>(step) && fields === position) {
            fields += 1;
        } else if (!is<ArmStep>(step)) {
            return null;
        }
    }
    return fields;
}

// The type that the place is stored with.
function storage(body: Body, id: PlaceId, fields: uint32): TypeId {
    const place = body.rows.places.at(id);
    const root = place.root;
    if (fields !== 0) {
        return stepType(body.rows.steps.at(body.rows.pool.at(place.steps, fields - 1)));
    }
    return is<Id<Slot>>(root) ? body.rows.slots.at(root).type : place.type;
}

function rootOf(body: Body, id: PlaceId): SlotId | null {
    const root = body.rows.places.at(id).root;
    return is<Id<Slot>>(root) ? root : null;
}

// An update to an ancestor, the tested place or a possible alias
// invalidates the test. Distinct fields in the common prefix stay apart.
export function invalidates(body: Body, basis: PlaceId, changed: PlaceId): boolean {
    const first = rootOf(body, basis);
    const second = rootOf(body, changed);
    if (first === null || second === null) {
        return true;
    }
    if (!first.same(second)) {
        return false;
    }
    const path = body.rows.places.at(basis).steps;
    const update = body.rows.places.at(changed).steps;
    for (let i: uint32 = 0; i < path.count && i < update.count; i += 1) {
        const a = body.step(body.at(path, i));
        const b = body.step(body.at(update, i));
        if (!is<FieldStep>(a) || !is<FieldStep>(b)) {
            return true;
        }
        if (a.position !== b.position) {
            return false;
        }
    }
    return true;
}

function samePlace(body: Body, one: PlaceId, two: PlaceId): boolean {
    if (one.same(two)) {
        return true;
    }
    const first = rootOf(body, one);
    const second = rootOf(body, two);
    if (first === null || second === null || !first.same(second)) {
        return false;
    }
    const count = depth(body, one);
    const other = depth(body, two);
    if (count === null || other === null || count !== other) {
        return false;
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        const left: Step = body.rows.steps.at(body.rows.pool.at(body.rows.places.at(one).steps, position));
        const right: Step = body.rows.steps.at(body.rows.pool.at(body.rows.places.at(two).steps, position));
        if (!is<FieldStep>(left) || !is<FieldStep>(right) || left.position !== right.position) {
            return false;
        }
    }
    return true;
}

// For each choice which arms control can reach, and what the condition says there about the values in unions. Typing knows the
// same. In core a condition of several parts is a tree of choices that write its answer to a slot without a name.
export class Conditions {
    private rows: Arena<Found>;
    // One more than the position in `known`, for each choice with a condition that says something.
    private places: Uint32Vector;
    private known: List<Ways>;

    constructor(body: Body) {
        this.rows = new Arena<Found>();
        this.places = zeros(body.rows.operations.count());
        this.known = createList<Ways>();
    }

    way(choice: OperationId, taken: boolean): Way {
        const position = this.places.at(choice.position);
        return position === 0 ? open : rowAt(this.known, position - 1).of(taken);
    }

    at(id: Id<Found>): Found {
        return this.rows.at(id);
    }

    note(this: mut<Conditions>, choice: OperationId, ways: Ways): void {
        if (!ways.tells()) {
            return;
        }
        appendRow(this.known, ways);
        this.places.replace(choice.position, rowCount(this.known));
    }

    with(this: mut<Conditions>, way: Way, place: PlaceId, state: StateId): Way {
        return new Way(true, this.rows.add(new Found(place, state, way.first)), way.count + 1);
    }

    // What the list says about the place. Null if it says nothing.
    about(body: Body, way: Way, place: PlaceId): StateId | null {
        let state: StateId | null = null;
        let next = way.first;
        while (next !== null) {
            const row = this.rows.at(next);
            if (samePlace(body, row.place, place)) {
                state = state === null ? row.state : lesser(state, row.state);
            }
            next = row.rest;
        }
        return state;
    }
}

// Only the facts used by the condition rule. A finished program supplies
// them from its own rows, independently of verification.
export interface ConditionFacts {
    truth(constant: ConstantId): boolean | null;
    duty(type: TypeId): Duty;
    armCount(type: TypeId): uint32;
    arm(type: TypeId, position: uint32): TypeId;
    completes(id: OperationId): boolean;
}

class Checking implements ConditionFacts {
    private readonly course: borrow<Course, course>;
    constructor(course: Course) {
        this.course = course;
    }
    truth(constant: ConstantId): boolean | null {
        return this.course.evidence.truth(constant);
    }
    duty(type: TypeId): Duty {
        return this.course.evidence.duty(type);
    }
    armCount(type: TypeId): uint32 {
        return this.course.evidence.armCount(type);
    }
    arm(type: TypeId, position: uint32): TypeId {
        return this.course.evidence.arm(type, position);
    }
    completes(id: OperationId): boolean {
        return outcomeOf(this.course, this.course.body.row(id).operation).completes;
    }
}

class Search {
    private readonly body: borrow<Body, body>;
    private readonly inputs: borrow<OperationInputs, inputs>;
    private readonly evidence: borrow<ConditionFacts, evidence>;
    private readonly fillers: borrow<Fillers, fillers>;
    private begun: IdList<Place>;
    found: Conditions;
    private at: Cursor;
    private levels: List<Level>;
    private reached: boolean;
    // Of the last operation. Every other operation forgets it.
    private answer: Answer | null;
    private loan: Borrow | null;
    // The projections that can have got another value, in this order.
    private changed: IdList<Place>;
    work: uint32;

    constructor(body: Body, evidence: ConditionFacts, inputs: OperationInputs, fillers: Fillers) {
        this.inputs = inputs;
        this.evidence = evidence;
        this.body = body;
        this.fillers = fillers;
        this.begun = new IdList<Place>();
        this.found = new Conditions(body);
        this.at = new Cursor(body.root, 0);
        this.levels = createList<Level>();
        this.reached = true;
        this.answer = null;
        this.loan = null;
        this.changed = new IdList<Place>();
        this.work = 0;
    }

    more(): boolean {
        return rowCount(this.levels) !== 0 || (this.reached && this.at.current(this.body) !== null);
    }

    step(this: mut<Search>): OperationId | null {
        const id = this.reached ? this.at.current(this.body) : null;
        if (id !== null) {
            this.at = this.at.next();
            this.work = 1;
            this.visit(id);
        } else {
            this.work = 0;
            const level = popRow(this.levels);
            this.close(level);
        }
        return id;
    }

    private visit(this: mut<Search>, id: OperationId): void {
        const row = this.body.rows.operations.at(id).operation;
        const operation: borrow<Operation> = row;
        if (is<Choose>(row)) {
            this.choose(id, row);
            return;
        }
        if (is<Scope>(row)) {
            appendRow<Level>(this.levels, new Resumed(this.at));
            this.at = new Cursor(row.body, 0);
            return;
        }
        const loan = this.loan;
        this.loan = is<Borrow>(row) && !row.access.mutable() ? row : null;
        this.changes(id, row);
        const answer = this.follow(row, loan);
        this.answer = answer;
        if (answer !== null) {
            return;
        }
        if (is<Leave>(row)) {
            this.reached = false;
            return;
        }
        const blocks = blocksOf(operation);
        let count = rowCount(blocks);
        if (count === 0) {
            this.reached = this.evidence.completes(id);
            return;
        }
        appendRow<Level>(this.levels, new Afresh(this.at));
        for (; count > 1; count -= 1) {
            appendRow<Level>(this.levels, new Afresh(new Cursor(rowAt(blocks, count - 1), 0)));
        }
        this.at = new Cursor(rowAt(blocks, 0), 0);
    }

    // Notes the slots in which the operation, or somebody who gets a loan, can put another value somewhere.
    private changes(this: mut<Search>, id: OperationId, row: Operation): void {
        this.fillers.begins(row, this.inputs.of(id), this.begun);
        if (is<Move>(row)) {
            this.begun.append(row.place);
        } else if (is<Write>(row)) {
            this.begun.append(row.place);
        }
        for (let position: uint32 = 0; position < this.begun.count(); position += 1) {
            this.changed.append(this.begun.at(position));
        }
    }

    // Null if the operation has nothing to do with a condition.
    private follow(this: mut<Search>, row: Operation, loan: Borrow | null): Answer | null {
        if (is<Test>(row)) {
            const lent = loan !== null && behind(this.body, row.place, loan.result);
            return new Answer(row.result, this.asked(row, lent && loan !== null ? loan.place : row.place));
        }
        if (is<Not>(row)) {
            const ways = this.waysOf(row.operand);
            return new Answer(row.result, new Ways(ways.no, ways.yes));
        }
        if (!is<Write>(row)) {
            return null;
        }
        const slot = wholeSlot(this.body.rows, row.place);
        return slot === null || this.body.rows.slots.at(slot).name !== null
            ? null
            : new Answer(slot, this.waysOf(row.value));
    }

    private waysOf(value: Operand | Taken): Ways {
        if (is<Id<Constant>>(value)) {
            return decided(this.evidence.truth(value));
        }
        const slot = is<Id<Place>>(value) ? wholeSlot(this.body.rows, value) : value;
        const answer = this.answer;
        return slot !== null && answer !== null && answer.slot.same(slot) ? answer.ways : decided(null);
    }

    private asked(this: mut<Search>, test: Test, place: PlaceId): Ways {
        const evidence: borrow<ConditionFacts> = this.evidence;
        const fields = depth(this.body, place);
        // Only the instance knows which arms satisfy an open predicate.
        if (fields === null || test.predicate !== null || rootOf(this.body, place) === null) {
            return decided(null);
        }
        if (evidence.duty(storage(this.body, place, fields)).same(dutyNothing)) {
            return decided(null);
        }
        return new Ways(this.left(test, place, true), this.left(test, place, false));
    }

    // Says nothing if somebody has to finish the value in one of the arms that are possible with this answer.
    private left(this: mut<Search>, test: Test, place: PlaceId, holds: boolean): Way {
        const evidence: borrow<ConditionFacts> = this.evidence;
        const count = evidence.armCount(test.view);
        let state = idle();
        for (let next: uint32 = 0; next < count; next += 1) {
            const arm = evidence.arm(test.view, next);
            if (named(this.body, test, arm) !== holds) {
                continue;
            }
            const duty = evidence.duty(arm);
            if (duty.same(dutyFinish)) {
                return open;
            }
            if (!duty.same(dutyNothing)) {
                state = loose();
            }
        }
        return count === 0 ? open : this.found.with(open, place, state);
    }

    private choose(this: mut<Search>, id: OperationId, row: Choose): void {
        const ways = this.waysOf(row.test);
        this.found.note(id, ways);
        const level = new Chosen(this.at, ways, row.no, nowhere, this.changed.count());
        this.enter(level, row.yes, ways.yes);
    }

    private enter(this: mut<Search>, level: Chosen, block: Block, way: Way): void {
        appendRow<Level>(this.levels, level);
        this.at = new Cursor(block, 0);
        this.reached = way.reached;
        this.answer = null;
        this.loan = null;
    }

    private close(this: mut<Search>, level: Level): void {
        if (is<Resumed>(level)) {
            this.at = level.next;
            return;
        }
        if (is<Afresh>(level)) {
            this.at = level.next;
            this.reached = true;
            this.answer = null;
            this.loan = null;
            return;
        }
        const other = level.other;
        const end = this.ended(level.ways.of(other !== null), level.since);
        if (other !== null) {
            const rest = new Chosen(level.next, level.ways, null, end, this.changed.count());
            this.enter(rest, other, level.ways.no);
            return;
        }
        const all = this.both(level.end, end);
        this.at = level.next;
        this.reached = all.reached;
        this.answer = all.answer;
        this.loan = null;
    }

    // How the arm that `way` leads to has ended.
    private ended(this: mut<Search>, way: Way, since: uint32): End {
        if (!this.reached) {
            return nowhere;
        }
        const answer = this.answer;
        if (answer === null) {
            return unknown;
        }
        const yes = this.after(way, answer.ways.yes, since);
        return new End(true, new Answer(answer.slot, new Ways(yes, this.after(way, answer.ways.no, since))));
    }

    // Both hold, except for the places that have changed since the first one.
    private after(this: mut<Search>, first: Way, then: Way, since: uint32): Way {
        if (!then.reached || first.count === 0) {
            return then;
        }
        const same = this.changed.count() === since;
        if (same && then.count === 0) {
            return first;
        }
        const shorter = same && then.count < first.count;
        let result = shorter ? first : then;
        let next = shorter ? then.first : first.first;
        while (next !== null) {
            const row = this.found.at(next);
            this.work += 1;
            if (same || !this.touched(row.place, since)) {
                result = this.found.with(result, row.place, row.state);
            }
            next = row.rest;
        }
        return result;
    }

    private touched(this: mut<Search>, place: PlaceId, since: uint32): boolean {
        this.work += this.changed.count() - since;
        for (let position = since; position < this.changed.count(); position += 1) {
            if (invalidates(this.body, place, this.changed.at(position))) {
                return true;
            }
        }
        return false;
    }

    private both(this: mut<Search>, one: End, two: End): End {
        if (!one.reached) {
            return two;
        }
        if (!two.reached) {
            return one;
        }
        const first = one.answer;
        const second = two.answer;
        if (first === null || second === null || !first.slot.same(second.slot)) {
            return unknown;
        }
        const yes = this.either(first.ways.yes, second.ways.yes);
        return new End(true, new Answer(first.slot, new Ways(yes, this.either(first.ways.no, second.ways.no))));
    }

    // What holds on both.
    private either(this: mut<Search>, one: Way, two: Way): Way {
        if (!one.reached) {
            return two;
        }
        if (!two.reached) {
            return one;
        }
        const shorter = one.count < two.count ? one : two;
        const longer = one.count < two.count ? two : one;
        let result = open;
        let next = shorter.first;
        while (next !== null) {
            const row = this.found.at(next);
            this.work += longer.count;
            const state = this.found.about(this.body, longer, row.place);
            if (state !== null) {
                result = this.found.with(result, row.place, greater(state, row.state));
            }
            next = row.rest;
        }
        return result;
    }
}

// Null if the work is refused. A walk that ends at the first branch asks for nothing.
export function conditionsOf(course: Course, fillers: Fillers, reports: mut<Reports>): Conditions | null {
    const checking = new Checking(course);
    let search = new Search(course.body, checking, course.inputs, fillers);
    while (!course.before() && search.more()) {
        const id = search.step();
        if (search.work === 0 || reports.spend(search.work)) {
            continue;
        }
        const evidence: borrow<Evidence> = course.evidence;
        const site = id === null ? evidence.routine() : evidence.span(course.body.rows.operations.at(id).origin);
        if (!reports.admitWork(chargeFlow, search.work, site)) {
            return null;
        }
    }
    const none = new Conditions(course.body);
    const found = move(search.found);
    search.found = move(none);
    return move(found);
}

export function checkedConditions(code: Verified, evidence: ConditionFacts): Conditions {
    const inputs = new OperationInputs(code.body.rows);
    const fillers = new Fillers(code.body);
    let search = new Search(code.body, evidence, inputs, fillers);
    while (search.more()) {
        search.step();
    }
    const none = new Conditions(code.body);
    const found = move(search.found);
    search.found = move(none);
    return move(found);
}
