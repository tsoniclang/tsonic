import { BitIndex } from "../../base/identity/bit-index.js";
import { Id } from "../../base/identity/id.js";
import { NumericBits } from "../../platform/bits.js";
import { TextIndex } from "../../base/text/text-index.js";
import { Edge, wayCompleted, wayNo, wayYes } from "../../core/bodies/edge.js";
import { FirstStore, Install, Possible, Replace, type RouteId, type StartId } from "../../core/bodies/release.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Compare, Test } from "../../core/operations/compute.js";
import { Choose, Scope } from "../../core/operations/control.js";
import type { OperationId } from "../../core/operations/operation.js";
import { Copy, Write } from "../../core/operations/transfer.js";
import type { Block } from "../../core/storage/block.js";
import { type Constant, type ConstantId, ScalarConstant, TextConstant } from "../../core/storage/constant.js";
import { FieldStep, type Place, type PlaceId, TargetStep } from "../../core/storage/place.js";
import { isTemporary, type Slot } from "../../core/storage/slot.js";
import { type NumericDomain } from "../../names/declarations/standard.js";
import { type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { floating } from "../../types/domains/domains.js";
import { compareText, compareTruth, relationEqual } from "../../types/domains/operators.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { Program } from "../rows/program.js";
import { type Nesting, Site } from "./nesting.js";

// Keep the checked branch identities. A writer follows the same starts,
// answers and exits for the selected block, including an empty block.
export class Branch implements ImplicitlyCopyable {
    readonly choice: OperationId;
    readonly test: OperationId;
    readonly value: PlaceId;
    readonly key: ConstantId | TypeId;
    readonly body: Block;

    constructor(choice: OperationId, test: OperationId, value: PlaceId, key: ConstantId | TypeId, body: Block) {
        this.choice = choice;
        this.test = test;
        this.value = value;
        this.key = key;
        this.body = body;
    }
}

export class Chain {
    private readonly branches: List<Branch>;
    readonly otherwise: Block;

    constructor(branches: owned<List<Branch>>, otherwise: Block) {
        this.branches = move(branches);
        this.otherwise = otherwise;
    }

    count(): uint32 {
        return rowCount(this.branches);
    }
    at(index: uint32): Branch {
        return rowAt(this.branches, index);
    }
}

// A key is a value, not the position of a literal occurrence. Within
// one domain the four words of an integer or truth are its exact value.
class Keys {
    private words: BitIndex;
    private texts: TextIndex;

    constructor() {
        this.words = new BitIndex();
        this.texts = new TextIndex(0xffff_ffff);
    }

    add(this: mut<Keys>, program: Program, key: ConstantId | TypeId): boolean {
        const next = this.words.count();
        if (is<Id<TypeRow>>(key)) {
            return this.words.intern(new NumericBits(0, 0, 0, key.position)) === next;
        }
        const value = program.value(key);
        if (is<ScalarConstant>(value)) {
            const bits = value.value.bits;
            return this.words.intern(bits) === next;
        }
        if (!is<TextConstant>(value)) {
            return false;
        }
        const before = this.texts.count();
        const index = this.texts.intern(value.value);
        return index !== null && index === before;
    }
}

function samePlace(code: Verified, first: PlaceId, next: PlaceId): boolean {
    const a = code.body.place(first);
    const b = code.body.place(next);
    const left = a.root;
    const right = b.root;
    if (!is<Id<Slot>>(left) || !is<Id<Slot>>(right) || !left.same(right)) {
        return false;
    }
    if (!a.type.same(b.type) || a.steps.count !== b.steps.count) {
        return false;
    }
    for (let i: uint32 = 0; i < a.steps.count; i += 1) {
        const x = code.body.step(code.body.at(a.steps, i));
        const y = code.body.step(code.body.at(b.steps, i));
        if (is<TargetStep>(x) && is<TargetStep>(y) && x.type.same(y.type)) {
            continue;
        }
        if (!is<FieldStep>(x) || !is<FieldStep>(y) || x.position !== y.position || !x.type.same(y.type)) {
            return false;
        }
    }
    return true;
}

// Lowering transfers the result of a condition to a fresh temporary
// outside the expression scope. Only its own installation may disappear.
function initial(code: Verified, nesting: Nesting, id: OperationId, start: StartId, route: RouteId): boolean {
    if (!is<FirstStore>(code.replaced(start)) || nesting.changes.at(start)) {
        return false;
    }
    if (!nesting.changes.sameContext(code, start, route)) {
        return false;
    }
    const first = code.route(route).first;
    if (first === null) {
        return false;
    }
    const action = code.action(first);
    const work = action.work;
    return is<Install>(work) && work.write.same(id) && action.then === null && action.changes.count === 0;
}

// A nested choice also returns through the containing choice. Nothing
// on that suffix may disappear when the two become siblings.
function quiet(code: Verified, nesting: Nesting, id: OperationId): boolean {
    if (!code.reached(id) || code.fails(id)) {
        return false;
    }
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = code.at(starts, i);
        const answer = code.answer(start);
        if (!is<Possible>(answer)) {
            continue;
        }
        const site = code.start(start).site;
        if (is<Replace>(site) && initial(code, nesting, id, start, answer.route)) {
            continue;
        }
        if (!is<Edge>(site) || !(site.way.same(wayCompleted) || site.way.same(wayYes) || site.way.same(wayNo))) {
            return false;
        }
        if (!nesting.changes.quiet(code, start, answer.route)) {
            return false;
        }
    }
    return true;
}

function equality(program: Program, compare: Compare, key: ConstantId): boolean {
    if (!compare.relation.same(relationEqual)) {
        return false;
    }
    const subject = compare.subject;
    const value = program.value(key);
    if (is<NumericDomain>(subject)) {
        if (floating(subject) || !is<ScalarConstant>(value)) {
            return false;
        }
        const domain = value.value.kind.domain();
        return domain !== null && domain.same(subject);
    }
    if (subject.same(compareText)) {
        return is<TextConstant>(value);
    }
    return subject.same(compareTruth) && is<ScalarConstant>(value) && value.value.booleanValue() !== null;
}

function observed(
    code: Verified,
    nesting: Nesting,
    test: OperationId,
    place: PlaceId,
    block: Block | null,
): PlaceId | null {
    const uses = code.uses(test);
    for (let i: uint32 = 0; i < uses.count; i += 1) {
        const use = code.use(code.at(uses, i));
        const input = use.subject;
        if (!is<Id<Place>>(input) || !input.same(place)) {
            continue;
        }
        const at = nesting.at(new Site(test, use.order));
        if (at === null || !at.here) {
            break;
        }
        const copy = code.body.row(at.producer).operation;
        if (!is<Copy>(copy) || !quiet(code, nesting, at.producer)) {
            return null;
        }
        if (block !== null && (block.count !== 3 || !code.body.operation(block, 0).same(at.producer))) {
            return null;
        }
        return copy.place;
    }
    if (block !== null && block.count !== 2) {
        return null;
    }
    return place;
}

// A miss may consist of the condition scope and the next Choose only.
// The scope must contain just the observation, test and first store.
function condition(code: Verified, nesting: Nesting, block: Block): Block | null {
    if (block.count !== 2) {
        return null;
    }
    const first = code.body.operation(block, 0);
    const scope = code.body.row(first).operation;
    if (!is<Scope>(scope) || !quiet(code, nesting, first)) {
        return null;
    }
    if (scope.body.count !== 2 && scope.body.count !== 3) {
        return null;
    }
    return scope.body;
}

function branch(
    program: Program,
    code: Verified,
    nesting: Nesting,
    id: OperationId,
    block: Block | null,
): Branch | null {
    const choice = code.body.row(id).operation;
    if (!is<Choose>(choice) || !quiet(code, nesting, id)) {
        return null;
    }
    const store = nesting.at(new Site(id, 0));
    if (store === null || !store.here || !quiet(code, nesting, store.producer)) {
        return null;
    }
    const write = code.body.row(store.producer).operation;
    if (!is<Write>(write)) {
        return null;
    }
    const placeOfTest = code.body.place(write.place);
    const slot = placeOfTest.root;
    if (!is<Id<Slot>>(slot) || !isTemporary(code.body.slot(slot)) || placeOfTest.steps.count !== 0) {
        return null;
    }
    if (block !== null && !code.body.operation(block, block.count - 1).same(store.producer)) {
        return null;
    }
    const at = nesting.at(new Site(store.producer, 0));
    if (at === null || !at.here || !quiet(code, nesting, at.producer)) {
        return null;
    }
    if (block !== null && !code.body.operation(block, block.count - 2).same(at.producer)) {
        return null;
    }
    const op = code.body.row(at.producer).operation;
    if (is<Test>(op)) {
        if (op.shape !== null || op.arms.count !== 1 || (block !== null && block.count !== 2)) {
            return null;
        }
        return new Branch(id, at.producer, op.place, code.body.at(op.arms, 0), choice.yes);
    }
    if (!is<Compare>(op)) {
        return null;
    }
    const left = op.left;
    const right = op.right;
    const key = is<Id<Constant>>(left) ? left : right;
    const place = is<Id<Constant>>(left) ? right : left;
    if (!is<Id<Constant>>(key) || !is<Id<Place>>(place) || !equality(program, op, key)) {
        return null;
    }
    const value = observed(code, nesting, at.producer, place, block);
    return value === null ? null : new Branch(id, at.producer, value, key, choice.yes);
}

// Part 24 §5. Only the miss path is traversed. A suffix that cannot be
// proved stays intact as the default, starting before its first operation.
export function chain(program: Program, code: Verified, nesting: Nesting, choice: OperationId): Chain | null {
    const first = branch(program, code, nesting, choice, null);
    const op = code.body.row(choice).operation;
    if (first === null || !is<Choose>(op)) {
        return null;
    }
    let keys = new Keys();
    if (!keys.add(program, first.key)) {
        return null;
    }
    let branches = createList<Branch>();
    appendRow(branches, first);
    let rest = op.no;
    while (rest.count === 2) {
        const block = condition(code, nesting, rest);
        if (block === null) {
            break;
        }
        const id = code.body.operation(rest, 1);
        const next = branch(program, code, nesting, id, block);
        const row = code.body.row(id).operation;
        if (next === null || !is<Choose>(row) || !samePlace(code, first.value, next.value)) {
            break;
        }
        if (is<Id<TypeRow>>(first.key) !== is<Id<TypeRow>>(next.key) || !keys.add(program, next.key)) {
            break;
        }
        appendRow(branches, next);
        rest = row.no;
    }
    if (rowCount(branches) < 2) {
        return null;
    }
    return new Chain(move(branches), rest);
}
