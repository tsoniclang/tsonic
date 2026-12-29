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
    optionalTexts: Map<uint32, uint32>;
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
        this.optionalTexts = new Map<uint32, uint32>();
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
    constructor(id: uint32, type: Type, value: owned<Operand>) {
        this.id = id;
        this.type = type;
        this.value = move(value);
    }
}

export class Tree {
    hosts: Map<uint32, Transport>;
    adapters: Adapter[];
    notes: Deprecation[];
    policies: Routine[];
    environments: Routine[];
    steps: Routine[];
    constants: Data[];
    methods: Routine[];
    dispatches: Dispatch[];
    constructor() {
        this.hosts = new Map<uint32, Transport>();
        this.adapters = [];
        this.notes = [];
        this.policies = [];
        this.environments = [];
        this.steps = [];
        this.constants = [];
        this.methods = [];
        this.dispatches = [];
    }
}
