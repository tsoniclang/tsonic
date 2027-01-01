import { releaseMethod } from "../../tree/routine.js";
import { type owned, Error, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { groupName } from "../../tree/work.js";
import { concat } from "../../platform/format.js";
import type { TypeEnd, Enumeration } from "../../tree/item.js";
import type { Tree } from "../../tree/tree.js";
import type { Type } from "../../tree/type.js";
import type { Writer } from "../writer.js";

export function endCall(out: mut<Writer>, fails: boolean, executor: boolean): void {
    const member = releaseMethod(fails, executor);
    out.path(concat(member.trait, concat("::", member.method)));
    out.text("(");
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
    witness: string;
    binders: string;
    readonly fails: boolean;
    readonly executor: string | null;
    readonly changes: boolean;
    readonly small: boolean;
    constructor(fails: boolean, executor: owned<string | null>, changes: boolean, small: boolean) {
        this.fails = fails;
        this.executor = executor;
        this.changes = changes;
        this.witness = "";
        this.binders = "";
        this.small = small;
    }
}

// The writer names the executor only if the body uses it, so every caller ends with out.endExecutor() behind that body.
export function releaseHeader(out: mut<Writer>, name: string, form: ReleaseForm): void {
    releaseTrait(out, form);
    out.text(name);
    releaseSignature(out, form);
}

export function releaseTrait(out: mut<Writer>, form: ReleaseForm): void {
    const executor = form.executor;
    out.line();
    out.text("impl");
    out.text(form.binders);
    out.text(" ");
    out.path(releaseMethod(form.fails, executor !== null).trait);
    if (executor !== null) {
        out.text("<");
        out.text(executor);
        out.text(">");
    } else if (form.witness !== "") {
        out.text("<");
        out.text(form.witness);
        out.text(">");
    }
    out.text(" for ");
}

export function releaseSignature(out: mut<Writer>, form: ReleaseForm): void {
    const executor = form.executor;
    out.text(form.small ? " { #[inline] fn " : " { fn ");
    out.text(releaseMethod(form.fails, executor !== null).method);
    out.text(form.changes ? "(mut self" : "(self");
    if (executor !== null) {
        out.text(", ");
        out.beginExecutor();
        out.text(": &");
        out.text(executor);
    }
    if (form.fails) {
        out.text(") -> Result<(), ");
        out.path("tsonic_runtime::Failure");
        out.text("> {");
    } else {
        out.text(") {");
    }
}

export function queueName(group: uint32 | null): string {
    if (group === null) {
        throw new Error("Missing recursive release group");
    }
    return concat("crate::tsonic_types::", groupName(group));
}

// What implements the step of a group. The rows of a tied group share one lifetime.
export class StepOwner implements ImplicitlyCopyable {
    declaration: TypeEnd | Enumeration | null;
    readonly name: string;
    readonly lifetimes: uint32;
    readonly tied: boolean;
    readonly changes: boolean;
    constructor(name: owned<string>, lifetimes: uint32, tied: boolean, changes: boolean) {
        this.declaration = null;
        this.name = name;
        this.lifetimes = lifetimes;
        this.tied = tied;
        this.changes = changes;
    }
}

export function stepTrait(
    out: mut<Writer>,
    queue: string,
    form: ReleaseForm,
    binders: string,
    stepOnly: boolean,
): void {
    const executor = form.executor;
    if (!stepOnly) {
        out.text(" ");
        out.path(executor === null ? "tsonic_runtime::release_steps" : "tsonic_runtime::release_steps_with");
        out.text("(self");
        endTail(out, executor !== null);
        if (!form.fails) {
            out.text('.expect("infallible release")');
        }
        out.text(" } }");
        out.endExecutor();
    }
    out.line();
    out.text("impl");
    out.text(binders);
    out.text(" ");
    out.path("tsonic_runtime::Step");
    out.text("<");
    out.path(queue);
    if (executor !== null) {
        out.text(", &");
        out.text(executor);
    }
    out.text("> for ");
}

export function stepSignature(out: mut<Writer>, queue: string, executor: string | null, changes: boolean): void {
    out.text(changes ? " { fn step(mut self, " : " { fn step(self, ");
    out.beginSteps(queue, executor);
    out.depth += 1;
    out.line();
}

export function endStep(out: mut<Writer>): void {
    out.depth -= 1;
    out.line();
    out.text("} }");
    out.endSteps();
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

/** All Step implementations use the lifetime of the same work queue, including callable values. */
export function stepOwner(
    tree: Tree,
    name: string,
    lifetimes: uint32,
    group: uint32 | null,
    changes: boolean,
): StepOwner {
    return new StepOwner(name, lifetimes, group !== null && tied(tree, groupName(group)), changes);
}
