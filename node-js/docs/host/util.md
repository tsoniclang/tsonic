## node:util

The private module `src/process/environment.ts` defines the environment entries used by parseEnv and process creation.

The public module is `src/util.ts`. The private modules in `src/util/`
own argument parsing, format strings and validation. `src/util/platform.ts` and its JavaScript companion bind
the Encoding API, convert dynamic environment entries to typed records
and apply explicitly requested styles. Strip terminal controls through
the exact bare `util` operation.
`src/util/inspect.ts` and its companion supply the ECMAScript numeric conversions that
accept a prefix or a complete number. `src/util/options.ts` owns the options and their record. The formatter chooses the conversion
and handles placeholders in Tsonic. It passes a typed record of the selected
options to the native inspection of a string, byte slice or number slice.
The adapter omits null fields, respects slice bounds and accepts no program
objects. The [typed predicates](util-types.md)
page explains why this library has no `node:util/types` module.

```ts
export class FormatOptions {
    constructor();
    colors: boolean | null;
    depth: int32 | null;
    showHidden: boolean | null;
    compact: boolean | null;
    breakLength: int32 | null;
    maxArrayLength: int32 | null;
    maxStringLength: int32 | null;
    sorted: boolean | null;
    getters: boolean | null;
    numericSeparator: boolean | null;
}

export class ParseArgsOption implements ImplicitlyCopyable {
    constructor(type: string);
    type: string;
    short: string | null;
    multiple: boolean | null;
    default: string | null;
}

export class ParseArgsOptionsConfig {
    constructor(options: Map<string, ParseArgsOption>);
    readonly options: Map<string, ParseArgsOption>;
    allowPositionals: boolean | null;
    strict: boolean | null;
}

export class ParseArgsResult {
    constructor(values: owned<Map<string, string[]>>, positionals: owned<string[]>);
    readonly values: Map<string, string[]>;
    readonly positionals: string[];
    get(name: string): string | null;
    getAll(name: string): string[];
}

export class TextEncodeIntoResult {
    constructor(read: uint32, written: uint32);
    readonly read: uint32;
    readonly written: uint32;
}
export class TextEncoder {
    constructor();
    readonly encoding: string;
    encode(text: string): uint8[];
    encodeInto(text: string, destination: mut<Slice<uint8>>): TextEncodeIntoResult;
}

export class TextDecoder {
    constructor(label: string | null, fatal: boolean | null, ignoreBOM: boolean | null);
    readonly encoding: string;
    readonly fatal: boolean;
    readonly ignoreBOM: boolean;
    decode(this: mut<TextDecoder>): string;
    decode(this: mut<TextDecoder>, data: Slice<uint8>): string;
    decode(this: mut<TextDecoder>, data: Slice<uint8>, stream: boolean): string;
}

export function format(template: string, ...parts: Slice<string>): string;
export function formatWithOptions(options: FormatOptions, template: string, ...parts: Slice<string>): string;
export function inspect(value: string): string;
export function inspect(value: string, options: FormatOptions): string;
export function inspect(value: Slice<uint8>): string;
export function inspect(value: Slice<uint8>, options: FormatOptions): string;
export function inspect(value: Slice<float64>): string;
export function inspect(value: Slice<float64>, options: FormatOptions): string;
export function isDeepStrictEqual(actual: string, expected: string): boolean;
export function isDeepStrictEqual(actual: Slice<uint8>, expected: Slice<uint8>): boolean;
export function stripVTControlCharacters(text: string): string;
export function toUSVString(text: string): string;
export function styleText(format: string, text: string): string;
export function styleText(formats: Slice<string>, text: string): string;
export function parseEnv(content: string): Map<string, string>;
export function parseArgs(config: ParseArgsOptionsConfig, args: Slice<string>): ParseArgsResult;
```

### Behavior and contract

- `format` and `formatWithOptions` take a template and `...parts: Slice<string>`.
  `%%` produces a percent sign during substitution. `%s` preserves the
  original text. `%o` and `%O` inspect text using the supplied options.
  Append extra text arguments unchanged, each preceded by one space.
  The numeric conversions below cover `%d`, `%i` and `%f`. Invalid numeric
  conversions give `NaN` and negative zero prints as `-0`. JSON for declared
  types belongs to `@tsonic/json`. A null option uses Node’s default.
  Pass negative depths and a zero break length through to Node for
  abbreviated or multiline output.
- The typed `inspect` overloads return a text representation for one typed value only; they do not accept arbitrary object trees. `inspect` quotes the string as Node's string styling does; bytes are shown as Node shows a byte array; numbers are shown as Node shows an array of numbers. `colors: true` emits ANSI colour codes for the given value; callers needing plain text set `colors: false` or leave it `null` with no colour terminal. Omitting the options selects Node defaults.
- `isDeepStrictEqual` compares two texts by exact code units; its byte overload compares byte content. Object graph comparison is omitted because arbitrary reflection is outside the form; structured values are compared field by field by the program.
- `TextEncoder.encode(text)` returns an owned `uint8[]` in UTF-8. Input is
  scalar text under language part 18. `encoding` is `"utf-8"`.
  `TextDecoder(label, fatal, ignoreBOM)` accepts Node’s labels on JavaScript.
  Mojo uses ICU for older encodings and lacks ISO-8859-16 and x-user-defined.
  Both targets accept aliases of UTF-8, Windows-1252 and UTF-16.
  For example, `ascii` decodes byte 128 as the euro sign. The platform
  decoder trims labels, resolves aliases and reports the canonical name.
  Tsonic uses `null` for an omitted label and supplies `"utf-8"`. Node 26.13.1
  rejects a literal `null` label with `ERR_ENCODING_NOT_SUPPORTED`.
  Null `fatal` and `ignoreBOM` select `false`. Unsupported labels fail at
  construction with `ERR_ENCODING_NOT_SUPPORTED`. Quote the original
  label, including an empty label, as in `The "bad" encoding is not supported`.
  Malformed data in fatal
  mode raises `ERR_ENCODING_INVALID_ENCODED_DATA`. `decode(data, true)`
  consumes the lent bytes during the call and keeps incomplete input in
  decoder state. `decode()`, `decode(data)` and `decode(data, false)` flush
  that state. Each result is an owned `string`.
- `parseArgs` reads the arguments after the executable and script. The
  configuration snapshots each option once. Each `type` must be `"string"`
  or `"boolean"` and each non-null `short` must fit one UTF-16 unit.
  Invalid choices give `ERR_INVALID_ARG_VALUE`. The first option with a
  given short name wins, as in Node 26.13.1. A short string option
  consumes its remaining characters. A short boolean option permits
  another flag in the same argument.
  By default `strict` is true and `allowPositionals` is the inverse of
  `strict`. Strict mode rejects unknown flags with `ERR_PARSE_ARGS_UNKNOWN_OPTION`.
  A missing value or a separate ambiguous option-like value gives
  `ERR_PARSE_ARGS_INVALID_OPTION_VALUE`. Use an inline value for the latter.
  Outside strict mode, unknown flags and flags missing a required value
  yield the text `true` unless they supply an inline value.
  Disallowed positionals give `ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL`.
  The result owns its positionals and text arrays. `multiple: true` keeps
  all occurrences. A present boolean contributes `"true"`. An absent
  option has no entry unless it has a text default.
- `stripVTControlCharacters` removes ANSI escape sequences; `toUSVString` returns the input because all Tsonic strings already consist of Unicode scalars.
- No import-time work; no I/O; errors are `Error` values whose message starts with the Node code.

### Omissions

- `util.inspect` for arbitrary objects, `util.inspect.custom` and `%`-formatting of arbitrary values (`%j` included): arbitrary reflective object shapes and JSON are outside the form; the three `inspect` overload families accept text, bytes and numbers.
- `util.types` predicates: no module is offered; see `docs/host/util-types.md` for why no platform object kind can cross the form.
- `util.promisify`, `util.callbackify` and `util.deprecate`: they rewrite arbitrary-arity Node-style callbacks and return function values with preserved argument lists; Tsonic functions are typed and this library already uses `Task<T>`, so callers use the module's task form directly. Offering them only for zero-argument functions would be an artificial limitation and a generic callback-shape form would need untyped `Unknown` arguments.
- `util.getSystemErrorName`/`getSystemErrorMessage`, `util.inherits`, `util.aborted`, `util.log`, `util.debuglog` and `util.getCallSites`: error names and prototype/debug helpers are platform or tooling specific.
- `util.parseArgs` defaults of boolean type or array type and non-text values: the portable result is text; defaults are text or `null` and callers convert booleans themselves (a present boolean flag is `"true"`).

### Tests

The installed programs under `contract/cases/util` cover argument parsing
and defaults, environment input, typed inspection, numeric substitution,
slices, styling, Unicode encoding and streaming decode. Test invalid option types, errors from strict argument parsing and import without side effects.

### Portable policy and host operations

The shared formatter sends the field code and text to `numericField` in
`src/util/inspect.ts`. JavaScript uses `Number` for a complete value with `%d`, `Number.parseInt`
for an integer prefix with `%i` and `Number.parseFloat` for a floating-point
prefix with `%f`. Mojo
uses `float64.parse` for all three codes and drops the fraction for `%i`.

`src/util/args.ts` and `src/util/format.ts` implement parseArgs and
formatting in Tsonic. Incremental decoding retains incomplete input until
a flush. styleText applies the requested styles in order, rejecting an
unknown name with ERR_INVALID_ARG_VALUE. parseEnv produces a fresh map,
with the last occurrence of a name winning. Test streaming UTF-8, empty
input, invalid styles, quoted values, duplicates and comments. The native adapters supply the operations listed above.

The decoder and style adapters use `coded` from `src/events/transport.mjs`. Check a fatal decoder flush, encodings
with aliases, incomplete placeholders and strict prefix byte comparisons.

The platform module imports `./codec.js` for the Node decoder, styles
and environment grammar. Keep the decoder handle across chunks. Read its
three properties directly through the reader. Copy only the selected
input bytes or style names. Convert the returned entry list to a fresh
map. Keep coded failures. Encode with `text.toBytes()`. Write whole
scalars with `common:text/codecs.TextEncoder.encodeInto`. Convert the
written byte count with `at8` and `offset16`. Reject a split boundary.
Keep the local result class because its read count measures UTF-16.
Test empty, short and exact subranges with an emoji and guards.

### Files of util

- `contract/cases/util/relaxed.out`, `contract/cases/util/relaxed.ts`
- `contract/cases/util/args.out`, `contract/cases/util/args.ts`
- `contract/cases/util/defaults.out`, `contract/cases/util/defaults.ts`
- `contract/cases/util/labels.out`, `contract/cases/util/labels.ts`
- `contract/cases/util/legacy.out`, `contract/cases/util/legacy.ts`
- `contract/cases/util/env.out`, `contract/cases/util/env.ts`
- `contract/cases/util/format.out`, `contract/cases/util/format.ts`
- `contract/cases/util/inspect.out`, `contract/cases/util/inspect.ts`
- `contract/cases/util/records.out`, `contract/cases/util/records.ts`
- `contract/cases/util/slices.out`, `contract/cases/util/slices.ts`
- `contract/cases/util/text.out`, `contract/cases/util/text.ts`
- `src/util.ts`
- `src/util/args.ts`
- `src/util/format.ts`
- `src/util/inspect-host.js`, `src/util/inspect-host.d.ts`, `src/util/inspect.ts`
- `src/util/options.ts`
- `src/util/codec.js`, `src/util/codec.d.ts`, `src/util/platform.ts`
