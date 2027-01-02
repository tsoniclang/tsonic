import { Callables } from "./callable.js";
import type { AskedMember, Discarded, NumberStruct, OwnAnswer } from "./member.js";
import { Applied } from "./applied.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { Adapter, Transport } from "./binding.js";
import type { Deprecation } from "./attribute.js";
import type { Operand } from "./expression.js";
import type { Routine, Variable } from "./routine.js";
import type { Type } from "./type.js";
import { nameParts } from "./names.js";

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
    readonly slot: uint32;
    receivers: Receiver[];
    kept: Set<uint32>;
    receiversKept: Set<uint32>;
    readonly id: uint32;
    result: Type;
    inputs: Variable[];
    targets: uint32[];
    managed: boolean;

    constructor(id: uint32, slot: uint32, result: Type) {
        this.executor = "";
        this.slot = slot;
        this.receivers = [];
        this.kept = new Set<uint32>();
        this.receiversKept = new Set<uint32>();
        this.id = id;
        this.result = result;
        this.inputs = [];
        this.targets = [];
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
    // The function types of the two inputs.
    poll: uint32;
    end: uint32;

    constructor(body: uint32, executor: string, answer: Type, present: uint32, rights: RootRights) {
        this.body = body;
        this.executor = executor;
        this.answer = answer;
        this.present = present;
        this.rights = rights;
        this.report = null;
        this.poll = 0;
        this.end = 0;
    }
}

// A function that C# writes inside its struct.
export class Member {
    readonly method: uint32;
    readonly owner: string;
    readonly authored: string;
    constructor(method: uint32, owner: string, authored: string) {
        this.method = method;
        this.owner = owner;
        this.authored = authored;
    }
}

export class Tree {
    // The source files that get a function or a constant.
    modules: Set<uint32>;
    members: Member[];
    applied: Map<uint32, Applied>;
    // Every closed type that has a struct, with its spelling.
    structs: Map<uint32, Type>;
    root: RootCalls | null;
    hosts: Map<uint32, Transport>;
    adapters: Adapter[];
    notes: Deprecation[];
    // Each member that a generic body asks of a type, and the structs of the program that answer it.
    asked: AskedMember[];
    answers: OwnAnswer[];
    numbers: NumberStruct[];
    // Null if no generic body drops a result.
    discarded: Discarded | null;
    // The ends of the captures of an arrow, by the arrow.
    environments: Map<uint32, Routine>;
    callables: Callables;
    constants: Data[];
    methods: Routine[];
    dispatches: Dispatch[];
    constructor() {
        this.modules = new Set<uint32>();
        this.members = [];
        this.applied = new Map<uint32, Applied>();
        this.structs = new Map<uint32, Type>();
        this.root = null;
        this.hosts = new Map<uint32, Transport>();
        this.adapters = [];
        this.notes = [];
        this.asked = [];
        this.answers = [];
        this.numbers = [];
        this.discarded = null;
        this.environments = new Map<uint32, Routine>();
        this.callables = new Callables();
        this.constants = [];
        this.methods = [];
        this.dispatches = [];
    }

    // All functions at once, since the signature of one can depend on the others.
    enter(this: mut<Tree>, bodies: owned<Routine[]>): void {
        this.methods = move(bodies);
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
    // A member that would have the name of its struct.
    renamed: Map<uint32, string>;
    readonly homes: Map<uint32, uint32>;
    authored(row: Routine): string {
        return this.renamed.get(row.method) ?? row.authored;
    }
    // A type for a place that imports no namespace of the program.
    qualified(type: string): string {
        let result = "";
        for (const part of nameParts(type)) {
            const space = this.products.get(part) ?? this.families.get(part);
            if (space !== null) {
                result += `global::${space}.${this.declared.get(part) ?? part}`;
            } else {
                result += part.startsWith("CompilerServices.") ? "global::Tsonic.Generated." + part : part;
            }
        }
        return result;
    }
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
        this.renamed = new Map<uint32, string>();
        this.owners = move(owners);
        this.homes = move(homes);
    }
}
