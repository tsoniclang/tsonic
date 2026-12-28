import { File } from "std::fs";
import { Error as IoError } from "std::io";
import { OwnedFd } from "std::os::fd";
import { UnixStream } from "std::os::unix::net";
import { processSlot } from "../loop";
import { EBUSY, EINTR, EAGAIN, EWOULDBLOCK, sigaction } from "libc";
import { install, restore } from "../signal";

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
    busy: boolean;

    constructor() {
        this.channel = null;
        this.busy = false;
    }

    open(this: mut<Slot>): UnixStream {
        if (this.busy) throw IoError.from_raw_os_error(EBUSY);
        if (this.channel === null) this.channel = new Channel();
        return this.channel.ends.first.try_clone();
    }

    activate(this: mut<Slot>, number: int32): sigaction {
        const channel: borrow<Channel | null> = this.channel;
        if (channel === null) throw new Error("Signal stream has not been opened");
        const previous = install(number, channel.ends.second.as_raw_fd());
        this.busy = true;
        return move(previous);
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

export function register(number: int32, nativeCode: (error: Error) => int32 | null): SignalSource {
    const channels = processSlot<Mutex<Slot[]>>(create);
    using guard = channels.value.lock();
    const index = uint32(number);
    let stream = guard.value[index].open();
    drain(stream, nativeCode);
    const reader = File.from(OwnedFd.from(move(stream)));
    const previous = guard.value[index].activate(number);
    return new SignalSource(number, { reader: move(reader), previous: move(previous) });
}

export class SignalSource {
    private readonly number: int32;
    private readonly registration: Registration;

    constructor(number: int32, registration: owned<Registration>) {
        this.number = number;
        this.registration = move(registration);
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
