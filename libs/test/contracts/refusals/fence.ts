import { fence, Relaxed } from "common:threads";

export function main(): void {
    try { fence(Relaxed); }
    catch (error) {
        if (error.message !== "A fence requires Acquire, Release, AcqRel or SeqCst") throw move(error);
        return;
    }
    throw new Error("accepted a relaxed fence");
}
