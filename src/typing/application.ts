import { IdList } from "../base/id-list.js";
import { issueNUM03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { type ImplicitlyCopyable, is, type mut, type uint32 } from "../platform/core.js";
import type { TypedRows } from "./body.js";
import { Collection } from "./arrays.js";
import { Family } from "../names/symbol.js";
import { choose } from "./candidates.js";
import { PartialCall } from "./callee.js";
import { Solution } from "./solutions.js";
import { CheckedCall, type DeclaredCall, Invocation, type Selection } from "./calls.js";
import { type Context } from "./context.js";
import { ScalarCall } from "./conversions.js";
import { NewError } from "./errors.js";
import { type ExpressionId, Faulty, type TypedExpression } from "./expressions.js";
import { Pattern } from "./patterns.js";
import { Explicit } from "./transfers.js";
import { faulty } from "./operands.js";

export class Apply implements ImplicitlyCopyable {
    readonly invocation: Invocation;
    readonly target: Selection;
    readonly priorChecks: uint32;

    constructor(invocation: Invocation, target: Selection, priorChecks: uint32) {
        this.invocation = invocation;
        this.target = target;
        this.priorChecks = priorChecks;
    }

    finish(context: mut<Context>, rows: mut<TypedRows>, results: mut<IdList<TypedExpression>>,
        checks: uint32, reports: mut<Reports>): ExpressionId {
        const target = this.target;
        const node = this.invocation.node;
        if (is<Pattern>(target)) {
            const result = target.apply(context, rows, node, results.pop(), reports);
            return result === null ? faulty(context, rows, node) : result;
        }
        if (is<Explicit>(target)) {
            const input = results.pop();
            const result = target.select(context, rows, input, reports);
            if (target.moving && result !== null) context.flow.invalidate(rows, input, context.bindings.syntax().span(node), reports);
            return result === null ? faulty(context, rows, node) : result;
        }
        if (is<CheckedCall>(target)) {
            const result = results.pop();
            const protectedValue = checks !== this.priorChecks;
            if (protectedValue || is<Faulty>(rows.expressions.at(result).meaning)) return result;
            reports.report(Finding.plain(issueNUM03, context.bindings.syntax().span(node), null));
            return faulty(context, rows, node);
        }
        if (is<NewError>(target)) {
            const result = target.apply(context, rows, node, results.pop(), reports);
            return result === null ? faulty(context, rows, node) : result;
        }
        if (is<ScalarCall>(target)) {
            const operand = results.pop();
            if (is<Faulty>(rows.expressions.at(operand).meaning)) return faulty(context, rows, node);
            const converted = target.select(context, rows, operand, reports);
            return converted === null ? faulty(context, rows, node) : converted;
        }
        let given = new IdList<TypedExpression>();
        if (is<PartialCall | Family>(target)) {
            let pending = new Solution(this.invocation);
            pending.collect(context, results);
            const candidate = is<Family>(target) ? choose(context, rows, pending, target, reports) : target;
            if (candidate === null) return faulty(context, rows, node);
            const resolved = pending.solve(context, rows, candidate, given, reports);
            if (resolved === null) return faulty(context, rows, node);
            return this.direct(context, rows, resolved, given, reports);
        }
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) given.append(results.pop());
        if (is<Collection>(target)) {
            const result = target.apply(context, rows, node, given, reports);
            return result === null ? faulty(context, rows, node) : result;
        }
        return this.direct(context, rows, target, given, reports);
    }

    // The last written input comes first in `given`.
    private direct(context: mut<Context>, rows: mut<TypedRows>, target: DeclaredCall, given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>): ExpressionId {
        const invocation = this.invocation;
        const node = invocation.node;
        const site = context.bindings.syntax().span(node);
        const count = invocation.count();
        let inputs = new IdList<TypedExpression>();
        let valid = target.acceptsReceiver(context, rows, reports);
        const receiver = target.receiver;
        const access = target.target.header.receiver;
        if (receiver !== null && access !== null && access.mutable()) context.flow.exclusive(rows, receiver, site, reports);
        for (let i: uint32 = 0; i < count; i += 1) {
            const grant = target.grant(context, i);
            const id = grant.source(rows, given.pop());
            inputs.append(id);
            const argument = rows.expressions.at(id);
            const source = invocation.argument(context.bindings.syntax(), i);
            if (!grant.accepts(context, rows, argument, reports)
                || !target.input(context, i).fits(context, source, argument.type, reports)) {
                valid = false;
            }
            if (grant.mode.mutable()) context.flow.exclusive(rows, id, site, reports);
            if (reports.stopped()) break;
        }
        if (!valid) return faulty(context, rows, node);
        const selected = rows.call(target.target, target.receiver, inputs);
        return rows.expression(node, target.result, selected);
    }
}
