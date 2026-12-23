import { IdList } from "../base/id-list.js";
import { issueCALL06 } from "../diagnostics/codes.js";
import { chargeCandidate, chargeExpression } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { parameters } from "../names/inputs.js";
import { Error, is, type mut, type uint32 } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { kindFloat64, kindInt32, kindNever } from "../types/domains.js";
import type { TypedRows } from "./body.js";
import { PartialCall } from "./callee.js";
import { DeclaredCall, type Invocation, LiteralInput } from "./calls.js";
import type { Context } from "./context.js";
import { Faulty, type TypedExpression } from "./expressions.js";
import { Inference } from "./inference.js";
import { writtenNumber } from "./literals.js";

// Only operands with no effects of their own can wait for a sibling's type.
export class Solution {
    readonly invocation: Invocation;
    private typed: IdList<TypedExpression>;

    constructor(invocation: Invocation) {
        this.invocation = invocation;
        this.typed = new IdList<TypedExpression>();
    }

    collect(this: mut<Solution>, context: Context, results: mut<IdList<TypedExpression>>): void {
        const syntax = context.bindings.syntax();
        for (let i = this.invocation.count(); i > 0; i -= 1) {
            const node = this.invocation.argument(syntax, i - 1);
            if (writtenNumber(syntax, node) === null) this.typed.append(results.pop());
        }
    }

    private conflict(context: Context, call: PartialCall, index: uint32, site: NodeId, reports: mut<Reports>): void {
        if (reports.stopped()) return;
        const syntax = context.bindings.syntax();
        const definition = context.bindings.definition(call.callee.declaration);
        const inputs = parameters(syntax, definition);
        if (inputs === null) throw new Error("Missing argument declaration");
        const parameter = syntax.child(definition, inputs.first + index);
        reports.report(Finding.plain(issueCALL06, syntax.span(site), syntax.span(parameter)));
    }

    private evidence(context: Context, rows: TypedRows, call: PartialCall, solution: mut<Inference>, reports: mut<Reports>): boolean {
        const syntax = context.bindings.syntax();
        const count = this.invocation.count();
        let remaining = this.typed.count();
        if (!reports.admitWork(chargeCandidate, count, syntax.span(this.invocation.call))) return false;
        for (let i: uint32 = 0; i < count; i += 1) {
            const node = this.invocation.argument(syntax, i);
            if (writtenNumber(syntax, node) !== null) continue;
            remaining -= 1;
            const value = rows.expressions.at(this.typed.at(remaining));
            if (is<Faulty>(value.meaning)) return false;
            // A value that never arrives says nothing about its type.
            if (context.headers.types().kind(value.type).same(kindNever)) continue;
            const input = call.input(context, i);
            if (!solution.match(context, input, value.type, node, reports)) {
                this.conflict(context, call, i, node, reports);
                return false;
            }
        }
        const types = context.headers.types();
        for (let i: uint32 = 0; i < count; i += 1) {
            const node = this.invocation.argument(syntax, i);
            const number = writtenNumber(syntax, node);
            if (number === null) continue;
            const type = types.existingPrimitive(number.floating ? kindFloat64 : kindInt32);
            if (!solution.literal(types, call.input(context, i), type, node)) {
                this.conflict(context, call, i, node, reports);
                return false;
            }
        }
        return true;
    }

    private infer(context: mut<Context>, rows: TypedRows, call: PartialCall, reports: mut<Reports>): DeclaredCall | null {
        let solution = new Inference(context.headers.types(), call);
        if (!this.evidence(context, rows, call, solution, reports)) return null;
        const selected = solution.complete(context, this.invocation.call, reports);
        if (selected === null) return null;
        const type = context.headers.types().resultType(selected.header.signature);
        return new DeclaredCall(selected, type, call.receiver);
    }

    solve(context: mut<Context>, rows: mut<TypedRows>, candidate: PartialCall | DeclaredCall,
        given: mut<IdList<TypedExpression>>, reports: mut<Reports>): DeclaredCall | null {
        const target = is<PartialCall>(candidate) ? this.infer(context, rows, candidate, reports) : candidate;
        if (target === null) return null;
        const syntax = context.bindings.syntax();
        let used: uint32 = 0;
        for (let i = this.invocation.count(); i > 0; i -= 1) {
            const node = this.invocation.argument(syntax, i - 1);
            const number = writtenNumber(syntax, node);
            if (number === null) {
                given.append(this.typed.at(used));
                used += 1;
            } else {
                if (!reports.admitWork(chargeExpression, 1, syntax.span(node))) return null;
                const literal = new LiteralInput(node, target.input(context, i - 1), number);
                const id = literal.fit(context, rows, reports);
                if (id === null) return null;
                given.append(id);
            }
        }
        return target;
    }
}
