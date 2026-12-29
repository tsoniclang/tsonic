import { design } from "../../design.js";
import type { InstanceId } from "@core/storage/key";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import { type Error, type owned, type uint32 } from "@platform/core";

export const codeAttribute = "JS_ATTR";
export const codeTask = "JS_ASYNC01";
export const codeThen = "JS_ASYNC02";
export const codeExport = "JS_EXPORT";
export const codeProvider = "JS_PROVIDER";
export const codeLimit = "JS_LIMIT";
export const codeInternal = "JS_INTERNAL";

export class InternalError {
    readonly diagnostic: Refusal;
    readonly cause: Error;

    constructor(diagnostic: Refusal, cause: owned<Error>) {
        design();
    }
}

export function inInstance(program: Program, id: InstanceId, refusal: Refusal): Refusal {
    design();
}

export function inBody(program: Program, body: uint32, refusal: Refusal): Refusal {
    design();
}
