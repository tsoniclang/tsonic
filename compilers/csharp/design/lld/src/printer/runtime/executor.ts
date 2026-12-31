import { design } from "../../../design.js";
import type { Tree } from "../../tree/tree.js";

export class ExecutorInputs {
    /** [lld] Active implicit parameter. Use the same free name for calls, policies and admission. */
    caller: string;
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

export function withCaller(caller: string, needed: boolean, args: string): string {
    design();
}
