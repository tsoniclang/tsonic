import { IdList } from "../base/id-list.js";
import { PairIndex } from "../base/pair-index.js";
import { issueSWITCH01, issueSWITCH02, issueSWITCH04 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, popRow, rowAt, rowCount } from "../platform/list.js";
import { declaredText } from "../signatures/declared-text.js";
import type { Span } from "../source/span.js";
import { CaseLabel, caseOther } from "../syntax/leaves.js";
import type { NodeId } from "../syntax/node.js";
import { CaseTest, type Clause, type Switch } from "../syntax/statement.js";
import { Kind, kindAbsence, kindBoolean, kindNever, kindUnion, numeric } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { domainAt, noNumbers, type NumberSet, numericTypes } from "../types/open-numbers.js";
import { includes, partition } from "../types/patterns.js";
import type { TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { type ExpressionId, Faulty, ShortCircuit, Tested } from "./expressions.js";
import { type Exits, exits } from "./narrowing.js";
import { Request } from "./operands.js";
import { absenceTest, Pattern } from "./patterns.js";
import { hasMember } from "./shared-fields.js";
import { checkExpression } from "./spine.js";
import { Branch, Evaluation, type Sequence, type StatementId, type TypedStatement } from "./statements.js";

// A case that has taken members.
class Taken {
    readonly site: Span;
    readonly type: TypeId;

    constructor(site: Span, type: TypeId) {
        this.site = site;
        this.type = type;
    }
}

// The cases with one body. Without a test they take everything that is left.
class Chosen {
    readonly node: NodeId;
    readonly test: ExpressionId | null;
    readonly body: StatementId;

    constructor(node: NodeId, test: ExpressionId | null, body: StatementId) {
        this.node = node;
        this.test = test;
        this.body = body;
    }
}

// A `switch` while its cases are checked. Each case sees the members that the cases before it have left.
export class Cases {
    private readonly value: NodeId;
    private readonly subject: ExpressionId;
    private readonly site: Span;
    // Whether control gets to the `switch`, and whether a member is left for the next case.
    private readonly entered: boolean;
    private left: boolean;
    private rest: Exits;
    private end: Exits;
    private taken: List<Taken>;
    // For a type parameter and the position of a numeric type in its bound, the case that has taken it.
    private numbers: PairIndex;
    private chosen: List<Chosen>;
    private valid: boolean;

    private constructor(context: Context, value: NodeId, subject: ExpressionId, site: Span) {
        this.value = value;
        this.subject = subject;
        this.site = site;
        this.entered = context.exits.active;
        this.left = true;
        this.rest = exits(context.flow.facts.mark());
        this.end = exits(context.flow.facts.mark());
        this.taken = createList<Taken>();
        this.numbers = new PairIndex();
        this.chosen = createList<Chosen>();
        this.valid = true;
    }

    static open(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, data: Switch, reports: mut<Reports>): Cases | null {
        const value = data.value.of(node);
        const subject = checkExpression(context, rows, new Request(value, null, false, false), reports);
        if (subject === null) return null;
        const site = context.bindings.syntax().span(value);
        if (is<Faulty>(rows.expressions.at(subject).meaning)) return null;
        if (rows.places.stable(subject) === null) {
            reports.report(Finding.plain(issueSWITCH04, site, null));
            return null;
        }
        return new Cases(context, value, subject, site);
    }

    // The case that took what this type has, or a member with these fields. Null if the value never had it.
    private taker(context: mut<Context>, type: TypeId, shape: boolean, reports: mut<Reports>): Span | null {
        for (let position: uint32 = 0; position < rowCount(this.taken); position += 1) {
            const row = rowAt(this.taken, position);
            if (shape) {
                if (hasMember(context, row.type, type, row.site, reports)) return row.site;
                continue;
            }
            const split = partition(context.headers.editTypes(), type, row.type, reports, row.site);
            if (split === null) return null;
            if (!context.headers.types().kind(split.matched).same(kindNever)) return row.site;
        }
        return null;
    }

    private dead(this: mut<Cases>, context: Context, node: NodeId, related: Span | null, reports: mut<Reports>): void {
        reports.report(Finding.plain(issueSWITCH02, context.bindings.syntax().span(node), related));
        this.valid = false;
    }

    // The case takes these types of a bound. False if other cases have taken all of them, or if it has none of them.
    private take(this: mut<Cases>, parameter: TypeId, bound: NumberSet, asked: NumberSet): boolean {
        let fresh = false;
        for (let position: uint32 = 0; position < numericTypes; position += 1) {
            if (!bound.at(position) || !asked.at(position)) continue;
            if (this.numbers.insert(parameter.position, position, rowCount(this.taken)) === null) fresh = true;
        }
        return fresh;
    }

    // Whether the case takes something. A test says nothing about the type of a parameter whose bound has numeric types only, so
    // these are counted here.
    private fresh(this: mut<Cases>, types: Types, value: TypeId, asked: TypeId): boolean {
        let numbers = noNumbers;
        let other = false;
        for (let slot: uint32 = 0; slot < types.memberCount(asked); slot += 1) {
            const type = types.member(asked, slot);
            const domain = numeric(types.kind(type));
            if (domain === null) other = true;
            else {
                numbers = numbers.joined(domain);
                if (includes(types, value, type)) other = true;
            }
        }
        for (let slot: uint32 = 0; slot < types.memberCount(value); slot += 1) {
            const type = types.member(value, slot);
            const bound = types.openNumbers(type);
            if (bound === null ? types.open(type) : this.take(type, bound, numbers)) other = true;
        }
        return other;
    }

    // Whether the cases have taken all numeric types of what is left.
    private covered(types: Types, remaining: TypeId): boolean {
        for (let slot: uint32 = 0; slot < types.memberCount(remaining); slot += 1) {
            const type = types.member(remaining, slot);
            const bound = types.openNumbers(type);
            if (bound === null) return false;
            for (let position: uint32 = 0; position < numericTypes; position += 1) {
                if (bound.at(position) && this.numbers.lookup(type.position, position) === null) return false;
            }
        }
        return true;
    }

    // The test of one case with the members that are left, or null after a finding.
    private test(this: mut<Cases>, context: mut<Context>, rows: mut<TypedRows>, label: NodeId, reports: mut<Reports>): ExpressionId | null {
        const data = context.bindings.syntax().production(label);
        const pattern = is<CaseTest>(data) ? Pattern.of(context, label, data.type.of(label), data.shape, reports) : null;
        if (is<CaseTest>(data) && pattern === null) {
            this.valid = false;
            return null;
        }
        const shape = pattern !== null && pattern.shape;
        const type = pattern === null ? context.headers.types().existingPrimitive(kindAbsence) : pattern.type;
        if (!this.left) {
            const taker = this.taker(context, type, shape, reports);
            this.dead(context, label, taker, reports);
            return null;
        }
        const subject = checkExpression(context, rows, new Request(this.value, null, false, false), reports);
        if (subject === null) return null;
        const id = pattern === null ? absenceTest(context, rows, label, subject, reports)
            : pattern.test(context, rows, label, subject, reports);
        const test = id === null ? null : rows.expressions.at(id).meaning;
        if (test === null || !is<Tested>(test)) {
            this.valid = false;
            return null;
        }
        if (test.known !== null && !test.known) {
            const taker = this.taker(context, type, shape, reports);
            this.dead(context, label, taker, reports);
            return null;
        }
        if (!shape && !this.fresh(context.headers.types(), rows.expressions.at(subject).type, type)) {
            const taker = this.taker(context, type, false, reports);
            this.dead(context, label, taker, reports);
            return null;
        }
        const site = context.bindings.syntax().span(label);
        appendRow(this.taken, new Taken(site, test.split.matched));
        return id;
    }

    // Goes from the labels of a body into it. The result is its test, or null if it takes everything that is left.
    enter(this: mut<Cases>, context: mut<Context>, rows: mut<TypedRows>, node: NodeId, data: Clause, reports: mut<Reports>): ExpressionId | null {
        const mark = this.end.mark;
        let into = exits(mark);
        let whole: ExpressionId | null = null;
        for (let position: uint32 = 0; position < data.labels.count && !reports.stopped(); position += 1) {
            const label = context.bindings.syntax().child(node, data.labels.first + position);
            const role = context.bindings.syntax().production(label);
            if (is<CaseLabel>(role) && role.same(caseOther)) {
                const count = rowCount(this.taken);
                const last = count === 0 ? null : rowAt(this.taken, count - 1).site;
                if (!this.left) this.dead(context, label, last, reports);
                else context.flow.collect(into, context.headers.editTypes(), this.site, reports);
                this.left = false;
                continue;
            }
            const test = this.test(context, rows, label, reports);
            if (test === null) continue;
            const fork = context.flow.split(rows, test, context.headers.editTypes(), this.site, reports);
            if (fork.enter(context.flow.facts, true)) context.flow.collect(into, context.headers.editTypes(), this.site, reports);
            const meaning = rows.expressions.at(test).meaning;
            const left = fork.enter(context.flow.facts, false);
            this.left = left && !(is<Tested>(meaning) && this.covered(context.headers.types(), meaning.split.remaining));
            const boolean = context.headers.types().existingPrimitive(kindBoolean);
            whole = whole === null ? test : rows.expression(label, boolean, new ShortCircuit(true, whole, test));
        }
        let rest = exits(mark);
        if (this.left) context.flow.collect(rest, context.headers.editTypes(), this.site, reports);
        this.rest = move(rest);
        context.exits.active = into.resume(context.flow.facts) && this.entered;
        return this.left ? whole : null;
    }

    leave(this: mut<Cases>, context: mut<Context>, node: NodeId, test: ExpressionId | null, body: StatementId | null, reports: mut<Reports>): void {
        if (body === null) this.valid = false;
        else appendRow(this.chosen, new Chosen(node, test, body));
        if (context.exits.active) context.flow.collect(this.end, context.headers.editTypes(), this.site, reports);
        this.rest.resume(context.flow.facts);
    }

    // One finding for each numeric type of the bound that no case takes. False if no finding is taken any more.
    private untaken(context: Context, parameter: TypeId, bound: NumberSet, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < numericTypes; position += 1) {
            if (!bound.at(position) || this.numbers.lookup(parameter.position, position) !== null) continue;
            const type = context.headers.types().existingPrimitive(new Kind(domainAt(position)));
            const name = declaredText(context.bindings, context.headers, type);
            if (!reports.report(Finding.named(issueSWITCH01, this.site, name, null))) return false;
        }
        return true;
    }

    // One finding for each member that no case takes.
    private missing(this: mut<Cases>, context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): void {
        const id = checkExpression(context, rows, new Request(this.value, null, false, false), reports);
        this.valid = false;
        if (id === null) return;
        const types = context.headers.types();
        const type = rows.expressions.at(id).type;
        const union = types.kind(type).same(kindUnion);
        const count: uint32 = union ? types.alternativeCount(type) : 1;
        for (let position: uint32 = 0; position < count; position += 1) {
            const member = union ? types.alternative(type, position) : type;
            const bound = types.openNumbers(member);
            if (bound !== null) {
                if (!this.untaken(context, member, bound, reports)) return;
                continue;
            }
            const name = declaredText(context.bindings, context.headers, member);
            if (!reports.report(Finding.named(issueSWITCH01, this.site, name, null))) return;
        }
    }

    // The cases become a chain of branches. The last one needs no test if nothing is left after it.
    close(this: mut<Cases>, context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): Branch | Sequence | null {
        if (this.left && this.valid && !reports.stopped()) this.missing(context, rows, reports);
        context.exits.active = this.end.resume(context.flow.facts);
        if (!this.valid || reports.stopped()) return null;
        const last = popRow(this.chosen);
        let other = last.body;
        while (rowCount(this.chosen) !== 0) {
            const row = popRow(this.chosen);
            const test = row.test;
            if (test === null) throw new Error("Nothing can follow a case that takes everything");
            const branch = new Branch(test, row.body, other);
            if (rowCount(this.chosen) === 0) return branch;
            other = rows.statement(row.node, branch);
        }
        let children = new IdList<TypedStatement>();
        children.append(rows.statement(this.value, new Evaluation(this.subject)));
        children.append(other);
        return rows.sequence(children);
    }
}
