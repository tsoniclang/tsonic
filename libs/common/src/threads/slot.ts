import { typeid } from "lang:ast";
import { Send, Sync } from "lang:capabilities";
import { once } from "lang:ownership";
import { unsafe } from "lang:unsafe";
import { ProcessScope, ThreadScope, ExecutorScope, reserve } from "platform:loop";
import { Allocation } from "../allocation";
import { Arc } from "../arc";
import { Rc } from "../rc";

class Header {}

function retire<T>(id: Allocation<Header, T>): void {
    try {
        const owner = unsafe(() => id.take());
    } finally {
        const header = unsafe(() => id.release());
    }
}

function identity<T>(owner: owned<T>): Allocation<Header, T> {
    return unsafe(() => new Allocation<Header, T>(new Header(), move(owner)));
}

export function slot<T extends Send & Sync>(scope: ProcessScope, make: owned<() => T>): Arc<T> {
    const key = typeid<T>();
    const entry = unsafe(() => reserve<Header, Arc<T>>(scope, key));
    const live = entry.current();
    if (live !== null) {
        return unsafe(() => live.value()).clone();
    }
    const id = identity<Arc<T>>(new Arc<T>(make()));
    // No retirement job. A detached reader may have acquired this address
    // just before main exits and still need to take its own strong claim.
    unsafe(() => move(entry).publish(id));
    return unsafe(() => id.value()).clone();
}

export function slot<T>(scope: ThreadScope, make: owned<() => T>): Rc<T> {
    const key = typeid<T>();
    const entry = unsafe(() => reserve<Header, Rc<T>>(scope, key));
    const live = entry.current();
    if (live !== null) {
        return unsafe(() => live.value()).clone();
    }
    // All throwing construction precedes publication. An uncommitted
    // reservation resets the entry and wakes contenders on either failure.
    const id = identity<Rc<T>>(new Rc<T>(make()));
    const cleanup: once<() => void> = move((): void => {
        retire<Rc<T>>(id);
    });
    unsafe(() => move(entry).publish(id, move(cleanup)));
    // The registry already owns the original even if cloning fails.
    return unsafe(() => id.value()).clone();
}

export function slot<T>(scope: ExecutorScope, make: owned<() => T>): Rc<T> {
    const key = typeid<T>();
    const entry = unsafe(() => reserve<Header, Rc<T>>(scope, key));
    const live = entry.current();
    if (live !== null) {
        return unsafe(() => live.value()).clone();
    }
    // All throwing construction precedes publication. An uncommitted
    // reservation resets the entry and wakes contenders on either failure.
    const id = identity<Rc<T>>(new Rc<T>(make()));
    const cleanup: once<() => void> = move((): void => {
        retire<Rc<T>>(id);
    });
    unsafe(() => move(entry).publish(id, move(cleanup)));
    // The registry already owns the original even if cloning fails.
    return unsafe(() => id.value()).clone();
}

// The live share, or null. The reservation ends without a publication, so nothing is created.
export function current<T>(scope: ExecutorScope): Rc<T> | null {
    const key = typeid<T>();
    const entry = unsafe(() => reserve<Header, Rc<T>>(scope, key));
    const live = entry.current();
    if (live === null) {
        return null;
    }
    return unsafe(() => live.value()).clone();
}
