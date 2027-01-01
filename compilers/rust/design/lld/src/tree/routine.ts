/** [lld]
 * Predicates belong to the function even when their subjects are applications of receiver parameters.
 * Owns: One selected native routine with its calling convention.
 * Keep the owner and routine parameters apart.
 * Keep closed owner arguments and an implementation identity separate from open binders.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import { type owned, type ImplicitlyCopyable, type uint32 } from "@platform/core";
import type { Mark } from "./attribute.js";
import type { Block } from "./block.js";
import type { Run } from "./run.js";
import type { Parameter, Type } from "./type.js";

export class Convention implements ImplicitlyCopyable {
    readonly waits: boolean;
    readonly yields: boolean;
    readonly callsSelf: boolean;
    readonly acknowledged: boolean;

    constructor(waits: boolean, yields: boolean, callsSelf: boolean, acknowledged: boolean) {
        design();
    }
}

export class Effects implements ImplicitlyCopyable {
    readonly callsSelf: boolean;
    readonly acknowledged: boolean;
    readonly fails: boolean;
    readonly inline: boolean;
    readonly waits: boolean;
    readonly yields: boolean;
    readonly attributes: Run<Mark> | null;

    constructor(fails: boolean, convention: Convention, attributes: Run<Mark> | null, inline: boolean) {
        design();
    }
}

export class ConsumingMethod implements ImplicitlyCopyable {
    readonly trait: string;
    readonly method: string;
    constructor(trait: owned<string>, method: owned<string>) {
        this.trait = trait;
        this.method = method;
    }
}

// The Rust prelude conversions apply to every sized receiver.
export const intoMethod = new ConsumingMethod("core::convert::Into", "into");
export const tryIntoMethod = new ConsumingMethod("core::convert::TryInto", "try_into");
const release = new ConsumingMethod("tsonic_runtime::Release", "release");
const tryRelease = new ConsumingMethod("tsonic_runtime::TryRelease", "try_release");
const releaseWith = new ConsumingMethod("tsonic_runtime::ReleaseWith", "release_with");
const tryReleaseWith = new ConsumingMethod("tsonic_runtime::TryReleaseWith", "try_release_with");

export function releaseMethod(fails: boolean, executor: boolean): ConsumingMethod {
    design();
}

export class RoutineName implements ImplicitlyCopyable {
    readonly module: string;
    readonly worker: string;
    readonly owner: string | null;
    readonly name: string;

    readonly method: boolean;

    constructor(
        module: owned<string>,
        worker: owned<string>,
        owner: owned<string | null>,
        name: owned<string>,
        method: boolean,
    ) {
        design();
    }

    scope(): string {
        design();
    }
}

export class Routine implements ImplicitlyCopyable {
    parameters: Run<Type> | null;
    ownerParameters: Run<Type> | null;
    predicates: Run<Type> | null;
    ownerActuals: Run<Type> | null;
    application: uint32 | null;
    /** [lld] The outer part of a task using borrowed caller inputs, with a separate continuation in body. */
    prefix: Block | null;
    /** [lld] Return the already completed delivery when the prefix leaves early. */
    /** [lld] Lines attached to the declaration before Rust attributes and after its closing body. */
    leading: Run<string> | null;
    trailing: Run<string> | null;
    prefixExits: boolean;
    /** [lld] The body never waits and borrows an input, so it runs at the call and the task holds only the delivery. Set by
     * sealRoutine and read by the printer of routines. */
    ready: boolean;
    scoped: boolean;
    /** [lld] The body of a scope: its captured loans outlive the region of the group that it receives. Set by sealRoutine and read by the printer of routines. */
    outlives: boolean;
    /** [lld] The last native input is the supplied executor. A task takes ownership and a synchronous routine borrows. */
    hasExecutor: boolean;
    /** [lld] How many lifetimes the owner of the implementation has. */
    ownerLifetimes: uint32;
    /** [lld] Their names in Tree.lifetimes, if the result comes out of the content of the receiver. The implementation declares them
     * then, and the function does not. */
    ownerNames: uint32 | null;
    readonly item: RoutineName;
    readonly inputs: Run<Parameter>;
    readonly result: Type;
    readonly body: Block;
    readonly effects: Effects;

    constructor(name: string | RoutineName, inputs: Run<Parameter>, result: Type, body: Block, effects: Effects) {
        design();
    }
}
