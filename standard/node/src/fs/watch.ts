import { EventSubscription } from "../events";
import { emitUncaught, uncaught, watchSource } from "../events/transport";
import { basename, resolve } from "../path";
import { setImmediate } from "../timers/promises";
import { NativeWatch, watchOpen, watchClose, watchClosed, watchReady, watchNext, watchName } from "./inotify";
import { WatchEvent } from "./stats";
import { FSWatcherHandle, Source } from "./watch-handles";

function open(path: string, recursive: boolean): NativeWatch {
    const absolute = path.isEmpty ? "" : resolve(path);
    return watchOpen(absolute, basename(absolute), recursive);
}

function deliver(owner: Weak<Source>, event: WatchEvent): void {
    const live = owner.upgrade();
    if (live === null) return;
    for (const entry of live.value.changes.snapshot()) {
        if (entry.value.id.load() === 0) continue;
        try { entry.value.handler(event); }
        catch (error) { uncaught(error); }
    }
}

function fail(owner: Weak<Source>, error: Error): void {
    const live = owner.upgrade();
    if (live === null || watchClosed(live.value.watch)) return;
    try { emitUncaught(live.value.errors, error); }
    finally { live.value.close(); }
}

async function receive(owner: owned<Weak<Source>>, watch: NativeWatch): Task<void> {
    let count: uint32 = 0;
    while (!watchClosed(watch)) {
        let kind: string | null = null;
        try {
            kind = watchNext(watch);
            if (kind === null) {
                count = 0;
                await watchReady(watch);
                continue;
            }
        } catch (error) {
            fail(owner, error);
            return;
        }
        if (kind !== null) deliver(owner, new WatchEvent(kind, watchName(watch)));
        count += 1;
        if (count === 32 && !watchClosed(watch)) {
            count = 0;
            await setImmediate();
        }
    }
}

export function startWatchNative(path: string, persistent: boolean, recursive: boolean): FSWatcherHandle {
    const watch = open(path, recursive);
    const handle = new FSWatcherHandle(watch);
    watchSource(receive(handle.source.weak(), watch));
    return move(handle);
}

export function closeWatchNative(handle: FSWatcherHandle): void {
    handle.source.value.close();
}

export function closedWatchNative(handle: FSWatcherHandle): boolean {
    return watchClosed(handle.source.value.watch);
}

export function listenChanges(
    handle: FSWatcherHandle, listener: owned<(event: WatchEvent) => void>
): origins<EventSubscription, listener> {
    if (closedWatchNative(handle)) return new EventSubscription((): void => {});
    return handle.source.value.changes.add(move(listener));
}

export function listenErrors(
    handle: FSWatcherHandle, listener: owned<(error: Error) => void>
): origins<EventSubscription, listener> {
    if (closedWatchNative(handle)) return new EventSubscription((): void => {});
    return handle.source.value.errors.add(move(listener));
}

export async function* watchEventSequence(
    path: owned<string>, persistent: owned<boolean>, recursive: owned<boolean>
): AsyncSequence<WatchEvent> {
    const watch = open(path, recursive);
    try {
        while (!watchClosed(watch)) {
            const kind = watchNext(watch);
            if (kind === null) await watchReady(watch);
            else yield new WatchEvent(kind, watchName(watch));
        }
    } finally { watchClose(watch); }
}
