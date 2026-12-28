import { Copyable } from "lang:capabilities";
import { Mutex } from "lang:threads";
import { List, Entry } from "common:events/list";
export { Entry } from "common:events/list";
import { uncaught } from "common:tasks";
import { EventSubscription } from "../events";

export { uncaught } from "common:tasks";

function detach<F>(list: Weak<Mutex<List<F>>>, id: uint64): void {
    const live = list.upgrade();
    if (live === null) return;
    let removed: Shared<Entry<F>> | null = null;
    {
        using guard = live.value.lock();
        removed = guard.value.remove(id);
    }
}

export class Listeners<F> implements Copyable {
    private readonly list: Shared<Mutex<List<F>>>;

    constructor() {
        this.list = new Shared<Mutex<List<F>>>(new Mutex<List<F>>(new List<F>()));
    }

    add(handler: owned<F>): origins<EventSubscription, handler> {
        const id = List.appendLocked<F>(this.list, move(handler));
        const weak = this.list.weak();
        return new EventSubscription(move((): void => { detach<F>(weak, id); }));
    }

    clear(): void {
        let entries: Shared<Entry<F>>[] = [];
        {
            using guard = this.list.value.lock();
            entries = guard.value.drain();
        }
    }

    snapshot(): Shared<Entry<F>>[] {
        using guard = this.list.value.lock();
        return guard.value.copyEntries();
    }
}

export function emitError(list: Listeners<(error: Error) => void>, error: Error): boolean {
    let delivered = false;
    for (const entry of list.snapshot()) {
        if (entry.value.id.load() === 0) continue;
        delivered = true;
        try { entry.value.handler(error); }
        catch (failure) { uncaught(move(failure)); }
    }
    return delivered;
}

export function emitUncaught(list: Listeners<(error: Error) => void>, error: owned<Error>): void {
    if (!emitError(list, error)) uncaught(move(error));
}

export async function dispatch(
    task: owned<Task<void>>, failure: owned<((error: Error) => void) | null>
): Task<void> {
    try {
        await move(task);
    } catch (error) {
        if (failure === null) throw move(error);
        failure(error);
    }
}
