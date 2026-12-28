## node:assert

Product tree:

    src/assert.ts            public node:assert
    src/assert/strict.ts     public node:assert/strict
    docs/host/assert.md

Use only Tsonic operations. Both modules share the same implementations and defined failure messages.

```ts
export function assert(value: boolean): void;
export function assert(value: boolean, message: string | null): void;
export function ok(value: boolean): void;
export function ok(value: boolean, message: string | null): void;
export function equal(actual: int32, expected: int32): void;
export function equal(actual: int32, expected: int32, message: string | null): void;
export function equal(actual: string, expected: string): void;
export function equal(actual: string, expected: string, message: string | null): void;
export function equal(actual: Slice<uint8>, expected: Slice<uint8>): void;
export function equal(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
export function notEqual(actual: string, expected: string): void;
export function notEqual(actual: string, expected: string, message: string | null): void;
export function strictEqual(actual: Slice<uint8>, expected: Slice<uint8>): void;
export function strictEqual(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
export function strictEqual(actual: string, expected: string): void;
export function strictEqual(actual: string, expected: string, message: string | null): void;
export function strictEqual(actual: int32, expected: int32): void;
export function strictEqual(actual: int32, expected: int32, message: string | null): void;
export function notStrictEqual(actual: string, expected: string): void;
export function notStrictEqual(actual: string, expected: string, message: string | null): void;
export function deepStrictEqual(actual: string, expected: string): void;
export function deepStrictEqual(actual: string, expected: string, message: string | null): void;
export function deepStrictEqual(actual: Slice<uint8>, expected: Slice<uint8>): void;
export function deepStrictEqual(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
export function notDeepStrictEqual(actual: string, expected: string): void;
export function notDeepStrictEqual(actual: string, expected: string, message: string | null): void;
export function match(actual: string, pattern: string): void;
export function match(actual: string, pattern: string, message: string | null): void;
export function doesNotMatch(actual: string, pattern: string): void;
export function doesNotMatch(actual: string, pattern: string, message: string | null): void;
export function throws(callback: () => void): void;
export function throws(callback: () => void, message: string | null): void;
export function throwsCode(callback: () => void, code: string): void;
export function throwsCode(callback: () => void, code: string, message: string | null): void;
export function doesNotThrow(callback: () => void): void;
export function doesNotThrow(callback: () => void, message: string | null): void;
export function rejects(callback: owned<() => Task<void>>): Task<void>;
export function rejects(callback: owned<() => Task<void>>, message: string | null): Task<void>;
export function rejectsCode(callback: owned<() => Task<void>>, code: string): Task<void>;
export function rejectsCode(callback: owned<() => Task<void>>, code: string, message: string | null): Task<void>;
export function doesNotReject(callback: owned<() => Task<void>>): Task<void>;
export function doesNotReject(callback: owned<() => Task<void>>, message: string | null): Task<void>;
export function fail(): never;
export function fail(message: string | null): never;
export function ifError(error: string | null): void;
```

## node:assert/strict

Same module form with the strict names. It exports no default object and no duplicate class.

```ts
export function assert(value: boolean): void;
export function assert(value: boolean, message: string | null): void;
export function ok(value: boolean): void;
export function ok(value: boolean, message: string | null): void;
export function equal(actual: int32, expected: int32): void;
export function equal(actual: int32, expected: int32, message: string | null): void;
export function equal(actual: string, expected: string): void;
export function equal(actual: string, expected: string, message: string | null): void;
export function equal(actual: Slice<uint8>, expected: Slice<uint8>): void;
export function equal(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
export function notEqual(actual: string, expected: string): void;
export function notEqual(actual: string, expected: string, message: string | null): void;
export function strictEqual(actual: Slice<uint8>, expected: Slice<uint8>): void;
export function strictEqual(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
export function strictEqual(actual: string, expected: string): void;
export function strictEqual(actual: string, expected: string, message: string | null): void;
export function strictEqual(actual: int32, expected: int32): void;
export function strictEqual(actual: int32, expected: int32, message: string | null): void;
export function notStrictEqual(actual: string, expected: string): void;
export function notStrictEqual(actual: string, expected: string, message: string | null): void;
export function deepStrictEqual(actual: string, expected: string): void;
export function deepStrictEqual(actual: string, expected: string, message: string | null): void;
export function deepStrictEqual(actual: Slice<uint8>, expected: Slice<uint8>): void;
export function deepStrictEqual(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
export function notDeepStrictEqual(actual: string, expected: string): void;
export function notDeepStrictEqual(actual: string, expected: string, message: string | null): void;
export function deepEqual(actual: string, expected: string): void;
export function deepEqual(actual: string, expected: string, message: string | null): void;
export function deepEqual(actual: Slice<uint8>, expected: Slice<uint8>): void;
export function deepEqual(actual: Slice<uint8>, expected: Slice<uint8>, message: string | null): void;
export function notDeepEqual(actual: string, expected: string): void;
export function notDeepEqual(actual: string, expected: string, message: string | null): void;
export function match(actual: string, pattern: string): void;
export function match(actual: string, pattern: string, message: string | null): void;
export function doesNotMatch(actual: string, pattern: string): void;
export function doesNotMatch(actual: string, pattern: string, message: string | null): void;
export function throws(callback: () => void): void;
export function throws(callback: () => void, message: string | null): void;
export function throwsCode(callback: () => void, code: string): void;
export function throwsCode(callback: () => void, code: string, message: string | null): void;
export function doesNotThrow(callback: () => void): void;
export function doesNotThrow(callback: () => void, message: string | null): void;
export function rejects(callback: owned<() => Task<void>>): Task<void>;
export function rejects(callback: owned<() => Task<void>>, message: string | null): Task<void>;
export function rejectsCode(callback: owned<() => Task<void>>, code: string): Task<void>;
export function rejectsCode(callback: owned<() => Task<void>>, code: string, message: string | null): Task<void>;
export function doesNotReject(callback: owned<() => Task<void>>): Task<void>;
export function doesNotReject(callback: owned<() => Task<void>>, message: string | null): Task<void>;
export function fail(): never;
export function fail(message: string | null): never;
export function ifError(error: string | null): void;
```

### Behavior and contract

- Every assertion returns normally on success and throws a language `Error` on failure. A null or empty `message` uses Node's generated message; the thrown text is prefixed with `ERR_ASSERTION: ` (and the Node-generated or supplied message follows) so every failure begins with the code, matching the library error rule. `fail(null)` / `fail(message)` always throws and is typed `never`; `ifError(null)` returns and any text throws with `ERR_ASSERTION: ` and that text. Node's structured error fields (`actual`, `expected`, `operator`, `generatedMessage`) are not exposed as a class.
- Text comparisons use exact code-unit comparison; `equal` and `strictEqual` are the same for texts, `notEqual` and `notStrictEqual` their negation. `strictEqual` compares `int32` identity because a single text signature cannot compare typed numbers. `equal` and `deepStrictEqual` compare byte content and report the first differing index in the generated message. `deepStrictEqual` compares whole texts; object graph comparison is omitted, so structured values are compared field by field or via bytes. The `assert/strict` `equal` is `strictEqual`, its `notEqual` is `notStrictEqual`, its `deepEqual` is `deepStrictEqual`, and its byte forms are `equal`/`deepEqual` with the same rules.
- `match`/`doesNotMatch` use a `RegExp` built from the supplied pattern text with no flags; a malformed pattern fails with `ERR_INVALID_ARG_VALUE` (the wrapper catches the RegExp construction failure and throws the coded error). No RegExp handle is public. `throws`/`doesNotThrow` run the callback synchronously during the call; `throws` fails with `ERR_ASSERTION` when no error is thrown; `throwsCode` requires the thrown error's text to start with the given code. `doesNotThrow` returns on normal completion and fails with `ERR_ASSERTION` when the callback throws.
- `rejects`/`doesNotReject` take an `owned` callback and return `Task<void>`; the callback is retained until the task settles and is called once. A synchronous throw from the callback is handled as a rejection inside the task; the call never throws before returning the task. `rejects` requires the task to fail and fails with `ERR_ASSERTION` if it resolves; `rejectsCode` requires the failure text to start with the code. `doesNotReject` requires the task to resolve. No timer is created by the wrapper.
- The module has no callable default export and runs nothing at import; no I/O is performed. `node:assert/strict` shares the same behavior and error code.

### Omissions

- `assert.AssertionError` as a thrown platform class or as a constructible value class: Tsonic failures are `Error` with coded text; the public form does not expose platform exception classes. The `actual`, `expected`, `operator`, `generatedMessage`, `cause` and `diff` fields are therefore omitted; the code and generated/supplied message are in the error text.
- `assert.throws`/`doesNotThrow` with an error class, validation predicate, options object or validation object; `assert.rejects` with a validation object: class identity and arbitrary predicate/object shapes are not in the portable form; the callback form and `throwsCode`/`rejectsCode` cover code checks.
- `assert.deepStrictEqual`/`partialDeepStrictEqual` on arbitrary objects, Maps, Sets, Dates and typed arrays: reflection is omitted; texts and bytes are compared.
- `assert.match` with RegExp flags or an existing RegExp handle: the form takes pattern text only and builds an unflagged matcher.
- `assert.strict` default export object, `assert.callback`/`assert.callbackify` promise helpers and `assert.partialDeepStrictEqual`: not part of the named-function module form.
- The form has no public error class or validation options, so neither `AssertionErrorOptions` nor `AssertOptions` has a public consumer.

### Tests

The installed clients are `contract/cases/assert/synchronous.ts`, `contract/cases/assert/overloads.ts` and
`contract/cases/assert/rejections.ts`. Required checks include the following.

- Exercise true and false assertions, supplied, empty and null messages,
  generated text, the error code prefix, `fail` and both `ifError` paths.
- Compare equal and unequal texts, numbers and byte sequences. Check the
  first differing byte, including a shorter prefix, deep comparisons,
  negation and the strict aliases. Diagnostic text quotes single quotes,
  backslashes, tabs, line feeds and carriage returns. Preserve Unicode
  characters directly, without decoding their scalar values again.
- Match, fail to match and reject malformed patterns.
- Check normal return and failure for `throws`, `doesNotThrow`, `rejects`
  and `doesNotReject`. Include synchronous callback failure in a task,
  matching and mismatched error codes and strict rejection checks.
- Check that importing either module leaves the program unchanged.

### Files of assert

- `contract/cases/assert/overloads.out`, `contract/cases/assert/overloads.ts`
- `contract/cases/assert/rejections.out`, `contract/cases/assert/rejections.ts`
- `contract/cases/assert/synchronous.out`, `contract/cases/assert/synchronous.ts`
- `src/assert.ts`
- `src/assert/strict.ts`
