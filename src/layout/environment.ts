import type { Body } from "@core/bodies/body";
import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { Program } from "@program/rows/program";
import type { Releasing } from "@program/targets/releasing";
import type { Verified } from "@core/bodies/verified";
import { ClosureBuild } from "@core/operations/build";
import type { Operation, OperationId, OperationRow } from "@core/operations/operation";
import type { ClosureId } from "@core/storage/key";
import { is, type borrow, type uint32 } from "@platform/core";
import { Stays } from "@program/targets/stays";
import { concat, decimal } from "../platform/format.js";

export function environmentName(id: ClosureId): string { return concat("Captures_", decimal(id.position)); }

export function walks(program: Program, releasing: Releasing, id: ClosureId): boolean {
    const body: borrow<Body> = program.rows.closures.at(id).code.body;
    for (let i: uint32 = 0; i < body.captures.count; i += 1) {
        const slot = body.rows.slots.at(body.rows.pool.at(body.captures, i));
        if (slot.content.owned() && releasing.group(slot.type) !== null) return true;
    }
    return false;
}

// Stays also checks the back edge when the construction is in a loop.
export class Environments {
    private positions: Uint32Vector;

    constructor(code: Verified) {
        const allOperations = code.body.rows.operations.count();
        this.positions = zeros(0);
        for (let i: uint32 = 0; i < allOperations; i += 1) {
            const first: borrow<Operation> = code.body.rows.operations.at(new Id<OperationRow>(i)).operation;
            if (!is<ClosureBuild>(first) || first.captures.count === 0) continue;
            this.positions = zeros(allOperations);
            const stays = new Stays(code.body);
            for (let j = i; j < allOperations; j += 1) {
                const id = new Id<OperationRow>(j);
                const row: borrow<Operation> = code.body.rows.operations.at(id).operation;
                if (!code.reached(id) || !is<ClosureBuild>(row) || row.captures.count === 0) continue;
                if (stays.inside(id)) this.positions.replace(j, 1);
            }
            break;
        }
    }

    inside(id: OperationId): boolean { return this.positions.count() !== 0 && this.positions.at(id.position) !== 0; }
}
