import type { ImplicitlyCopyable } from "../../platform/core.js";

// What a rule writes down. The body of a finalizer is walked for each state that can reach it, which gives the findings,
// and once for all of them together, which gives the facts.
export class Recording implements ImplicitlyCopyable {
    readonly findings: boolean;
    readonly facts: boolean;

    constructor(findings: boolean, facts: boolean) {
        this.findings = findings;
        this.facts = facts;
    }

    withoutFacts(): Recording { return new Recording(this.findings, false); }
    withoutFindings(): Recording { return new Recording(false, this.facts); }
}

export const everything = new Recording(true, true);
export const nothing = new Recording(false, false);
