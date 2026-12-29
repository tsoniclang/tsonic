import { Queue } from "../collections/queue";

export function capacityLeft(capacity: int64, pending: uint64): int64 {
    if (pending > 0x7fffffffffffffff) {
        return -0x7fffffffffffffff;
    }
    return capacity - int64(pending);
}

export class ByteQueue {
    private chunks: Queue<uint8[]>;
    private bytes: uint64;

    constructor() {
        this.chunks = new Queue<uint8[]>();
        this.bytes = 0;
    }

    count(): uint32 {
        return this.chunks.len();
    }
    byteCount(): uint64 {
        return this.bytes;
    }
    isEmpty(): boolean {
        return !this.chunks.hasValue();
    }

    spare(capacity: int64): int64 {
        return capacityLeft(capacity, uint64(this.count()));
    }

    wants(capacity: int64, waiting: uint32): boolean {
        return this.count() < waiting || this.spare(capacity) > 0;
    }

    backpressured(mark: uint32): boolean {
        return mark > 0 && this.bytes >= uint64(mark);
    }

    push(this: mut<ByteQueue>, chunk: owned<uint8[]>): void {
        this.bytes += uint64(chunk.len());
        this.chunks.push(move(chunk));
    }

    take(this: mut<ByteQueue>): uint8[] {
        const chunk = this.chunks.take();
        this.bytes -= uint64(chunk.len());
        return move(chunk);
    }

    clear(this: mut<ByteQueue>): void {
        this.chunks.clear();
        this.bytes = 0;
    }
}
