## node:path

Product tree:

    src/path.ts              public node:path, host platform rules
    src/path/posix.ts        public node:path/posix, POSIX rules on every host
    src/path/win32.ts        public node:path/win32, Windows rules on every host
    src/path/parts.ts        the ParsedPath value shared by all three modules
    src/path/parsed.ts       internal conversion to the single ParsedPath of node:path
    docs/host/path.md

`src/path/parts.ts` and `src/path/parsed.ts` are listed in `tsonic.json` `internal`. No native file; all calls go to the described `path`, `path/posix` and `path/win32` functions over the bare names `"path"`, `"path/posix"`, `"path/win32"`. Every other path helper is a thin conversion in those files.

```ts
// node:path
export class ParsedPath {
    constructor(root: string, dir: string, base: string, ext: string, name: string);
    readonly root: string;
    readonly dir: string;
    readonly base: string;
    readonly ext: string;
    readonly name: string;
}

export function basename(path: string): string;
export function basename(path: string, suffix: string): string;
export function delimiter(): string;
export function dirname(path: string): string;
export function extname(path: string): string;
export function format(path: ParsedPath): string;
export function isAbsolute(path: string): boolean;
export function join(...parts: Slice<string>): string;
export function matchesGlob(path: string, pattern: string): boolean;
export function normalize(path: string): string;
export function parse(path: string): ParsedPath;
export function relative(from: string, to: string): string;
export function resolve(...parts: Slice<string>): string;
export function sep(): string;
export function toNamespacedPath(path: string): string;
```

## node:path/posix

Same exports and signatures as `node:path`; every operation uses POSIX rules on every host. It is the module `node:path/posix`, not a `posix` namespace object on `node:path`.

```ts
export { ParsedPath } from "../path";

export function basename(path: string): string;
export function basename(path: string, suffix: string): string;
export function delimiter(): string;
export function dirname(path: string): string;
export function extname(path: string): string;
export function format(path: ParsedPath): string;
export function isAbsolute(path: string): boolean;
export function join(...parts: Slice<string>): string;
export function matchesGlob(path: string, pattern: string): boolean;
export function normalize(path: string): string;
export function parse(path: string): ParsedPath;
export function relative(from: string, to: string): string;
export function resolve(...parts: Slice<string>): string;
export function sep(): string;
export function toNamespacedPath(path: string): string;
```

## node:path/win32

Same exports and signatures as `node:path`; every operation uses Windows rules on every host. It is the module `node:path/win32`, not a `win32` namespace object on `node:path`.

```ts
export { ParsedPath } from "../path";

export function basename(path: string): string;
export function basename(path: string, suffix: string): string;
export function delimiter(): string;
export function dirname(path: string): string;
export function extname(path: string): string;
export function format(path: ParsedPath): string;
export function isAbsolute(path: string): boolean;
export function join(...parts: Slice<string>): string;
export function matchesGlob(path: string, pattern: string): boolean;
export function normalize(path: string): string;
export function parse(path: string): ParsedPath;
export function relative(from: string, to: string): string;
export function resolve(...parts: Slice<string>): string;
export function sep(): string;
export function toNamespacedPath(path: string): string;
```

### Behavior and contract

- `join` and `resolve` each take zero or more text arguments through `...parts: Slice<string>`.
- `node:path` uses the host platform rules; `node:path/posix` and `node:path/win32` use those platform rules regardless of host. The three modules have identical exports and signatures. `delimiter()` is `":"` under POSIX rules and `";"` under Windows rules; `sep()` is `"/"` under POSIX rules and `"\\"` under Windows rules. Values are functions because a module runs nothing at import.
- `parse` returns a `ParsedPath` snapshot. `format(parse(x))` follows Node. Parsing strips a trailing separator from a non-root component and preserves repeated separators in the directory prefix. Under POSIX, `format(parse("a//b/"))` is `"a//b"` and `format(parse("/"))` is `"/"`.
- For POSIX `parse`, a single leading slash followed by `..` gives base `..`, name `.` and extension `.`, including after trimming trailing slashes. A relative `..` or a later `..` component has no extension. The standalone `extname` of `/..` remains empty.
- For Windows `parse`, two leading separators introduce a UNC root only with both server and share. Otherwise the first separator is the root. Preserve the separators before the last component in `dir`.
- `matchesGlob` returns Node's match result for the module's platform rules. The pattern text is passed unchanged to Node; the wrapper does not add its own glob parser and does not promise a particular validation code for malformed patterns. Invalid pattern syntax is whatever Node's `path.matchesGlob` returns or throws; a non-match is `false`.
- `toNamespacedPath` is identity under POSIX rules and applies Node's Windows namespaced-path conversion under Windows rules.
- `ParsedPath` has no platform fields and no methods; `format` accepts only this class. `parse` accepts only text.
- No operation reads file contents. Resolving a relative path uses the current directory. Empty and odd text follow Node (`dirname("")` is `"."`, `basename("a", "a")` is `""`, and a later absolute part in `join`/`resolve` follows Node's platform rules). No error is thrown for ordinary path text.

### Omissions

- `path.posix` and `path.win32` namespace properties on `node:path`: the same capability is provided as the subpath modules `node:path/posix` and `node:path/win32`, so no platform-namespace object or mixed-platform default is exposed.
- `path._makeLong` and other raw Node internals: not public operations.
- `Buffer` and `URL` path inputs: paths are text only.
- Glob pattern options, `PathObject`-shaped plain object results and `parse` fields not listed in `ParsedPath`: Node's `ParsedPath` has exactly these five fields.
- A `format(parse(x))` round-trip guarantee: Node can drop trailing separators.

### Tests

The installed clients under `contract/cases/path/` include `host-variants.ts`,
`variadic.ts`, `basename-whole.ts`, `join-absolute.ts`, `relative-equal.ts`
and `normalize.ts`. Exercise parsed fields, repeated and trailing separators,
glob matches and misses, namespaced paths, both variadic operations,
later absolute parts, equal relative paths and empty inputs. Check delimiters,
separators, absolute paths, drive roots and parsed parts under both rule sets
on every host. Import must have no side effects.
Run the suffixes containing a supplementary character against every
generated path in both platform suites. Node compares the suffix length
in UTF-16 units. A native provider using bytes can have a different
answer, for example `basename("///", "a😀")`.

### Files of path

- `contract/cases/path/basename-whole.out`, `contract/cases/path/basename-whole.ts`
- `contract/cases/path/basename.out`, `contract/cases/path/basename.ts`
- `contract/cases/path/extname.out`, `contract/cases/path/extname.ts`
- `contract/cases/path/host-variants.out`, `contract/cases/path/host-variants.ts`
- `contract/cases/path/join-absolute.out`, `contract/cases/path/join-absolute.ts`
- `contract/cases/path/join.out`, `contract/cases/path/join.ts`
- `contract/cases/path/normalize.out`, `contract/cases/path/normalize.ts`
- `contract/cases/path/platform-operations.out`, `contract/cases/path/platform-operations.ts`
- `contract/cases/path/relative-equal.out`, `contract/cases/path/relative-equal.ts`
- `contract/cases/path/relative.out`, `contract/cases/path/relative.ts`
- `contract/cases/path/variadic.out`, `contract/cases/path/variadic.ts`
- `src/path.ts`
- `src/path/parsed.ts`
- `src/path/parts.ts`
- `src/path/posix.ts`
- `src/path/win32.ts`
