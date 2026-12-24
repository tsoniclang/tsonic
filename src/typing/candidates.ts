import { IdList } from "../base/id-list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { issueCALL04 } from "../diagnostics/codes.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, is, move, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../platform/list.js";
import { numeric } from "../types/domains.js";
import { accepts } from "../types/relations.js";
import { ClassType, type TypeId, type TypeList, type TypeRow } from "../types/type-rows.js";
import { misfit } from "./alternatives.js";
import { leftOut } from "./arrows.js";
import { Attempt } from "./attempt.js";
import type { TypedRows } from "./body.js";
import type { DeclaredCall } from "./calls.js";
import type { PartialCall } from "./callee.js";
import type { Context } from "./context.js";
import { note } from "./effects.js";
import { Undecided } from "./expressions.js";
import { operandMismatch } from "./findings.js";
import type { Candidate, Overloads } from "./overloads.js";
import type { Solution } from "./solutions.js";

// Lower is better at one position. A win at one position cannot make up for a loss at another.
class Grades {
    readonly choice: Candidate;
    readonly call: DeclaredCall;
    private readonly offered: TypeList;
    private values: Uint32Vector;
    // False if the body of an arrow does not fit.
    possible: boolean;

    constructor(choice: Candidate, call: DeclaredCall, offered: owned<TypeList>) {
        this.choice = choice;
        this.call = call;
        this.offered = move(offered);
        this.values = new Uint32Vector(0xffff_ffff);
        this.possible = true;
    }

    type(position: uint32): TypeId { return this.offered.at(position); }

    record(this: mut<Grades>, context: mut<Context>, rows: TypedRows, inputs: Solution, reports: mut<Reports>): boolean {
        for (let i: uint32 = 0; i < this.offered.count(); i += 1) {
            const type = this.type(i);
            const parameter = this.call.input(context, i).type;
            const listed = inputs.listed(i);
            if (listed !== null) {
                if (!inputs.array(listed).fits(context, rows, parameter, this.values, reports)) return false;
                continue;
            }
            const site = context.bindings.syntax().span(inputs.invocation.argument(context.bindings, i));
            const value = inputs.value(i);
            const takes = value === null ? accepts(context.headers.types(), parameter, type, reports, site)
                : misfit(context, rows, parameter, value, reports) === null;
            if (!takes) return false;
            // Exact, then inclusion, then an arrow that leaves out inputs, the fewer the better.
            const arrow = inputs.arrow(i);
            const rest = arrow === null ? null : leftOut(context, arrow.arrow, type);
            const open = value !== null && is<Undecided>(rows.expressions.at(value).meaning);
            let grade: uint32 = !open && type.same(parameter) ? 0 : 1;
            if (rest !== null) grade += rest * 2;
            const literal = inputs.number(i);
            if (literal !== null) {
                const chosen = numeric(context.headers.types().kind(type));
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
    private reason: Candidate;
    private progress: uint32;

    constructor(first: Candidate) {
        this.applicable = createList<Grades>();
        this.reason = first;
        this.progress = 0;
    }

    private reached(this: mut<Candidates>, candidate: Candidate, stage: uint32): void {
        if (this.progress >= stage) return;
        this.progress = stage;
        this.reason = candidate;
    }

    consider(this: mut<Candidates>, context: mut<Context>, rows: mut<TypedRows>, inputs: Solution, candidate: Candidate,
        reports: mut<Reports>): void {
        const invocation = inputs.invocation;
        if (!invocation.suits(context.bindings, candidate.declaration)) return;
        const site = context.bindings.syntax().span(invocation.call);
        if (!reports.admitWork(chargeCandidate, invocation.count() + 1, site)) return;
        const trial = new Attempt(context, rows, reports);
        const call = invocation.candidate(context, candidate.declaration, candidate.receiver, candidate.constructed, reports);
        let grades: Grades | null = null;
        if (call !== null) {
            this.reached(candidate, 1);
            let offered = new IdList<TypeRow>();
            const solved = inputs.offer(context, rows, call, offered, reports);
            if (solved !== null) {
                this.reached(candidate, 2);
                let row = new Grades(candidate, solved, move(offered));
                if (row.record(context, rows, inputs, reports)) grades = move(row);
            }
        }
        if (trial.discard(context, rows, reports) && grades !== null) appendRow(this.applicable, move(grades));
    }

    // The first candidate that is still possible, from a position on.
    private next(from: uint32): uint32 | null {
        for (let i = from; i < rowCount(this.applicable); i += 1) if (rowAt(this.applicable, i).possible) return i;
        return null;
    }

    private reject(this: mut<Candidates>, argument: uint32, type: TypeId): void {
        for (let i: uint32 = 0; i < rowCount(this.applicable); i += 1) {
            let row = editRow(this.applicable, i);
            if (row.type(argument).same(type)) row.possible = false;
        }
    }

    // The signatures that the possible candidates want for this argument, each once.
    private signatures(argument: uint32): TypeList {
        let result = new IdList<TypeRow>();
        for (let i = this.next(0); i !== null; i = this.next(i + 1)) {
            const type = rowAt(this.applicable, i).type(argument);
            let known = false;
            for (let j: uint32 = 0; j < result.count(); j += 1) if (result.at(j).same(type)) known = true;
            if (!known) result.append(type);
        }
        return move(result);
    }

    // The body of a waiting arrow decides between different signatures. False if it fits none of them.
    bodies(this: mut<Candidates>, context: mut<Context>, rows: mut<TypedRows>, inputs: Solution, reports: mut<Reports>): boolean {
        for (let argument: uint32 = 0; argument < inputs.invocation.count(); argument += 1) {
            const arrow = inputs.arrow(argument);
            const first = this.next(0);
            if (arrow === null || first === null) continue;
            const wanted = this.signatures(argument);
            if (wanted.count() === 1) continue;
            for (let i: uint32 = 0; i < wanted.count(); i += 1) {
                const fits = arrow.tried(context, rows, wanted.at(i), reports);
                if (reports.stopped()) return false;
                if (!fits) this.reject(argument, wanted.at(i));
            }
            if (this.next(0) !== null) continue;
            rowAt(this.applicable, first).call.input(context, argument).reject(context, arrow.node, wanted.at(0), reports);
            return false;
        }
        return true;
    }

    calls(): List<DeclaredCall> {
        let result = createList<DeclaredCall>();
        for (let i = this.next(0); i !== null; i = this.next(i + 1)) appendRow(result, rowAt(this.applicable, i).call);
        return move(result);
    }

    // The candidate whose finding the call gets if none is applicable.
    refused(): Candidate | null { return this.next(0) === null ? this.reason : null; }

    // If a winner exists it defeats every earlier candidate, then remains unbeaten.
    winner(context: Context, inputs: Solution, reports: mut<Reports>): Candidate | null {
        const start = this.next(0);
        if (start === null) throw new Error("Expected an applicable candidate");
        let best = start;
        for (let i = this.next(start + 1); i !== null; i = this.next(i + 1)) {
            if (rowAt(this.applicable, i).beats(rowAt(this.applicable, best))) best = i;
        }
        const winner = rowAt(this.applicable, best);
        for (let i = this.next(0); i !== null; i = this.next(i + 1)) {
            const other = rowAt(this.applicable, i);
            if (i === best || winner.choice.equivalent(other.choice) || winner.beats(other)) continue;
            const syntax = context.bindings.syntax();
            const name = context.bindings.nameNode(other.call.target.declaration);
            reports.report(Finding.plain(issueCALL04, syntax.span(inputs.invocation.call), syntax.span(name)));
            return null;
        }
        return winner.choice;
    }
}

// No class of an operand has the operator, and what was left out does not fit.
function noOperator(context: Context, rows: TypedRows, inputs: Solution, reports: mut<Reports>): void {
    const types = context.headers.types();
    for (let position: uint32 = 0; position < inputs.invocation.count(); position += 1) {
        const value = inputs.value(position);
        if (value === null) continue;
        const type = rows.expressions.at(value).type;
        if (!is<ClassType>(types.at(type).shape)) continue;
        const site = inputs.invocation.argument(context.bindings, position);
        reports.report(operandMismatch(context, site, type, "Numeric", null));
        return;
    }
    throw new Error("Expected an operand of a class");
}

// The first one that has its `ast` parameters where the call has arrows. If none has as many parameters, that is what is wrong.
function start(context: Context, rows: TypedRows, inputs: Solution, overloads: Overloads): Candidate {
    for (let i: uint32 = 0; i < overloads.count(); i += 1) {
        const candidate = overloads.choice(context.bindings, rows, i);
        if (inputs.invocation.suits(context.bindings, candidate.declaration)) return candidate;
    }
    return overloads.choice(context.bindings, rows, 0);
}

export function choose(context: mut<Context>, rows: mut<TypedRows>, inputs: Solution, overloads: Overloads,
    reports: mut<Reports>): DeclaredCall | PartialCall | null {
    if (overloads.count() === 0) {
        noOperator(context, rows, inputs, reports);
        return null;
    }
    const first = start(context, rows, inputs, overloads);
    if (overloads.count() === 1) return inputs.invocation.candidate(context, first.declaration, first.receiver, first.constructed, reports);
    let choices = new Candidates(first);
    for (let i: uint32 = 0; i < overloads.count(); i += 1) {
        const candidate = overloads.choice(context.bindings, rows, i);
        choices.consider(context, rows, inputs, candidate, reports);
        if (reports.stopped()) return null;
    }
    if (!choices.bodies(context, rows, inputs, reports)) return null;
    const refused = choices.refused();
    if (refused !== null) return inputs.invocation.candidate(context, refused.declaration, refused.receiver, refused.constructed, reports);
    const choice = choices.winner(context, inputs, reports);
    if (choice === null) return null;
    if (context.choices.active()) note(context, rows, inputs, choices.calls(), choice);
    return inputs.invocation.candidate(context, choice.declaration, choice.receiver, choice.constructed, reports);
}
