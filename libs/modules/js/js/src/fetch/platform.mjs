// Shared pure helpers for the fetch native bridge. No work at import time.

export function errorText(error, fallback) {
    if (error !== null && error !== undefined && typeof error.message === "string" && error.message.length > 0) {
        return error.message;
    }
    return fallback;
}

export function invalidValue(error, fallback) {
    return new Error("ERR_INVALID_ARG_VALUE: " + errorText(error, fallback));
}

export function requestError(error) {
    const text = errorText(error, "Invalid request");
    if (/already been used|body used|unusable|disturbed|not usable/i.test(text)) {
        return new Error("ERR_BODY_USED: " + text);
    }
    return new Error("ERR_INVALID_ARG_VALUE: " + text);
}

export function headerPairsOf(headers) {
    const result = [];
    for (const [name, value] of headers) {
        result.push({ name, value });
    }
    return result;
}

export function wrapRequest(request, replayable = true) {
    return {
        request,
        replayable,
        used: false,
        consumer: null,
        reader: null,
        canceled: false,
        eof: false,
        cancelMessage: "",
    };
}

export function wrapResponse(response, redirected = response.redirected) {
    return {
        response,
        redirected,
        used: false,
        consumer: null,
        reader: null,
        canceled: false,
        eof: false,
        cancelMessage: "",
    };
}

function cancellationError(wrapper) {
    if (wrapper.cancelMessage.length > 0) {
        return new Error(wrapper.cancelMessage);
    }
    return new Error("ERR_BODY_USED: The body has been cancelled");
}

export function bodyStream(wrapper) {
    return wrapper.response !== undefined ? wrapper.response.body : wrapper.request.body;
}

export function beginBody(wrapper, kind) {
    if (wrapper.canceled) {
        throw cancellationError(wrapper);
    }
    if (wrapper.used && !(kind === "chunk" && wrapper.consumer === "chunk")) {
        throw new Error("ERR_BODY_USED: The body has already been used");
    }
    wrapper.used = true;
    wrapper.consumer = kind;
}

export function cancelWrapper(wrapper, message) {
    if (wrapper.canceled) {
        return;
    }
    wrapper.canceled = true;
    wrapper.cancelMessage = message;
    wrapper.used = true;
    wrapper.consumer = "canceled";
    wrapper.eof = true;
    const target = wrapper.reader ?? bodyStream(wrapper);
    wrapper.reader = null;
    if (target !== null) {
        // Release cannot fail or await the host's asynchronous completion.
        target.cancel().catch(() => {});
    }
}

export async function readChunkFrom(wrapper) {
    if (wrapper.canceled) {
        throw cancellationError(wrapper);
    }
    if (wrapper.eof) {
        return { done: true, value: null };
    }
    if (wrapper.reader === null) {
        const stream = bodyStream(wrapper);
        if (stream === null) {
            wrapper.eof = true;
            return { done: true, value: null };
        }
        wrapper.reader = stream.getReader();
    }
    let result;
    try {
        result = await wrapper.reader.read();
    } catch (error) {
        if (wrapper.canceled) {
            throw cancellationError(wrapper);
        }
        throw new Error(errorText(error, "Body read failed"));
    }
    if (wrapper.canceled) {
        throw cancellationError(wrapper);
    }
    if (result.done) {
        wrapper.eof = true;
        return { done: true, value: null };
    }
    return { done: false, value: result.value };
}

export async function* bodyIterable(wrapper) {
    try {
        for (;;) {
            const chunk = await readChunkFrom(wrapper);
            if (chunk.done) {
                return;
            }
            yield chunk.value;
        }
    } finally {
        if (!wrapper.eof) {
            cancelWrapper(wrapper, "");
        }
    }
}

export async function readAllFrom(wrapper) {
    beginBody(wrapper, "bytes");
    const chunks = [];
    let total = 0;
    for (;;) {
        const result = await readChunkFrom(wrapper);
        if (result.done) {
            break;
        }
        chunks.push(result.value);
        total += result.value.length;
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.length;
    }
    return bytes;
}
