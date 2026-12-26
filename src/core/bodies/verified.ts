import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Table } from "../../base/identity/table.js";
import { type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { Body } from "./body.js";
import { wholeSlot } from "./fillers.js";
import type { ClosureId, ClosureKey } from "../storage/key.js";
import type { PlaceId } from "../storage/place.js";
import type { SlotId } from "../storage/slot.js";
import type { ScopeMark } from "../storage/marks.js";
import type { OperationId, OperationRow } from "../operations/operation.js";
import { Pool } from "../storage/pool.js";
import type { Continuation, Flag, FlagChange, LivePlace, ReleaseList, ReleaseListId, ReleaseStep, ScopeExit } from "./release.js";
import type { Run } from "../storage/run.js";

// How control can go on from an operation. One that is reached can still have no way, like a call that never ends.
export class Outcome implements ImplicitlyCopyable {
    readonly reached: boolean;
    readonly fails: boolean;
    readonly completes: boolean;
    // The body can be closed while it waits here.
    readonly closes: boolean;

    constructor(reached: boolean, fails: boolean, completes: boolean, closes: boolean) {
        this.reached = reached;
        this.fails = fails;
        this.completes = completes;
        this.closes = closes;
    }
}

export class OperationFacts implements ImplicitlyCopyable {
    readonly reached: boolean;
    // The effects of a called function are included.
    readonly fails: boolean;
    // Control can reach what follows the operation.
    readonly completes: boolean;
    // What a `Write` releases before it stores.
    readonly previous: ReleaseListId | null;
    // What lives across an `Await` or a `Yield`.
    readonly live: Run<LivePlace>;
    // What waits for the finalizer of a `Protect`.
    readonly continuations: Run<Continuation>;

    constructor(outcome: Outcome, previous: ReleaseListId | null, live: Run<LivePlace>, continuations: Run<Continuation>) {
        this.reached = outcome.reached;
        this.fails = outcome.fails;
        this.completes = outcome.completes;
        this.previous = previous;
        this.live = live;
        this.continuations = continuations;
    }
}

// The supplier of a function whose release is known not to fail. A named function has no environment.
export class FunctionEnd implements ImplicitlyCopyable {
    readonly closure: ClosureId | null;

    constructor(closure: ClosureId | null) { this.closure = closure; }
}

export class FunctionEnds {
    // Zero for no proof, one for a function without an environment, otherwise two more than the closure.
    private rows: Uint32Vector;

    constructor() { this.rows = new Uint32Vector(0xffff_ffff); }

    note(this: mut<FunctionEnds>, slot: SlotId, known: FunctionEnd): void {
        this.rows.extend(slot.position + 1);
        this.rows.replace(slot.position, known.closure === null ? 1 : known.closure.position + 2);
    }

    at(slot: SlotId): FunctionEnd | null {
        if (slot.position >= this.rows.count()) return null;
        const row = this.rows.at(slot.position);
        if (row === 0) return null;
        return new FunctionEnd(row === 1 ? null : new Id<ClosureKey>(row - 2));
    }
}

export class Facts {
    ends: FunctionEnds;
    operations: Table<OperationRow, OperationFacts>;
    // Nothing changes the place of this `Copy` before the call that gets the copy is over. So the call can get the place itself.
    spare: Table<OperationRow, boolean>;
    scopes: Table<ScopeMark, Run<ScopeExit>>;
    exits: Arena<ScopeExit>;
    releases: Arena<ReleaseStep>;
    lists: Arena<ReleaseList>;
    flags: Arena<Flag>;
    changes: Arena<FlagChange>;
    continuations: Arena<Continuation>;
    live: Arena<LivePlace>;
    pool: Pool;
    // Whether a call of the body can end with an error, of an operation or of a release.
    fails: boolean;

    constructor() {
        this.ends = new FunctionEnds();
        this.fails = false;
        this.operations = new Table<OperationRow, OperationFacts>();
        this.spare = new Table<OperationRow, boolean>();
        this.scopes = new Table<ScopeMark, Run<ScopeExit>>();
        this.exits = new Arena<ScopeExit>();
        this.releases = new Arena<ReleaseStep>();
        this.lists = new Arena<ReleaseList>();
        this.flags = new Arena<Flag>();
        this.changes = new Arena<FlagChange>();
        this.continuations = new Arena<Continuation>();
        this.live = new Arena<LivePlace>();
        this.pool = new Pool();
    }
}

// Only verify creates one. Evaluation, instances and `Program` accept nothing else.
export class Verified {
    readonly body: Body;
    readonly facts: Facts;

    constructor(body: owned<Body>, facts: owned<Facts>) {
        this.body = move(body);
        this.facts = move(facts);
    }

    reached(id: OperationId): boolean { return this.facts.operations.at(id).reached; }

    // The first reached row at or after start. A call that never returns is still reached.
    nextReached(start: uint32): OperationId | null {
        for (let position = start; position < this.facts.operations.count(); position += 1) {
            const id = new Id<OperationRow>(position);
            if (this.reached(id)) return id;
        }
        return null;
    }

    // A field, an element or a place behind a loan has no proof for the whole slot.
    end(place: PlaceId): FunctionEnd | null {
        const slot = wholeSlot(this.body.rows, place);
        return slot === null ? null : this.facts.ends.at(slot);
    }
}
