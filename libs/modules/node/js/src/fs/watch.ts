import { AsyncSequence } from "lang:sequences";
import { FSWatcherHandle, watchChanges, watchErrors, watchIterableNative } from "./watch-host.js";
export { closeWatchNative, startWatchNative } from "./watch-host.js";
import { EventSubscription } from "../events";
import { WatchEvent } from "./stats";

function changeSink(
    listener: owned<(event: WatchEvent) => void>,
): origins<(eventType: string, filename: string | null) => void, listener> {
    const stored = move(listener);
    return move((eventType: string, filename: string | null): void => {
        stored(new WatchEvent(eventType, filename));
    });
}

export function listenChanges(
    handle: FSWatcherHandle,
    listener: owned<(event: WatchEvent) => void>,
): origins<EventSubscription, listener> {
    const remove = watchChanges(handle, changeSink(move(listener)));
    return new EventSubscription(move(remove));
}

export function listenErrors(
    handle: FSWatcherHandle,
    listener: owned<(error: Error) => void>,
): origins<EventSubscription, listener> {
    const remove = watchErrors(handle, move(listener));
    return new EventSubscription(move(remove));
}

export async function* watchEventSequence(
    path: owned<string>,
    persistent: owned<boolean>,
    recursive: owned<boolean>,
): AsyncSequence<WatchEvent> {
    const reader = watchIterableNative(path, persistent, recursive);
    try {
        while (true) {
            const record = await reader.next();
            if (record === null) {
                return;
            }
            yield new WatchEvent(record.eventType(), record.filename());
        }
    } finally {
        reader.close();
    }
}
