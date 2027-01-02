import { design } from "../design.js";
import { type Choice, type ItemPolicy, type HookPolicy } from "./choice.js";
import { Applied } from "./applied.js";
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
        design();
    }
}

export class Dispatch {
    executor: string;
    slot: uint32 | null;
    receivers: Receiver[];
    /** [lld] Inputs supplied as locations for at least one selected arm. */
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
        design();
    }
}

export class Data {
    readonly id: uint32;
    readonly type: Type;
    readonly value: Operand;
    module: uint32 | null;
    name: string;
    constructor(id: uint32, type: Type, value: owned<Operand>) {
        design();
    }
}

export class RootRights implements ImplicitlyCopyable {
    readonly type: Type;
    readonly stop: uint32;
    readonly cancel: uint32;
    readonly wake: uint32;
    readonly notify: uint32;

    constructor(type: Type, stop: uint32, cancel: uint32, wake: uint32, notify: uint32) {
        design();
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
        design();
    }
}

export class Member {
    readonly method: uint32;
    readonly owner: string;
    readonly authored: string;
    constructor(method: uint32, owner: string, authored: string) {
        design();
    }
}

export class Tree {
    modules: Set<uint32>;
    members: Member[];
    applied: Map<uint32, Applied>;
    structs: Map<uint32, Type>;
    root: RootCalls | null;
    hosts: Map<uint32, Transport>;
    adapters: Adapter[];
    notes: Deprecation[];
    policies: Routine[];
    choices: Choice[];
    items: ItemPolicy[];
    hooks: HookPolicy[];
    environments: Routine[];
    unwind: Routine[];
    constants: Data[];
    methods: Routine[];
    dispatches: Dispatch[];
    constructor() {
        design();
    }

    enter(this: mut<Tree>, bodies: owned<Routine[]>): void {
        design();
    }
}

/** [lld] File paths and C# containers by module and the declaring module of each named product. No compiler handles survive project planning. */
export class SourceFiles {
    readonly files: Map<uint32, string>;
    spaces: Map<uint32, string>;
    /** [lld] Native layout key to declaration name for products with a shorter namespace-local name. */
    declared: Map<string, string>;
    products: Map<string, string>;
    /** [lld] Namespace of each generic head, also needed when nested in an argument. */
    families: Map<string, string>;
    owners: Map<uint32, string>;
    renamed: Map<uint32, string>;
    readonly homes: Map<uint32, uint32>;
    authored(row: Routine): string {
        design();
    }
    qualified(type: string): string {
        design();
    }
    constructor(
        files: owned<Map<uint32, string>>,
        owners: owned<Map<uint32, string>>,
        homes: owned<Map<uint32, uint32>>,
    ) {
        design();
    }
}
