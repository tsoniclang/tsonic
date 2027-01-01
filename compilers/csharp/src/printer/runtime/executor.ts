import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";

// Part 5a. Dispatch can adapt a supplier with fewer hidden inputs.
export class ExecutorInputs {
    caller: string;
    // The body that is printed has an executor.
    demanded: boolean;
    readonly endNames: Map<uint32, string>;
    readonly releases: Set<uint32>;
    readonly methods: Set<uint32>;
    readonly adapters: Set<uint32>;
    private readonly values: Set<uint32>;
    private readonly requirements: Set<string>;

    constructor(tree: Tree) {
        this.caller = "executor";
        this.demanded = false;
        let names = new Map<uint32, string>();
        for (const action of tree.unwind) {
            names.set(action.method, action.authored);
        }
        let releases = new Set<uint32>();
        for (const row of tree.policies) {
            names.set(row.method, row.authored);
            if (!row.executor.isEmpty()) {
                releases.insert(row.method);
            }
        }
        this.endNames = move(names);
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
        return id !== null && this.releases.contains(id)
            ? `new CompilerServices.Release${this.endNames[id]}(${this.caller})`
            : "";
    }

    // The policy for the elements of a list or the result of a task.
    of(type: Type): string {
        if (type.elementEnd.isEmpty()) {
            return this.policy(type.policy);
        }
        return this.demanded ? this.policyFor(type.elementEnd) : "";
    }

    // The method that ends the value of a cell. The element is its type and its policy.
    ending(element: string): string {
        return this.demanded ? this.policyFor(element) + ".Release" : `global::Tsonic.Runtime.Transfer.End<${element}>`;
    }

    private policyFor(element: string): string {
        return `global::Tsonic.Runtime.Transfer.For<${element}>(${this.caller})`;
    }

    delegate(id: uint32): string {
        const value = this.policy(id);
        return value.isEmpty() ? `CompilerServices.Release${this.endNames[id]}.End` : value + ".Release";
    }

    callback(id: uint32): boolean {
        return this.values.contains(id) || this.requirements.contains(`${id}_0`);
    }

    callable(id: uint32): boolean {
        return this.values.contains(id);
    }
}

export function withCaller(caller: string, needed: boolean, args: string): string {
    if (!needed) {
        return args;
    }
    return args.isEmpty() ? caller : caller + ", " + args;
}
