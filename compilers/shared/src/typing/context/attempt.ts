import type { CalculationMark } from "../../types/rows/environments.js";
import type { Reports, TrialFindings } from "../../diagnostics/reports.js";
import type { Detached } from "../../flow/routes.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { SubstitutionMark } from "../../types/relations/requirements.js";
import type { Boundary, TypedRows } from "../rows/body.js";
import type { Context } from "./context.js";

// Independent operands are already in the prefix. A trial adds literal rows and application facts only.
export class Attempt {
    private readonly start: Boundary;
    private readonly annotations: uint32;
    private readonly requirements: SubstitutionMark;
    private readonly findings: TrialFindings;
    private readonly claims: uint32;
    private readonly requests: CalculationMark;
    private readonly needsClaim: boolean;

    constructor(context: mut<Context>, rows: TypedRows, reports: mut<Reports>) {
        this.needsClaim = context.trials.needsClaim;
        context.trials.needsClaim = false;
        this.start = rows.boundary();
        this.annotations = context.headers.annotationMark();
        this.requirements = context.headers.substitutionMark();
        this.findings = reports.beginTrial();
        this.claims = context.headers.claimMark();
        this.requests = context.headers.types().calculations.mark();
    }

    private rewind(context: mut<Context>, rows: mut<TypedRows>): void {
        context.trials.needsClaim = this.needsClaim;
        rows.rewind(this.start);
        context.headers.rewindClaims(this.claims);
        context.headers.editTypes().calculations.rewind(this.requests);
        context.headers.rewindAnnotations(this.annotations);
        context.headers.rewindSubstitutions(this.requirements);
    }

    discard(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): boolean {
        this.rewind(context, rows);
        return reports.discardTrial(this.findings);
    }

    // As `discard`, but what was found stays.
    report(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): void {
        this.rewind(context, rows);
        if (reports.stopped()) {
            reports.discardTrial(this.findings);
        } else {
            reports.commitFlow(this.findings.count);
        }
    }
}

// What a path knows and has written.
class FlowMark {
    private readonly inputs: uint32;
    private readonly written: uint32;
    private readonly facts: uint32;

    constructor(context: Context) {
        this.inputs = context.flow.inputs.count();
        this.written = context.flow.written.count();
        this.facts = context.flow.facts.mark();
    }

    rewind(context: mut<Context>): void {
        while (context.flow.inputs.count() > this.inputs) {
            context.flow.inputs.pop();
        }
        context.flow.written.truncate(this.written);
        context.flow.facts.undo(this.facts);
    }
}

// A part of an expression that is checked only to see whether it fits. Nothing arrives at the regions around it.
export class Probe {
    private readonly attempt: Attempt;
    private readonly flow: FlowMark;
    private readonly exits: Detached;

    constructor(context: mut<Context>, rows: TypedRows, reports: mut<Reports>) {
        this.attempt = new Attempt(context, rows, reports);
        this.flow = new FlowMark(context);
        this.exits = context.exits.detach();
    }

    // Whether there was no finding.
    discard(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): boolean {
        context.exits.attach(this.exits);
        this.flow.rewind(context);
        return this.attempt.discard(context, rows, reports);
    }
}

// A loop is checked again from here. The facts go back to the start, the work does not.
export class Round {
    private readonly start: Boundary;
    private readonly annotations: uint32;
    private readonly claims: uint32;
    private readonly requests: CalculationMark;
    private readonly flow: FlowMark;

    constructor(context: Context, rows: TypedRows) {
        this.start = rows.boundary();
        this.annotations = context.headers.annotationMark();
        this.claims = context.headers.claimMark();
        this.requests = context.headers.types().calculations.mark();
        this.flow = new FlowMark(context);
    }

    rewind(context: mut<Context>, rows: mut<TypedRows>): void {
        rows.rewind(this.start);
        context.headers.rewindAnnotations(this.annotations);
        context.headers.rewindClaims(this.claims);
        context.headers.editTypes().calculations.rewind(this.requests);
        this.flow.rewind(context);
    }
}
