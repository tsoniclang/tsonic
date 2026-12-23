import type { IdList } from "../base/id-list.js";
import { issueUNSAFE01, issueUNSAFE02, issueUNSAFE03 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { parameters } from "../names/inputs.js";
import type { Bindings } from "../names/scopes.js";
import { Family } from "../names/symbol.js";
import { type borrow, Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import type { ExternalRules } from "../source/external.js";
import type { Span } from "../source/span.js";
import { Arrow, Call } from "../syntax/expression.js";
import type { NodeId } from "../syntax/node.js";
import { Identifier } from "../syntax/production.js";
import type { Syntax } from "../syntax/tree.js";
import { numeric } from "../types/domains.js";
import { isMinimum } from "../types/faults.js";
import type { TypedRows } from "./body.js";
import { Invocation, ungroup } from "./calls.js";
import type { Context } from "./context.js";
import { fail } from "./exits.js";
import type { DirectCall, ExpressionId, TypedExpression } from "./expressions.js";
import type { Selected } from "./targets.js";

// The call in `unsafe(() => call)`.
function written(syntax: Syntax, whole: Invocation): NodeId | null {
    if (whole.supplied !== null || whole.count() !== 1) return null;
    const arrow = ungroup(syntax, whole.argument(syntax, 0));
    const data = syntax.production(arrow);
    if (!is<Arrow>(data) || data.parameters.count !== 0 || data.annotation !== null) return null;
    const body = ungroup(syntax, data.body.of(arrow));
    return is<Call>(syntax.production(body)) ? body : null;
}

// The call that is acknowledged. It gives its result to the whole `unsafe(…)`, and there is no function.
export function acknowledged(context: Context, whole: Invocation, reports: mut<Reports>): Invocation | null {
    const syntax = context.bindings.syntax();
    const site = syntax.span(whole.node);
    const call = written(syntax, whole);
    const data = call === null ? null : syntax.production(call);
    if (call === null || !is<Call>(data)) {
        reports.report(Finding.plain(issueUNSAFE02, site, null));
        return null;
    }
    const name = ungroup(syntax, data.callee.of(call));
    if (is<Identifier>(syntax.production(name))) {
        const value = context.bindings.requireValue(name, reports);
        if (value === null) return null;
        if (!is<Family>(value)) {
            reports.report(refused(syntax, call, site));
            return null;
        }
    }
    return new Invocation(whole.node, call, data, whole.checked, whole.expected);
}

// Only a declared function can be an external operation.
export function refused(syntax: Syntax, call: NodeId, whole: Span): Finding {
    return Finding.plain(issueUNSAFE02, syntax.span(call), whole);
}
// Whether the operation has a condition, so that its name alone cannot be a value.
export function conditional(context: Context, target: Selected): boolean {
    const slot = target.header.external;
    return slot !== null && context.bindings.syntax().external(slot).effects.unsafe;
}

export class ExternalUse implements ImplicitlyCopyable {
    private readonly target: Selected;
    private readonly invocation: Invocation;

    constructor(target: Selected, invocation: Invocation) {
        this.target = target;
        this.invocation = invocation;
    }

    private values(context: Context, rows: TypedRows, inputs: IdList<TypedExpression>, reports: mut<Reports>): boolean {
        const slot = this.target.header.external;
        const syntax = context.bindings.syntax();
        const definition = context.bindings.definition(this.target.declaration);
        const list = parameters(syntax, definition);
        if (slot === null || list === null) throw new Error("Missing contract of an external operation");
        const rules: borrow<ExternalRules> = syntax.external(slot);
        let valid = true;
        for (let i: uint32 = 0; i < inputs.count(); i += 1) {
            if (!rules.parameter(i).excludesMinimum()) continue;
            const value = rows.expressions.at(inputs.at(i));
            const domain = numeric(context.headers.types().kind(value.type));
            const bits = rows.known.bits(rows.expressions, inputs.at(i));
            if (domain === null || bits === null || !isMinimum(domain, bits)) continue;
            const parameter = syntax.child(definition, list.first + i);
            reports.report(Finding.plain(issueUNSAFE03, syntax.span(value.node), syntax.span(parameter)));
            valid = false;
        }
        return valid;
    }

    // The condition of an operation is acknowledged exactly where it has one, and the known inputs keep to it.
    permitted(context: Context, rows: TypedRows, inputs: IdList<TypedExpression>, reports: mut<Reports>): boolean {
        const syntax = context.bindings.syntax();
        const site = syntax.span(this.invocation.call);
        const unsafe = this.invocation.acknowledged();
        const slot = this.target.header.external;
        if (slot === null) {
            if (!unsafe) return true;
            reports.report(refused(syntax, this.invocation.call, syntax.span(this.invocation.node)));
            return false;
        }
        if (syntax.external(slot).effects.unsafe !== unsafe) {
            const name = syntax.span(context.bindings.nameNode(this.target.declaration));
            reports.report(Finding.plain(unsafe ? issueUNSAFE02 : issueUNSAFE01, site, name));
            return false;
        }
        return !context.exits.active || this.values(context, rows, inputs, reports);
    }
}

// One column of the contract, for the inputs that the operation can change.
function change(context: mut<Context>, rows: mut<TypedRows>, call: DirectCall, failing: boolean, reports: mut<Reports>): void {
    const slot = call.target.header.external;
    if (slot === null) throw new Error("Missing contract of an external operation");
    const bindings: borrow<Bindings> = context.bindings;
    const syntax = bindings.syntax();
    const rules: borrow<ExternalRules> = syntax.external(slot);
    for (let i: uint32 = 0; i < call.count; i += 1) {
        if (!context.headers.types().parameterAccess(call.target.header.signature, i).mutable()) continue;
        const id = rows.argument(call.first, i);
        const site = syntax.span(rows.expressions.at(id).node);
        const write = failing ? rules.parameter(i).failure : rules.parameter(i).normal;
        if (write.whole()) context.flow.exclusive(rows, id, site, reports);
        else if (write.changes()) context.flow.contents(rows, id, site, reports);
    }
}

// Both ends start from what holds after the inputs. True if the operation can fail here.
export function performed(context: mut<Context>, rows: mut<TypedRows>, call: DirectCall, site: Span, reports: mut<Reports>): boolean {
    const slot = call.target.header.external;
    if (slot === null) return false;
    const fails = context.bindings.syntax().external(slot).effects.mayFail && context.exits.active;
    if (fails) {
        const mark = context.flow.facts.mark();
        const removed = context.flow.written.count();
        change(context, rows, call, true, reports);
        fail(context, site, reports);
        context.flow.facts.undo(mark);
        context.flow.written.truncate(removed);
    }
    change(context, rows, call, false, reports);
    return fails;
}
