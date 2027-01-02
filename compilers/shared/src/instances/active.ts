import type { PairIndex } from "../base/identity/pair-index.js";
import { Call } from "../core/operations/call.js";
import type { Arena } from "../base/identity/arena.js";
import { Table } from "../base/identity/table.js";
import { Id } from "../base/identity/id.js";
import { Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import type { Block } from "../core/storage/block.js";
import type { Body, BodyRows } from "../core/bodies/body.js";
import { Widen } from "../core/operations/build.js";
import { Arithmetic, Compare, Convert, Not, Test, Unary } from "../core/operations/compute.js";
import { type Constant, ScalarConstant, StaticConstant } from "../core/storage/constant.js";
import {
    BreakExit,
    Choose,
    ContinueExit,
    type Exit,
    type Handler,
    Leave,
    Loop,
    Protect,
    ReturnExit,
    Scope,
} from "../core/operations/control.js";
import { wholeSlot } from "../core/bodies/fillers.js";
import { Inputs, partSlots, resultOf, returnedTo } from "../core/bodies/inputs.js";
import type { LoopId } from "../core/storage/marks.js";
import type { Operation, OperationId, OperationRow } from "../core/operations/operation.js";
import { Parts } from "../core/operations/parts.js";
import { type Operand, type PlaceId } from "../core/storage/place.js";
import { constantSlot, isTemporary, Slot, type SlotId, SlotUse } from "../core/storage/slot.js";
import { Copy, Move, Write } from "../core/operations/transfer.js";
import { blocksOf, suspends } from "../core/bodies/walk.js";
import type { Ways } from "../core/bodies/ways.js";
import type { Reports } from "../diagnostics/reports.js";
import { Fork, Paths } from "../flow/paths.js";
import type { Region, RegionId } from "../flow/regions.js";
import {
    gather,
    type Route,
    routeBreak,
    routeClosed,
    routeContinue,
    routeError,
    routeReturn,
    Routes,
} from "../flow/routes.js";
import {
    type borrow,
    Error,
    is,
    type ImplicitlyCopyable,
    move,
    type mut,
    type origins,
    type owned,
    type uint32,
} from "../platform/core.js";
import { appendRow, createList, editRow, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import { Calculation, IntegerOverflow } from "../types/domains/arithmetic.js";
import { NumericOperation, PlainSubject, platformPower } from "../types/domains/operators.js";
import { Scalar, truth } from "../types/domains/value.js";
import type { TypeId, TypeRow } from "../types/rows/type-rows.js";
import { Answer, type Answers, Branch, type States } from "./answers.js";
import { Kept } from "./retention/kept.js";
import { Members, Union } from "./members.js";
import { type Question, surelyFalse, surelyTrue, truthOf, undecided, unwritten } from "./question.js";

class Round {
    readonly mark: LoopId;
    readonly list: uint32;
    header: States;

    constructor(mark: LoopId, list: uint32, header: owned<States>) {
        this.mark = mark;
        this.list = list;
        this.header = move(header);
    }
}

// A block that the walk is in. The side of a decided choice has no owner and writes to the list of the block around it.
class Level implements ImplicitlyCopyable {
    readonly block: Block;
    readonly list: uint32;
    readonly owner: OperationId | null;
    readonly part: uint32;

    constructor(block: Block, list: uint32, owner: OperationId | null, part: uint32) {
        this.block = block;
        this.list = list;
        this.owner = owner;
        this.part = part;
    }
}

// An open scope, with its place among the routes and one more than the first operation at which leaving it can end with an error.
class Holder implements ImplicitlyCopyable {
    readonly frame: uint32;
    readonly exit: uint32;

    constructor(frame: uint32, exit: uint32) {
        this.frame = frame;
        this.exit = exit;
    }
}

// Follows the blocks of a verified body in the order in which they run. `ways` says how control can leave
// each operation for some type, and the walk decides which of these ways the closed types take.
class Walk<Q extends Question> {
    private readonly rows: borrow<BodyRows, rows>;
    private readonly ways: borrow<Ways, ways>;
    private readonly constants: borrow<Arena<Constant>, constants>;
    private question: mut<Q, question>;
    private reports: mut<Reports, reports>;
    private readonly asks: boolean;
    private readonly decisions: borrow<PairIndex | null, decisions>;
    private kept: Kept;
    // What each slot can hold, if it is a truth value without a name.
    private values: Table<Slot, Scalar | null>;
    private truths: Uint32Vector;
    private members: origins<Members, rows | constants>;
    private routes: Routes<Region, TypeRow>;
    private latest: List<Answer>;
    private branches: List<Branch>;
    private rounds: List<Round>;
    // Where the end of each open sequence has started in the trail.
    private marks: Uint32Vector;
    // The members of the value that the current operation passes on.
    private carried: TypeId | null;
    private levels: List<Level>;
    private holders: List<Holder>;
    // The operation behind which each level goes on.
    private positions: Uint32Vector;

    constructor(
        rows: BodyRows,
        ways: Ways,
        constants: Arena<Constant>,
        question: mut<Q>,
        reports: mut<Reports>,
        decisions: PairIndex | null,
    ) {
        this.rows = rows;
        this.ways = ways;
        this.constants = constants;
        this.asks = question.closed();
        this.decisions = decisions;
        this.question = question;
        this.reports = reports;
        this.kept = new Kept(rows.operations.count());
        this.values = new Table<Slot, Scalar | null>();
        this.truths = zeros(rows.slots.count());
        this.members = new Members(rows, constants);
        this.routes = new Routes<Region, TypeRow>();
        this.latest = createList<Answer>();
        this.branches = createList<Branch>();
        this.rounds = createList<Round>();
        this.marks = new Uint32Vector(0xffff_ffff);
        this.carried = null;
        this.levels = createList<Level>();
        this.holders = createList<Holder>();
        this.positions = new Uint32Vector(0xffff_ffff);
    }

    private enter(this: mut<Walk<Q>>, block: Block, list: uint32, owner: OperationId | null, part: uint32): void {
        appendRow(this.levels, new Level(block, list, owner, part));
        this.positions.append(0);
    }

    private go(this: mut<Walk<Q>>, route: Route): void {
        let rule = new Union<Q>(this.question, this.reports);
        this.routes.go(route, this.members.facts, rule);
    }

    private temporary(slot: SlotId): boolean {
        const row = this.rows.slots.at(slot);
        return isTemporary(row) && row.content.owned();
    }

    private note(this: mut<Walk<Q>>, slot: SlotId, truth: uint32): void {
        const known = this.truths.at(slot.position);
        if (known !== unwritten && slot.position < this.values.count()) {
            this.values.exchange(slot, null);
        }
        const joined = this.stable(slot) ? known | truth : undecided;
        this.truths.replace(slot.position, joined);
    }

    private held(slot: SlotId): uint32 {
        const known = this.truths.at(slot.position);
        return known === unwritten ? undecided : known;
    }

    private stable(slot: SlotId): boolean {
        const role = this.rows.slots.at(slot).role;
        return (
            this.temporary(slot) ||
            ((this.asks || this.decisions !== null) && is<SlotUse>(role) && role.same(constantSlot))
        );
    }

    private scalar(this: mut<Walk<Q>>, id: Id<Constant>): Scalar | null {
        const row = this.constants.at(id);
        if (is<ScalarConstant>(row)) {
            return row.value;
        }
        const value = is<StaticConstant>(row) ? this.question.term(row.term, this.reports) : null;
        return is<string>(value) ? null : value;
    }

    private constant(this: mut<Walk<Q>>, id: Id<Constant>): uint32 {
        const value = this.scalar(id);
        return value === null ? undecided : truthOf(value);
    }

    private saved(slot: SlotId | null): Scalar | null {
        return slot !== null && slot.position < this.values.count() ? this.values.at(slot) : null;
    }

    private value(this: mut<Walk<Q>>, operand: Operand): Scalar | null {
        if (is<Id<Constant>>(operand)) {
            return this.scalar(operand);
        }
        return this.saved(wholeSlot(this.rows, operand));
    }

    // A second definition can come from the other arm of a dynamic choice.
    // The truth mask joins both answers. A number needs a unique definition.
    private save(this: mut<Walk<Q>>, slot: SlotId, value: Scalar | null): void {
        if (!this.asks || value === null || this.truths.at(slot.position) !== unwritten || !this.stable(slot)) {
            return;
        }
        while (this.values.count() <= slot.position) {
            this.values.append(null);
        }
        this.values.exchange(slot, value);
    }

    private computed(this: mut<Walk<Q>>, op: Arithmetic | Unary | Convert | Compare): Scalar | null {
        if (is<Convert>(op)) {
            const operand = this.value(op.operand);
            if (operand === null) {
                return null;
            }
            let calculation = new Calculation();
            const bits = calculation.convert(operand.bits, op.from, op.to);
            return bits === null ? null : Scalar.number(op.to, bits);
        }
        if (is<Compare>(op)) {
            const subject = op.subject;
            if (is<PlainSubject>(subject)) {
                return null;
            }
            const left = this.value(op.left);
            const right = this.value(op.right);
            if (left === null || right === null) {
                return null;
            }
            let calculation = new Calculation();
            return truth(calculation.relates(op.relation, subject, left.bits, right.bits));
        }
        if (is<Arithmetic>(op)) {
            const left = this.value(op.left);
            const right = this.value(op.right);
            if (left === null || right === null) {
                return null;
            }
            return this.numeric(new NumericOperation(op.operator, op.domain, op.policy), left, right);
        }
        const operand = this.value(op.operand);
        return operand === null
            ? null
            : this.numeric(new NumericOperation(op.operator, op.domain, op.policy), operand, null);
    }

    private numeric(operation: NumericOperation, left: Scalar, right: Scalar | null): Scalar | null {
        if (platformPower(operation.operator, operation.domain)) {
            return null;
        }
        let calculation = new Calculation();
        const bits = calculation.calculate(operation, left.bits, right === null ? null : right.bits);
        return bits === null || is<IntegerOverflow>(bits) ? null : Scalar.number(operation.domain, bits);
    }

    private operand(this: mut<Walk<Q>>, value: Operand): uint32 {
        if (is<Id<Constant>>(value)) {
            return this.constant(value);
        }
        const slot = wholeSlot(this.rows, value);
        return slot === null ? undecided : this.held(slot);
    }

    // Both answers with what holds here, as far as the value can have them.
    private open(this: mut<Walk<Q>>, truth: uint32): Answers {
        let answers = new Fork<Region, TypeRow>(this.members.facts.mark());
        let rule = new Union<Q>(this.question, this.reports);
        if (truth !== surelyFalse) {
            gather(answers.yes, this.members.facts, rule);
        }
        if (truth !== surelyTrue) {
            gather(answers.no, this.members.facts, rule);
        }
        return move(answers);
    }

    private remember(this: mut<Walk<Q>>, slot: SlotId, answers: owned<Answers>): void {
        if (rowCount(this.latest) !== 0) {
            popRow(this.latest);
        }
        appendRow(this.latest, new Answer(slot, move(answers), this.members.facts.logged()));
    }

    // The slot whose answers are known here.
    private answered(): SlotId | null {
        if (rowCount(this.latest) === 0) {
            return null;
        }
        const last: borrow<Answer> = rowAt(this.latest, 0);
        return last.seen === this.members.facts.logged() ? last.slot : null;
    }

    // The slot `to` has got the truth value of `from`, or of a constant if that is null. True if it also has the answers.
    private pass(this: mut<Walk<Q>>, from: SlotId | null, to: SlotId, truth: uint32): boolean {
        this.note(to, truth);
        if (!this.asks || !this.temporary(to)) {
            return false;
        }
        const known = this.answered();
        if (known !== null && from !== null && known.same(from)) {
            let last: mut<Answer> = editRow(this.latest, 0);
            last.slot = to;
            return true;
        }
        const answers = this.open(truth);
        this.remember(to, move(answers));
        return false;
    }

    // One answer of a test, with the members that are left then.
    private side(
        this: mut<Walk<Q>>,
        answers: mut<Answers>,
        positive: boolean,
        place: RegionId,
        left: TypeId | null,
    ): void {
        const mark = this.members.facts.mark();
        if (left !== null && this.members.certain(place)) {
            this.members.facts.set(place, left);
        }
        let rule = new Union<Q>(this.question, this.reports);
        if (positive) {
            gather(answers.yes, this.members.facts, rule);
        } else {
            gather(answers.no, this.members.facts, rule);
        }
        this.members.facts.undo(mark);
    }

    private test(this: mut<Walk<Q>>, id: OperationId, operation: Test): void {
        if (!this.asks) {
            const choices: borrow<PairIndex | null> = this.decisions;
            const answer = choices === null ? null : choices.lookup(this.rows.owner.serial, id.position);
            if (answer !== null) {
                this.kept.answer(id, answer === surelyTrue);
            }
            this.note(operation.result, answer ?? undecided);
            return;
        }
        const place = this.members.place(this.question, operation.place, this.reports);
        const division = this.question.test(this.rows, id, this.members.facts.get(place), this.reports);
        if (division === null) {
            return;
        }
        this.members.refill(this.question, operation.result, this.reports);
        if (operation.predicate !== null && division.yes !== null) {
            this.kept.match(id, division.yes);
        }
        if (division.truth === surelyTrue || division.truth === surelyFalse) {
            this.kept.answer(id, division.truth === surelyTrue);
        }
        this.note(operation.result, division.truth);
        let answers = new Fork<Region, TypeRow>(this.members.facts.mark());
        if (division.truth !== surelyFalse) {
            this.side(answers, true, place, division.yes);
        }
        if (division.truth !== surelyTrue) {
            this.side(answers, false, place, division.no);
        }
        this.remember(operation.result, move(answers));
    }

    private copies(this: mut<Walk<Q>>, place: PlaceId, result: SlotId): void {
        const truth = this.operand(place);
        const from = wholeSlot(this.rows, place);
        const value = this.saved(from);
        this.save(result, value);
        this.pass(from, result, truth);
    }

    private negate(this: mut<Walk<Q>>, operation: Not): void {
        const inner = this.operand(operation.operand);
        const place = operation.operand;
        const from = is<Id<Constant>>(place) ? null : wholeSlot(this.rows, place);
        if (!this.pass(from, operation.result, inner === undecided ? undecided : undecided - inner)) {
            return;
        }
        let last: mut<Answer> = editRow(this.latest, 0);
        last.answers.reverse();
    }

    private supplies(this: mut<Walk<Q>>, call: Call): void {
        for (let i: uint32 = 0; i < call.inputs.count; i += 1) {
            const input = this.rows.pool.at(call.inputs, i);
            if (this.rows.binder(input) === null) {
                continue;
            }
            const value = this.rows.taken.at(input);
            const live = is<Id<Slot>>(value) ? this.members.supplied(this.question, value, this.reports) : null;
            this.kept.supply(input.position, live, this.rows.taken.count());
        }
    }

    // What the operation takes is gone, also if it fails afterwards.
    private takes(this: mut<Walk<Q>>, operation: Operation): void {
        this.carried = null;
        let inputs = new Inputs();
        inputs.read(this.rows, operation);
        if (this.asks && this.rows.hasSupplies() && is<Call>(operation)) {
            this.supplies(operation);
        }
        this.members.begins(operation, inputs);
        for (let i: uint32 = 0; i < this.members.begun.count(); i += 1) {
            const lent = wholeSlot(this.rows, this.members.begun.at(i));
            if (lent !== null) {
                this.note(lent, undecided);
            }
        }
        // Without an entry nothing can end, and only a smaller type says something about a value.
        if (!this.asks || (this.members.facts.count() === 0 && !is<Widen>(operation))) {
            return;
        }
        const carried = this.members.carried(this.question, operation, this.reports);
        this.carried = carried;
        for (let i: uint32 = 0; i < inputs.count(); i += 1) {
            const input = inputs.at(i);
            if (!input.taken) {
                continue;
            }
            this.members.refill(this.question, input.slot, this.reports);
        }
        this.members.change(this.question, operation, this.reports);
    }

    // What the operation says about the slots that it fills.
    private fills(this: mut<Walk<Q>>, id: OperationId, operation: Operation): void {
        const whole: borrow<Operation> = operation;
        if (is<Test>(operation)) {
            this.test(id, operation);
            return;
        }
        if (this.members.facts.count() !== 0) {
            this.refills(operation);
        }
        const carried = this.carried;
        if (carried !== null) {
            this.members.install(this.question, operation, carried, this.reports);
        }
        if (is<Not>(operation)) {
            this.negate(operation);
        } else if (is<Copy>(operation)) {
            this.copies(operation.place, operation.result);
        } else if (is<Move>(operation)) {
            this.copies(operation.place, operation.result);
        } else if (is<Write>(operation)) {
            const slot = wholeSlot(this.rows, operation.place);
            const value = operation.value;
            if (slot === null) {
                return;
            }
            const scalar = is<Id<Slot>>(value) ? this.saved(value) : this.scalar(value);
            this.save(slot, scalar);
            const answer = is<Id<Slot>>(value) ? this.held(value) : scalar === null ? undecided : truthOf(scalar);
            this.pass(is<Id<Slot>>(value) ? value : null, slot, answer);
        } else {
            const slot = resultOf(whole);
            if (slot !== null) {
                const value =
                    this.asks && is<Arithmetic | Unary | Convert | Compare>(operation)
                        ? this.computed(operation)
                        : null;
                this.save(slot, value);
                this.note(slot, value === null ? undecided : truthOf(value));
            }
        }
    }

    private refills(this: mut<Walk<Q>>, operation: Operation): void {
        const result = resultOf(operation);
        if (result !== null) {
            this.members.refill(this.question, result, this.reports);
        }
        const returned = returnedTo(operation);
        if (returned !== null) {
            this.members.refill(this.question, returned, this.reports);
        }
        if (!is<Parts>(operation)) {
            return;
        }
        const parts = partSlots(this.rows, operation);
        for (let i: uint32 = 0; i < parts.count(); i += 1) {
            this.members.refill(this.question, parts.at(i), this.reports);
        }
    }

    // From this operation on, leaving some of the open scopes can end with an error.
    private holds(this: mut<Walk<Q>>, id: OperationId): void {
        for (let i: uint32 = 0; i < rowCount(this.holders); i += 1) {
            const holder: Holder = rowAt(this.holders, i);
            if (holder.exit !== 0 && holder.exit <= id.position + 1) {
                this.routes.holdAt(holder.frame);
            }
        }
    }

    // How many open loops lie between here and this one.
    private passes(loop: LoopId): uint32 {
        const last = rowCount(this.rounds) - 1;
        for (let i: uint32 = 0; i <= last; i += 1) {
            const round: borrow<Round> = rowAt(this.rounds, last - i);
            if (round.mark.same(loop)) {
                return i;
            }
        }
        throw new Error("The loop is not open");
    }

    private leave(this: mut<Walk<Q>>, id: OperationId, exit: Exit): void {
        const loop = is<BreakExit>(exit) ? exit.loop : is<ContinueExit>(exit) ? exit.loop : null;
        const passed: uint32 = loop === null ? 0 : this.passes(loop);
        this.holds(id);
        this.go(
            is<BreakExit>(exit)
                ? routeBreak.past(passed)
                : is<ContinueExit>(exit)
                  ? routeContinue.past(passed)
                  : is<ReturnExit>(exit)
                    ? routeReturn
                    : routeError,
        );
        this.routes.active = false;
    }

    private choose(this: mut<Walk<Q>>, id: OperationId, operation: Choose, list: uint32): void {
        const truth = this.operand(operation.test);
        if (truth !== undecided) {
            const selected = this.kept.choose(id, list, truth === surelyTrue);
            this.enter(truth === surelyTrue ? operation.yes : operation.no, selected, null, 0);
            return;
        }
        this.kept.keep(id, list);
        const first = this.kept.open(id, 2);
        const asked = operation.test;
        const slot = is<Id<Constant>>(asked) ? null : wholeSlot(this.rows, asked);
        const known = this.answered();
        let test = this.open(undecided);
        if (slot !== null && known !== null && slot.same(known)) {
            let last = popRow(this.latest);
            const answers = move(last.answers);
            last.answers = move(test);
            test = move(answers);
        }
        this.routes.active = test.enter(this.members.facts, true);
        appendRow(this.branches, new Branch(move(test)));
        this.enter(operation.yes, first, id, 0);
    }

    // Every round starts from the same place, with what holds at the head.
    private round(this: mut<Walk<Q>>, id: OperationId, operation: Loop, list: uint32): void {
        const last = rowCount(this.rounds) - 1;
        const round: borrow<Round> = rowAt(this.rounds, last);
        round.header.resume(this.members.facts);
        this.routes.openLoop(round.header.mark);
        this.enter(operation.body, list, id, 0);
    }

    // The blocks of an operation that is kept. False if it has none.
    private opens(this: mut<Walk<Q>>, id: OperationId, operation: Operation): boolean {
        const blocks = blocksOf(operation);
        if (rowCount(blocks) === 0) {
            return false;
        }
        const first = this.kept.open(id, rowCount(blocks));
        const mark = this.members.facts.mark();
        if (is<Loop>(operation)) {
            let header = new Paths<Region, TypeRow>(mark);
            let rule = new Union<Q>(this.question, this.reports);
            gather(header, this.members.facts, rule);
            appendRow(this.rounds, new Round(operation.mark, first, move(header)));
            this.round(id, operation, first);
            return true;
        }
        if (is<Scope>(operation)) {
            appendRow(this.holders, new Holder(this.routes.depth(), this.ways.exit(id)));
            this.routes.openScope();
        } else if (is<Protect>(operation)) {
            this.routes.openGuard(mark, operation.handler !== null, operation.finalizer !== null);
        } else {
            this.marks.append(mark);
        }
        this.enter(rowAt(blocks, 0), first, id, 0);
        return true;
    }

    private step(this: mut<Walk<Q>>, level: Level, id: OperationId): void {
        const operation: Operation = this.rows.operations.at(id).operation;
        if (!this.ways.reached(id)) {
            throw new Error("An instance gets to an operation that no type can reach");
        }
        const waits = suspends(operation);
        if (is<Choose>(operation)) {
            this.choose(id, operation, level.list);
            return;
        }
        this.kept.keep(id, level.list);
        this.takes(operation);
        if (is<Leave>(operation)) {
            this.leave(id, operation.exit);
            return;
        }
        const nested = is<Scope | Loop | Protect>(operation);
        const fails = this.ways.fails(id);
        if (!nested && fails && !is<Write>(operation)) {
            this.go(routeError);
        }
        if (waits) {
            this.go(routeClosed);
        }
        if (this.opens(id, operation)) {
            return;
        }
        this.passed(id, operation);
    }

    // Control goes on behind the operation.
    private passed(this: mut<Walk<Q>>, id: OperationId, operation: Operation): void {
        this.fills(id, operation);
        // The release of the old value has failed. The new one is stored all the same.
        if (is<Write>(operation) && this.ways.fails(id)) {
            this.go(routeError);
        }
        if (!this.ways.completes(id)) {
            this.routes.active = false;
        }
    }

    // A side of an open choice has ended.
    private joins(this: mut<Walk<Q>>, level: Level, owner: OperationId, operation: Choose): void {
        const slot = this.answered();
        const position = rowCount(this.branches) - 1;
        if (this.routes.active) {
            let rule = new Union<Q>(this.question, this.reports);
            let branch: mut<Branch> = editRow(this.branches, position);
            gather(branch.after, this.members.facts, rule);
            if (branch.meet(slot)) {
                const last: borrow<Answer> = rowAt(this.latest, 0);
                if (last.answers.enter(this.members.facts, true)) {
                    gather(branch.answers.yes, this.members.facts, rule);
                }
                if (last.answers.enter(this.members.facts, false)) {
                    gather(branch.answers.no, this.members.facts, rule);
                }
            }
        }
        if (level.part === 0) {
            const branch: borrow<Branch> = rowAt(this.branches, position);
            this.routes.active = branch.test.enter(this.members.facts, false);
            this.enter(operation.no, level.list + 1, owner, 1);
            return;
        }
        const branch = popRow(this.branches);
        this.routes.active = branch.after.resume(this.members.facts);
        const value = branch.slot;
        const answers = move(branch).finish();
        if (value !== null && this.routes.active) {
            this.remember(value, move(answers));
        }
    }

    private repeats(this: mut<Walk<Q>>, level: Level, owner: OperationId, operation: Loop): void {
        let rule = new Union<Q>(this.question, this.reports);
        if (level.part === 0) {
            this.routes.step(this.members.facts, rule);
            this.enter(operation.step, level.list + 1, owner, 1);
            return;
        }
        const last = rowCount(this.rounds) - 1;
        let round: mut<Round> = editRow(this.rounds, last);
        const again = this.routes.active && gather(round.header, this.members.facts, rule);
        const list = round.list;
        this.routes.closeLoop(this.members.facts, again);
        if (again) {
            this.kept.rewind(list);
            this.round(owner, operation, list);
            return;
        }
        popRow(this.rounds);
    }

    // The body of a protected region has ended. False if no error reaches the handler.
    private handles(this: mut<Walk<Q>>, id: OperationId, handler: Handler, list: uint32): boolean {
        let rule = new Union<Q>(this.question, this.reports);
        this.routes.handler(this.members.facts, rule);
        if (!this.routes.active) {
            this.kept.silence(id);
            return false;
        }
        this.members.refill(this.question, handler.error, this.reports);
        this.enter(handler.body, list, id, 1);
        return true;
    }

    private protects(this: mut<Walk<Q>>, level: Level, owner: OperationId, operation: Protect): void {
        const handler = operation.handler;
        const finalizer = operation.finalizer;
        const first = level.list - level.part;
        const last: uint32 = handler === null ? 1 : 2;
        if (handler !== null && level.part === 0 && this.handles(owner, handler, first + 1)) {
            return;
        }
        if (finalizer !== null && level.part !== last) {
            let rule = new Union<Q>(this.question, this.reports);
            this.routes.finalizer(this.members.facts, rule);
            this.members.watch();
            this.enter(finalizer.body, first + last, owner, last);
            return;
        }
        const from: uint32 = finalizer === null ? 0 : this.members.unwatch();
        this.holds(owner);
        let rule = new Union<Q>(this.question, this.reports);
        this.routes.closeGuard(this.members.facts, rule, this.members.written, from);
        if (finalizer !== null || this.kept.handles(owner)) {
            return;
        }
        const around = rowAt(this.levels, rowCount(this.levels) - 1).list;
        this.kept.unwrap(owner, around);
    }

    private close(this: mut<Walk<Q>>): void {
        const level = popRow(this.levels);
        this.positions.pop();
        const owner = level.owner;
        if (owner === null) {
            return;
        }
        const operation: Operation = this.rows.operations.at(owner).operation;
        if (is<Choose>(operation)) {
            this.joins(level, owner, operation);
        } else if (is<Loop>(operation)) {
            this.repeats(level, owner, operation);
        } else if (is<Protect>(operation)) {
            this.protects(level, owner, operation);
        } else if (is<Scope>(operation)) {
            this.holds(owner);
            popRow(this.holders);
            let rule = new Union<Q>(this.question, this.reports);
            this.routes.closeScope(this.members.facts, rule);
        } else {
            // The end of a sequence has run. The other way goes on with an item.
            const mark = this.marks.pop();
            this.members.facts.undo(mark);
            this.routes.active = true;
            this.passed(owner, operation);
        }
    }

    // False if the work is refused.
    run(this: mut<Walk<Q>>, root: Block): boolean {
        this.enter(root, 0, null, 0);
        while (rowCount(this.levels) !== 0) {
            if (this.reports.stopped()) {
                return false;
            }
            const last = rowCount(this.levels) - 1;
            const level: Level = rowAt(this.levels, last);
            const position = this.positions.at(last);
            if (position === level.block.count || !this.routes.active) {
                this.close();
                continue;
            }
            this.positions.replace(last, position + 1);
            const id = this.rows.operation(level.block, position);
            this.step(level, id);
        }
        return !this.reports.stopped();
    }

    // Only a temporary can disappear with a decided choice. A named constant keeps
    // the installation of its initializer. A test still reads its place for verification.
    private answers(operation: Operation): SlotId | null {
        const slot = is<Not>(operation)
            ? operation.result
            : is<Copy>(operation)
              ? operation.result
              : is<Move>(operation)
                ? operation.result
                : is<Write>(operation)
                  ? wholeSlot(this.rows, operation.place)
                  : null;
        if (slot === null || !this.temporary(slot)) {
            return null;
        }
        const known = this.held(slot);
        return known === surelyTrue || known === surelyFalse ? slot : null;
    }

    // Leaves out what only computed an answer that nobody reads any more. An operation is numbered before those that read it.
    finish(this: owned<Walk<Q>>): Kept {
        let read = zeros(this.rows.slots.count());
        let inputs = new Inputs();
        for (let next = this.rows.operations.count(); next > 0; next -= 1) {
            const id = new Id<OperationRow>(next - 1);
            if (!this.kept.has(id)) {
                continue;
            }
            const operation: Operation = this.rows.operations.at(id).operation;
            const slot = this.answers(operation);
            if (slot !== null && read.at(slot.position) === 0) {
                this.kept.drop(id);
                continue;
            }
            inputs.read(this.rows, operation);
            for (let i: uint32 = 0; i < inputs.count(); i += 1) {
                read.replace(inputs.at(i).slot.position, 1);
            }
        }
        const empty = new Kept(0);
        const kept = move(this.kept);
        this.kept = move(empty);
        return move(kept);
    }
}

// The operations that can run. Null if the work is refused.
export function active<Q extends Question>(
    question: mut<Q>,
    body: Body,
    ways: Ways,
    constants: Arena<Constant>,
    reports: mut<Reports>,
    decisions: PairIndex | null,
): Kept | null {
    let walk = new Walk<Q>(body.rows, ways, constants, question, reports, decisions);
    if (!walk.run(body.root)) {
        return null;
    }
    return move(walk).finish();
}
