import type { Verified } from "@core/bodies/verified";
import { Always, type Release, type Action, Select, RunEnd } from "@core/bodies/release";
import type { Program } from "@program/rows/program";
import { Loop, Protect } from "@core/operations/control";
import { Borrow, Copy, Move, Write } from "@core/operations/transfer";
import type { Slot } from "@core/storage/slot";
import type { borrow, ImplicitlyCopyable } from "@platform/core";
import { IdList } from "@base/identity/list";
import { zeros } from "@base/identity/uint32-vector";
import { Id } from "@base/identity/id";
import type { Body } from "@core/bodies/body";
import type { OperationRow } from "@core/operations/operation";
import type { SlotId } from "@core/storage/slot";
import { is, type uint32 } from "@platform/core";
export class ConstructionPlan implements ImplicitlyCopyable {
    readonly object: SlotId | null;
    readonly fields: uint32;
    readonly assembled: boolean;

    constructor(code: Verified, program: Program, object: SlotId | null) {
        this.object = object;
        const count = object === null ? null : separate(code, program, object);
        this.assembled = count !== null;
        this.fields = count === null ? 0 : count;
    }
}

// Select guards the path to RunEnd even when that individual end is Always.
// Follow only the alternatives. The continuation after a Select is unconditional.
function conditionalEnd(code: Verified, object: SlotId): boolean {
    let paths = new IdList<Action>();
    for (let i: uint32 = 0; i < code.actionCount(); i += 1) {
        const work = code.action(new Id<Action>(i)).work;
        if (is<Select>(work)) {
            const yes = work.yes;
            const no = work.no;
            if (yes !== null) {
                paths.append(yes);
            }
            if (no !== null) {
                paths.append(no);
            }
        }
    }
    if (paths.count() === 0) {
        return false;
    }
    let seen = zeros(code.actionCount());
    while (paths.count() !== 0) {
        const id = paths.pop();
        if (seen.at(id.position) !== 0) {
            continue;
        }
        seen.replace(id.position, 1);
        const action = code.action(id);
        const work = action.work;
        if (is<RunEnd>(work)) {
            const root = code.body.place(code.release(work.step).place).root;
            if (is<Id<Slot>>(root) && root.same(object)) {
                return true;
            }
        }
        const next = action.then;
        if (next !== null) {
            paths.append(next);
        }
    }
    return false;
}

// A field projection can already use its final local. A receiver passed as
// a whole needs contiguous storage. Planned releases can likewise consume
// the entire receiver on the edge immediately after its last field write.
function separate(code: Verified, program: Program, object: SlotId): uint32 | null {
    const body: borrow<Body> = code.body;
    const type = body.slot(object).type;
    for (let i: uint32 = 0; i < code.releaseCount(); i += 1) {
        const release = code.release(new Id<Release>(i));
        if (is<Always>(release.when)) {
            continue;
        }
        const root = body.place(release.place).root;
        if (is<Id<Slot>>(root) && root.same(object)) {
            return null;
        }
    }
    if (conditionalEnd(code, object)) {
        return null;
    }
    const fields = program.fieldsOf(type);
    if (fields === null) {
        return null;
    }
    const allOperations = body.operationCount();
    for (let i: uint32 = 0; i < allOperations; i += 1) {
        const op = body.row(new Id<OperationRow>(i)).operation;
        // Branches can initialize the same field locals on separate arms.
        // The release test above excludes conditional field obligations.
        if (is<Loop | Protect>(op)) {
            return null;
        }
        if (!is<Borrow>(op) && !is<Copy>(op) && !is<Move>(op) && !is<Write>(op)) {
            continue;
        }
        const id = is<Borrow>(op) ? op.place : is<Copy>(op) ? op.place : is<Move>(op) ? op.place : op.place;
        const path = body.place(id);
        const root = path.root;
        if (is<Id<Slot>>(root) && root.same(object) && path.steps.count === 0) {
            return null;
        }
    }
    return fields.count;
}
