// Owns the JavaScript natives for URL, URLSearchParams and platform URL handles.

function invalidUrl() {
    return new Error("ERR_INVALID_URL: Invalid URL");
}

export function nativeCreateURL(input) {
    try {
        return new URL(input);
    } catch {
        throw invalidUrl();
    }
}

export function nativeCreateURLWithBase(input, base) {
    try {
        return new URL(input, base);
    } catch {
        throw invalidUrl();
    }
}

export function nativeURLCanParse(input) {
    return URL.canParse(input);
}

export function nativeURLCanParseWithBase(input, base) {
    return URL.canParse(input, base);
}

export function nativeURLSearchParams(url) {
    return url.searchParams;
}

export function nativeURLHref(url) {
    return url.href;
}

export function nativeURLSetHref(url, value) {
    try {
        url.href = value;
    } catch {
        throw invalidUrl();
    }
}

export function nativeURLOrigin(url) {
    return url.origin;
}

export function nativeURLProtocol(url) {
    return url.protocol;
}

export function nativeURLSetProtocol(url, value) {
    url.protocol = value;
}

export function nativeURLUsername(url) {
    return url.username;
}

export function nativeURLSetUsername(url, value) {
    url.username = value;
}

export function nativeURLPassword(url) {
    return url.password;
}

export function nativeURLSetPassword(url, value) {
    url.password = value;
}

export function nativeURLHost(url) {
    return url.host;
}

export function nativeURLSetHost(url, value) {
    url.host = value;
}

export function nativeURLHostname(url) {
    return url.hostname;
}

export function nativeURLSetHostname(url, value) {
    url.hostname = value;
}

export function nativeURLPort(url) {
    return url.port;
}

export function nativeURLSetPort(url, value) {
    url.port = value;
}

export function nativeURLPathname(url) {
    return url.pathname;
}

export function nativeURLSetPathname(url, value) {
    url.pathname = value;
}

export function nativeURLSearch(url) {
    return url.search;
}

export function nativeURLSetSearch(url, value) {
    url.search = value;
}

export function nativeURLHash(url) {
    return url.hash;
}

export function nativeURLSetHash(url, value) {
    url.hash = value;
}

export function nativeURLToString(url) {
    return url.toString();
}

export function nativeURLToJSON(url) {
    return url.toJSON();
}

export function nativeCreateURLSearchParamsEmpty() {
    return new URLSearchParams();
}

export function nativeCreateURLSearchParamsText(text) {
    return new URLSearchParams(text);
}

export function nativeSearchParamsAppend(params, name, value) {
    params.append(name, value);
}

export function nativeSearchParamsDelete(params, name) {
    params.delete(name);
}

export function nativeSearchParamsGet(params, name) {
    return params.get(name);
}

export function nativeSearchParamsGetAll(params, name) {
    return params.getAll(name);
}

export function nativeSearchParamsHas(params, name) {
    return params.has(name);
}

export function nativeSearchParamsSet(params, name, value) {
    params.set(name, value);
}

export function nativeSearchParamsSort(params) {
    params.sort();
}

export function nativeSearchParamsSize(params) {
    return params.size;
}

export function nativeSearchParamsEntries(params) {
    return Array.from(params, ([name, value]) => ({ name, value }));
}

export function nativeSearchParamsKeys(params) {
    return Array.from(params.keys());
}

export function nativeSearchParamsValues(params) {
    return Array.from(params.values());
}

export function nativeSearchParamsToString(params) {
    return params.toString();
}
