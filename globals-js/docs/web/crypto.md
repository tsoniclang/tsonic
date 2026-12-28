## js:crypto

Export crypto and SubtleCrypto here and from js:globals. The namespace
class has no public constructor. SubtleCrypto is stateless.

```ts
export class crypto {
    static subtle(): SubtleCrypto;
}

export class SubtleCrypto {
    digest(algorithm: string, data: owned<uint8[]>): Task<uint8[]>;
}
```

### Digest

For example `await crypto.subtle().digest("SHA-256", move(bytes))`
returns a new 32-byte list. Accept only SHA-1, SHA-256, SHA-384 and
SHA-512, ignoring case. Reject another name with ERR_INVALID_ARG_VALUE
before calling common:hash/digest. Keep the input owned by the task.
Propagate system and engine failures. No other subtle operation or
key type is public.

### Checks

Check the empty SHA-256 digest, the four approved names, mixed case and rejection of invalid names. Use the shared digest vectors in common.

### Files of crypto

- `contract/cases/crypto/bytes.out`, `contract/cases/crypto/bytes.ts`
- `contract/cases/crypto/digests.out`, `contract/cases/crypto/digests.ts`
- `src/crypto.ts`
