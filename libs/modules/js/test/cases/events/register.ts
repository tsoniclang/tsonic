import { AddEventListenerOptions, Event, EventTarget } from "js:events";
import { console } from "js:console";

export function main(): void {
    let target = new EventTarget();
    let options = new AddEventListenerOptions();
    options.once = true;
    let first = target.addEventListener("ping", (event: mut<Event>): void => {
        console.log("first");
        let current = event.currentTarget();
        if (current === null) throw new Error("no target");
        let once = new AddEventListenerOptions();
        once.once = true;
        const next = current.addEventListener("ping", (later: mut<Event>): void => {
            console.log("second");
        }, once);
        if (next.isClosed()) throw new Error("new subscription");
    }, options);
    let ping = new Event("ping");
    target.dispatchEvent(ping);
    if (!first.isClosed()) throw new Error("first subscription");
    console.log("between");
    target.dispatchEvent(ping);
    target.dispatchEvent(ping);
}
