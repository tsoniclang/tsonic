import { now } from "platform:clock";
import { Endpoint, close, ready, waitReady, reference } from "platform:io";
import { read, write } from "../io";
import { Launch, Handle, signalChild, reapChild } from "platform:child_process/system";

// The first three bits and indices are stdin, stdout, stderr. The fourth is exit.
export class ChildIO {
    readonly launch: Launch;

    constructor(launch: owned<Launch>) {
        this.launch = move(launch);
        const started = this.launch.problem === null;
        if (started !== (this.launch.handle !== null) || started !== (this.launch.pid !== null)
            || started !== (this.launch.exit !== null) || (!started && this.channels() !== 0)) {
            throw new Error("Inconsistent child launch");
        }
    }

    channels(): uint8 {
        let mask: uint8 = 0;
        if (this.launch.input !== null) mask |= 1;
        if (this.launch.output !== null) mask |= 2;
        if (this.launch.error !== null) mask |= 4;
        return mask;
    }

    private handle(): Handle {
        const handle = this.launch.handle;
        if (handle === null) throw new Error("Child did not start");
        return handle;
    }

    endpoint(index: int32): Endpoint {
        let port: Endpoint | null = null;
        if (index === 0) port = this.launch.input;
        if (index === 1) port = this.launch.output;
        if (index === 2) port = this.launch.error;
        if (index === 3) port = this.launch.exit;
        if (port === null) throw new Error("Missing child endpoint");
        return port;
    }

    now(): uint64 { return uint64(now(false)); }

    wait(interests: uint8, milliseconds: int32): uint8 {
        let ports: Endpoint[] = [];
        let writing: boolean[] = [];
        let bits: uint8[] = [];
        let bit: uint8 = 1;
        for (let i: int32 = 0; i < 4; i += 1) {
            if ((interests & bit) !== 0) {
                ports.add(this.endpoint(i));
                writing.add(i === 0);
                bits.add(bit);
            }
            bit *= 2;
        }
        let mask: uint8 = 0;
        for (const index of waitReady(ports, writing, milliseconds)) {
            if (index >= bits.count) throw new Error("Invalid child readiness index");
            mask |= bits[index];
        }
        return mask;
    }

    read(index: int32, maximum: uint32): uint8[] | null {
        return read(this.endpoint(index), maximum, null);
    }

    write(bytes: Slice<uint8>): uint32 | null { return write(this.endpoint(0), bytes, null); }
    close(index: int32): void { close(this.endpoint(index)); }
    ready(index: int32): Task<void> { return ready(this.endpoint(index), index === 0); }
    reference(enabled: boolean): void { reference(this.endpoint(3), enabled); }
    signal(number: int32): boolean { return signalChild(this.handle(), number); }
    reap(): int32 { return reapChild(this.handle()); }
}
