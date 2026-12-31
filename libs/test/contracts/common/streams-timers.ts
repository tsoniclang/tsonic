import { advanceWrite, Marks } from "common:stream";
import { getDefaultHighWaterMark, setDefaultHighWaterMark } from "common:stream/marks";
import { ByteQueue, capacityLeft } from "common:streams/bytes";
import { Registration, Ticks } from "common:timers/handles";

export function main(): void {
    let marks = new Marks();
    marks.set(true, 9);
    if (marks.get(false) !== 65536 || marks.get(true) !== 9) {
        throw new Error("separate marks");
    }
    const previous = getDefaultHighWaterMark(true);
    setDefaultHighWaterMark(true, 5);
    const changed = getDefaultHighWaterMark(true);
    setDefaultHighWaterMark(true, previous);
    if (changed !== 5 || getDefaultHighWaterMark(true) !== previous) {
        throw new Error("executor mark");
    }
    let queue = new ByteQueue();
    queue.push([0, 255]);
    queue.push([3]);
    if (!queue.backpressured(3) || queue.count() !== 2 || capacityLeft(2, queue.byteCount()) !== -1) {
        throw new Error("byte count");
    }
    const first = queue.take();
    if (first.len() !== 2 || first[1] !== 255 || queue.backpressured(3)) {
        throw new Error("first chunk");
    }
    if (advanceWrite(3, first.len(), 1, true) !== 3) {
        throw new Error("offset");
    }
    queue.clear();
    if (!queue.isEmpty() || queue.byteCount() !== 0) {
        throw new Error("clear");
    }
    const timer = new Registration();
    if (!timer.cancel() || timer.cancel() || !timer.closed() || !timer.wasCancelled()) {
        throw new Error("cancel");
    }
    const ticks = new Ticks();
    if (!ticks.push() || ticks.push() || !ticks.take() || !ticks.take() || ticks.take()) {
        throw new Error("ticks");
    }
    if (!ticks.close() || ticks.close()) {
        throw new Error("close");
    }
}
