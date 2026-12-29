import { Event, EventInit, EventTarget, AddEventListenerOptions, EventSubscription } from "js:events";
import { AbortController } from "js:abort";
import { console } from "js:console";

function released(): EventSubscription {
    let target = new EventTarget();
    return target.addEventListener("event", (event: mut<Event>): void => { console.log("unexpected"); });
}

function closeDuringDispatch(): void {
    let target = new EventTarget();
    let controller = new AbortController();
    let options = new AddEventListenerOptions();
    options.signal = controller.signal.clone();
    const first = target.addEventListener("change", move((event: mut<Event>): void => {
        let owner = controller.clone();
        owner.abort();
    }));
    const other = target.addEventListener("other", (event: mut<Event>): void => { console.log("wrong type"); });
    const last = target.addEventListener("change", (event: mut<Event>): void => { console.log("removed"); }, options);
    let changed = new Event("change", new EventInit());
    if (changed.cancelable || !target.dispatchEvent(changed)) throw new Error("dispatch");
    if (first.isClosed() || other.isClosed() || !last.isClosed()) throw new Error("abort during delivery");
    let detached = released();
    detached.close();
    if (!detached.isClosed()) throw new Error("released target");
}

export function main(): void {
    closeDuringDispatch();
    let target = new EventTarget();
    let options = new AddEventListenerOptions();
    options.once = true;
    let sub = target.addEventListener("test", (event: mut<Event>): void => {
        if (event.currentTarget() === null || event.target() === null || event.composedPath().len() !== 1) throw new Error("path");
        event.preventDefault();
        console.log("once");
    }, options);
    let init = new EventInit();
    init.cancelable = true;
    let first = new Event("test", init);
    if (target.dispatchEvent(first) || !sub.isClosed()) throw new Error("cancel");
    sub.close();
    if (first.currentTarget() !== null || first.composedPath().len() !== 0 || first.target() === null) throw new Error("cleanup");
    let second = new Event("test");
    if (!target.dispatchEvent(second)) throw new Error("once");
}
