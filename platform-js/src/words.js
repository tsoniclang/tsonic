// A sequentially consistent read-modify-write supplies both directions.
const fence = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT));

export function acquireFence() { Atomics.load(fence, 0); }
export function releaseFence() { Atomics.store(fence, 0, 0); }
export function acqRelFence() { Atomics.exchange(fence, 0, 0); }
export function seqCstFence() { Atomics.exchange(fence, 0, 0); }
