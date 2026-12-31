import { HostFailure, hostFailure, stack, Other } from "common:host-failure";
import { NotFound } from "common:failure";

export function main(): void {
    const detail = new HostFailure(new NotFound(), "ENOENT");
    if (!is<NotFound>(detail.kind) || !is<string>(detail.nativeCode) || detail.nativeCode !== "ENOENT") {
        throw new Error("Host detail");
    }
    const unknown = new HostFailure(new Other(), 0);
    if (!is<Other>(unknown.kind) || !is<int32>(unknown.nativeCode) || unknown.nativeCode !== 0) {
        throw new Error("Unknown code");
    }
    const trace = stack();
    try {
        throw new Error("local");
    } catch (e) {
        if (hostFailure(e) !== null || e.message !== "local") {
            throw new Error("Invented host detail");
        }
    }
}
