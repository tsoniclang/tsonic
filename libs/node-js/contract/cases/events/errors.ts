import { contains } from "common:text";
import { Atomic } from "common:atomic";
import { Rc } from "common:rc";
import { EventEmitter } from "node:events";
import { stdout, onWarning } from "node:process";
import { setImmediate } from "node:timers/promises";

export async function main(): Task<void> {
    const count = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const seen = count.clone();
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

    if (emitter.listenerCount("error") !== 2) {
        throw new Error("error listener count");
    }
    const names = emitter.eventNames();
    if (names.len() !== 1 || names[0] !== "error") {
        throw new Error("event names");
    }

    const kept = emitter.on("kept", (value: string): void => {});
    emitter.removeAllListeners("error");
    if (emitter.listenerCount("error") !== 0) {
        throw new Error("error listeners not removed");
    }
    if (emitter.listenerCount("kept") !== 1) {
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
