import { IdList } from "../base/id-list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { issueCALL04 } from "../diagnostics/codes.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { DeclarationId } from "../names/declaration.js";
import { is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { numeric } from "../types/domains.js";
import { accepts } from "../types/relations.js";
import { Attempt } from "./attempt.js";
import type { TypedRows } from "./body.js";
import type { DeclaredCall } from "./calls.js";
import type { PartialCall } from "./callee.js";
import type { Context } from "./context.js";
import { Faulty, type TypedExpression } from "./expressions.js";
import { writtenNumber } from "./literals.js";
import type { Overloads } from "./overloads.js";
import type { Solution } from "./solutions.js";

// Lower is better at one position. A win at one position cannot make up for a loss at another.
class Grades {
    readonly declaration: DeclarationId;
    private values: Uint32Vector;

    constructor(declaration: DeclarationId) {
        this.declaration = declaration;
        this.values = new Uint32Vector(0xffff_ffff);
    }

    record(this: mut<Grades>, context: Context, rows: TypedRows, call: DeclaredCall, given: IdList<TypedExpression>,
        reports: mut<Reports>): boolean {
        const types = context.headers.types();
        const syntax = context.bindings.syntax();
        for (let i: uint32 = 0; i < given.count(); i += 1) {
            const value = rows.expressions.at(given.at(given.count() - 1 - i));
            if (is<Faulty>(value.meaning)) return false;
            const parameter = call.input(context, i).type;
            if (!accepts(types, parameter, value.type, reports, syntax.span(value.node))) return false;
            let grade: uint32 = value.type.same(parameter) ? 0 : 1;
            const literal = writtenNumber(syntax, value.node);
            if (literal !== null) {
                const chosen = numeric(types.kind(value.type));
                if (chosen === null || !chosen.same(literal.preferred())) grade += 2;
            }
            this.values.append(grade);
        }
        return true;
    }

    beats(other: Grades): boolean {
        let better = false;
        for (let i: uint32 = 0; i < this.values.count(); i += 1) {
            if (this.values.at(i) > other.values.at(i)) return false;
            if (this.values.at(i) < other.values.at(i)) better = true;
        }
        return better;
    }
}

class Candidates {
    private applicable: List<Grades>;
    private reason: DeclarationId;
    private progress: uint32;

    constructor(first: DeclarationId) {
        this.applicable = createList<Grades>();
        this.reason = first;
        this.progress = 0;
    }

    private reached(this: mut<Candidates>, declaration: DeclarationId, stage: uint32): void {
        if (this.progress >= stage) return;
        this.progress = stage;
        this.reason = declaration;
    }

    consider(this: mut<Candidates>, context: mut<Context>, rows: mut<TypedRows>, inputs: Solution, declaration: DeclarationId,
        reports: mut<Reports>): void {
        const invocation = inputs.invocation;
        const site = context.bindings.syntax().span(invocation.call);
        if (!reports.admitWork(chargeCandidate, invocation.count() + 1, site)) return;
        const trial = new Attempt(context, rows, reports);
        const call = invocation.declared(context, declaration, null, null, reports);
        let grades = new Grades(declaration);
        let viable = false;
        if (call !== null) {
            this.reached(declaration, 1);
            let given = new IdList<TypedExpression>();
            const solved = inputs.solve(context, rows, call, given, reports);
            if (solved !== null) {
                this.reached(declaration, 2);
                viable = grades.record(context, rows, solved, given, reports);
            }
        }
        if (trial.discard(context, rows, reports) && viable) appendRow(this.applicable, move(grades));
    }

    // If a winner exists it defeats every earlier candidate, then remains unbeaten.
    winner(context: Context, inputs: Solution, reports: mut<Reports>): DeclarationId | null {
        const count = rowCount(this.applicable);
        if (count === 0) return this.reason;
        let best: uint32 = 0;
        for (let i: uint32 = 1; i < count; i += 1) {
            if (rowAt(this.applicable, i).beats(rowAt(this.applicable, best))) best = i;
        }
        const choice = rowAt(this.applicable, best);
        for (let i: uint32 = 0; i < count; i += 1) {
            const other = rowAt(this.applicable, i);
            if (i === best || choice.beats(other)) continue;
            const syntax = context.bindings.syntax();
            const name = context.bindings.nameNode(other.declaration);
            reports.report(Finding.plain(issueCALL04, syntax.span(inputs.invocation.call), syntax.span(name)));
            return null;
        }
        return choice.declaration;
    }
}

export function choose(context: mut<Context>, rows: mut<TypedRows>, inputs: Solution, overloads: Overloads,
    reports: mut<Reports>): DeclaredCall | PartialCall | null {
    const first = overloads.at(context.bindings, 0);
    if (overloads.count() === 1) return inputs.invocation.declared(context, first, null, null, reports);
    let choices = new Candidates(first);
    for (let i: uint32 = 0; i < overloads.count(); i += 1) {
        const declaration = overloads.at(context.bindings, i);
        choices.consider(context, rows, inputs, declaration, reports);
        if (reports.stopped()) return null;
    }
    const id = choices.winner(context, inputs, reports);
    return id === null ? null : inputs.invocation.declared(context, id, null, null, reports);
}
