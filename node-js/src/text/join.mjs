import { Buffer, constants } from "node:buffer";

export function joinBytes({ data, start, count }) {
    const parts = start === 0 && count === data.length ? data : data.slice(start, start + count);
    let total = 0;
    for (const part of parts) {
        total += part.length;
        if (total > 4294967295 || total > constants.MAX_LENGTH) throw new Error("ERR_OUT_OF_RANGE: The buffer is too large");
    }
    return Buffer.concat(parts, total);
}
