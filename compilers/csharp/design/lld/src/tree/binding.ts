import { design } from "../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Type } from "./type.js";

export class Transport implements ImplicitlyCopyable {
    readonly type: Type;
    readonly scalar: Type;
    handleId: uint32 | null;
    product: uint32 | null;
    taskPart: Type | null;
    workerOwner: string;
    readonly armIndex: uint32;
    mode: string;
    /** [lld] What stands in front of the argument, as the written function declares the input: "in ", "ref " or nothing. Filled in by project/emission.ts after all bodies are written. */
    passed: string;
    byReference: boolean;
    kept: boolean;
    native: string;
    spelling: string;
    conversion: string;
    extent: uint32 | null;
    callback: uint32 | null;
    entry: string;
    /** [lld] The job runs on another thread. Its launch supplies the executor, so the caller has none to pass. */
    fresh: boolean;
    exportOnly: boolean;
    needsFrame: boolean;
    retained: boolean;

    constructor(type: Type, scalar: Type, armIndex: uint32, native: string) {
        design();
    }
}

export class OutputSlot implements ImplicitlyCopyable {
    readonly transport: Transport;
    readonly position: uint32;
    readonly member: uint32 | null;
    readonly returned: boolean;
    constructor(transport: Transport, position: uint32, member: uint32 | null, returned: boolean) {
        design();
    }
}

export class DelegateCall {
    readonly id: uint32;
    readonly type: string;
    readonly result: Transport;
    inputs: Transport[];
    constructor(id: uint32, type: string, result: Transport) {
        design();
    }
}

export class Subscription implements ImplicitlyCopyable {
    readonly install: uint32;
    readonly stop: uint32;
    readonly question: Type;
    readonly present: uint32;
    constructor(install: uint32, stop: uint32, question: Type, present: uint32) {
        design();
    }
}

export class Adapter {
    subscription: Subscription | null;
    operation: string;
    executor: string;
    nativeCaller: boolean;
    impossible: boolean;
    products: Transport[][];
    delegates: DelegateCall[];
    outputs: OutputSlot[];
    readonly id: uint32;
    readonly name: string;
    readonly result: Transport;
    readonly fails: boolean;
    readonly executionMayFail: boolean;
    image: string;
    access: string;
    pointerOrigin: string;
    retainedRange: boolean;
    elementPolicy: string;
    packType: string;
    packCount: uint32;
    inputs: Transport[];
    values: uint32[];
    parameters: string[];
    constructor(id: uint32, name: string, result: Transport, fails: boolean, executionMayFail: boolean) {
        design();
    }
}

export class PlainRow {
    readonly id: uint32;
    readonly name: string;
    alignment: uint32;
    stride: uint32;
    leaf: boolean;
    inline: boolean;
    /** [lld] The element of a packed vector value. Empty for every other row. */
    lanes: string;
    count: uint32 | null;
    names: string[];
    children: uint32[];
    read: boolean;
    write: boolean;
    constructor(id: uint32, name: string) {
        design();
    }
}
