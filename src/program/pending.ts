import { PairIndex } from "../base/pair-index.js";
import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import type { Body } from "../core/body.js";
import type { Constant } from "../core/constant.js";
import type { InstanceKey } from "../core/key.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Bindings } from "../names/scopes.js";
import { move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, exchangeRow, type List, rowAt, rowCount } from "../platform/list.js";
import type { Headers } from "../signatures/publication.js";
import { kindNever } from "../types/domains.js";
import { type Effects, solve, Summaries } from "../verify/effects.js";
import { scan } from "../verify/scan.js";
import { Demand } from "./demand.js";
import { BodyEvidence } from "./sites.js";

// Symbols and instances both use this queue. An alias inherits failure from its declaration
// while keeping its own (possibly never) return type.
export class Pending {
    private aliases: PairIndex;
    private pending: List<Body | null>;
    privateConstants: Arena<Constant>;
    published: uint32;

    constructor() {
        this.aliases = new PairIndex();
        this.pending = createList<Body | null>();
        this.privateConstants = new Arena<Constant>();
        this.published = 0;
    }

    count(): uint32 { return rowCount(this.pending); }

    add(this: mut<Pending>, body: owned<Body | null>): void { appendRow(this.pending, move(body)); }

    alias(this: mut<Pending>, representative: uint32): void {
        const position = this.count();
        this.aliases.insert(position, 0, representative);
        this.add(null);
    }

    take(this: mut<Pending>, position: uint32): Body | null {
        return exchangeRow<Body | null>(this.pending, position, null);
    }

    effects(bindings: Bindings, headers: Headers, demand: Demand, constants: Arena<Constant>, reports: mut<Reports>): Effects | null {
        let summaries = new Summaries();
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            const type = demand.selected(i).header.bodyResult;
            summaries.declare(!headers.types().kind(type).same(kindNever));
        }
        const syntax = bindings.syntax();
        for (let i: uint32 = 0; i < demand.count(); i += 1) {
            const body = rowAt(this.pending, i);
            const instance = new Id<InstanceKey>(i);
            if (body === null) {
                const alias = this.aliases.lookup(i, 0);
                if (alias !== null) summaries.call(instance, new Id<InstanceKey>(alias));
                continue;
            }
            const evidence = i < this.published ? new BodyEvidence(syntax, constants, demand, headers, instance)
                : new BodyEvidence(syntax, this.privateConstants, demand, headers, instance);
            if (!scan(summaries, instance, body, evidence, reports)) return null;
        }
        return solve(move(summaries));
    }
}
