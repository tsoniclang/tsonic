import { Arena } from "../base/arena.js";
import { Table } from "../base/table.js";
import { type ImplicitlyCopyable, move, type owned } from "../platform/core.js";
import type { Body } from "./body.js";
import type { ScopeMark } from "./marks.js";
import type { OperationRow } from "./operation.js";
import { Pool } from "./pool.js";
import type { Continuation, Flag, FlagChange, LivePlace, ReleaseList, ReleaseListId, ReleaseStep, ScopeExit } from "./release.js";
import type { Run } from "./run.js";

export class OperationFacts implements ImplicitlyCopyable {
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

    constructor(fails: boolean, completes: boolean, previous: ReleaseListId | null, live: Run<LivePlace>, continuations: Run<Continuation>) {
        this.fails = fails;
        this.completes = completes;
        this.previous = previous;
        this.live = live;
        this.continuations = continuations;
    }
}

export class Facts {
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
}
