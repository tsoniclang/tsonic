import { isEmpty } from "../text";
import {
    type NativeQueue,
    type Point,
    type Pending,
    type Completion,
    claim,
    synchronize,
    inspect,
    checkpoint,
    recording,
} from "platform:gpu";
import { pooled } from "../threads";

function reason(code: uint32): string {
    if (code === 1) {
        return "GPU index out of range";
    }
    if (code === 2) {
        return "GPU division by zero";
    }
    if (code === 4) {
        return "Invalid GPU lane";
    }
    if (code === 5) {
        return "GPU numeric overflow or invalid shift";
    }
    if (code === 6) {
        return "Invalid GPU conversion";
    }
    return "GPU failure";
}

function waitFor(work: owned<Pending>): Completion {
    return synchronize(move(work));
}

export async function observe(point: Point): Task<uint64 | null> {
    const { entries, wait } = claim(point);
    const completed = await pooled<Completion>(() => waitFor(move(wait)));
    const result = inspect(move(entries), move(completed));
    if (result.code !== 0) {
        const message = reason(result.code);
        if (result.place.isEmpty()) {
            throw new Error(message);
        }
        throw new Error(message + " at " + result.place);
    }
    return result.stamp;
}

export async function done(queue: NativeQueue): Task<void> {
    if (recording(queue)) {
        throw new Error("A GPU recording cannot contain a wait");
    }
    await observe(checkpoint(queue, false));
}
