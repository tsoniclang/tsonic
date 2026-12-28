# js:base64

```ts
export function atob(data: string): string;
export function btoa(data: string): string;
```

`atob` applies the host's forgiving Base64 decoder, including whitespace
handling, and yields Latin-1 text. `btoa` converts Latin-1 text to
Base64. Invalid encoded text and an input above U+00FF respectively
fail with `ERR_INVALID_CHARACTER`. The URL-safe alphabet is outside
these functions. The native calls run on the program thread, retain
nothing and never invoke program callbacks. Check empty inputs, whitespace,
the top of the byte range and both error paths.

### Files of base64

- `contract/cases/base64/latin1.out`, `contract/cases/base64/latin1.ts`
- `src/base64.mjs`, `src/base64.rules.json`, `src/base64.ts`
