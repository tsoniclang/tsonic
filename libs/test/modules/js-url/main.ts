import { URL, URLSearchParams, URLSearchParamsEntry } from "js:url";

export function main(): void {
    const addr = new URL("http://example.org/a");
    if (addr.protocol() !== "http:" || addr.origin() !== "http://example.org") {
        throw new Error("url");
    }
    if (!URL.canParse("/b", addr.href())) {
        throw new Error("relative");
    }
    if (addr.href() !== "http://example.org/a") {
        throw new Error("url");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkURLConstruction(input: string): void {
    new URL(input);
}
function checkURLCanParse(input: string): void {
    URL.canParse(input);
}
function checkURLParse(input: string): void {
    URL.parse(input);
}
function checkURLHref(subject: URL): void {
    subject.href();
}
function checkURLSetHref(subject: URL, value: string): void {
    subject.setHref(value);
}
function checkURLOrigin(subject: URL): void {
    subject.origin();
}
function checkURLProtocol(subject: URL): void {
    subject.protocol();
}
function checkURLSetProtocol(subject: URL, value: string): void {
    subject.setProtocol(value);
}
function checkURLUsername(subject: URL): void {
    subject.username();
}
function checkURLSetUsername(subject: URL, value: string): void {
    subject.setUsername(value);
}
function checkURLPassword(subject: URL): void {
    subject.password();
}
function checkURLSetPassword(subject: URL, value: string): void {
    subject.setPassword(value);
}
function checkURLHost(subject: URL): void {
    subject.host();
}
function checkURLSetHost(subject: URL, value: string): void {
    subject.setHost(value);
}
function checkURLHostname(subject: URL): void {
    subject.hostname();
}
function checkURLSetHostname(subject: URL, value: string): void {
    subject.setHostname(value);
}
function checkURLPort(subject: URL): void {
    subject.port();
}
function checkURLSetPort(subject: URL, value: string): void {
    subject.setPort(value);
}
function checkURLPathname(subject: URL): void {
    subject.pathname();
}
function checkURLSetPathname(subject: URL, value: string): void {
    subject.setPathname(value);
}
function checkURLSearch(subject: URL): void {
    subject.search();
}
function checkURLSetSearch(subject: URL, value: string): void {
    subject.setSearch(value);
}
function checkURLSearchParams(subject: URL): void {
    subject.searchParams();
}
function checkURLHash(subject: URL): void {
    subject.hash();
}
function checkURLSetHash(subject: URL, value: string): void {
    subject.setHash(value);
}
function checkURLSearchParamsConstruction(): void {
    new URLSearchParams();
}

function checkURLSearchParamsAppend(subject: URLSearchParams, name: string, value: string): void {
    subject.append(name, value);
}

function checkURLSearchParamsDelete(subject: URLSearchParams, name: string): void {
    subject.delete(name);
}
function checkURLSearchParamsGet(subject: URLSearchParams, name: string): void {
    subject.get(name);
}
function checkURLSearchParamsGetAll(subject: URLSearchParams, name: string): void {
    subject.getAll(name);
}
function checkURLSearchParamsHas(subject: URLSearchParams, name: string): void {
    subject.has(name);
}

function checkURLSearchParamsSet(subject: URLSearchParams, name: string, value: string): void {
    subject.set(name, value);
}

function checkURLSearchParamsSort(subject: URLSearchParams): void {
    subject.sort();
}
function checkURLSearchParamsSize(subject: URLSearchParams): void {
    subject.size();
}
function checkURLSearchParamsEntries(subject: URLSearchParams): void {
    subject.entries();
}
function checkURLSearchParamsKeys(subject: URLSearchParams): void {
    subject.keys();
}
function checkURLSearchParamsValues(subject: URLSearchParams): void {
    subject.values();
}
function checkURLSearchParamsToString(subject: URLSearchParams): void {
    subject.toString();
}

function checkURLSearchParamsForEach(subject: URLSearchParams, callback: (entry: URLSearchParamsEntry) => void): void {
    subject.forEach(callback);
}

function checkURLSearchParamsEntryFields(subject: URLSearchParamsEntry): void {
    observe(subject.name);
    observe(subject.value);
}

function checkURLSearchParamsEntryConstruction(name: string, value: string): void {
    new URLSearchParamsEntry(name, value);
}
