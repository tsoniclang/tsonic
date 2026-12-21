import type { InputIssue } from "../model/admission.js";
import type { Diagnostics } from "../model/issues.js";
import type { LimitIssue } from "../model/limits.js";
import { Choice } from "../platform/choice.js";
import { invalidRange, type uint32 } from "../platform/core.js";
import type { CheckedProgram } from "./program.js";

export const Accepted = "Accepted";
export const Rejected = "Rejected";
export const Invalid = "Invalid";
export const Limited = "Limited";
export type OutcomeKind = typeof Accepted | typeof Rejected | typeof Invalid | typeof Limited;

export class InputIssues {
    readonly #issue: InputIssue;

    constructor(issue: InputIssue) {
        this.#issue = issue;
    }

    count(): uint32 { return 1; }

    at(position: uint32): InputIssue {
        if (position !== 0) invalidRange("Invalid input issue position");
        return this.#issue;
    }
}

type InputFailure = Choice<InputIssues, LimitIssue>;
type Failure = Choice<Diagnostics, InputFailure>;

export class Outcome {
    readonly #result: Choice<CheckedProgram, Failure>;

    private constructor(result: Choice<CheckedProgram, Failure>) {
        this.#result = result;
    }

    static accepted(program: CheckedProgram): Outcome {
        return new Outcome(Choice.left<CheckedProgram, Failure>(program));
    }

    static rejected(diagnostics: Diagnostics): Outcome {
        return new Outcome(Choice.right<CheckedProgram, Failure>(Choice.left<Diagnostics, InputFailure>(diagnostics)));
    }

    static invalid(issue: InputIssue): Outcome {
        return new Outcome(Choice.right<CheckedProgram, Failure>(Choice.right<Diagnostics, InputFailure>(
            Choice.left<InputIssues, LimitIssue>(new InputIssues(issue)))));
    }

    static limited(limit: LimitIssue): Outcome {
        return new Outcome(Choice.right<CheckedProgram, Failure>(Choice.right<Diagnostics, InputFailure>(
            Choice.right<InputIssues, LimitIssue>(limit))));
    }

    kind(): OutcomeKind {
        if (this.#result.isLeft()) return Accepted;
        const failure = this.#result.right();
        if (failure.isLeft()) return Rejected;
        return failure.right().isLeft() ? Invalid : Limited;
    }

    program(): CheckedProgram { return this.#result.left(); }
    diagnostics(): Diagnostics { return this.#result.right().left(); }
    inputIssues(): InputIssues { return this.#result.right().right().left(); }
    limit(): LimitIssue { return this.#result.right().right().right(); }
}
