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
    mode: string;
    byReference: boolean;
    kept: boolean;
    native: string;
    spelling: string;
    conversion: string;
    extent: uint32 | null;
    callback: uint32 | null;
    exportOnly: boolean;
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
        this.byReference = false;
        this.kept = false;
        this.conversion = "";
        this.extent = null;
        this.callback = null;
        this.exportOnly = false;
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

export class Adapter {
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
    exclusive: boolean;
    elementPolicy: string;
    packType: string;
    packCount: uint32;
    inputs: Transport[];
    values: uint32[];
    constructor(id: uint32, name: string, result: Transport, fails: boolean, executionMayFail: boolean) {
        this.id = id;
        this.name = name;
        this.result = result;
        this.fails = fails;
        this.executionMayFail = executionMayFail;
        this.image = "";
        this.access = "method";
        this.pointerOrigin = "";
        this.exclusive = false;
        this.elementPolicy = "";
        this.packType = "";
        this.packCount = 0;
        this.outputs = [];
        this.impossible = false;
        this.products = [];
        this.delegates = [];
        this.inputs = [];
        this.values = [];
    }
}

export class PlainRow {
    readonly id: uint32;
    readonly name: string;
    alignment: uint32;
    stride: uint32;
    leaf: boolean;
    inline: boolean;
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
        this.count = null;
        this.names = [];
        this.children = [];
        this.read = false;
        this.write = false;
    }
}

// Only closed method and type positions reach the runtime printers.
export class BrokerCalls implements ImplicitlyCopyable {
    readonly handle: uint32;
    readonly wake: uint32;
    readonly wait: uint32;
    readonly cancel: uint32;
    readonly shutdown: uint32;
    constructor(handle: uint32, wake: uint32, wait: uint32, cancel: uint32, shutdown: uint32) {
        this.handle = handle;
        this.wake = wake;
        this.wait = wait;
        this.cancel = cancel;
        this.shutdown = shutdown;
    }
}

export class NativeArm implements ImplicitlyCopyable {
    readonly number: boolean;
    readonly position: uint32;
    constructor(number: boolean, position: uint32) {
        this.number = number;
        this.position = position;
    }
}

export class ReportBinding {
    readonly factory: uint32;
    readonly report: uint32;
    readonly detail: uint32;
    readonly payload: uint32;
    readonly payloadArm: uint32;
    category: uint32;
    native: uint32;
    kinds: uint32[];
    arms: NativeArm[];

    constructor(factory: uint32, report: uint32, detail: uint32, payload: uint32, payloadArm: uint32) {
        this.factory = factory;
        this.report = report;
        this.detail = detail;
        this.payload = payload;
        this.payloadArm = payloadArm;
        this.category = 0;
        this.native = 0;
        this.kinds = [];
        this.arms = [];
    }
}
