import { Mutex } from "../mutex";
import { Rc } from "../rc";
import { now } from "platform:clock";
import { type Endpoint, close, waitReady } from "platform:io";
import { ready, readyWhile } from "../executor/broker";
import { read, write } from "../io";
import { type Launch, type Handle, signalChild, reapChild } from "../child_process/system";

// The first three bits and indices are stdin, stdout, stderr. The fourth is exit.
export class ChildIO {
    private readonly launch: Launch | null;
    private readonly exitReference: Rc<Mutex<boolean>>;

    constructor(launch: owned<Launch | null>) {
        this.launch = move(launch);
        this.exitReference = new Rc<Mutex<boolean>>(new Mutex<boolean>(true));
    }

    pid(): int32 | null {
        return this.launch === null ? null : this.launch.pid;
    }

    channels(): uint8 {
        if (this.launch === null) {
            return 0;
        }
        let mask: uint8 = 0;
        if (this.launch.input !== null) {
            mask |= 1;
        }
        if (this.launch.output !== null) {
            mask |= 2;
        }
        if (this.launch.error !== null) {
            mask |= 4;
        }
        return mask;
    }

    private handle(): borrow<Handle, this> {
        if (this.launch === null) {
            throw new Error("Child did not start");
        }
        return this.launch.handle;
    }

    endpoint(index: int32): Endpoint {
        if (this.launch === null) {
            throw new Error("Child did not start");
        }
        let port: Endpoint | null = null;
        if (index === 0) {
            port = this.launch.input;
        }
        if (index === 1) {
            port = this.launch.output;
        }
        if (index === 2) {
            port = this.launch.error;
        }
        if (index === 3) {
            port = this.launch.exit;
        }
        if (port === null) {
            throw new Error("Missing child endpoint");
        }
        return port;
    }

    now(): uint64 {
        return uint64(now(false));
    }

    wait(interests: uint8, milliseconds: int32): uint8 {
        let ports: Endpoint[] = [];
        let writing: boolean[] = [];
        let bits: uint8[] = [];
        let bit: uint8 = 1;
        for (let i: int32 = 0; i < 4; i += 1) {
            if ((interests & bit) !== 0) {
                ports.push(this.endpoint(i));
                writing.push(i === 0);
                bits.push(bit);
            }
            bit *= 2;
        }
        let mask: uint8 = 0;
        for (const index of waitReady(ports, writing, milliseconds)) {
            if (index >= bits.len()) {
                throw new Error("Invalid child readiness index");
            }
            mask |= bits[index];
        }
        return mask;
    }

    read(index: int32, data: mut<Slice<uint8>>): uint32 | null {
        return read(this.endpoint(index), data, null);
    }

    write(bytes: Slice<uint8>): uint32 | null {
        return write(this.endpoint(0), bytes, null);
    }
    close(index: int32): void {
        close(this.endpoint(index));
    }
    ready(index: int32): Task<void> {
        const port = this.endpoint(index);
        if (index !== 3) {
            return ready(port, index === 0);
        }
        const cell = this.exitReference.clone();
        return readyWhile(
            port,
            false,
            move((): boolean => {
                let guard = cell.value.lock();
                return guard.value;
            }),
        );
    }

    reference(enabled: boolean): void {
        let guard = this.exitReference.value.lock();
        guard.value = enabled;
    }
    signal(number: int32): boolean {
        return signalChild(this.handle(), number);
    }
    reap(): int32 {
        return reapChild(this.handle());
    }
}
