## js:text

### Text encoding and decoding

Use `s.toBytes()` for an owned UTF-8 list and `encodeInto` for an existing destination. A decoder accepts standard labels and legacy labels such as Shift_JIS. Decode an incomplete lead byte with the stream flag set, then pass the remaining bytes to the same decoder. A final empty call flushes retained state. Invalid labels produce ERR_INVALID_ARG_VALUE. Fatal decoding failures produce ERR_ENCODING_INVALID.

```ts
export class TextEncoder {
    constructor();
    readonly encoding: string;
    encodeInto(text: string, destination: mut<Slice<uint8>>): TextEncodeIntoResult;
}

export class TextEncodeIntoResult {
    constructor(read: uint32, written: uint32);
    readonly read: uint32;
    readonly written: uint32;
}

export class TextDecoderOptions {
    constructor();
    fatal: boolean | null;
    ignoreBOM: boolean | null;
}

export class TextDecodeOptions {
    constructor();
    stream: boolean | null;
}

export class TextDecoder {
    constructor();
    constructor(label: string);
    constructor(label: string, options: TextDecoderOptions);
    readonly encoding: string;
    readonly fatal: boolean;
    readonly ignoreBOM: boolean;
    decode(this: mut<TextDecoder>): string;
    decode(this: mut<TextDecoder>, input: Slice<uint8>): string;
    decode(
        this: mut<TextDecoder>,
        input: Slice<uint8>,
        options: TextDecodeOptions
    ): string;
}
```

**Behavior.** `TextEncoder` always encodes UTF-8. Use `text.toBytes()` for an owned byte array. `encodeInto` writes as many complete UTF-8 bytes as fit in
`destination` without resizing it and returns the UTF-16 code units read and
bytes written. It never splits a code point across the end. `TextDecoder`
uses UTF-8 by default. A program for every target can use UTF-8, UTF-16LE,
UTF-16BE and windows-1252 with their Encoding Standard labels. JavaScript
also accepts other labels supported by the host. The `encoding` field
returns the canonical name. `decode()`
with no input finishes a streaming decoder and returns any remaining text.
With `stream: true`, trailing incomplete bytes are kept for the next call.
With `stream` false or absent, incomplete trailing bytes fail or become
replacement characters according to `fatal`. `fatal` defaults false and
`ignoreBOM` false. The BOM is stripped unless `ignoreBOM` is true. Every
`decode` overload changes the decoder's streaming state and therefore requires
`this: mut<TextDecoder>`.

**Ownership and errors.** `TextEncoder` stores only the encoding label. `TextDecoder` holds a
platform decoder with streaming state between calls and changes it through
`this: mut<TextDecoder>`. Neither has a platform close operation, so no close
duty or finalizer is added. Byte inputs are `Slice<uint8>` used only during
the call and never retained. Results are owned `uint8[]` or `string`. Unknown
labels and invalid options fail with `ERR_INVALID_ARG_VALUE`. With
`fatal: true` invalid input fails with `ERR_ENCODING_INVALID`.

**JavaScript implementation.** Encode with `text.toBytes()`. Write complete
characters with `common:text/codecs.TextEncoder.encodeInto` directly into
the caller's subrange. Convert its written byte count to a position with
`at8`. Reject a split boundary. Use `offset16` for the read count of the
local result. Test short and exact supplementary characters with guards.
The explicit import of `./text/codec.js` provides the host decoder and its error
mapping. Read the three properties on its handle. Keep that object for the
stream. Copy the selected input only. A flush supplies no input.

**Omissions.** `TextEncoderStream` and `TextDecoderStream` are omitted until
streams can carry typed text chunks. `streams.md` defines concrete byte-only
web streams, so adding text stream classes would introduce duplicate stream
ownership or open generic chunks. Programs combine `text.toBytes()` or
`TextDecoder.decode` with byte streams. Direct access to internal decoder state
is not exposed.

Passing a fresh options record gives the same two false flags as the
argument-free constructor. The decoder-properties client checks the flags
and the resulting handling of an invalid sequence and a byte order mark.

**Installed clients.** `contract/cases/text` contains `decoder-properties.ts`, `encode-into.ts`, `encoder-properties.ts`, `invalid.ts`, `range.ts`, `stream.ts`.

**Required checks.** encode ascii, encode utf8 multibyte, encode into short
buffer, encode into full buffer, decode utf8, decode bom, decode stream split,
decode fatal invalid, decode replacement, bad label and an incomplete
suffix with a fresh options object.

### Files of text

- `contract/cases/text/decoder-properties.out`, `contract/cases/text/decoder-properties.ts`
- `contract/cases/text/encode-into.out`, `contract/cases/text/encode-into.ts`
- `contract/cases/text/encoder-properties.out`, `contract/cases/text/encoder-properties.ts`
- `contract/cases/text/invalid.out`, `contract/cases/text/invalid.ts`
- `contract/cases/text/range.out`, `contract/cases/text/range.ts`
- `contract/cases/text/stream.out`, `contract/cases/text/stream.ts`
- `src/text/codec.js`, `src/text/codec.d.ts`, `src/text.ts`
