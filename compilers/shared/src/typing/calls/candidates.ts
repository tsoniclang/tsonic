import { Coverage, ScalarWinner } from "../../signatures/contracts/scalar-calls.js";
import { compatible, covered, Substitutions } from "./scalars.js";
import { staticGrades } from "../inputs/static.js";
import { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { issueCALL04 } from "../../diagnostics/codes.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    is,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { appendRow, createList, editRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { numeric } from "../../types/domains/domains.js";
import { accepts } from "../../types/relations/relations.js";
import { ClassType, type TypeId, type TypeList, type TypeRow } from "../../types/rows/type-rows.js";
import { misfit } from "../inference/alternatives.js";
import { leftOut } from "../closures/arrows.js";
import { ScalarTrial } from "../context/trials.js";
import { Attempt } from "../context/attempt.js";
import type { TypedRows } from "../rows/body.js";
import type { DeclaredCall } from "./calls.js";
import { PartialCall } from "../inputs/callee.js";
import { canAsk } from "../inference/claims.js";
import type { Context } from "../context/context.js";
import { note } from "./effects.js";
import { Undecided } from "../rows/expressions.js";
import { writableInput } from "../places/transfers.js";
import { writableArgument } from "../values/slices.js";
import { operandMismatch } from "../places/findings.js";
import { Candidate, type Overloads } from "../inference/overloads.js";
import type { Solution } from "./solutions.js";

// Lower is better at one position. A win at one position cannot make up for a loss at another.
class Grades {
    readonly call: DeclaredCall;
    private readonly offered: TypeList;
    private values: Uint32Vector;
    // False if the body of an arrow does not fit.
    possible: boolean;

    constructor(call: DeclaredCall, offered: owned<TypeList>) {
        this.call = call;
        this.offered = move(offered);
        this.values = new Uint32Vector(0xffff_ffff);
        this.possible = true;
    }

    type(position: uint32): TypeId {
        return this.offered.at(position);
    }

    private eligible(context: Context, rows: TypedRows, inputs: Solution): boolean {
        const header = this.call.target.header;
        const receiver = this.call.receiver;
        const access = header.receiver;
        if (receiver !== null && access !== null && access.mutable()) {
            const value = rows.expressions.at(receiver);
            if (!writableInput(context, rows, value, value.type)) {
                return false;
            }
        }
        const rest = inputs.invocation.gathered(context.bindings, this.call.target.declaration);
        for (let i: uint32 = 0; i < this.offered.count(); i += 1) {
            // Gathered operands supply elements. The call supplies the array itself.
            if (rest !== null && i >= rest) {
                break;
            }
            if (!context.headers.types().parameterAccess(header.signature, i).mutable()) {
                continue;
            }
            const grant = this.call.grant(context, i);
            const id = inputs.value(i);
            if (id === null) {
                if (inputs.arrow(i) === null || !this.type(i).same(grant.type)) {
                    return false;
                }
            } else if (!writableArgument(context, rows, grant.source(rows, id), grant.type)) {
                return false;
            }
        }
        return true;
    }

    record(
        this: mut<Grades>,
        context: mut<Context>,
        rows: TypedRows,
        inputs: Solution,
        reports: mut<Reports>,
    ): boolean {
        if (!this.eligible(context, rows, inputs)) {
            return false;
        }
        const supplied = inputs.invocation.supplied;
        if (supplied !== null) {
            staticGrades(context, supplied.of(inputs.invocation.call), this.call.target.actuals, this.values);
        }
        for (let i: uint32 = 0; i < this.offered.count(); i += 1) {
            const type = this.type(i);
            const parameter = inputs.invocation.place(context, this.call, i).type;
            const listed = inputs.listed(i);
            if (listed !== null) {
                if (!inputs.array(listed).fits(context, rows, parameter, this.values, reports)) {
                    return false;
                }
                continue;
            }
            const site = context.bindings.syntax().span(inputs.invocation.argument(context.bindings, i));
            const value = inputs.value(i);
            const takes =
                value === null
                    ? accepts(context.headers.types(), parameter, type, reports, site)
                    : misfit(context, rows, parameter, value, reports) === null;
            if (!takes) {
                return false;
            }
            // Exact, then inclusion, then an arrow that leaves out inputs, the fewer the better.
            const arrow = inputs.arrow(i);
            const rest = arrow === null ? null : leftOut(context, arrow.arrow, type);
            const open = value !== null && is<Undecided>(rows.expressions.at(value).meaning);
            let grade: uint32 = !open && type.same(parameter) ? 0 : 1;
            if (rest !== null) {
                grade += rest * 2;
            }
            const literal = inputs.number(i);
            if (literal !== null) {
                const chosen = numeric(context.headers.types().kind(type));
                if (chosen === null || !chosen.same(literal.preferred())) {
                    grade += 2;
                }
            }
            this.values.append(grade);
        }
        return true;
    }

    beats(other: Grades): boolean {
        let better = false;
        for (let i: uint32 = 0; i < this.values.count(); i += 1) {
            if (this.values.at(i) > other.values.at(i)) {
                return false;
            }
            if (this.values.at(i) < other.values.at(i)) {
                better = true;
            }
        }
        return better;
    }
}

// Whether the type arguments were found, and the grades of a call that takes all arguments.
class Graded {
    readonly solved: boolean;
    grades: Grades | null;

    constructor(solved: boolean, grades: owned<Grades | null>) {
        this.solved = solved;
        this.grades = move(grades);
    }
}

// A body that fits none of the signatures that the candidates want for it.
class Rejected implements ImplicitlyCopyable {
    readonly argument: uint32;
    readonly candidate: uint32;

    constructor(argument: uint32, candidate: uint32) {
        this.argument = argument;
        this.candidate = candidate;
    }
}

function graded(
    context: mut<Context>,
    rows: mut<TypedRows>,
    inputs: Solution,
    call: DeclaredCall | PartialCall,
    reports: mut<Reports>,
): Graded {
    let offered = new IdList<TypeRow>();
    const solved = inputs.offer(context, rows, call, offered, reports);
    if (solved === null) {
        return new Graded(false, null);
    }
    let row = new Grades(solved, move(offered));
    return row.record(context, rows, inputs, reports) ? new Graded(true, move(row)) : new Graded(true, null);
}

// One choice among the functions of one family: those with an input for the remaining arguments, or the others.
class Candidates {
    private readonly overloads: Overloads;
    private readonly rest: boolean;
    // Whether one of them can take as many arguments as the call has.
    counted: boolean;
    private applicable: List<Grades>;
    private choices: List<Candidate>;
    private reason: Candidate;
    private progress: uint32;
    // Whether claims can say type arguments.
    readonly claims: boolean;
    // Whether claims could say more.
    asks: boolean;
    private rejected: Rejected | null;

    constructor(first: Candidate, overloads: Overloads, rest: boolean, claims: boolean) {
        this.overloads = overloads;
        this.rest = rest;
        this.counted = false;
        this.claims = claims;
        this.asks = false;
        this.rejected = null;
        this.choices = createList<Candidate>();
        this.applicable = createList<Grades>();
        this.reason = first;
        this.progress = 0;
    }

    private reached(this: mut<Candidates>, candidate: Candidate, stage: uint32): void {
        if (this.progress >= stage) {
            return;
        }
        this.progress = stage;
        this.reason = candidate;
    }

    private consider(
        this: mut<Candidates>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        inputs: Solution,
        candidate: Candidate,
        reports: mut<Reports>,
    ): void {
        const invocation = inputs.invocation;
        const bindings: borrow<Bindings> = context.bindings;
        if (
            (bindings.restSlot(candidate.declaration) !== null) !== this.rest ||
            !invocation.suits(bindings, candidate.declaration)
        ) {
            return;
        }
        if (invocation.miscounted(bindings, candidate.declaration) === null) {
            this.counted = true;
        }
        const site = context.bindings.syntax().span(invocation.call);
        if (!reports.admitWork(chargeCandidate, invocation.count() + 1, site)) {
            return;
        }
        const trial = new Attempt(context, rows, reports);
        const ranking = context.trials.ranking;
        context.trials.ranking = true;
        const call = this.call(context, inputs, candidate, reports);
        let grades: Grades | null = null;
        if (call !== null) {
            this.reached(candidate, 1);
            if (is<PartialCall>(call) && !this.claims && canAsk(context, call, invocation.call, reports)) {
                this.asks = true;
            }
            let row = graded(context, rows, inputs, call, reports);
            if (row.solved) {
                this.reached(candidate, 2);
            }
            grades = move(row.grades);
            row.grades = null;
        }
        context.trials.ranking = ranking;
        // A signature that fits all arguments explains a failed bound better
        // than a different overload with a mismatched parameter. A finding
        // still excludes the candidate from the applicable set.
        if (grades !== null) {
            this.reached(candidate, 3);
        }
        if (!trial.discard(context, rows, reports) || grades === null) {
            return;
        }
        appendRow(this.applicable, move(grades));
        appendRow(this.choices, candidate);
    }

    call(
        context: mut<Context>,
        inputs: Solution,
        candidate: Candidate,
        reports: mut<Reports>,
    ): DeclaredCall | PartialCall | null {
        const call = inputs.invocation.candidate(
            context,
            candidate.declaration,
            candidate.receiver,
            candidate.constructed,
            reports,
        );
        return this.claims && is<PartialCall>(call) ? call.withClaims() : call;
    }

    private all(
        this: mut<Candidates>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        inputs: Solution,
        reports: mut<Reports>,
    ): void {
        const outer = context.trials.withheld;
        context.trials.withheld = false;
        for (let i: uint32 = 0; i < this.overloads.count() && !reports.stopped(); i += 1) {
            const candidate = this.overloads.choice(context.bindings, rows, i);
            this.consider(context, rows, inputs, candidate, reports);
        }
        if (!reports.stopped()) {
            this.bodies(context, rows, inputs, reports);
        }
        if (context.trials.withheld) {
            this.asks = true;
        }
        context.trials.withheld = outer;
    }

    // Chooses without claims. Null, or the same choice with claims, if only that one can find something.
    find(
        this: mut<Candidates>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        inputs: Solution,
        reports: mut<Reports>,
    ): Candidates | null {
        this.all(context, rows, inputs, reports);
        if (this.fits() || !this.asks || reports.stopped()) {
            return null;
        }
        let second = new Candidates(this.reason, this.overloads, this.rest, true);
        second.all(context, rows, inputs, reports);
        return move(second);
    }

    // The first candidate that is still possible, from a position on.
    private next(from: uint32): uint32 | null {
        for (let i = from; i < rowCount(this.applicable); i += 1) {
            if (rowAt(this.applicable, i).possible) {
                return i;
            }
        }
        return null;
    }

    private reject(this: mut<Candidates>, argument: uint32, type: TypeId): void {
        for (let i: uint32 = 0; i < rowCount(this.applicable); i += 1) {
            let row = editRow(this.applicable, i);
            if (row.type(argument).same(type)) {
                row.possible = false;
            }
        }
    }

    // The signatures that the possible candidates want for this argument, each once.
    private signatures(argument: uint32): TypeList {
        let result = new IdList<TypeRow>();
        for (let i = this.next(0); i !== null; i = this.next(i + 1)) {
            const type = rowAt(this.applicable, i).type(argument);
            let known = false;
            for (let j: uint32 = 0; j < result.count(); j += 1) {
                if (result.at(j).same(type)) {
                    known = true;
                }
            }
            if (!known) {
                result.append(type);
            }
        }
        return move(result);
    }

    // The body of a waiting arrow decides between different signatures.
    private bodies(
        this: mut<Candidates>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        inputs: Solution,
        reports: mut<Reports>,
    ): void {
        for (let argument: uint32 = 0; argument < inputs.invocation.count(); argument += 1) {
            const arrow = inputs.arrow(argument);
            const first = this.next(0);
            if (arrow === null || first === null) {
                continue;
            }
            const wanted = this.signatures(argument);
            if (wanted.count() === 1) {
                continue;
            }
            for (let i: uint32 = 0; i < wanted.count(); i += 1) {
                const body = arrow.tried(context, rows, wanted.at(i), reports);
                if (reports.stopped()) {
                    return;
                }
                if (body.fits && body.claims && !this.claims) {
                    this.asks = true;
                }
                if (!body.fits || (body.claims && !this.claims)) {
                    this.reject(argument, wanted.at(i));
                }
            }
            if (this.next(0) !== null) {
                continue;
            }
            this.rejected = new Rejected(argument, first);
            return;
        }
    }

    // Reports why no candidate is applicable, if the body of an arrow is the reason.
    explained(context: mut<Context>, inputs: Solution, reports: mut<Reports>): boolean {
        const rejected = this.rejected;
        if (rejected === null) {
            return false;
        }
        const row = rowAt(this.applicable, rejected.candidate);
        const arrow = inputs.arrow(rejected.argument);
        if (arrow === null) {
            throw new Error("Expected an arrow");
        }
        inputs.invocation
            .place(context, row.call, rejected.argument)
            .reject(context, arrow.node, row.type(rejected.argument), reports);
        return true;
    }

    calls(): List<DeclaredCall> {
        let result = createList<DeclaredCall>();
        for (let i = this.next(0); i !== null; i = this.next(i + 1)) {
            appendRow(result, rowAt(this.applicable, i).call);
        }
        return move(result);
    }

    fits(): boolean {
        return this.next(0) !== null;
    }

    // The candidate whose finding the call gets if none is applicable.
    refused(): Candidate {
        return this.reason;
    }

    // If a winner exists it defeats every earlier candidate, then remains unbeaten.
    winner(context: Context, inputs: Solution, reports: mut<Reports>): Candidate | null {
        const start = this.next(0);
        if (start === null) {
            throw new Error("Expected an applicable candidate");
        }
        let best = start;
        for (let i = this.next(start + 1); i !== null; i = this.next(i + 1)) {
            if (rowAt(this.applicable, i).beats(rowAt(this.applicable, best))) {
                best = i;
            }
        }
        const winner = rowAt(this.applicable, best);
        for (let i = this.next(0); i !== null; i = this.next(i + 1)) {
            const other = rowAt(this.applicable, i);
            if (i === best || rowAt(this.choices, best).equivalent(rowAt(this.choices, i)) || winner.beats(other)) {
                continue;
            }
            const syntax = context.bindings.syntax();
            const name = context.bindings.nameNode(other.call.target.declaration);
            reports.report(Finding.plain(issueCALL04, syntax.span(inputs.invocation.call), syntax.span(name)));
            return null;
        }
        return rowAt(this.choices, best);
    }
}

// No class of an operand has the operator, and what was left out does not fit.
function noOperator(context: Context, rows: TypedRows, inputs: Solution, reports: mut<Reports>): void {
    const types = context.headers.types();
    for (let position: uint32 = 0; position < inputs.invocation.count(); position += 1) {
        const value = inputs.value(position);
        if (value === null) {
            continue;
        }
        const type = rows.expressions.at(value).type;
        if (!is<ClassType>(types.at(type).shape)) {
            continue;
        }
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
        if (inputs.invocation.suits(context.bindings, candidate.declaration)) {
            return candidate;
        }
    }
    return overloads.choice(context.bindings, rows, 0);
}

// A call with one generic function. It is tried without claims only if a claim could say something else.
export function only(
    context: mut<Context>,
    rows: mut<TypedRows>,
    inputs: Solution,
    call: PartialCall,
    reports: mut<Reports>,
): PartialCall {
    if (!canAsk(context, call, inputs.invocation.call, reports)) {
        return call.withClaims();
    }
    const outer = context.trials.withheld;
    const trial = new Attempt(context, rows, reports);
    const row = graded(context, rows, inputs, call, reports);
    trial.discard(context, rows, reports);
    context.trials.withheld = outer;
    return row.grades === null ? call.withClaims() : call;
}

// The choice of one family, with claims if nothing fits without them.
function family(
    context: mut<Context>,
    rows: mut<TypedRows>,
    inputs: Solution,
    first: owned<Candidates>,
    reports: mut<Reports>,
): Candidates {
    const second = first.find(context, rows, inputs, reports);
    return second === null ? move(first) : move(second);
}

// Keep the original family and the diagnostic starting point across all substitutions.
class Ranking implements ImplicitlyCopyable {
    private readonly first: Candidate;
    private readonly overloads: Overloads;

    constructor(first: Candidate, overloads: Overloads) {
        this.first = first;
        this.overloads = overloads;
    }

    ranked(context: mut<Context>, rows: mut<TypedRows>, inputs: Solution, reports: mut<Reports>): Candidates {
        const spreads = inputs.invocation.spreads(context.bindings.syntax());
        let choices = family(
            context,
            rows,
            inputs,
            new Candidates(this.first, this.overloads, spreads, false),
            reports,
        );
        if (!spreads && !choices.fits() && !reports.stopped()) {
            let others = family(
                context,
                rows,
                inputs,
                new Candidates(this.first, this.overloads, true, false),
                reports,
            );
            if (others.fits() || (others.counted && !choices.counted)) {
                choices = move(others);
            }
        }
        return move(choices);
    }

    // All trials use the ordinary inference, claims, specificity and budget.
    // Only their common contract can type the rest of the open body.
    finite(
        context: mut<Context>,
        rows: mut<TypedRows>,
        inputs: mut<Solution>,
        substitutions: mut<Substitutions>,
        reports: mut<Reports>,
    ): DeclaredCall | null {
        const parameters = context.headers.editTypes().list(substitutions.parameters);
        let proof = new Coverage(parameters);
        let winners = createList<DeclaredCall>();
        let representative = this.first;
        const outer = context.trials.scalar;
        const supplied = inputs.invocation.supplied;
        const list = supplied === null ? null : supplied.of(inputs.invocation.call);
        while (true) {
            const attempt = new Attempt(context, rows, reports);
            const members = context.headers.editTypes().list(substitutions.members);
            const trial = new ScalarTrial(list, parameters, members);
            context.trials.scalar = trial;
            inputs.specialize(context, rows, trial);
            const choices = this.ranked(context, rows, inputs, reports);
            const fits = choices.fits();
            const choice = !fits || reports.stopped() ? null : choices.winner(context, inputs, reports);
            const candidate = choice === null ? null : choices.call(context, inputs, choice, reports);
            const call = candidate === null ? null : inputs.settle(context, rows, candidate, reports);
            inputs.restore();
            context.trials.scalar = outer;
            const sound = attempt.discard(context, rows, reports);
            if (reports.stopped()) {
                return null;
            }
            if (!sound || choice === null || call === null) {
                substitutions.refuse(context, inputs, choices.refused().declaration, fits && choice === null, reports);
                return null;
            }
            if (choices.claims) {
                context.trials.needsClaim = true;
            }
            const target = call.target;
            if (target.bound !== null || (proof.count() !== 0 && !compatible(rowAt(winners, 0).target, target))) {
                substitutions.refuse(context, inputs, choice.declaration, false, reports);
                return null;
            }
            if (proof.count() === 0) {
                representative = choice;
            }
            proof.record(
                new ScalarWinner(members, target.declaration, target.owner, target.actuals, target.header.signature),
            );
            appendRow(winners, call);
            if (!substitutions.next(context.headers.types())) {
                break;
            }
        }
        const result = covered(context, inputs, winners, move(proof), reports);
        if (result === null) {
            substitutions.refuse(context, inputs, representative.declaration, false, reports);
        } else if (context.choices.active()) {
            note(context, rows, inputs, winners, representative);
        }
        return result;
    }
}

export function choose(
    context: mut<Context>,
    rows: mut<TypedRows>,
    inputs: mut<Solution>,
    overloads: Overloads,
    reports: mut<Reports>,
): DeclaredCall | PartialCall | null {
    if (overloads.count() === 0) {
        noOperator(context, rows, inputs, reports);
        return null;
    }
    const first = start(context, rows, inputs, overloads);
    if (overloads.count() === 1 && !overloads.missing.none()) {
        const call = inputs.invocation.candidate(
            context,
            first.declaration,
            first.receiver,
            first.constructed,
            reports,
        );
        return is<PartialCall>(call) ? only(context, rows, inputs, call, reports) : call;
    }
    const ranking = new Ranking(first, overloads);
    const choices = ranking.ranked(context, rows, inputs, reports);
    if (reports.stopped()) {
        return null;
    }
    if (!choices.fits()) {
        const receiver = first.receiver;
        if (first.constructed === null && (receiver === null || receiver.requirement === null)) {
            let substitutions = new Substitutions();
            if (substitutions.collect(context, rows, inputs, overloads)) {
                return ranking.finite(context, rows, inputs, substitutions, reports);
            }
        }
        return choices.explained(context, inputs, reports)
            ? null
            : choices.call(context, inputs, choices.refused(), reports);
    }
    const choice = choices.winner(context, inputs, reports);
    if (choice === null) {
        return null;
    }
    if (choices.claims) {
        context.trials.needsClaim = true;
    }
    if (context.choices.active()) {
        note(context, rows, inputs, choices.calls(), choice);
    }
    return choices.call(context, inputs, choice, reports);
}
