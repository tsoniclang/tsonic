import { PairIndex } from "../base/pair-index.js";
import { IdList } from "../base/id-list.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { Facts } from "../flow/facts.js";
import { type Merge, Paths } from "../flow/paths.js";
import type { Passage } from "../flow/routes.js";
import type { Region, RegionId } from "../flow/regions.js";
import { is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { Span } from "../source/span.js";
import type { Types } from "../types/formation.js";
import { partition } from "../types/patterns.js";
import { kindNever } from "../types/domains.js";
import type { TypeId, TypeRow } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { type ExpressionId, Negation, Read, Tested, View } from "./expressions.js";

// The place of the fact that nobody knows whether control gets here. No local has this number.
const doubtRoot: uint32 = 0xffff_fffe;

type States = Facts<Region, TypeRow>;
export type Exits = Paths<Region, TypeRow>;

export function exits(mark: uint32): Exits { return new Paths<Region, TypeRow>(mark); }

// No fact means that every arm of the storage type is possible.
export class Union implements Merge<Region, TypeRow>, Passage<Region, TypeRow> {
    private types: mut<Types, types>;
    private reports: mut<Reports, reports>;
    private readonly site: Span;

    constructor(types: mut<Types>, reports: mut<Reports>, site: Span) {
        this.types = types;
        this.reports = reports;
        this.site = site;
    }

    admit(this: mut<Union>, work: uint32): boolean { return this.reports.admitWork(chargeFlow, work, this.site); }

    both(this: mut<Union>, _key: RegionId, path: TypeId, end: TypeId): TypeId {
        const split = partition(this.types, path, end, this.reports, this.site);
        return split === null || this.types.kind(split.matched).same(kindNever) ? end : split.matched;
    }

    merge(this: mut<Union>, _key: RegionId, left: TypeId | null, right: TypeId | null): TypeId | null {
        if (left === null || right === null || this.reports.stopped()) return null;
        let arms = new IdList<TypeRow>();
        arms.append(left);
        arms.append(right);
        return this.types.union(arms, this.reports, this.site);
    }
}

export class Fork {
    yes: Exits;
    no: Exits;
    private inverted: boolean;

    constructor(mark: uint32) {
        this.yes = exits(mark);
        this.no = exits(mark);
        this.inverted = false;
    }

    reverse(this: mut<Fork>): void { this.inverted = !this.inverted; }

    enter(facts: mut<States>, positive: boolean): boolean {
        return positive !== this.inverted ? this.yes.resume(facts) : this.no.resume(facts);
    }
}

class Answer {
    readonly id: ExpressionId;
    fork: Fork;

    constructor(id: ExpressionId, fork: owned<Fork>) {
        this.id = id;
        this.fork = move(fork);
    }
}

export class Narrowing {
    facts: States;
    // Only local declarations that also occur as possible static arguments.
    inputs: PairIndex;
    private latest: List<Answer>;
    // The places whose fact a change has removed while a finalizer is open, and where each open finalizer starts.
    written: IdList<Region>;
    private watches: List<uint32>;

    constructor() {
        this.facts = new Facts<Region, TypeRow>();
        this.inputs = new PairIndex();
        this.latest = createList<Answer>();
        this.written = new IdList<Region>();
        this.watches = createList<uint32>();
    }

    watch(this: mut<Narrowing>): void { appendRow(this.watches, this.written.count()); }

    watched(): uint32 { return rowAt(this.watches, rowCount(this.watches) - 1); }

    // An outer finalizer also sees what the inner one has changed.
    unwatch(this: mut<Narrowing>): void {
        popRow(this.watches);
        if (rowCount(this.watches) === 0) this.written.truncate(0);
    }

    forgetAnswer(this: mut<Narrowing>): void {
        if (rowCount(this.latest) !== 0) popRow(this.latest);
    }

    current(rows: TypedRows, id: ExpressionId): TypeId | null {
        const place = rows.places.stable(id);
        return place === null ? null : this.facts.get(place);
    }

    // Control goes on only if the function that was called gives something back, and its name has no meaning. This is a fact, so it
    // holds where ways meet only if it holds on all of them.
    doubt(this: mut<Narrowing>, rows: mut<TypedRows>, never: TypeId): void { this.facts.set(rows.places.regions.root(doubtRoot), never); }

    doubted(rows: TypedRows): boolean {
        const place = rows.places.regions.rootAt(doubtRoot);
        return place !== null && this.facts.get(place) !== null;
    }

    // A fact with the declared type of a local is about a function. Nobody can store another kind of function there.
    exclusive(this: mut<Narrowing>, rows: mut<TypedRows>, id: ExpressionId, site: Span, reports: mut<Reports>): void {
        rows.write(id);
        const view = rows.expressions.at(id).meaning;
        const fact = is<Read>(view) ? this.current(rows, id) : null;
        if (fact !== null && is<Read>(view) && fact.same(rows.locals.at(view.local).type)) return;
        this.remove(rows, id, is<View>(view) && view.payload, site, reports);
    }

    // Something below the place has changed, but not which arm it holds.
    contents(this: mut<Narrowing>, rows: mut<TypedRows>, id: ExpressionId, site: Span, reports: mut<Reports>): void {
        rows.write(id);
        this.remove(rows, id, true, site, reports);
    }

    // The place has just got a value. The fact is what this value says about it.
    assign(this: mut<Narrowing>, rows: mut<TypedRows>, id: ExpressionId, fact: TypeId | null, site: Span, reports: mut<Reports>): void {
        this.invalidate(rows, id, site, reports);
        const place = rows.places.stable(id);
        if (place !== null && fact !== null) this.facts.set(place, fact);
    }

    // A write to a field cannot change its containing union's active arm.
    invalidate(this: mut<Narrowing>, rows: mut<TypedRows>, id: ExpressionId, site: Span, reports: mut<Reports>): void {
        rows.write(id);
        this.remove(rows, id, false, site, reports);
    }

    // `payload` says that the place keeps its own arm.
    private remove(this: mut<Narrowing>, rows: TypedRows, id: ExpressionId, payload: boolean, site: Span,
        reports: mut<Reports>): void {
        const place = rows.places.at(id);
        const watching = rowCount(this.watches) !== 0;
        if (place === null || (this.facts.mark() === 0 && !watching)) return;
        const destination = rows.places.regions.at(place);
        let pending = new IdList<Region>();
        pending.append(rows.places.anchor(place));
        while (pending.count() !== 0) {
            const current = pending.pop();
            if (!reports.admitWork(chargeFlow, destination.uncertain ? destination.depth + 1 : 1, site)) return;
            if (destination.uncertain && !rows.places.regions.overlaps(place, current)) continue;
            const inside = rows.places.regions.at(current).depth >= destination.depth;
            if (inside && !(payload && current.same(place))) {
                this.facts.set(current, null);
                if (watching) this.written.append(current);
            }
            let child = rows.places.regions.firstBelow(current);
            while (child !== null) {
                pending.append(child);
                child = rows.places.regions.next(child);
            }
        }
    }

    collect(this: mut<Narrowing>, destination: mut<Exits>, types: mut<Types>, site: Span, reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, destination.cost(this.facts), site)) return false;
        let union = new Union(types, reports, site);
        return destination.collect(this.facts, union);
    }

    private edge(this: mut<Narrowing>, rows: TypedRows, test: ExpressionId, answer: boolean,
        edge: mut<Exits>, join: mut<Union>): void {
        const known = rows.known.test(rows.expressions, test);
        if (known !== null && known !== answer) return;
        const meaning = rows.expressions.at(test).meaning;
        if (is<Tested>(meaning)) {
            const path = rows.places.stable(meaning.subject);
            if (path !== null) this.facts.set(path, answer ? meaning.split.matched : meaning.split.remaining);
            const shape = meaning.question.shape;
            if (answer && shape !== null) {
                for (let position: uint32 = 0; position < shape.count; position += 1) {
                    const lesson = rowAt(rows.lessons, shape.first + position);
                    this.facts.set(lesson.place, lesson.type);
                }
            }
        }
        edge.collect(this.facts, join);
        this.facts.undo(edge.mark);
    }

    // An immediately enclosing condition may use the two answers of a logical expression separately.
    split(this: mut<Narrowing>, rows: TypedRows, test: ExpressionId, types: mut<Types>, site: Span,
        reports: mut<Reports>): Fork {
        let id = test;
        let inverted = false;
        while (true) {
            const meaning = rows.expressions.at(id).meaning;
            if (!is<Negation>(meaning)) break;
            inverted = !inverted;
            id = meaning.operand;
        }
        if (rowCount(this.latest) !== 0) {
            let last = popRow(this.latest);
            if (last.id.same(id)) {
                if (inverted) last.fork.reverse();
                const empty = new Fork(0);
                const fork = move(last.fork);
                last.fork = move(empty);
                return move(fork);
            }
        }
        let fork = new Fork(this.facts.mark());
        let join = new Union(types, reports, site);
        this.edge(rows, id, !inverted, fork.yes, join);
        this.edge(rows, id, inverted, fork.no, join);
        return move(fork);
    }

    remember(this: mut<Narrowing>, id: ExpressionId, fork: owned<Fork>, types: mut<Types>, site: Span,
        reports: mut<Reports>): void {
        let all = exits(fork.yes.mark);
        if (fork.enter(this.facts, true)) this.collect(all, types, site, reports);
        if (fork.enter(this.facts, false)) this.collect(all, types, site, reports);
        all.resume(this.facts);
        if (rowCount(this.latest) !== 0) popRow(this.latest);
        appendRow(this.latest, new Answer(id, move(fork)));
    }
}
