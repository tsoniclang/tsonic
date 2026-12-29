import { replace } from "../ownership";
import type { ChildIO } from "./operations";

function pipe(index: int32): uint8 {
    if (index === 0) {
        return 1;
    }
    if (index === 1) {
        return 2;
    }
    if (index === 2) {
        return 4;
    }
    throw new Error("Invalid child pipe");
}

class Output {
    private bytes: uint8[];
    private taken: boolean;

    constructor() {
        this.bytes = [];
        this.taken = false;
    }

    room(limit: uint32): uint32 {
        const remaining = limit - this.bytes.len();
        return remaining >= 65536 ? 65536 : remaining + 1;
    }

    append(this: mut<Output>, bytes: Slice<uint8>, limit: uint32): boolean {
        const remaining = limit - this.bytes.len();
        const end = bytes.len() > remaining ? remaining : bytes.len();
        for (const byte of bytes.slice(0, end)) {
            this.bytes.push(byte);
        }
        return end === bytes.len();
    }

    collect(this: mut<Output>): uint8[] {
        if (this.taken) {
            throw new Error("Child output already collected");
        }
        this.taken = true;
        return replace(this.bytes, []);
    }
}

export class Child {
    private readonly limit: uint32;
    private readonly started: boolean;
    private readonly signal: int32;
    private channels: uint8;
    private scratch: uint8[];
    private output: Output;
    private errors: Output;
    private failure: string | null;
    private exit: int32 | null;
    private sent: boolean;
    private stopped: boolean;

    constructor(limit: uint32, signal: int32, channels: uint8, problem: string | null) {
        if (channels > 7 || (problem !== null && channels !== 0)) {
            throw new Error("Invalid child pipes");
        }
        this.limit = limit;
        this.started = problem === null;
        this.signal = signal;
        this.channels = channels;
        this.scratch = [];
        this.output = new Output();
        this.errors = new Output();
        this.failure = problem;
        this.exit = null;
        this.sent = false;
        this.stopped = problem !== null;
    }

    status(): int32 | null {
        return this.exit;
    }
    problem(): string | null {
        return this.failure;
    }
    killed(): boolean {
        return this.sent;
    }
    running(): boolean {
        return this.started && this.exit === null;
    }
    interests(): uint8 {
        return this.running() ? this.channels | 8 : this.channels;
    }
    owns(index: int32): boolean {
        return (this.channels & pipe(index)) !== 0;
    }

    takePipe(this: mut<Child>, index: int32): boolean {
        if (!this.owns(index)) {
            return false;
        }
        this.channels ^= pipe(index);
        return true;
    }

    private close(this: mut<Child>, io: ChildIO, index: int32): void {
        if (this.takePipe(index)) {
            io.close(index);
        }
    }

    closeInput(this: mut<Child>, io: ChildIO): void {
        this.close(io, 0);
    }

    release(this: mut<Child>, io: ChildIO): void {
        try {
            this.close(io, 0);
        } finally {
            try {
                this.close(io, 1);
            } finally {
                this.close(io, 2);
            }
        }
    }

    waitStatus(this: mut<Child>, io: ChildIO): void {
        if (!this.running()) {
            return;
        }
        this.exit = io.reap();
        try {
            this.closeInput(io);
        } finally {
            io.close(3);
        }
    }

    sendSignal(this: mut<Child>, io: ChildIO, number: int32): boolean {
        if (!this.running() || !io.signal(number)) {
            return false;
        }
        this.sent = true;
        return true;
    }

    expired(this: mut<Child>, io: ChildIO): void {
        if (this.stopped) {
            return;
        }
        this.stopped = true;
        try {
            this.sendSignal(io, this.signal);
        } finally {
            this.release(io);
        }
    }

    readOutput(this: mut<Child>, io: ChildIO, index: int32): boolean {
        if (index !== 1 && index !== 2) {
            throw new Error("Invalid child output");
        }
        if (!this.owns(index)) {
            return true;
        }
        const room = index === 1 ? this.output.room(this.limit) : this.errors.room(this.limit);
        if (this.scratch.len() < room) {
            this.scratch.resize(room, 0);
        }
        const count = io.read(index, this.scratch.slice(0, room));
        if (count === null) {
            return false;
        }
        if (count === 0) {
            this.close(io, index);
            return true;
        }
        const bytes = this.scratch.slice(0, count);
        const fits = index === 1 ? this.output.append(bytes, this.limit) : this.errors.append(bytes, this.limit);
        if (fits) {
            return false;
        }
        this.failure = "ENOBUFS";
        this.expired(io);
        return true;
    }

    collect(this: mut<Child>, index: int32): uint8[] {
        if (this.owns(index)) {
            throw new Error("Child output is still open");
        }
        if (index === 1) {
            return this.output.collect();
        }
        if (index === 2) {
            return this.errors.collect();
        }
        throw new Error("Invalid child output");
    }
}
