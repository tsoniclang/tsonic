import { console } from "js:console";
import { Event, EventTarget } from "js:events";
import { ReadableStream } from "js:streams";

export async function main(): Task<void> {
    let target = new EventTarget();
    target.addEventListener("", (event: mut<Event>): void => {
        console.log("first");
        event.stopPropagation();
    });
    target.addEventListener("", (event: mut<Event>): void => {
        throw new Error("listener failure");
    });
    target.addEventListener("", (event: mut<Event>): void => { console.log("third"); });
    let event = new Event("");
    if (target.dispatchEvent(event)) console.log("true");
    // Stay in main until the failed listener reaches the uncaught error path.
    const stream = new ReadableStream();
    const reader = stream.getReader();
    await reader.read();
    throw new Error("missing listener error");
}
