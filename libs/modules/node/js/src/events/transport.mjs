import { finished } from "stream/promises";
import { keep, reportError } from "./kept.mjs";

export function coded(error) {
    if (error !== null && typeof error === "object") {
        const code = error.code;
        const message = typeof error.message === "string" ? error.message : "";
        if (typeof code === "string" && code.length > 0) {
            if (message.startsWith(code + ":")) {
                return error;
            }
            return new Error(code + ": " + message);
        }
        if (typeof error.message === "string") {
            return new Error(message);
        }
    }
    return new Error(String(error));
}

export function premature() {
    return new Error("ERR_STREAM_PREMATURE_CLOSE: Premature close");
}

export function writeFailure(socket, error) {
    if (socket.errored) {
        return coded(socket.errored);
    }
    if (error !== null && typeof error === "object" && error.code === "ERR_STREAM_DESTROYED") {
        return premature();
    }
    return coded(error);
}

const completion = Symbol("completion");

export function trackCompletion(stream, outgoing = false, abort = null) {
    const result = finished(stream, outgoing ? { cleanup: true, readable: false } : { cleanup: true });
    stream[completion] = result.then(
        () => null,
        error => (abort && stream.aborted ? abort() : coded(error)),
    );
}

export async function waitCompletion(stream, outgoing = false) {
    if (!stream[completion]) {
        trackCompletion(stream, outgoing);
    }
    const failure = await stream[completion];
    if (failure) {
        throw failure;
    }
}

const registrations = Symbol("registrations");

export class ListenerGroup {
    owners = 1;
    active = 0;
    listeners;
    errors = new Set();

    end() {
        if (--this.owners !== 0) {
            return;
        }
        if (this.listeners) {
            for (const detach of this.listeners) {
                detach();
            }
            this.listeners.clear();
        }
        this.finish();
    }

    finish() {
        if (this.owners || this.active) {
            return;
        }
        for (const detach of this.errors) {
            detach();
        }
    }
}

function listenerGroup(target) {
    const group = (target[registrations] ??= new ListenerGroup());
    if (!group.listeners) {
        group.listeners = new Set();
        group.owners = 0;
    }
    return group;
}

export function holdListeners(target) {
    const group = listenerGroup(target);
    group.owners++;
    return group;
}

export function onLastRelease(target, action) {
    listenerGroup(target).listeners.add(action);
}

function errorGroup(target) {
    if (target[registrations]) {
        return target[registrations];
    }
    const group = new ListenerGroup();
    target[registrations] = group;
    target.once("close", () => group.end());
    return group;
}

export function subscribeFailure(target, listener) {
    const group = errorGroup(target);
    const remove = subscribe(
        target,
        "error",
        listener,
        (call, error) => {
            // A synchronous listener failure is distinct from the observed task.
            try {
                call(coded(error));
            } catch (failure) {
                reportError(failure);
            }
        },
        group.errors,
    );
    group.finish();
    return remove;
}

export function subscribe(target, event, listener, adapt, last = target[registrations]?.listeners ?? "close") {
    const grouped = typeof last !== "string";
    // A MessagePort also supports on(), which discards the transferred ports.
    const events =
        typeof target.on !== "function" || (event === "message" && typeof target.addEventListener === "function");
    const kept = keep(listener);
    function invoke(...args) {
        try {
            if (adapt) {
                return adapt(kept, ...args);
            }
            return kept.apply(this, args);
        } finally {
            if (event === last) {
                detach();
            }
        }
    }
    function detach() {
        if (kept.ended) {
            return;
        }
        if (events) {
            target.removeEventListener(event, invoke);
        } else {
            target.removeListener(event, invoke);
        }
        if (grouped) {
            last.delete(detach);
        } else if (event !== last) {
            target.removeListener(last, detach);
        }
        kept.end();
    }
    try {
        if (events) {
            target.addEventListener(event, invoke);
        } else {
            target.on(event, invoke);
        }
        if (grouped) {
            last.add(detach);
        } else if (event !== last) {
            target.once(last, detach);
        }
        return detach;
    } catch (error) {
        detach();
        throw error;
    }
}

// Each caller selects the outcome and names the listeners to detach.
export function finishOnce(resolve, reject, cleanup) {
    let settled = false;
    return error => {
        if (settled) {
            return;
        }
        settled = true;
        cleanup();
        if (error === undefined) {
            resolve();
        } else {
            reject(error);
        }
    };
}

export function observeSource(source, task, onFailure) {
    const group = errorGroup(source);
    group.active++;
    observe(task, onFailure, group);
}

export function observeTask(task, onFailure) {
    observe(task, onFailure);
}

function observe(task, onFailure, group) {
    // A failure observer has no further failure channel.
    const kept = keep(onFailure, () => {});
    function finish() {
        kept.end();
        if (group) {
            group.active--;
            group.finish();
        }
    }
    task.then(finish, error => {
        try {
            kept(coded(error));
        } catch {
        } finally {
            finish();
        }
    });
}
