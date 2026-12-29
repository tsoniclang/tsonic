// Part 24 §2. A selected function table can have no environment even
// though the checked program contains other closures of the same type.
import { Id } from "../../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../../base/identity/uint32-vector.js";
import { move, type mut, type uint32 } from "../../../platform/core.js";
import { kindBlock, kindCallable } from "../../../types/domains/domains.js";
import type { TypeId, TypeRow } from "../../../types/rows/type-rows.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";
import type { Outside } from "../../types/outside.js";
import { copiedHandle, type TypeContents } from "../../types/type-contents.js";
import type { Dispatch } from "./dispatch.js";

function proven(program: Program, bodies: BodyList, dispatch: Dispatch, outside: Outside): Uint32Vector {
    // Zero has no supplier, one only empty suppliers, two needs an environment.
    let suppliers = zeros(dispatch.nodes.count);
    for (let i: uint32 = 0; i < dispatch.count(); i += 1) {
        const source = dispatch.source(i);
        const target = dispatch.target(i);
        if (suppliers.at(target) === 2) {
            continue;
        }
        const empty =
            source < bodies.instances ||
            (source < bodies.count && bodies.code(program, source).body.captures.count === 0);
        suppliers.replace(target, empty ? 1 : 2);
    }
    let empty = zeros(program.types.count());
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        const type = new Id<TypeRow>(i);
        if (program.types.open(type)) {
            continue;
        }
        // A block is empty on release. A copied handle never owns the payload.
        if (program.types.kind(type).same(kindBlock) || copiedHandle(program, type)) {
            empty.replace(i, 1);
        }
        if (!program.types.kind(type).same(kindCallable) || outside.gives(type)) {
            continue;
        }
        if (suppliers.at(dispatch.nodes.value(type)) === 1) {
            empty.replace(i, 1);
        }
    }
    return move(empty);
}

export class SelectedEnds {
    private readonly empty: Uint32Vector;
    private readonly work: Uint32Vector;
    private readonly failures: Uint32Vector;

    constructor(program: Program, bodies: BodyList, contents: TypeContents, dispatch: Dispatch, outside: Outside) {
        const empty = proven(program, bodies, dispatch, outside);
        const count = program.types.count();
        let work = zeros(count);
        let failures = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (empty.at(i) !== 0) {
                continue;
            }
            const type = new Id<TypeRow>(i);
            if (contents.directVisible(type)) {
                work.replace(i, 1);
            }
            if (contents.directFailure(type)) {
                failures.replace(i, 1);
            }
        }
        contents.owned().spreadExcept(work, empty);
        contents.owned().spreadExcept(failures, empty);
        this.empty = move(empty);
        this.work = move(work);
        this.failures = move(failures);
    }

    environmentFree(type: TypeId): boolean {
        return this.empty.at(type.position) !== 0;
    }
    visible(type: TypeId): boolean {
        return this.work.at(type.position) !== 0;
    }
    throws(type: TypeId): boolean {
        return this.failures.at(type.position) !== 0;
    }

    spread(contents: TypeContents, active: mut<Uint32Vector>): void {
        contents.owned().spreadExcept(active, this.empty);
    }
}
