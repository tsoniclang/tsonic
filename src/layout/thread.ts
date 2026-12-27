import type { Selection } from "@program/targets/selection/selection";
import type { Program } from "@program/rows/program";
import { SharedOwners } from "@program/targets/shared-owners";
import type { TypeId } from "@types/rows/type-rows";

// Decides how the owners of a `Shared` are counted.
export class Threads {
    private readonly owners: SharedOwners;

    constructor(program: Program, selection: Selection) { this.owners = new SharedOwners(program, selection); }

    // Whether an owner of a block with this payload can reach another thread.
    atomic(payload: TypeId): boolean { return this.owners.cross(payload); }
}
