export const NativeURL = URL;
export const NativeURLSearchParams = URLSearchParams;

export function nativeSearchParamsEntries(params) {
    return Array.from(params, ([name, value]) => ({ name, value }));
}

export function nativeSearchParamsKeys(params) {
    return Array.from(params.keys());
}

export function nativeSearchParamsValues(params) {
    return Array.from(params.values());
}
