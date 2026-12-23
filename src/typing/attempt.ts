import type { Reports, TrialFindings } from "../diagnostics/reports.js";
import type { mut, uint32 } from "../platform/core.js";
import type { SubstitutionMark } from "../types/requirements.js";
import type { Boundary, TypedRows } from "./body.js";
import type { Context } from "./context.js";

// Independent operands are already in the prefix. A trial adds literal rows and application facts only.
export class Attempt {
    private readonly start: Boundary;
    private readonly annotations: uint32;
    private readonly requirements: SubstitutionMark;
    private readonly findings: TrialFindings;
    private readonly claims: uint32;

    constructor(context: mut<Context>, rows: TypedRows, reports: mut<Reports>) {
        this.start = rows.boundary();
        this.annotations = context.headers.annotationMark();
        this.requirements = context.headers.substitutionMark();
        this.findings = reports.beginTrial();
        this.claims = context.headers.claimMark();
    }

    discard(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): boolean {
        rows.rewind(this.start);
        context.headers.rewindClaims(this.claims);
        context.headers.rewindAnnotations(this.annotations);
        context.headers.rewindSubstitutions(this.requirements);
        return reports.discardTrial(this.findings);
    }
}

// A loop is checked again from here. The facts go back to the start, the work does not.
export class Round {
    private readonly start: Boundary;
    private readonly annotations: uint32;
    private readonly claims: uint32;
    private readonly inputs: uint32;
    private readonly written: uint32;
    private readonly facts: uint32;

    constructor(context: Context, rows: TypedRows) {
        this.start = rows.boundary();
        this.annotations = context.headers.annotationMark();
        this.claims = context.headers.claimMark();
        this.inputs = context.flow.inputs.count();
        this.written = context.flow.written.count();
        this.facts = context.flow.facts.mark();
    }

    rewind(context: mut<Context>, rows: mut<TypedRows>): void {
        rows.rewind(this.start);
        context.headers.rewindAnnotations(this.annotations);
        context.headers.rewindClaims(this.claims);
        while (context.flow.inputs.count() > this.inputs) context.flow.inputs.pop();
        context.flow.written.truncate(this.written);
        context.flow.facts.undo(this.facts);
    }
}
