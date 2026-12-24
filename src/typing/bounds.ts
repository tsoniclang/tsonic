import { Id } from "../base/id.js";
import { issueINDEX01, issueNUM04 } from "../diagnostics/codes.js";
import { chargeExpression } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { type borrow, is, move, type mut, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { Evaluation } from "../syntax/statement.js";
import type { Syntax } from "../syntax/tree.js";
import { insideAt } from "../types/domains.js";
import type { Types } from "../types/formation.js";
import { exceededWidth, NumberSet, OpenOperation, type SelectedOperation, shifts } from "../types/open-numbers.js";
import { Scalar } from "../types/value.js";
import type { TypedRows } from "./body.js";
import { Calculation, Element, ModuleRead, OpenCalculation, Required, type TypedExpression } from "./expressions.js";
import { Known, type Value } from "./known.js";
import { type TypedStatement, Update } from "./statements.js";

export function shiftLimit(syntax: Syntax, types: Types, site: NodeId, operation: SelectedOperation, count: Value): Finding | null {
    if (!shifts(operation) || !is<Scalar>(count)) return null;
    const set = is<OpenOperation>(operation) ? types.numbers(operation.type) : NumberSet.of(operation.domain);
    const width = set === null ? null : exceededWidth(set, count.bits.low);
    if (width === null) return null;
    return Finding.difference(issueNUM04, syntax.span(syntax.child(site, 1)), syntax.span(syntax.child(site, 0)),
        width - 1, count.bits.low);
}

export function indexLimit(syntax: Syntax, base: NodeId, index: NodeId, size: uint32 | null, value: uint32 | null): Finding | null {
    if (size === null || value === null || value < size) return null;
    return Finding.difference(issueINDEX01, syntax.span(index), syntax.span(base), size, value);
}

export interface Completed {
    value(row: TypedExpression): Value;
}

export class Bounds {
    private readonly syntax: borrow<Syntax, syntax>;
    private readonly types: borrow<Types, types>;
    private readonly answers: borrow<Completed, answers>;

    constructor(syntax: Syntax, types: Types, answers: Completed) {
        this.syntax = syntax;
        this.types = types;
        this.answers = answers;
    }

    private expression(rows: TypedRows, known: Known, row: TypedExpression): Finding | null {
        const form = row.meaning;
        if (is<Calculation>(form)) {
            return shiftLimit(this.syntax, this.types, row.node, form.operation, known.constant(rows.expressions, form.right));
        }
        if (is<OpenCalculation>(form)) {
            const count = form.right;
            return count === null ? null
                : shiftLimit(this.syntax, this.types, row.node, form.operation, known.constant(rows.expressions, count));
        }
        if (!is<Element>(form) || form.bound === null || insideAt(this.types.kind(form.bound)) !== null) return null;
        const value = known.constant(rows.expressions, form.index);
        if (!is<Scalar>(value)) return null;
        const base = rows.expressions.at(form.base).node;
        const site = rows.expressions.at(form.index).node;
        return indexLimit(this.syntax, base, site, this.types.size(form.bound), value.bits.low);
    }

    // The source and the operation choices stay fixed. Only the newly completed values can change a bound.
    check(rows: TypedRows, reports: mut<Reports>): boolean {
        if (!rows.pendingBounds) return true;
        const site = rows.expressions.at(rows.expressionAt(0)).node;
        const count = rows.expressions.count() + rows.statements.count();
        if (!reports.admitWork(chargeExpression, count, this.syntax.span(site))) return false;
        let known = new Known();
        for (let i: uint32 = 0; i < rows.expressions.count(); i += 1) {
            const id = rows.expressionAt(i);
            const row = rows.expressions.at(id);
            const value = is<ModuleRead | Required>(row.meaning) ? this.answers.value(row) : null;
            known.update(rows.known, rows.expressions, id, value);
            const finding = this.expression(rows, known, row);
            if (finding === null) continue;
            reports.report(move(finding));
            return false;
        }
        for (let i: uint32 = 0; i < rows.statements.count(); i += 1) {
            const row = rows.statements.at(new Id<TypedStatement>(i));
            const action = row.action;
            if (!is<Update>(action)) continue;
            const value = known.constant(rows.expressions, action.value);
            const data = this.syntax.production(row.node);
            const site = is<Evaluation>(data) ? data.expression.of(row.node) : row.node;
            const finding = shiftLimit(this.syntax, this.types, site, action.operation, value);
            if (finding === null) continue;
            reports.report(move(finding));
            return false;
        }
        return true;
    }
}
