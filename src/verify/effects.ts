import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Table } from "../base/table.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { type BodyId, InstanceKey } from "../core/key.js";
import { type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt } from "../platform/list.js";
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
    // One for each body that can fail for some type, although nothing fails for certain.
    private doubts: Uint32Vector;

    constructor(instances: uint32) {
        this.rows = new Table<Effect, Effect>();
        this.instances = instances;
        this.open = true;
        this.doubts = new Uint32Vector(0xffff_ffff);
    }

    close(this: mut<Effects>): void { this.open = false; }

    row(body: BodyId): EffectId { return new Id<Effect>(is<Id<InstanceKey>>(body) ? body.position : this.instances + body.position); }

    count(): uint32 { return this.rows.count(); }

    declare(this: mut<Effects>, completes: boolean, contained: boolean): void {
        this.rows.append(new Effect(false, false, completes || contained, contained));
        this.doubts.append(0);
    }

    fails(body: BodyId): boolean {
        const row = this.row(body);
        return this.known(row) || (this.open && !this.rows.at(row).contained);
    }

    // Whether a cleanup method is known to let an error out.
    leaks(body: BodyId): boolean { return !this.open && this.known(this.row(body)); }
    known(row: EffectId): boolean { return this.rows.at(row).fails; }
    written(row: EffectId): boolean { return this.rows.at(row).written; }
    // Whether a type of the caller can let an error out of this body. Before they are solved, one always can.
    doubtful(body: BodyId): boolean {
        const row = this.row(body);
        return this.open || this.doubted(row);
    }

    doubted(row: EffectId): boolean { return this.doubts.at(row.position) !== 0; }
    completes(body: BodyId): boolean { return this.rows.at(this.row(body)).completes; }

    // False if this was known.
    fail(this: mut<Effects>, row: EffectId, written: boolean): boolean {
        const before: Effect = this.rows.at(row);
        if (before.contained || before.written || (before.fails && !written)) return false;
        this.rows.exchange(row, new Effect(written, true, before.completes, false));
        return true;
    }

    // False if this was known, or if the errors stay inside.
    doubt(this: mut<Effects>, row: EffectId): boolean {
        if (this.rows.at(row).contained || this.doubted(row)) return false;
        this.doubts.replace(row.position, 1);
        return true;
    }
}

// How a failure of the callee concerns the caller.
class Link implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: Link): boolean { return this.label === other.label; }
}

const linkCall = new Link("call");
const linkRelease = new Link("release");
// Only what some type can do. It holds for each call and release that is written, whatever leads there.
const linkDoubt = new Link("doubt");

// The effects while bodies are still being read: only a body that fails by itself is known to fail.
export class Summaries {
    effects: Effects;
    // One position in each for a call that is reached, a release, or a doubt. The last one says which it is.
    private callers: IdList<Effect>;
    callees: IdList<Effect>;
    private links: List<Link>;

    constructor(instances: uint32) {
        this.effects = new Effects(instances);
        this.callers = new IdList<Effect>();
        this.callees = new IdList<Effect>();
        this.links = createList<Link>();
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

    private link(this: mut<Summaries>, caller: BodyId, callee: BodyId, link: Link): void {
        this.callers.append(this.effects.row(caller));
        this.callees.append(this.effects.row(callee));
        appendRow(this.links, link);
    }

    call(this: mut<Summaries>, caller: BodyId, callee: BodyId): void { this.link(caller, callee, linkCall); }
    // An error of this cleanup method gets out of the body.
    release(this: mut<Summaries>, caller: BodyId, hook: BodyId): void { this.link(caller, hook, linkRelease); }

    // The body releases a value of an open type. Each instance knows whether that can fail.
    doubt(this: mut<Summaries>, body: BodyId): void {
        const row = this.effects.row(body);
        this.effects.doubt(row);
    }

    // The body names the other one, in a call or by a value with this cleanup method.
    relies(this: mut<Summaries>, caller: BodyId, callee: BodyId): void { this.link(caller, callee, linkDoubt); }

    caller(call: uint32): EffectId { return this.callers.at(call); }
    bond(call: uint32): Link { return rowAt(this.links, call); }
}

// The body has got a new effect. Gives it to its callers, and keeps those that did not have it.
function pass(summaries: mut<Summaries>, uses: Callers<Effect>, callee: EffectId, doubted: boolean, pending: mut<IdList<Effect>>): void {
    const written = summaries.effects.written(callee);
    let position = uses.of(callee);
    while (position !== 0) {
        const caller = summaries.caller(position - 1);
        const link = summaries.bond(position - 1);
        if (doubted) {
            if (link.same(linkDoubt) && summaries.effects.doubt(caller)) pending.append(caller);
        } else if (!link.same(linkDoubt) && summaries.effects.fail(caller, written && link.same(linkCall))) pending.append(caller);
        position = uses.after(position);
    }
}

// A caller fails if something that it calls does, and it is in doubt if something that it names is.
export function solve(summaries: owned<Summaries>): Effects {
    const uses = new Callers<Effect>(summaries.effects.count(), summaries.callees);
    let failing = new IdList<Effect>();
    let doubted = new IdList<Effect>();
    for (let position: uint32 = 0; position < summaries.effects.count(); position += 1) {
        const row = new Id<Effect>(position);
        if (summaries.effects.known(row)) failing.append(row);
        if (summaries.effects.doubted(row)) doubted.append(row);
    }
    while (failing.count() !== 0) {
        const callee = failing.pop();
        pass(summaries, uses, callee, false, failing);
    }
    while (doubted.count() !== 0) {
        const callee = doubted.pop();
        pass(summaries, uses, callee, true, doubted);
    }
    const spent = new Effects(0);
    let effects = move(summaries.effects);
    effects.close();
    summaries.effects = move(spent);
    return move(effects);
}
