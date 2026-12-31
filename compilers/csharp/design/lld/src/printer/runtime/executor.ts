import { design } from "../../../design.js";
import type { Tree } from "../../tree/tree.js";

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
}

export function withCaller(needed: boolean, args: string): string {
    design();
}

/** [lld] Fill the unused parameter of a worker dispatch widened by other suppliers. Launch owns any worker executor. */
export function workerCaller(needed: boolean): string {
    design();
}
