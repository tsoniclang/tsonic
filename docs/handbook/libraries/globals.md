---
title: "Dates, URLs and timers"
description: "Use the JavaScript globals library for calculations, dates and web addresses. Choose between a timer callback and a wait in an async function."
spec: ["lld/16-our-libraries.md", "lld/09-concurrency.md", "lld/15-iteration-and-async.md"]
---

## Import a global name

The [globals package](../modules/packages.md) supplies common JavaScript operations. After installing `@tsonic/globals-js@0.1.0`, import a name from `js:globals`. Each operation keeps its JavaScript meaning unless the library documents a difference. For example, `Math.round` takes a tie towards positive infinity. Rounding −2.5 gives −2.

```ts {file="round.ts" prints="3\n-2\n"}
import { Math, console } from "js:globals";

export function main(): void {
    console.log(`${Math.round(2.5)}`);
    console.log(`${Math.round(-2.5)}`);
}
```

The same `Math` also comes from `js:math`. An [ambient module](../modules/packages.md) makes its exports available throughout the package, including files without imports.

```ts {file="distance.ts" call="distance()" gives="5"}
import { Math } from "js:math";

export function distance(): float64 {
    return Math.sqrt(3.0 * 3.0 + 4.0 * 4.0);
}
```

## Read a date

`Date.parse` returns a count of milliseconds since the start of 1970 in UTC, or `null`. Construct a date from that count to format it. A date on its own means midnight in UTC. A time needs an explicit zone. The suffix `Z` means UTC.

```ts {file="dates.ts" prints="2024-02-29T00:00:00.000Z\n2026-05-15T08:00:00.000Z\ninvalid\ninvalid\n"}
import { Date, console } from "js:globals";

function show(input: string): void {
    const time = Date.parse(input);
    if (time === null) {
        console.log("invalid");
        return;
    }
    const date = new Date(time);
    console.log(date.toISOString());
}

export function main(): void {
    show("2024-02-29");
    show("2026-05-15T10:00+02:00");
    show("2023-02-29");
    show("2026-05-15T10:00");
}
```

The last two calls show deliberate differences from JavaScript. A nonexistent day stays invalid. A time without a zone cannot silently take the computer's time zone. Years from 0 through 99 keep their written value.

## Build a link

The `URL` constructor accepts a path relative to a base address. Add a value through `searchParams` to encode spaces and punctuation. The change belongs to the same URL.

```ts {file="link.ts" call="search()" gives='"https://example.org/search?q=tea+%26+rice"'}
import { URL } from "js:globals";

export function search(): string {
    let url = new URL("../search", "https://example.org/shop/");
    url.searchParams().append("q", "tea & rice");
    return url.href();
}
```

## Run a timer

`setTimeout` takes a function and a delay in milliseconds. The delay sets when the callback becomes eligible. Other work can make the actual call later. A pending timer normally keeps this program alive after `main` returns.

```ts {file="wait.ts" prints="Started\nDone\n"}
import { setTimeout, console } from "js:globals";

export function main(): void {
    setTimeout((): void => { console.log("Done"); }, 1);
    console.log("Started");
}
```

## Cancel a timer

`setTimeout` returns a handle. Give that handle to `clearTimeout` to cancel a pending call.

```ts {file="cancel.ts" prints="Ready\n"}
import { setTimeout, clearTimeout, console } from "js:globals";

export function main(): void {
    const reminder = setTimeout((): void => {
        console.log("Still waiting");
    }, 1000);
    clearTimeout(reminder);
    console.log("Ready");
}
```

## Wait between attempts

If the next statement should wait, use `schedulerWait` from the [Node library](../modules/packages.md). It gives a task. This program checks for a report up to three times. It waits only between checks.

```ts {file="retry.ts" prints="Attempt 1\nAttempt 2\nReport ready\n"}
import { console } from "js:globals";
import { schedulerWait } from "node:timers/promises";

class Reports {
    private checks: int32;

    constructor() { this.checks = 0; }

    ready(this: mut<Reports>): boolean {
        this.checks += 1;
        return this.checks >= 2;
    }
}

async function waitForReport(): Task<boolean> {
    let reports = new Reports();
    for (let attempt = 1; attempt <= 3; attempt += 1) {
        console.log(`Attempt ${attempt}`);
        if (reports.ready()) return true;
        if (attempt < 3) await schedulerWait(1);
    }
    return false;
}

export async function main(): Task<void> {
    const ready = await waitForReport();
    console.log(ready ? "Report ready" : "Report unavailable");
}
```

## Names in the globals package

The first column names the module to import. The second groups its exports by subject. See the [library signatures](https://github.com/tsoniclang/globals-js/blob/main/docs/scope.md) for overloads and members.

| Module | Subject | Names |
| --- | --- | --- |
| `js:globals` | math | `Math`, `Number` |
| `js:globals` | console | `console` |
| `js:globals` | uri | `decodeURI`, `decodeURIComponent`, `encodeURI`, `encodeURIComponent`, `escape`, `unescape` |
| `js:globals` | date | `Date` |
| `js:globals` | clone | `structuredClone` |
| `js:globals` | base64 | `atob`, `btoa` |
| `js:globals` | number | `isFinite`, `isNaN`, `parseFloat`, `parseInt` |
| `js:globals` | timers | `clearImmediate`, `clearInterval`, `clearTimeout`, `queueMicrotask`, `setImmediate`, `setInterval`, `setTimeout`, `Timer` |
| `js:globals` | text | `TextDecodeOptions`, `TextDecoder`, `TextDecoderOptions`, `TextEncodeIntoResult`, `TextEncoder` |
| `js:globals` | url | `URL`, `URLSearchParams`, `URLSearchParamsEntry` |
| `js:globals` | performance | `performance`, `PerformanceEntry`, `PerformanceMarkOptions`, `PerformanceMeasureOptions`, `PerformanceObserver`, `PerformanceObserverEntryList`, `PerformanceObserverInit` |
| `js:globals` | events | `AddEventListenerOptions`, `Event`, `EventInit`, `EventSubscription`, `EventTarget` |
| `js:globals` | abort | `AbortController`, `AbortSignal` |
| `js:globals` | websocket | `WebSocket`, `WebSocketCloseEvent`, `WebSocketMessage` |
| `js:globals` | streams | `CompressionStream`, `DecompressionStream`, `PipeToOptions`, `ReadableStream`, `ReadableStreamDefaultController`, `ReadableStreamDefaultReader`, `ReadableStreamReadResult`, `ReadableStreamSource`, `StreamStrategy`, `TransformStream` |
| `js:globals` | streams | `TransformStreamDefaultController`, `TransformStreamTransformer`, `WritableStream`, `WritableStreamDefaultController`, `WritableStreamDefaultWriter`, `WritableStreamSink` |
| `js:globals` | fetch | `Blob`, `fetch`, `File`, `FormData`, `FormDataEntry`, `HeaderEntry`, `HeaderPair`, `Headers`, `Request`, `RequestInit` |
| `js:globals` | fetch | `Response`, `ResponseInit` |
| `js:globals` | crypto | `AesCbcParams`, `AesCtrParams`, `AesGcmParams`, `AesKeyGenParams`, `AesKeyImportParams`, `AesKwParams`, `crypto`, `CryptoKey`, `CryptoKeyAlgorithm`, `CryptoKeyPair` |
| `js:globals` | crypto | `EcdhKeyDeriveParams`, `EcdsaParams`, `EcKeyGenParams`, `EcKeyImportParams`, `Ed25519Params`, `HkdfParams`, `HmacImportParams`, `HmacKeyGenParams`, `HmacParams`, `ImportKeyAlgorithm` |
| `js:globals` | crypto | `Jwk`, `Pbkdf2Params`, `RsaHashedImportParams`, `RsaHashedKeyGenParams`, `RsaOaepParams`, `RsaPssParams`, `SubtleCrypto`, `X25519KeyDeriveParams`, `X25519Params` |
| `js:intl` | parts | `getCanonicalLocales`, `IntlPart`, `supportedValuesOf` |
| `js:intl` | collator | `Collator`, `CollatorOptions`, `CollatorResolvedOptions` |
| `js:intl` | date-time-format | `DateTimeFormat`, `DateTimeFormatOptions`, `DateTimeResolvedOptions` |
| `js:intl` | number-format | `NumberFormat`, `NumberFormatOptions`, `NumberResolvedOptions` |
| `js:intl` | plural-rules | `PluralRules`, `PluralRulesOptions`, `PluralRulesResolvedOptions` |
| `js:intl` | relative-time-format | `RelativeTimeFormat`, `RelativeTimeFormatOptions`, `RelativeTimeFormatResolvedOptions` |
| `js:intl` | duration-format | `Duration`, `DurationFormat`, `DurationFormatOptions`, `DurationFormatResolvedOptions` |
| `js:intl` | list-format | `ListFormat`, `ListFormatOptions`, `ListFormatResolvedOptions` |
| `js:intl` | segmenter | `SegmentData`, `Segmenter`, `SegmenterOptions`, `SegmenterResolvedOptions`, `Segments` |
| `js:intl` | display-names | `DisplayNames`, `DisplayNamesOptions`, `DisplayNamesResolvedOptions` |
| `js:intl` | locale | `Locale`, `LocaleOptions` |
