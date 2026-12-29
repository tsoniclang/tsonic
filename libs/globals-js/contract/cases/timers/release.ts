import { drop } from "lang:classes";
import { setTimeout } from "js:timers";
import { ReadableStream, ReadableStreamSource, ReadableStreamDefaultController } from "js:streams";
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

export async function main(): Task<void> {
    const second = new Note("cancelled");
    const timer = setTimeout(move((): void => { second.show(); }), 100);
    timer.cancel();
    timer.cancel();
    let source = new ReadableStreamSource();
    source.start = move(async (controller: ReadableStreamDefaultController): Task<void> => {
        const done = controller.clone();
        const first = new Note("run");
        setTimeout(move((): void => {
            first.show();
            done.close();
        }), 1);
    });
    const stream = new ReadableStream(move(source));
    const reader = stream.getReader();
    const result = await reader.read();
    if (!result.done) throw new Error("unexpected data");
    reader.releaseLock();
}
