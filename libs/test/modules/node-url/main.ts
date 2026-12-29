import { URL, URLSearchParams } from "js:url";
import {
    HttpUrlOptions,
    LegacyUrl,
    domainToASCII,
    domainToUnicode,
    fileURLToPath,
    format,
    parse,
    pathToFileURL,
    resolve,
    urlToHttpOptions,
} from "node:url";

export function main(): void {
    if (domainToUnicode(domainToASCII("example.org")) !== "example.org") {
        throw new Error("domain");
    }
}

// The checker validates these calls without executing host operations.

function observe<T>(value: T): void {}

function checkHttpUrlOptionsFields(subject: HttpUrlOptions): void {
    observe(subject.protocol);
    observe(subject.hostname);
    observe(subject.port);
    observe(subject.path);
    observe(subject.auth);
}

function checkHttpUrlOptionsConstruction(
    protocol: string,
    hostname: string,
    port: string,
    path: string,
    auth: string | null,
): void {
    new HttpUrlOptions(protocol, hostname, port, path, auth);
}

function checkLegacyUrlFields(subject: LegacyUrl): void {
    observe(subject.protocol);
    observe(subject.slashes);
    observe(subject.auth);
    observe(subject.host);
    observe(subject.port);
    observe(subject.hostname);
    observe(subject.hash);
    observe(subject.search);
    observe(subject.query);
    observe(subject.pathname);
    observe(subject.path);
    observe(subject.href);
}

function checkLegacyUrlConstruction(
    protocol: string | null,
    slashes: boolean | null,
    auth: string | null,
    host: string | null,
    port: string | null,
    hostname: string | null,
    hash: string | null,
    search: string | null,
    query: URLSearchParams | null,
    pathname: string | null,
    path: string | null,
    href: string | null,
): void {
    new LegacyUrl(protocol, slashes, auth, host, port, hostname, hash, search, query, pathname, path, href);
}

function checkDomainToASCII(domain: string): void {
    domainToASCII(domain);
}
function checkDomainToUnicode(domain: string): void {
    domainToUnicode(domain);
}
function checkFileURLToPath(url: URL): void {
    fileURLToPath(url);
}
function checkFormat(url: LegacyUrl): void {
    format(url);
}
function checkParse(input: string): void {
    parse(input);
}
function checkPathToFileURL(path: string): void {
    pathToFileURL(path);
}
function checkResolve(from: string, to: string): void {
    resolve(from, to);
}
function checkUrlToHttpOptions(url: URL): void {
    urlToHttpOptions(url);
}
