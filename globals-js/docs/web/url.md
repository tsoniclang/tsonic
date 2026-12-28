## js:globals

### URLs and query parameters

In `js:`, `URL` and `URLSearchParams` have one owner and `searchParams()` lends the live parameters, while the corresponding `node:url` handles are `Copyable`.

```ts
export class URL implements Address {
    constructor(input: string);
    constructor(input: string, base: string);
    static canParse(input: string): boolean;
    static canParse(input: string, base: string): boolean;
    static parse(input: string): URL | null;
    static parse(input: string, base: string): URL | null;
    href(): string;
    setHref(this: mut<URL>, value: string): void;
    origin(): string;
    protocol(): string;
    setProtocol(this: mut<URL>, value: string): void;
    username(): string;
    setUsername(this: mut<URL>, value: string): void;
    password(): string;
    setPassword(this: mut<URL>, value: string): void;
    host(): string;
    setHost(this: mut<URL>, value: string): void;
    hostname(): string;
    setHostname(this: mut<URL>, value: string): void;
    port(): string;
    setPort(this: mut<URL>, value: string): void;
    pathname(): string;
    setPathname(this: mut<URL>, value: string): void;
    search(): string;
    setSearch(this: mut<URL>, value: string): void;
    searchParams(this: mut<URL>): mut<URLSearchParams, this>;
    hash(): string;
    setHash(this: mut<URL>, value: string): void;
    toString(): string;
    toJSON(): string;
}

export class URLSearchParamsEntry implements ImplicitlyCopyable {
    constructor(name: string, value: string);
    readonly name: string;
    readonly value: string;
}

export class URLSearchParams {
    constructor();
    constructor(init: string);
    constructor(init: Slice<URLSearchParamsEntry>);
    constructor(handle: NativeURLSearchParams);
    append(this: mut<URLSearchParams>, name: string, value: string): void;
    delete(this: mut<URLSearchParams>, name: string): void;
    get(name: string): string | null;
    getAll(name: string): string[];
    has(name: string): boolean;
    set(this: mut<URLSearchParams>, name: string, value: string): void;
    sort(this: mut<URLSearchParams>): void;
    size(): uint32;
    entries(): URLSearchParamsEntry[];
    keys(): string[];
    values(): string[];
    toString(): string;
    forEach(callback: (entry: URLSearchParamsEntry) => void): void;
}
```

**Behavior.** `URL` and `URLSearchParams` follow the WHATWG URL rules of the
platform. The `URL` constructors take one input text or input text and base
text. They fail with `Error` prefix `ERR_INVALID_URL` for unparseable input or
a missing required base. Node’s host parsing governs domain labels, including acceptance of `https://xn--a/`. `canParse` and `parse` return false or null instead of failing.
URL getters read the current native value. URL setters change the URL through
`this: mut<URL>` and update it immediately. `searchParams()` requires a mutable
URL and returns a mutable live view `mut<URLSearchParams, this>` whose
provenance is that URL. Changes through the view update the URL query, and
changes through `search` or `href` update the view. `URLSearchParams` with no
input is empty. Text input may have a leading `?`. `Slice<URLSearchParamsEntry>`
is copied synchronously in order. `URLSearchParams` never fails for malformed
query text and parses what it can. `append`, `delete`, `set` and `sort` change
the parameter object through `this: mut<URLSearchParams>`. `sort()` uses UTF-16
code-unit order as the platform does. `URL.toJSON` is the standard
string-returning method, not a JSON encoder.

**Ownership and errors.** `URL` and `URLSearchParams` are handles with no close
duty. The view returned by `searchParams()` names the URL's live parameter
object through the mutable provenance `this` and must not outlive the URL or be
treated as an independent copy. `URLSearchParamsEntry` values and all result
arrays and texts are owned copies. No bytes are retained. The constructor and href setter report `ERR_INVALID_URL` on invalid input.
Other setters keep the platform behavior, including ignored changes. Array
accessors do not fail.

The handle constructor receives the private `url/handles` type from the URL
wrapper, so callers cannot manufacture a live view.

**JavaScript implementation.** `url.mjs` calls global `URL` and `URLSearchParams`, maps
properties to getters and setters, and copies entries into owned values.
`url.rules.json` marks URL construction and the href setter as fallible,
queries non-failing, thread program, and no input retention. Mutable URL and
parameter methods are declared with `this: mut<...>` in `url.ts` and call the
native setter only through that mutable receiver.

**Omissions.** `URLPattern` is omitted as a routing API not present on every
target and not needed by current programs. `URL.createObjectURL` and
`revokeObjectURL` belong to `Blob`/object URL ownership and are left to the
`node:url`/`node:buffer` modules of `node-js`. They are not duplicated here.
Protocol registration is not offered.

The runner also generates `url/platform.ts`.

**Required checks.** parse absolute, parse relative base, invalid url, can
parse, href components, search params live, search params sort, search params
entries, url setter mutation, search params mutation.

### Files of url

- `contract/cases/url/components.out`, `contract/cases/url/components.ts`
- `contract/cases/url/live.out`, `contract/cases/url/live.ts`
- `src/url.mjs`, `src/url.rules.json`, `src/url.ts`
- `src/url/handles.rules.json`, `src/url/handles.ts`
