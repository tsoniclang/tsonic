import { Failure } from "./fault.mjs";

// Texts and errors, where they come in from a library.
export function textFrom(value) {
    if (!value.isWellFormed()) {
        throw new Failure("A text of a library contains half of a surrogate pair");
    }
    return value;
}

// Snapshot the provider's message once, at delivery.
export function errorFrom(value, place = "") {
    let code = null;
    try {
        if (value instanceof Failure) {
            return value;
        }
        const supplied = value?.code;
        if (typeof supplied === "string") {
            code = supplied.toWellFormed();
        } else if (Number.isInteger(supplied) && (supplied | 0) === supplied) {
            code = supplied;
        }
    } catch {
        // A thrown object can refuse property access.
    }
    let text = "An error of a library without a text";
    try {
        text = String(value instanceof Error ? value.message : value).toWellFormed();
    } catch {
        // The library failed while providing the text.
    }
    return new Failure(text, place, { cause: value }, code);
}

// The function `made` stands for `value`, and with it for what `value` owns.
export function keepRelease(made, value) {
    if (value.release !== void 0) {
        made.release = owner => value.release(owner);
    }
    return made;
}

// Throw outside the promise chain. A thread listener can handle the failure.
export function uncaught(reason) {
    const error = errorFrom(reason);
    queueMicrotask(() => {
        throw error;
    });
}

// Only an installed subscription has an owning close action.
export const closeWait = Symbol("closeWait");

// One observer transfers the result to the next poll. The package owns
// admission and retirement. It never runs poll or end inside admit.
export function background(task, release, admit, owner, report) {
    let rights;
    let retired = false;
    let ready = false;
    let pending = true;
    let failed = false;
    let outcome;

    function consume() {
        const value = outcome;
        outcome = undefined;
        ready = false;
        if (failed) {
            report(value, owner);
        } else if (release !== null) {
            try {
                release(value, owner);
            } catch (error) {
                report(error, owner);
            }
        }
    }

    function publish(error, value) {
        pending = false;
        failed = error;
        outcome = value;
        ready = true;
        if (retired) {
            consume();
        } else {
            rights.wake();
        }
    }

    function poll() {
        if (!ready) {
            return false;
        }
        consume();
        return true;
    }

    function end() {
        if (retired) {
            return;
        }
        retired = true;
        const held = rights;
        rights = undefined;
        try {
            if (ready) {
                consume();
            } else if (pending) {
                task[closeWait]?.();
            }
        } finally {
            try {
                held?.wake.release?.(owner);
            } finally {
                held?.stop.release?.(owner);
            }
        }
    }

    task.then(
        value => publish(false, value),
        error => publish(true, error),
    );
    try {
        rights = admit(poll, end, false, owner);
    } catch (error) {
        end();
        throw error;
    }
}

export function microtask(callback, owner) {
    try {
        queueMicrotask(() => {
            try {
                callback(owner);
            } finally {
                callback.release?.(owner);
            }
        });
    } catch (error) {
        callback.release?.(owner);
        throw error;
    }
}

function ignore() {}

// Observe an early rejection without changing what an eventual await receives.
export function observed(task) {
    task.catch(ignore);
    return task;
}

// There is no receiver left for a late result or a failure of its cleanup.
export function abandon(task, release) {
    task[closeWait]?.();
    if (release === null) {
        task.catch(ignore);
    } else {
        task.then(release, ignore).catch(ignore);
    }
}

// A producer can cross a module boundary before its first request.
export const closeInputs = Symbol.for("tsonic.closeInputs");

export function returnIterator(sequence, wait = false) {
    const close = wait ? undefined : sequence[closeInputs];
    if (close) {
        return close.call(sequence);
    }
    const result = sequence.return?.();
    if (wait) {
        return result;
    }
    if (result !== undefined) {
        Promise.resolve(result).catch(ignore);
    }
}
