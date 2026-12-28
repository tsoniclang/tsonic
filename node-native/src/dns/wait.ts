import { NativeSignal, nativeWait, nativeWake, nativeSignal } from "../events/wake";
import {
    ResolverRef, Query, beginQuery, currentResolver, listenForCancel, complete, checkAnswer,
    readiness, interestCount, advance
} from "./native";

// The first readiness, deadline or cancellation wakes the owner. Keep the
// task result, including a registration error, until the owner takes it.
async function watch(query: Query, index: uint32, owner: NativeSignal, first: owned<Shared<Atomic<uint32>>>): Task<void> {
    try { await readiness(query, index); }
    finally {
        if (first.value.load() === 0) {
            first.value.store(index + 1);
            nativeWake(owner);
        }
    }
}

async function ready(query: Query): Task<uint32> {
    const signal = nativeSignal();
    const wait = nativeWait(signal);
    listenForCancel(query, signal);
    const first = new Shared<Atomic<uint32>>(new Atomic<uint32>(0));
    let tasks: Task<void>[] = [];
    const count = interestCount(query);
    // Slot zero waits for the deadline.
    for (let i: uint32 = 0; i <= count; i += 1) {
        tasks.add(watch(query, i, signal, copy(first)));
    }
    await move(wait);
    const index = first.value.load();
    if (index === 0) throw new Error("ECANCELLED: DNS query cancelled");
    const winner = tasks.remove(index - 1);
    await move(winner);
    return index - 1;
}

export async function resolve(source: ResolverRef | null, name: string, kind: int32): Task<Query> {
    const query = beginQuery(source ?? currentResolver(), name, kind);
    while (!complete(query)) {
        const index = await ready(query);
        // ready has dropped all losing waits before c-ares may close a descriptor.
        advance(query, index);
    }
    checkAnswer(query);
    return query;
}
