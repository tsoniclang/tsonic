import type { Id } from "../base/id.js";
import type { IdList } from "../base/id-list.js";
import { issueCALL06 } from "../diagnostics/codes.js";
import { chargeCandidate, chargeExpression } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { parameters } from "../names/inputs.js";
import { Error, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../platform/list.js";
import type { NodeId } from "../syntax/node.js";
import { kindFloat64, kindInt32, kindNever } from "../types/domains.js";
import type { TypeId, TypeList, TypeRow } from "../types/type-rows.js";
import { ArrowResults } from "./arrow-results.js";
import { parameterCount, written } from "./arrows.js";
import type { TypedRows } from "./body.js";
import { ArrowSite } from "./captures.js";
import { PartialCall } from "./callee.js";
import { DeclaredCall, type Invocation, LiteralInput } from "./calls.js";
import type { Context } from "./context.js";
import { type ExpressionId, Faulty, type TypedExpression, Undecided } from "./expressions.js";
import { Inference } from "./inference.js";
import { silent } from "./interfaces.js";
import { WrittenNumber } from "./literals.js";
import type { Overloads } from "./overloads.js";
import { type Waiting, waiting } from "./waiting.js";

// An argument that has a value, or what it is while it waits.
type Operand = ExpressionId | Waiting;

// The arguments of a call whose parameters are not known yet. Only an argument that waits has no value.
export class Solution {
    readonly invocation: Invocation;
    private readonly target: PartialCall | Overloads;
    // The last argument comes first.
    private operands: List<Operand>;

    constructor(invocation: Invocation, target: PartialCall | Overloads) {
        this.invocation = invocation;
        this.target = target;
        this.operands = createList<Operand>();
    }

    collect(this: mut<Solution>, context: Context, results: mut<IdList<TypedExpression>>): void {
        for (let i = this.invocation.count(); i > 0; i -= 1) {
            appendRow<Operand>(this.operands, waiting(context, this.target, this.invocation, i - 1) ?? results.pop());
        }
    }

    private operand(position: uint32): Operand { return rowAt(this.operands, rowCount(this.operands) - 1 - position); }

    arrow(position: uint32): ArrowSite | null {
        const operand = this.operand(position);
        return is<ArrowSite>(operand) ? operand : null;
    }

    value(position: uint32): ExpressionId | null {
        const operand = this.operand(position);
        return is<Id<TypedExpression>>(operand) ? operand : null;
    }

    number(position: uint32): WrittenNumber | null {
        const operand = this.operand(position);
        return is<WrittenNumber>(operand) ? operand : null;
    }

    private conflict(context: Context, call: PartialCall, index: uint32, reports: mut<Reports>): void {
        if (reports.stopped()) return;
        const syntax = context.bindings.syntax();
        const definition = context.bindings.definition(call.callee.declaration);
        const inputs = parameters(syntax, definition);
        if (inputs === null) throw new Error("Missing argument declaration");
        const parameter = syntax.child(definition, inputs.first + index);
        reports.report(Finding.plain(issueCALL06, syntax.span(this.invocation.argument(syntax, index)), syntax.span(parameter)));
    }

    // What the types of the values say, or what the written parts of the arrows say.
    private evidence(context: mut<Context>, rows: TypedRows, solution: mut<Inference>, arrows: boolean, reports: mut<Reports>): boolean {
        const call = solution.call;
        const count = this.invocation.count();
        if (!reports.admitWork(chargeCandidate, count, context.bindings.syntax().span(this.invocation.call))) return false;
        for (let i: uint32 = 0; i < count; i += 1) {
            const operand = this.operand(i);
            if (is<WrittenNumber>(operand) || is<ArrowSite>(operand) !== arrows) continue;
            const node = this.invocation.argument(context.bindings.syntax(), i);
            let given: TypeId | NodeId = node;
            if (is<ArrowSite>(operand)) given = operand.arrow;
            else {
                const value = rows.expressions.at(operand);
                if (is<Faulty>(value.meaning)) return false;
                if (is<Undecided>(value.meaning)) continue;
                // A value that never arrives says nothing about its type.
                if (context.headers.types().kind(value.type).same(kindNever)) continue;
                const site = context.bindings.syntax().span(node);
                const wanted = call.input(context, i);
                if (silent(context, wanted, value.type, site, reports)) continue;
                given = value.type;
            }
            if (solution.match(context, call.input(context, i), given, node, reports)) continue;
            this.conflict(context, call, i, reports);
            return false;
        }
        return true;
    }

    private defaults(context: Context, solution: mut<Inference>, reports: mut<Reports>): boolean {
        const call = solution.call;
        const types = context.headers.types();
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
            const number = this.number(i);
            if (number === null) continue;
            const type = types.existingPrimitive(number.floating ? kindFloat64 : kindInt32);
            const node = this.invocation.argument(context.bindings.syntax(), i);
            if (solution.literal(types, call.input(context, i), type, node)) continue;
            this.conflict(context, call, i, reports);
            return false;
        }
        return true;
    }

    // The arrows whose bodies can say a type.
    private results(context: Context, call: PartialCall): ArrowResults {
        let results = new ArrowResults();
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
            const site = this.arrow(i);
            if (site === null || written(context, site.arrow, parameterCount(context, site.arrow)) !== null) continue;
            results.add(site, call.input(context, i), this.invocation.argument(context.bindings.syntax(), i));
        }
        return move(results);
    }

    private infer(context: mut<Context>, rows: mut<TypedRows>, call: PartialCall, reports: mut<Reports>): DeclaredCall | null {
        let solution = new Inference(context.headers.types(), call);
        if (!this.evidence(context, rows, solution, false, reports)) return null;
        if (!this.evidence(context, rows, solution, true, reports)) return null;
        solution.settle(context, reports);
        let results = this.results(context, call);
        if (!results.solve(context, rows, solution, reports) || !this.defaults(context, solution, reports)) return null;
        solution.settle(context, reports);
        if (reports.stopped() || !results.solve(context, rows, solution, reports)) return null;
        const selected = solution.complete(context, this.invocation.call, reports);
        if (selected === null) return null;
        const type = context.headers.types().resultType(selected.header.signature);
        return new DeclaredCall(selected, type, call.receiver);
    }

    private fitted(context: mut<Context>, rows: mut<TypedRows>, input: LiteralInput, reports: mut<Reports>): ExpressionId | null {
        if (!reports.admitWork(chargeExpression, 1, context.bindings.syntax().span(input.node))) return null;
        return input.fit(context, rows, reports);
    }

    // The types that the arguments have for this candidate. An arrow has a signature. Its body matters only for the arms of a union.
    offer(context: mut<Context>, rows: mut<TypedRows>, candidate: PartialCall | DeclaredCall, offered: mut<TypeList>,
        reports: mut<Reports>): DeclaredCall | null {
        const target = is<PartialCall>(candidate) ? this.infer(context, rows, candidate, reports) : candidate;
        if (target === null) return null;
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
            const operand = this.operand(i);
            if (is<ArrowSite>(operand)) {
                const input = target.input(context, i).type;
                const type = operand.signature(context, rows, input, reports);
                if (!is<Id<TypeRow>>(type)) return null;
                offered.append(type);
                continue;
            }
            let id = is<WrittenNumber>(operand) ? null : operand;
            if (is<WrittenNumber>(operand)) {
                const input = new LiteralInput(this.invocation.argument(context.bindings.syntax(), i), target.input(context, i), operand);
                id = this.fitted(context, rows, input, reports);
            }
            if (id === null) return null;
            const value = rows.expressions.at(id);
            if (is<Faulty>(value.meaning)) return null;
            offered.append(value.type);
        }
        return target;
    }

    // Gives every argument its value. The last one comes first in `given`.
    solve(context: mut<Context>, rows: mut<TypedRows>, candidate: PartialCall | DeclaredCall,
        given: mut<IdList<TypedExpression>>, reports: mut<Reports>): DeclaredCall | null {
        const target = is<PartialCall>(candidate) ? this.infer(context, rows, candidate, reports) : candidate;
        if (target === null) return null;
        for (let i: uint32 = 0; i < this.invocation.count(); i += 1) {
            const operand = this.operand(i);
            const input = target.input(context, i);
            let id: ExpressionId | null = null;
            if (is<ArrowSite>(operand)) id = operand.check(context, rows, input.type, reports);
            else if (is<WrittenNumber>(operand)) {
                const literal = new LiteralInput(this.invocation.argument(context.bindings.syntax(), i), input, operand);
                id = this.fitted(context, rows, literal, reports);
            } else id = operand;
            if (id === null || reports.stopped()) return null;
            given.append(id);
        }
        given.reverse();
        return target;
    }
}
