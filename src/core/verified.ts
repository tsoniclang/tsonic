import { Arena } from "../base/arena.js";
import { Table } from "../base/table.js";
import { type ImplicitlyCopyable, move, type owned } from "../platform/core.js";
import type { Body } from "./body.js";
import type { ScopeMark } from "./marks.js";
import type { OperationRow } from "./operation.js";
import { Pool } from "./pool.js";
import type { Continuation, Flag, FlagChange, LivePlace, ReleaseList, ReleaseListId, ReleaseStep, ScopeExit } from "./release.js";
import type { Run } from "./run.js";

// How control can leave an operation.
export class WaysOut implements ImplicitlyCopyable {
    readonly fails: boolean;
    readonly completes: boolean;
    readonly spills: boolean;

    constructor(fails: boolean, completes: boolean, spills: boolean) {
        this.fails = fails;
        this.completes = completes;
        this.spills = spills;
    }
}

export class OperationFacts implements ImplicitlyCopyable {
    // The effects of a called function are included.
    readonly fails: boolean;
    // Control can reach what follows the operation.
    readonly completes: boolean;
    // Something that the operation releases by itself can end with an error, as far as the types say.
    readonly spills: boolean;
    // What a `Write` releases before it stores.
    readonly previous: ReleaseListId | null;
    // What lives across an `Await` or a `Yield`.
    readonly live: Run<LivePlace>;
    // What waits for the finalizer of a `Protect`.
    readonly continuations: Run<Continuation>;

    constructor(ends: WaysOut, previous: ReleaseListId | null, live: Run<LivePlace>, continuations: Run<Continuation>) {
        this.fails = ends.fails;
        this.completes = ends.completes;
        this.spills = ends.spills;
        this.previous = previous;
        this.live = live;
        this.continuations = continuations;
    }
}

export class Facts {
    operations: Table<OperationRow, OperationFacts>;
    scopes: Table<ScopeMark, Run<ScopeExit>>;
    exits: Arena<ScopeExit>;
    releases: Arena<ReleaseStep>;
    lists: Arena<ReleaseList>;
    flags: Arena<Flag>;
    changes: Arena<FlagChange>;
    continuations: Arena<Continuation>;
    live: Arena<LivePlace>;
    pool: Pool;

    constructor() {
        this.operations = new Table<OperationRow, OperationFacts>();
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
}
