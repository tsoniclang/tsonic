## node:os

Product tree:

    src/os.ts        public node:os
    src/os/values.ts  owned snapshots
    src/os/host.js, src/os/host.d.ts    calls missing from descriptions
    docs/host/os.md

Use the described module for exact calls. A native call is needed for dynamic result keys.

```ts
export class CpuInfo {
    constructor(model: string, speedMhz: uint32, timesUserMs: float64, timesNiceMs: float64, timesSysMs: float64, timesIdleMs: float64, timesIrqMs: float64);
    readonly model: string;
    readonly speedMhz: uint32;
    readonly timesUserMs: float64;
    readonly timesNiceMs: float64;
    readonly timesSysMs: float64;
    readonly timesIdleMs: float64;
    readonly timesIrqMs: float64;
}

export class NetworkAddress {
    constructor(address: string, netmask: string, family: string, mac: string, internal: boolean, scopeId: uint32 | null);
    readonly address: string;
    readonly netmask: string;
    readonly family: string;
    readonly mac: string;
    readonly internal: boolean;
    readonly scopeId: uint32 | null;
}

export class NetworkInterface {
    constructor(name: string, addresses: owned<NetworkAddress[]>);
    readonly name: string;
    readonly addresses: NetworkAddress[];
}

export class UserInfo {
    constructor(username: string, uid: int32, gid: int32, shell: string | null, homedir: string);
    readonly username: string;
    readonly uid: int32;
    readonly gid: int32;
    readonly shell: string | null;
    readonly homedir: string;
}

export class OsConstants {
    constructor(signals: owned<Map<string, int32>>, errno: owned<Map<string, int32>>, priority: owned<Map<string, int32>>);
    readonly signals: Map<string, int32>;
    readonly errno: Map<string, int32>;
    readonly priority: Map<string, int32>;
}

export function EOL(): string;
export function arch(): string;
export function availableParallelism(): uint32;
export function cpus(): CpuInfo[];
export function devNull(): string;
export function endianness(): string;
export function freemem(): int64;
export function getPriority(): int32;
export function getPriority(pid: int32): int32;
export function setPriority(priority: int32): void;
export function setPriority(pid: int32, priority: int32): void;
export function homedir(): string;
export function hostname(): string;
export function loadavg(): float64[];
export function machine(): string;
export function networkInterfaces(): NetworkInterface[];
export function platform(): string;
export function release(): string;
export function tmpdir(): string;
export function totalmem(): int64;
export function type(): string;
export function uptime(): float64;
export function userInfo(): UserInfo;
export function version(): string;
export function constants(): OsConstants;
```

### Behavior and contract

- Both `setPriority` overloads accept `int32` values from −20 through 19 inclusive. Other values fail with `ERR_OUT_OF_RANGE`. Omitted pid means this process. Check the range before changing anything and preserve native permission and missing-process errors. Test reading this process, an invalid priority and a missing pid without changing the test runner priority.

- All functions read the live platform when called. Nothing is cached at import. `EOL` and `constants` are functions for the same reason.
- `cpus` returns a copy per call; the order is that of the platform. `times*` are milliseconds as `float64`. `speedMhz` is the platform's reported speed, `0` when unknown; a value beyond `uint32` (`4294967295`) fails with `ERR_OUT_OF_RANGE` instead of clamping or wrapping.
- `networkInterfaces` flattens the platform map into `NetworkInterface` values sorted by name; each `addresses` list preserves platform order. Iterate the addresses of each own key of a single Node snapshot. Check a priority write by setting the test process to its current priority. IPv6 `scopeId` is `uint32` or `null` when absent. `family` is `"IPv4"` or `"IPv6"`.
- `totalmem`/`freemem` are bytes as `int64`. A platform value beyond `9007199254740991` fails with `ERR_OUT_OF_RANGE`, never rounded silently.
- `loadavg` differs by platform: Windows always has `[0,0,0]`. Always exactly three entries.
- `endianness()` is `"BE"` or `"LE"`. `devNull()` is the platform null device path. `userInfo()` returns `shell: null` when the platform has no shell field; `uid`/`gid` are `-1` on platforms without numeric identities (Windows), matching Node's values where present.
- `constants()` copies the three Node constant maps into Tsonic `Map<string, int32>`. Numeric values outside `int32` fail with `ERR_OUT_OF_RANGE`; unknown keys are absent, never `0`. The `OsConstants` constructor takes ownership of these fresh maps. Its fields are independent of the platform.
- `tmpdir()` returns the directory Node resolves, including `TMPDIR`/`TEMP` environment overrides.
- Errors are the platform's, with code at the start. Functions that cannot fail on a given platform do not invent failures.

### Omissions

- `os.machine` on unsupported runtimes is still returned as text from Node; no extra fallback is added.
- `os.networkInterfaces()` raw address objects with Node-specific `cidr`: `cidr` is derivable from `address` and `netmask`, so it is omitted rather than storing redundant text.
- Any raw namespace object: omitted as platform metadata outside the portable form.

### Required scenarios for `contract/cases/os`

`os-eol-nonempty`, `os-arch-platform-type`, `os-available-parallelism-positive`, `os-cpus-shape`, `os-cpus-times-nonnegative`, `os-cpus-speed-range`, `os-network-interfaces-shape`, `os-network-interfaces-copy`, `os-tmpdir-exists`, `os-homedir-nonempty`, `os-hostname-nonempty`, `os-memory-positive`, `os-loadavg-three`, `os-userinfo-shape`, `os-constants-known-signal`, `os-constants-maps-copy`, `os-devnull`, `os-endianness-value`, `os-version-release`, `os-no-import-side-effect`.

### Files of os

- `contract/cases/os/host-snapshots.out`, `contract/cases/os/host-snapshots.ts`
- `contract/cases/os/records.out`, `contract/cases/os/records.ts`
- `contract/cases/os/values.out`, `contract/cases/os/values.ts`
- `src/os/host.js`, `src/os/host.d.ts`, `src/os.ts`
- `src/os/values.ts`
