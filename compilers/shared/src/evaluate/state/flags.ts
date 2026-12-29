import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { InstanceKey } from "../../core/storage/key.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { StartId, Action, ActionId, Flag, FlagChange, FlagId } from "../../core/bodies/release.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Error, is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { type CodeId, type Frame, RequestCode } from "./frame.js";

class Change implements ImplicitlyCopyable {
    readonly change: FlagChange;
    readonly next: uint32;

    constructor(change: FlagChange, next: uint32) {
        this.change = change;
        this.next = next;
    }
}

function point(id: StartId | ActionId, starts: uint32): uint32 {
    return is<Id<Action>>(id) ? starts + id.position : id.position;
}

class Changes {
    private offset: uint32;
    private rows: List<Change>;
    private first: Uint32Vector;
    // One more than the first flag of a scope, and than the next flag of the same scope. Zero if there is none.
    private scopes: Uint32Vector;
    private others: Uint32Vector;
    // One for each flag that begins as set.
    private starts: Uint32Vector;

    constructor(code: Verified) {
        this.offset = code.startCount();
        this.rows = createList<Change>();
        this.first = zeros(this.offset + code.actionCount());
        this.scopes = zeros(code.body.rows.scopes.count());
        this.others = new Uint32Vector(0xffff_ffff);
        this.starts = new Uint32Vector(0xffff_ffff);
        for (let position: uint32 = 0; position < code.flagCount(); position += 1) {
            const flag = code.flag(new Id<Flag>(position));
            const scope = flag.scope.position;
            this.starts.append(flag.start ? 1 : 0);
            this.others.append(this.scopes.at(scope));
            this.scopes.replace(scope, position + 1);
        }
        for (let i: uint32 = 0; i < code.changeCount(); i += 1) {
            const change = code.change(new Id<FlagChange>(i));
            const index = point(change.at, this.offset);
            appendRow(this.rows, new Change(change, this.first.at(index)));
            this.first.replace(index, rowCount(this.rows));
        }
    }

    begin(states: mut<Uint32Vector>, base: uint32, scope: ScopeId): void {
        let next = this.scopes.at(scope.position);
        while (next !== 0) {
            states.replace(base + next - 1, this.starts.at(next - 1));
            next = this.others.at(next - 1);
        }
    }

    apply(states: mut<Uint32Vector>, base: uint32, site: StartId | ActionId): void {
        let next = this.first.at(point(site, this.offset));
        if (next === 0) {
            return;
        }
        let enabled = createList<FlagChange>();
        while (next !== 0) {
            const row = rowAt(this.rows, next - 1);
            const unless = row.change.unless;
            if (unless === null || states.at(base + unless.position) === 0) {
                appendRow(enabled, row.change);
            }
            next = row.next;
        }
        for (let i: uint32 = 0; i < rowCount(enabled); i += 1) {
            const change = rowAt(enabled, i);
            states.replace(base + change.flag.position, change.value ? 1 : 0);
        }
    }
}

function family(code: CodeId): uint32 {
    if (is<RequestCode>(code)) {
        return 0;
    }
    return is<Id<InstanceKey>>(code) ? 1 : 2;
}

function position(code: CodeId): uint32 {
    if (is<RequestCode>(code)) {
        return 0;
    }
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
    enter(this: mut<Flags>, id: CodeId, code: Verified): uint32 {
        const base = this.states.count();
        const count = code.flagCount();
        if (count === 0) {
            return base;
        }
        for (let index: uint32 = 0; index < count; index += 1) {
            this.states.append(0);
        }
        if (this.known.lookup(family(id), position(id)) !== null) {
            return base;
        }
        const changes = new Changes(code);
        const table = this.tables.add(move(changes));
        this.known.insert(family(id), position(id), table.position);
        return base;
    }

    leave(this: mut<Flags>, frame: Frame): void {
        this.states.truncate(frame.flags);
    }

    isSet(frame: Frame, flag: FlagId): boolean {
        return this.states.at(frame.flags + flag.position) !== 0;
    }

    private table(frame: Frame): Id<Changes> {
        const table = this.known.lookup(family(frame.code), position(frame.code));
        if (table === null) {
            throw new Error("Flags without a table");
        }
        return new Id<Changes>(table);
    }

    // Control of the last body enters a scope.
    open(this: mut<Flags>, frame: Frame, scope: ScopeId): void {
        if (this.states.count() === frame.flags) {
            return;
        }
        this.tables.at(this.table(frame)).begin(this.states, frame.flags, scope);
    }

    // Control of the last body goes through a change point.
    pass(this: mut<Flags>, frame: Frame, site: StartId | ActionId): void {
        if (this.states.count() === frame.flags) {
            return;
        }
        this.tables.at(this.table(frame)).apply(this.states, frame.flags, site);
    }
}
