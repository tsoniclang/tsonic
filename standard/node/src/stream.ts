import { Readable } from "./stream/readable";

export type {
    ReadableSource,
    WritableSink,
    StreamCompletion,
    StreamStage
} from "./stream/contracts";
export { Readable } from "./stream/readable";
export { Writable } from "./stream/writable";
export { Duplex } from "./stream/duplex";
export { Transform } from "./stream/transform/stage";
export { PassThrough } from "./stream/pass-through";
export { pipeline, finished } from "./stream/pipeline";
export { compose } from "./stream/composition";

declare function hostGetDefaultHighWaterMark(objectMode: boolean): uint32;
declare function hostSetDefaultHighWaterMark(objectMode: boolean, value: uint32): void;

export function getDefaultHighWaterMark(objectMode: boolean): uint32 {
    return hostGetDefaultHighWaterMark(objectMode);
}

export function setDefaultHighWaterMark(objectMode: boolean, value: uint32): void {
    hostSetDefaultHighWaterMark(objectMode, value);
}

export function isDisturbed(stream: Readable): boolean {
    return stream.isDisturbed();
}
