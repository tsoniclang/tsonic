import { AsyncSequence } from "lang:sequences";
import { EventSubscription } from "../events";
import { FSWatcherHandle } from "./watch-handles";
import { WatchOptions } from "./options";
import { WatchEvent } from "./stats";

import {
    closeWatchNative,
    closedWatchNative,
    startWatchNative,
    listenChanges,
    listenErrors,
    watchEventSequence,
} from "./watch";

export class FSWatcher {
    private readonly handle: FSWatcherHandle;

    private readonly initial: EventSubscription;

    constructor(handle: owned<FSWatcherHandle>, listener: owned<(event: WatchEvent) => void>) {
        this.initial = listenChanges(handle, move(listener));
        this.handle = move(handle);
    }

    onError(listener: owned<(error: Error) => void>): origins<EventSubscription, listener> {
        return listenErrors(this.handle, move(listener));
    }

    onChange(listener: owned<(event: WatchEvent) => void>): origins<EventSubscription, listener> {
        return listenChanges(this.handle, move(listener));
    }

    close(): void {
        this.initial.close();
        closeWatchNative(this.handle);
    }
    isClosed(): boolean {
        return closedWatchNative(this.handle);
    }
}

export function watch(path: string, listener: owned<(event: WatchEvent) => void>): origins<FSWatcher, listener> {
    return watch(path, new WatchOptions(), move(listener));
}

export function watch(
    path: string,
    options: WatchOptions,
    listener: owned<(event: WatchEvent) => void>,
): origins<FSWatcher, listener> {
    const handle = startWatchNative(path, options.persistent ?? true, options.recursive ?? false);
    return new FSWatcher(move(handle), move(listener));
}

export function watchAsync(path: string): AsyncSequence<WatchEvent> {
    return watchEventSequence(path.clone(), true, false);
}

export function watchAsync(path: string, options: WatchOptions): AsyncSequence<WatchEvent> {
    return watchEventSequence(path.clone(), options.persistent ?? true, options.recursive ?? false);
}
