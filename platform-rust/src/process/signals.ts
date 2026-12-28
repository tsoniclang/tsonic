import { File } from "std::fs";
import { Error as IoError, pipe, PipeReader, PipeWriter } from "std::io";
import { processSlot } from "../loop";
import { fcntl, F_GETFL, F_SETFL, O_NONBLOCK, EBUSY, EINTR, EAGAIN, EWOULDBLOCK, read, sigaction } from "libc";
import { install, restore } from "../signal";
import { duplicate } from "../descriptor/duplicate";

function nonblocking(fd: int32): void {
    const flags = unsafe(() => fcntl(fd, F_GETFL));
    if (flags < 0) throw IoError.last_os_error();
    if (unsafe(() => fcntl(fd, F_SETFL, flags | O_NONBLOCK)) < 0) throw IoError.last_os_error();
}

class Channel {
    readonly reader: PipeReader;
    readonly writer: PipeWriter;

    constructor() {
        const { first, second } = pipe();
        nonblocking(first.as_raw_fd());
        nonblocking(second.as_raw_fd());
        this.reader = move(first);
        this.writer = move(second);
    }
}

class Slot {
    channel: Channel | null;
    busy: boolean;

    constructor() {
        this.channel = null;
        this.busy = false;
    }

    open(this: mut<Slot>, number: int32): Registration {
        if (this.busy) throw IoError.from_raw_os_error(EBUSY);
        if (this.channel === null) this.channel = new Channel();
        const reader = duplicate(this.channel.reader.as_raw_fd());
        drain(reader.as_raw_fd());
        const previous = install(number, this.channel.writer.as_raw_fd());
        this.busy = true;
        return { reader: move(reader), previous: move(previous) };
    }
}

type Registration = { reader: File, previous: sigaction };

// Neither permanent end is released when a listener goes away. A handler
// that entered before restore can still use the same writer.
function create(): Mutex<Slot[]> {
    let slots: Slot[] = [];
    slots.reserve(128);
    for (let i = 0; i < 128; i += 1) slots.add(new Slot());
    return new Mutex<Slot[]>(move(slots));
}

function drain(fd: int32): void {
    let bytes: uint8[] = [];
    bytes.resize(1024, 0);
    const capacity = uint64(bytes.count);
    while (true) {
        const count = unsafe(() => read(fd, bytes.slice(0), capacity));
        if (count > 0) continue;
        if (count === 0) throw new Error("Signal pipe closed");
        const error = IoError.last_os_error();
        const code = error.raw_os_error();
        if (code === null) throw move(error);
        if (code === EINTR) continue;
        if (code === EAGAIN || code === EWOULDBLOCK) return;
        throw move(error);
    }
}

export class SignalSource {
    private readonly number: int32;
    private readonly registration: Registration;

    constructor(number: int32) {
        const channels = processSlot<Mutex<Slot[]>>(create);
        using guard = channels.value.lock();
        this.number = number;
        this.registration = guard.value[uint32(number)].open(number);
    }

    file(): borrow<File, this> { return this.registration.reader; }

    // The endpoint owns this source until the final read lease retires.
    @finish
    release(this: owned<SignalSource>): void {
        const channels = processSlot<Mutex<Slot[]>>(create);
        using guard = channels.value.lock();
        restore(this.number, this.registration.previous);
        guard.value[uint32(this.number)].busy = false;
    }
}
