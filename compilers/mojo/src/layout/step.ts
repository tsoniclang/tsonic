import { carrierBlock } from "@types/rows/carrier";
import type { Definitions } from "@program/targets/definitions";
import type { Input } from "@core/storage/signature";
import type { borrow, mut, uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { ClosureKey } from "@core/storage/key";
import type { Selection } from "@program/targets/publication/select";
import type { DemandIndex } from "@program/rows/demand";
import type { Program } from "@program/rows/program";
import { kindArray, kindList } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { fieldRun, ownStruct, genericClass, openField } from "./class.js";
import type { Releasing } from "./release.js";
import { dispatched, onlyArm } from "./union.js";

// The type of the values in a container that the runtime releases one by one, or null.
export function insideOf(program: Program, type: TypeId): TypeId | null {
    const arm = onlyArm(program, type);
    if (arm !== null) {
        return arm;
    }
    const kind = program.types.kind(type);
    return kind.same(kindList) || kind.same(kindArray) ? program.types.argument(type, 0) : null;
}

// The types that are released by steps: because their depth is not limited, because they are containers in containers, or
// because they are containers of values whose release needs the loop. All others have a release that is called.
export class Steps {
    // By type: its number, or zero.
    private numbers: Uint32Vector;
    private last: uint32;

    constructor(program: Program, releasing: Releasing, selection: Selection, source: Definitions) {
        this.numbers = zeros(program.types.count());
        this.last = 0;
        let marks = zeros(program.types.count());
        for (let position: uint32 = 0; position < marks.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (program.types.open(type) || !releasing.has(type)) {
                continue;
            }
            const executor =
                selection.facts.needsExecutorRelease(type) &&
                (genericClass(program, type) || source.record(type) !== null);
            if (releasing.group(type) !== null || executor) {
                marks.replace(position, 1);
            }
        }
        // A marked application can require a step for its family, its containers and its siblings.
        let selected = new FamilySteps(program);
        while (
            families(program, releasing, source, marks, selected) ||
            around(program, releasing, selection, marks) ||
            beside(program, releasing, selection, marks)
        ) {}
        for (let position: uint32 = 0; position < marks.count(); position += 1) {
            if (marks.at(position) === 0) {
                continue;
            }
            this.last += 1;
            this.numbers.replace(position, this.last);
        }
    }

    // Null for a type whose release is a call.
    at(type: TypeId): uint32 | null {
        const number = this.numbers.at(type.position);
        return number === 0 ? null : number;
    }

    any(): boolean {
        return this.last !== 0;
    }
}

class FamilySteps {
    classes: Uint32Vector;
    records: Uint32Vector;
    constructor(program: Program) {
        this.classes = zeros(program.types.count());
        this.records = zeros(program.types.count());
    }
}

// A release on one struct cannot select a concrete executor or the closed step of its first field.
function families(
    program: Program,
    releasing: Releasing,
    source: Definitions,
    marks: mut<Uint32Vector>,
    selected: mut<FamilySteps>,
): boolean {
    let changed = false;
    for (let i: uint32 = 0; i < marks.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (!releasing.requiresPlan(type) || program.types.open(type)) {
            continue;
        }
        const record = source.record(type);
        if (record === null && !genericClass(program, type)) {
            continue;
        }
        const owner = record === null ? program.types.nominalOwner(type).position : record.pattern.position;
        if ((record === null ? selected.classes.at(owner) : selected.records.at(owner)) === 0) {
            let stepped = marks.at(i) !== 0;
            const fields = fieldRun(program, type);
            for (let j: uint32 = 0; !stepped && j < fields.count; j += 1) {
                const field = program.field(program.at(fields, j));
                const declared = openField(program, source, type, j);
                if (!field.content.owned() || declared === null || !program.types.open(declared)) {
                    continue;
                }
                const carrier = program.types.carrier(field.type);
                stepped =
                    marks.at(field.type.position) !== 0 ||
                    (carrier !== null && carrier.kind.same(carrierBlock) && marks.at(carrier.element.position) !== 0);
            }
            if (!stepped) {
                continue;
            }
            if (record === null) {
                selected.classes.replace(owner, 1);
            } else {
                selected.records.replace(owner, 1);
            }
            changed = true;
        }
        if (marks.at(i) === 0) {
            marks.replace(i, 1);
            changed = true;
        }
    }
    return changed;
}

// Marks the containers of values that the runtime cannot release by a call, and these values. Gives whether there was one.
function around(program: Program, releasing: Releasing, selection: Selection, marks: mut<Uint32Vector>): boolean {
    let found = false;
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (program.types.at(type).open || !releasing.requiresPlan(type)) {
            continue;
        }
        const inside = insideOf(program, type);
        if (inside === null || !releasing.has(inside)) {
            continue;
        }
        // A surrounding container or an environment can have marked only
        // the outer step. Its payload still needs a way to end.
        if (marks.at(inside.position) !== 0 && marks.at(position) !== 0) {
            continue;
        }
        if (
            marks.at(inside.position) === 0 &&
            !selection.facts.needsExecutorRelease(inside) &&
            releaseMethod(program, releasing, selection.facts.index, inside)
        ) {
            continue;
        }
        marks.replace(position, 1);
        marks.replace(inside.position, 1);
        found = true;
    }
    return found;
}

// Marks the planned captures beside one that is marked: a call would come before the steps of the captures in front of it. Gives
// whether there was one.
function beside(program: Program, releasing: Releasing, selection: Selection, marks: mut<Uint32Vector>): boolean {
    let found = false;
    for (let position: uint32 = 0; position < program.closures(); position += 1) {
        const key = new Id<ClosureKey>(position);
        const index = selection.facts.bodies.closure(key);
        if (!selection.facts.index.body(index)) {
            continue;
        }
        const fields: borrow<List<Input>> = selection.environment(key);
        let some = false;
        for (let place: uint32 = 0; place < rowCount(fields); place += 1) {
            const slot = rowAt(fields, place);
            some = some || (slot.content.owned() && marks.at(slot.type.position) !== 0);
        }
        for (let place: uint32 = 0; some && place < rowCount(fields); place += 1) {
            const slot = rowAt(fields, place);
            if (!slot.content.owned() || !releasing.has(slot.type) || marks.at(slot.type.position) !== 0) {
                continue;
            }
            marks.replace(slot.type.position, 1);
            found = true;
        }
    }
    return found;
}

// A struct whose fields end natively has no generated release method.
export function releaseMethod(program: Program, releasing: Releasing, demand: DemandIndex, type: TypeId): boolean {
    if (!releasing.requiresPlan(type) || releasing.group(type) !== null) {
        return false;
    }
    if (ownStruct(program, type)) {
        // The definition of a generic class must satisfy its trait even without a direct call.
        return demand.release(type) || genericClass(program, type);
    }
    const kind = program.types.kind(type);
    return dispatched(kind);
}
