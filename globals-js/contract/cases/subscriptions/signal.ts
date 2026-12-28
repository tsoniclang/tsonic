import { startsWith } from "common:text";
import { console } from "js:console";
import { Event, EventTarget, AddEventListenerOptions } from "js:events";
import { AbortController } from "js:abort";

export function main(): void {
    let target = new EventTarget();
    let controller = new AbortController();
    let options = new AddEventListenerOptions();
    options.signal = controller.signal.clone();
    const sub = target.addEventListener("go", (e: mut<Event>): void => { console.log("unexpected"); }, options);
    controller.abort();
    if (!sub.isClosed()) throw new Error("signal link");
    const late = target.addEventListener("go", (e: mut<Event>): void => { console.log("late"); }, options);
    if (!late.isClosed()) throw new Error("late signal link");
    let once = new AddEventListenerOptions();
    once.once = true;
    target.addEventListener("go", (e: mut<Event>): void => {
        let recursive = new EventTarget();
        try { recursive.dispatchEvent(e); }
        catch (error) {
            if (!error.message.startsWith("ERR_EVENT_RECURSION:")) throw move(error);
            console.log("recursive");
        }
        e.stopImmediatePropagation();
    }, once);
    target.addEventListener("go", (e: mut<Event>): void => { console.log("next"); });
    let event = new Event("go");
    target.dispatchEvent(event);
    target.dispatchEvent(event);
}
