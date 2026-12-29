import { timeoutWait } from "common:timers";
import { channel, pooled, receiveAsync } from "common:threads";
import { suspend } from "common:tasks";
import { setProgramStatus } from "common:process/status";

export { print } from "./console.js";

export function sleep(milliseconds: uint32): Task<void> {
    return timeoutWait(milliseconds, true);
}

export function twice(value: int32): Task<int32> {
    return pooled<int32>(move((): int32 => value * 2));
}

export function refused(): Task<int32> {
    return pooled<int32>(
        move((): int32 => {
            throw new Error("no such number");
        }),
    );
}

export async function closed(): Task<boolean> {
    const { sender, receiver } = channel<int32>(1);
    sender.close();
    const item = await receiveAsync<int32>(receiver);
    return item === null;
}

export function choose(code: int32): void {
    setProgramStatus(code);
}

export function never(): Task<void> {
    return suspend(
        move((resume: owned<(error: owned<Error | null>) => void>): void => {}),
        move((): void => {}),
    );
}

async function failedTimer(milliseconds: uint32): Task<void> {
    await sleep(milliseconds);
    throw new Error("timer failed");
}

export function fail(milliseconds: uint32): void {
    failedTimer(milliseconds);
}
