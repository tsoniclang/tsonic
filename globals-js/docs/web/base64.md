# js:base64

```ts
export function atob(data: string): string;
export function btoa(data: string): string;
```

`atob` uses the standard alphabet of `common:text/base64`. Accept ASCII
white space and omitted padding. Reject the URL alphabet and bad padding.
Return one Latin-1 character per byte. For `btoa` require each input
scalar to fit in a byte and encode the resulting list with padding.
Keep `ERR_INVALID_CHARACTER` and the separate messages for invalid
Base64 and a scalar above U+00FF. Retain no inputs. Check empty inputs, whitespace,
the top of the byte range and both error paths.

### Files of base64

- `contract/cases/base64/latin1.out`, `contract/cases/base64/latin1.ts`
- `src/base64.ts`
