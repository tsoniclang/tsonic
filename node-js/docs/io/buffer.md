# node:buffer

## node:buffer

```ts
export class Buffer {
    private constructor();
    static alloc(size: uint32, fill: uint8): uint8[];
    static alloc(size: uint32): uint8[];
    static from(text: string, encoding: string): uint8[];
    static from(text: string): uint8[];
    static from(data: Slice<uint8>): uint8[];
    static byteLength(text: string, encoding: string): uint32;
    static byteLength(text: string): uint32;
    static concat(chunks: Slice<uint8[]>): uint8[];
    static compare(a: Slice<uint8>, b: Slice<uint8>): int32;
    static equals(a: Slice<uint8>, b: Slice<uint8>): boolean;
}
export function isAscii(data: Slice<uint8>): boolean;
export function isUtf8(data: Slice<uint8>): boolean;
export function transcode(source: Slice<uint8>, from: string, to: string): uint8[];
export function maxLength(): uint64;
export function stringMaxLength(): uint32;
```

### Values and failures

Buffer is a namespace of static operations on ordinary bytes. It has no
instances. All arrays returned belong to the caller. Synchronous inputs
are lent only for the call. `Buffer.from` recognizes the case-insensitive
encodings and aliases from [StringDecoder](string_decoder.md), with empty
text selecting UTF-8. An unknown name gives ERR_UNKNOWN_ENCODING.
`byteLength` uses UTF-8 for an unknown name. `transcode` follows Node for
both names and bytes. Empty input gives empty output even for unrecognized
names. Nonempty input uses ASCII, UTF-8, UTF-16LE and Latin-1 and their
aliases. Prefix the native ICU message with its code, including
U_ILLEGAL_ARGUMENT_ERROR for a non-text encoding or unknown name and
U_INVALID_CHAR_FOUND for malformed input. Compare
in byte order and report -1, 0 or 1. Concat preserves order. Allocation
defaults to zero fill. The allocation limit follows the representable count
and the host. Out-of-range sizes fail with ERR_OUT_OF_RANGE. Uninitialized
memory and the host Buffer prototype have no Tsonic value-level contract.

### JavaScript implementation

The Tsonic module owns allocation, comparison, copying with list spread,
encoding validation and the public concatenation operation. It calls
`joinBytes(parts: Slice<uint8[]>): uint8[]` from `src/text/join.ts`.
Use the supplied slice bounds, sum byte lengths and reject a total
above either the language or host limit with ERR_OUT_OF_RANGE.
Call Node Buffer.concat with that total, keeping all bytes in order.
Inputs are borrowed only during the call. The result owns its bytes.
This stateless operation can run on any thread. The native buffer
module adapts the platform codecs, predicates and constants. Byte length and transcoding take the original names.
The caller owns every returned byte array. For encoding, transcoding
and concatenation, the adapter transfers Node's fresh buffer directly.
The target takes a plain byte view over that buffer. JavaScript takes the low byte
of each UTF-16 code unit for Latin-1 and ASCII. Mojo takes the low byte
of each Unicode scalar. For U+1F600 those sequences are [61, 0] and [0].
Explicit UTF-16LE produces [61, 216, 0, 222] on both targets.
The installed platform cases check the lengths as well as the bytes.

### Cases

Cover each encoding and alias, malformed hex, base64 and UTF-8, valid and
invalid transcodes, empty concat, a slice offset, ordering by differing bytes and prefixes, allocation and
independence after input mutation.

### Files of buffer

- `contract/cases/buffer/bytes.out`, `contract/cases/buffer/bytes.ts`
- `src/buffer.mjs`, `src/buffer.rules.json`, `src/buffer.ts`
- `src/buffer/encoding.ts`
- `src/text/join.mjs`, `src/text/join.rules.json`, `src/text/join.ts`
