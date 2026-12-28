export { getDefaultHighWaterMark, setDefaultHighWaterMark } from "common:stream/marks";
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

export function isDisturbed(stream: Readable): boolean {
    return stream.isDisturbed();
}
