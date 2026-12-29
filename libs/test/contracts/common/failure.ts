import {
    AlreadyExists,
    CrossesDevices,
    FailureReport,
    HostFailure,
    NotDirectory,
    NotFound,
    Other,
    PermissionDenied,
    failureText,
    makeReport,
} from "./failure";

function read(report: FailureReport): HostFailure {
    if (report.detail === null) {
        throw new Error("missing detail");
    }
    return report.detail;
}

function verifyCode(detail: HostFailure, expected: int32): void {
    const code = detail.nativeCode;
    if (!is<int32>(code) || code !== expected) {
        throw new Error("numeric code");
    }
}

function sameText(): void {
    let a = makeReport("same", "open", new HostFailure(new NotFound(), 0));
    const b = makeReport("same", "open", new HostFailure(new NotDirectory(), "ENOTDIR"));
    const c = makeReport("same", "open", new HostFailure(new PermissionDenied(), 13));
    const d = makeReport("same", "open", new HostFailure(new AlreadyExists(), 17));
    if (a.offered || b.offered || c.offered || d.offered) {
        throw new Error("initial offer");
    }
    const first = read(a);
    a.offered = true;
    if (!is<NotFound>(first.kind) || !is<NotFound>(read(a).kind)) {
        throw new Error("repeat");
    }
    verifyCode(first, 0);
    verifyCode(read(a), 0);
    if (!is<NotDirectory>(read(b).kind) || !is<PermissionDenied>(read(c).kind)) {
        throw new Error("classification");
    }
    if (!is<AlreadyExists>(read(d).kind)) {
        throw new Error("exists");
    }
    if (failureText(read(b)) !== "Not a directory (ENOTDIR)") {
        throw new Error("symbolic code");
    }
    if (!a.offered || b.offered || a.text !== b.text || a.place !== b.place) {
        throw new Error("independence");
    }
}

function checks(): boolean {
    sameText();
    let pending = makeReport("same", "open", null);
    if (pending.detail !== null) {
        throw new Error("plain");
    }
    pending.offered = true;
    pending = makeReport("same", "close", new HostFailure(new Other(), null));
    const unknown = read(pending);
    if (pending.offered || pending.place !== "close") {
        throw new Error("replaced report");
    }
    if (!is<Other>(unknown.kind) || unknown.nativeCode !== null) {
        throw new Error("other");
    }
    if (failureText(unknown) !== "Host operation failed") {
        throw new Error("absent");
    }
    if (failureText(new HostFailure(new Other(), "")) !== "Host operation failed ()") {
        throw new Error("empty");
    }
    const signed = new HostFailure(new CrossesDevices(), -18);
    verifyCode(signed, -18);
    if (failureText(signed) !== "Cross-device link (-18)") {
        throw new Error("signed");
    }
    if (failureText(new HostFailure(new Other(), 0)) !== "Host operation failed (0)") {
        throw new Error("zero");
    }
    return true;
}

const checked = comptime(checks());

export function main(): void {
    if (!checked || !checks()) {
        throw new Error("failure reports");
    }
}
