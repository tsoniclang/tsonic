import type { IdList } from "../../../base/identity/list.js";
import {
    type ActionId,
    Always,
    type Flag,
    type FlagChange,
    type FlagId,
    Impossible,
    RunEnd,
    type StartId,
} from "../../../core/bodies/release.js";
import { wholeSlot } from "../../../core/bodies/fillers.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { ScopeId } from "../../../core/storage/marks.js";
import { type borrow, is, type uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import { BodyList } from "../../rows/body-list.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";
import { Actions, type Retained } from "./exits.js";
import { Flags, Initializations } from "./flags.js";
import { Regions, type Region } from "./regions.js";

export type { Retained };

// A complete owner step already proves presence at this point, including after a repair.
// Keep it at its place in the route. A different occurrence needs its own answer.
export function wholeEnd(code: Verified, id: ActionId): SlotId | null {
    const action = code.action(id);
    const work = action.work;
    if (!is<RunEnd>(work) || !is<Impossible>(action.failure)) {
        return null;
    }
    const end = code.release(work.step);
    if (!is<Always>(end.when)) {
        return null;
    }
    const slot = wholeSlot(code.body, end.place);
    if (slot === null) {
        return null;
    }
    const row = code.body.slot(slot);
    return row.content.owned() && row.type.same(end.type) ? slot : null;
}

// All indices are the body's original ids. Even a start without work has
// its own answer, read with Verified.answer. No route is selected here.
export class Projection {
    private readonly actions: Actions;
    private readonly bits: Flags;
    private readonly regions: Regions;

    constructor(program: Program, scope: BodyList | Facts, body: uint32, retained: List<Retained>) {
        const bodies: borrow<BodyList> = is<BodyList>(scope) ? scope : scope.bodies;
        const code = bodies.code(program, body);
        if (is<BodyList>(scope) || !scope.index.body(body)) {
            this.actions = new Actions(program, code, retained, null);
        } else {
            this.actions = new Actions(program, code, retained, scope);
        }
        this.bits = new Flags(code, this.actions, new Initializations(code));
        this.regions = new Regions(code, this.actions, this.bits);
    }

    work(id: ActionId): boolean {
        return this.actions.work(id);
    }
    fails(id: ActionId): boolean {
        return this.actions.fails(id);
    }
    matters(id: StartId): boolean {
        return this.regions.matters(id);
    }
    flags(scope: ScopeId): borrow<IdList<Flag>, this> {
        return this.bits.flags(scope);
    }
    reads(id: FlagId): boolean {
        return this.actions.reads(id.position);
    }
    changes(at: StartId | ActionId): borrow<IdList<FlagChange>, this> {
        return this.bits.changes(at);
    }
    region(scope: ScopeId): borrow<Region | null, this> {
        return this.regions.at(scope);
    }
}

export function project(program: Program, scope: BodyList | Facts, body: uint32, retained: List<Retained>): Projection {
    return new Projection(program, scope, body, retained);
}
