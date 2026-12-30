import type { Arena } from "../base/identity/arena.js";
import { Id } from "../base/identity/id.js";
import { IdList } from "../base/identity/list.js";
import { TextIndex } from "../base/text/text-index.js";
import { Uint32Vector } from "../base/identity/uint32-vector.js";
import type { BodyRows } from "../core/bodies/body.js";
import { type Build, Widen } from "../core/operations/build.js";
import type { Call } from "../core/operations/call.js";
import type { Compute } from "../core/operations/compute.js";
import { type Constant, ScalarConstant, StaticConstant } from "../core/storage/constant.js";
import type { Control } from "../core/operations/control.js";
import { Fillers } from "../core/bodies/fillers.js";
import { InputRun, type Inputs, resultOf } from "../core/bodies/inputs.js";
import type { Operation } from "../core/operations/operation.js";
import type { Parts } from "../core/operations/parts.js";
import {
    ArmStep,
    ElementStep,
    FieldStep,
    type Place,
    type PlaceId,
    SharedStep,
    type Step,
    stepType,
} from "../core/storage/place.js";
import { isTemporary, Slot, type SlotId } from "../core/storage/slot.js";
import { type Borrow, Copy, Move, type Pin, type Unpin, Write } from "../core/operations/transfer.js";
import type { Reports } from "../diagnostics/reports.js";
import { Facts } from "../flow/facts.js";
import type { Merge } from "../flow/paths.js";
import { type Region, type RegionId, Regions } from "../flow/regions.js";
import type { Passage } from "../flow/routes.js";
import { type borrow, Error, is, type mut, type origins, type uint32 } from "../platform/core.js";
import type { TypeId, TypeRow } from "../types/rows/type-rows.js";
import type { Question } from "./question.js";

// How the entries of two paths meet. No entry means all members.
export class Union<Q extends Question> implements Merge<Region, TypeRow>, Passage<Region, TypeRow> {
    private question: mut<Q, question>;
    private reports: mut<Reports, reports>;

    constructor(question: mut<Q>, reports: mut<Reports>) {
        this.question = question;
        this.reports = reports;
    }

    admit(this: mut<Union<Q>>, work: uint32): boolean {
        return this.question.admit(work, this.reports);
    }

    merge(this: mut<Union<Q>>, _key: RegionId, left: TypeId | null, right: TypeId | null): TypeId | null {
        if (left === null || right === null || this.reports.stopped()) {
            return null;
        }
        return this.question.union(left, right, this.reports);
    }

    both(this: mut<Union<Q>>, _key: RegionId, path: TypeId, end: TypeId): TypeId {
        return this.question.common(path, end, this.reports);
    }
}

// These change no place themselves. What they take and fill is in `core/bodies/inputs`, and `core/bodies/fillers` has the places whose loans
// begin. A new operation does not compile before it is in one of the two groups.
function untouched(_operation: Copy | Borrow | Pin | Unpin | Compute | Build | Parts | Call | Control): null {
    return null;
}

function changed(operation: Operation): PlaceId | null {
    if (is<Write>(operation)) {
        return operation.place;
    }
    if (is<Move>(operation)) {
        return operation.place;
    }
    return untouched(operation);
}

// The index, if the closed types say it.
function indexOf<Q extends Question>(question: mut<Q>, constant: Constant, reports: mut<Reports>): uint32 | null {
    if (is<ScalarConstant>(constant)) {
        return constant.value.bits.word3;
    }
    if (!is<StaticConstant>(constant)) {
        return null;
    }
    const value = question.term(constant.term, reports);
    return value === null || is<string>(value) ? null : value.bits.word3;
}

// The members that are left at each place that a test has asked about.
export class Members {
    private readonly rows: borrow<BodyRows, rows>;
    private readonly constants: borrow<Arena<Constant>, constants>;
    facts: Facts<Region, TypeRow>;
    // The places whose entry has ended while a finalizer is open, and where each open finalizer starts in this list.
    written: IdList<Region>;
    private watches: Uint32Vector;
    private regions: Regions;
    private names: TextIndex;
    private readonly fillers: origins<Fillers, rows>;
    // The places that somebody else can write from the current operation on.
    begun: IdList<Place>;

    constructor(rows: BodyRows, constants: Arena<Constant>) {
        this.rows = rows;
        this.constants = constants;
        this.facts = new Facts<Region, TypeRow>();
        this.written = new IdList<Region>();
        this.watches = new Uint32Vector(0xffff_ffff);
        this.regions = new Regions();
        this.names = new TextIndex(0xffff_fff0);
        this.fillers = new Fillers(rows);
        this.begun = new IdList<Place>();
    }

    watch(this: mut<Members>): void {
        this.watches.append(this.written.count());
    }

    // Returns where the finalizer has started.
    unwatch(this: mut<Members>): uint32 {
        return this.watches.pop();
    }

    private named(this: mut<Members>, parent: RegionId, name: string): RegionId {
        const number = this.names.intern(name);
        if (number === null) {
            throw new Error("Too many names of fields");
        }
        return this.regions.field(parent, number);
    }

    private step<Q extends Question>(
        this: mut<Members>,
        question: mut<Q>,
        parent: RegionId,
        above: TypeId | null,
        step: Step,
        reports: mut<Reports>,
    ): RegionId {
        // A union and its member are one place.
        if (is<ArmStep>(step)) {
            return parent;
        }
        if (is<FieldStep>(step)) {
            // Nobody changes a constant of a module, so its fields need no names.
            if (above === null) {
                return this.regions.element(parent, step.position);
            }
            const name = question.field(above, step.position);
            return this.named(parent, name);
        }
        if (is<SharedStep>(step)) {
            return this.named(parent, step.name);
        }
        if (is<ElementStep>(step)) {
            const index = step.index;
            const known = is<Id<Slot>>(index) ? null : indexOf(question, this.constants.at(index), reports);
            return this.regions.element(parent, known);
        }
        return this.regions.target(parent);
    }

    place<Q extends Question>(this: mut<Members>, question: mut<Q>, id: PlaceId, reports: mut<Reports>): RegionId {
        const place: Place = this.rows.places.at(id);
        const root = place.root;
        // In the source there is only the place that a temporary has lent.
        const loan =
            is<Id<Slot>>(root) && place.steps.count !== 0 && isTemporary(this.rows.slots.at(root))
                ? this.fillers.lent(root)
                : null;
        const direct = loan === null;
        let region =
            loan !== null
                ? this.place(question, loan.place, reports)
                : this.regions.root(is<Id<Slot>>(root) ? root.position * 2 : root.position * 2 + 1);
        let above: TypeId | null = is<Id<Slot>>(root) ? this.rows.slots.at(root).type : null;
        for (let i: uint32 = 0; i < place.steps.count; i += 1) {
            const step: Step = this.rows.steps.at(this.rows.pool.at(place.steps, i));
            // The first step goes through the loan.
            if (i !== 0 || direct) {
                region = this.step(question, region, above, step, reports);
            }
            above = stepType(step);
        }
        return region;
    }

    supplied<Q extends Question>(
        this: mut<Members>,
        question: mut<Q>,
        slot: SlotId,
        reports: mut<Reports>,
    ): TypeId | null {
        const loan = this.fillers.lent(slot);
        const region =
            loan === null ? this.regions.rootAt(slot.position * 2) : this.place(question, loan.place, reports);
        return region === null ? null : this.facts.get(region);
    }

    // An element whose index is not known has no entry.
    certain(region: RegionId): boolean {
        return !this.regions.at(region).uncertain;
    }

    // The slot gets another value, or it loses the one that it has.
    refill<Q extends Question>(this: mut<Members>, question: Q, slot: SlotId, reports: mut<Reports>): void {
        const region = this.regions.rootAt(slot.position * 2);
        if (region !== null) {
            this.end(question, region, false, reports);
        }
    }

    // Finds the places whose loans begin at the operation.
    begins(this: mut<Members>, operation: Operation, inputs: Inputs): void {
        this.fillers.begins(operation, new InputRun(inputs, 0, inputs.count()), this.begun);
    }

    // Ends the entries of the places that the operation changes, and of those that somebody else can change from here on.
    change<Q extends Question>(
        this: mut<Members>,
        question: mut<Q>,
        operation: Operation,
        reports: mut<Reports>,
    ): void {
        for (let i: uint32 = 0; i < this.begun.count(); i += 1) {
            const lent = this.begun.at(i);
            this.lose(question, lent, false, reports);
        }
        const place = changed(operation);
        if (place !== null) {
            this.lose(question, place, is<Move>(operation), reports);
        }
    }

    private lose<Q extends Question>(
        this: mut<Members>,
        question: mut<Q>,
        place: PlaceId,
        moved: boolean,
        reports: mut<Reports>,
    ): void {
        const steps = this.rows.places.at(place).steps;
        const last: Step | null =
            steps.count === 0 ? null : this.rows.steps.at(this.rows.pool.at(steps, steps.count - 1));
        // A move out of a member empties the union.
        const contents = !moved && last !== null && is<ArmStep>(last) && question.single(last.type, reports);
        const region = this.place(question, place, reports);
        this.end(question, region, contents, reports);
    }

    // The members of the value that this operation passes on. Null if nothing says less than its type.
    carried<Q extends Question>(
        this: mut<Members>,
        question: mut<Q>,
        operation: Operation,
        reports: mut<Reports>,
    ): TypeId | null {
        const place = is<Copy>(operation) ? operation.place : is<Move>(operation) ? operation.place : null;
        if (place !== null) {
            const region = this.place(question, place, reports);
            return this.facts.get(region);
        }
        const value = is<Write>(operation) ? operation.value : is<Widen>(operation) ? operation.value : null;
        const slot = value === null || is<Id<Constant>>(value) ? null : this.regions.rootAt(value.position * 2);
        const known = slot === null ? null : this.facts.get(slot);
        return known === null && is<Widen>(operation) ? question.close(operation.from, reports) : known;
    }

    // The place that got this value has its members.
    install<Q extends Question>(
        this: mut<Members>,
        question: mut<Q>,
        operation: Operation,
        members: TypeId,
        reports: mut<Reports>,
    ): void {
        const slot = resultOf(operation);
        if (slot !== null) {
            const region = this.regions.root(slot.position * 2);
            this.facts.set(region, members);
        }
        if (!is<Write>(operation)) {
            return;
        }
        const place = this.place(question, operation.place, reports);
        if (this.certain(place)) {
            this.facts.set(place, members);
        }
    }

    private end<Q extends Question>(
        this: mut<Members>,
        question: Q,
        region: RegionId,
        contents: boolean,
        reports: mut<Reports>,
    ): void {
        const reach = this.regions.changed(region, contents);
        if (!question.admit(reach.work, reports)) {
            return;
        }
        for (let i: uint32 = 0; i < reach.places.count(); i += 1) {
            const place = reach.places.at(i);
            this.facts.set(place, null);
            if (this.watches.count() !== 0) {
                this.written.append(place);
            }
        }
    }
}
