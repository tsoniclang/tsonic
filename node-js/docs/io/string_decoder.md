# node:string_decoder

## node:string_decoder

```ts
export class StringDecoder {
    constructor();
    constructor(encoding: string);
    write(this: mut<StringDecoder>, data: Slice<uint8>): string;
    end(this: mut<StringDecoder>): string;
    end(this: mut<StringDecoder>, data: Slice<uint8>): string;
}
```

### Form

UTF-8 is the default. Accept all Node encodings and their aliases,
case-insensitively, including utf8, utf-8, utf16le, utf-16le, ucs2, ucs-2,
base64, base64url, hex, ascii, latin1 and binary. Unknown encodings fail
with ERR_UNKNOWN_ENCODING. Inputs are read only for the call. Decode in
pieces, keep incomplete input in decoder state and flush it on end. Invalid
UTF-8 decodes with the replacement character. The decoder can be reused
after end. The platform fields and subclass protocol stay private.

### JavaScript implementation

`src/string_decoder.ts` uses the native decoder in the bare string_decoder
module. Where the reader omits an overload, `src/string_decoder.mjs` and
`src/string_decoder.rules.json` provide just the typed operation.

### Cases

Test split multibyte sequences, one byte at a time, empty writes, incomplete
input, reuse, every encoding and alias, a view of part of an array and an
unknown encoding. Compare against the native decoder.

### Files of string_decoder

- `contract/cases/string_decoder/partial.out`, `contract/cases/string_decoder/partial.ts`
- `src/string_decoder.mjs`, `src/string_decoder.rules.json`, `src/string_decoder.ts`
