import type { ImplicitlyCopyable } from "@platform/core";
import type { Type } from "./type.js";

// An optional argument has the ABI of a union or a loan and one
// transportable arm. The arm index is the one from the shared type.
export class Transport implements ImplicitlyCopyable {
    readonly type: Type;
    readonly scalar: Type;
    handleId: uint32 | null;
    product: uint32 | null;
    taskPart: Type | null;
    workerOwner: string;
    readonly armIndex: uint32;
    // How the source passes the value.
    mode: string;
    // What stands in front of the argument, as the written function declares the input: "in ", "ref " or nothing.
    passed: string;
    byReference: boolean;
    kept: boolean;
    native: string;
    spelling: string;
    conversion: string;
    extent: uint32 | null;
    callback: uint32 | null;
    entry: string;
    fresh: boolean;
    exportOnly: boolean;
    needsFrame: boolean;
    retained: boolean;

    constructor(type: Type, scalar: Type, armIndex: uint32, native: string) {
        this.type = type;
        this.scalar = scalar;
        this.handleId = null;
        this.product = null;
        this.taskPart = null;
        this.workerOwner = "";
        this.armIndex = armIndex;
        this.native = native;
        this.spelling = native;
        this.mode = "";
        this.passed = "";
        this.byReference = false;
        this.kept = false;
        this.conversion = "";
        this.extent = null;
        this.callback = null;
        this.entry = "";
        this.fresh = false;
        this.exportOnly = false;
        this.needsFrame = false;
        this.retained = false;
    }
}

export class OutputSlot implements ImplicitlyCopyable {
    readonly transport: Transport;
    readonly position: uint32;
    readonly member: uint32 | null;
    readonly returned: boolean;
    constructor(transport: Transport, position: uint32, member: uint32 | null, returned: boolean) {
        this.transport = transport;
        this.position = position;
        this.member = member;
        this.returned = returned;
    }
}

// The shape of a delegate returned by a provider. Its inputs cross
// from Tsonic into CLR, in the same direction as an external call.
export class DelegateCall {
    readonly id: uint32;
    readonly type: string;
    readonly result: Transport;
    inputs: Transport[];
    constructor(id: uint32, type: string, result: Transport) {
        this.id = id;
        this.type = type;
        this.result = result;
        this.inputs = [];
    }
}

// Part 5 §13. The closed install body determines the optional question
// and the type of the stop action that it transfers back to the awaiter.
export class Subscription implements ImplicitlyCopyable {
    readonly install: uint32;
    readonly stop: uint32;
    readonly question: Type;
    readonly present: uint32;
    constructor(install: uint32, stop: uint32, question: Type, present: uint32) {
        this.install = install;
        this.stop = stop;
        this.question = question;
        this.present = present;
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
    // The type parameters of a call that serves every application of its class.
    parameters: string[];
    constructor(id: uint32, name: string, result: Transport, fails: boolean, executionMayFail: boolean) {
        this.id = id;
        this.name = name;
        this.result = result;
        this.fails = fails;
        this.executionMayFail = executionMayFail;
        this.image = "";
        this.access = "method";
        this.pointerOrigin = "";
        this.retainedRange = false;
        this.elementPolicy = "";
        this.packType = "";
        this.packCount = 0;
        this.outputs = [];
        this.impossible = false;
        this.operation = "";
        this.subscription = null;
        this.executor = "";
        this.nativeCaller = false;
        this.products = [];
        this.delegates = [];
        this.inputs = [];
        this.values = [];
        this.parameters = [];
    }
}

export class PlainRow {
    readonly id: uint32;
    readonly name: string;
    alignment: uint32;
    stride: uint32;
    leaf: boolean;
    inline: boolean;
    lanes: string;
    count: uint32 | null;
    names: string[];
    children: uint32[];
    read: boolean;
    write: boolean;
    constructor(id: uint32, name: string) {
        this.id = id;
        this.name = name;
        this.alignment = 1;
        this.stride = 0;
        this.leaf = false;
        this.inline = false;
        this.lanes = "";
        this.count = null;
        this.names = [];
        this.children = [];
        this.read = false;
        this.write = false;
    }
}
