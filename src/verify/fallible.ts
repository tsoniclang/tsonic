import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector, zeros } from "../base/uint32-vector.js";
import type { BodyRows } from "../core/body.js";
import { ClosureBuild } from "../core/build.js";
import type { ScopeId } from "../core/marks.js";
import type { OperationId } from "../core/operation.js";
import type { Taken } from "../core/place.js";
import { Slot, type SlotId } from "../core/slot.js";
import { type borrow, is, type mut, type uint32 } from "../platform/core.js";
import type { TypeId } from "../types/type-rows.js";
import type { Course } from "./course.js";
import { ForkStep, type ListId, type ListRow, type ListStep, OwnerStep } from "./lists.js";
import type { Records } from "./records.js";
import type { Suppliers } from "./suppliers.js";

// Whether a release can fail. A greater answer of a part is the answer of the whole.
const cannotFail: uint32 = 0;
// Only an instance knows it.
const undecided: uint32 = 1;
const canFail: uint32 = 2;

function greater(left: uint32, right: uint32): uint32 { return left < right ? right : left; }

function releaseOf(course: Course, type: TypeId): uint32 {
    if (course.evidence.unreliable(type)) return canFail;
    const hooks = course.evidence.hooks(type);
    for (let position: uint32 = 0; position < hooks.count(); position += 1) {
        if (course.effects.leaks(hooks.at(position))) return canFail;
    }
    return course.evidence.doubtful(type) ? undecided : cannotFail;
}

// Whether the body has a slot of such a type.
export function uncertain(course: Course): boolean {
    let seen = new PairIndex();
    for (let position: uint32 = 0; position < course.body.rows.slots.count(); position += 1) {
        const type: TypeId = course.body.rows.slots.at(new Id<Slot>(position)).type;
        if (seen.insert(type.position, 0, 0) === null && releaseOf(course, type) === canFail) return true;
    }
    return false;
}

// Which releases of a body can end with an error, and where one does.
export class Fallible {
    private readonly course: borrow<Course, course>;
    private readonly suppliers: borrow<Suppliers, suppliers>;
    private types: PairIndex;
    // One more than the answer for a slot. Zero if nobody has asked.
    private slots: Uint32Vector;
    // The same for a list.
    private lists: Uint32Vector;
    // One more than the scope that is left, or zero for what a write releases, and the operation: where a release can fail,
    // and where an instance decides.
    private places: PairIndex;
    private open: PairIndex;
    // Whether a slot of the body has a release that can fail or is not decided, or leads to a value that has one.
    any: boolean;

    constructor(course: Course, suppliers: Suppliers) {
        this.course = course;
        this.suppliers = suppliers;
        this.types = new PairIndex();
        this.places = new PairIndex();
        this.open = new PairIndex();
        this.any = false;
        const count = course.body.rows.slots.count();
        this.slots = zeros(count);
        this.lists = new Uint32Vector(0xffff_ffff);
        for (let position: uint32 = 0; position < count; position += 1) {
            const id = new Id<Slot>(position);
            const slot: Slot = course.body.rows.slots.at(id);
            if ((slot.content.owned() ? this.slot(id) : this.type(slot.type)) !== cannotFail) this.any = true;
        }
    }

    private type(this: mut<Fallible>, type: TypeId): uint32 {
        const known = this.types.lookup(type.position, 0);
        if (known !== null) return known;
        const result = releaseOf(this.course, type);
        this.types.insert(type.position, 0, result);
        return result;
    }

    private slot(this: mut<Fallible>, slot: SlotId): uint32 {
        const known = this.slots.at(slot.position);
        if (known !== 0) return known - 1;
        const result = this.examine(slot);
        this.slots.replace(slot.position, result + 1);
        return result;
    }

    // A function that is known fails if something that it owns does.
    private examine(this: mut<Fallible>, slot: SlotId): uint32 {
        let seen = new PairIndex();
        let pending = new IdList<Slot>();
        let result = cannotFail;
        pending.append(slot);
        while (pending.count() !== 0 && result !== canFail) {
            const id = pending.pop();
            const row: Slot = this.course.body.rows.slots.at(id);
            if (!row.content.owned()) continue;
            const answer = this.type(row.type);
            if (answer === cannotFail || seen.insert(id.position, 0, 0) !== null) continue;
            const source = this.suppliers.of(id);
            if (source === null) result = greater(result, answer);
            else if (is<ClosureBuild>(source)) captured(this.course, source, pending);
        }
        return result;
    }

    private owner(this: mut<Fallible>, records: Records, step: OwnerStep): uint32 {
        const root = records.subjects.root(step.subject);
        return records.subjects.slot(root).same(step.subject) ? this.slot(root) : this.type(records.subjects.type(step.subject));
    }

    // The answer for all of these releases together.
    private list(this: mut<Fallible>, records: Records, list: ListId): uint32 {
        this.lists.extend(records.lists.count());
        let open = new IdList<ListRow>();
        let at = list;
        while (this.lists.at(at.position) === 0) {
            const row: ListRow = records.lists.at(at);
            if (row.rest === null) break;
            open.append(at);
            at = row.rest;
        }
        const known = this.lists.at(at.position);
        let result = known === 0 ? cannotFail : known - 1;
        while (open.count() !== 0) {
            const id = open.pop();
            const step = records.lists.at(id).step;
            if (result !== canFail && step !== null) {
                const answer = this.step(records, records.lists.step(step));
                result = greater(result, answer);
            }
            this.lists.replace(id.position, result + 1);
        }
        return result;
    }

    private step(this: mut<Fallible>, records: Records, step: ListStep): uint32 {
        if (is<ForkStep>(step)) {
            const first = this.list(records, step.first);
            return greater(first, this.list(records, step.second));
        }
        if (is<OwnerStep>(step)) return this.owner(records, step);
        return this.type(records.body.rows.places.at(step.place).type);
    }

    private note(this: mut<Fallible>, scope: ScopeId | null, operation: OperationId, answer: uint32): boolean {
        const from: uint32 = scope === null ? 0 : scope.position + 1;
        if (answer === undecided) this.open.insert(from, operation.position, 0);
        if (answer === canFail) this.places.insert(from, operation.position, 0);
        return answer === canFail;
    }

    // Control goes out of the scope behind this operation, or a write replaces a value if the scope is null. True if one of
    // these releases can fail.
    releases(this: mut<Fallible>, records: Records, list: ListId, scope: ScopeId | null, operation: OperationId): boolean {
        const answer = this.any ? this.list(records, list) : cannotFail;
        return this.note(scope, operation, answer);
    }

    // The operation releases values of this type.
    elements(this: mut<Fallible>, type: TypeId, operation: OperationId): boolean {
        const answer = this.type(type);
        return this.note(null, operation, answer);
    }

    // Whether that was true.
    at(scope: ScopeId | null, operation: OperationId): boolean {
        return this.places.lookup(scope === null ? 0 : scope.position + 1, operation.position) !== null;
    }

    // Whether it was true, or an instance has to say it.
    possible(scope: ScopeId | null, operation: OperationId): boolean {
        return this.at(scope, operation) || this.open.lookup(scope === null ? 0 : scope.position + 1, operation.position) !== null;
    }
}

// Adds the slots that a closure takes over.
export function captured(course: Course, closure: ClosureBuild, slots: mut<IdList<Slot>>): void {
    const rows: borrow<BodyRows> = course.body.rows;
    for (let position: uint32 = 0; position < closure.captures.count; position += 1) {
        const value: Taken = rows.captures.at(rows.pool.at(closure.captures, position)).value;
        if (is<Id<Slot>>(value)) slots.append(value);
    }
}
