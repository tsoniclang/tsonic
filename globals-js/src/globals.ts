// Owns the public surface of the JS globals library.
export { Math, Number } from "./math";
export { console } from "./console";
export { encodeURIComponent, decodeURIComponent, encodeURI, decodeURI, escape, unescape } from "./uri";
export { Date } from "./date";
export { structuredClone } from "./clone";
export { btoa, atob } from "./base64";
export { isFinite, isNaN, parseInt, parseFloat } from "./number";
export { Timer, setTimeout, setInterval, setImmediate, clearTimeout, clearInterval, clearImmediate, queueMicrotask } from "./timers";
export { TextEncoder, TextDecoder, TextEncodeIntoResult, TextDecoderOptions, TextDecodeOptions } from "./text";
export { URL, URLSearchParams, URLSearchParamsEntry } from "./url";
export { performance, PerformanceEntry, PerformanceMarkOptions, PerformanceMeasureOptions, PerformanceObserver, PerformanceObserverInit, PerformanceObserverEntryList } from "./performance";
export { EventInit, Event, EventTarget, AddEventListenerOptions, EventSubscription } from "./events";
export { AbortController, AbortSignal } from "./abort";
export { WebSocket, WebSocketMessage, WebSocketCloseEvent } from "./websocket";
export { StreamStrategy, PipeToOptions, ReadableStreamDefaultController, ReadableStreamSource, ReadableStreamReadResult, ReadableStreamDefaultReader, ReadableStream, WritableStreamDefaultController, WritableStreamSink, WritableStreamDefaultWriter, WritableStream, TransformStreamDefaultController, TransformStreamTransformer, TransformStream, CompressionStream, DecompressionStream } from "./streams";
export { Headers, Blob, File, FormData, Request, Response, HeaderEntry, HeaderPair, FormDataEntry, RequestInit, ResponseInit, fetch } from "./fetch";
export { crypto, SubtleCrypto } from "./crypto";
