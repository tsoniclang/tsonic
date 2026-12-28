## node:url

Product tree:

    src/url.ts              public node:url
    src/url/parts.ts        query entries shared with node:querystring, legacy and HTTP options
    src/url/params.ts       internal: converts URL/URLSearchParams values to and from the described Node URL classes
    src/url/host.js, src/url/host.d.ts    calls missing from descriptions
    docs/host/url.md

`src/url/params.ts` is listed in `tsonic.json` `internal`. The Node `URL`/`URLSearchParams` classes are held privately inside the wrapper classes. `URL` and `URLSearchParams` are Tsonic handles, not Node classes; no platform URL type appears in a public signature.

```ts
export class QueryEntry implements Copyable {
    constructor(name: string, value: string);
    readonly name: string;
    readonly value: string;
}

export class URLSearchParams implements Copyable {
    constructor();
    constructor(handle: owned<URLSearchParamsHandle>);
    constructor(init: string | null);
    append(name: string, value: string): void;
    delete(name: string): void;
    delete(name: string, value: string): void;
    get(name: string): string | null;
    getAll(name: string): string[];
    has(name: string): boolean;
    has(name: string, value: string): boolean;
    set(name: string, value: string): void;
    sort(): void;
    size(): uint32;
    toString(): string;
    keys(): string[];
    values(): string[];
    entries(): QueryEntry[];
}

export class URL implements Address, Copyable {
    constructor(input: string);
    constructor(handle: owned<URLHandle>);
    static canParse(input: string): boolean;
    static canParse(input: string, base: string): boolean;
    static parse(input: string): URL | null;
    static parse(input: string, base: string): URL | null;
    constructor(input: string, base: string | null);
    origin(): string;
    searchParams(): URLSearchParams;
    href(): string;
    setHref(value: string): void;
    protocol(): string;
    setProtocol(value: string): void;
    username(): string;
    setUsername(value: string): void;
    password(): string;
    setPassword(value: string): void;
    host(): string;
    setHost(value: string): void;
    hostname(): string;
    setHostname(value: string): void;
    port(): string;
    setPort(value: string): void;
    pathname(): string;
    setPathname(value: string): void;
    search(): string;
    setSearch(value: string): void;
    hash(): string;
    setHash(value: string): void;
    toString(): string;
    toJSON(): string;
}

export class LegacyUrl {
    constructor(protocol: string | null, slashes: boolean | null, auth: string | null, host: string | null, port: string | null, hostname: string | null, hash: string | null, search: string | null, query: URLSearchParams | null, pathname: string | null, path: string | null, href: string | null);
    readonly protocol: string | null;
    readonly slashes: boolean | null;
    readonly auth: string | null;
    readonly host: string | null;
    readonly port: string | null;
    readonly hostname: string | null;
    readonly hash: string | null;
    readonly search: string | null;
    readonly query: URLSearchParams | null;
    readonly pathname: string | null;
    readonly path: string | null;
    readonly href: string | null;
}

export class HttpUrlOptions {
    constructor(protocol: string, hostname: string, port: string, path: string, auth: string | null);
    readonly protocol: string;
    readonly hostname: string;
    readonly port: string;
    readonly path: string;
    readonly auth: string | null;
}

export function domainToASCII(domain: string): string;
export function domainToUnicode(domain: string): string;
export function parse(input: string): LegacyUrl;
export function parse(input: string, parseQueryString: boolean): LegacyUrl;
export function format(url: LegacyUrl): string;
export function resolve(from: string, to: string): string;
export function fileURLToPath(url: string): string;
export function fileURLToPath(url: URL): string;
export function pathToFileURL(path: string): URL;
export function urlToHttpOptions(url: URL): HttpUrlOptions;
```

### Behavior and contract

The `node:url` classes `URL` and `URLSearchParams` are `Copyable` handles
to shared mutable data, while the `js:` classes with the same names own
their data uniquely. Use `copy` to make an alias. Check mutations through
a copied handle and the live view after replacing a query.

- An omitted or null base requires an absolute URL. A supplied base resolves a relative input. URL.canParse tests validity and URL.parse returns null on failure. For construction, invalid input or base fails with `ERR_INVALID_URL`. `origin()` returns `"null"` for non-special schemes as the URL standard and Node do. `searchParams()` returns the live `URLSearchParams` handle: mutating it changes `search()`/`href()` on the next read, and `setSearch`/`setHref` changes it in return. `href()`, `protocol()`, `username()`, `password()`, `host()`, `hostname()`, `port()`, `pathname()`, `search()` and `hash()` are getter methods and each has a matching `set*` method because URL fields change their own interpretation. An invalid href fails with `ERR_INVALID_URL`. The other setters retain the platform behavior, including ignored invalid values. `toString()` and `toJSON()` return `href()`.
- `new URLSearchParams(init)` takes a query string with or without a leading `?`; `null` means an empty parameter list. `append`, `set` and `delete` mutate the list; `get` returns the first value or `null`; `getAll` returns an empty array when absent; `has` and `delete` accept a name or a name and value. `keys()`, `values()` and `entries()` are snapshots in iteration order; `size()` is the number of entries. `sort()` sorts by UTF-16 code units of names. Encoding/decoding follows the URL standard (`+` is space in form encoding), and all names and values are text; no byte input is accepted.
- `fileURLToPath(url)` accepts a `file:` URL or its text; another scheme fails with `ERR_INVALID_URL_SCHEME`. `pathToFileURL(path)` returns a `URL` whose `href()` is percent-encoded per the URL standard; a relative path is resolved against the current working directory. Windows drive letters and UNC paths follow Node's platform rules. No file is read and no network is accessed.
- `parse(input, parseQueryString)` parses with Node's legacy parser into `LegacyUrl`; when `parseQueryString` is true `query` is a live `URLSearchParams` and `search` keeps the raw text; when false `query` is `null`. `format(url)` builds the legacy URL text from `LegacyUrl` fields; `resolve(from, to)` resolves with Node's legacy URL resolver and returns text. `urlToHttpOptions(url)` copies protocol, hostname, port, path (pathname+search) and auth (from username/password, `null` when empty) for `node:http` consumers; it creates no request. The HTTP hostname omits the enclosing IPv6 brackets. Only a validated platform URL supplies it, so an initial bracket always has a matching end. The legacy parser supplies all fields including an empty href and nullable path and pathname. Its query is a record when the caller asks to parse it. `HttpUrlOptions` is a snapshot; `LegacyUrl` fields are copied at construction except the `query` handle, which is shared by identity as Node's live query object is.
- Nothing runs at import time and no function in this module performs I/O. Errors are `Error` values whose message starts with the Node code.

The constructor records URLHandle and URLSearchParamsHandle belong to the private params module. They preserve the identity of the described objects when wrapping an existing URL or live search parameters. Bare domainToASCII and domainToUnicode handle international domain names. The legacy native formatter receives named record fields and takes precedence from Node, including a query and an empty search.

### Omissions

- `URLPattern`: a browser/Node pattern class with its own option surface; omitted from this URL module.
- `URLSearchParams` record/iterable/tuple initializers: arbitrary dynamic records are outside the form; callers construct empty/full text init and call `append` for pairs.
- `url.parse` accepting an existing `URL` object or returning Node's plain object shape: the form takes text and returns the typed `LegacyUrl` value class.
- `url.format` with WHATWG `URL` inputs and `url.resolve` with `URL` inputs: text inputs only; use `URL.href()`/`toString()` first.
- Percent-encoded byte sequences outside UTF-8 and non-UTF-8 string decoding options: the URL standard's UTF-8 replacement behavior is used, as Node does.

### Tests

The installed clients in `contract/cases/url/` are `file.ts`, `legacy.ts`,
`params.ts`, `parts.ts`, `platform.ts` and `whatwg.ts`. Test absolute, relative and
invalid inputs, origins, setters and preservation after an invalid href.
Check live parameters, text and null initialization, append, get, getAll,
delete, value checks, set, sort, size, entries and plus decoding.
Test file paths in both directions, relative input, a wrong scheme,
legacy parsing with and without queries, formatting, resolution, HTTP
options for IPv6, invalid bases, a fragment without a path, JSON text and import behavior.

### Files of url

- `contract/cases/url/boundaries.out`, `contract/cases/url/boundaries.ts`
- `contract/cases/url/file.out`, `contract/cases/url/file.ts`
- `contract/cases/url/legacy.out`, `contract/cases/url/legacy.ts`
- `contract/cases/url/params.out`, `contract/cases/url/params.ts`
- `contract/cases/url/parts.out`, `contract/cases/url/parts.ts`
- `contract/cases/url/platform.out`, `contract/cases/url/platform.ts`
- `contract/cases/url/whatwg.out`, `contract/cases/url/whatwg.ts`
- `src/url/host.js`, `src/url/host.d.ts`, `src/url.ts`
- `src/url/params.ts`
- `src/url/parts.ts`
