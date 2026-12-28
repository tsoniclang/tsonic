# js:uri

The shared source file `src/uri/component.ts` owns `encodeURIComponent` and `decodeURIComponent`. See [scope](../scope.md) for their declarations.

```ts
export function encodeURI(text: string): string;
export function decodeURI(text: string): string;

export function escape(text: string): string;
export function unescape(text: string): string;
```

**Behavior.** `encodeURI` and `decodeURI` follow JavaScript URI rules:
`encodeURI` leaves unreserved characters and `; , / ? : @ & = + $ #`
unchanged. `decodeURI` decodes percent escapes except those standing for those
reserved characters. Malformed escapes or invalid UTF-8 throw `Error` exactly
as `decodeURIComponent` already does. `escape` and `unescape` implement the
legacy UTF-16 escaping rules. They are included because Node exposes the
names, and new code should use the URI functions.

**Ownership and errors.** Inputs and results are owned scalars or texts.
Nothing is retained and no function calls program code. `decodeURI` and `decodeURIComponent` reject malformed escapes.
Legacy `unescape` leaves unrecognized escapes literal. A valid surrogate
pair produces one scalar. An isolated surrogate fails with `URI malformed`
because Tsonic text contains only scalar values.


**JavaScript implementation.** The native operations for whole URIs
and legacy escapes invoke their platform functions on the program thread.
They do not retain inputs or call the program. The encoder accepts scalar
text and can fail at the host output limit. Decoding and unescaping report the errors
above. The two component operations use Tsonic. They share the conversion
of result bytes to text. The encoder produces ASCII and the decoder
can produce invalid UTF-8, which this conversion rejects. Check reserved characters,
invalid escapes, paired and isolated surrogates, and component round trips.

### Files of uri

- `contract/cases/uri/address.out`, `contract/cases/uri/address.ts`
- `contract/cases/uri/decode.out`, `contract/cases/uri/decode.ts`
- `contract/cases/uri/encode.out`, `contract/cases/uri/encode.ts`
- `src/uri/component.ts`
- `src/uri.mjs`, `src/uri.rules.json`, `src/uri.ts`
