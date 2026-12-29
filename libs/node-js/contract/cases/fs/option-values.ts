import { StreamOptions, WriteStreamOptions, WatchOptions } from "node:fs";
import { stdout } from "node:process";

export function main(): void {
    const streamDefaults = new StreamOptions();
    if (streamDefaults.flags !== null) throw new Error("StreamOptions.flags default mismatch");
    if (streamDefaults.encoding !== null) throw new Error("StreamOptions.encoding default mismatch");
    if (streamDefaults.start !== null) throw new Error("StreamOptions.start default mismatch");
    if (streamDefaults.end !== null) throw new Error("StreamOptions.end default mismatch");
    if (streamDefaults.highWaterMark !== null) throw new Error("StreamOptions.highWaterMark default mismatch");
    if (streamDefaults.autoClose !== null) throw new Error("StreamOptions.autoClose default mismatch");

    let stream = new StreamOptions();
    stream.flags = "r";
    stream.encoding = "utf8";
    stream.start = 11;
    stream.end = 22;
    stream.highWaterMark = 4096;
    stream.autoClose = true;
    if ((stream.flags ?? "") !== "r") throw new Error("StreamOptions.flags mismatch");
    if ((stream.encoding ?? "") !== "utf8") throw new Error("StreamOptions.encoding mismatch");
    if ((stream.start ?? 0) !== 11) throw new Error("StreamOptions.start mismatch");
    if ((stream.end ?? 0) !== 22) throw new Error("StreamOptions.end mismatch");
    if ((stream.highWaterMark ?? 0) !== 4096) throw new Error("StreamOptions.highWaterMark mismatch");
    if ((stream.autoClose ?? false) !== true) throw new Error("StreamOptions.autoClose mismatch");

    const writeStreamDefaults = new WriteStreamOptions();
    if (writeStreamDefaults.flags !== null) throw new Error("WriteStreamOptions.flags default mismatch");
    if (writeStreamDefaults.encoding !== null) throw new Error("WriteStreamOptions.encoding default mismatch");
    if (writeStreamDefaults.mode !== null) throw new Error("WriteStreamOptions.mode default mismatch");
    if (writeStreamDefaults.highWaterMark !== null) throw new Error("WriteStreamOptions.highWaterMark default mismatch");
    if (writeStreamDefaults.autoClose !== null) throw new Error("WriteStreamOptions.autoClose default mismatch");
    if (writeStreamDefaults.start !== null) throw new Error("WriteStreamOptions.start default mismatch");

    let writeStream = new WriteStreamOptions();
    writeStream.flags = "w";
    writeStream.encoding = "utf8";
    writeStream.mode = 420;
    writeStream.highWaterMark = 8192;
    writeStream.autoClose = false;
    writeStream.start = 33;
    if ((writeStream.flags ?? "") !== "w") throw new Error("WriteStreamOptions.flags mismatch");
    if ((writeStream.encoding ?? "") !== "utf8") throw new Error("WriteStreamOptions.encoding mismatch");
    if ((writeStream.mode ?? 0) !== 420) throw new Error("WriteStreamOptions.mode mismatch");
    if ((writeStream.highWaterMark ?? 0) !== 8192) throw new Error("WriteStreamOptions.highWaterMark mismatch");
    if ((writeStream.autoClose ?? true) !== false) throw new Error("WriteStreamOptions.autoClose mismatch");
    if ((writeStream.start ?? 0) !== 33) throw new Error("WriteStreamOptions.start mismatch");

    const watchDefaults = new WatchOptions();
    if (watchDefaults.persistent !== null) throw new Error("WatchOptions.persistent default mismatch");
    if (watchDefaults.recursive !== null) throw new Error("WatchOptions.recursive default mismatch");

    let watch = new WatchOptions();
    watch.persistent = true;
    watch.recursive = false;
    if ((watch.persistent ?? false) !== true) throw new Error("WatchOptions.persistent mismatch");
    if ((watch.recursive ?? true) !== false) throw new Error("WatchOptions.recursive mismatch");

    stdout().write("fs-options-ok\n");
}
