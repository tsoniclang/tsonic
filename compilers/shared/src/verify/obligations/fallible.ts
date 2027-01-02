import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { type Body, type BodyRows, joinedFallible } from "../../core/bodies/body.js";
import { ClosureBuild } from "../../core/operations/build.js";
import { Call, elementUse, EvaluationTarget } from "../../core/operations/call.js";
import type { PlaceId } from "../../core/storage/place.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { isLocal, Slot, type SlotId } from "../../core/storage/slot.js";
import { FunctionEnd, FunctionEnds } from "../../core/bodies/verified.js";
import { Write } from "../../core/operations/transfer.js";
import { type borrow, Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { EndReasons } from "../effects/escapes.js";
import type { Course } from "../effects/course.js";
import type { Evidence } from "../state/evidence.js";
import { ForkStep, type ListId, type ListRow, type ListStep, OwnerStep } from "../places/lists.js";
import type { Records } from "../places/records.js";
import { remainder } from "../state/remainder.js";
import type { Suppliers } from "../effects/suppliers.js";

// Whether the release of a value of this type can fail, as far as the course asks.
export function releaseFails(course: Course, type: TypeId): boolean {
    // An open arm counts as one that somebody has to finish, and an instance can have a type there that is released.
    if (course.opens() && course.evidence.doubtful(type)) {
        return true;
    }
    const types = remainder(course.evidence, type);
    for (let position: uint32 = 0; position < types.count(); position += 1) {
        if (oneFails(course, types.at(position))) {
            return true;
        }
    }
    return false;
}

function oneFails(course: Course, type: TypeId): boolean {
    if (course.evidence.unreliable(type)) {
        return true;
    }
    const hooks = course.evidence.hooks(type);
    for (let position: uint32 = 0; position < hooks.count(); position += 1) {
        if (course.leaks(hooks.at(position))) {
            return true;
        }
    }
    return false;
}

// The types, each once, of what the body can own.
export function owning(body: Body): IdList<TypeRow> {
    let types = new IdList<TypeRow>();
    let seen = new PairIndex();
    for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
        const slot: Slot = body.rows.slots.at(new Id<Slot>(position));
        if (slot.content.owned() && seen.insert(slot.type.position, 0, 0) === null) {
            types.append(slot.type);
        }
    }
    return move(types);
}

// The types, each once, of what a `Write` replaces and a call removes. It can be behind a loan.
export function changing(body: Body, evidence: Evidence): IdList<TypeRow> {
    let types = new IdList<TypeRow>();
    let seen = new PairIndex();
    for (let position: uint32 = 0; position < body.rows.operations.count(); position += 1) {
        const row = body.rows.operations.at(new Id<OperationRow>(position)).operation;
        const target = is<Call>(row) ? elementUse(row.target) : null;
        let type: TypeId | null = is<Write>(row) ? body.rows.places.at(row.place).type : null;
        if (target !== null && target.use.releases) {
            type = evidence.element(target.type);
        }
        if (type !== null && seen.insert(type.position, 0, 0) === null) {
            types.append(type);
        }
    }
    return move(types);
}

// Whether the release of one of these types can fail.
export function uncertain(course: Course, types: IdList<TypeRow>): boolean {
    for (let position: uint32 = 0; position < types.count(); position += 1) {
        if (releaseFails(course, types.at(position))) {
            return true;
        }
    }
    return false;
}

// Which releases of a body can end with an error, and where one does.
export class Fallible {
    private readonly course: borrow<Course, course>;
    private ends: FunctionEnds;
    private readonly suppliers: borrow<Suppliers, suppliers>;
    // Zero for a type whose release cannot fail, else one.
    private types: PairIndex;
    // One for a slot whose release cannot fail, two for one whose release can. Zero if nobody has asked.
    private slots: Uint32Vector;
    // Zero for an infallible list, otherwise its shared failure premise.
    reasons: EndReasons;
    private lists: Uint32Vector;
    // One more than the scope that is left, or zero for what a write releases, and the operation.
    private places: PairIndex;
    private points: PairIndex;
    // For each scope one more than the first operation that was noted for it.
    private starts: Uint32Vector;
    // Whether a slot of the body has such a release, or leads to a value that has one.
    any: boolean;

    constructor(course: Course, suppliers: Suppliers) {
        this.course = course;
        this.ends = new FunctionEnds();
        this.reasons = new EndReasons(course.judges());
        this.suppliers = suppliers;
        this.types = new PairIndex();
        this.places = new PairIndex();
        this.points = new PairIndex();
        this.starts = zeros(course.body.rows.scopes.count());
        this.any = false;
        const count = course.body.rows.slots.count();
        this.slots = zeros(count);
        this.lists = new Uint32Vector(0xffff_ffff);
        for (let position: uint32 = 0; position < count; position += 1) {
            const id = new Id<Slot>(position);
            const slot: Slot = course.body.rows.slots.at(id);
            if (slot.content.owned() ? this.slot(id) : this.type(slot.type)) {
                this.any = true;
            }
        }
    }

    part(this: mut<Fallible>, place: PlaceId): boolean {
        const rows: borrow<BodyRows> = this.course.body.rows;
        if (rows.joinedPlace(place) === joinedFallible) {
            return true;
        }
        const type = rows.places.at(place).type;
        return this.type(type);
    }

    range(this: mut<Fallible>, operation: OperationId, element: TypeId): boolean {
        return this.course.body.rows.joinedRange(operation) || this.type(element);
    }

    type(this: mut<Fallible>, type: TypeId): boolean {
        const known = this.types.lookup(type.position, 0);
        if (known !== null) {
            return known !== 0;
        }
        const result = releaseFails(this.course, type);
        this.types.insert(type.position, 0, result ? 1 : 0);
        return result;
    }

    slot(this: mut<Fallible>, slot: SlotId): boolean {
        const known = this.slots.at(slot.position);
        if (known !== 0) {
            return known === 2;
        }
        const result = this.examine(slot);
        this.slots.replace(slot.position, result ? 2 : 1);
        return result;
    }

    // Close either interrupts the producer or ends an unread task result.
    // An execution error stored instead of a value is delivered only by await.
    private close(this: mut<Fallible>, slot: SlotId, type: TypeId): boolean {
        if (this.course.closeMayFail(slot)) {
            return true;
        }
        const result = this.course.evidence.taskResult(type);
        return result !== null && this.type(result);
    }

    // A function that is known fails if something that it owns does.
    private examine(this: mut<Fallible>, slot: SlotId): boolean {
        const row: Slot = this.course.body.rows.slots.at(slot);
        if (!row.content.owned()) {
            return false;
        }
        if (this.course.body.rows.joinedEnd(slot) === joinedFallible) {
            return true;
        }
        if (this.course.evidence.delayed(row.type)) {
            return this.close(slot, row.type);
        }
        if (!this.type(row.type)) {
            return false;
        }
        const source = this.suppliers.of(slot);
        if (source === null) {
            return true;
        }
        if (is<ClosureBuild>(source)) {
            if (source.captures.count !== 0 && this.capturesFail(slot, source)) {
                return true;
            }
            this.ends.note(slot, new FunctionEnd(source.captures.count === 0 ? null : source.body));
        } else if (is<EvaluationTarget>(source) ? source.made : this.course.evidence.supplied(source) !== null) {
            this.ends.note(slot, new FunctionEnd(null));
        }
        return false;
    }

    private capturesFail(this: mut<Fallible>, root: SlotId, closure: ClosureBuild): boolean {
        let seen = new PairIndex();
        seen.insert(root.position, 0, 0);
        let pending = new IdList<Slot>();
        captured(this.course, closure, pending);
        while (pending.count() !== 0) {
            const id = pending.pop();
            if (seen.insert(id.position, 0, 0) !== null) {
                continue;
            }
            const row: Slot = this.course.body.rows.slots.at(id);
            if (!row.content.owned() || !this.type(row.type)) {
                continue;
            }
            if (this.course.evidence.delayed(row.type)) {
                if (this.close(id, row.type)) {
                    return true;
                }
                continue;
            }
            const source = this.suppliers.of(id);
            if (source === null) {
                return true;
            }
            if (is<ClosureBuild>(source)) {
                captured(this.course, source, pending);
            }
        }
        return false;
    }

    takeEnds(this: owned<Fallible>): FunctionEnds {
        const none = new FunctionEnds();
        const ends = move(this.ends);
        this.ends = move(none);
        return move(ends);
    }

    private owner(this: mut<Fallible>, records: Records, step: OwnerStep): uint32 {
        const root = records.subjects.root(step.subject);
        const type = records.subjects.type(step.subject);
        if (!records.subjects.slot(root).same(step.subject)) {
            return this.type(type) ? this.reasons.type(type) : 0;
        }
        if (!this.slot(root)) {
            return 0;
        }
        return isLocal(this.course.body.rows.slots.at(root)) ? this.reasons.local(root) : this.reasons.type(type);
    }

    // Every list references earlier lists. Process each row once, including
    // shared rounds, without recursing through the comparison graph.
    list(this: mut<Fallible>, records: Records, list: ListId): uint32 {
        while (this.lists.count() <= list.position) {
            const id = new Id<ListRow>(this.lists.count());
            const row: ListRow = records.lists.at(id);
            const after: uint32 = row.rest === null ? 0 : this.lists.at(row.rest.position);
            const here: uint32 = row.step === null ? 0 : this.step(records, records.lists.step(row.step));
            this.lists.append(this.reasons.either(here, after));
        }
        return this.lists.at(list.position);
    }

    private step(this: mut<Fallible>, records: Records, step: ListStep): uint32 {
        if (is<ForkStep>(step)) {
            return this.reasons.either(this.lists.at(step.first.position), this.lists.at(step.second.position));
        }
        if (is<OwnerStep>(step)) {
            return this.owner(records, step);
        }
        const type = records.body.rows.places.at(step.place).type;
        return this.part(step.place) ? this.reasons.type(type) : 0;
    }

    atPoint(scope: ScopeId | null, operation: OperationId, point: uint32 | null): boolean {
        if (point === null) {
            throw new Error("Missing departure point");
        }
        const place = this.places.lookup(scope === null ? 0 : scope.position + 1, operation.position);
        return place !== null && this.points.lookup(place, point) !== null;
    }

    note(
        this: mut<Fallible>,
        scope: ScopeId | null,
        operation: OperationId,
        point: uint32 | null,
        reason: uint32,
    ): void {
        if (point === null) {
            throw new Error("Missing departure point");
        }
        const index = this.places.count();
        const knownPlace = this.places.insert(scope === null ? 0 : scope.position + 1, operation.position, index);
        this.points.insert(knownPlace === null ? index : knownPlace, point, 0);
        this.reasons.note(point, scope === null ? 0 : scope.position + 1, reason);
    }

    // The template includes cleanup during failure even though that path already carries an error.
    departure(this: mut<Fallible>, scope: ScopeId, operation: OperationId): void {
        const known = this.starts.at(scope.position);
        if (known === 0 || operation.position + 1 < known) {
            this.starts.replace(scope.position, operation.position + 1);
        }
    }

    // One more than the first departure with a fallible end, or zero.
    first(scope: ScopeId): uint32 {
        return this.starts.at(scope.position);
    }

    // Whether that was noted.
    at(scope: ScopeId | null, operation: OperationId): boolean {
        return this.places.lookup(scope === null ? 0 : scope.position + 1, operation.position) !== null;
    }
}

// Adds the slots that a closure takes over.
function captured(course: Course, closure: ClosureBuild, slots: mut<IdList<Slot>>): void {
    const rows: borrow<BodyRows> = course.body.rows;
    for (let position: uint32 = 0; position < closure.captures.count; position += 1) {
        slots.append(rows.captures.at(rows.pool.at(closure.captures, position)).value);
    }
}
