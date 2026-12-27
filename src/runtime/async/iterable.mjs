import { closeInputs, returnIterator } from "./library.mjs";

// Only producers with work on Start.closed use this guard. Leave the request queue to the native iterator.
export function guardInputs(inputs, open, end) {
    let pending = true, iterator;
    function take() {
        pending = false;
        const owned = inputs;
        inputs = undefined;
        return owned;
    }
    function close() {
        if (pending) end(take());
        else if (iterator) returnIterator(iterator);
    }
    function finish(method, value) {
        if (iterator) return iterator[method](value);
        try {
            close();
        } catch (error) {
            return Promise.reject(error);
        }
        if (method === "throw") return Promise.reject(value);
        return Promise.resolve(value).then(done);
    }
    return {
        next(value) {
            if (pending) iterator = open(take());
            return iterator ? iterator.next(value) : Promise.resolve(done(undefined));
        },
        return: value => finish("return", value),
        throw: error => finish("throw", error),
        [closeInputs]: close,
        [Symbol.asyncIterator]() { return this; },
    };
}

function done(value) { return { value, done: true }; }

// Converting an unopened producer must not open it or lose its synchronous input end.
export function asyncItems(sequence, change) {
    let iterator, sync = false, ended = false;
    function close() {
        if (ended) return;
        ended = true;
        returnIterator(iterator ?? sequence);
    }
    async function request(method, input) {
        if (ended) {
            if (method === "throw") throw input;
            return done(method === "return" ? await input : undefined);
        }
        let result;
        try {
            if (!iterator && method === "next") {
                const start = sequence[Symbol.asyncIterator];
                sync = start == null;
                iterator = sync ? sequence[Symbol.iterator]() : start.call(sequence);
            }
            const source = iterator ?? sequence;
            const send = source[method];
            if (send == null && method !== "next") {
                ended = true;
                if (method === "throw") {
                    await source.return?.();
                    throw input;
                }
                return done(await input);
            }
            result = await send.call(source, input);
            if (result.done) {
                ended = true;
                return result;
            }
            return { done: false, value: change(sync ? await result.value : result.value) };
        } catch (error) {
            ended = true;
            if (result) {
                // Only item conversion failed. The escaping body error wins over async close.
                try { await iterator?.return?.(); } catch {}
            }
            throw error;
        }
    }
    return {
        next: value => request("next", value),
        return: value => request("return", value),
        throw: error => request("throw", error),
        [closeInputs]: close,
        [Symbol.asyncIterator]() { return this; },
    };
}

export function itemsOf(sequence, change) {
    let ended = false;
    function request(method, input) {
        if (ended) {
            if (method === "throw") throw input;
            return done(method === "return" ? input : undefined);
        }
        let result;
        try {
            const send = sequence[method];
            if (send == null && method !== "next") {
                ended = true;
                if (method === "throw") {
                    sequence.return?.();
                    throw input;
                }
                return done(input);
            }
            result = send.call(sequence, input);
            if (result.done) {
                ended = true;
                return result;
            }
            return { done: false, value: change(result.value) };
        } catch (error) {
            ended = true;
            if (result) sequence.return?.();
            throw error;
        }
    }
    return {
        next: value => request("next", value),
        return: value => request("return", value),
        throw: error => request("throw", error),
        [Symbol.iterator]() { return this; },
    };
}
