export { coded, premature, writeFailure, subscribe } from "../events/transport.mjs";

export function abortError() {
    return new Error("ECONNRESET: The request was aborted");
}

export function headerObject(names, values) {
    const headers = Object.create(null);
    for (let i = 0; i < names.length; i += 1) {
        const list = values[i];
        if (list.length === 1) {
            headers[names[i]] = list[0];
        } else {
            headers[names[i]] = list.slice();
        }
    }
    return headers;
}

export function headerRecord(message, trailers) {
    return trailers ? message.trailersDistinct : message.headersDistinct;
}

export function headersToArrays(record) {
    const names = [];
    const values = [];
    for (const [name, raw] of Object.entries(record)) {
        names.push(name);
        values.push(Array.isArray(raw) ? raw.map(String) : [String(raw)]);
    }
    return { names, values };
}
