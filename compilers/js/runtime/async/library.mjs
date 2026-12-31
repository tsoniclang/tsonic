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
export function keepRelease(made, value, captured) {
    if (value.release !== void 0) {
        made.release = owner => value.release(captured ?? owner);
    }
    return made;
}

// Only an installed subscription has an owning close action.
export const closeWait = Symbol("closeWait");

// Only retained calls get a holder. Its frame observes readiness, never the
// value. The same owner travels through moves, including moves of records.
class RetainedTask {
    constructor(promise, owner) {
        this.promise = promise;
        this.owner = owner;
    }
}

export function retainTask(task, release, admit, owner) {
    if (task instanceof RetainedTask) {
        return task;
    }
    const held = new RetainedTask(task, owner);
    let ready = false;
    let wake;
    function settled() {
        ready = true;
        if (held.stop !== undefined) {
            wake();
        }
    }
    function end() {
        const action = held.stop;
        const signal = wake;
        held.stop = undefined;
        wake = undefined;
        try {
            signal?.release?.(owner);
        } finally {
            action?.release?.(owner);
        }
    }
    try {
        const rights = admit(() => ready, end, false, owner);
        held.stop = rights.stop;
        wake = rights.wake;
    } catch (failure) {
        try {
            abandon(task, release, owner);
        } catch (cleanup) {
            failure = cleanup;
        }
        held.promise = observed(Promise.reject(failure));
        return held;
    }
    task.then(settled, settled);
    return held;
}

// Disarm before stop, as stop can synchronously retire the observer.
// A native await must see the original promise, without another turn.
export function takeTask(task) {
    if (!(task instanceof RetainedTask)) {
        return task;
    }
    const action = task.stop;
    if (action !== undefined) {
        task.stop = undefined;
        try {
            action(task.owner);
        } finally {
            action.release?.(task.owner);
        }
    }
    return task.promise;
}

// One observer transfers the result to the next poll. The package owns
// admission and retirement. It never runs poll or end inside admit.
export function background(input, release, admit, owner, transferStop = false) {
    const task = takeTask(input);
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
            throw value;
        }
        if (release !== null) {
            release(value, owner);
        }
    }

    function publish(error, value) {
        pending = false;
        if (retired && error) {
            return;
        }
        failed = error;
        outcome = value;
        ready = true;
        if (!retired) {
            rights.wake();
            return;
        }
        // The retired ticket has no receiver. A late value still has an end.
        try {
            consume();
        } catch (failure) {
            // Offer a failed end through the ordinary package delivery.
            try {
                background(Promise.reject(failure), null, admit, owner);
            } catch {
                // An executor that has closed cannot accept another delivery.
            }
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
                if (!transferStop) {
                    held?.stop.release?.(owner);
                }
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
    if (transferStop) {
        return rights.stop;
    }
}

function ignore() {}

// Observe an early rejection without changing what an eventual await receives.
export function observed(task) {
    if (!(task instanceof RetainedTask)) {
        task.catch(ignore);
    }
    return task;
}

// There is no receiver left for a late result or a failure of its cleanup.
export function abandon(input, release, owner) {
    const task = takeTask(input);
    try {
        task[closeWait]?.();
    } finally {
        if (release === null) {
            task.catch(ignore);
        } else {
            task.then(value => release(value, owner), ignore).catch(ignore);
        }
    }
}

// A producer can cross a module boundary before its first request.
export const closeInputs = Symbol.for("tsonic.closeInputs");

export function returnIterator(sequence, wait = false) {
    const close = wait ? undefined : sequence[closeInputs];
    if (close) {
        return close.call(sequence);
    }
    const finish = sequence.return;
    if (finish === undefined || finish === null) {
        return;
    }
    const result = finish.call(sequence);
    if (wait) {
        // Only absence skips the await, even if the method itself returned undefined.
        return result === undefined ? Promise.resolve() : result;
    }
}
