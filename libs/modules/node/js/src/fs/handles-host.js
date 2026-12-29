import { coded } from "../events/transport.mjs";
import {
    close as nodeClose,
    closeSync as nodeCloseSync,
    fstat as nodeFstat,
    fsync as nodeFsync,
    ftruncate as nodeFtruncate,
    open as nodeOpen,
    openSync as nodeOpenSync,
    read as nodeRead,
    readSync as nodeReadSync,
    write as nodeWrite,
    writeSync as nodeWriteSync,
} from "fs";

function closedError() {
    return new Error("EBADF: The file handle is closed");
}

function nodePosition(position) {
    return position === null ? null : Number(position);
}

function closeDescriptor(fd) {
    try {
        nodeCloseSync(fd);
    } catch (_) {}
}

export class FileHandleHandle {
    #fd;
    #closed = false;
    #pending = 0;
    #closing = null;

    constructor(fd) {
        this.#fd = fd;
    }

    static open(path, flags, hasMode, mode) {
        try {
            return new FileHandleHandle(nodeOpenSync(path, flags, hasMode ? mode : undefined));
        } catch (error) {
            throw coded(error);
        }
    }

    static openAsync(path, flags, hasMode, mode) {
        return new Promise((resolve, reject) => {
            const done = (error, fd) => {
                if (error) {
                    reject(coded(error));
                } else {
                    resolve(new FileHandleHandle(fd));
                }
            };
            try {
                if (hasMode) {
                    nodeOpen(path, flags, mode, done);
                } else {
                    nodeOpen(path, flags, done);
                }
            } catch (error) {
                reject(coded(error));
            }
        });
    }

    isClosed() {
        return this.#closed;
    }

    read(position, length) {
        const fd = this.#ensureOpen();
        const bytes = new Uint8Array(length);
        if (length === 0) {
            return bytes;
        }
        const count = nodeReadSync(fd, bytes, 0, length, nodePosition(position));
        if (!Number.isInteger(count) || count < 0 || count > length) {
            throw new Error("EIO: Invalid byte count");
        }
        return bytes.subarray(0, count);
    }

    async readAsync(position, length) {
        const fd = this.#ensureOpen();
        if (length === 0) {
            return new Uint8Array(0);
        }
        const buffer = new Uint8Array(length);
        const at = nodePosition(position);
        const bytesRead = await this.#track(done => nodeRead(fd, buffer, 0, length, at, done));
        return buffer.subarray(0, bytesRead);
    }

    write(data, position) {
        const fd = this.#ensureOpen();
        if (data.length === 0) {
            return 0;
        }
        return nodeWriteSync(fd, data, 0, data.length, nodePosition(position));
    }

    async writeAsync(data, position) {
        const fd = this.#ensureOpen();
        if (data.length === 0) {
            return 0;
        }
        const at = nodePosition(position);
        return await this.#track(done => nodeWrite(fd, data, 0, data.length, at, done));
    }

    writeText(data, position) {
        const fd = this.#ensureOpen();
        if (data.length === 0) {
            return 0;
        }
        return nodeWriteSync(fd, data, nodePosition(position), "utf8");
    }

    async writeTextAsync(data, position) {
        const fd = this.#ensureOpen();
        if (data.length === 0) {
            return 0;
        }
        const at = nodePosition(position);
        return await this.#track(done => nodeWrite(fd, data, at, "utf8", done));
    }

    async statAsync() {
        const fd = this.#ensureOpen();
        return await this.#track(done => nodeFstat(fd, done));
    }

    async truncateAsync(length) {
        const fd = this.#ensureOpen();
        const size = Number(length);
        return await this.#track(done => nodeFtruncate(fd, size, done));
    }

    async syncAsync() {
        const fd = this.#ensureOpen();
        return await this.#track(done => nodeFsync(fd, done));
    }

    closeSync() {
        if (this.#closed) {
            return;
        }
        this.#closed = true;
        if (this.#pending === 0) {
            nodeCloseSync(this.#fd);
        }
    }

    closeAsync() {
        if (this.#closing !== null) {
            return this.#closing.promise;
        }
        if (this.#closed && this.#pending === 0) {
            return Promise.resolve();
        }
        this.#closed = true;
        this.#closing = Promise.withResolvers();
        if (this.#pending === 0) {
            this.#finishClose();
        }
        return this.#closing.promise;
    }

    closeQuietly() {
        try {
            this.closeSync();
        } catch {}
    }

    #ensureOpen() {
        if (this.#closed) {
            throw closedError();
        }
        return this.#fd;
    }

    #track(start) {
        this.#pending += 1;
        return new Promise((resolve, reject) => {
            const done = (error, result) => {
                this.#pending -= 1;
                if (error) {
                    reject(coded(error));
                } else {
                    resolve(result);
                }
                if (this.#closed && this.#pending === 0) {
                    this.#finishClose();
                }
            };
            try {
                start(done);
            } catch (error) {
                done(error);
            }
        });
    }

    // The last operation closes the descriptor, also when its task was dropped.
    #finishClose() {
        const closing = this.#closing;
        if (closing === null) {
            closeDescriptor(this.#fd);
            return;
        }
        nodeClose(this.#fd, error => {
            if (error) {
                closing.reject(coded(error));
            } else {
                closing.resolve();
            }
        });
    }
}
