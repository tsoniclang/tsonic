import { closeInputs, returnIterator } from "./library.mjs";

// Only producers with work on Start.closed use this guard. Leave the request queue to the native iterator.
export function guardInputs(inputs, open, end) {
    let pending = true,
        iterator;
    function take() {
        pending = false;
        const owned = inputs;
        // The selected callback is already held by the call expression.
        inputs = open = end = undefined;
        return owned;
    }
    function close() {
        if (pending) {
            end(take(), false);
        } else if (iterator) {
            returnIterator(iterator);
        }
    }
    function finish(value) {
        if (iterator) {
            return iterator.return(value);
        }
        try {
            const result = pending ? end(take(), true) : undefined;
            if (result !== undefined) {
                return Promise.resolve(result)
                    .then(() => value)
                    .then(done);
            }
            return Promise.resolve(value).then(done);
        } catch (error) {
            return Promise.reject(error);
        }
    }
    return {
        next(value) {
            if (pending) {
                iterator = open(take());
            }
            return iterator ? iterator.next(value) : Promise.resolve(done(undefined));
        },
        return: finish,
        [closeInputs]: close,
        [Symbol.asyncIterator]() {
            return this;
        },
    };
}

// A generator's own return before the first next skips its body, including
// every finally. Until that first request the selected inputs still belong here.
export function guardSequence(open, end) {
    let iterator;
    return {
        next(value) {
            if (open !== undefined) {
                const start = open;
                open = end = undefined;
                iterator = start();
            }
            return iterator ? iterator.next(value) : done(undefined);
        },
        return(value) {
            if (iterator) {
                return iterator.return(value);
            }
            if (end !== undefined) {
                const close = end;
                open = end = undefined;
                close();
            }
            return done(value);
        },
        [Symbol.iterator]() {
            return this;
        },
    };
}

function done(value) {
    return { value, done: true };
}

async function* converted(sequence, change) {
    for await (const value of sequence) {
        yield change(value);
    }
}

export function asyncItems(sequence, change) {
    const items = opened => converted(opened, change);
    // A provider can own a return before opening. An unread native generator never enters its finally.
    return "return" in sequence ? guardInputs(sequence, items, returnIterator) : items(sequence);
}

export function itemsOf(sequence, change) {
    let ended = false;
    function finish(value) {
        if (ended) {
            return done(value);
        }
        ended = true;
        return sequence.return?.(value) ?? done(value);
    }
    return {
        next() {
            if (ended) {
                return done(undefined);
            }
            ended = true;
            const result = sequence.next();
            if (result.done) {
                return result;
            }
            ended = false;
            try {
                return { done: false, value: change(result.value) };
            } catch (error) {
                finish();
                throw error;
            }
        },
        return: finish,
        [Symbol.iterator]() {
            return this;
        },
    };
}

// The iterator of a library's own iterable, for a loop that requests and closes by itself.
export function openItems(source) {
    return source[Symbol.iterator]();
}

// As `for await`, accept an iterable that offers only the synchronous protocol.
// Delegation awaits each of its values and forwards the return.
export function openAsyncItems(source) {
    const open = source[Symbol.asyncIterator];
    return open === undefined || open === null ? delegated(source) : open.call(source);
}

async function* delegated(source) {
    yield* source;
}
