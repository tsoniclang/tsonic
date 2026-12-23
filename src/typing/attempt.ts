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
