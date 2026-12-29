import type { At } from "./device";
import { linear, threads, lane, waveIndex } from "./position";
import { Numeric, Combine, Shuffle, BitIndex, Fault, fold } from "./cooperate";

type Read<T extends Numeric> = (index: uint32) => T;
type Write<T extends Numeric> = (index: uint32, value: T) => void;

// Scratch belongs to this original group call. No lane may skip a barrier.
export function group<T extends Numeric>(
    at: At,
    value: T,
    width: uint32,
    read: Read<T>,
    write: Write<T>,
    scan: boolean,
    combine: Combine<T>,
    vote: (test: boolean) => uint64,
    shuffle: Shuffle<T>,
    first: BitIndex,
    leading: BitIndex,
): T {
    const shape = at.grid.threads;
    const count = threads(shape);
    const index = linear(at.thread, shape);
    const wave = waveIndex(index, width);
    const local = lane(index, width);
    const waves = (count + width - 1) / width;
    const mask = vote(true);
    const participants = vote(index < waves);
    const part = fold<T>(value, local, width, mask, scan, combine, shuffle, first, leading);
    // At most 1024 threads of width 32 or 64 need at most 32 slots.
    if (scan) {
        if (local === width - 1 || index === count - 1) {
            const total = part + value;
            write(wave, total);
        }
    } else if (local === 0) {
        write(wave, part);
    }
    at.barrier();
    if (index < waves) {
        const subtotal = read(index);
        const result = fold<T>(subtotal, local, width, participants, scan, combine, shuffle, first, leading);
        write(index, result);
    }
    at.barrier();
    const answer = read(wave);
    at.barrier();
    return scan ? answer + part : answer;
}

export function broadcast<T extends Numeric>(
    at: At,
    value: T,
    source: uint32,
    read: Read<T>,
    write: Write<T>,
    site: uint32,
    record: Fault,
): T {
    const shape = at.grid.threads;
    const index = linear(at.thread, shape);
    // One slot for each possible thread of this group.
    write(index, value);
    at.barrier();
    let result: T = 0;
    if (source < threads(shape)) {
        result = read(source);
    } else {
        record(4, site);
    }
    at.barrier();
    return result;
}
