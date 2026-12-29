import { watch } from "fs";
import { watch as watchFiles } from "fs/promises";
import { errorMonitor } from "events";
import { keep, reportError } from "../events/kept.mjs";
import { coded, subscribe } from "../events/transport.mjs";

export function startWatchNative(path, persistent, recursive) {
    try {
        const watcher = watch(path, { persistent, recursive });
        const handle = { watcher, closed: false };
        watcher.once("close", () => {
            handle.closed = true;
            watcher.removeAllListeners("change");
            watcher.removeAllListeners("error");
        });
        watcher.once(errorMonitor, error => {
            queueMicrotask(() => closeWatchNative(handle));
            if (watcher.listenerCount("error") === 0) {
                throw coded(error);
            }
        });
        return handle;
    } catch (error) {
        throw coded(error);
    }
}

export function watchChanges(handle, listener) {
    if (handle.closed) {
        keep(listener).end();
        return () => {};
    }
    return subscribe(handle.watcher, "change", listener, (call, type, filename) => {
        if (!handle.closed) {
            call(type, filename ?? null);
        }
    });
}

export function watchErrors(handle, listener) {
    if (handle.closed) {
        keep(listener).end();
        return () => {};
    }
    return subscribe(handle.watcher, "error", listener, (call, error) => call(coded(error)));
}

export function closeWatchNative(handle) {
    if (handle.closed) {
        return;
    }
    handle.closed = true;
    handle.watcher.close();
}

export function watchIterableNative(path, persistent, recursive) {
    const controller = new AbortController();
    const events = watchFiles(path, { persistent, recursive, signal: controller.signal });
    return {
        async next() {
            if (controller.signal.aborted) {
                return null;
            }
            try {
                const result = await events.next();
                if (result.done) {
                    return null;
                }
                const { eventType, filename } = result.value;
                return { eventType, filename: filename ?? null };
            } catch (error) {
                if (controller.signal.aborted && error.name === "AbortError") {
                    return null;
                }
                throw coded(error);
            }
        },
        close() {
            if (controller.signal.aborted) {
                return;
            }
            controller.abort();
            events.return().catch(reportError);
        },
    };
}
