import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Edge, EdgeWay } from "../core/edge.js";
import type { InstanceKey } from "../core/key.js";
import type { OperationId } from "../core/operation.js";
import type { Flag, FlagId } from "../core/release.js";
import type { Run } from "../core/run.js";
import type { Facts } from "../core/verified.js";
import { Error, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import { type CodeId, type Frame, RequestCode } from "./frame.js";

class Change implements ImplicitlyCopyable {
    readonly flag: FlagId;
    readonly way: EdgeWay;
    readonly value: uint32;
    // One more than the next change of the same operation, or zero.
    readonly next: uint32;

    constructor(flag: FlagId, way: EdgeWay, value: uint32, next: uint32) {
        this.flag = flag;
        this.way = way;
        this.value = value;
        this.next = next;
    }
}

// What the edges of one body change, by operation.
class Changes {
    private rows: List<Change>;
    private first: Uint32Vector;

    constructor(facts: Facts) {
        this.rows = createList<Change>();
        this.first = new Uint32Vector(0xffff_ffff);
        for (let position: uint32 = 0; position < facts.operations.count(); position += 1) this.first.append(0);
        for (let position: uint32 = 0; position < facts.flags.count(); position += 1) {
            const id = new Id<Flag>(position);
            const flag = facts.flags.at(id);
            this.list(facts, id, flag.set, 1);
            this.list(facts, id, flag.clear, 0);
        }
    }

    private list(this: mut<Changes>, facts: Facts, flag: FlagId, edges: Run<Edge>, value: uint32): void {
        for (let position: uint32 = 0; position < edges.count; position += 1) {
            const edge = facts.edges.at(facts.pool.at(edges, position));
            const operation = edge.operation.position;
            appendRow(this.rows, new Change(flag, edge.way, value, this.first.at(operation)));
            this.first.replace(operation, rowCount(this.rows));
        }
    }

    apply(states: mut<Uint32Vector>, base: uint32, operation: OperationId, way: EdgeWay): void {
        let next = this.first.at(operation.position);
        while (next !== 0) {
            const change = rowAt(this.rows, next - 1);
            if (change.way.same(way)) states.replace(base + change.flag.position, change.value);
            next = change.next;
        }
    }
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

    // Where the flags of the new body begin. All of them are cleared.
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

    // Control of the last body goes over an edge.
    pass(this: mut<Flags>, frame: Frame, operation: OperationId, way: EdgeWay): void {
        if (this.states.count() === frame.flags) return;
        const table = this.known.lookup(family(frame.code), position(frame.code));
        if (table === null) throw new Error("Flags without a table");
        this.tables.at(new Id<Changes>(table)).apply(this.states, frame.flags, operation, way);
    }
}
