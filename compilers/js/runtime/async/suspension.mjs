import { createHook } from "node:async_hooks";
import { MessageChannel } from "node:worker_threads";
import { closeWait, uncaught } from "./library.mjs";

// Node already accounts for every referenced handle. Only an otherwise
// idle loop needs our claim. Give it back on the next host callback.
const pending = new Set();
let channel;
const turn = createHook({ before: leaveIdle });

function leaveIdle() {
    turn.disable();
    channel?.port1.unref();
}

function idle() {
    let live = false;
    const batch = [...pending];
    for (const wait of batch) {
        if (!pending.has(wait) || wait.signalled) {
            continue;
        }
        try {
            if (wait.referenced === undefined || wait.referenced()) {
                if (pending.has(wait) && !wait.signalled) {
                    live = true;
                }
            }
        } catch (error) {
            wait.resume(error);
        }
    }
    // A signal already scheduled delivery. A new registration needs
    // its own decision after the current stack has returned.
    if (batch.length !== pending.size || batch.some(wait => !pending.has(wait))) {
        if (pending.size) {
            setImmediate(() => {});
        }
        return;
    }
    if (batch.some(wait => wait.signalled)) {
        return;
    }
    if (live) {
        if (!channel) {
            channel = new MessageChannel();
            channel.port1.start();
        }
        channel.port1.ref();
        turn.enable();
        return;
    }
    for (const wait of batch) {
        try {
            wait.close();
        } catch (error) {
            uncaught(error);
        }
    }
}

function end(detach, referenced, call) {
    try {
        if (call) {
            detach();
        }
    } finally {
        try {
            detach.release?.();
        } finally {
            referenced?.release?.();
        }
    }
}

// A producer may retain its callback indefinitely. Break its only
// link to the promise on first use, failed entry or retirement.
function notifier(signal) {
    return {
        resume(error) {
            const notify = signal;
            signal = undefined;
            notify?.(error);
        },
        retire() {
            signal = undefined;
        },
    };
}

export function suspend(register, detach, referenced) {
    const { promise, resolve, reject } = Promise.withResolvers();
    let active = true,
        outcome;
    const signal = notifier(resume);
    const wait = { referenced, resume: signal.resume, close, signalled: false };

    function finish() {
        active = false;
        signal.retire();
        pending.delete(wait);
        if (!pending.size) {
            process.off("beforeExit", idle);
            leaveIdle();
        }
        const callback = detach;
        const question = wait.referenced;
        detach = wait.referenced = undefined;
        delete promise[closeWait];
        end(callback, question, true);
    }

    function close() {
        if (!active) {
            return;
        }
        outcome = undefined;
        finish();
    }

    function deliver() {
        if (!active) {
            return;
        }
        try {
            finish();
            if (outcome === null) {
                resolve();
            } else {
                reject(outcome);
            }
        } catch (error) {
            reject(error);
        } finally {
            outcome = undefined;
        }
    }

    function resume(error) {
        if (!active || wait.signalled) {
            return;
        }
        wait.signalled = true;
        outcome = error;
        queueMicrotask(deliver);
    }

    try {
        register(signal.resume);
    } catch (error) {
        active = false;
        signal.retire();
        outcome = undefined;
        try {
            try {
                end(detach, referenced, false);
            } finally {
                register.release?.();
            }
        } finally {
            throw error;
        }
    }
    promise[closeWait] = close;
    if (!pending.size) {
        process.on("beforeExit", idle);
    }
    pending.add(wait);
    try {
        register.release?.();
    } catch (error) {
        close();
        throw error;
    }
    return promise;
}
