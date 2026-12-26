import { Id } from "@base/identity/id";
import { zeros, type Uint32Vector } from "@base/identity/uint32-vector";
import type { Verified } from "@core/bodies/verified";
import { ClosureBuild } from "@core/operations/build";
import type { OperationId, OperationRow } from "@core/operations/operation";
import type { ClosureId } from "@core/storage/key";
import { is, type uint32 } from "@platform/core";
import { Stays } from "@program/targets/stays";
import { concat, decimal } from "../platform/format.js";

export function environmentName(id: ClosureId): string { return concat("Captures_", decimal(id.position)); }

// Stays also checks the back edge when the construction is in a loop.
export class Environments {
    private positions: Uint32Vector;

    constructor(code: Verified) {
        const count = code.body.rows.operations.count();
        this.positions = zeros(0);
        for (let i: uint32 = 0; i < count; i += 1) {
            const first = code.body.rows.operations.at(new Id<OperationRow>(i)).operation;
            if (!is<ClosureBuild>(first) || first.captures.count === 0) continue;
            this.positions = zeros(count);
            const stays = new Stays(code.body);
            for (let j = i; j < count; j += 1) {
                const id = new Id<OperationRow>(j);
                const row = code.body.rows.operations.at(id).operation;
                if (!code.reached(id) || !is<ClosureBuild>(row) || row.captures.count === 0) continue;
                if (stays.inside(id)) this.positions.replace(j, 1);
            }
            break;
        }
    }

    inside(id: OperationId): boolean { return this.positions.count() !== 0 && this.positions.at(id.position) !== 0; }
}
