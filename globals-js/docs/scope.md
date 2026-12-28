# Scope

[Design](design.md)

The declarations below and the [stream and fetch declarations](scope/web.md) make up `js:globals`.

Outside ASCII, programs cannot rely on identical `TextEncoder.encodeInto().read` counts or `URLSearchParams.sort()` key order across targets. See [platform differences](differences.md).

## math.ts

    export class Math {
        static readonly E: float64 = 2.718281828459045;
        static readonly LN10: float64 = 2.302585092994046;
        static readonly LN2: float64 = 0.6931471805599453;
        static readonly LOG10E: float64 = 0.4342944819032518;
        static readonly LOG2E: float64 = 1.4426950408889634;
        static readonly PI: float64 = 3.141592653589793;
        static readonly SQRT1_2: float64 = 0.7071067811865476;
        static readonly SQRT2: float64 = 1.4142135623730951;
        static abs(x: float64): float64;
        static ceil(x: float64): float64;
        static floor(x: float64): float64;
        static trunc(x: float64): float64;
        static round(x: float64): float64;
        static sign(x: float64): float64;
        static sqrt(x: float64): float64;
        static cbrt(x: float64): float64;
        static hypot(...values: Slice<float64>): float64;
        static min(...values: Slice<float64>): float64;
        static max(...values: Slice<float64>): float64;
        static pow(x: float64, y: float64): float64;
        static exp(x: float64): float64;
        static log(x: float64): float64;
        static log2(x: float64): float64;
        static log10(x: float64): float64;
        static sin(x: float64): float64;
        static cos(x: float64): float64;
        static tan(x: float64): float64;
        static asin(x: float64): float64;
        static acos(x: float64): float64;
        static atan(x: float64): float64;
        static atan2(y: float64, x: float64): float64;
        static sinh(x: float64): float64;
        static cosh(x: float64): float64;
        static tanh(x: float64): float64;
        static acosh(x: float64): float64;
        static asinh(x: float64): float64;
        static atanh(x: float64): float64;
        static clz32(x: int32): int32;
        static expm1(x: float64): float64;
        static fround(x: float64): float64;
        static imul(x: int32, y: int32): int32;
        static log1p(x: float64): float64;
        static random(): float64;
    }

    export class Number {
        static readonly EPSILON: float64 = 2.220446049250313e-16;
        static readonly MAX_VALUE: float64 = 1.7976931348623157e308;
        static readonly MIN_VALUE: float64 = 5e-324;
        static readonly MAX_SAFE_INTEGER: float64 = 9007199254740991;
        static readonly MIN_SAFE_INTEGER: float64 = -9007199254740991;
        static isFinite(value: float64): boolean;
        static isInteger(value: float64): boolean;
        static isNaN(value: float64): boolean;
        static isSafeInteger(value: float64): boolean;
    }

## console.ts

    export class console {
        static log(...parts: Slice<string>): void;
        static error(...parts: Slice<string>): void;
        static warn(...parts: Slice<string>): void;
        static info(...parts: Slice<string>): void;
        static debug(...parts: Slice<string>): void;
        static trace(...parts: Slice<string>): void;
        static assert(condition: boolean): void;
        static assert(condition: boolean, text: string): void;
        static count(): void;
        static count(label: string): void;
        static countReset(): void;
        static countReset(label: string): void;
        static time(): void;
        static time(label: string): void;
        static timeLog(): void;
        static timeLog(label: string): void;
        static timeEnd(): void;
        static timeEnd(label: string): void;
        static group(...parts: Slice<string>): void;
        static groupCollapsed(...parts: Slice<string>): void;
        static groupEnd(): void;
        static dir(text: string): void;
    }

`log` writes the text and a line feed to the output, `error` to the output for errors.

## uri.ts

    export function encodeURI(text: string): string;
    export function decodeURI(text: string): string;
    export function escape(text: string): string;
    export function unescape(text: string): string;
    export function encodeURIComponent(text: string): string;
    export function decodeURIComponent(text: string): string;

`encodeURIComponent` keeps `A-Z a-z 0-9 - _ . ! ~ * ' ( )`. `decodeURIComponent` throws an `Error` if `%` is not followed by two hexadecimal digits, or if the bytes are no UTF-8.

## clone.ts

    export function structuredClone<T extends Copyable>(value: T): T;

## base64.ts

    export function atob(data: string): string;
    export function btoa(data: string): string;

## number.ts

    export function parseFloat(text: string): float64 | null;
    export function parseInt(text: string): int64 | null;
    export function parseInt(text: string, radix: int32): int64 | null;
    export function isNaN(value: float64): boolean;
    export function isFinite(value: float64): boolean;

## date.ts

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

As in JavaScript, months are 0 to 11 and the days of the week 0 to 6 from Sunday. `UTC` gives `null` for a date or time that does not exist; nothing is carried over. The constructor throws an `Error` for a number outside of the limits.


## timers.ts

    export class Timer implements Copyable {
        constructor(handle: NativeTimer);
        cancel(): void;
        refresh(): void;
        hasRef(): boolean;
        ref(): void;
        unref(): void;
        cancelled(): boolean;
    }

    export function setTimeout(callback: owned<() => void>, milliseconds: uint32): Timer;
    export function clearTimeout(timer: Timer | null): void;

    export function setInterval(callback: owned<() => void>, milliseconds: uint32): Timer;
    export function clearInterval(timer: Timer | null): void;

    export function setImmediate(callback: owned<() => void>): Timer;
    export function clearImmediate(timer: Timer | null): void;

    export function queueMicrotask(callback: owned<() => void>): void;

## text.ts

    export class TextEncoder {
        constructor();
        readonly encoding: string;
        encode(text: string): uint8[];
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
        decode(this: mut<TextDecoder>, input: Slice<uint8>, options: TextDecodeOptions): string;
    }

## url.ts

    export class URL implements Address {
        constructor(input: string);
        constructor(input: string, base: string);
        static canParse(input: string): boolean;
        static canParse(input: string, base: string): boolean;
        static parse(input: string): URL | null;
        static parse(input: string, base: string): URL | null;
        href(): string;
        setHref(this: mut<URL>, value: string): void;
        origin(): string;
        protocol(): string;
        setProtocol(this: mut<URL>, value: string): void;
        username(): string;
        setUsername(this: mut<URL>, value: string): void;
        password(): string;
        setPassword(this: mut<URL>, value: string): void;
        host(): string;
        setHost(this: mut<URL>, value: string): void;
        hostname(): string;
        setHostname(this: mut<URL>, value: string): void;
        port(): string;
        setPort(this: mut<URL>, value: string): void;
        pathname(): string;
        setPathname(this: mut<URL>, value: string): void;
        search(): string;
        setSearch(this: mut<URL>, value: string): void;
        searchParams(this: mut<URL>): mut<URLSearchParams, this>;
        hash(): string;
        setHash(this: mut<URL>, value: string): void;
        toString(): string;
        toJSON(): string;
    }

    export class URLSearchParamsEntry implements ImplicitlyCopyable {
        constructor(name: string, value: string);
        readonly name: string;
        readonly value: string;
    }

    export class URLSearchParams {
        constructor();
        constructor(init: string);
        constructor(init: Slice<URLSearchParamsEntry>);
        constructor(handle: NativeURLSearchParams);
        append(this: mut<URLSearchParams>, name: string, value: string): void;
        delete(this: mut<URLSearchParams>, name: string): void;
        get(name: string): string | null;
        getAll(name: string): string[];
        has(name: string): boolean;
        set(this: mut<URLSearchParams>, name: string, value: string): void;
        sort(this: mut<URLSearchParams>): void;
        size(): uint32;
        entries(): URLSearchParamsEntry[];
        keys(): string[];
        values(): string[];
        toString(): string;
        forEach(callback: (entry: URLSearchParamsEntry) => void): void;
    }

## Regular expressions

None. They belong to the language ([design](design.md), section 4).

## performance.ts

    export class PerformanceEntry implements ImplicitlyCopyable {
        constructor(name: string, entryType: string, startTime: float64, duration: float64);
        readonly name: string;
        readonly entryType: string;
        readonly startTime: float64;
        readonly duration: float64;
    }
    export class PerformanceMarkOptions {
        constructor();
        startTime: float64 | null;
        detail: string | null;
    }
    export class PerformanceMeasureOptions {
        constructor();
        start: float64 | null;
        end: float64 | null;
        duration: float64 | null;
        detail: string | null;
    }
    export class PerformanceObserverInit {
        constructor();
        entryTypes: string[] | null;
        type: string | null;
        buffered: boolean | null;
    }
    export class PerformanceObserverEntryList {
        constructor(entries: owned<PerformanceEntry[]>);
        getEntries(): PerformanceEntry[];
        getEntriesByType(type: string): PerformanceEntry[];
        getEntriesByName(name: string): PerformanceEntry[];
        getEntriesByName(name: string, type: string): PerformanceEntry[];
    }
    export class PerformanceObserver {
        constructor(callback: owned<(list: PerformanceObserverEntryList) => void>);
        static supportedEntryTypes(): string[];
        observe(this: mut<PerformanceObserver>, options: PerformanceObserverInit): void;
        disconnect(this: mut<PerformanceObserver>): void;
        takeRecords(this: mut<PerformanceObserver>): PerformanceEntry[];
    }
    export class performance {
        static now(): float64;
        static timeOrigin(): float64;
        static mark(name: string): PerformanceEntry;
        static mark(name: string, options: PerformanceMarkOptions): PerformanceEntry;
        static measure(name: string): PerformanceEntry;
        static measure(name: string, start: string, end: string): PerformanceEntry;
        static measure(name: string, options: PerformanceMeasureOptions): PerformanceEntry;
        static clearMarks(): void;
        static clearMarks(name: string): void;
        static clearMeasures(): void;
        static clearMeasures(name: string): void;
        static getEntries(): PerformanceEntry[];
        static getEntriesByType(type: string): PerformanceEntry[];
        static getEntriesByName(name: string): PerformanceEntry[];
        static getEntriesByName(name: string, type: string): PerformanceEntry[];
    }

## events.ts

    export class EventInit {
        constructor();
        bubbles: boolean | null;
        cancelable: boolean | null;
        composed: boolean | null;
    }

    export class Event {
        constructor(type: string);
        constructor(type: string, init: EventInit);
        readonly type: string;
        readonly bubbles: boolean;
        readonly cancelable: boolean;
        readonly composed: boolean;
        readonly timeStamp: float64;
        readonly isTrusted: boolean;
        target(): EventTarget | null;
        currentTarget(): EventTarget | null;
        defaultPrevented(): boolean;
        preventDefault(this: mut<Event>): void;
        stopPropagation(this: mut<Event>): void;
        stopImmediatePropagation(this: mut<Event>): void;
        composedPath(): EventTarget[];
        deliver(this: mut<Event>, delivery: Delivery): boolean;
    }

    export class AddEventListenerOptions {
        constructor();
        once: boolean | null;
        signal: AbortSignal | null;
    }

    export class EventTarget implements Copyable {
        constructor();
        addEventListener(this: mut<EventTarget>, type: string, listener: owned<(event: mut<Event>) => void>): EventSubscription;
        addEventListener(this: mut<EventTarget>, type: string, listener: owned<(event: mut<Event>) => void>, options: AddEventListenerOptions): EventSubscription;
        dispatchEvent(this: mut<EventTarget>, event: mut<Event>): boolean;
    }

    export class EventSubscription implements Copyable {
        constructor(handle: SubscriptionHandle);
        close(this: mut<EventSubscription>): void;
        isClosed(): boolean;
    }

## abort.ts

    export class AbortController implements Copyable {
        constructor();
        readonly signal: AbortSignal;
        abort(this: mut<AbortController>): void;
        abort(this: mut<AbortController>, reason: string): void;
    }

    export class AbortSignal implements Copyable {
        constructor(handle: NativeAbortSignal);
        static abort(): AbortSignal;
        static abort(reason: string): AbortSignal;
        static timeout(milliseconds: uint32): AbortSignal;
        static any(signals: Slice<AbortSignal>): AbortSignal;
        aborted(): boolean;
        reason(): string | null;
        throwIfAborted(): void;
        onAbort(this: mut<AbortSignal>, listener: owned<() => void>): EventSubscription;
    }

## websocket.ts

    export class WebSocketMessage {
        constructor(data: string);
        constructor(data: Slice<uint8>);
        readonly data: string | uint8[];
    }

    export class WebSocketCloseEvent {
        constructor(code: int32, reason: string, wasClean: boolean);
        readonly code: int32;
        readonly reason: string;
        readonly wasClean: boolean;
    }

    export class WebSocket {
        static readonly CONNECTING: uint8 = 0;
        static readonly OPEN: uint8 = 1;
        static readonly CLOSING: uint8 = 2;
        static readonly CLOSED: uint8 = 3;
        constructor(url: string);
        constructor(url: string, protocols: Slice<string>);
        readonly url: string;
        protocol(): string;
        extensions(): string;
        readyState(): uint8;
        bufferedAmount(): int64;
        send(data: string): void;
        send(data: Slice<uint8>): void;
        close(): void;
        close(code: int32, reason: string): void;
        onOpen(listener: owned<() => void>): EventSubscription;
        onMessage(listener: owned<(message: WebSocketMessage) => void>): EventSubscription;
        onError(listener: owned<(error: Error) => void>): EventSubscription;
        onClose(listener: owned<(event: WebSocketCloseEvent) => void>): EventSubscription;
    }
