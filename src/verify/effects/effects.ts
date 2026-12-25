import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { Table } from "../../base/identity/table.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type BodyId, InstanceKey } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { Callers } from "./callers.js";

// Whether an error leaves a body.
export class Escaped implements ImplicitlyCopyable {
    // From an operation of the source, here or in something that is called.
    readonly written: boolean;
    // From that, or from a release.
    readonly fails: boolean;

    constructor(written: boolean, fails: boolean) {
        this.written = written;
        this.fails = fails;
    }
}

export class Effect implements ImplicitlyCopyable {
    readonly escaped: Escaped;
    readonly completes: boolean;
    // Its errors stay inside, because it is the body of a task or of a sequence.
    readonly contained: boolean;

    constructor(escaped: Escaped, completes: boolean, contained: boolean) {
        this.escaped = escaped;
        this.completes = completes;
        this.contained = contained;
    }
}

export type EffectId = Id<Effect>;

// What a call of each instance and of each closure can do.
export class Effects {
    private rows: Table<Effect, Effect>;
    // The closures come after the instances.
    private readonly instances: uint32;
    // One for each body that can fail for some type, although nothing fails for certain.
    private doubts: Uint32Vector;

    constructor(instances: uint32) {
        this.rows = new Table<Effect, Effect>();
        this.instances = instances;
        this.doubts = new Uint32Vector(0xffff_ffff);
    }

    row(body: BodyId): EffectId { return new Id<Effect>(is<Id<InstanceKey>>(body) ? body.position : this.instances + body.position); }

    count(): uint32 { return this.rows.count(); }

    // In the order of the instances, then of the closures. Only a declared `never` says that a call does not complete.
    declare(this: mut<Effects>, completes: boolean, contained: boolean): void {
        this.rows.append(new Effect(new Escaped(false, false), completes || contained, contained));
        this.doubts.append(0);
    }

    of(row: EffectId): Escaped { return this.rows.at(row).escaped; }

    // Whether a call of the body, or a release that runs this cleanup method, can end with an error.
    fails(body: BodyId): boolean { return this.of(this.row(body)).fails; }
    written(body: BodyId): boolean { return this.of(this.row(body)).written; }
    // Whether a type of the caller can let an error out of this body.
    doubtful(body: BodyId): boolean { return this.doubted(this.row(body)); }
    doubted(row: EffectId): boolean { return this.doubts.at(row.position) !== 0; }
    contained(body: BodyId): boolean { return this.rows.at(this.row(body)).contained; }
    completes(body: BodyId): boolean { return this.rows.at(this.row(body)).completes; }

    // Whether nothing that is still found can change what is known about errors.
    settled(row: EffectId): boolean {
        const effect = this.rows.at(row);
        return effect.contained || effect.escaped.written;
    }

    // False if this was known.
    fail(this: mut<Effects>, row: EffectId, escaped: Escaped): boolean {
        const before: Effect = this.rows.at(row);
        if (this.settled(row) || !escaped.fails || (before.escaped.fails && !escaped.written)) return false;
        this.rows.exchange(row, new Effect(escaped, before.completes, false));
        return true;
    }

    // False if this was known, or if the errors stay inside.
    doubt(this: mut<Effects>, row: EffectId): boolean {
        if (this.rows.at(row).contained || this.doubted(row)) return false;
        this.doubts.replace(row.position, 1);
        return true;
    }
}

// Which body names which other one, in a call or by a value whose release runs that cleanup method. It holds for everything that
// is written, whatever leads there.
export class Summaries {
    effects: Effects;
    private callers: IdList<Effect>;
    callees: IdList<Effect>;

    constructor(instances: uint32) {
        this.effects = new Effects(instances);
        this.callers = new IdList<Effect>();
        this.callees = new IdList<Effect>();
    }

    // The body releases a value of an open type. Each instance knows whether that can fail.
    doubt(this: mut<Summaries>, body: BodyId): void {
        const row = this.effects.row(body);
        this.effects.doubt(row);
    }

    relies(this: mut<Summaries>, caller: BodyId, callee: BodyId): void {
        this.callers.append(this.effects.row(caller));
        this.callees.append(this.effects.row(callee));
    }

    caller(link: uint32): EffectId { return this.callers.at(link); }
}

export interface Bodies {
    // What leaves the body by an error, with the effects that are known so far. Null if the work is refused.
    walk(effects: Effects, body: EffectId, reports: mut<Reports>): Escaped | null;
}

// Each body is walked with what is known about the others, and again if something that it names has got a new effect. An effect
// only grows, from nothing to a release and then to an operation of the source, so this ends.
function settle<B extends Bodies>(summaries: mut<Summaries>, uses: Callers<Effect>, bodies: B, reports: mut<Reports>): boolean {
    let queue = new IdList<Effect>();
    let waiting = new Uint32Vector(summaries.effects.count());
    for (let position: uint32 = 0; position < summaries.effects.count(); position += 1) {
        queue.append(new Id<Effect>(position));
        waiting.append(1);
    }
    for (let next: uint32 = 0; next < queue.count(); next += 1) {
        const row = queue.at(next);
        waiting.replace(row.position, 0);
        if (summaries.effects.settled(row)) continue;
        const escaped = bodies.walk(summaries.effects, row, reports);
        if (escaped === null) return false;
        if (!summaries.effects.fail(row, escaped)) continue;
        for (let link = uses.of(row); link !== 0; link = uses.after(link)) {
            const caller = summaries.caller(link - 1);
            if (waiting.at(caller.position) !== 0 || summaries.effects.settled(caller)) continue;
            waiting.replace(caller.position, 1);
            queue.append(caller);
        }
    }
    return true;
}

// A body is in doubt if something that it names is.
function spread(summaries: mut<Summaries>, uses: Callers<Effect>): void {
    let doubted = new IdList<Effect>();
    for (let position: uint32 = 0; position < summaries.effects.count(); position += 1) {
        const row = new Id<Effect>(position);
        if (summaries.effects.doubted(row)) doubted.append(row);
    }
    while (doubted.count() !== 0) {
        for (let link = uses.of(doubted.pop()); link !== 0; link = uses.after(link)) {
            const caller = summaries.caller(link - 1);
            if (summaries.effects.doubt(caller)) doubted.append(caller);
        }
    }
}

// Null if the work is refused.
export function solve<B extends Bodies>(summaries: owned<Summaries>, bodies: B, reports: mut<Reports>): Effects | null {
    const uses = new Callers<Effect>(summaries.effects.count(), summaries.callees);
    if (!settle(summaries, uses, bodies, reports)) return null;
    spread(summaries, uses);
    const spent = new Effects(0);
    const effects = move(summaries.effects);
    summaries.effects = move(spent);
    return move(effects);
}
