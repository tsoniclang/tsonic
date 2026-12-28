import { Warning } from "common:events/registry";
import { pid } from "common:process/current";
import { writeStandard } from "common:process/terminal";
import { setImmediate } from "../timers";
import { eventOwner } from "./registry";

function write(text: string): void { writeStandard(2, text); }

export function queueWarning(message: string, name: string, code: string | null, detail: string | null): void {
    const owner = eventOwner();
    if (!owner.enqueue(new Warning(message, name, code, detail))) return;
    try {
        const active = copy(owner);
        setImmediate(move((): void => { active.flush(pid(), write); }));
    } catch (error) {
        owner.unschedule();
        throw move(error);
    }
}

export function emitWarning(message: string, name: string): void {
    queueWarning(message, name, null, null);
}
