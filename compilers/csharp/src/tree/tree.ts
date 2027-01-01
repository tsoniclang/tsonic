import type { ImplicitlyCopyable } from "@platform/core";
import type { Adapter, Transport } from "./binding.js";
import type { Deprecation } from "./attribute.js";
import type { Operand } from "./expression.js";
import type { Routine, Variable } from "./routine.js";
import type { Type } from "./type.js";

export class Receiver {
    readonly armIndex: uint32;
    readonly type: Type;
    readonly mode: string;
    constructor(armIndex: uint32, type: Type, mode: string) {
        this.armIndex = armIndex;
        this.type = type;
        this.mode = mode;
    }
}

export class Dispatch {
    executor: string;
    slot: uint32 | null;
    receivers: Receiver[];
    kept: Set<uint32>;
    receiversKept: Set<uint32>;
    readonly id: uint32;
    result: Type;
    inputs: Variable[];
    targets: uint32[];
    adapters: uint32[];
    environments: Set<uint32>;
    managed: boolean;

    constructor(id: uint32, result: Type) {
        this.executor = "";
        this.slot = null;
        this.receivers = [];
        this.kept = new Set<uint32>();
        this.receiversKept = new Set<uint32>();
        this.id = id;
        this.result = result;
        this.inputs = [];
        this.targets = [];
        this.adapters = [];
        this.environments = new Set<uint32>();
        this.managed = false;
    }
}

export class Data {
    readonly id: uint32;
    readonly type: Type;
    readonly value: Operand;
    module: uint32 | null;
    name: string;
    constructor(id: uint32, type: Type, value: owned<Operand>) {
        this.id = id;
        this.type = type;
        this.value = move(value);
        this.module = null;
        this.name = "";
    }
}

export class RootRights implements ImplicitlyCopyable {
    readonly type: Type;
    readonly stop: uint32;
    readonly cancel: uint32;
    readonly wake: uint32;
    readonly notify: uint32;

    constructor(type: Type, stop: uint32, cancel: uint32, wake: uint32, notify: uint32) {
        this.type = type;
        this.stop = stop;
        this.cancel = cancel;
        this.wake = wake;
        this.notify = notify;
    }
}

export class RootCalls implements ImplicitlyCopyable {
    report: uint32 | null;
    readonly body: uint32;
    readonly executor: string;
    readonly answer: Type;
    readonly present: uint32;
    readonly rights: RootRights;

    constructor(body: uint32, executor: string, answer: Type, present: uint32, rights: RootRights) {
        this.body = body;
        this.executor = executor;
        this.answer = answer;
        this.present = present;
        this.rights = rights;
        this.report = null;
    }
}

// The written body behind one application of a function, and what the application gives for its parameters.
export class Applied {
    readonly body: uint32;
    owner: string[];
    own: string[];
    policies: uint32[];

    constructor(body: uint32) {
        this.body = body;
        this.owner = [];
        this.own = [];
        this.policies = [];
    }
}

export class Tree {
    applied: Map<uint32, Applied>;
    // Every closed type that has a struct, with its spelling.
    structs: Map<uint32, Type>;
    root: RootCalls | null;
    hosts: Map<uint32, Transport>;
    adapters: Adapter[];
    notes: Deprecation[];
    policies: Routine[];
    environments: Routine[];
    unwind: Routine[];
    constants: Data[];
    methods: Routine[];
    dispatches: Dispatch[];
    constructor() {
        this.applied = new Map<uint32, Applied>();
        this.structs = new Map<uint32, Type>();
        this.root = null;
        this.hosts = new Map<uint32, Transport>();
        this.adapters = [];
        this.notes = [];
        this.policies = [];
        this.environments = [];
        this.unwind = [];
        this.constants = [];
        this.methods = [];
        this.dispatches = [];
    }
}

export class SourceFiles {
    readonly files: Map<uint32, string>;
    spaces: Map<uint32, string>;
    declared: Map<string, string>;
    products: Map<string, string>;
    // The generic structs by their name without parameters. C# has no alias for one of them.
    families: Map<string, string>;
    owners: Map<uint32, string>;
    readonly homes: Map<uint32, uint32>;
    constructor(
        files: owned<Map<uint32, string>>,
        owners: owned<Map<uint32, string>>,
        homes: owned<Map<uint32, uint32>>,
    ) {
        this.files = move(files);
        this.spaces = new Map<uint32, string>();
        this.declared = new Map<string, string>();
        this.products = new Map<string, string>();
        this.families = new Map<string, string>();
        this.owners = move(owners);
        this.homes = move(homes);
    }
}
