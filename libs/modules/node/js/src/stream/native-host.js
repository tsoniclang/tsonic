import { coded, premature } from "../events/transport.mjs";

export class NativeStream {}

export class NativePort {
    constructor(stream, owns) {
        this.stream = stream;
        this.owns = owns;
        this.error = stream.errored ? coded(stream.errored) : null;
        this.closed = false;
        this.pending = new Set();
        this.paused = false;
        this.ready = null;
        this.onError = error => {
            this.error ??= coded(error);
        };
        stream.on("error", this.onError);
    }
}

export function hostTake(port) {
    const stream = port.stream;
    if (port.error) {
        throw port.error;
    }
    if (stream.errored) {
        throw coded(stream.errored);
    }
    if (port.closed || (stream.destroyed && !stream.readableEnded)) {
        throw premature();
    }
    if (port.paused) {
        return null;
    }
    const chunk = stream.read();
    return chunk === null ? null : new Uint8Array(chunk);
}

export function hostPause(port, paused) {
    port.paused = paused;
    if (!paused) {
        hostDetach(port);
    }
}

export function hostDetach(port) {
    if (port.ready) {
        port.ready();
    }
}

export function hostWait(port) {
    const stream = port.stream;
    return new Promise(resolve => {
        const ready = () => {
            port.ready = null;
            port.pending.delete(ready);
            stream.off("readable", ready);
            stream.off("end", ready);
            stream.off("error", ready);
            stream.off("close", ready);
            resolve();
        };
        port.ready = ready;
        port.pending.add(ready);
        if (!port.paused) {
            stream.on("readable", ready);
        }
        stream.on("end", ready);
        stream.on("error", ready);
        stream.on("close", ready);
        if (stream.destroyed || stream.readableEnded || (!port.paused && stream.readableLength > 0)) {
            ready();
        }
    });
}

function submit(port, data) {
    return new Promise((resolve, reject) => {
        const stream = port.stream;
        if (port.error) {
            return reject(port.error);
        }
        if (port.closed) {
            return reject(premature());
        }
        if (data === null && stream.writableFinished) {
            return resolve();
        }
        if (stream.destroyed) {
            return reject(premature());
        }
        if (data !== null && stream.writableEnded) {
            return reject(new Error("ERR_STREAM_WRITE_AFTER_END: Write after end"));
        }
        const finish = error => {
            if (!port.pending.delete(finish)) {
                return;
            }
            stream.off("error", finish);
            stream.off("close", onClose);
            if (error) {
                reject(coded(error));
            } else {
                resolve();
            }
        };
        const onClose = () => finish(premature());
        port.pending.add(finish);
        stream.on("error", finish);
        stream.on("close", onClose);
        try {
            if (data === null) {
                stream.end(finish);
            } else {
                stream.write(data, finish);
            }
        } catch (error) {
            finish(error);
        }
    });
}

export function hostWrite(port, data) {
    return submit(port, data);
}

export function hostEnd(port) {
    return submit(port, null);
}

export function hostClose(port) {
    if (port.closed) {
        return;
    }
    port.closed = true;
    if (port.pending.size) {
        const error = port.error ?? premature();
        for (const cancel of port.pending) {
            cancel(error);
        }
    }
    if (port.owns) {
        port.stream.destroy();
    } else if (!port.stream.errored) {
        port.stream.off("error", port.onError);
    }
}
