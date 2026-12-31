import { Error, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { groupName } from "../../tree/work.js";
import { concat } from "../../platform/format.js";
import { lifetimeArguments } from "../names.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import type { Writer } from "../writer.js";

export function endCall(fails: boolean, executor: boolean): string {
    if (fails) {
        return executor
            ? "tsonic_runtime::TryReleaseWith::try_release_with("
            : "tsonic_runtime::TryRelease::try_release(";
    }
    return executor ? "tsonic_runtime::ReleaseWith::release_with(" : "tsonic_runtime::Release::release(";
}

export function endTail(out: mut<Writer>, executor: boolean): void {
    if (executor) {
        out.text(", ");
        out.executor();
    }
    out.text(")");
}

// The number of actions or arms up to which a release carries the hint.
export const smallRelease: uint32 = 8;

export class ReleaseForm implements ImplicitlyCopyable {
    readonly fails: boolean;
    readonly executor: string | null;
    readonly changes: boolean;
    readonly small: boolean;
    constructor(fails: boolean, executor: string | null, changes: boolean, small: boolean) {
        this.fails = fails;
        this.executor = executor;
        this.changes = changes;
        this.small = small;
    }
}

// The writer names the executor only if the body uses it, so every caller ends with out.endExecutor() behind that body.
export function releaseHeader(out: mut<Writer>, name: string, form: ReleaseForm): void {
    const executor = form.executor;
    out.line();
    out.text(form.fails ? "impl tsonic_runtime::TryRelease" : "impl tsonic_runtime::Release");
    if (executor !== null) {
        out.text("With<");
        out.text(executor);
        out.text(">");
    }
    out.text(" for ");
    out.text(name);
    out.text(form.small ? " { #[inline] fn " : " { fn ");
    out.text(form.fails ? "try_release" : "release");
    if (executor !== null) {
        out.text("_with");
    }
    out.text(form.changes ? "(mut self" : "(self");
    if (executor !== null) {
        out.text(", ");
        out.beginExecutor();
        out.text(": &");
        out.text(executor);
    }
    out.text(form.fails ? ") -> Result<(), tsonic_runtime::Failure> {" : ") {");
}

export function queueName(group: uint32 | null): string {
    if (group === null) {
        throw new Error("Missing recursive release group");
    }
    return groupName(group);
}

// What implements the step of a group. The rows of a tied group share one lifetime.
export class StepOwner implements ImplicitlyCopyable {
    readonly name: string;
    readonly lifetimes: uint32;
    readonly tied: boolean;
    constructor(name: string, lifetimes: uint32, tied: boolean) {
        this.name = name;
        this.lifetimes = lifetimes;
        this.tied = tied;
    }
}

// The body follows. Its caller ends with endStep, which knows whether the body used the work stack and the executor.
export function header(
    out: mut<Writer>,
    owner: StepOwner,
    fails: boolean,
    executor: string | null,
    group: uint32 | null,
): void {
    const queue = owner.tied ? concat(queueName(group), "<'a>") : queueName(group);
    const name = concat(owner.name, lifetimeArguments(owner.lifetimes, "'_"));
    releaseHeader(out, name, new ReleaseForm(fails, executor, false, false));
    out.text(executor === null ? " tsonic_runtime::release_steps(self" : " tsonic_runtime::release_steps_with(self");
    endTail(out, executor !== null);
    if (!fails) {
        out.text('.expect("infallible release")');
    }
    out.text(" } }");
    out.endExecutor();
    out.line();
    out.text(owner.tied ? "impl<'a> tsonic_runtime::Step<" : "impl tsonic_runtime::Step<");
    out.text(queue);
    if (executor !== null) {
        out.text(", &");
        out.text(executor);
    }
    out.text("> for ");
    out.text(owner.tied ? concat(owner.name, lifetimeArguments(owner.lifetimes, "'a")) : name);
    out.text(" { fn step(#[allow(unused_mut)] mut self, ");
    out.beginSteps();
    out.depth += 1;
    out.line();
}

export function endStep(out: mut<Writer>, tied: boolean, executor: string | null, group: uint32 | null): void {
    out.depth -= 1;
    out.line();
    out.text("} }");
    const queue = tied ? concat(queueName(group), "<'a>") : queueName(group);
    out.endSteps(concat(stepsType(queue, executor), " {"));
}

export function stepsType(queue: string, executor: string | null): string {
    const context = executor === null ? "" : concat(", &", executor);
    return concat(
        concat(": &mut tsonic_runtime::Steps<", queue),
        concat(context, ">) -> Result<(), tsonic_runtime::Failure>"),
    );
}

function carriesLifetime(tree: Tree, type: Type): boolean {
    const inner = type.inner;
    const second = type.second;
    return (
        type.lifetimes !== 0 ||
        type.name === "&" ||
        type.name === "&mut" ||
        (inner !== null && carriesLifetime(tree, tree.types.at(inner))) ||
        (second !== null && carriesLifetime(tree, tree.types.at(second)))
    );
}

// Whether a value on the work stack of the group holds a loan.
export function tied(tree: Tree, name: string): boolean {
    for (let i: uint32 = 0; i < tree.queues.work.count(); i += 1) {
        const row = tree.queues.work.row(i);
        if (row.queue.name === name && carriesLifetime(tree, row.type)) {
            return true;
        }
    }
    return false;
}

export function stepOwner(tree: Tree, name: string, lifetimes: uint32, group: uint32 | null): StepOwner {
    return new StepOwner(name, lifetimes, group !== null && tied(tree, groupName(group)));
}
