import type { Tree } from "../../tree/tree.js";
import type { Invoke } from "../../tree/expression.js";

// Part 5a. Dispatch can adapt a supplier with fewer hidden inputs.
export class ExecutorInputs {
    readonly methods: Set<uint32>;
    readonly adapters: Set<uint32>;
    private readonly values: Set<uint32>;
    private readonly requirements: Set<string>;

    constructor(tree: Tree) {
        let methods = new Set<uint32>();
        let adapters = new Set<uint32>();
        let values = new Set<uint32>();
        let requirements = new Set<string>();
        for (const row of tree.methods) {
            if (!row.executor.isEmpty) {
                methods.add(row.method);
            }
        }
        for (const row of tree.adapters) {
            if (!row.executor.isEmpty) {
                adapters.add(row.id);
            }
        }
        for (const row of tree.dispatches) {
            if (row.executor.isEmpty) {
                continue;
            }
            const slot = row.slot;
            if (slot === null) {
                values.add(row.id);
            } else {
                requirements.add(`${row.id}_${slot}`);
            }
        }
        this.methods = move(methods);
        this.adapters = move(adapters);
        this.values = move(values);
        this.requirements = move(requirements);
    }

    passes(value: Invoke): boolean {
        const slot = value.slot;
        if (slot !== null) {
            return this.requirements.has(`${value.method}_${slot}`);
        }
        if (value.native) {
            return this.adapters.has(value.method);
        }
        return value.direct ? this.methods.has(value.method) : this.values.has(value.method);
    }
}

export function withCaller(needed: boolean, args: string): string {
    if (!needed) {
        return args;
    }
    return args.isEmpty ? "__executor" : "__executor, " + args;
}
