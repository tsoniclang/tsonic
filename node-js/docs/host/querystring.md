## node:querystring

Product tree:

    src/querystring.ts          public node:querystring
    src/querystring/options.ts  parsing and formatting options
    src/url/parts.ts            shared QueryEntry value
    docs/host/querystring.md

The parser, formatting and escaping operate on Tsonic text in this module. No platform import or native declaration is needed. Values are copied into value classes; no platform object is public.

```ts
export { QueryEntry } from "./url/parts";

export class QueryString {
    constructor(entries: Slice<QueryEntry>);
    get(name: string): string | null;
    getAll(name: string): string[];
    has(name: string): boolean;
    names(): string[];
    entries(): QueryEntry[];
    size(): uint32;
    toString(): string;
}

export class ParseOptions {
    constructor();
    maxKeys: uint32 | null;
    decodeURIComponent: boolean | null;
}

export class StringifyOptions {
    constructor();
    encodeURIComponent: boolean | null;
}

export function parse(text: string): QueryString;
export function parse(text: string, options: ParseOptions): QueryString;
export function stringify(query: QueryString): string;
export function stringify(query: QueryString, options: StringifyOptions): string;
export function escape(text: string): string;
export function unescape(text: string): string;
```

### Behavior and contract

- `parse` splits on `&`, then on the first `=`; a repeated name keeps all values in insertion order. A name without `=` has value `""`. An empty name is allowed as Node allows. `get` returns the first value or `null`; `getAll` returns an empty array when absent; `has` checks key presence including an empty value; `size()` is the number of distinct names; `names()` and `entries()` return copies in insertion order. `toString()` returns `stringify(this)`.
- `ParseOptions` fields are optional: `null` means Node's default (`maxKeys` default 1000, `decodeURIComponent` default true). `maxKeys: 0` means unlimited; `maxKeys` accepts the full `uint32` range. `decodeURIComponent: false` leaves percent sequences undecoded. Empty segments count toward maxKeys and create no entries. An incomplete percent triplet remains literal. Invalid UTF-8 in percent bytes becomes U+FFFD.
- `StringifyOptions.encodeURIComponent` null means Node default `true`; `true` uses `escape` for names and values, `false` emits names and values as given. `stringify` emits `name=value` pairs joined by `&`; names are grouped in first insertion order and repeated values keep their order; an empty `QueryString` returns `""`.
- `QueryString` copies the entries passed to its constructor (a synchronous `Slice<QueryEntry>` input; no slice is stored) and is immutable afterwards. `entries()` and `names()` return copies. `QueryEntry` is a value class with copied text.
- `escape` is the legacy encoder and `unescape` the legacy decoder used by Node's `querystring`; `unescape` leaves malformed sequences as literal text, as Node does. Names and values are text, not byte arrays.
- No I/O occurs and nothing runs at import time. Errors are `Error` values whose message starts with the Node code.

### Omissions

- The Node plain-object return value of `parse` (`Record<string, string | string[]>`): arbitrary keys and mixed value shapes cannot be expressed safely; `QueryString` keeps names and insertion order with typed methods.
- `querystring.decode` and `querystring.encode` aliases: the canonical names `parse`/`stringify` are exported; aliases add no capability.
- Raw byte output or `Buffer` inputs: the form is text; Node computes percent escapes over UTF-8 internally.
- `maxKeys` values outside `uint32` and negative values: outside the typed input range.
- A mutable `QueryString`/object indexer: the value is immutable and copied; mutation-style callers update entries and construct a new value.

### Tests

The installed clients are `contract/cases/querystring/percent.ts`, `contract/cases/querystring/values.ts` and `contract/cases/querystring/options.ts`. Check
repeated and empty names, missing equals signs, both key limit modes,
malformed percent sequences, null options, disabled decoding and
encoding, empty and repeated output, legacy escapes and round trips.
Use a single ASCII byte array for escaped output and convert it once.
When decoding, consume exactly the valid prefix of a malformed UTF-8
sequence before emitting U+FFFD. An invalid triplet stays literal.
Verify distinct names, immutable copies, `toString` and import behavior.

Escaping emits only ASCII bytes. Failure to form a UTF-8 string from
that result indicates a broken internal invariant and must report it.

### Files of querystring

- `contract/cases/querystring/percent.out`, `contract/cases/querystring/percent.ts`
- `contract/cases/querystring/options.out`, `contract/cases/querystring/options.ts`
- `contract/cases/querystring/values.out`, `contract/cases/querystring/values.ts`
- `src/querystring.ts`
- `src/querystring/options.ts`
