import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { EdgeWay } from "../../core/bodies/edge.js";
import { ByFlag, Either, type Flag, type FlagChange, type FlagId, type ReleaseStep, type ScopeExit } from "../../core/bodies/release.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Run } from "../../core/storage/run.js";
import { type borrow, type ImplicitlyCopyable, is, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Releases } from "./releases.js";

export class FlagEdge implements ImplicitlyCopyable {
    readonly flag: FlagId;
    readonly way: EdgeWay;
    readonly value: boolean;
    // The flag that keeps this one as it is if it was set before the operation.
    readonly unless: FlagId | null;
    // One more than the next edge of the same operation, or zero.
    readonly next: uint32;

    constructor(flag: FlagId, way: EdgeWay, value: boolean, unless: FlagId | null, next: uint32) {
        this.unless = unless;
        this.flag = flag;
        this.way = way;
        this.value = value;
        this.next = next;
    }
}

// The flag changes needed by the releases emitted for one body.
export class ReleaseFlags {
    // Whether a release of this program reads the flag. The others have no variable.
    private used: Uint32Vector;
    // Releases on the exit of a scope inside the scope of their flag. The flag can be read again after them.
    private again: Uint32Vector;
    // For each scope one more than its first flag that is read, and for each flag the next one of its scope. Zero is the end.
    private begins: Uint32Vector;
    private rest: Uint32Vector;
    private edges: List<FlagEdge>;
    // For each operation one more than its first edge, or zero.
    private first: Uint32Vector;

    // The target can omit individual steps whose owners it releases in another way.
    constructor(code: Verified, releases: Releases, omitted: Uint32Vector | null) {
        this.edges = createList<FlagEdge>();
        this.first = zeros(code.body.rows.operations.count());
        this.used = zeros(code.facts.flags.count());
        this.again = zeros(code.facts.releases.count());
        this.begins = zeros(code.body.rows.scopes.count());
        this.rest = zeros(code.facts.flags.count());
        let seen = new PairIndex();
        for (let position: uint32 = 0; position < code.facts.exits.count(); position += 1) {
            this.exit(code, releases, seen, code.facts.exits.at(new Id<ScopeExit>(position)));
        }
        for (let position: uint32 = 0; position < code.facts.releases.count(); position += 1) {
            const id = new Id<ReleaseStep>(position);
            if (releases.does(id) && (omitted === null || omitted.at(position) === 0)) this.use(code, id);
        }
        for (let position: uint32 = 0; position < code.facts.flags.count(); position += 1) {
            if (this.used.at(position) === 0) continue;
            const id = new Id<Flag>(position);
            const flag = code.facts.flags.at(id);
            this.list(code, id, flag.set, true);
            this.list(code, id, flag.clear, false);
        }
        for (let position = code.facts.flags.count(); position > 0; position -= 1) {
            if (this.used.at(position - 1) === 0) continue;
            const scope = code.facts.flags.at(new Id<Flag>(position - 1)).scope;
            this.rest.replace(position - 1, this.begins.at(scope.position));
            this.begins.replace(scope.position, position);
        }
    }

    // Every list is looked at once for each scope with an exit that has it.
    private exit(this: mut<ReleaseFlags>, code: Verified, releases: Releases, seen: mut<PairIndex>, exit: ScopeExit): void {
        let pending = new Uint32Vector(0xffff_ffff);
        pending.append(releases.of(exit.releases));
        while (pending.count() !== 0) {
            for (let list = pending.pop(); list !== 0 && seen.insert(list, exit.scope.position, 0) === null; list = releases.rest(list)) {
                const id = releases.first(list);
                const step = code.facts.releases.at(id);
                if (is<Either>(step)) {
                    pending.append(releases.of(step.first));
                    pending.append(releases.of(step.second));
                    continue;
                }
                const condition = step.when;
                if (is<ByFlag>(condition) && !code.facts.flags.at(condition.flag).scope.same(exit.scope)) this.again.replace(id.position, 1);
            }
        }
    }

    readAgain(release: Id<ReleaseStep>): boolean { return this.again.at(release.position) !== 0; }

    // A flag that is read, and those that decide about its changes.
    private mark(this: mut<ReleaseFlags>, code: Verified, id: FlagId): void {
        if (this.used.at(id.position) !== 0) return;
        this.used.replace(id.position, 1);
        const flag = code.facts.flags.at(id);
        this.conditions(code, flag.set);
        this.conditions(code, flag.clear);
    }

    // A flag that is named as a condition has no conditions itself.
    private conditions(this: mut<ReleaseFlags>, code: Verified, changes: Run<FlagChange>): void {
        for (let position: uint32 = 0; position < changes.count; position += 1) {
            const unless = code.facts.changes.at(code.facts.pool.at(changes, position)).unless;
            if (unless !== null) this.used.replace(unless.position, 1);
        }
    }

    private use(this: mut<ReleaseFlags>, code: Verified, id: Id<ReleaseStep>): void {
        const step = code.facts.releases.at(id);
        if (is<Either>(step)) {
            this.mark(code, step.flag);
            return;
        }
        const condition = step.when;
        if (is<ByFlag>(condition)) this.mark(code, condition.flag);
    }

    private list(this: mut<ReleaseFlags>, code: Verified, flag: FlagId, changes: Run<FlagChange>, value: boolean): void {
        for (let position: uint32 = 0; position < changes.count; position += 1) {
            const change = code.facts.changes.at(code.facts.pool.at(changes, position));
            const edge = change.edge;
            const next = this.first.at(edge.operation.position);
            appendRow(this.edges, new FlagEdge(flag, edge.way, value, change.unless, next));
            this.first.replace(edge.operation.position, rowCount(this.edges));
        }
    }

    count(): uint32 { return this.used.count(); }
    reads(position: uint32): boolean { return this.used.at(position) !== 0; }
    begin(scope: ScopeId): uint32 { return this.begins.at(scope.position); }
    next(position: uint32): uint32 { return this.rest.at(position); }
    changes(operation: OperationId): uint32 { return this.first.at(operation.position); }
    edge(position: uint32): borrow<FlagEdge, this> { return rowAt(this.edges, position); }
}
