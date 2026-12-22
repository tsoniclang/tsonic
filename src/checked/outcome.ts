import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { OutcomeKind } from "../platform/vocabulary.js";
export type { OutcomeKind } from "../platform/vocabulary.js";
import type { InputIssue } from "../diagnostics/input.js";
import type { Diagnostics } from "../diagnostics/diagnostics.js";
import type { LimitIssue } from "../diagnostics/refusal.js";
import { Error, is, move, type borrow, invalidRange, type owned, type uint32 } from "../platform/core.js";
import type { CheckedProgram } from "./program.js";

export const Accepted = "Accepted";
export const Rejected = "Rejected";
export const Invalid = "Invalid";
export const Limited = "Limited";

export class InputIssues {
    private readonly slot: PrivateRecord<InputIssue>;

    constructor(issue: owned<InputIssue>) {
        this.slot = storeRecord("InputIssues", move(issue));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    count(): uint32 { return 1; }

    at(position: owned<uint32>): borrow<InputIssue> {
        if (position !== 0) invalidRange("Invalid input issue position");
        return readRecord(this, this.slot, "InputIssues");
    }
}

type Answer = CheckedProgram | Diagnostics | InputIssues | LimitIssue;

export class Outcome {
    private readonly slot: PrivateRecord<Answer>;

    private constructor(result: owned<Answer>) {
        this.slot = storeRecord("Outcome", move(result));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    static accepted(program: owned<CheckedProgram>): Outcome {
        return new Outcome(move(program));
    }

    static rejected(diagnostics: owned<Diagnostics>): Outcome {
        return new Outcome(move(diagnostics));
    }

    static invalid(issue: owned<InputIssue>): Outcome {
        return new Outcome(new InputIssues(move(issue)));
    }

    static limited(limit: owned<LimitIssue>): Outcome {
        return new Outcome(move(limit));
    }

    kind(): OutcomeKind {
        const answer = readRecord(this, this.slot, "Outcome");
        if (is<CheckedProgram>(answer)) return Accepted;
        if (is<Diagnostics>(answer)) return Rejected;
        if (is<InputIssues>(answer)) return Invalid;
        return Limited;
    }

    // Preserve the public wrong-arm errors of the former nested choices.
    program(): borrow<CheckedProgram> {
        const answer = readRecord(this, this.slot, "Outcome");
        if (is<CheckedProgram>(answer)) return answer;
        throw new Error("Expected left arm");
    }

    diagnostics(): borrow<Diagnostics> {
        const answer = readRecord(this, this.slot, "Outcome");
        if (is<Diagnostics>(answer)) return answer;
        throw new Error(is<CheckedProgram>(answer) ? "Expected right arm" : "Expected left arm");
    }

    inputIssues(): borrow<InputIssues> {
        const answer = readRecord(this, this.slot, "Outcome");
        if (is<InputIssues>(answer)) return answer;
        throw new Error(is<LimitIssue>(answer) ? "Expected left arm" : "Expected right arm");
    }

    limit(): borrow<LimitIssue> {
        const answer = readRecord(this, this.slot, "Outcome");
        if (is<LimitIssue>(answer)) return answer;
        throw new Error("Expected right arm");
    }
}
