import { reportStream } from "../events/registry";

export declare class NativeStream implements ImplicitlyCopyable {}
declare class Adoption implements ImplicitlyCopyable {}

export declare function fileRequest(
    path: owned<string>, flags: owned<string>, mode: uint32, autoClose: boolean
): NativeStream;
export declare function fileRange(
    file: NativeStream, start: int64 | null, end: int64 | null, count: uint32
): void;
declare function opening(port: Adoption): boolean;
declare function openFile(port: Adoption): Task<NativeStream>;
declare function opened(port: Adoption, stream: NativeStream): void;
declare function failedFile(port: Adoption, error: owned<string>): void;
declare function waitOpen(port: Adoption): Task<void>;
declare function adopt(stream: NativeStream, owns: boolean): Adoption;
declare function standardDescriptor(port: Adoption): int32 | null;
declare function regular(port: Adoption): boolean;
declare function takeBytes(port: Adoption): uint8[] | null;
declare function ended(port: Adoption): boolean;
declare function detach(port: Adoption): void;
declare function pause(port: Adoption, paused: boolean): void;
declare function waitRead(port: Adoption): Task<void>;
declare function startRead(port: Adoption, ahead: boolean): boolean;
declare function readFileChunk(port: Adoption): Task<uint8[]>;
declare function deliver(port: Adoption, data: owned<uint8[]>, error: owned<string | null>): void;
declare function writeFileChunk(port: Adoption, data: owned<uint8[]>): Task<void>;
declare function wroteFile(port: Adoption, count: uint32): void;
declare function checkWrite(port: Adoption): void;
declare function writeSome(port: Adoption, data: Slice<uint8>, offset: uint32): uint32;
declare function waitWrite(port: Adoption): Task<void>;
declare function endWriting(port: Adoption): void;
declare function closePort(port: Adoption): void;

class FileTask {
    pending: Task<void> | null;

    constructor(handle: Adoption) {
        this.pending = null;
        if (opening(handle)) this.pending = open(handle);
    }
}

export class NativePort implements Copyable {
    readonly handle: Adoption;
    readonly file: Shared<Mutex<FileTask>> | null;

    constructor(handle: Adoption) {
        this.handle = handle;
        if (regular(handle)) this.file = new Shared<Mutex<FileTask>>(new Mutex<FileTask>(new FileTask(handle)));
        else this.file = null;
    }
}

export function hostAdopt(stream: NativeStream, owns: boolean): NativePort {
    return new NativePort(adopt(stream, owns));
}

export function hostTake(port: NativePort): uint8[] | null {
    try {
        const bytes = takeBytes(port.handle);
        if (bytes !== null && port.file !== null) request(port, true);
        return move(bytes);
    } catch (error) {
        notify(port.handle, false, error.message);
        throw move(error);
    }
}
export function hostEnded(port: NativePort): boolean { return ended(port.handle); }
export function hostDetach(port: NativePort): void { detach(port.handle); }
export function hostPause(port: NativePort, paused: boolean): void { pause(port.handle, paused); }

async function open(adoption: Adoption): Task<void> {
    const handle = adoption;
    try {
        const file = await openFile(handle);
        opened(handle, file);
    } catch (error) {
        failedFile(handle, copy(error.message));
    }
}

// Keep the result on the loop. The job knows nothing about the reader's lifetime.
async function pull(adoption: Adoption): Task<void> {
    const handle = adoption;
    try {
        const bytes = await readFileChunk(handle);
        deliver(handle, move(bytes), null);
    } catch (error) {
        deliver(handle, [], copy(error.message));
    }
}

function request(port: NativePort, ahead: boolean): void {
    const file = copy(port.file);
    if (file !== null && startRead(port.handle, ahead)) {
        const task = pull(port.handle);
        using guard = file.value.lock();
        guard.value.pending = move(task);
    }
}

export function hostWait(port: NativePort): Task<void> {
    request(port, false);
    return waitRead(port.handle);
}

function notify(handle: Adoption, drain: boolean, message: string): void {
    const fd = standardDescriptor(handle);
    if (fd !== null) reportStream(fd, drain, message);
}

export async function hostWrite(port: NativePort, data: owned<uint8[]>): Task<void> {
    const handle = port.handle;
    const file = port.file !== null;
    let waited = false;
    try {
        if (opening(handle)) await waitOpen(handle);
        checkWrite(handle);
        if (regular(handle)) {
            const count = data.count;
            await writeFileChunk(handle, move(data));
            checkWrite(handle);
            wroteFile(handle, count);
            return;
        }
        let offset: uint32 = 0;
        while (offset < data.count) {
            const written = writeSome(handle, data, offset);
            if (written === 0) {
                await waitWrite(handle);
                waited = true;
            } else offset += written;
        }
    } catch (error) {
        if (file) failedFile(handle, copy(error.message));
        notify(handle, false, error.message);
        throw move(error);
    }
    if (waited) notify(handle, true, "");
}

export async function hostEnd(port: NativePort): Task<void> {
    const handle = port.handle;
    if (opening(handle)) await waitOpen(handle);
    endWriting(handle);
}

export function hostClose(port: NativePort): void {
    closePort(port.handle);
    const file = copy(port.file);
    if (file !== null) {
        let task: Task<void> | null = null;
        {
            using guard = file.value.lock();
            task = replace(guard.value.pending, null);
        }
        task = null;
    }
}
