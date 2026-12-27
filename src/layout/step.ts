import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import type { ClosureKey } from "@core/storage/key";
import type { Slot } from "@core/storage/slot";
import type { borrow, mut, uint32 } from "@platform/core";
import type { Reached } from "@program/targets/callers";
import type { DemandIndex } from "@program/rows/demand";
import type { Program } from "@program/rows/program";
import { kindArray, kindGuard, kindList, kindMap, kindShared } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { ownStruct } from "./class.js";
import type { Releasing } from "./release.js";
import { dispatched, onlyArm } from "./union.js";

// The type of the values in a container that the runtime releases one by one, or null.
export function insideOf(program: Program, type: TypeId): TypeId | null {
    const arm = onlyArm(program, type);
    if (arm !== null) return arm;
    const kind = program.types.kind(type);
    if (kind.same(kindMap)) return program.types.argument(type, 1);
    return kind.same(kindList) || kind.same(kindArray) || kind.same(kindShared) ? program.types.argument(type, 0) : null;
}

// The types that are released by steps: because their depth is not limited, because they are containers in containers, or
// because they are containers of values whose release needs the loop. All others have a release that is called.
export class Steps {
    // By type: its number, or zero.
    private numbers: Uint32Vector;
    private last: uint32;

    // `tasks` and `kept` say what needs the loop.
    constructor(program: Program, releasing: Releasing, demand: DemandIndex, tasks: Reached, kept: Reached) {
        this.numbers = zeros(program.types.count());
        this.last = 0;
        let marks = zeros(program.types.count());
        for (let position: uint32 = 0; position < marks.count(); position += 1) {
            const type = new Id<TypeRow>(position);
            if (!program.types.at(type).open && releasing.has(type) && releasing.group(type) !== null) marks.replace(position, 1);
        }
        // Each of the two rules can give the other one something to do.
        const needs = new Needs(tasks, kept);
        while (around(program, releasing, demand, needs, marks) || beside(program, releasing, marks)) {}
        for (let position: uint32 = 0; position < marks.count(); position += 1) {
            if (marks.at(position) === 0) continue;
            this.last += 1;
            this.numbers.replace(position, this.last);
        }
    }

    // Null for a type whose release is a call.
    at(type: TypeId): uint32 | null {
        const number = this.numbers.at(type.position);
        return number === 0 ? null : number;
    }

    any(): boolean { return this.last !== 0; }
}

// What says which releases need the loop.
class Needs {
    readonly tasks: borrow<Reached, tasks>;
    readonly kept: borrow<Reached, kept>;

    constructor(tasks: Reached, kept: Reached) {
        this.tasks = tasks;
        this.kept = kept;
    }

    has(type: TypeId): boolean { return this.tasks.release(type) || this.kept.release(type); }
}

// Marks the containers of values that the runtime cannot release by a call, and these values. Gives whether there was one.
function around(program: Program, releasing: Releasing, demand: DemandIndex, needs: Needs, marks: mut<Uint32Vector>): boolean {
    let found = false;
    for (let position: uint32 = 0; position < program.types.count(); position += 1) {
        const type = new Id<TypeRow>(position);
        if (program.types.at(type).open || !releasing.requiresPlan(type)) continue;
        const inside = insideOf(program, type);
        if (inside === null || !releasing.has(inside)) continue;
        // A surrounding container or an environment can have marked only
        // the outer step. Its payload still needs a way to end.
        if (marks.at(inside.position) !== 0 && marks.at(position) !== 0) continue;
        if (marks.at(inside.position) === 0 && !needs.has(inside) && releaseMethod(program, releasing, demand, inside)) continue;
        marks.replace(position, 1);
        marks.replace(inside.position, 1);
        found = true;
    }
    return found;
}

// Marks the planned captures beside one that is marked: a call would come before the steps of the captures in front of it. Gives
// whether there was one.
function beside(program: Program, releasing: Releasing, marks: mut<Uint32Vector>): boolean {
    let found = false;
    for (let position: uint32 = 0; position < program.closures(); position += 1) {
        const body: borrow<Body> = program.closure(new Id<ClosureKey>(position)).code.body;
        let some = false;
        for (let place: uint32 = 0; place < body.captures.count; place += 1) {
            const slot = body.slot(body.at<Slot>(body.captures, place));
            some = some || (slot.content.owned() && marks.at(slot.type.position) !== 0);
        }
        for (let place: uint32 = 0; some && place < body.captures.count; place += 1) {
            const slot = body.slot(body.at<Slot>(body.captures, place));
            if (!slot.content.owned() || !releasing.has(slot.type) || marks.at(slot.type.position) !== 0) continue;
            marks.replace(slot.type.position, 1);
            found = true;
        }
    }
    return found;
}

// A struct whose fields end natively has no generated release method.
export function releaseMethod(program: Program, releasing: Releasing, demand: DemandIndex, type: TypeId): boolean {
    if (!releasing.requiresPlan(type) || releasing.group(type) !== null) return false;
    if (ownStruct(program, type)) return demand.release(type);
    const kind = program.types.kind(type);
    return dispatched(kind) || kind.same(kindGuard);
}
