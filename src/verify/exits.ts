import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Edge } from "../core/edge.js";
import type { ScopeId } from "../core/marks.js";
import { type ReleaseStep, ScopeExit } from "../core/release.js";
import type { Run } from "../core/run.js";
import type { Facts } from "../core/verified.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../platform/list.js";

class ExitRow implements ImplicitlyCopyable {
    readonly exit: ScopeExit;
    // Another way out of the same scope from the same operation.
    readonly other: uint32 | null;

    constructor(exit: ScopeExit, other: uint32 | null) {
        this.exit = exit;
        this.other = other;
    }
}

// One row for each scope and each edge out of it.
export class Exits {
    // By scope and operation.
    private index: PairIndex;
    private rows: List<ExitRow>;

    constructor() {
        this.index = new PairIndex();
        this.rows = createList<ExitRow>();
    }

    // A later round of a loop replaces what an earlier one has said.
    record(this: mut<Exits>, scope: ScopeId, edge: Edge, releases: Run<ReleaseStep>): void {
        const exit = new ScopeExit(scope, edge, releases);
        const next = rowCount(this.rows);
        const first = this.index.insert(scope.position, edge.operation.position, next);
        let found = first;
        let previous: uint32 | null = null;
        while (found !== null) {
            const row: ExitRow = rowAt(this.rows, found);
            if (row.exit.edge.way.same(edge.way)) {
                exchangeRow(this.rows, found, new ExitRow(exit, row.other));
                return;
            }
            previous = found;
            found = row.other;
        }
        appendRow(this.rows, new ExitRow(exit, null));
        if (previous === null) return;
        const earlier: ScopeExit = rowAt(this.rows, previous).exit;
        exchangeRow(this.rows, previous, new ExitRow(earlier, next));
    }

    // The exits of each scope, in the order in which control first left by them.
    publish(facts: mut<Facts>, scopes: uint32): void {
        // Zero ends a chain, so a row is stored as its position plus one.
        let first = new Uint32Vector(scopes);
        let next = new Uint32Vector(rowCount(this.rows));
        for (let scope: uint32 = 0; scope < scopes; scope += 1) first.append(0);
        for (let row = rowCount(this.rows); row > 0; row -= 1) next.append(0);
        for (let row = rowCount(this.rows); row > 0; row -= 1) {
            const scope = rowAt(this.rows, row - 1).exit.scope.position;
            next.replace(row - 1, first.at(scope));
            first.replace(scope, row);
        }
        for (let scope: uint32 = 0; scope < scopes; scope += 1) {
            let exits = new IdList<ScopeExit>();
            for (let row = first.at(scope); row !== 0; row = next.at(row - 1)) {
                exits.append(facts.exits.add(rowAt(this.rows, row - 1).exit));
            }
            const run = facts.pool.run(exits);
            facts.scopes.append(run);
        }
    }
}
