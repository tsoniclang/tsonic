import type { OutcomeKind } from "../platform/vocabulary.js";
export type { OutcomeKind } from "../platform/vocabulary.js";
import type { InputIssue } from "../model/admission.js";
import type { Diagnostics } from "../model/issues.js";
import type { LimitIssue } from "../model/limits.js";
import { chooseLeft, chooseRight, isLeft, leftValue, rightValue, type Choice } from "../platform/choice.js";
import { type borrow, invalidRange, type owned, type uint32 } from "../platform/core.js";
import type { CheckedProgram } from "./program.js";

export const Accepted = "Accepted";
export const Rejected = "Rejected";
export const Invalid = "Invalid";
export const Limited = "Limited";

export class InputIssues {
    readonly #issue: InputIssue;

    constructor(issue: owned<InputIssue>) {
        this.#issue = issue;
    }

    count(): uint32 { return 1; }

    at(position: owned<uint32>): borrow<InputIssue> {
        if (position !== 0) invalidRange("Invalid input issue position");
        return this.#issue;
    }
}

type InputFailure = Choice<InputIssues, LimitIssue>;
type Failure = Choice<Diagnostics, InputFailure>;

export class Outcome {
    readonly #result: Choice<CheckedProgram, Failure>;

    private constructor(result: owned<Choice<CheckedProgram, Failure>>) {
        this.#result = result;
    }

    static accepted(program: owned<CheckedProgram>): Outcome {
        return new Outcome(chooseLeft<CheckedProgram, Failure>(program));
    }

    static rejected(diagnostics: owned<Diagnostics>): Outcome {
        return new Outcome(chooseRight<CheckedProgram, Failure>(chooseLeft<Diagnostics, InputFailure>(diagnostics)));
    }

    static invalid(issue: owned<InputIssue>): Outcome {
        return new Outcome(chooseRight<CheckedProgram, Failure>(chooseRight<Diagnostics, InputFailure>(
            chooseLeft<InputIssues, LimitIssue>(new InputIssues(issue)))));
    }

    static limited(limit: owned<LimitIssue>): Outcome {
        return new Outcome(chooseRight<CheckedProgram, Failure>(chooseRight<Diagnostics, InputFailure>(
            chooseRight<InputIssues, LimitIssue>(limit))));
    }

    kind(): OutcomeKind {
        if (isLeft(this.#result)) return Accepted;
        const failure = rightValue(this.#result);
        if (isLeft(failure)) return Rejected;
        return isLeft(rightValue(failure)) ? Invalid : Limited;
    }

    program(): borrow<CheckedProgram> { return leftValue(this.#result); }
    diagnostics(): borrow<Diagnostics> { return leftValue(rightValue(this.#result)); }
    inputIssues(): borrow<InputIssues> { return leftValue(rightValue(rightValue(this.#result))); }
    limit(): borrow<LimitIssue> { return rightValue(rightValue(rightValue(this.#result))); }
}
