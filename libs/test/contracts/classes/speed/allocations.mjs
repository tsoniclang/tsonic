export function localOwner(n) {
    return { value: n };
}
export function sharedOwner(n) {
    return { value: n };
}
export function mutex(n) {
    return { held: false, value: n };
}
export function table(n) {
    const result = new Map();
    for (let i = 0; i < 1000; ++i) {
        result.set(i, (n + i) >>> 0);
    }
    return result;
}
