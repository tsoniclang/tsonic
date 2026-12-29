// Code outside can have it, so in output for a worker the count and the value are in shared memory.
export function given(handle: Shared<Atomic<int32>>): void {}

function closeCopy(s: owned<Shared<Atomic<int32>>>): int32 {
    return s.value.load();
}

export function retain(n: uint32): int32 {
    const handle = new Shared<Atomic<int32>>(new Atomic<int32>(1));
    let sum: int32 = 0;
    for (let i: uint32 = 0; i < n; i += 1) {
        sum += closeCopy(copy(handle));
    }
    return sum;
}

export function upgrade(n: uint32): int32 {
    const handle = new Shared<Atomic<int32>>(new Atomic<int32>(1));
    const weak = handle.weak();
    let sum: int32 = 0;
    for (let i: uint32 = 0; i < n; i += 1) {
        const live = weak.upgrade();
        if (live !== null) {
            sum += live.value.load();
        }
    }
    return sum;
}
