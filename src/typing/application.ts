import { IdList } from "../base/id-list.js";
import { issueACCESS02, issueNUM03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { type ImplicitlyCopyable, is, move, type mut, type uint32 } from "../platform/core.js";
import { hides, installed, misfit } from "./alternatives.js";
import type { TypedRows } from "./body.js";
import { Collection } from "./arrays.js";
import { choose } from "./candidates.js";
import { emptied, FunctionValue, noteFunction, settled } from "./callables.js";
import { PartialCall } from "./callee.js";
import { Solution } from "./solutions.js";
import { CheckedCall, type DeclaredCall, Invocation, OpenCall, type Selection } from "./calls.js";
import { type Context } from "./context.js";
import { ScalarCall } from "./conversions.js";
import { NewError } from "./errors.js";
import { bound } from "./effects.js";
import { ExternalUse } from "./externals.js";
import { Choice, DirectCall, type ExpressionId, Faulty, type TypedExpression, Undecided } from "./expressions.js";
import { faulty } from "./findings.js";
import { omitted } from "./omissions.js";
import { Overloads } from "./overloads.js";
import { Pattern } from "./patterns.js";
import { ResourceUse } from "./resources.js";
import { Explicit, type Grant } from "./transfers.js";
import { Wrapping } from "./unknowns.js";
import type { Destination } from "./findings.js";

// An argument with what the parameter takes.
class Given implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly grant: Grant;
    readonly input: Destination;
    // Whether typing takes the call to change everything that a mutable input reaches. A contract says it more exactly.
    readonly exclusive: boolean;

    constructor(value: ExpressionId, grant: Grant, input: Destination, exclusive: boolean) {
        this.exclusive = exclusive;
        this.value = value;
        this.grant = grant;
        this.input = input;
    }
}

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
            const site = context.bindings.syntax().span(node);
            if (target.moving && result !== null) emptied(context, rows, input, site, reports);
            return result === null ? faulty(context, rows, node) : result;
        }
        if (is<CheckedCall>(target)) {
            const result = results.pop();
            const protectedValue = checks !== this.priorChecks;
            if (protectedValue || is<Faulty>(rows.expressions.at(result).meaning)) return result;
            reports.report(Finding.plain(issueNUM03, context.bindings.syntax().span(node), null));
            return faulty(context, rows, node);
        }
        if (is<Wrapping>(target)) {
            const result = target.apply(context, rows, node, results.pop(), reports);
            return result === null ? faulty(context, rows, node) : result;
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
        if (is<PartialCall | Overloads>(target)) return this.solved(context, rows, target, results, reports);
        let given = new IdList<TypedExpression>();
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) given.append(results.pop());
        if (is<ResourceUse>(target)) {
            const result = target.apply(context, rows, node, given, reports);
            return result === null ? faulty(context, rows, node) : result;
        }
        if (is<Collection>(target)) {
            const result = target.apply(context, rows, node, given, reports);
            return result === null ? faulty(context, rows, node) : result;
        }
        if (is<OpenCall>(target)) return this.waits(context, rows, target, given, reports);
        if (is<FunctionValue>(target)) return this.value(context, rows, target, given, reports);
        return this.direct(context, rows, target, given, reports);
    }

    // Something that the target has left out can rule out a call before an overload is chosen.
    private solved(context: mut<Context>, rows: mut<TypedRows>, target: PartialCall | Overloads,
        results: mut<IdList<TypedExpression>>, reports: mut<Reports>): ExpressionId {
        const node = this.invocation.node;
        let given = new IdList<TypedExpression>();
        let pending = new Solution(this.invocation, target);
        pending.collect(context, results);
        const missing = is<Overloads>(target) ? omitted(context, rows, pending, target.missing, reports) : null;
        if (missing !== null) {
            reports.report(move(missing));
            return faulty(context, rows, node);
        }
        if (reports.stopped()) return faulty(context, rows, node);
        const candidate = is<Overloads>(target) ? choose(context, rows, pending, target, reports) : target;
        if (candidate === null) return faulty(context, rows, node);
        const resolved = pending.solve(context, rows, candidate, given, reports);
        if (resolved === null) return faulty(context, rows, node);
        const mark = context.flow.facts.mark();
        const result = this.direct(context, rows, resolved, given, reports);
        const call = rows.expressions.at(result).meaning;
        if (is<DirectCall>(call) && call.target.header.external === null) bound(context, rows, result, mark, reports);
        return result;
    }

    // The last written input comes first in `given`.
    private direct(context: mut<Context>, rows: mut<TypedRows>, target: DeclaredCall, given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>): ExpressionId {
        const invocation = this.invocation;
        const node = invocation.node;
        const site = context.bindings.syntax().span(invocation.call);
        const count = invocation.count();
        const ordinary = target.target.header.external === null;
        let inputs = new IdList<TypedExpression>();
        let valid = target.acceptsReceiver(context, rows, reports);
        const receiver = target.receiver;
        const access = target.target.header.receiver;
        if (receiver !== null && access !== null && access.mutable()) context.flow.exclusive(rows, receiver, site, reports);
        for (let i: uint32 = 0; i < count; i += 1) {
            const next = new Given(given.pop(), target.grant(context, i), target.input(context, i), ordinary);
            const id = this.argument(context, rows, next, i, reports);
            if (id === null) valid = false;
            else inputs.append(id);
            if (reports.stopped()) break;
        }
        if (!valid || !new ExternalUse(target.target, invocation).permitted(context, rows, inputs, reports)) return faulty(context, rows, node);
        const selected = rows.call(target.target, target.receiver, inputs);
        const id = rows.expression(node, target.result, selected);
        return noteFunction(context, rows, id);
    }

    // If the inputs fit, the check ends here until the result of the function is known.
    private waits(context: mut<Context>, rows: mut<TypedRows>, target: OpenCall, given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>): ExpressionId {
        const call = this.invocation.call;
        let valid = true;
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
            const next = new Given(given.pop(), target.grant(context, i), target.input(context, i), true);
            const id = this.argument(context, rows, next, i, reports);
            if (id === null) valid = false;
            if (reports.stopped()) break;
        }
        if (valid) context.trials.need(call, target.declaration, reports);
        return faulty(context, rows, this.invocation.node);
    }

    // The callee was evaluated first. A call that changes a capture needs it exclusively.
    private value(context: mut<Context>, rows: mut<TypedRows>, target: FunctionValue, given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>): ExpressionId {
        const invocation = this.invocation;
        const node = invocation.node;
        const site = context.bindings.syntax().span(node);
        let inputs = new IdList<TypedExpression>();
        let valid = true;
        if (rows.changes(target.callee)) context.flow.exclusive(rows, target.callee, site, reports);
        for (let i: uint32 = 0; i < invocation.count(); i += 1) {
            const next = new Given(given.pop(), target.grant(context, i), target.input(context, i), true);
            const id = this.argument(context, rows, next, i, reports);
            if (id === null) valid = false;
            else inputs.append(id);
            if (reports.stopped()) break;
        }
        if (!valid) return faulty(context, rows, node);
        const result = context.headers.types().resultType(target.type);
        const call = rows.valueCall(target.callee, inputs);
        const id = rows.expression(node, result, call);
        return noteFunction(context, rows, id);
    }

    // Null if the parameter does not take the argument.
    private argument(context: mut<Context>, rows: mut<TypedRows>, given: Given,
        position: uint32, reports: mut<Reports>): ExpressionId | null {
        const grant = given.grant;
        const place = grant.source(rows, given.value);
        const form = rows.expressions.at(place).meaning;
        const wrong = is<Choice | Undecided>(form) ? misfit(context, rows, grant.type, place, reports) : null;
        if (reports.stopped()) return null;
        if (wrong !== null && is<Undecided>(form)) {
            const row = rows.expressions.at(wrong);
            given.input.reject(context, row.node, row.type, reports);
            return null;
        }
        const id = wrong === null ? installed(context, rows, grant, place, reports) : place;
        const value = rows.expressions.at(id);
        const syntax = context.bindings.syntax();
        const source = this.invocation.argument(syntax, position);
        if (grant.mode.mutable() && hides(rows, id)) {
            reports.report(Finding.plain(issueACCESS02, syntax.span(source), syntax.span(this.invocation.call)));
            return null;
        }
        const valid = grant.mode.mutable()
            ? !is<Faulty>(value.meaning) && given.input.fits(context, rows, source, value, reports)
                && grant.direct(context, rows, value, source, reports)
            : grant.accepts(context, rows, value, reports) && given.input.fits(context, rows, source, value, reports)
                && settled(context, rows, id, reports);
        const site = context.bindings.syntax().span(this.invocation.call);
        if (grant.mode.mutable()) {
            if (given.exclusive) context.flow.exclusive(rows, id, site, reports);
            else rows.write(id);
        }
        return valid ? id : null;
    }
}
