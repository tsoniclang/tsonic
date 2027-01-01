import { type owned, is, type ImplicitlyCopyable, type uint32 } from "@platform/core";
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
        this.acknowledged = acknowledged;
        this.callsSelf = callsSelf;
        this.waits = waits;
        this.yields = yields;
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
        this.callsSelf = convention.callsSelf;
        this.acknowledged = convention.acknowledged;
        const waits = convention.waits;
        const yields = convention.yields;
        this.inline = inline;
        this.attributes = attributes;
        this.yields = yields;
        this.fails = !yields && (fails || waits);
        this.waits = waits;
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
    if (executor) {
        return fails ? tryReleaseWith : releaseWith;
    }
    return fails ? tryRelease : release;
}

// The callable can belong to a type. Workers remain in the source module.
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
        this.module = module;
        this.worker = worker;
        this.method = method;
        this.owner = owner;
        this.name = name;
    }

    scope(): string {
        const owner = this.owner;
        return owner === null ? this.module : owner;
    }
}

export class Routine implements ImplicitlyCopyable {
    parameters: Run<Type> | null;
    ownerParameters: Run<Type> | null;
    predicates: Run<Type> | null;
    ownerActuals: Run<Type> | null;
    application: uint32 | null;
    prefix: Block | null;
    leading: Run<string> | null;
    trailing: Run<string> | null;
    prefixExits: boolean;
    // The body never waits and borrows inputs of its caller, so it runs at the call and the task holds only its result.
    ready: boolean;
    scoped: boolean;
    // The body of a scope: its captured loans outlive the region of the group that it receives.
    outlives: boolean;
    hasExecutor: boolean;

    ownerLifetimes: uint32;
    // Their names in Tree.lifetimes, if the implementation declares them.
    ownerNames: uint32 | null;
    readonly item: RoutineName;
    readonly inputs: Run<Parameter>;
    readonly result: Type;
    readonly body: Block;
    readonly effects: Effects;

    constructor(name: string | RoutineName, inputs: Run<Parameter>, result: Type, body: Block, effects: Effects) {
        this.parameters = null;
        this.predicates = null;
        this.ownerParameters = null;
        this.ownerActuals = null;
        this.application = null;
        this.scoped = false;
        this.outlives = false;
        this.prefix = null;
        this.leading = null;
        this.trailing = null;
        this.prefixExits = false;
        this.ready = false;
        this.hasExecutor = false;
        this.ownerLifetimes = 0;
        this.ownerNames = null;
        this.item = is<string>(name) ? new RoutineName("", name, null, name, false) : name;
        this.inputs = inputs;
        this.result = result;
        this.body = body;
        this.effects = effects;
    }
}
