import type { IdList } from "../../../base/identity/list.js";
import type { ActionId, Flag, FlagChange, FlagId } from "../../../core/bodies/release.js";
import type { StartId } from "../../../core/bodies/ways.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import type { borrow, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";
import { Actions, type Retained } from "./exits.js";
import { Flags } from "./flags.js";
import { Regions, type Region } from "./regions.js";

export type { Retained };

// All indices are the body's original ids. Even a start without work has
// its own answer, read with Verified.answer. No route is selected here.
export class Projection {
    private readonly actions: Actions;
    private readonly bits: Flags;
    private readonly regions: Regions;

    constructor(program: Program, bodies: BodyList, body: uint32, retained: List<Retained>) {
        const code = bodies.code(program, body);
        this.actions = new Actions(program, code, retained);
        this.bits = new Flags(code, this.actions);
        this.regions = new Regions(code, this.actions, this.bits);
    }

    work(id: ActionId): boolean { return this.actions.work(id); }
    fails(id: ActionId): boolean { return this.actions.fails(id); }
    matters(id: StartId): boolean { return this.regions.matters(id); }
    flags(scope: ScopeId): borrow<IdList<Flag>, this> { return this.bits.flags(scope); }
    reads(id: FlagId): boolean { return this.actions.reads(id.position); }
    changes(at: StartId | ActionId): borrow<IdList<FlagChange>, this> { return this.bits.changes(at); }
    region(scope: ScopeId): borrow<Region | null, this> { return this.regions.at(scope); }
}

export function project(program: Program, bodies: BodyList, body: uint32, retained: List<Retained>): Projection {
    return new Projection(program, bodies, body, retained);
}
