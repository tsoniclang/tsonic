## js:crypto

Export crypto and SubtleCrypto here and from js:globals. The namespace
class has no public constructor. SubtleCrypto is stateless.

```ts
export class crypto {
    static subtle(): SubtleCrypto;
    static getRandomValues(bytes: mut<Slice<uint8>>): void;
    static randomUUID(): string;
}

export class SubtleCrypto {
    digest(algorithm: string, data: owned<uint8[]>): Task<uint8[]>;
}
```

### Randomness and digest

The JavaScript provider uses Node randomBytes and randomUUID through
its own node-types/crypto.d.ts. The native provider calls common:random
and common:hash/random. See [common §§4 and 8](../../../common/LLD-crypto.md).
Fail with ERR_INVALID_ARG_VALUE before writing if a request exceeds
65536 bytes. Check the returned length before copying a JavaScript
result to the selected slice. Preserve the rest of the list.

For example `await crypto.subtle().digest("SHA-256", move(bytes))`
returns a new 32-byte list. Accept only SHA-1, SHA-256, SHA-384 and
SHA-512, ignoring case. Reject another name with ERR_INVALID_ARG_VALUE
before calling common:hash/digest. Keep the input owned by the task.
Propagate system and engine failures. No other subtle operation or
key type is public.

### Checks

Use the installed client of js:globals for quota, UUID shape and the
empty SHA-256 digest. Check the four approved names, mixed case and
a rejected name through js:crypto. Remove generated key and cipher
fixtures and their runner. The shared digest vectors remain in common.

### Files of crypto

- `contract/cases/crypto/bytes.out`, `contract/cases/crypto/bytes.ts`
- `contract/cases/crypto/digests.out`, `contract/cases/crypto/digests.ts`
- `src/crypto.ts`
- `src/crypto/random.ts`
