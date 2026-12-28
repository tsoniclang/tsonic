import { Event } from "js:events";

export function main(): void {
    let event = new Event("open");
    if (event.type !== "open" || event.defaultPrevented()) throw new Error("event");
    event.preventDefault();
    if (event.defaultPrevented()) throw new Error("not cancelable");
}
