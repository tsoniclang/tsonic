import { HostFailure, hostFailure, stack } from "common:host-failure";
import { message, NotFound } from "common:failure";

export function main(): void {
    const detail = new HostFailure(new NotFound(), "ENOENT");
    if (!is<NotFound>(detail.kind) || detail.nativeCode !== "ENOENT") throw new Error("Host detail");
    const trace = stack();
    try { throw new Error("local"); }
    catch (e) {
        if (hostFailure(e) !== null || e.message() !== "local") throw new Error("Invented host detail");
    }
}
