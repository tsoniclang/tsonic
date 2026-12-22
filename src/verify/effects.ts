import { IdList } from "../base/id-list.js";
import { Table } from "../base/table.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { InstanceId, InstanceKey } from "../core/key.js";
import { type ImplicitlyCopyable, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { Id } from "../base/id.js";

class Effect implements ImplicitlyCopyable {
    readonly fails: boolean;
    readonly completes: boolean;

    constructor(fails: boolean, completes: boolean) {
        this.fails = fails;
        this.completes = completes;
    }
}

// What a call of each instance can do.
export class Effects {
    private rows: Table<InstanceKey, Effect>;
    // Before they are solved, a call can always fail.
    private open: boolean;

    constructor() {
        this.rows = new Table<InstanceKey, Effect>();
        this.open = true;
    }

    close(this: mut<Effects>): void { this.open = false; }

    count(): uint32 { return this.rows.count(); }
    declare(this: mut<Effects>, completes: boolean): void { this.rows.append(new Effect(false, completes)); }
    fails(instance: InstanceId): boolean { return this.open || this.known(instance); }
    // Whether it is known to fail.
    known(instance: InstanceId): boolean { return this.rows.at(instance).fails; }
    completes(instance: InstanceId): boolean { return this.rows.at(instance).completes; }

    // False if the failure was known.
    fail(this: mut<Effects>, instance: InstanceId): boolean {
        if (this.known(instance)) return false;
        const completes = this.completes(instance);
        this.rows.exchange(instance, new Effect(true, completes));
        return true;
    }
}

// The effects while bodies are still being read: only a body that fails by itself is known to fail.
export class Summaries {
    effects: Effects;
    // One position in both for each call that is reached.
    private callers: IdList<InstanceKey>;
    private callees: IdList<InstanceKey>;

    constructor() {
        this.effects = new Effects();
        this.callers = new IdList<InstanceKey>();
        this.callees = new IdList<InstanceKey>();
    }

    // In the order of the instances. Only a declared `never` says that a call does not complete.
    declare(this: mut<Summaries>, completes: boolean): void { this.effects.declare(completes); }

    call(this: mut<Summaries>, caller: InstanceId, callee: InstanceId): void {
        this.callers.append(caller);
        this.callees.append(callee);
    }

    calls(): uint32 { return this.callers.count(); }
    caller(call: uint32): InstanceId { return this.callers.at(call); }
    callee(call: uint32): InstanceId { return this.callees.at(call); }
}

// For each instance the calls of it, as a chain. Zero ends a chain, so a call is stored as its position plus one.
class Uses {
    private first: Uint32Vector;
    private next: Uint32Vector;

    constructor(summaries: Summaries) {
        const instances = summaries.effects.count();
        const calls = summaries.calls();
        let first = new Uint32Vector(instances);
        let next = new Uint32Vector(calls);
        for (let position: uint32 = 0; position < instances; position += 1) first.append(0);
        for (let call: uint32 = 0; call < calls; call += 1) {
            const callee = summaries.callee(call).position;
            next.append(first.at(callee));
            first.replace(callee, call + 1);
        }
        this.first = move(first);
        this.next = move(next);
    }

    of(instance: InstanceId): uint32 { return this.first.at(instance.position); }
    after(link: uint32): uint32 { return this.next.at(link - 1); }
}

// A caller fails if something that it calls does.
export function solve(summaries: owned<Summaries>): Effects {
    const uses = new Uses(summaries);
    let pending = new IdList<InstanceKey>();
    for (let position: uint32 = 0; position < summaries.effects.count(); position += 1) {
        const instance = new Id<InstanceKey>(position);
        if (summaries.effects.known(instance)) pending.append(instance);
    }
    while (pending.count() !== 0) {
        let link = uses.of(pending.pop());
        while (link !== 0) {
            const caller = summaries.caller(link - 1);
            if (summaries.effects.fail(caller)) pending.append(caller);
            link = uses.after(link);
        }
    }
    const spent = new Effects();
    let effects = move(summaries.effects);
    effects.close();
    summaries.effects = move(spent);
    return move(effects);
}
