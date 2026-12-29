import { MachineTarget, ReplaceValue } from "../../core/operations/machine.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Complete, Widen } from "../../core/operations/build.js";
import { Call } from "../../core/operations/call.js";
import type { Operation } from "../../core/operations/operation.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import { Slot } from "../../core/storage/slot.js";
import { Move, Write } from "../../core/operations/transfer.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { type Duty, dutyFinish, dutyNothing } from "../state/evidence.js";
import { setState, stateOf } from "./holdings.js";
import type { Holdings, Records } from "../places/records.js";
import { full, greater, idle, lesser, loose, type State, type StateId, whole } from "../state/state.js";
import { FieldSubject, type Subject, type SubjectId } from "../state/subjects.js";

// The state of a value of which only the type is known.
export function allowed(duty: Duty): StateId {
    return duty.same(dutyFinish) ? full() : duty.same(dutyNothing) ? idle() : loose();
}

// Somebody else can store another value in the place. Then only the types say what is in it, and in every part of it.
export function rouse(records: mut<Records>, held: mut<Holdings>, place: PlaceId): void {
    const target = records.subjects.target(place);
    if (target === null) {
        return;
    }
    const seen = target.whole ? full() : allowed(records.evidence.duty(records.body.rows.places.at(place).type));
    let open = new IdList<Subject>();
    open.append(target.subject);
    while (open.count() !== 0) {
        const subject = open.pop();
        const state = stateOf(records.subjects, held, subject);
        if (whole(state)) {
            setState(records.subjects, held, subject, greater(state, seen));
        }
        let part = records.subjects.firstBelow(subject);
        while (part !== null) {
            open.append(part);
            part = records.subjects.next(part);
        }
    }
}

// What is known about the value that an operation puts into another place. It is read before the place where the value was is empty.
export class Known {
    private state: StateId;
    // Those parts of the value about which something is known, or in which such a part is. For each one its state and one more than
    // the position of the part around it, or zero.
    private parts: IdList<Subject>;
    private states: IdList<State>;
    private around: Uint32Vector;

    constructor() {
        this.state = full();
        this.parts = new IdList<Subject>();
        this.states = new IdList<State>();
        this.around = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 {
        return this.parts.count();
    }

    read(this: mut<Known>, records: mut<Records>, held: Holdings, row: Operation): void {
        this.state = full();
        this.parts.clear();
        this.states.clear();
        this.around.clear();
        if (is<Write>(row)) {
            const value = row.value;
            this.value(records, held, value);
            if (is<Id<Slot>>(value)) {
                this.inside(records, held, records.subjects.slot(value));
            }
        } else if (is<Widen>(row)) {
            this.value(records, held, row.value);
        } else if (is<Complete>(row)) {
            this.inside(records, held, records.subjects.slot(row.object));
        } else if (is<Move>(row)) {
            this.moved(records, held, row);
        } else if (is<Call>(row)) {
            this.replaced(records, row);
        }
    }

    // The value that was replaced. Another call says nothing about its result.
    private replaced(this: mut<Known>, records: Records, row: Call): void {
        const target = row.target;
        const replacement = is<MachineTarget>(target) ? target.operation : null;
        const view = is<ReplaceValue>(replacement) ? replacement.view : null;
        if (view !== null) {
            this.state = allowed(records.evidence.duty(view));
        }
    }

    // Nobody has to finish a constant.
    private value(this: mut<Known>, records: Records, held: Holdings, value: Taken): void {
        if (is<Id<Slot>>(value)) {
            this.whole(records, held, records.subjects.slot(value));
        } else {
            this.state = idle();
        }
    }

    private moved(this: mut<Known>, records: mut<Records>, held: Holdings, row: Move): void {
        const target = records.subjects.target(row.place);
        if (target === null) {
            return;
        }
        this.whole(records, held, target.subject);
        // The place can be one arm of the union.
        const seen = allowed(records.evidence.duty(records.body.rows.places.at(row.place).type));
        this.state = lesser(this.state, seen);
        if (target.whole) {
            this.inside(records, held, target.subject);
        }
    }

    private whole(this: mut<Known>, records: Records, held: Holdings, subject: SubjectId): void {
        const state = stateOf(records.subjects, held, subject);
        if (whole(state)) {
            this.state = lesser(state, allowed(records.subjects.duty(subject)));
        }
    }

    // The parts come after what is around them.
    private inside(this: mut<Known>, records: Records, held: Holdings, object: SubjectId): void {
        let at = object;
        for (let next: uint32 = 0; true; next += 1) {
            let part = records.subjects.firstBelow(at);
            while (part !== null) {
                const state = stateOf(records.subjects, held, part);
                const useful = !state.same(full()) || records.subjects.firstBelow(part) !== null;
                if (useful && whole(state) && is<FieldSubject>(records.subjects.at(part))) {
                    this.parts.append(part);
                    this.states.append(state);
                    this.around.append(next);
                }
                part = records.subjects.next(part);
            }
            if (next === this.parts.count()) {
                return;
            }
            at = this.parts.at(next);
        }
    }

    // The value is in this place now.
    put(records: mut<Records>, held: mut<Holdings>, target: SubjectId): void {
        if (records.subjects.varies(target)) {
            setState(records.subjects, held, target, this.state);
        }
        let places = new IdList<Subject>();
        for (let position: uint32 = 0; position < this.parts.count(); position += 1) {
            const row: Subject = records.subjects.at(this.parts.at(position));
            if (!is<FieldSubject>(row)) {
                throw new Error("A part of an object is a field");
            }
            const around = this.around.at(position);
            const place = records.subjects.field(around === 0 ? target : places.at(around - 1), row.position);
            places.append(place);
            setState(records.subjects, held, place, this.states.at(position));
        }
    }
}
