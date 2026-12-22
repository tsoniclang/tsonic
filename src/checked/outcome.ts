import { attachRecord, readRecord, storeRecord, type PrivateRecord } from "../platform/private.js";
import type { OutcomeKind } from "../platform/vocabulary.js";
export type { OutcomeKind } from "../platform/vocabulary.js";
import type { InputIssue } from "../model/admission.js";
import type { Diagnostics } from "../model/diagnostics.js";
import type { LimitIssue } from "../model/limits.js";
import { chooseLeft, chooseRight, isLeft, leftValue, rightValue, type Choice } from "../platform/choice.js";
import { move, type borrow, invalidRange, type owned, type uint32 } from "../platform/core.js";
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

type InputFailure = Choice<InputIssues, LimitIssue>;
type Failure = Choice<Diagnostics, InputFailure>;

export class Outcome {
    private readonly slot: PrivateRecord<Choice<CheckedProgram, Failure>>;

    private constructor(result: owned<Choice<CheckedProgram, Failure>>) {
        this.slot = storeRecord("Outcome", move(result));
        this.attach();
    }

    private attach(): void { attachRecord(this, this.slot); }

    static accepted(program: owned<CheckedProgram>): Outcome {
        return new Outcome(chooseLeft<CheckedProgram, Failure>(move(program)));
    }

    static rejected(diagnostics: owned<Diagnostics>): Outcome {
        return new Outcome(chooseRight<CheckedProgram, Failure>(chooseLeft<Diagnostics, InputFailure>(move(diagnostics))));
    }

    static invalid(issue: owned<InputIssue>): Outcome {
        return new Outcome(chooseRight<CheckedProgram, Failure>(chooseRight<Diagnostics, InputFailure>(
            chooseLeft<InputIssues, LimitIssue>(new InputIssues(move(issue))))));
    }

    static limited(limit: owned<LimitIssue>): Outcome {
        return new Outcome(chooseRight<CheckedProgram, Failure>(chooseRight<Diagnostics, InputFailure>(
            chooseRight<InputIssues, LimitIssue>(move(limit)))));
    }

    kind(): OutcomeKind {
        const view = readRecord(this, this.slot, "Outcome");
        if (isLeft(view)) return Accepted;
        const failure = rightValue(view);
        if (isLeft(failure)) return Rejected;
        return isLeft(rightValue(failure)) ? Invalid : Limited;
    }

    program(): borrow<CheckedProgram> { return leftValue(readRecord(this, this.slot, "Outcome")); }
    diagnostics(): borrow<Diagnostics> { return leftValue(rightValue(readRecord(this, this.slot, "Outcome"))); }
    inputIssues(): borrow<InputIssues> {
        return leftValue(rightValue(rightValue(readRecord(this, this.slot, "Outcome"))));
    }
    limit(): borrow<LimitIssue> { return rightValue(rightValue(rightValue(readRecord(this, this.slot, "Outcome")))); }
}
