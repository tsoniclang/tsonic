import { Atomic } from "lang:threads";
import { EventEmitter, eventNames, listenerCount } from "node:events";
import { stdout, onWarning } from "node:process";
import { setImmediate } from "node:timers/promises";

export async function main(): Task<void> {
    const count = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    const seen = copy(count);
    const token = onWarning(move((error: Error, kind: string, code: string | null, detail: string | null): void => {
        if (kind !== "MaxListenersExceededWarning" || !error.message.contains("error")) {
            throw new Error("wrong warning");
        }
        seen.value.store(seen.value.load() + 1);
    }));

    const emitter = new EventEmitter<string>();
    emitter.setMaxListeners(1);

    const first = emitter.onError((error: Error): void => {});
    const second = emitter.onError((error: Error): void => {});
    await setImmediate();
    if (count.value.load() !== 1) {
        throw new Error("warning count");
    }

    if (listenerCount(emitter, "error") !== 2) {
        throw new Error("error listener count");
    }
    const names = eventNames(emitter);
    if (names.count !== 1 || names[0] !== "error") {
        throw new Error("event names");
    }

    const kept = emitter.on("kept", (value: string): void => {});
    emitter.removeAllListeners("error");
    if (listenerCount(emitter, "error") !== 0) {
        throw new Error("error listeners not removed");
    }
    if (listenerCount(emitter, "kept") !== 1) {
        throw new Error("kept listener removed");
    }

    const expected = "original error message";
    let message: string = "";
    try {
        emitter.emitError(new Error(expected));
    } catch (error) {
        message = error.message;
    }
    if (message !== expected) {
        throw new Error("emitError message mismatch");
    }

    first.close();
    second.close();
    kept.close();
    token.close();

    stdout().write("error-events ok\n");
}
