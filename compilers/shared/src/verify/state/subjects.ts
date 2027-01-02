import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { type Body, joinedStorage, joinedRelease } from "../../core/bodies/body.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Origin } from "../../core/storage/origin.js";
import { ArmStep, FieldStep, type Place, type PlaceId, type Step } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../../platform/core.js";
import { ownedPassing, type TypeId } from "../../types/rows/type-rows.js";
import { type Duty, dutyFinish, dutyNothing, dutyPlain, dutyRelease, type Evidence } from "./evidence.js";
import { leniency } from "./remainder.js";

// A slot has the same position as its subject.
export class SlotSubject implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly type: TypeId;
    readonly duty: Duty;

    constructor(slot: SlotId, type: TypeId, duty: Duty) {
        this.slot = slot;
        this.type = type;
        this.duty = duty;
    }
}

export class FieldSubject implements ImplicitlyCopyable {
    readonly object: Id<Subject>;
    readonly position: uint32;
    readonly type: TypeId;
    readonly duty: Duty;
    // Null for a field of a record.
    readonly origin: Origin | null;

    constructor(object: Id<Subject>, position: uint32, type: TypeId, duty: Duty, origin: Origin | null) {
        this.object = object;
        this.position = position;
        this.type = type;
        this.duty = duty;
        this.origin = origin;
    }
}

// Whether `first` arrived before `second`. Both are fields of the same unfinished object.
export class ArrivalSubject implements ImplicitlyCopyable {
    readonly first: Id<Subject>;
    readonly second: Id<Subject>;

    constructor(first: Id<Subject>, second: Id<Subject>) {
        this.first = first;
        this.second = second;
    }
}

export type Subject = SlotSubject | FieldSubject | ArrivalSubject;
export type SubjectId = Id<Subject>;

// The subject that contains a place. `whole` is false if the place is only a part that has no state of its own.
export class Target implements ImplicitlyCopyable {
    readonly subject: SubjectId;
    readonly whole: boolean;

    constructor(subject: SubjectId, whole: boolean) {
        this.subject = subject;
        this.whole = whole;
    }
}

// What the end of a value of this type asks for. A template says of an open type that somebody has to finish the value. An instance
// can have a type that is released, so it counts as a release where nobody asks for findings.
export function dutyOf(evidence: Evidence, judges: boolean, type: TypeId): Duty {
    const duty = evidence.duty(type);
    return !judges && duty.same(dutyFinish) ? dutyRelease : duty;
}

export function joinedDuty(ordinary: Duty, joined: uint32): Duty {
    if (joined >= joinedRelease && !ordinary.same(dutyFinish)) {
        return dutyRelease;
    }
    return joined === joinedStorage && ordinary.same(dutyNothing) ? dutyPlain : ordinary;
}

// What a loan refers to is not released here. The closure owns its captures. The body releases only what it replaces.
function slotDuty(slot: Slot, evidence: Evidence, judges: boolean): Duty {
    return slot.content.same(ownedPassing) ? dutyOf(evidence, judges, slot.type) : dutyNothing;
}

export class Subjects {
    private readonly body: borrow<Body, body>;
    private readonly evidence: borrow<Evidence, evidence>;
    private readonly judges: boolean;
    private rows: Arena<Subject>;
    private fields: PairIndex;
    private arrivals: PairIndex;
    // One more than the first subject below each one, and than the next one below the same subject. Zero ends the list.
    private below: Uint32Vector;
    private rest: Uint32Vector;
    // How many parts below each subject are known. A question about all of them costs this much.
    private sizes: Uint32Vector;
    // Only the additional parts. Scopes already counts the slots.
    private scopeSizes: Uint32Vector;

    constructor(body: Body, evidence: Evidence, judges: boolean) {
        let rows = new Arena<Subject>();
        let below = new Uint32Vector(0xffff_ffff);
        let rest = new Uint32Vector(0xffff_ffff);
        let sizes = new Uint32Vector(0xffff_ffff);
        below.extend(body.rows.slots.count());
        rest.extend(body.rows.slots.count());
        sizes.extend(body.rows.slots.count());
        for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
            const id = new Id<Slot>(position);
            const slot: Slot = body.rows.slots.at(id);
            const ordinary = slotDuty(slot, evidence, judges);
            const joined: uint32 = slot.content.owned() ? body.rows.joinedEnd(id) : 0;
            const duty = joinedDuty(ordinary, joined);
            rows.add(new SlotSubject(id, slot.type, duty));
        }
        this.body = body;
        this.evidence = evidence;
        this.judges = judges;
        this.rows = move(rows);
        this.fields = new PairIndex();
        this.arrivals = new PairIndex();
        this.below = move(below);
        this.rest = move(rest);
        this.sizes = move(sizes);
        this.scopeSizes = zeros(body.rows.scopes.count());
    }

    at(id: SubjectId): borrow<Subject, this> {
        return this.rows.at(id);
    }
    count(): uint32 {
        return this.rows.count();
    }

    parts(id: SubjectId): uint32 {
        return this.sizes.at(id.position);
    }

    scopeParts(scope: ScopeId): uint32 {
        return this.scopeSizes.at(scope.position);
    }

    slot(id: SlotId): SubjectId {
        return new Id<Subject>(id.position);
    }

    firstBelow(id: SubjectId): SubjectId | null {
        return listed(this.below.at(id.position));
    }
    next(id: SubjectId): SubjectId | null {
        return listed(this.rest.at(id.position));
    }

    private add(this: mut<Subjects>, row: Subject, over: SubjectId): SubjectId {
        const id = this.rows.add(row);
        const first = this.below.at(over.position);
        this.below.append(0);
        this.rest.append(first);
        this.below.replace(over.position, id.position + 1);
        this.sizes.append(0);
        this.grow(over);
        return id;
    }

    // One part more, also for everything around the subject.
    private grow(this: mut<Subjects>, over: SubjectId): void {
        let at = over;
        while (true) {
            const size = this.sizes.at(at.position);
            this.sizes.replace(at.position, size + 1);
            const row = this.at(at);
            if (is<SlotSubject>(row)) {
                const scope = this.body.rows.slots.at(row.slot).scope.position;
                const parts = this.scopeSizes.at(scope);
                this.scopeSizes.replace(scope, parts + 1);
                return;
            }
            at = is<FieldSubject>(row) ? row.object : row.first;
        }
    }

    field(this: mut<Subjects>, object: SubjectId, position: uint32): SubjectId {
        const known = this.fields.lookup(object.position, position);
        if (known !== null) {
            return new Id<Subject>(known);
        }
        const field = this.evidence.field(this.type(object), position);
        const duty = field.content.same(ownedPassing) ? dutyOf(this.evidence, this.judges, field.type) : dutyNothing;
        const id = this.add(new FieldSubject(object, position, field.type, duty, field.origin), object);
        this.fields.insert(object.position, position, id.position);
        return id;
    }

    // Both are fields of the same object.
    arrival(this: mut<Subjects>, first: SubjectId, second: SubjectId): SubjectId {
        const known = this.arrivals.lookup(first.position, second.position);
        if (known !== null) {
            return new Id<Subject>(known);
        }
        const object = this.object(first);
        const id = this.add(new ArrivalSubject(first, second), object);
        this.arrivals.insert(first.position, second.position, id.position);
        return id;
    }

    // The arrival, if some path has asked for it.
    knownArrival(first: SubjectId, second: SubjectId): SubjectId | null {
        const known = this.arrivals.lookup(first.position, second.position);
        return known === null ? null : new Id<Subject>(known);
    }

    type(id: SubjectId): TypeId {
        const row = this.at(id);
        if (is<SlotSubject>(row)) {
            return row.type;
        }
        return is<FieldSubject>(row) ? row.type : this.type(row.first);
    }

    duty(id: SubjectId): Duty {
        const row = this.at(id);
        if (is<SlotSubject>(row)) {
            return row.duty;
        }
        return is<FieldSubject>(row) ? row.duty : dutyNothing;
    }

    // What the subject needs if nobody has to finish the value in it.
    lenient(id: SubjectId): Duty {
        const duty = this.duty(id);
        return duty.same(dutyFinish) ? leniency(this.evidence, this.type(id)) : duty;
    }

    // The declared obligation of the owner, also when the effects walk counts a finish as a release.
    finishes(id: SubjectId): boolean {
        return !this.duty(id).same(dutyNothing) && this.evidence.duty(this.type(id)).same(dutyFinish);
    }

    // Whether the value can be in an arm of a union that needs less than the type says. The walk for the effects asks this too: a
    // value that is known to need nothing does not fail there.
    varies(id: SubjectId): boolean {
        return !this.duty(id).same(dutyNothing) && this.evidence.armCount(this.type(id)) !== 0;
    }

    fieldCount(id: SubjectId): uint32 {
        return this.evidence.fieldCount(this.type(id));
    }

    // The object around a field, or the subject itself.
    object(id: SubjectId): SubjectId {
        const row = this.at(id);
        return is<FieldSubject>(row) ? row.object : id;
    }

    root(id: SubjectId): SlotId {
        let at = id;
        while (true) {
            const row = this.at(at);
            if (is<SlotSubject>(row)) {
                return row.slot;
            }
            at = is<FieldSubject>(row) ? row.object : row.first;
        }
    }

    // Whether the place is a union with a state, seen as one of its arms.
    payload(id: PlaceId): boolean {
        const steps = this.body.rows.places.at(id).steps;
        let arm = false;
        for (let position: uint32 = 0; position < steps.count; position += 1) {
            const step: Step = this.body.rows.steps.at(this.body.rows.pool.at(steps, position));
            if (is<ArmStep>(step)) {
                arm = true;
            } else if (arm || !is<FieldStep>(step)) {
                return false;
            }
        }
        return arm;
    }

    // Null for a constant of a module, which is always there.
    target(this: mut<Subjects>, id: PlaceId): Target | null {
        const place: Place = this.body.rows.places.at(id);
        const root = place.root;
        if (!is<Id<Slot>>(root)) {
            return null;
        }
        let subject = this.slot(root);
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const step: Step = this.body.rows.steps.at(this.body.rows.pool.at(place.steps, position));
            if (!is<FieldStep>(step)) {
                return new Target(subject, false);
            }
            subject = this.field(subject, step.position);
        }
        return new Target(subject, true);
    }
}

function listed(entry: uint32): SubjectId | null {
    return entry === 0 ? null : new Id<Subject>(entry - 1);
}
