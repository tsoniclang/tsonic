import { design } from "../../../design.js";
import type { Tree } from "../../tree/tree.js";
import type { Invoke } from "../../tree/expression.js";

export class ExecutorInputs {
    readonly releases: Set<uint32>;
    readonly methods: Set<uint32>;
    readonly adapters: Set<uint32>;

    constructor(tree: Tree) {
        design();
    }

    policy(id: uint32 | null): string {
        design();
    }

    delegate(id: uint32): string {
        design();
    }

    callback(id: uint32): boolean {
        design();
    }

    callable(id: uint32): boolean {
        design();
    }

    passes(value: Invoke): boolean {
        design();
    }
}

export function withCaller(needed: boolean, args: string): string {
    design();
}
