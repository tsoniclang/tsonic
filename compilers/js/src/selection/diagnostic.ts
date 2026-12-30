import type { SelectedBody } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import type { InstanceId, InstanceKey } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { textOfInstance } from "@program/types/type-text";
import { concat } from "../platform/format.js";
import { type Error, is, move, type owned } from "@platform/core";

export const codeAttribute = "JS_ATTR";
export const codeTask = "JS_ASYNC01";
export const codeThen = "JS_ASYNC02";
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

// Disambiguate closed instances even when their checked operations have the same site.
export function inInstance(program: Program, id: InstanceId, refusal: Refusal): Refusal {
    const application = program.instance(id).application;
    const owner = application.owner;
    if (application.actuals.count === 0 && (owner === null || program.types.argumentCount(owner) === 0)) {
        return refusal;
    }
    const message = concat(concat(refusal.message, " in "), textOfInstance(program, id));
    let result = new Refusal(refusal.code, message, refusal.site);
    result.related = refusal.related;
    return result;
}

export function inBody(program: Program, body: SelectedBody, refusal: Refusal): Refusal {
    const id = body.id;
    return inInstance(program, is<Id<InstanceKey>>(id) ? id : program.closure(id).owner, refusal);
}
