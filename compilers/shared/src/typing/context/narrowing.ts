import {
    Assumption,
    type Subject,
    type SubjectId,
    subjectOf,
    subjectScope,
    subjectType,
} from "../../types/formation/bounds.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { IdList } from "../../base/identity/list.js";
import { chargeFlow } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Facts } from "../../flow/facts.js";
import { Fork as Forked, type Merge, Paths } from "../../flow/paths.js";
import type { Passage } from "../../flow/routes.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { Node, NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";
import { partition } from "../../types/relations/patterns.js";
import { kindNever } from "../../types/domains/domains.js";
import { Either, Equal, Together, type TypeId, type TypeRow } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { type ExpressionId, Negation, Read, Tested, View } from "../rows/expressions.js";

// The place of the fact that nobody knows whether control gets here. No local has this number.
const doubtRoot: uint32 = 0xffff_fffe;

type States = Facts<Region, Subject>;
export type Exits = Paths<Region, Subject>;

export function exits(mark: uint32): Exits {
    return new Paths<Region, Subject>(mark);
}

// No fact means that every arm of the storage type is possible.
export class Union implements Merge<Region, Subject>, Passage<Region, Subject> {
    private types: mut<Types, types>;
    private reports: mut<Reports, reports>;
    private readonly site: Span;

    constructor(types: mut<Types>, reports: mut<Reports>, site: Span) {
        this.types = types;
        this.reports = reports;
        this.site = site;
    }

    admit(this: mut<Union>, work: uint32): boolean {
        return this.reports.admitWork(chargeFlow, work, this.site);
    }

    narrow(this: mut<Union>, previous: SubjectId | null, type: TypeId): SubjectId {
        const scope = previous === null ? null : subjectScope(this.types.bounds.subject(previous));
        return this.types.bounds.identify(subjectOf(scope, type));
    }

    both(this: mut<Union>, _key: RegionId, path: SubjectId, end: SubjectId): SubjectId {
        const left = subjectType(this.types.bounds.subject(path));
        const right = subjectType(this.types.bounds.subject(end));
        const split = partition(this.types, left, right, this.reports, this.site);
        return split === null || this.types.kind(split.matched).same(kindNever)
            ? end
            : this.types.bounds.join(path, end, split.matched, true, null);
    }

    private premise(this: mut<Union>, subject: Subject): TypeId | null {
        const count = rowCount(this.types.bounds.conditions(subject));
        if (count === 0) {
            const type = subjectType(subject);
            return this.types.open(type) || this.types.memberCount(type) !== 1
                ? null
                : this.types.predicate(new Equal(type));
        }
        if (count === 1) {
            return rowAt(this.types.bounds.conditions(subject), 0).predicate;
        }
        if (!this.admit(count)) {
            return null;
        }
        let predicates = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < count; i += 1) {
            predicates.append(rowAt(this.types.bounds.conditions(subject), i).predicate);
        }
        const terms = this.types.list(predicates);
        return this.types.predicate(new Together(terms));
    }

    // The common premises are already recorded by TypeBounds.join.
    private residue(this: mut<Union>, subject: Subject, other: Subject): TypeId | null {
        const count = rowCount(this.types.bounds.conditions(subject));
        const shared = rowCount(this.types.bounds.conditions(other));
        if (count === 0 || !this.admit(count) || !this.admit(shared)) {
            return null;
        }
        let omit = new PairIndex();
        for (let i: uint32 = 0; i < shared; i += 1) {
            omit.insert(rowAt(this.types.bounds.conditions(other), i).predicate.position, 0, 0);
        }
        let remaining = new IdList<TypeRow>();
        for (let i: uint32 = 0; i < count; i += 1) {
            const term = rowAt(this.types.bounds.conditions(subject), i).predicate;
            if (omit.lookup(term.position, 0) === null) {
                remaining.append(term);
            }
        }
        if (remaining.count() < 2) {
            return remaining.count() === 0 ? null : remaining.at(0);
        }
        const terms = this.types.list(remaining);
        return this.types.predicate(new Together(terms));
    }

    private alternatives(this: mut<Union>, predicate: TypeId, result: mut<IdList<TypeRow>>): boolean {
        let pending = new IdList<TypeRow>();
        let visited = new PairIndex();
        pending.append(predicate);
        while (pending.count() !== 0) {
            const id = pending.pop();
            if (visited.insert(id.position, 0, 0) !== null) {
                continue;
            }
            const term = this.types.at(id).shape;
            if (!is<Either>(term)) {
                result.append(id);
                continue;
            }
            const terms = term.terms;
            if (!this.admit(terms.count)) {
                return false;
            }
            for (let i = terms.count; i > 0; i -= 1) {
                pending.append(this.types.argument(terms, i - 1));
            }
        }
        return true;
    }

    private sameType(this: mut<Union>, left: SubjectId, right: SubjectId): SubjectId | null {
        const a = this.types.bounds.subject(left);
        const b = this.types.bounds.subject(right);
        const one = this.residue(a, b);
        if (one === null) {
            return this.reports.stopped() ? null : left;
        }
        const two = this.residue(b, a);
        if (two === null) {
            return this.reports.stopped() ? null : right;
        }
        let arms = new IdList<TypeRow>();
        let extra = new IdList<TypeRow>();
        if (!this.alternatives(one, arms) || !this.alternatives(two, extra)) {
            return null;
        }
        let known = new PairIndex();
        const before = arms.count();
        for (let i: uint32 = 0; i < before; i += 1) {
            known.insert(arms.at(i).position, 0, 0);
        }
        for (let i: uint32 = 0; i < extra.count(); i += 1) {
            if (known.lookup(extra.at(i).position, 0) === null) {
                arms.append(extra.at(i));
            }
        }
        if (arms.count() === before) {
            return left;
        }
        if (arms.count() === extra.count()) {
            return right;
        }
        const site = rowAt(this.types.bounds.conditions(a), 0).site;
        const terms = this.types.list(arms);
        const alternative = new Assumption(this.types.predicate(new Either(terms)), site);
        return this.types.bounds.join(left, right, subjectType(a), false, alternative);
    }

    private alternative(this: mut<Union>, left: SubjectId, right: SubjectId): Assumption | null {
        const a = this.types.bounds.subject(left);
        const b = this.types.bounds.subject(right);
        if (subjectScope(a) === null && subjectScope(b) === null) {
            return null;
        }
        const first = this.types.bounds.conditions(a);
        const second = this.types.bounds.conditions(b);
        const site: NodeId | null =
            rowCount(first) !== 0 ? rowAt(first, 0).site : rowCount(second) !== 0 ? rowAt(second, 0).site : null;
        if (site === null) {
            return null;
        }
        const one = this.premise(a);
        const two = this.premise(b);
        if (one === null || two === null || one.same(two)) {
            return null;
        }
        let arms = new IdList<TypeRow>();
        arms.append(one);
        arms.append(two);
        const terms = this.types.list(arms);
        return new Assumption(this.types.predicate(new Either(terms)), site);
    }

    merge(this: mut<Union>, _key: RegionId, left: SubjectId | null, right: SubjectId | null): SubjectId | null {
        if (left === null || right === null || this.reports.stopped()) {
            return null;
        }
        if (left.same(right)) {
            return left;
        }
        const covering = this.types.bounds.covering(left, right);
        if (covering !== null) {
            return covering;
        }
        if (subjectType(this.types.bounds.subject(left)).same(subjectType(this.types.bounds.subject(right)))) {
            return this.sameType(left, right);
        }
        let arms = new IdList<TypeRow>();
        arms.append(subjectType(this.types.bounds.subject(left)));
        arms.append(subjectType(this.types.bounds.subject(right)));
        const type = this.types.union(arms, this.reports, this.site);
        if (type === null) {
            return null;
        }
        const alternative = this.alternative(left, right);
        return this.types.bounds.join(left, right, type, false, alternative);
    }
}

export type Fork = Forked<Region, Subject>;

export function forked(mark: uint32): Fork {
    return new Forked<Region, Subject>(mark);
}

class Answer {
    readonly id: ExpressionId;
    fork: Fork;

    constructor(id: ExpressionId, fork: owned<Fork>) {
        this.id = id;
        this.fork = move(fork);
    }
}

// What a constant local has: its static term, or its type if the value is not known. Null if a move or a join has ended it.
export class StaticFact implements ImplicitlyCopyable {
    readonly term: SubjectId | null;

    constructor(term: SubjectId | null) {
        this.term = term;
    }
}

export class Narrowing {
    facts: States;
    // The declarations of the constant locals that a static argument or a request can read.
    inputs: PairIndex;
    // The same for the bodies around an arrow, with what holds where the arrow stands.
    private outsides: PairIndex;
    private outside: List<StaticFact>;
    // The declarations of constant locals that have a finding. A static argument that names one says nothing more.
    refused: PairIndex;
    private latest: List<Answer>;
    // The places whose fact a change has removed while a finalizer is open, and where each open finalizer starts.
    written: IdList<Region>;
    private watches: List<uint32>;

    constructor() {
        this.facts = new Facts<Region, Subject>();
        this.inputs = new PairIndex();
        this.outsides = new PairIndex();
        this.outside = createList<StaticFact>();
        this.refused = new PairIndex();
        this.latest = createList<Answer>();
        this.written = new IdList<Region>();
        this.watches = createList<uint32>();
    }

    // Null if nobody has remembered the local.
    staticFact(site: NodeId): StaticFact | null {
        const region = this.inputs.lookup(site.position, 0);
        if (region !== null) {
            return new StaticFact(this.facts.get(new Id<Region>(region)));
        }
        const row = this.outsides.lookup(site.position, 0);
        return row === null ? null : rowAt(this.outside, row);
    }

    private carry(this: mut<Narrowing>, site: uint32, fact: StaticFact | null): void {
        if (fact === null) {
            return;
        }
        this.outsides.insert(site, 0, rowCount(this.outside));
        appendRow(this.outside, fact);
    }

    // `outer` belongs to the body around the arrow of this one.
    enclose(this: mut<Narrowing>, outer: Narrowing): void {
        for (let i: uint32 = 0; i < outer.outsides.count(); i += 1) {
            this.carry(outer.outsides.leftAt(i), rowAt(outer.outside, i));
        }
        for (let i: uint32 = 0; i < outer.refused.count(); i += 1) {
            this.refused.insert(outer.refused.leftAt(i), 0, 0);
        }
        for (let i: uint32 = 0; i < outer.inputs.count(); i += 1) {
            const site = outer.inputs.leftAt(i);
            this.carry(site, outer.staticFact(new Id<Node>(site)));
        }
    }

    watch(this: mut<Narrowing>): void {
        appendRow(this.watches, this.written.count());
    }

    watched(): uint32 {
        return rowAt(this.watches, rowCount(this.watches) - 1);
    }

    // An outer finalizer also sees what the inner one has changed.
    unwatch(this: mut<Narrowing>): void {
        popRow(this.watches);
        if (rowCount(this.watches) === 0) {
            this.written.truncate(0);
        }
    }

    forgetAnswer(this: mut<Narrowing>): void {
        if (rowCount(this.latest) !== 0) {
            popRow(this.latest);
        }
    }

    private fact(rows: TypedRows, id: ExpressionId): SubjectId | null {
        const place = rows.places.stable(id);
        return place === null ? null : this.facts.get(place);
    }

    atRead(types: Types, rows: TypedRows, id: ExpressionId): Subject | null {
        const fact = this.fact(rows, id);
        if (fact === null) {
            return null;
        }
        const subject = types.bounds.subject(fact);
        return types.staticDomain(subjectType(subject)) === null ? subject : null;
    }

    current(types: Types, rows: TypedRows, id: ExpressionId): TypeId | null {
        const subject = this.atRead(types, rows, id);
        return subject === null ? null : subjectType(subject);
    }

    // Control goes on only if the function that was called gives something back, and its name has no meaning. This is a fact, so it
    // holds where ways meet only if it holds on all of them.
    doubt(this: mut<Narrowing>, rows: mut<TypedRows>, never: SubjectId): void {
        this.facts.set(rows.places.regions.root(doubtRoot), never);
    }

    doubted(rows: TypedRows): boolean {
        const place = rows.places.regions.rootAt(doubtRoot);
        return place !== null && this.facts.get(place) !== null;
    }

    // The declared type can also arise from joining all arms of a union.
    // It stays true for the local (including a callable holder), but gives
    // no guarantee that a write preserves facts about any of its fields.
    exclusive(
        this: mut<Narrowing>,
        types: Types,
        rows: mut<TypedRows>,
        id: ExpressionId,
        site: Span,
        reports: mut<Reports>,
    ): void {
        rows.write(id);
        const view = rows.expressions.at(id).meaning;
        const fact = is<Read>(view) ? this.fact(rows, id) : null;
        const subject = fact === null ? null : types.bounds.subject(fact);
        const declared =
            subject !== null &&
            subjectScope(subject) === null &&
            is<Read>(view) &&
            subjectType(subject).same(rows.locals.at(view.local).type);
        this.remove(rows, id, declared || (is<View>(view) && view.payload), site, reports);
    }

    // Something below the place has changed, but not which arm it holds.
    contents(this: mut<Narrowing>, rows: mut<TypedRows>, id: ExpressionId, site: Span, reports: mut<Reports>): void {
        rows.write(id);
        this.remove(rows, id, true, site, reports);
    }

    // The place has just got a value. The fact is what this value says about it.
    assign(
        this: mut<Narrowing>,
        rows: mut<TypedRows>,
        id: ExpressionId,
        fact: SubjectId | null,
        site: Span,
        reports: mut<Reports>,
    ): void {
        this.invalidate(rows, id, site, reports);
        const place = rows.places.stable(id);
        if (place !== null && fact !== null) {
            this.facts.set(place, fact);
        }
    }

    // A write to a field cannot change its containing union's active arm.
    invalidate(this: mut<Narrowing>, rows: mut<TypedRows>, id: ExpressionId, site: Span, reports: mut<Reports>): void {
        rows.write(id);
        this.remove(rows, id, false, site, reports);
    }

    // `payload` says that the place keeps its own arm.
    private remove(
        this: mut<Narrowing>,
        rows: TypedRows,
        id: ExpressionId,
        payload: boolean,
        site: Span,
        reports: mut<Reports>,
    ): void {
        const place = rows.places.at(id);
        const watching = rowCount(this.watches) !== 0;
        if (place === null || (this.facts.mark() === 0 && !watching)) {
            return;
        }
        const reach = rows.places.regions.changed(place, payload);
        if (!reports.admitWork(chargeFlow, reach.work, site)) {
            return;
        }
        for (let i: uint32 = 0; i < reach.places.count(); i += 1) {
            const current = reach.places.at(i);
            this.facts.set(current, null);
            if (watching) {
                this.written.append(current);
            }
        }
    }

    collect(
        this: mut<Narrowing>,
        destination: mut<Exits>,
        types: mut<Types>,
        site: Span,
        reports: mut<Reports>,
    ): boolean {
        if (!reports.admitWork(chargeFlow, destination.cost(this.facts), site)) {
            return false;
        }
        let union = new Union(types, reports, site);
        return destination.collect(this.facts, union);
    }

    private edge(
        this: mut<Narrowing>,
        rows: TypedRows,
        test: ExpressionId,
        answer: boolean,
        edge: mut<Exits>,
        join: mut<Union>,
    ): void {
        const known = rows.known.test(rows.expressions, test);
        if (known !== null && known !== answer) {
            return;
        }
        const meaning = rows.expressions.at(test).meaning;
        if (is<Tested>(meaning)) {
            const path = rows.places.stable(meaning.subject);
            if (path !== null) {
                const type = answer ? meaning.split.matched : meaning.split.remaining;
                const fact = join.narrow(this.facts.get(path), type);
                this.facts.set(path, fact);
            }
            const shape = meaning.question.predicate;
            if (answer && shape !== null) {
                for (let position: uint32 = 0; position < shape.count; position += 1) {
                    const lesson = rowAt(rows.lessons, shape.first + position);
                    this.facts.set(lesson.place, lesson.subject);
                }
            }
        }
        edge.collect(this.facts, join);
        this.facts.undo(edge.mark);
    }

    // An immediately enclosing condition may use the two answers of a logical expression separately.
    split(
        this: mut<Narrowing>,
        rows: TypedRows,
        test: ExpressionId,
        types: mut<Types>,
        site: Span,
        reports: mut<Reports>,
    ): Fork {
        let id = test;
        let inverted = false;
        while (true) {
            const meaning = rows.expressions.at(id).meaning;
            if (!is<Negation>(meaning)) {
                break;
            }
            inverted = !inverted;
            id = meaning.operand;
        }
        if (rowCount(this.latest) !== 0) {
            let last = popRow(this.latest);
            if (last.id.same(id)) {
                if (inverted) {
                    last.fork.reverse();
                }
                const empty = forked(0);
                const fork = move(last.fork);
                last.fork = move(empty);
                return move(fork);
            }
        }
        let fork = forked(this.facts.mark());
        let join = new Union(types, reports, site);
        this.edge(rows, id, !inverted, fork.yes, join);
        this.edge(rows, id, inverted, fork.no, join);
        return move(fork);
    }

    remember(
        this: mut<Narrowing>,
        id: ExpressionId,
        fork: owned<Fork>,
        types: mut<Types>,
        site: Span,
        reports: mut<Reports>,
    ): void {
        let all = exits(fork.yes.mark);
        if (fork.enter(this.facts, true)) {
            this.collect(all, types, site, reports);
        }
        if (fork.enter(this.facts, false)) {
            this.collect(all, types, site, reports);
        }
        all.resume(this.facts);
        if (rowCount(this.latest) !== 0) {
            popRow(this.latest);
        }
        appendRow(this.latest, new Answer(id, move(fork)));
    }
}
