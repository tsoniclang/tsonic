import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Table } from "../base/table.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { type BodyId, InstanceKey } from "../core/key.js";
import { type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../platform/core.js";

class Effect implements ImplicitlyCopyable {
    readonly fails: boolean;
    readonly completes: boolean;

    constructor(fails: boolean, completes: boolean) {
        this.fails = fails;
        this.completes = completes;
    }
}

type EffectId = Id<Effect>;

// What a call of each instance and of each closure can do.
export class Effects {
    private rows: Table<Effect, Effect>;
    // The closures come after the instances.
    private readonly instances: uint32;
    // Before they are solved, a call can always fail.
    private open: boolean;

    constructor(instances: uint32) {
        this.rows = new Table<Effect, Effect>();
        this.instances = instances;
        this.open = true;
    }

    close(this: mut<Effects>): void { this.open = false; }

    row(body: BodyId): EffectId { return new Id<Effect>(is<Id<InstanceKey>>(body) ? body.position : this.instances + body.position); }

    count(): uint32 { return this.rows.count(); }
    declare(this: mut<Effects>, completes: boolean): void { this.rows.append(new Effect(false, completes)); }
    fails(body: BodyId): boolean { return this.open || this.known(this.row(body)); }
    // Whether it is known to fail.
    known(row: EffectId): boolean { return this.rows.at(row).fails; }
    completes(body: BodyId): boolean { return this.rows.at(this.row(body)).completes; }

    // False if the failure was known.
    fail(this: mut<Effects>, row: EffectId): boolean {
        if (this.known(row)) return false;
        const completes = this.rows.at(row).completes;
        this.rows.exchange(row, new Effect(true, completes));
        return true;
    }
}

// The effects while bodies are still being read: only a body that fails by itself is known to fail.
export class Summaries {
    effects: Effects;
    // One position in both for each call that is reached.
    private callers: IdList<Effect>;
    private callees: IdList<Effect>;

    constructor(instances: uint32) {
        this.effects = new Effects(instances);
        this.callers = new IdList<Effect>();
        this.callees = new IdList<Effect>();
    }

    // In the order of the instances, then of the closures. Only a declared `never` says that a call does not complete.
    declare(this: mut<Summaries>, completes: boolean): void { this.effects.declare(completes); }

    fail(this: mut<Summaries>, body: BodyId): void {
        const row = this.effects.row(body);
        this.effects.fail(row);
    }

    call(this: mut<Summaries>, caller: BodyId, callee: BodyId): void {
        this.callers.append(this.effects.row(caller));
        this.callees.append(this.effects.row(callee));
    }

    calls(): uint32 { return this.callers.count(); }
    caller(call: uint32): EffectId { return this.callers.at(call); }
    callee(call: uint32): EffectId { return this.callees.at(call); }
}

// For each body the calls of it, as a chain. Zero ends a chain, so a call is stored as its position plus one.
class Uses {
    private first: Uint32Vector;
    private next: Uint32Vector;

    constructor(summaries: Summaries) {
        const bodies = summaries.effects.count();
        const calls = summaries.calls();
        let first = new Uint32Vector(bodies);
        let next = new Uint32Vector(calls);
        for (let position: uint32 = 0; position < bodies; position += 1) first.append(0);
        for (let call: uint32 = 0; call < calls; call += 1) {
            const callee = summaries.callee(call).position;
            next.append(first.at(callee));
            first.replace(callee, call + 1);
        }
        this.first = move(first);
        this.next = move(next);
    }

    of(row: EffectId): uint32 { return this.first.at(row.position); }
    after(link: uint32): uint32 { return this.next.at(link - 1); }
}

// A caller fails if something that it calls does.
export function solve(summaries: owned<Summaries>): Effects {
    const uses = new Uses(summaries);
    let pending = new IdList<Effect>();
    for (let position: uint32 = 0; position < summaries.effects.count(); position += 1) {
        const row = new Id<Effect>(position);
        if (summaries.effects.known(row)) pending.append(row);
    }
    while (pending.count() !== 0) {
        let link = uses.of(pending.pop());
        while (link !== 0) {
            const caller = summaries.caller(link - 1);
            if (summaries.effects.fail(caller)) pending.append(caller);
            link = uses.after(link);
        }
    }
    const spent = new Effects(0);
    let effects = move(summaries.effects);
    effects.close();
    summaries.effects = move(spent);
    return move(effects);
}
