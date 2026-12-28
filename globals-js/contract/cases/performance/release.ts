import { drop } from "lang:classes";
import { PerformanceObserver, PerformanceObserverEntryList, PerformanceObserverInit } from "js:performance";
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
    const item = new Note("observer");
    let observer = new PerformanceObserver(move((entries: PerformanceObserverEntryList): void => { item.show(); }));
    let options = new PerformanceObserverInit();
    options.type = "mark";
    observer.observe(options);
    observer.disconnect();
    observer.observe(options);
    console.log("resumed");
}
