import type { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { TextIndex } from "../base/text-index.js";
import { Uint32Vector, zeros } from "../base/uint32-vector.js";
import type { BodyRows } from "../core/body.js";
import { type Build, Widen } from "../core/build.js";
import type { Call } from "../core/call.js";
import type { Compute } from "../core/compute.js";
import { type Constant, ScalarConstant, StaticConstant } from "../core/constant.js";
import type { Control } from "../core/control.js";
import { resultOf } from "../core/inputs.js";
import type { Operation } from "../core/operation.js";
import type { Parts } from "../core/parts.js";
import { ArmStep, ElementStep, EntryStep, FieldStep, PayloadStep, type PlaceId, SharedStep, type Step, stepType, TargetStep } from "../core/place.js";
import { isTemporary, Slot, type SlotId } from "../core/slot.js";
import { Borrow, Copy, Move, type Pin, type Unpin, Write } from "../core/transfer.js";
import type { Reports } from "../diagnostics/reports.js";
import { Facts } from "../flow/facts.js";
import type { Merge } from "../flow/paths.js";
import { type Region, type RegionId, Regions } from "../flow/regions.js";
import type { Passage } from "../flow/routes.js";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import type { TypeId, TypeRow } from "../types/type-rows.js";
import type { Question } from "./question.js";

// How the entries of two paths meet. No entry means all members.
export class Union<Q extends Question> implements Merge<Region, TypeRow>, Passage<Region, TypeRow> {
    private question: mut<Q, question>;
    private reports: mut<Reports, reports>;

    constructor(question: mut<Q>, reports: mut<Reports>) {
        this.question = question;
        this.reports = reports;
    }

    admit(this: mut<Union<Q>>, work: uint32): boolean { return this.question.admit(work, this.reports); }

    merge(this: mut<Union<Q>>, _key: RegionId, left: TypeId | null, right: TypeId | null): TypeId | null {
        if (left === null || right === null || this.reports.stopped()) return null;
        return this.question.union(left, right, this.reports);
    }

    both(this: mut<Union<Q>>, _key: RegionId, path: TypeId, end: TypeId): TypeId {
        return this.question.common(path, end, this.reports);
    }
}

// The place that an operation changes, or that it lends for change. A move takes the value out of it.
class Changed implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly moved: boolean;

    constructor(place: PlaceId, moved: boolean) {
        this.place = place;
        this.moved = moved;
    }
}

// These change no place. What they take and fill is in `core/inputs`. A new operation does not compile before it is in one of
// the two groups.
function untouched(_operation: Copy | Pin | Unpin | Compute | Build | Parts | Call | Control): null { return null; }

function changed(operation: Operation): Changed | null {
    if (is<Write>(operation)) return new Changed(operation.place, false);
    if (is<Move>(operation)) return new Changed(operation.place, true);
    if (is<Borrow>(operation)) return operation.access.mutable() ? new Changed(operation.place, false) : null;
    return untouched(operation);
}

// The index, if the closed types say it.
function indexOf<Q extends Question>(question: mut<Q>, constant: Constant, reports: mut<Reports>): uint32 | null {
    if (is<ScalarConstant>(constant)) return constant.value.bits.low;
    if (!is<StaticConstant>(constant)) return null;
    const value = question.term(constant.term, reports);
    return value === null ? null : value.bits.low;
}

const several: uint32 = 0xffff_ffff;

// The members that are left at each place that a test has asked about.
export class Members {
    facts: Facts<Region, TypeRow>;
    // The places whose entry has ended while a finalizer is open, and where each open finalizer starts in this list.
    written: IdList<Region>;
    private watches: Uint32Vector;
    private regions: Regions;
    private names: TextIndex;
    // One more than the element that each temporary for an index stands for, or `several`.
    private lent: Uint32Vector;

    constructor(slots: uint32) {
        this.facts = new Facts<Region, TypeRow>();
        this.written = new IdList<Region>();
        this.watches = new Uint32Vector(0xffff_ffff);
        this.regions = new Regions();
        this.names = new TextIndex(0xffff_fff0);
        this.lent = zeros(slots);
    }

    watch(this: mut<Members>): void { this.watches.append(this.written.count()); }

    // Returns where the finalizer has started.
    unwatch(this: mut<Members>): uint32 { return this.watches.pop(); }

    private named(this: mut<Members>, parent: RegionId, name: string): RegionId {
        const number = this.names.intern(name);
        if (number === null) throw new Error("Too many names of fields");
        return this.regions.field(parent, number);
    }

    private step<Q extends Question>(this: mut<Members>, question: mut<Q>, constants: Arena<Constant>, parent: RegionId,
        above: TypeId | null, step: Step, reports: mut<Reports>): RegionId {
        // A union and its member are one place.
        if (is<ArmStep>(step)) return parent;
        if (is<FieldStep>(step)) {
            // Nobody changes a constant of a module, so its fields need no names.
            if (above === null) return this.regions.element(parent, step.position);
            const name = question.field(above, step.position);
            return this.named(parent, name);
        }
        if (is<SharedStep>(step)) return this.named(parent, step.name);
        if (is<PayloadStep>(step)) return this.named(parent, "*");
        if (is<ElementStep>(step)) {
            const index = step.index;
            const known = is<Id<Slot>>(index) ? null : indexOf(question, constants.at(index), reports);
            return this.regions.element(parent, known);
        }
        return is<EntryStep>(step) ? this.regions.element(parent, null) : this.regions.target(parent);
    }

    place<Q extends Question>(this: mut<Members>, question: mut<Q>, constants: Arena<Constant>, rows: BodyRows, id: PlaceId,
        reports: mut<Reports>): RegionId {
        const place = rows.places.at(id);
        const root = place.root;
        const lent: uint32 = is<Id<Slot>>(root) ? this.lent.at(root.position) : 0;
        const direct = lent === 0 || lent === several;
        let region = direct ? this.regions.root(is<Id<Slot>>(root) ? root.position * 2 : root.position * 2 + 1) : new Id<Region>(lent - 1);
        let above: TypeId | null = is<Id<Slot>>(root) ? rows.slots.at(root).type : null;
        for (let i: uint32 = 0; i < place.steps.count; i += 1) {
            const step = rows.steps.at(rows.pool.at(place.steps, i));
            if (i !== 0 || direct || !is<TargetStep>(step)) region = this.step(question, constants, region, above, step, reports);
            above = stepType(step);
        }
        return region;
    }

    // Lowering lends an element to a temporary to evaluate it once. In the source there is only the element.
    lend<Q extends Question>(this: mut<Members>, question: mut<Q>, constants: Arena<Constant>, rows: BodyRows,
        operation: Borrow, reports: mut<Reports>): void {
        const slot = operation.result;
        const steps = rows.places.at(operation.place).steps;
        let indexed = false;
        for (let i: uint32 = 0; i < steps.count; i += 1) if (is<ElementStep>(rows.steps.at(rows.pool.at(steps, i)))) indexed = true;
        if (!indexed || !isTemporary(rows.slots.at(slot))) return;
        const place = this.place(question, constants, rows, operation.place, reports);
        const known = this.lent.at(slot.position);
        this.lent.replace(slot.position, known === 0 || known === place.position + 1 ? place.position + 1 : several);
    }

    // The temporary was taken. A later loan can be another one.
    empty(this: mut<Members>, slot: SlotId): void { this.lent.replace(slot.position, 0); }

    // The slot got something else than a loan of an element.
    redefine(this: mut<Members>, slot: SlotId): void {
        if (this.lent.at(slot.position) !== 0) this.lent.replace(slot.position, several);
    }

    // An element whose index is not known has no entry.
    certain(region: RegionId): boolean { return !this.regions.at(region).uncertain; }

    // The slot gets another value, or it loses the one that it has.
    refill<Q extends Question>(this: mut<Members>, question: Q, slot: SlotId, reports: mut<Reports>): void {
        const region = this.regions.rootAt(slot.position * 2);
        if (region !== null) this.end(question, region, false, reports);
    }

    // Ends the entries of the place that the operation itself changes.
    change<Q extends Question>(this: mut<Members>, question: mut<Q>, constants: Arena<Constant>, rows: BodyRows,
        operation: Operation, reports: mut<Reports>): void {
        const change = changed(operation);
        if (change === null) return;
        const steps = rows.places.at(change.place).steps;
        const last: Step | null = steps.count === 0 ? null : rows.steps.at(rows.pool.at(steps, steps.count - 1));
        // A move out of a member empties the union.
        const contents = !change.moved && last !== null && is<ArmStep>(last) && question.single(last.type, reports);
        const region = this.place(question, constants, rows, change.place, reports);
        this.end(question, region, contents, reports);
    }

    // The members of the value that this operation passes on. Null if nothing says less than its type.
    carried<Q extends Question>(this: mut<Members>, question: mut<Q>, constants: Arena<Constant>, rows: BodyRows,
        operation: Operation, reports: mut<Reports>): TypeId | null {
        const place = is<Copy>(operation) ? operation.place : is<Move>(operation) ? operation.place : null;
        if (place !== null) {
            const region = this.place(question, constants, rows, place, reports);
            return this.facts.get(region);
        }
        const value = is<Write>(operation) ? operation.value : is<Widen>(operation) ? operation.value : null;
        const slot = value === null || is<Id<Constant>>(value) ? null : this.regions.rootAt(value.position * 2);
        const known = slot === null ? null : this.facts.get(slot);
        return known === null && is<Widen>(operation) ? question.close(operation.from, reports) : known;
    }

    // The place that got this value has its members.
    install<Q extends Question>(this: mut<Members>, question: mut<Q>, constants: Arena<Constant>, rows: BodyRows,
        operation: Operation, members: TypeId, reports: mut<Reports>): void {
        const slot = resultOf(operation);
        if (slot !== null) {
            const region = this.regions.root(slot.position * 2);
            this.facts.set(region, members);
        }
        if (!is<Write>(operation)) return;
        const steps = rows.places.at(operation.place).steps;
        const last: Step | null = steps.count === 0 ? null : rows.steps.at(rows.pool.at(steps, steps.count - 1));
        // What a guard protects can be another member for whoever holds the lock next.
        if (last !== null && is<PayloadStep>(last)) return;
        const place = this.place(question, constants, rows, operation.place, reports);
        if (this.certain(place)) this.facts.set(place, members);
    }

    private end<Q extends Question>(this: mut<Members>, question: Q, region: RegionId, contents: boolean,
        reports: mut<Reports>): void {
        const reach = this.regions.changed(region, contents);
        if (!question.admit(reach.work, reports)) return;
        for (let i: uint32 = 0; i < reach.places.count(); i += 1) {
            const place = reach.places.at(i);
            this.facts.set(place, null);
            if (this.watches.count() !== 0) this.written.append(place);
        }
    }
}
