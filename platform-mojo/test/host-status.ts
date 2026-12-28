import { serviceFailure } from "platform:host-status";
import { NotFound, Other, PermissionDenied, makeReport, type FailureReport } from "common:failure";

function check(report: FailureReport, code: int32 | null): void {
    const detail = report.detail;
    if (detail === null || report.place !== "at" || report.offered) throw new Error("delivery");
    const value = detail.nativeCode;
    if (is<string>(value)) throw new Error("unexpected string");
    if (code === null) {
        if (value !== null) throw new Error("unexpected code");
    } else if (value === null || value !== code) throw new Error("wrong code");
}

export function main(): void {
    const zero = serviceFailure(0x0000000100000000, "at");
    check(zero, 0);
    check(zero, 0);
    const first = zero.detail;
    if (first === null || !is<NotFound>(first.kind)) throw new Error("missing");
    const low = serviceFailure(0x0000000380000000, "at");
    check(low, -2147483648);
    const third = low.detail;
    if (third === null || !is<PermissionDenied>(third.kind)) throw new Error("permission");
    check(serviceFailure(0x0000000e7fffffff, "at"), 2147483647);
    check(serviceFailure(0x00000005ffffffff, "at"), -1);
    const unknown = serviceFailure(0x8000007f00000000, "at");
    check(unknown, null);
    const other = unknown.detail;
    if (other === null || !is<Other>(other.kind)) throw new Error("unknown");
    const plain = makeReport(unknown.text, "at", null);
    if (plain.detail !== null || plain.text !== unknown.text) throw new Error("plain");
}
