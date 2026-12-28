import { hostFailure, stack } from "common:host-failure";
import { message } from "common:failure";

export function main(): void {
    const trace = stack();
    try { throw new Error("local"); }
    catch (e) {
        if (hostFailure(e) !== null || e.message() !== "local") throw new Error("Invented host detail");
    }
}
