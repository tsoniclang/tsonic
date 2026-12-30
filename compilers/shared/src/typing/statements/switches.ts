import { scalarChoices } from "../../types/formation/scalar-choices.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { issueSWITCH01, issueSWITCH02, issueSWITCH04 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { declaredText } from "../../signatures/relations/declared-text.js";
import type { Span } from "../../source/span.js";
import { CaseLabel, caseOther } from "../../syntax/tokens/leaves.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { CaseTest, type Clause, type Switch } from "../../syntax/nodes/statement.js";
import { kindAbsence, kindNever, kindUnion } from "../../types/domains/domains.js";
import { noScalars, scalarCount, scalarKind, ScalarSet } from "../../types/builtins/open-numbers.js";
import { includes, partition } from "../../types/relations/patterns.js";
import { noArguments, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { closeScope } from "../branches/exits.js";
import { invalidOperand } from "../places/findings.js";
import { type ExpressionId, Faulty, Read, Tested, type TypedExpression } from "../rows/expressions.js";
import { type Exits, exits } from "../context/narrowing.js";
import { Request } from "../choices/operands.js";
import { constantNames, Steps } from "../patterns/steps.js";
import { absenceTest, Pattern } from "../values/patterns.js";
import { prove, Proven, Question as ProofQuestion } from "../../signatures/relations/conditions.js";
import { checkExpression } from "../expressions/spine.js";
import {
    CaseArm,
    CaseKey,
    SwitchChoice,
    type Sequence,
    type StatementId,
    type TypedStatement,
} from "../rows/statements.js";
import { CaseValues, comparable, held, onlyValues, ValueCase } from "./value-cases.js";

const notANumber = "Nothing is equal to NaN.";

// A case that has taken members.
class Taken {
    readonly site: Span;
    readonly type: TypeId;

    constructor(site: Span, type: TypeId) {
        this.site = site;
        this.type = type;
    }
}

// A `switch` while its cases are checked. Each case sees the members that the cases before it have left.
export class Cases {
    private readonly value: NodeId;
    private readonly subject: ExpressionId;
    private readonly site: Span;
    // The declaration of a local without a name that has the value, if the operand is no place.
    private readonly keeping: Steps | null;
    // Whether control gets to the next case, and whether a member is left for it. An operand with a known value ends the first.
    private reached: boolean;
    private left: boolean;
    private rest: Exits;
    private end: Exits;
    private taken: List<Taken>;
    // For a type parameter and the position of a scalar type in its bound, the case that has taken it.
    private numbers: PairIndex;
    private values: CaseValues;
    // Whether the operand was refused for the values. One finding says it for all of them.
    private unfit: boolean;
    private chosen: List<CaseArm>;
    private otherwise: boolean;
    private valid: boolean;

    private constructor(context: Context, value: NodeId, subject: ExpressionId, keeping: owned<Steps | null>) {
        this.value = value;
        this.subject = subject;
        this.site = context.bindings.syntax().span(value);
        this.keeping = move(keeping);
        this.reached = context.exits.active;
        this.left = true;
        this.rest = exits(context.flow.facts.mark());
        this.end = exits(context.flow.facts.mark());
        this.taken = createList<Taken>();
        this.numbers = new PairIndex();
        this.values = new CaseValues();
        this.unfit = false;
        this.chosen = createList<CaseArm>();
        this.otherwise = false;
        this.valid = true;
    }

    static open(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        data: Switch,
        reports: mut<Reports>,
    ): Cases | null {
        const value = data.value.of(node);
        let steps = new Steps(rows, constantNames);
        const subject = checkExpression(context, rows, new Request(value, null, false), reports);
        if (subject === null) {
            return null;
        }
        const site = context.bindings.syntax().span(value);
        if (is<Faulty>(rows.expressions.at(subject).meaning)) {
            return null;
        }
        if (rows.places.stable(subject) !== null) {
            return new Cases(context, value, subject, null);
        }
        if (!onlyValues(context, node, data)) {
            reports.report(Finding.plain(issueSWITCH04, site, null));
            return null;
        }
        context.exits.openScope();
        const kept = held(context, rows, steps, subject, reports);
        if (kept === null) {
            closeScope(context, site, reports);
            return null;
        }
        return new Cases(context, value, kept, move(steps));
    }

    // The operand with what the cases before this one have left.
    private operand(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): ExpressionId | null {
        if (this.keeping === null) {
            return checkExpression(context, rows, new Request(this.value, null, false), reports);
        }
        const row: TypedExpression = rows.expressions.at(this.subject);
        const meaning = row.meaning;
        if (!is<Read>(meaning)) {
            throw new Error("Expected the local of the operand");
        }
        return rows.expression(row.node, row.type, new Read(meaning.local));
    }

    // The case that took what this type has, or a member with these fields. Null if the value never had it.
    private taker(
        context: mut<Context>,
        label: NodeId,
        type: TypeId,
        shape: boolean,
        reports: mut<Reports>,
    ): Span | null {
        for (let position: uint32 = 0; position < rowCount(this.taken); position += 1) {
            const row = rowAt(this.taken, position);
            if (shape) {
                const count = context.headers.types().memberCount(row.type);
                for (let i: uint32 = 0; i < count; i += 1) {
                    const member = context.headers.types().member(row.type, i);
                    const question = new ProofQuestion(context.declared(member), type, noArguments, label);
                    const mark = context.headers.claimMark();
                    const result = prove(context.bindings, context.headers, question, reports);
                    context.headers.rewindClaims(mark);
                    if (is<Proven>(result)) {
                        return row.site;
                    }
                }
                continue;
            }
            const split = partition(context.headers.editTypes(), type, row.type, reports, row.site);
            if (split === null) {
                return null;
            }
            if (!context.headers.types().kind(split.matched).same(kindNever)) {
                return row.site;
            }
        }
        return null;
    }

    private dead(this: mut<Cases>, context: Context, node: NodeId, related: Span | null, reports: mut<Reports>): void {
        reports.report(Finding.plain(issueSWITCH02, context.bindings.syntax().span(node), related));
        this.valid = false;
    }

    // The case takes these types of a bound. False if other cases have taken all of them, or if it has none of them.
    private take(this: mut<Cases>, parameter: TypeId, bound: ScalarSet, asked: ScalarSet): boolean {
        let fresh = false;
        for (let position: uint32 = 0; position < scalarCount; position += 1) {
            if (!bound.at(position) || !asked.at(position)) {
                continue;
            }
            if (this.numbers.insert(parameter.position, position, rowCount(this.taken)) === null) {
                fresh = true;
            }
        }
        return fresh;
    }

    // Whether the case takes something. A test says nothing about the type of a parameter whose bound has scalar types only, so
    // these are counted here.
    private fresh(this: mut<Cases>, context: Context, value: TypeId, asked: TypeId): boolean {
        const types = context.headers.types();
        let numbers = noScalars;
        let other = false;
        for (let slot: uint32 = 0; slot < types.memberCount(asked); slot += 1) {
            const type = types.member(asked, slot);
            const domain = ScalarSet.member(types.kind(type));
            if (domain === null) {
                other = true;
            } else {
                numbers = numbers.withMembers(domain);
                if (includes(types, value, type)) {
                    other = true;
                }
            }
        }
        for (let slot: uint32 = 0; slot < types.memberCount(value); slot += 1) {
            const type = types.member(value, slot);
            const bound = types.open(type) ? scalarChoices(types, context.declared(type)) : null;
            if (bound === null ? types.open(type) : this.take(type, bound, numbers)) {
                other = true;
            }
        }
        return other;
    }

    // Whether the cases have taken all scalar types of what is left.
    private covered(context: Context, remaining: TypeId): boolean {
        const types = context.headers.types();
        for (let slot: uint32 = 0; slot < types.memberCount(remaining); slot += 1) {
            const type = types.member(remaining, slot);
            const bound = types.open(type) ? scalarChoices(types, context.declared(type)) : null;
            if (bound === null) {
                return false;
            }
            for (let position: uint32 = 0; position < scalarCount; position += 1) {
                if (bound.at(position) && this.numbers.lookup(type.position, position) === null) {
                    return false;
                }
            }
        }
        return true;
    }

    // The test of one case with the members that are left, or null after a finding.
    private test(
        this: mut<Cases>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        label: NodeId,
        reports: mut<Reports>,
    ): CaseKey | null {
        const data = context.bindings.syntax().production(label);
        const pattern = is<CaseTest>(data)
            ? Pattern.of(context, label, data.type.of(label), data.shape, reports)
            : null;
        if (is<CaseTest>(data) && pattern === null) {
            this.valid = false;
            return null;
        }
        const shape = pattern !== null && pattern.shape;
        const type = pattern === null ? context.headers.types().existingPrimitive(kindAbsence) : pattern.type;
        if (!this.left) {
            const taker = this.taker(context, label, type, shape, reports);
            this.dead(context, label, taker, reports);
            return null;
        }
        const subject = this.operand(context, rows, reports);
        if (subject === null) {
            return null;
        }
        const id =
            pattern === null
                ? absenceTest(context, rows, label, subject, reports)
                : pattern.test(context, rows, label, subject, reports);
        const test = id === null ? null : rows.expressions.at(id).meaning;
        if (id === null || test === null || !is<Tested>(test)) {
            this.valid = false;
            return null;
        }
        if (test.known !== null && !test.known) {
            const taker = this.taker(context, label, type, shape, reports);
            this.dead(context, label, taker, reports);
            return null;
        }
        if (!shape && !this.fresh(context, rows.expressions.at(subject).type, type)) {
            const taker = this.taker(context, label, type, false, reports);
            this.dead(context, label, taker, reports);
            return null;
        }
        const site = context.bindings.syntax().span(label);
        appendRow(this.taken, new Taken(site, test.split.matched));
        return new CaseKey(subject, id);
    }

    // A case with a value takes no member.
    private equal(
        this: mut<Cases>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        label: NodeId,
        reports: mut<Reports>,
    ): CaseKey | null {
        if (!this.left) {
            const count = rowCount(this.taken);
            const taker = count === 0 ? null : rowAt(this.taken, count - 1).site;
            this.dead(context, label, taker, reports);
            return null;
        }
        const subject = this.operand(context, rows, reports);
        if (subject === null || this.unfit) {
            return null;
        }
        const row: TypedExpression = rows.expressions.at(subject);
        if (!is<Faulty>(row.meaning) && !comparable(context, row.type)) {
            this.unfit = true;
            this.valid = false;
            invalidOperand(context, row, "Scalar", null, reports);
            return null;
        }
        const found = ValueCase.check(context, rows, label, subject, reports);
        if (found === null) {
            this.valid = false;
            return null;
        }
        if (found.never()) {
            reports.report(Finding.hinted(issueSWITCH02, found.site, null, notANumber));
            this.valid = false;
            return null;
        }
        const earlier = this.values.earlier(found);
        if (earlier === null) {
            return new CaseKey(subject, found.test);
        }
        this.dead(context, label, earlier, reports);
        return null;
    }

    // Keep the checked keys even when the final key exhausts the remaining types.
    enter(
        this: mut<Cases>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        data: Clause,
        reports: mut<Reports>,
    ): List<CaseKey> {
        const mark = this.end.mark;
        let into = exits(mark);
        let arrives = false;
        let keys = createList<CaseKey>();
        this.otherwise = false;
        for (let position: uint32 = 0; position < data.labels.count && !reports.stopped(); position += 1) {
            const label = context.bindings.syntax().child(node, data.labels.first + position);
            const role = context.bindings.syntax().production(label);
            if (is<CaseLabel>(role) && role.same(caseOther)) {
                const count = rowCount(this.taken);
                const last = count === 0 ? null : rowAt(this.taken, count - 1).site;
                if (!this.left) {
                    this.dead(context, label, last, reports);
                } else {
                    context.flow.collect(into, context.headers.editTypes(), this.site, reports);
                }
                arrives = arrives || this.reached;
                this.left = false;
                this.otherwise = true;
                continue;
            }
            const asks = is<CaseLabel | CaseTest>(role);
            const key = asks ? this.test(context, rows, label, reports) : this.equal(context, rows, label, reports);
            if (key === null) {
                continue;
            }
            appendRow(keys, key);
            const test = key.test;
            const meaning = rows.expressions.at(test).meaning;
            if (is<Tested>(meaning)) {
                const fork = context.flow.split(rows, test, context.headers.editTypes(), this.site, reports);
                if (fork.enter(context.flow.facts, true)) {
                    context.flow.collect(into, context.headers.editTypes(), this.site, reports);
                }
                arrives = arrives || this.reached;
                const left = fork.enter(context.flow.facts, false);
                this.left = left && !this.covered(context, meaning.split.remaining);
            } else {
                const known = rows.known.test(rows.expressions, test);
                context.flow.collect(into, context.headers.editTypes(), this.site, reports);
                arrives = arrives || (this.reached && (known === null || known));
                if (known !== null && known) {
                    this.reached = false;
                }
            }
        }
        let rest = exits(mark);
        if (this.left) {
            context.flow.collect(rest, context.headers.editTypes(), this.site, reports);
        }
        this.rest = move(rest);
        context.exits.active = into.resume(context.flow.facts) && arrives;
        return move(keys);
    }

    leave(
        this: mut<Cases>,
        context: mut<Context>,
        node: NodeId,
        keys: owned<List<CaseKey>>,
        body: StatementId | null,
        reports: mut<Reports>,
    ): void {
        if (body === null) {
            this.valid = false;
        } else {
            appendRow(this.chosen, new CaseArm(node, move(keys), this.otherwise, body));
        }
        if (context.exits.active) {
            context.flow.collect(this.end, context.headers.editTypes(), this.site, reports);
        }
        this.rest.resume(context.flow.facts);
    }

    // One finding for each scalar type of the bound that no case takes. False if no finding is taken any more.
    private untaken(context: Context, parameter: TypeId, bound: ScalarSet, reports: mut<Reports>): boolean {
        for (let position: uint32 = 0; position < scalarCount; position += 1) {
            if (!bound.at(position) || this.numbers.lookup(parameter.position, position) !== null) {
                continue;
            }
            const type = context.headers.types().existingPrimitive(scalarKind(position));
            const name = declaredText(context.bindings, context.headers, type);
            if (!reports.report(Finding.named(issueSWITCH01, this.site, name, null))) {
                return false;
            }
        }
        return true;
    }

    // One finding for each member that no case takes.
    private missing(this: mut<Cases>, context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): void {
        const id = this.operand(context, rows, reports);
        this.valid = false;
        if (id === null) {
            return;
        }
        const types = context.headers.types();
        const type = rows.expressions.at(id).type;
        const union = types.kind(type).same(kindUnion);
        const count: uint32 = union ? types.alternativeCount(type) : 1;
        for (let position: uint32 = 0; position < count; position += 1) {
            const member = union ? types.alternative(type, position) : type;
            const bound = types.open(member) ? scalarChoices(types, context.declared(member)) : null;
            if (bound !== null) {
                if (!this.untaken(context, member, bound, reports)) {
                    return;
                }
                continue;
            }
            const name = declaredText(context.bindings, context.headers, member);
            if (!reports.report(Finding.named(issueSWITCH01, this.site, name, null))) {
                return;
            }
        }
    }

    // The local of the operand ends after the cases.
    close(
        this: owned<Cases>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        reports: mut<Reports>,
    ): SwitchChoice | Sequence | null {
        if (this.left && this.valid && !reports.stopped()) {
            this.missing(context, rows, reports);
        }
        context.exits.active = this.end.resume(context.flow.facts);
        if (this.keeping !== null) {
            closeScope(context, this.site, reports);
        }
        if (!this.valid || reports.stopped()) {
            return null;
        }
        const empty = createList<CaseArm>();
        const arms = move(this.chosen);
        this.chosen = move(empty);
        const result = new SwitchChoice(this.subject, rows.switches.add(move(arms)));
        if (this.keeping === null) {
            return result;
        }
        let children = new IdList<TypedStatement>();
        for (let position: uint32 = 0; position < this.keeping.statements.count(); position += 1) {
            children.append(this.keeping.statements.at(position));
        }
        children.append(rows.statement(this.value, result));
        return rows.sequence(children);
    }
}
