import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { EdgeWay } from "../core/edge.js";
import type { InstanceKey } from "../core/key.js";
import type { ScopeId } from "../core/marks.js";
import type { OperationId } from "../core/operation.js";
import type { Flag, FlagChange, FlagId } from "../core/release.js";
import type { Run } from "../core/run.js";
import type { Facts } from "../core/verified.js";
import { Error, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { type CodeId, type Frame, RequestCode } from "./frame.js";

class Change implements ImplicitlyCopyable {
    readonly flag: FlagId;
    readonly way: EdgeWay;
    readonly value: uint32;
    // The flag that prevents the change if it was set before the operation.
    readonly unless: FlagId | null;
    // One more than the next change of the same operation, or zero.
    readonly next: uint32;

    constructor(flag: FlagId, change: FlagChange, value: uint32, next: uint32) {
        this.flag = flag;
        this.way = change.edge.way;
        this.value = value;
        this.unless = change.unless;
        this.next = next;
    }
}

// The changes of a flag that are added together.
class Group implements ImplicitlyCopyable {
    readonly value: uint32;
    readonly conditional: boolean;

    constructor(value: uint32, conditional: boolean) {
        this.value = value;
        this.conditional = conditional;
    }
}

// What the edges of one body change, by operation, and the flags of each scope.
class Changes {
    private rows: List<Change>;
    private first: Uint32Vector;
    // One more than the first flag of a scope, and than the next flag of the same scope. Zero if there is none.
    private scopes: Uint32Vector;
    private others: Uint32Vector;
    // One for each flag that begins as set.
    private starts: Uint32Vector;

    constructor(facts: Facts) {
        this.rows = createList<Change>();
        this.first = zeros(facts.operations.count());
        this.scopes = zeros(facts.scopes.count());
        this.others = new Uint32Vector(0xffff_ffff);
        this.starts = new Uint32Vector(0xffff_ffff);
        for (let position: uint32 = 0; position < facts.flags.count(); position += 1) {
            const flag = facts.flags.at(new Id<Flag>(position));
            const scope = flag.scope.position;
            this.starts.append(flag.start ? 1 : 0);
            this.others.append(this.scopes.at(scope));
            this.scopes.replace(scope, position + 1);
        }
        // The change that is added last comes first. Those with a condition need the old state of the other flag.
        this.add(facts, false);
        this.add(facts, true);
    }

    private add(this: mut<Changes>, facts: Facts, conditional: boolean): void {
        for (let position: uint32 = 0; position < facts.flags.count(); position += 1) {
            const id = new Id<Flag>(position);
            const flag = facts.flags.at(id);
            this.list(facts, id, flag.set, new Group(1, conditional));
            this.list(facts, id, flag.clear, new Group(0, conditional));
        }
    }

    private list(this: mut<Changes>, facts: Facts, flag: FlagId, changes: Run<FlagChange>, group: Group): void {
        for (let position: uint32 = 0; position < changes.count; position += 1) {
            const change = facts.changes.at(facts.pool.at(changes, position));
            if ((change.unless !== null) !== group.conditional) continue;
            const operation = change.edge.operation.position;
            appendRow(this.rows, new Change(flag, change, group.value, this.first.at(operation)));
            this.first.replace(operation, rowCount(this.rows));
        }
    }

    begin(states: mut<Uint32Vector>, base: uint32, scope: ScopeId): void {
        let next = this.scopes.at(scope.position);
        while (next !== 0) {
            states.replace(base + next - 1, this.starts.at(next - 1));
            next = this.others.at(next - 1);
        }
    }

    apply(states: mut<Uint32Vector>, base: uint32, operation: OperationId, way: EdgeWay): void {
        let next = this.first.at(operation.position);
        while (next !== 0) {
            const change = rowAt(this.rows, next - 1);
            next = change.next;
            if (!change.way.same(way)) continue;
            const unless = change.unless;
            if (unless !== null && states.at(base + unless.position) !== 0) continue;
            states.replace(base + change.flag.position, change.value);
        }
    }
}

function zeros(count: uint32): Uint32Vector {
    let vector = new Uint32Vector(0xffff_ffff);
    for (let position: uint32 = 0; position < count; position += 1) vector.append(0);
    return move(vector);
}

function family(code: CodeId): uint32 {
    if (is<RequestCode>(code)) return 0;
    return is<Id<InstanceKey>>(code) ? 1 : 2;
}

function position(code: CodeId): uint32 {
    if (is<RequestCode>(code)) return 0;
    return is<Id<InstanceKey>>(code) ? code.position : code.position;
}

// The flags of all running bodies, the last body at the end.
export class Flags {
    private states: Uint32Vector;
    private tables: Arena<Changes>;
    private known: PairIndex;

    constructor() {
        this.states = new Uint32Vector(0xffff_ffff);
        this.tables = new Arena<Changes>();
        this.known = new PairIndex();
    }

    // Where the flags of the new body begin.
    enter(this: mut<Flags>, code: CodeId, facts: Facts): uint32 {
        const base = this.states.count();
        const count = facts.flags.count();
        if (count === 0) return base;
        for (let index: uint32 = 0; index < count; index += 1) this.states.append(0);
        if (this.known.lookup(family(code), position(code)) !== null) return base;
        const changes = new Changes(facts);
        const table = this.tables.add(move(changes));
        this.known.insert(family(code), position(code), table.position);
        return base;
    }

    leave(this: mut<Flags>, frame: Frame): void { this.states.truncate(frame.flags); }

    isSet(frame: Frame, flag: FlagId): boolean { return this.states.at(frame.flags + flag.position) !== 0; }

    clear(this: mut<Flags>, frame: Frame, flag: FlagId): void { this.states.replace(frame.flags + flag.position, 0); }

    private table(frame: Frame): Id<Changes> {
        const table = this.known.lookup(family(frame.code), position(frame.code));
        if (table === null) throw new Error("Flags without a table");
        return new Id<Changes>(table);
    }

    // Control of the last body enters a scope.
    open(this: mut<Flags>, frame: Frame, scope: ScopeId): void {
        if (this.states.count() === frame.flags) return;
        this.tables.at(this.table(frame)).begin(this.states, frame.flags, scope);
    }

    // Control of the last body goes over an edge.
    pass(this: mut<Flags>, frame: Frame, operation: OperationId, way: EdgeWay): void {
        if (this.states.count() === frame.flags) return;
        this.tables.at(this.table(frame)).apply(this.states, frame.flags, operation, way);
    }
}
