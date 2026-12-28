import { Failure } from "./fault.mjs";

// Texts, errors and values without a known type, where they come in from a library.
export function textFrom(value) {
    if (!value.isWellFormed()) throw new Failure("A text of a library contains half of a surrogate pair");
    return value;
}

// Snapshot the provider's message once, at delivery.
export function errorFrom(value, place = "") {
    let code = null;
    try {
        if (value instanceof Failure) return value;
        const supplied = value?.code;
        if (typeof supplied === "string") code = supplied.toWellFormed();
        else if (Number.isInteger(supplied) && (supplied | 0) === supplied) code = supplied;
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

// An `Unknown` that can be missing, in the form of a union with a tag. It can be empty itself, and that is `null`.
export function foundUnknown(value, tag) { return value === undefined ? null : { tag, value }; }
export function readText(value) { return typeof value === "string" && value.isWellFormed() ? value : null; }
export function readTruth(value) { return typeof value === "boolean" ? value : null; }

// A number that is exactly in a type with up to 32 bits.
export function readWhole(value, low, high) {
    const number = typeof value === "bigint" ? Number(value) : value;
    return Number.isInteger(number) && !Object.is(number, -0) && number >= low && number <= high ? number : null;
}

export function readWideWhole(value, low, high) {
    if (typeof value !== "bigint" && (!Number.isInteger(value) || Object.is(value, -0))) return null;
    const wide = BigInt(value);
    return wide >= low && wide <= high ? wide : null;
}

export function readFloat(value, round) {
    if (typeof value === "bigint") {
        const near = round(Number(value));
        return Number.isFinite(near) && BigInt(near) === value ? near : null;
    }
    return typeof value === "number" && Object.is(round(value), value) ? value : null;
}

// The function `made` stands for `value`, and with it for what `value` owns.
export function keepRelease(made, value) {
    if (value.release !== void 0) made.release = () => value.release();
    return made;
}

// Throw outside the promise chain. A thread listener can handle the failure.
export function uncaught(reason) {
    const error = errorFrom(reason);
    queueMicrotask(() => { throw error; });
}

export function background(task, release = null) {
    if (release === null) task.catch(uncaught);
    else task.then(release).catch(uncaught);
}

// Only a subscription created by this runtime supplies a close operation.
export const closeWait = Symbol("closeWait");

export function startBackground(task) {
    background(task);
    return () => {
        const current = task;
        task = null;
        try { current?.[closeWait]?.(); }
        catch (error) { uncaught(error); }
    };
}

export function microtask(callback) {
    try {
        queueMicrotask(() => {
            try { callback(); }
            finally { callback.release?.(); }
        });
    } catch (error) {
        callback.release?.();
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
    if (release === null) task.catch(ignore);
    else task.then(release, ignore).catch(ignore);
}

// A producer can cross a module boundary before its first request.
export const closeInputs = Symbol.for("tsonic.closeInputs");

export function returnIterator(sequence, wait = false) {
    const close = wait ? undefined : sequence[closeInputs];
    if (close) return close.call(sequence);
    const result = sequence.return?.();
    if (wait) return result;
    if (result !== undefined) Promise.resolve(result).catch(ignore);
}
