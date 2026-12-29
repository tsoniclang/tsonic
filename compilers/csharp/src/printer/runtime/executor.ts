import type { Tree } from "../../tree/tree.js";
import type { Invoke } from "../../tree/expression.js";

// Part 5a. Dispatch can adapt a supplier with fewer hidden inputs.
export class ExecutorInputs {
    readonly releases: Set<uint32>;
    readonly methods: Set<uint32>;
    readonly adapters: Set<uint32>;
    private readonly values: Set<uint32>;
    private readonly requirements: Set<string>;

    constructor(tree: Tree) {
        let releases = new Set<uint32>();
        for (const row of tree.policies) {
            if (!row.executor.isEmpty()) {
                releases.insert(row.method);
            }
        }
        this.releases = move(releases);
        let methods = new Set<uint32>();
        let adapters = new Set<uint32>();
        let values = new Set<uint32>();
        let requirements = new Set<string>();
        for (const row of tree.methods) {
            if (!row.executor.isEmpty()) {
                methods.insert(row.method);
            }
        }
        for (const row of tree.adapters) {
            if (!row.executor.isEmpty()) {
                adapters.insert(row.id);
            }
        }
        for (const row of tree.dispatches) {
            if (row.executor.isEmpty()) {
                continue;
            }
            const slot = row.slot;
            if (slot === null) {
                values.insert(row.id);
            } else {
                requirements.insert(`${row.id}_${slot}`);
            }
        }
        this.methods = move(methods);
        this.adapters = move(adapters);
        this.values = move(values);
        this.requirements = move(requirements);
    }

    policy(id: uint32 | null): string {
        return id !== null && this.releases.contains(id) ? `new M0.R${id}(__executor)` : "";
    }

    delegate(id: uint32): string {
        const value = this.policy(id);
        return value.isEmpty() ? `M0.R${id}.End` : value + ".Release";
    }

    callback(id: uint32): boolean {
        return this.values.contains(id) || this.requirements.contains(`${id}_0`);
    }

    callable(id: uint32): boolean {
        return this.values.contains(id);
    }

    passes(value: Invoke): boolean {
        const slot = value.slot;
        if (slot !== null) {
            return this.requirements.contains(`${value.method}_${slot}`);
        }
        if (value.native) {
            return this.adapters.contains(value.method);
        }
        return value.direct ? this.methods.contains(value.method) : this.values.contains(value.method);
    }
}

export function withCaller(needed: boolean, args: string): string {
    if (!needed) {
        return args;
    }
    return args.isEmpty() ? "__executor" : "__executor, " + args;
}
