import { typeid } from "lang:ast";
import { Clone, Send, Sync } from "lang:capabilities";
import { once } from "lang:ownership";
import { unsafe } from "lang:unsafe";
import { ProcessScope, ThreadScope, ExecutorScope, Reservation, reserve } from "platform:loop";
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

function initialize<T extends Clone>(entry: owned<Reservation<Header, T>>, make: owned<() => T>): T {
    const live = entry.current();
    if (live !== null) {
        return unsafe(() => live.value()).clone();
    }

    // All throwing construction precedes publication. An uncommitted
    // reservation resets the entry and wakes contenders on either failure.
    const owner = make();
    const id = unsafe(() => new Allocation<Header, T>(new Header(), move(owner)));
    const address = id;
    const cleanup: once<() => void> = move((): void => {
        retire<T>(address);
    });
    unsafe(() => move(entry).publish(id, move(cleanup)));
    // The registry already owns the original even if cloning fails.
    return unsafe(() => id.value()).clone();
}

export function slot<T extends Send & Sync>(scope: ProcessScope, make: owned<() => T>): Arc<T> {
    const key = typeid<T>();
    const entry = unsafe(() => reserve<Header, Arc<T>>(scope, key));
    const live = entry.current();
    if (live !== null) {
        return unsafe(() => live.value()).clone();
    }
    const owner = new Arc<T>(make());
    const id = unsafe(() => new Allocation<Header, Arc<T>>(new Header(), move(owner)));
    // No retirement job. A detached reader may have acquired this address
    // just before main exits and still need to take its own strong claim.
    unsafe(() => move(entry).publish(id));
    return unsafe(() => id.value()).clone();
}

export function slot<T>(scope: ThreadScope, make: owned<() => T>): Rc<T> {
    const key = typeid<T>();
    const entry = unsafe(() => reserve<Header, Rc<T>>(scope, key));
    return initialize<Rc<T>>(
        move(entry),
        move((): Rc<T> => new Rc<T>(make())),
    );
}

export function slot<T>(scope: ExecutorScope, make: owned<() => T>): Rc<T> {
    const key = typeid<T>();
    const entry = unsafe(() => reserve<Header, Rc<T>>(scope, key));
    return initialize<Rc<T>>(
        move(entry),
        move((): Rc<T> => new Rc<T>(make())),
    );
}
