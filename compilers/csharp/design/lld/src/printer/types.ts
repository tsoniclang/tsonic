import { design } from "../../design.js";
import { ExecutorInputs } from "./runtime/executor.js";
import { type Struct } from "../tree/item.js";
import type { Type } from "../tree/type.js";
import type { Tree, RootCalls } from "../tree/tree.js";
import type { Routine } from "../tree/routine.js";

export class Symbols {
    routine: borrow<Routine, tree> | null;
    readonly executor: ExecutorInputs;
    readonly root: RootCalls | null;
    readonly runtime: boolean;
    readonly hidden: Set<string>;
    readonly immediate: Set<uint32>;
    scope: Set<string>;
    nullable: Set<uint32>;
    stackProducts: Set<uint32>;
    readonly products: Map<uint32, string>;
    readonly fields: Map<string, string[]>;
    readonly constructors: Map<uint32, string>;
    readonly members: Set<uint32>;
    readonly methods: Map<uint32, string>;
    patternLocal: string;
    cleanupFailure: string;
    taskFailure: string;
    received: string;
    lists: Map<uint32, string>;
    policies: Map<uint32, string>;
    slots: string[];
    defaults: string[];
    constants: Map<uint32, string>;

    constructor(tree: Tree, types: Struct[], runtime: boolean) {
        design();
    }

    support(name: string): string {
        design();
    }

    spelling(name: string): string {
        design();
    }

    product(id: uint32): string {
        design();
    }

    field(name: string, index: uint32): string {
        design();
    }

    member(id: uint32 | null, index: uint32): string {
        design();
    }

    admission(): string {
        design();
    }

    method(id: uint32): string {
        design();
    }

    enter(this: mut<Symbols>, row: Routine): void {
        design();
    }

    site(method: uint32, index: uint32 | null): string {
        design();
    }
}

export function typeName(type: Type): string {
    design();
}

export function localsByType(symbols: Symbols, lines: mut<string[]>, row: Routine, inputs: Set<uint32>): void {
    design();
}

export function cell(symbols: Symbols, lines: mut<string[]>, slot: uint32, type: string, initial: string): void {
    design();
}
