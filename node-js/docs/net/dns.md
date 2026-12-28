# node:dns

DNS lookups and record resolution. Node's callback forms become `Task` results with the same meanings; no callback is retained. This module owns `LookupAddress`, `LookupOptions`, the record classes, `ResolverOptions`, the `AnyRecord` union and `Resolver`; `node:dns/promises` imports these types from here and does not redeclare them. Lookup and resolution are asynchronous. Server and default-order accessors are synchronous. Only the module performs operating system lookup.

## node:dns

```ts
export class CaaRecord {
    constructor(critical: uint32, tag: string, value: string);
    readonly critical: uint32;
    readonly tag: string;
    readonly value: string;
}
export class NaptrRecord {
    constructor(flags: string, service: string, regexp: string, replacement: string, order: uint32, preference: uint32);
    readonly flags: string;
    readonly service: string;
    readonly regexp: string;
    readonly replacement: string;
    readonly order: uint32;
    readonly preference: uint32;
}
export class SoaRecord {
    constructor(nsname: string, hostmaster: string, serial: uint32, refresh: uint32, retry: uint32, expire: uint32, minttl: uint32);
    readonly nsname: string;
    readonly hostmaster: string;
    readonly serial: uint32;
    readonly refresh: uint32;
    readonly retry: uint32;
    readonly expire: uint32;
    readonly minttl: uint32;
}
export class LookupServiceResult {
    constructor(hostname: string, service: string);
    readonly hostname: string;
    readonly service: string;
}
export class ResolverOptions {
    constructor(timeout: int32, tries: uint32);
    readonly timeout: int32;
    readonly tries: uint32;
}
export class LookupAddress {
    constructor(address: string, family: int32);
    readonly address: string;
    readonly family: int32;
}

export class LookupOptions {
    constructor();
    family: int32 | null;
    hints: uint32 | null;
    order: string | null;
    verbatim: boolean | null;
}

export class MxRecord {
    constructor(priority: int32, exchange: string);
    readonly priority: int32;
    readonly exchange: string;
}

export class SrvRecord {
    constructor(name: string, port: uint32, priority: int32, weight: int32);
    readonly name: string;
    readonly port: uint32;
    readonly priority: int32;
    readonly weight: int32;
}

export class AnyARecord {
    constructor(address: string, ttl: uint32);
    readonly type: string;
    readonly address: string;
    readonly ttl: uint32;
}
export class AnyAaaaRecord {
    constructor(address: string, ttl: uint32);
    readonly type: string;
    readonly address: string;
    readonly ttl: uint32;
}
export class AnyCnameRecord {
    constructor(value: string);
    readonly type: string;
    readonly value: string;
}
export class AnyMxRecord {
    constructor(exchange: string, priority: int32);
    readonly type: string;
    readonly exchange: string;
    readonly priority: int32;
}
export class AnyNaptrRecord {
    constructor(flags: string, service: string, regexp: string, replacement: string, order: uint32, preference: uint32);
    readonly type: string;
    readonly flags: string;
    readonly service: string;
    readonly regexp: string;
    readonly replacement: string;
    readonly order: uint32;
    readonly preference: uint32;
}
export class AnyNsRecord {
    constructor(value: string);
    readonly type: string;
    readonly value: string;
}
export class AnyPtrRecord {
    constructor(value: string);
    readonly type: string;
    readonly value: string;
}
export class AnySoaRecord {
    constructor(nsname: string, hostmaster: string, serial: uint32, refresh: uint32, retry: uint32, expire: uint32, minttl: uint32);
    readonly type: string;
    readonly nsname: string;
    readonly hostmaster: string;
    readonly serial: uint32;
    readonly refresh: uint32;
    readonly retry: uint32;
    readonly expire: uint32;
    readonly minttl: uint32;
}
export class AnySrvRecord {
    constructor(name: string, port: uint32, priority: int32, weight: int32);
    readonly type: string;
    readonly name: string;
    readonly port: uint32;
    readonly priority: int32;
    readonly weight: int32;
}
export class AnyTxtRecord {
    constructor(entries: string[]);
    readonly type: string;
    readonly entries: string[];
}
export class AnyCaaRecord {
    constructor(critical: uint32, tag: string, value: string);
    readonly type: string;
    readonly critical: uint32;
    readonly tag: string;
    readonly value: string;
}
export class TlsaRecord {
    constructor(certUsage: uint32, selector: uint32, match: uint32, data: owned<uint8[]>);
    readonly certUsage: uint32;
    readonly selector: uint32;
    readonly match: uint32;
    readonly data: uint8[];
}
export class AnyTlsaRecord {
    readonly type: string;
    constructor(certUsage: uint32, selector: uint32, match: uint32, data: owned<uint8[]>);
    readonly certUsage: uint32;
    readonly selector: uint32;
    readonly match: uint32;
    readonly data: uint8[];
}
export type AnyRecord = AnyTlsaRecord | AnyARecord | AnyAaaaRecord | AnyCaaRecord | AnyCnameRecord | AnyMxRecord | AnyNaptrRecord | AnyNsRecord | AnyPtrRecord | AnySoaRecord | AnySrvRecord | AnyTxtRecord;

export class Resolver {
    constructor();
    constructor(options: ResolverOptions);
    setLocalAddress(ipv4: string): void;
    setLocalAddress(ipv4: string, ipv6: string): void;
    setServers(servers: string[]): void;
    getServers(): string[];
    cancel(): void;
    resolveCaa(hostname: string): Task<CaaRecord[]>;
    resolveNaptr(hostname: string): Task<NaptrRecord[]>;
    resolveTlsa(hostname: string): Task<TlsaRecord[]>;
    resolveSoa(hostname: string): Task<SoaRecord>;
    resolveAny(hostname: string): Task<AnyRecord[]>;
    resolve4(hostname: string): Task<string[]>;
    resolve6(hostname: string): Task<string[]>;
    resolveCname(hostname: string): Task<string[]>;
    resolveMx(hostname: string): Task<MxRecord[]>;
    resolveNs(hostname: string): Task<string[]>;
    resolvePtr(hostname: string): Task<string[]>;
    resolveSrv(hostname: string): Task<SrvRecord[]>;
    resolveTxt(hostname: string): Task<string[][]>;
    reverse(ip: string): Task<string[]>;
}

export function lookup(hostname: string): Task<LookupAddress>;
export function lookup(hostname: string, options: LookupOptions): Task<LookupAddress>;
export function lookupAll(hostname: string): Task<LookupAddress[]>;
export function lookupAll(hostname: string, options: LookupOptions): Task<LookupAddress[]>;
export function resolveCaa(hostname: string): Task<CaaRecord[]>;
export function resolveNaptr(hostname: string): Task<NaptrRecord[]>;
export function resolveTlsa(hostname: string): Task<TlsaRecord[]>;
export function resolveSoa(hostname: string): Task<SoaRecord>;
export function resolveAny(hostname: string): Task<AnyRecord[]>;
export function lookupService(address: string, port: uint32): Task<LookupServiceResult>;
export function resolve4(hostname: string): Task<string[]>;
export function resolve6(hostname: string): Task<string[]>;
export function resolveCname(hostname: string): Task<string[]>;
export function resolveMx(hostname: string): Task<MxRecord[]>;
export function resolveNs(hostname: string): Task<string[]>;
export function resolvePtr(hostname: string): Task<string[]>;
export function resolveSrv(hostname: string): Task<SrvRecord[]>;
export function resolveTxt(hostname: string): Task<string[][]>;
export function reverse(ip: string): Task<string[]>;
export function getServers(): string[];
export function setServers(servers: string[]): void;
export function setDefaultResultOrder(order: string): void;
export function getDefaultResultOrder(): string;
```

## node:dns/promises

```ts
export function lookup(hostname: string): Task<LookupAddress>;
export function lookup(hostname: string, options: LookupOptions): Task<LookupAddress>;
export function lookupAll(hostname: string): Task<LookupAddress[]>;
export function lookupAll(hostname: string, options: LookupOptions): Task<LookupAddress[]>;
export function resolveCaa(hostname: string): Task<CaaRecord[]>;
export function resolveNaptr(hostname: string): Task<NaptrRecord[]>;
export function resolveTlsa(hostname: string): Task<TlsaRecord[]>;
export function resolveSoa(hostname: string): Task<SoaRecord>;
export function resolveAny(hostname: string): Task<AnyRecord[]>;
export function lookupService(address: string, port: uint32): Task<LookupServiceResult>;
export function resolve4(hostname: string): Task<string[]>;
export function resolve6(hostname: string): Task<string[]>;
export function resolveCname(hostname: string): Task<string[]>;
export function resolveMx(hostname: string): Task<MxRecord[]>;
export function resolveNs(hostname: string): Task<string[]>;
export function resolvePtr(hostname: string): Task<string[]>;
export function resolveSrv(hostname: string): Task<SrvRecord[]>;
export function resolveTxt(hostname: string): Task<string[][]>;
export function reverse(ip: string): Task<string[]>;
export function getServers(): string[];
export function setServers(servers: string[]): void;
export function setDefaultResultOrder(order: string): void;
export function getDefaultResultOrder(): string;
```

`LookupAddress`, `LookupOptions`, `MxRecord`, `SrvRecord`, `Resolver`, `AnyRecord` and every `Any*Record` class are exported by `node:dns/promises` through re-export from `node:dns` (same types, one owner); the module exports the same functions with the same signatures.

## behavior

- `lookup` uses the system resolver (`getaddrinfo`); `lookupAll` returns every matching address in resolver order. `LookupOptions.family` is `4` or `6`. Both `0` and `null` accept either family. `LookupOptions.order` is `"verbatim"`, `"ipv4first"` or `"ipv6first"`; `null` uses the current default result order. `LookupOptions.hints` is the host resolver bit mask passed to the system lookup. Other family values, unknown order text and invalid hint values fail with `ERR_INVALID_ARG_VALUE`; `verbatim` selects resolver order versus IPv4-first or IPv6-first.
- `resolve*` queries DNS directly and does not consult the hosts file. `resolveTxt` returns one array of text chunks per TXT record, preserving grouping; a program joins chunks when one string is needed. `resolveAny` returns the closed union `AnyRecord[]`; each record copy has its `type` text and the fields of its record class. Only A and AAAA supply `ttl` seconds. A TLSA answer takes the bytes of its fresh native data buffer. `reverse` maps an IP to host names. All results are owned copies; no native address object is returned.
- `Resolver` starts with the system servers; its no-argument constructor initializes the default resolver fields, and the `ResolverOptions` constructor initializes every field from its two inputs. `ResolverOptions.timeout` is milliseconds and `ResolverOptions.tries` is the try count; Node validates both at construction and its error code is preserved. `setLocalAddress` selects the local IPv4 address and optional local IPv6 address for subsequent queries; an invalid address throws `ERR_INVALID_ARG_VALUE`. `setServers` validates synchronously and throws `ERR_INVALID_IP_ADDRESS` for an invalid entry; `getServers` returns a copy of normalized entries. `cancel()` rejects every outstanding task created by that resolver with `ECANCELLED` and leaves the resolver usable. Module-level `setServers`/`getServers` configure the shared system resolver list.
- `setDefaultResultOrder` accepts only `"verbatim"`, `"ipv4first"` and `"ipv6first"`; any other text throws `ERR_INVALID_ARG_VALUE`. `getDefaultResultOrder` returns the current value.
- Lookup and resolution return a `Task`; failures are in the task, never thrown after the call returns. Synchronous setters and constructors validate at the call. Lookup option errors fail the task.

## errors

Validation fails through the task for async operations and directly for synchronous ones. Codes include `ERR_INVALID_ARG_TYPE`, `ERR_INVALID_ARG_VALUE`, `ERR_OUT_OF_RANGE` or `ERR_INVALID_IP_ADDRESS`. Task failures preserve the platform code at the start of the text: `ENOTFOUND`, `EAI_AGAIN`, `EAI_FAIL`, `ENODATA`, `ECONNREFUSED`, `ETIMEOUT`, `ECANCELLED`, `ESERVFAIL`, `EREFUSED`, `EINVAL` or `ERR_INVALID_IP_ADDRESS`.

## omissions

| Name | Reason |
| --- | --- |
| callback signatures on `node:dns` | the form has no callback async API; `Task` is the single async result form. |
| DNS record types outside the closed `AnyRecord` union | the form has no open or dynamic record type; unknown record shapes cannot be represented without `Unknown` or an untyped record. |

## files and tests

`src/dns.ts` owns the operations. `src/dns/promises.ts` re-exports them.
`contract/cases/dns/localhost.ts` checks literal addresses. The record
client `contract/cases/dns/records.ts` uses an IPv4 loopback server in
`test/network/dns.mjs` with an ephemeral port. The runner closes the server after
the client exits, including on failure. The same loopback fixture supplies an ordered pair of TLSA records.
Verify both byte arrays in the order confirmed by Node. The lookup client
exercises a family of zero, a zero hint mask, all three orders and explicit
verbatim selection on a numeric address. No case requires a public DNS server.

Required checks for both entry points include the following.

- System lookup, family selection, hints and order, invalid options, service lookup and invalid reverse lookup.
- Server list round trips, invalid IP text, all three result orders and a rejected order.
- Record fields for CAA, NAPTR, SOA, grouped TXT and every variant of `AnyRecord`, including address TTLs.
- Resolver timeout, tries and local address validation. An unknown name reports `ENOTFOUND`. Cancellation reports `ECANCELLED` and leaves the resolver usable.
- The two imports share resolver and record types.

## JavaScript implementation

The system resolver builds the platform lookup options once per call.
The ANY converter preserves the source order and dispatches by record type.
NAPTR, SOA and TLSA each have a typed conversion for their fields.

The two providers use the same `src/dns.ts`, `src/dns/promises.ts` and
`src/dns/records.ts`. These own the overloads, the public resolver,
option snapshots, the default order check and the result classes.
`src/dns/platform.ts` adapts the result records and binds each operation
to its provider. Each raw query takes either one resolver or null for
the current default. The native adapter selects it at the call so
the two forms share record conversion, errors and ordering.

`lookup` and `lookupAll`
snapshot their option fields. In each task the system lookup validates
the family, order and platform-specific hint bits. The adapter takes
the code and message of the resulting Node error. Resolver construction
passes a timeout and a try count together or neither. Described
calls use bare `dns/promises` for exact types. A resolver instance owns
its server list. For the module-level list, `src/dns/platform-host.js` calls the live
methods of the default `dns/promises` export. Node replaces resolver-bound
methods when `setServers` runs. A captured named import can keep the
previous server list.

`src/dns/platform-host.d.ts` describes the bridge. It passes dense records to
Tsonic. Node supplies only the record types represented by `AnyRecord`. The
remaining arm after the other tags is TXT. A mixed answer can contain empty array slots and an untagged
TLSA record in Node. Skip the empty slots and recognize the TLSA fields
without changing answer order. Node stores the CAA value under the
tag name. Read this key even when the tag is application-defined.

For a CAA query, `resolveCaaNative` converts each raw answer to a
`CaaFields` value with named fields `critical`, `tag` and `value` before
the first Tsonic value copy. The declared Node value type names only
`critical`. A copy of that type loses the property whose key is the tag.
For an ANY query the raw answer remains an opaque handle until dispatch.
Use the same native field extraction in both paths, preserve answer order
and construct the public result classes in Tsonic.

`anyRecordType` and the typed field readers
extract strings, numbers, string arrays, bytes and address TTLs. Tsonic
constructs the record copies. The target converts Promises to tasks.

## ownership and cancellation

All inputs are text, booleans, integers or string arrays copied at the call. All results are owned arrays and value copies; no retained byte buffer and no handle to close. Module-level lookups have no owning handle and are not cancellable; `Resolver.cancel()` cancels the tasks owned by that resolver. Stopping to await a task on JavaScript does not cancel the work; use `Resolver.cancel()`.


### Additional record types

The resolver timeout and retry count apply to DNS queries. Local bind
addresses use the selected IP family. Order is verbatim, ipv4first or
ipv6first. Lookup hints are the host resolver mask. Preserve CAA tag names,
NAPTR order and preference and all SOA integer fields. Cover invalid family,
invalid order, a localhost service lookup, cancellation and synthetic records
through a local DNS fixture. Shared data classes for lookup, records, resolver options and the `AnyRecord` union live in `src/dns/records.ts`.

### Files of dns

- `contract/cases/dns/lookup-options.out`, `contract/cases/dns/lookup-options.ts`
- `contract/cases/dns/localhost.out`, `contract/cases/dns/localhost.ts`
- `contract/cases/dns/missing.out`, `contract/cases/dns/missing.ts`
- `contract/cases/dns/record-values.out`, `contract/cases/dns/record-values.ts`
- `contract/cases/dns/records.out`, `contract/cases/dns/records.ts`
- `src/dns.ts`
- `src/dns/platform-host.js`, `src/dns/platform-host.d.ts`, `src/dns/platform.ts`
- `src/dns/promises.ts`
- `src/dns/records.ts`
