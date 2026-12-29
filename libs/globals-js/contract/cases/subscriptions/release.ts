import { drop } from "lang:classes";
import { EventTarget, Event, AddEventListenerOptions } from "js:events";
import { console } from "js:console";

class Note {
    readonly name: string;

    constructor(name: string) {
        this.name = name;
    }

    show(): void { console.log("called " + this.name); }

    @drop
    release(this: mut<Note>): void {
        try { console.log("released " + this.name); } catch {}
    }
}

export function main(): void {
    let target = new EventTarget();
    const cancelled = new Note("removed");
    let token = target.addEventListener("done", move((event: mut<Event>): void => { cancelled.show(); }));
    token.close();
    token.close();
    const once = new Note("once");
    let options = new AddEventListenerOptions();
    options.once = true;
    target.addEventListener("done", move((event: mut<Event>): void => { once.show(); }), options);
    let event = new Event("done");
    target.dispatchEvent(event);
    target.dispatchEvent(event);
    const untouched = new Note("unused");
    target.addEventListener("other", move((event: mut<Event>): void => { untouched.show(); }));
}
