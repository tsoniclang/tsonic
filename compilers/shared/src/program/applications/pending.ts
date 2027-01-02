import type { Ways } from "../../core/bodies/ways.js";
import type { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { ordinaryForm } from "../../core/bodies/function.js";
import type { Constant } from "../../core/storage/constant.js";
import { type BodyId, ClosureKey, type InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type borrow, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { kindNever } from "../../types/domains/domains.js";
import { askAlways, askBefore, askEffects, type Asking, Course } from "../../verify/effects/course.js";
import {
    type Bodies,
    type Effect,
    type EffectId,
    type Effects,
    Escaped,
    solve,
    Summaries,
} from "../../verify/effects/effects.js";
import { link, scan } from "../../verify/checks/scan.js";
import { formOf } from "../types/declarations.js";
import type { Demand } from "./demand.js";
import { BodyEvidence } from "./sites.js";

// What the bodies of one graph are checked with.
export class Facts {
    readonly headers: borrow<Headers, headers>;
    readonly demand: borrow<Demand, demand>;

    constructor(headers: Headers, demand: Demand) {
        this.headers = headers;
        this.demand = demand;
    }
}

// The operations of a closed application are numbered after selection.
// Its proof uses those numbers, including those of each surviving arrow.
export class Projected {
    // Only a requested inspection keeps this completed substitution until publication.
    relocation: PairIndex | null;
    arrows: Uint32Vector | null;
    bodies: List<Body>;
    readonly ways: List<Ways> | null;
    readonly omissions: uint32;

    constructor(bodies: owned<List<Body>>, ways: owned<List<Ways> | null>, omissions: uint32) {
        this.omissions = omissions;
        this.relocation = null;
        this.arrows = null;
        this.bodies = move(bodies);
        this.ways = move(ways);
    }
}

export function direct(bodies: owned<List<Body> | null>): Projected | null {
    return bodies === null ? null : new Projected(move(bodies), null, 0);
}

// A function and its arrows.
export class Group {
    readonly instance: InstanceId;
    // The number of the first closure.
    readonly first: uint32;
    projected: Projected;

    constructor(instance: InstanceId, first: uint32, bodies: owned<Projected>) {
        this.instance = instance;
        this.first = first;
        this.projected = move(bodies);
    }
}

// The bodies of functions with their arrows until all are known. Symbols and instances both use this queue. An alias inherits
// failure from its declaration while keeping its own (possibly never) return type.
export class Pending {
    aliases: PairIndex;
    groups: List<Projected | null>;
    // The number of the first closure of each group.
    firsts: Uint32Vector;
    // One for each group of a template in which closed types can answer a test or give a number.
    varied: Uint32Vector;
    // The groups before it are published. The others are only checked and have constants of their own.
    published: uint32;

    constructor() {
        this.aliases = new PairIndex();
        this.groups = createList<Projected | null>();
        this.firsts = new Uint32Vector(0xffff_ffff);
        this.varied = new Uint32Vector(0xffff_ffff);
        this.published = 0;
    }

    count(): uint32 {
        return rowCount(this.groups);
    }

    // The function comes first. `first` is the number of the first closure.
    add(this: mut<Pending>, first: uint32, bodies: owned<Projected | null>): void {
        this.firsts.append(first);
        this.varied.append(0);
        appendRow<Projected | null>(this.groups, move(bodies));
    }

    alias(this: mut<Pending>, representative: uint32): void {
        const position = this.count();
        this.aliases.insert(position, 0, representative);
        this.add(0, null);
    }

    take(this: mut<Pending>, position: uint32): Group | null {
        const bodies = exchangeRow<Projected | null>(this.groups, position, null);
        return bodies === null
            ? null
            : new Group(new Id<InstanceKey>(position), this.firsts.at(position), move(bodies));
    }

    // What every body does, or with `always` only what it does with every type.
    effects(
        facts: Facts,
        constants: Arena<Constant>,
        hidden: Arena<Constant>,
        always: boolean,
        reports: mut<Reports>,
    ): Effects | null {
        const types = facts.headers.types();
        const demand: borrow<Demand> = facts.demand;
        let summaries = new Summaries(demand.count());
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            const header = demand.header(i);
            const form = formOf(header.suspension);
            summaries.effects.declare(!types.kind(header.bodyResult).same(kindNever), !form.same(ordinaryForm));
        }
        for (let i: uint32 = 0; i < demand.arrows.count(); i += 1) {
            const id = new Id<ClosureKey>(i);
            const row = demand.arrows.at(id);
            const given = types.resultType(row.type);
            const waits = formOf(row.suspension).waits;
            summaries.effects.declare(!types.kind(waits ? types.argument(given, 0) : given).same(kindNever), waits);
        }
        const graph = new Graph(this, facts, constants, hidden, always);
        for (let i: uint32 = 0; i < summaries.effects.count(); i += 1) {
            graph.relate(summaries, new Id<Effect>(i));
        }
        return solve(move(summaries), graph, reports);
    }
}

// The bodies while their effects are found. The closures come after the instances.
class Graph implements Bodies {
    private readonly pending: borrow<Pending, pending>;
    private readonly facts: borrow<Facts, facts>;
    private readonly constants: borrow<Arena<Constant>, constants>;
    private readonly hidden: borrow<Arena<Constant>, hidden>;
    // One more than the function of each closure. Zero if its body is not here.
    private homes: Uint32Vector;
    private readonly always: boolean;

    constructor(pending: Pending, facts: Facts, constants: Arena<Constant>, hidden: Arena<Constant>, always: boolean) {
        this.always = always;
        this.pending = pending;
        this.facts = facts;
        this.constants = constants;
        this.hidden = hidden;
        let homes = zeros(facts.demand.arrows.count());
        for (let i: uint32 = 0; i < pending.count(); i += 1) {
            const bodies: borrow<Projected | null> = rowAt(pending.groups, i);
            const count: uint32 = bodies === null ? 1 : rowCount(bodies.bodies);
            for (let at: uint32 = 1; at < count; at += 1) {
                homes.replace(pending.firsts.at(i) + at - 1, i + 1);
            }
        }
        this.homes = move(homes);
    }

    private name(row: EffectId): BodyId {
        const count = this.facts.demand.count();
        return row.position < count ? new Id<InstanceKey>(row.position) : new Id<ClosureKey>(row.position - count);
    }

    // The function that the body is written in. Null if the body is not here.
    private home(row: EffectId): uint32 | null {
        const count = this.facts.demand.count();
        const home: uint32 = row.position < count ? row.position + 1 : this.homes.at(row.position - count);
        return home === 0 || rowAt(this.pending.groups, home - 1) === null ? null : home - 1;
    }

    private place(row: EffectId, home: uint32): uint32 {
        const count = this.facts.demand.count();
        return row.position < count ? 0 : row.position - count - this.pending.firsts.at(home) + 1;
    }

    private asking(home: uint32): Asking {
        if (!this.always) {
            return askEffects;
        }
        return this.pending.varied.at(home) === 0 ? askAlways : askBefore;
    }

    private alias(row: EffectId): InstanceId | null {
        const known = this.pending.aliases.lookup(row.position, 0);
        return known === null || row.position >= this.facts.demand.count() ? null : new Id<InstanceKey>(known);
    }

    relate(summaries: mut<Summaries>, row: EffectId): void {
        const id = this.name(row);
        const home = this.home(row);
        const other = this.alias(row);
        if (home === null) {
            if (other !== null) {
                summaries.relies(id, other);
            }
            return;
        }
        const bodies: borrow<Projected | null> = rowAt(this.pending.groups, home);
        if (bodies === null) {
            return;
        }
        const constants: borrow<Arena<Constant>> = home < this.pending.published ? this.constants : this.hidden;
        const evidence = new BodyEvidence(constants, this.facts.demand, this.facts.headers, id);
        link(summaries, id, rowAt(bodies.bodies, this.place(row, home)), evidence);
    }

    walk(effects: Effects, row: EffectId, reports: mut<Reports>): Escaped | null {
        const home = this.home(row);
        const other = this.alias(row);
        const nothing = new Escaped(false, false);
        if (home === null) {
            return other === null ? nothing : effects.of(effects.row(other));
        }
        const bodies: borrow<Projected | null> = rowAt(this.pending.groups, home);
        if (bodies === null) {
            return nothing;
        }
        const constants: borrow<Arena<Constant>> = home < this.pending.published ? this.constants : this.hidden;
        const evidence = new BodyEvidence(constants, this.facts.demand, this.facts.headers, this.name(row));
        return scan(
            new Course(rowAt(bodies.bodies, this.place(row, home)), effects, evidence, this.asking(home)),
            reports,
        );
    }
}
