import { Weak } from "common:rc";
import { isEmpty } from "common:text";
import { AsyncSequence } from "lang:sequences";
import { EventSubscription } from "../events";
import { emitUncaught, uncaught } from "../events/transport";
import { background } from "common:tasks";
import { basename, resolve } from "../path";
import { setImmediate } from "../timers/promises";
import { Watch, type Observation } from "common:fs/watch";
import { WatchEvent } from "./stats";
import { FSWatcherHandle, Source } from "./watch-handles";

function open(path: string, recursive: boolean, persistent: boolean): Watch {
    const absolute = path.isEmpty() ? "" : resolve(path);
    return new Watch(absolute, basename(absolute), recursive, persistent);
}

function deliver(owner: Weak<Source>, event: WatchEvent): void {
    const live = owner.upgrade();
    if (live === null) {
        return;
    }
    for (const entry of live.value.changes.snapshot()) {
        if (entry.value.id.load() === 0) {
            continue;
        }
        try {
            entry.value.handler(event);
        } catch (error) {
            uncaught(move(error));
        }
    }
}

function fail(owner: Weak<Source>, error: owned<Error>): void {
    const live = owner.upgrade();
    if (live === null || live.value.watch.closed()) {
        return;
    }
    try {
        emitUncaught(live.value.errors, move(error));
    } finally {
        live.value.close();
    }
}

async function receive(owner: owned<Weak<Source>>, watch: owned<Watch>): Task<void> {
    let count: uint32 = 0;
    while (!watch.closed()) {
        let observation: Observation | null = null;
        try {
            observation = await watch.next();
        } catch (error) {
            fail(owner, move(error));
            return;
        }
        if (observation === null || watch.closed()) {
            return;
        }
        deliver(owner, new WatchEvent(observation.kind, observation.name));
        count += 1;
        if (count === 32 && !watch.closed()) {
            count = 0;
            await setImmediate();
        }
    }
}

export function startWatchNative(path: string, persistent: boolean, recursive: boolean): FSWatcherHandle {
    const watch = open(path, recursive, persistent);
    const handle = new FSWatcherHandle(watch.clone());
    background(receive(handle.source.downgrade(), move(watch)));
    return move(handle);
}

export function closeWatchNative(handle: FSWatcherHandle): void {
    handle.source.value.close();
}

export function closedWatchNative(handle: FSWatcherHandle): boolean {
    return handle.source.value.watch.closed();
}

export function listenChanges(
    handle: FSWatcherHandle,
    listener: owned<(event: WatchEvent) => void>,
): origins<EventSubscription, listener> {
    if (closedWatchNative(handle)) {
        return new EventSubscription((): void => {});
    }
    return handle.source.value.changes.add(move(listener));
}

export function listenErrors(
    handle: FSWatcherHandle,
    listener: owned<(error: Error) => void>,
): origins<EventSubscription, listener> {
    if (closedWatchNative(handle)) {
        return new EventSubscription((): void => {});
    }
    return handle.source.value.errors.add(move(listener));
}

export async function* watchEventSequence(
    path: owned<string>,
    persistent: owned<boolean>,
    recursive: owned<boolean>,
): AsyncSequence<WatchEvent> {
    const watch = open(path, recursive, persistent);
    try {
        while (!watch.closed()) {
            const event = await watch.next();
            if (event === null) {
                break;
            }
            yield new WatchEvent(event.kind, event.name);
        }
    } finally {
        watch.close();
    }
}
