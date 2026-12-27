// Texts, errors and values without a known type, where they come in from a library.
export function textFrom(value) {
    if (!value.isWellFormed()) throw new Error("A text of a library contains half of a surrogate pair");
    return value;
}

// Anything can be thrown. An ordinary error stays the same object. From others only the text is taken.
export function errorFrom(value) {
    if (value instanceof Error) {
        const message = Object.getOwnPropertyDescriptor(value, "message")?.value;
        if (typeof message === "string" && message.isWellFormed()) return value;
    }
    let text = "An error of a library without a text";
    try {
        text = String(value instanceof Error ? value.message : value).toWellFormed();
    } catch {
        // The text of the value is code of the library, and it failed too.
    }
    return new Error(text, { cause: value });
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

export function rejected(reason) { throw errorFrom(reason); }

function ignore() {}

// Observe an early rejection without changing what an eventual await receives.
export function observed(task) {
    task.catch(ignore);
    return task;
}

// There is no receiver left for a late result or a failure of its cleanup.
export function abandon(task, release) {
    if (release === null) task.catch(ignore);
    else task.then(release, ignore).catch(ignore);
}

export function returnIterator(sequence, wait = false) {
    const result = sequence.return?.();
    if (wait) return result;
    if (result !== undefined) Promise.resolve(result).catch(ignore);
}
