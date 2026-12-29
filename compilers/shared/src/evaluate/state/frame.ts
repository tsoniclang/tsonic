import type { Id } from "../../base/identity/id.js";
import type { Body } from "../../core/bodies/body.js";
import type { ClosureId, InstanceId, InstanceKey } from "../../core/storage/key.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Verified } from "../../core/bodies/verified.js";
import { type borrow, is, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Source } from "./source.js";
import type { ObjectId } from "./value.js";

class RequestCode implements ImplicitlyCopyable {
    constructor() {}
}

export type { RequestCode };
export const requestCode = new RequestCode();

export type CodeId = RequestCode | InstanceId | ClosureId;

// One running body.
export class Frame implements ImplicitlyCopyable {
    readonly code: CodeId;
    // One cell for each slot of the body.
    readonly slots: ObjectId;
    readonly environment: ObjectId | null;
    // Where its flags begin in the list of all flags.
    readonly flags: uint32;
    // The operation of the body below that called this one.
    readonly caller: OperationId | null;

    constructor(
        code: CodeId,
        slots: ObjectId,
        environment: ObjectId | null,
        flags: uint32,
        caller: OperationId | null,
    ) {
        this.code = code;
        this.slots = slots;
        this.environment = environment;
        this.flags = flags;
        this.caller = caller;
    }
}

export function codeOf(source: Source, code: CodeId): borrow<Verified, source> {
    if (is<RequestCode>(code)) {
        return source.request();
    }
    return is<Id<InstanceKey>>(code) ? source.instance(code).code : source.closure(code).code;
}

// The instance that the code is a part of. Null for the body of the request.
export function instanceOf(source: Source, code: CodeId): InstanceId | null {
    if (is<RequestCode>(code)) {
        return null;
    }
    return is<Id<InstanceKey>>(code) ? code : source.closure(code).owner;
}

// The copy and release of a closure use the same ownership of each capture.
export function ownedCapture(body: Body, position: uint32): TypeId | null {
    const slot = body.rows.slots.at(body.rows.pool.at(body.captures, position));
    return slot.content.owned() ? slot.type : null;
}
