import { Mutex } from "lang:threads";
import { File } from "std::fs";
import { Error as IoError } from "std::io";
import { OwnedFd } from "std::os::fd";
import { UnixStream } from "std::os::unix::net";
import { slot, process } from "../loop";
import { EBUSY, EINTR, EAGAIN, EWOULDBLOCK } from "libc";
import { Previous, install, restore } from "../native";

class Channel {
    readonly ends: { first: UnixStream, second: UnixStream };

    constructor() {
        const pair = UnixStream.pair();
        pair.first.set_nonblocking(true);
        pair.second.set_nonblocking(true);
        this.ends = move(pair);
    }
}

class Slot {
    channel: Channel | null;
    previous: Previous | null;

    constructor() {
        this.channel = null;
        this.previous = null;
    }

    open(this: mut<Slot>): UnixStream {
        if (this.previous !== null) throw IoError.from_raw_os_error(EBUSY);
        if (this.channel === null) this.channel = new Channel();
        return this.channel.ends.first.try_clone();
    }

    activate(this: mut<Slot>, number: int32): void {
        const channel: borrow<Channel | null> = this.channel;
        if (channel === null) throw new Error("Signal stream has not been opened");
        this.previous = install(number, channel.ends.second.as_raw_fd());
    }

    deactivate(this: mut<Slot>, number: int32): void {
        const previous: borrow<Previous | null> = this.previous;
        if (previous === null) throw new Error("Signal has no active subscription");
        restore(number, previous);
        this.previous = null;
    }
}

// Neither permanent end is released when a listener goes away. A handler
// that entered before restore can still use the same writer.
function create(): Mutex<Slot[]> {
    let slots: Slot[] = [];
    slots.reserve(128);
    for (let i = 0; i < 128; i += 1) slots.add(new Slot());
    return new Mutex<Slot[]>(move(slots));
}

function drain(stream: mut<UnixStream>, nativeCode: (error: Error) => int32 | null): void {
    let bytes: uint8[] = [];
    bytes.resize(1024, 0);
    while (true) {
        try {
            if (stream.read(bytes.slice(0)) === 0) throw new Error("Signal stream closed");
        } catch (error) {
            const code = nativeCode(error);
            if (code === null) throw move(error);
            if (code === EINTR) continue;
            if (code === EAGAIN || code === EWOULDBLOCK) return;
            throw move(error);
        }
    }
}

export function register(number: int32, nativeCode: (error: Error) => int32 | null): File {
    const channels = slot<Mutex<Slot[]>>(process, create);
    using guard = channels.value.lock();
    const index = uint32(number);
    let stream = guard.value[index].open();
    drain(stream, nativeCode);
    const reader = File.from(OwnedFd.from(move(stream)));
    guard.value[index].activate(number);
    return move(reader);
}

export function unregister(number: int32): void {
    const channels = slot<Mutex<Slot[]>>(process, create);
    using guard = channels.value.lock();
    guard.value[uint32(number)].deactivate(number);
}
