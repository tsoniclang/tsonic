import type { Refusal } from "@program/targets/refusal";
import { type Error, move, type owned } from "@platform/core";

export const codeAttribute = "JS_ATTR";
export const codeTask = "JS_ASYNC01";
export const codeThen = "JS_ASYNC02";
export const codeUnstarted = "JS_ASYNC03";
export const codeExport = "JS_EXPORT";
export const codeProvider = "JS_PROVIDER";
export const codeLimit = "JS_LIMIT";
// A mistake in this repository, and none of the program.
export const codeInternal = "JS_INTERNAL";

// An error that stopped the emission, and what was written then. Only the caller can read the text of the error.
export class InternalError {
    readonly diagnostic: Refusal;
    readonly cause: Error;

    constructor(diagnostic: Refusal, cause: owned<Error>) {
        this.diagnostic = diagnostic;
        this.cause = move(cause);
    }
}
