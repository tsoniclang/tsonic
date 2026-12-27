export function listMemory(count, kind) {
    return kind === 1 ? new Uint8Array(count) : new Array(count);
}

export function arrayMemory(count, kind) {
    return kind === 2 ? new Float16Array(count) : listMemory(count, kind);
}
