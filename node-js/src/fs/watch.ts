import { watchChanges, watchErrors } from "./watch-host.js";
export { closeWatchNative, closedWatchNative, startWatchNative } from "./watch-host.js";
import { EventSubscription } from "../events";
import { FSWatcherHandle } from "./watch-handles";
import { WatchEvent } from "./stats";

type WatchRecord = { eventType: string, filename: string | null };

declare function watchIterableNative(
    path: string, persistent: boolean, recursive: boolean
): AsyncSequence<WatchRecord>;

function changeSink(
    listener: owned<(event: WatchEvent) => void>
): origins<(eventType: string, filename: string | null) => void, listener> {
    const stored = move(listener);
    return move((eventType: string, filename: string | null): void => {
        stored(new WatchEvent(eventType, filename));
    });
}

export function listenChanges(
    handle: FSWatcherHandle, listener: owned<(event: WatchEvent) => void>
): origins<EventSubscription, listener> {
    const remove = watchChanges(handle, changeSink(move(listener)));
    return new EventSubscription(move(remove));
}

export function listenErrors(
    handle: FSWatcherHandle, listener: owned<(error: Error) => void>
): origins<EventSubscription, listener> {
    const remove = watchErrors(handle, move(listener));
    return new EventSubscription(move(remove));
}

export async function* watchEventSequence(
    path: owned<string>, persistent: owned<boolean>, recursive: owned<boolean>
): AsyncSequence<WatchEvent> {
    for await (const record of watchIterableNative(path, persistent, recursive)) {
        yield new WatchEvent(record.eventType, record.filename);
    }
}
