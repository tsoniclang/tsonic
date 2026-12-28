import { Warning } from "common:events/registry";
import { processNumber } from "platform:process";
import { writeDescriptor } from "platform:process/native";
import { nativeSetImmediate } from "platform:timers";
import { eventOwner } from "./registry";

function write(text: string): void {
    writeDescriptor(2, text);
}

export function queueWarning(message: string, name: string, code: string | null, detail: string | null): void {
    const owner = eventOwner();
    if (!owner.enqueue(new Warning(message, name, code, detail))) return;
    nativeSetImmediate(move((): void => { owner.flush(processNumber(), write); }));
}

export function emitWarning(message: string, name: string): void {
    queueWarning(message, name, null, null);
}
