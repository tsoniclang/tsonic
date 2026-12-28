## js:globals

### Date local time, constructors and formatting

An immutable `Date` stores one millisecond value.

```ts
export class Date {
    constructor();
    constructor(milliseconds: int64);
    constructor(year: int32, month: int32);
    constructor(year: int32, month: int32, day: int32);
    constructor(year: int32, month: int32, day: int32, hours: int32);
    constructor(year: int32, month: int32, day: int32, hours: int32, minutes: int32);
    constructor(year: int32, month: int32, day: int32, hours: int32, minutes: int32, seconds: int32);
    constructor(year: int32, month: int32, day: int32, hours: int32, minutes: int32, seconds: int32, milliseconds: int32);

    static now(): int64;
    static parse(text: string): int64 | null;
    static UTC(year: int32, month: int32, day: int32, hours: int32, minutes: int32, seconds: int32, milliseconds: int32): int64 | null;

    getTime(): int64;
    getFullYear(): int32;
    getMonth(): int32;
    getDate(): int32;
    getDay(): int32;
    getHours(): int32;
    getMinutes(): int32;
    getSeconds(): int32;
    getMilliseconds(): int32;
    getTimezoneOffset(): int32;
    getUTCFullYear(): int32;
    getUTCMonth(): int32;
    getUTCDate(): int32;
    getUTCDay(): int32;
    getUTCHours(): int32;
    getUTCMinutes(): int32;
    getUTCSeconds(): int32;
    getUTCMilliseconds(): int32;

    toISOString(): string;
    toUTCString(): string;
    toString(): string;
    toDateString(): string;
    toTimeString(): string;
    toLocaleString(): string;
    toLocaleString(locales: string): string;
    toLocaleString(locales: string, options: DateTimeFormatOptions): string;
    toLocaleDateString(): string;
    toLocaleDateString(locales: string): string;
    toLocaleDateString(locales: string, options: DateTimeFormatOptions): string;
    toLocaleTimeString(): string;
    toLocaleTimeString(locales: string): string;
    toLocaleTimeString(locales: string, options: DateTimeFormatOptions): string;
}
```

`DateTimeFormatOptions` is declared in `intl.md`.

**Behavior.** `new Date()` uses the current wall clock. The millisecond
constructor fails with `Error` prefix
`ERR_OUT_OF_RANGE` outside -8,640,000,000,000,000 to 8,640,000,000,000,000.
Local constructors interpret the parts in the host local timezone using the
platform's calendar rollover: a month outside 0-11 carries into the year and an
out-of-range day rolls to the neighboring month; omitted lower parts default to
day 1 and time 0. Years 0–99 are literal to match the ISO year. A resulting
millisecond value outside the supported range fails with `ERR_OUT_OF_RANGE`.
`Date.UTC` and `Date.parse` reject nonexistent dates and times with `null`
so callers can detect invalid input. `Date.parse` requires an explicit
zone for a time so the result is independent of the local zone. See
[the UTC rules](../design.md#5-date).
Local getters use the native local-time offset at that instant, including DST
transitions and platform-local historical zones; `getTimezoneOffset()` returns
minutes west of UTC (positive west, negative east). Because the host timezone
can change between calls, local getters are evaluated when called; the stored
milliseconds never change. `toISOString` keeps the existing ISO writer.
`toUTCString` uses the platform UTC text form. `toString`, `toDateString` and
`toTimeString` use the platform local text forms. `toLocale*` delegate to
the native Date locale methods with the same typed options as `Intl.DateTimeFormat`; without a locale the
platform default is used, and the result is plain text.

**Ownership and errors.** `Date` is a value class: it owns only an `int64` and
copies are independent; no handle or close duty exists. Local-time conversion
retains no input. Only the range failures above can fail; `toLocale*` fails
with `Error` for an invalid locale (platform message) or invalid option
(`ERR_INVALID_ARG_VALUE`) and leaves the Date unchanged.

The native locale methods use the same option error conversion as
`js:intl` and preserve Node's diagnostic text.

## Local construction and host operations

`src/date/range.ts` owns the host millisecond interval, the safe
wall-day bounds before multiplication, and the maximum signed year
width. A wall time may be one day outside the instant range when
the zone offset brings it back.

`src/date/local.ts` takes a fixed `int32[7]` from every local constructor. Use int64 for the
arithmetic and the floor division of `calendar.ts`. Carry months into
years before checking that the year fits int32. Apply `daysFrom` once
for that year and month. Add the day displacement and whole days carried
from the clock. A zone can move the result across either end of the Date
range. Exclude days farther than one day outside the range before
multiplying by milliseconds per day. Check the final instant with
`inRange` after resolving the zone.

`nativeLocalInstant(localMilliseconds: int64): int64` treats its input
as local calendar fields encoded on the UTC scale. Construct a platform
Date from the UTC fields, preserving years 0 through 99. For a wall time
just outside the UTC Date range, extract fields one day inside and adjust
the day. A platform time clip is represented by a value outside the
supported interval so the same range check rejects it. Choose the earlier
instant for a repeated wall time and advance through a missing one by
the duration of the gap.

`nativeLocalOffset(milliseconds: int64): int32` returns seconds east of
UTC. Subtract the UTC day and clock from the local day and clock at the
same instant. Account for the change of day across a month boundary.
Apply the exact offset for every local getter. Only `getTimezoneOffset`
returns minutes west of UTC, truncated toward zero. For Paris on
1874-12-07 at 18:40 UTC the local clock reads 18:49:21 and the minute
offset is −9.

`date.mjs` also supplies the clock and UTC and local text methods.
`date.rules.json` marks the scalar offset and instant calls as usable on
any thread. They construct local platform values, keep no input and
deliver invalid instants to the range check. Neither can raise. The
bounded text queries use the program thread. `date/iso.ts` owns strict
parsing and ISO writing. Calendar and clock fields have at most six digits. Read them directly
into an integer, with no temporary text or second parse. The optional
fraction takes one to nine digits. Keep the first three, padding shorter
fractions with zeros on the right to obtain milliseconds.
The calendar checks the month once before looking up its length.

**Omissions.** All mutating setters (`setTime`, `set*`, `setUTC*`) are omitted
because `Date` is immutable by design; use a new `Date` value. Legacy
`getYear`, `setYear`, `toGMTString` are omitted as Annex B aliases. Local
zone-less date-time parsing gives `null`.
`toJSON` is omitted with the JSON exclusion. No nanosecond or timezone
database API exists in JavaScript `Date`.


**Required checks.** local constructor, local constructor rollover, local
constructor year literal, local getters, timezone offset, date copy, utc string,
local string, locale format, out of range, parse zone less time.


`test/platform/date.mjs` generates a common installed client and one for the JavaScript limits and computes its control
with Node. Run it with `TZ=Europe/Paris` and `TZ=Europe/Dublin` on
29 March and 25 October 2026, with `TZ=Pacific/Apia` on 30 December
2011, in New York at the UTC epoch, and in UTC. Include the historical seconds, large positive and
negative carries, literal early years and both range boundaries.

### Files of date

- `contract/cases/date/constructors.out`, `contract/cases/date/constructors.ts`
- `contract/cases/date/fraction.out`, `contract/cases/date/fraction.ts`
- `contract/cases/date/host-date.out`, `contract/cases/date/host-date.ts`
- `contract/cases/date/limits.out`, `contract/cases/date/limits.ts`
- `contract/cases/date/locales.out`, `contract/cases/date/locales.ts`
- `contract/cases/date/overloads.out`, `contract/cases/date/overloads.ts`
- `contract/cases/date/parts.out`, `contract/cases/date/parts.ts`
- `contract/cases/date/text.out`, `contract/cases/date/text.ts`
- `src/date.mjs`, `src/date.rules.json`, `src/date.ts`
- `src/date/calendar.ts`
- `src/date/iso.ts`
- `src/date/local.ts`
- `src/date/range.ts`
