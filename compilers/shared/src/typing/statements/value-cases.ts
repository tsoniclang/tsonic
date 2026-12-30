import { numericChoices } from "../../types/formation/scalar-choices.js";
import { issueSWITCH05 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import { CaseLabel, caseOther } from "../../syntax/tokens/leaves.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { CaseTest, Clause, type Switch } from "../../syntax/nodes/statement.js";
import { Calculation as Arithmetic } from "../../types/domains/arithmetic.js";
import { kindChar, kindBoolean, kindNever, kindString, numeric } from "../../types/domains/domains.js";
import { OpenNumber } from "../../types/builtins/open-numbers.js";
import { implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Scalar } from "../../types/domains/value.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, Faulty, type TypedExpression } from "../rows/expressions.js";
import { Operands, Request } from "../choices/operands.js";
import { lends } from "../places/pattern-sources.js";
import type { Steps } from "../patterns/steps.js";
import { Peers } from "../values/peers.js";
import { checkExpression } from "../expressions/spine.js";

type CaseValue = Scalar | string | OpenNumber;

// `===` on two values of one type.
function equal(left: CaseValue, right: CaseValue): boolean {
    if (is<string>(left)) {
        return is<string>(right) && left === right;
    }
    if (is<OpenNumber>(left)) {
        return is<OpenNumber>(right) && left.same(right);
    }
    if (left.kind.same(kindChar)) {
        return is<Scalar>(right) && right.kind.same(kindChar) && left.bits.word3 === right.bits.word3;
    }
    const domain = numeric(left.kind);
    if (!is<Scalar>(right) || domain === null) {
        return false;
    }
    let arithmetic = new Arithmetic();
    return arithmetic.equal(left.bits, right.bits, domain);
}

// Whether a value of this type can be asked for its value.
export function comparable(context: Context, type: TypeId): boolean {
    const types = context.headers.types();
    const kind = types.kind(type);
    return (
        numeric(kind) !== null ||
        kind.same(kindChar) ||
        kind.same(kindString) ||
        kind.same(kindBoolean) ||
        kind.same(kindNever) ||
        numericChoices(types, context.declared(type), true) !== null
    );
}

// Whether each case of the `switch` has a value or is `default`.
export function onlyValues(context: Context, node: NodeId, data: Switch): boolean {
    const syntax = context.bindings.syntax();
    for (let position: uint32 = 0; position < data.clauses.count; position += 1) {
        const clause = syntax.child(node, data.clauses.first + position);
        const form = syntax.production(clause);
        if (!is<Clause>(form)) {
            return false;
        }
        for (let slot: uint32 = 0; slot < form.labels.count; slot += 1) {
            const label = syntax.production(syntax.child(clause, form.labels.first + slot));
            if (is<CaseTest>(label) || (is<CaseLabel>(label) && !label.same(caseOther))) {
                return false;
            }
        }
    }
    return true;
}

// The operand in a local without a name: a loan or a copy, as for a `const`. The result reads it.
export function held(
    context: mut<Context>,
    rows: mut<TypedRows>,
    steps: mut<Steps>,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    const row: TypedExpression = rows.expressions.at(id);
    const site = context.bindings.syntax().span(row.node);
    const lent =
        lends(context, rows, id) &&
        !supportsCopy(
            context.headers.types(),
            context.flow.observed(context.headers.types(), rows, id, context.scope),
            implicitCopy,
            reports,
            site,
        );
    if (reports.stopped()) {
        return null;
    }
    return lent ? steps.hold(context, rows, id, reports) : steps.store(context, rows, id, true, reports);
}

// The question of one case, and its value. Without a value it is a constant that gets its value later.
export class ValueCase implements ImplicitlyCopyable {
    readonly site: Span;
    readonly test: ExpressionId;
    readonly value: CaseValue | null;

    private constructor(site: Span, test: ExpressionId, value: CaseValue | null) {
        this.site = site;
        this.test = test;
        this.value = value;
    }

    // Checked as the right side of `subject === …`.
    static check(
        context: mut<Context>,
        rows: mut<TypedRows>,
        label: NodeId,
        subject: ExpressionId,
        reports: mut<Reports>,
    ): ValueCase | null {
        const types = context.headers.types();
        const type = rows.expressions.at(subject).type;
        let peers = new Peers();
        const bare = peers.inspect(context.bindings.syntax(), label, reports) !== null;
        const expected = bare && numericChoices(types, context.declared(type), false) !== null ? type : null;
        const right = checkExpression(context, rows, new Request(label, expected, false), reports);
        if (right === null) {
            return null;
        }
        const row: TypedExpression = rows.expressions.at(right);
        const meaning = row.meaning;
        if (is<Faulty>(meaning)) {
            return null;
        }
        const site = context.bindings.syntax().span(label);
        const value: CaseValue | null = is<OpenNumber>(meaning)
            ? meaning
            : rows.known.constant(rows.expressions, right);
        const later = value === null && rows.known.open(rows.expressions, right);
        const truth = context.headers.types().kind(row.type).same(kindBoolean);
        if (
            truth ||
            (value === null && !later) ||
            (is<Scalar>(value) && !value.kind.same(kindChar) && numeric(value.kind) === null)
        ) {
            reports.report(Finding.plain(issueSWITCH05, site, null));
            return null;
        }
        const test = new Operands(subject, right).compared(context, rows, label, true, reports);
        return is<Faulty>(rows.expressions.at(test).meaning) ? null : new ValueCase(site, test, value);
    }

    // Nothing is equal to NaN.
    never(): boolean {
        return this.value !== null && !equal(this.value, this.value);
    }

    repeats(other: ValueCase): boolean {
        return this.value !== null && other.value !== null && equal(this.value, other.value);
    }
}

// The values that the cases have asked for.
export class CaseValues {
    private rows: List<ValueCase>;

    constructor() {
        this.rows = createList<ValueCase>();
    }

    // The case with the same value, or null. Then this one is kept.
    earlier(this: mut<CaseValues>, found: ValueCase): Span | null {
        for (let position: uint32 = 0; position < rowCount(this.rows); position += 1) {
            const row = rowAt(this.rows, position);
            if (found.repeats(row)) {
                return row.site;
            }
        }
        appendRow(this.rows, found);
        return null;
    }
}
