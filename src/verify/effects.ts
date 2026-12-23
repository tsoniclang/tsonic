import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Table } from "../base/table.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { type BodyId, InstanceKey } from "../core/key.js";
import { type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { Callers } from "./callers.js";

class Effect implements ImplicitlyCopyable {
    // An operation of the source fails, here or in something that is called.
    readonly written: boolean;
    // That, or a release.
    readonly fails: boolean;
    readonly completes: boolean;
    // Its errors stay inside, because it is the body of a task or of a sequence.
    readonly contained: boolean;

    constructor(written: boolean, fails: boolean, completes: boolean, contained: boolean) {
        this.written = written;
        this.fails = fails;
        this.completes = completes;
        this.contained = contained;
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

    declare(this: mut<Effects>, completes: boolean, contained: boolean): void {
        this.rows.append(new Effect(false, false, completes || contained, contained));
    }

    fails(body: BodyId): boolean {
        const row = this.row(body);
        return this.known(row) || (this.open && !this.rows.at(row).contained);
    }

    // Whether a cleanup method is known to let an error out.
    leaks(body: BodyId): boolean { return !this.open && this.known(this.row(body)); }
    known(row: EffectId): boolean { return this.rows.at(row).fails; }
    written(row: EffectId): boolean { return this.rows.at(row).written; }
    completes(body: BodyId): boolean { return this.rows.at(this.row(body)).completes; }

    // False if this was known.
    fail(this: mut<Effects>, row: EffectId, written: boolean): boolean {
        const before: Effect = this.rows.at(row);
        if (before.contained || before.written || (before.fails && !written)) return false;
        this.rows.exchange(row, new Effect(written, true, before.completes, false));
        return true;
    }
}

// The effects while bodies are still being read: only a body that fails by itself is known to fail.
export class Summaries {
    effects: Effects;
    // One position in each for a call that is reached. The last one says that it is a release and not a call.
    private callers: IdList<Effect>;
    callees: IdList<Effect>;
    private releases: Uint32Vector;

    constructor(instances: uint32) {
        this.effects = new Effects(instances);
        this.callers = new IdList<Effect>();
        this.callees = new IdList<Effect>();
        this.releases = new Uint32Vector(0xffff_ffff);
    }

    // In the order of the instances, then of the closures. Only a declared `never` says that a call does not complete.
    declare(this: mut<Summaries>, completes: boolean, contained: boolean): void { this.effects.declare(completes, contained); }

    fail(this: mut<Summaries>, body: BodyId): void {
        const row = this.effects.row(body);
        this.effects.fail(row, true);
    }

    // A release of the body lets an error out.
    leak(this: mut<Summaries>, body: BodyId): void {
        const row = this.effects.row(body);
        this.effects.fail(row, false);
    }

    private link(this: mut<Summaries>, caller: BodyId, callee: BodyId, releases: boolean): void {
        this.callers.append(this.effects.row(caller));
        this.callees.append(this.effects.row(callee));
        this.releases.append(releases ? 1 : 0);
    }

    call(this: mut<Summaries>, caller: BodyId, callee: BodyId): void { this.link(caller, callee, false); }
    // The body has a value with this cleanup method.
    release(this: mut<Summaries>, caller: BodyId, hook: BodyId): void { this.link(caller, hook, true); }

    caller(call: uint32): EffectId { return this.callers.at(call); }
    releasing(call: uint32): boolean { return this.releases.at(call) !== 0; }
}

// A caller fails if something that it calls does.
export function solve(summaries: owned<Summaries>): Effects {
    const uses = new Callers<Effect>(summaries.effects.count(), summaries.callees);
    let pending = new IdList<Effect>();
    for (let position: uint32 = 0; position < summaries.effects.count(); position += 1) {
        const row = new Id<Effect>(position);
        if (summaries.effects.known(row)) pending.append(row);
    }
    while (pending.count() !== 0) {
        const callee = pending.pop();
        const written = summaries.effects.written(callee);
        let link = uses.of(callee);
        while (link !== 0) {
            const caller = summaries.caller(link - 1);
            const passed = written && !summaries.releasing(link - 1);
            if (summaries.effects.fail(caller, passed)) pending.append(caller);
            link = uses.after(link);
        }
    }
    const spent = new Effects(0);
    let effects = move(summaries.effects);
    effects.close();
    summaries.effects = move(spent);
    return move(effects);
}
