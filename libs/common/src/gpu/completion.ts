import { isEmpty } from "../text";
import {
    type NativeQueue,
    type Point,
    type Pending,
    type Observation,
    claim,
    synchronize,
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

function waitFor(work: owned<Pending>): Observation {
    return synchronize(move(work));
}

export async function observe(point: Point): Task<uint64 | null> {
    const work = claim(point);
    const result = await pooled<Observation>(() => waitFor(move(work)));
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
