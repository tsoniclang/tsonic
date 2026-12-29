/** [lld]
 * Owns: `Frame`: one running body with its slots and the ownership of captures
 * Excludes: control
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import type { ClosureId, InstanceId } from "../../core/storage/key.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type borrow, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Source } from "./source.js";
import type { ObjectId } from "./value.js";

class RequestCode implements ImplicitlyCopyable {
    constructor() {}
}

export type { RequestCode };
export const requestCode = new RequestCode();

export type CodeId = RequestCode | InstanceId | ClosureId;

export class Frame implements ImplicitlyCopyable {
    readonly code: CodeId;
    readonly slots: ObjectId;
    readonly environment: ObjectId | null;
    readonly flags: uint32;
    readonly caller: OperationId | null;

    constructor(
        code: CodeId,
        slots: ObjectId,
        environment: ObjectId | null,
        flags: uint32,
        caller: OperationId | null,
    ) {
        design();
    }
}

export function codeOf(source: Source, code: CodeId): borrow<Verified, source> {
    design();
}

export function instanceOf(source: Source, code: CodeId): InstanceId | null {
    design();
}

export function ownedCapture(body: Body, position: uint32): TypeId | null {
    design();
}
