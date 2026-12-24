import type { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Body } from "../core/body.js";
import { ordinaryForm } from "../core/function.js";
import type { Constant } from "../core/constant.js";
import { ClosureKey, type InstanceId, InstanceKey } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import { type borrow, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/completed.js";
import { kindNever } from "../types/domains.js";
import { type Effects, solve, Summaries } from "../verify/effects.js";
import { doubts, scan } from "../verify/scan.js";
import { formOf } from "./declarations.js";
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

// A function and its arrows.
export class Group {
    readonly instance: InstanceId;
    // The number of the first closure.
    readonly first: uint32;
    bodies: List<Body>;

    constructor(instance: InstanceId, first: uint32, bodies: owned<List<Body>>) {
        this.instance = instance;
        this.first = first;
        this.bodies = move(bodies);
    }
}

// The bodies of functions with their arrows until all are known. Symbols and instances both use this queue. An alias inherits
// failure from its declaration while keeping its own (possibly never) return type.
export class Pending {
    private aliases: PairIndex;
    private groups: List<List<Body> | null>;
    // The number of the first closure of each group.
    private firsts: Uint32Vector;
    // The groups before it are published. The others are only checked and have constants of their own.
    published: uint32;

    constructor() {
        this.aliases = new PairIndex();
        this.groups = createList<List<Body> | null>();
        this.firsts = new Uint32Vector(0xffff_ffff);
        this.published = 0;
    }

    count(): uint32 { return rowCount(this.groups); }

    // The function comes first. `first` is the number of the first closure.
    add(this: mut<Pending>, first: uint32, bodies: owned<List<Body> | null>): void {
        this.firsts.append(first);
        appendRow<List<Body> | null>(this.groups, move(bodies));
    }

    alias(this: mut<Pending>, representative: uint32): void {
        const position = this.count();
        this.aliases.insert(position, 0, representative);
        this.add(0, null);
    }

    take(this: mut<Pending>, position: uint32): Group | null {
        const bodies = exchangeRow<List<Body> | null>(this.groups, position, null);
        return bodies === null ? null : new Group(new Id<InstanceKey>(position), this.firsts.at(position), move(bodies));
    }

    private scan(summaries: mut<Summaries>, facts: Facts, constants: Arena<Constant>, position: uint32,
        reports: mut<Reports>): boolean {
        const instance = new Id<InstanceKey>(position);
        const bodies: borrow<List<Body> | null> = rowAt(this.groups, position);
        if (bodies === null) {
            const alias = this.aliases.lookup(position, 0);
            if (alias === null) return true;
            summaries.call(instance, new Id<InstanceKey>(alias));
            summaries.relies(instance, new Id<InstanceKey>(alias));
            return true;
        }
        const own = new BodyEvidence(constants, facts.demand, facts.headers, instance);
        if (!scan(summaries, instance, rowAt(bodies, 0), own, reports)) return false;
        if (facts.demand.symbolic) doubts(summaries, instance, rowAt(bodies, 0), own);
        for (let i: uint32 = 1; i < rowCount(bodies); i += 1) {
            const closure = new Id<ClosureKey>(this.firsts.at(position) + i - 1);
            const evidence = new BodyEvidence(constants, facts.demand, facts.headers, closure);
            if (!scan(summaries, closure, rowAt(bodies, i), evidence, reports)) return false;
            if (facts.demand.symbolic) doubts(summaries, closure, rowAt(bodies, i), evidence);
        }
        return true;
    }

    effects(facts: Facts, constants: Arena<Constant>, hidden: Arena<Constant>, reports: mut<Reports>): Effects | null {
        const types = facts.headers.types();
        const demand: borrow<Demand> = facts.demand;
        let summaries = new Summaries(demand.count());
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            const form = formOf(demand.bindings, demand.bindings.definition(demand.at(i)));
            summaries.declare(!types.kind(demand.selected(i).header.bodyResult).same(kindNever), !form.same(ordinaryForm));
        }
        for (let i: uint32 = 0; i < demand.arrows.count(); i += 1) {
            const id = new Id<ClosureKey>(i);
            const given = types.resultType(demand.arrows.type(id));
            const waits = formOf(demand.bindings, demand.arrows.node(id)).waits;
            summaries.declare(!types.kind(waits ? types.argument(given, 0) : given).same(kindNever), waits);
        }
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            const own: borrow<Arena<Constant>> = i < this.published ? constants : hidden;
            if (!this.scan(summaries, facts, own, i, reports)) return null;
        }
        return solve(move(summaries));
    }
}
