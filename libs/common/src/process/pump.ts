import type { Child } from "./child";
import type { ChildIO } from "./operations";

export function remaining(timeout: uint32, elapsed: uint64): int32 {
    if (timeout === 0) {
        return -1;
    }
    const budget = uint64(timeout) * 1000000;
    if (elapsed >= budget) {
        return 0;
    }
    const left = (budget - elapsed + 999999) / 1000000;
    return left > 2147483647 ? 2147483647 : int32(left);
}

function writeInput(child: mut<Child>, io: ChildIO, input: Slice<uint8>, offset: uint32): uint32 {
    if (!child.owns(0)) {
        return offset;
    }
    if (offset === input.len()) {
        child.closeInput(io);
        return offset;
    }
    const count = io.write(input.slice(offset));
    if (count === null) {
        child.closeInput(io);
        return offset;
    }
    if (count > input.len() - offset) {
        throw new Error("Child write exceeded input range");
    }
    const next = offset + count;
    if (next === input.len()) {
        child.closeInput(io);
    }
    return next;
}

export function collectSync(child: mut<Child>, io: ChildIO, input: Slice<uint8>, timeout: uint32): void {
    if (child.interests() === 0) {
        return;
    }
    let duration = timeout;
    try {
        const start = duration === 0 ? 0 : io.now();
        let offset = writeInput(child, io, input, 0);
        while (child.interests() !== 0) {
            const delay = duration === 0 ? -1 : remaining(duration, io.now() - start);
            if (delay === 0) {
                child.expired(io);
                duration = 0;
                continue;
            }
            const ready = io.wait(child.interests(), delay);
            if ((ready & 8) !== 0) {
                child.waitStatus(io);
            }
            if ((ready & 1) !== 0) {
                offset = writeInput(child, io, input, offset);
            }
            if ((ready & 2) !== 0) {
                child.readOutput(io, 1);
            }
            if ((ready & 4) !== 0) {
                child.readOutput(io, 2);
            }
        }
    } finally {
        child.release(io);
    }
}
