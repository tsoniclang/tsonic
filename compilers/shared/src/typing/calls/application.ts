import { Application } from "../../signatures/headers/specialize.js";
import { type TypeRow, readPassing, mutablePassing, ownedPassing } from "../../types/rows/type-rows.js";
import { boundFresh, boundReceiver } from "../../source/facts.js";
import { IdList } from "../../base/identity/list.js";
import { issueACCESS02 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { hides, installed, misfit } from "../inference/alternatives.js";
import type { TypedRows } from "../rows/body.js";
import { Collection, gathering } from "../collections/arrays.js";
import { SpreadList } from "../collections/spread.js";
import { choose, only } from "./candidates.js";
import { emptied, FunctionValue, noteFunction, settled } from "../closures/callables.js";
import { PartialCall } from "../inputs/callee.js";
import { Solution } from "./solutions.js";
import { DeclaredCall, Invocation, OpenCall, type Selection } from "./calls.js";
import { type Context } from "../context/context.js";
import { CharacterCall, ScalarCall } from "../values/conversions.js";
import { NewError } from "../branches/errors.js";
import { bound } from "./effects.js";
import { ExternalUse } from "./externals.js";
import { Choice, DirectCall, type ExpressionId, Faulty, type TypedExpression, Undecided } from "../rows/expressions.js";
import { faulty } from "../places/findings.js";
import { omitted } from "./omissions.js";
import { Overloads } from "../inference/overloads.js";
import { Pattern } from "../values/patterns.js";
import { takeQuotes } from "./quoting.js";
import { ResourceUse } from "../resources/resources.js";
import { copiesInput, Explicit, type Grant, takeCallee } from "../places/transfers.js";
import type { Destination } from "../places/findings.js";

// An argument with what the parameter takes.
class Given implements ImplicitlyCopyable {
    readonly value: ExpressionId;
    readonly grant: Grant;
    readonly input: Destination;
    // Whether typing takes the call to change everything that a mutable input reaches. A contract says it more exactly.
    readonly exclusive: boolean;
    // Only a bounded native call has sole use of a changing closure until it has finished.
    joined: boolean;
    readonly site: NodeId;

    constructor(value: ExpressionId, grant: Grant, input: Destination, exclusive: boolean, site: NodeId) {
        this.site = site;
        this.exclusive = exclusive;
        this.joined = false;
        this.value = value;
        this.grant = grant;
        this.input = input;
    }
}

// A call that was found, before its array literals are made.
export class Solving {
    readonly apply: Apply;
    readonly solution: Solution;
    readonly call: DeclaredCall;

    constructor(apply: Apply, solution: owned<Solution>, call: DeclaredCall) {
        this.apply = apply;
        this.solution = move(solution);
        this.call = call;
    }

    // Now the arrows get their types, and the call is checked as every other one.
    finish(
        context: mut<Context>,
        rows: mut<TypedRows>,
        made: IdList<TypedExpression>,
        reports: mut<Reports>,
    ): ExpressionId {
        let given = this.solution.solve(context, rows, this.call, made, reports);
        if (given === null) {
            return faulty(context, rows, this.apply.invocation.node);
        }
        const mark = context.flow.facts.mark();
        const result = this.apply.direct(context, rows, this.call, given, reports);
        const call = rows.expressions.at(result).meaning;
        if (is<DirectCall>(call) && call.target.header.external === null) {
            bound(context, rows, result, mark, reports);
        }
        return result;
    }
}

export class Apply implements ImplicitlyCopyable {
    readonly invocation: Invocation;
    readonly target: Selection;

    constructor(invocation: Invocation, target: Selection) {
        this.invocation = invocation;
        this.target = target;
    }

    // The receiver of a module function was evaluated during member lookup.
    begin(results: mut<IdList<TypedExpression>>): uint32 {
        const base = this.invocation.base;
        if (base === null) {
            return 0;
        }
        results.append(base.value);
        return 1;
    }

    finish(
        context: mut<Context>,
        rows: mut<TypedRows>,
        results: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): ExpressionId {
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
            if (target.moving && result !== null) {
                emptied(context, rows, input, site, reports);
            }
            return result === null ? faulty(context, rows, node) : result;
        }
        if (is<NewError>(target)) {
            const input = results.pop();
            const result = target.apply(context, rows, node, input, reports);
            return result === null ? faulty(context, rows, node) : result;
        }
        if (is<ScalarCall | CharacterCall>(target)) {
            const operand = results.pop();
            if (is<Faulty>(rows.expressions.at(operand).meaning)) {
                return faulty(context, rows, node);
            }
            const converted = is<ScalarCall>(target)
                ? target.select(context, rows, operand, reports)
                : target.character(context, rows, operand, reports);
            return converted === null ? faulty(context, rows, node) : converted;
        }
        if (is<PartialCall | Overloads>(target)) {
            // A declared operator. No array literal waits in it.
            const found = this.solving(context, rows, results, reports);
            return found === null
                ? faulty(context, rows, node)
                : found.finish(context, rows, new IdList<TypedExpression>(), reports);
        }
        let given = new IdList<TypedExpression>();
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
            given.append(results.pop());
        }
        if (is<ResourceUse>(target)) {
            const result = target.apply(context, rows, node, given, reports);
            if (result === null) {
                return faulty(context, rows, node);
            }
            if (this.invocation.acknowledged()) {
                rows.acknowledge(result);
            }
            return result;
        }
        if (is<SpreadList>(target)) {
            const result = target.apply(context, rows, node, given, reports);
            return result === null ? faulty(context, rows, node) : result;
        }
        if (is<Collection>(target)) {
            const result = target.apply(context, rows, node, given, reports);
            return result === null ? faulty(context, rows, node) : result;
        }
        if (is<OpenCall>(target)) {
            return this.waits(context, rows, target, given, reports);
        }
        if (is<FunctionValue>(target)) {
            return this.value(context, rows, target, given, reports);
        }
        return this.direct(context, rows, target, given, reports);
    }

    // Whether the call has to be found first.
    open(): boolean {
        return is<PartialCall | Overloads>(this.target);
    }

    // Finds the call. Something that the target has left out can rule it out before an overload is chosen. Null after a finding.
    solving(
        context: mut<Context>,
        rows: mut<TypedRows>,
        results: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): Solving | null {
        const target = this.target;
        if (!is<PartialCall | Overloads>(target)) {
            throw new Error("Expected an open call");
        }
        let pending = new Solution(this.invocation, target);
        if (!pending.collect(context, rows, results, reports)) {
            return null;
        }
        const missing = is<Overloads>(target) ? omitted(context, rows, pending, target.missing, reports) : null;
        if (missing !== null) {
            reports.report(move(missing));
            return null;
        }
        if (reports.stopped()) {
            return null;
        }
        const candidate = is<Overloads>(target)
            ? choose(context, rows, pending, target, reports)
            : only(context, rows, pending, target, reports);
        const call = candidate === null ? null : pending.settle(context, rows, candidate, reports);
        return call === null ? null : new Solving(this, move(pending), call);
    }

    // Puts the array of the remaining arguments in their place. The last argument comes first in `given`.
    private gather(
        context: mut<Context>,
        rows: mut<TypedRows>,
        target: DeclaredCall | OpenCall,
        given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): void {
        const id = is<DeclaredCall>(target) ? target.target.declaration : target.declaration;
        const rest = this.invocation.gathered(context.bindings, id);
        if (rest === null) {
            return;
        }
        const input = is<DeclaredCall>(target) ? target.input(context, rest) : target.input(context, rest);
        let before = new IdList<TypedExpression>();
        for (let i: uint32 = 0; i < rest; i += 1) {
            before.append(given.pop());
        }
        const call = this.invocation.call;
        const collection = gathering(context, call, input, given.count(), reports);
        const array = collection === null ? null : collection.apply(context, rows, call, given, reports);
        given.clear();
        given.append(array === null ? faulty(context, rows, call) : array);
        while (before.count() !== 0) {
            given.append(before.pop());
        }
    }

    // The last written input comes first in `given`.
    direct(
        context: mut<Context>,
        rows: mut<TypedRows>,
        target: DeclaredCall,
        given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): ExpressionId {
        const invocation = this.invocation;
        const node = invocation.node;
        const site = context.bindings.syntax().span(invocation.call);
        this.gather(context, rows, target, given, reports);
        const count = given.count();
        const ordinary = target.target.header.external === null;
        let inputs = new IdList<TypedExpression>();
        let valid = target.acceptsReceiver(context, rows, reports);
        const receiver = target.receiver;
        const access = target.target.header.receiver;
        if (receiver !== null && access !== null && access.mutable()) {
            context.flow.exclusive(context.headers.types(), rows, receiver, site, reports);
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            const argument = invocation.site(context.bindings, target.target.declaration, i);
            let next = new Given(given.pop(), target.grant(context, i), target.input(context, i), ordinary, argument);
            const external = target.target.header.external;
            if (external !== null) {
                const region = context.headers.rules(external).parameter(i).bound;
                next.joined = region !== null && (region.same(boundReceiver) || region.same(boundFresh));
            }
            const id = this.argument(context, rows, next, reports);
            if (id === null) {
                valid = false;
            } else {
                inputs.append(id);
            }
            if (id !== null && copiesInput(context, target.target.header.signature, i, site, reports)) {
                rows.copy(id);
            }
            if (reports.stopped()) {
                break;
            }
        }
        const quotes = invocation.quoted === 0 ? null : takeQuotes(context, rows, target.target, invocation, reports);
        if (quotes === null && invocation.quoted !== 0) {
            valid = false;
        }
        if (!valid || !new ExternalUse(target.target, invocation).permitted(context, rows, inputs, reports)) {
            return faulty(context, rows, node);
        }
        const chosen = target.target;
        if (
            !context.tried &&
            !context.asked &&
            context.headers.types().calculations.deferred(chosen.declaration, 0) !== null
        ) {
            let parameters = new IdList<TypeRow>();
            for (let i: uint32 = 0; i < chosen.actuals.count; i += 1) {
                parameters.append(context.headers.types().argument(chosen.actuals, i));
            }
            const bound = new Application(chosen.declaration, chosen.owner).bind(
                context.headers,
                parameters,
                site,
                reports,
            );
            if (bound === null) {
                return faulty(context, rows, node);
            }
            const scope = bound.scope();
            const use = scope.application(chosen.declaration, chosen.owner, site);
            if (!scope.checks(context.headers, use, context.declaration, reports)) {
                return faulty(context, rows, node);
            }
        }
        const selected = rows.call(target.target, target.receiver, inputs, quotes, invocation.acknowledged());
        const id = rows.expression(node, target.result, move(selected));
        return noteFunction(context, rows, id);
    }

    // If the inputs fit, the check ends here until the result of the function is known.
    private waits(
        context: mut<Context>,
        rows: mut<TypedRows>,
        target: OpenCall,
        given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): ExpressionId {
        const call = this.invocation.call;
        let valid = true;
        this.gather(context, rows, target, given, reports);
        const count = given.count();
        for (let i: uint32 = 0; i < count; i += 1) {
            const argument = this.invocation.site(context.bindings, target.declaration, i);
            const next = new Given(given.pop(), target.grant(context, i), target.input(context, i), true, argument);
            const id = this.argument(context, rows, next, reports);
            if (id === null) {
                valid = false;
            }
            if (reports.stopped()) {
                break;
            }
        }
        if (valid) {
            context.trials.need(call, target.declaration, reports);
        }
        return faulty(context, rows, this.invocation.node);
    }

    // The callee was evaluated first. A call that changes a capture needs it exclusively.
    private value(
        context: mut<Context>,
        rows: mut<TypedRows>,
        target: FunctionValue,
        given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): ExpressionId {
        const invocation = this.invocation;
        const node = invocation.node;
        const site = context.bindings.syntax().span(node);
        let inputs = new IdList<TypedExpression>();
        let valid = true;
        let callee = target.callee;
        let mode = readPassing;
        if (context.headers.types().callableOnce(target.type)) {
            const taken = takeCallee(context, rows, callee, reports);
            if (taken === null) {
                return faulty(context, rows, node);
            }
            if (!taken.same(callee)) {
                emptied(context, rows, callee, site, reports);
            }
            callee = taken;
            mode = ownedPassing;
        } else if (rows.changes(callee)) {
            mode = mutablePassing;
            context.flow.exclusive(context.headers.types(), rows, callee, site, reports);
        }
        for (let i: uint32 = 0; i < invocation.count(); i += 1) {
            const argument = invocation.argument(context.bindings, i);
            const next = new Given(given.pop(), target.grant(context, i), target.input(context, i), true, argument);
            const id = this.argument(context, rows, next, reports);
            if (id === null) {
                valid = false;
            } else {
                inputs.append(id);
            }
            if (id !== null && copiesInput(context, target.type, i, site, reports)) {
                rows.copy(id);
            }
            if (reports.stopped()) {
                break;
            }
        }
        if (!valid) {
            return faulty(context, rows, node);
        }
        const result = context.headers.types().resultType(target.type);
        const call = rows.valueCall(callee, inputs, mode);
        const id = rows.expression(node, result, move(call));
        return noteFunction(context, rows, id);
    }

    // Null if the parameter does not take the argument.
    private argument(
        context: mut<Context>,
        rows: mut<TypedRows>,
        given: Given,
        reports: mut<Reports>,
    ): ExpressionId | null {
        const grant = given.grant;
        const place = grant.source(rows, given.value);
        const form = rows.expressions.at(place).meaning;
        const wrong = is<Choice | Undecided>(form) ? misfit(context, rows, grant.type, place, reports) : null;
        if (reports.stopped()) {
            return null;
        }
        if (wrong !== null && is<Undecided>(form)) {
            const row = rows.expressions.at(wrong);
            given.input.reject(context, row.node, row.type, reports);
            return null;
        }
        const id = wrong === null ? installed(context, rows, grant, place, reports) : place;
        const value = rows.expressions.at(id);
        const syntax = context.bindings.syntax();
        const source = given.site;
        if (grant.mode.mutable() && hides(rows, id)) {
            reports.report(Finding.plain(issueACCESS02, syntax.span(source), syntax.span(this.invocation.call)));
            return null;
        }
        const valid = grant.mode.mutable()
            ? !is<Faulty>(value.meaning) &&
              given.input.fits(context, rows, source, value, reports) &&
              grant.direct(context, rows, id, source, reports)
            : grant.accepts(context, rows, id, reports) &&
              given.input.fits(context, rows, source, value, reports) &&
              (given.joined || settled(context, rows, id, reports));
        const site = context.bindings.syntax().span(this.invocation.call);
        if (grant.mode.mutable()) {
            if (given.exclusive) {
                context.flow.exclusive(context.headers.types(), rows, id, site, reports);
            } else {
                rows.write(id);
            }
        }
        return valid ? id : null;
    }
}
