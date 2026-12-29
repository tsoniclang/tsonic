import { type mut } from "@platform/core";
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

export function releaseHeader(
    out: mut<Writer>,
    name: string,
    fails: boolean,
    executor: string | null,
    changes: boolean,
): void {
    out.line();
    out.text(fails ? "impl tsonic_runtime::TryRelease" : "impl tsonic_runtime::Release");
    if (executor !== null) {
        out.text("With<");
        out.text(executor);
        out.text(">");
    }
    out.text(" for ");
    out.text(name);
    out.text(fails ? " { fn try_release" : " { fn release");
    if (executor !== null) {
        out.text("_with");
    }
    out.text(changes ? "(mut self" : "(self");
    if (executor !== null) {
        out.text(", ts0_executor: &");
        out.text(executor);
    }
    out.text(fails ? ") -> Result<(), tsonic_runtime::Failure> {" : ") {");
}

export function header(out: mut<Writer>, name: string, fails: boolean, executor: string | null): void {
    releaseHeader(out, name, fails, executor, false);
    out.text(
        executor === null
            ? " tsonic_runtime::release_steps(self)"
            : " tsonic_runtime::release_steps_with(self, ts0_executor)",
    );
    if (!fails) {
        out.text('.expect("infallible release")');
    }
    out.text(" } }");
    out.line();
    out.text("unsafe impl tsonic_runtime::Step");
    if (executor !== null) {
        out.text("<&");
        out.text(executor);
        out.text(">");
    }
    out.text(" for ");
    out.text(name);
    out.text(" { unsafe fn step(at: *mut Self, steps: &mut tsonic_runtime::Steps");
    if (executor !== null) {
        out.text("<&");
        out.text(executor);
        out.text(">");
    }
    out.text(") -> Result<(), tsonic_runtime::Failure> {");
    out.depth += 1;
    out.line();
}
