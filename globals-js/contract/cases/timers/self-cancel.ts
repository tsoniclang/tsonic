import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { drop } from "lang:classes";

import { setInterval, Timer } from "js:timers";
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

class Current {
    timer: Timer | null;
    constructor() { this.timer = null; }
}

function repeating(done: ReadableStreamDefaultController): void {
    const current = new Rc<Mutex<Current>>(new Mutex<Current>(new Current()));
    const self = current.clone();
    const note = new Note("interval");
    const finish = done.clone();
    const timer = setInterval(move((): void => {
        {
            let lock = self.value.lock();
            const active = lock.value.timer.clone();
            if (active === null) throw new Error("not scheduled");
            active.cancel();
            active.cancel();
        }
        note.show();
        finish.close();
    }), 1);
    let lock = current.value.lock();
    lock.value.timer = move(timer);
}

export async function main(): Task<void> {
    let source = new ReadableStreamSource();
    source.start = async (controller: ReadableStreamDefaultController): Task<void> => {
        repeating(controller);
    };
    const stream = new ReadableStream(move(source));
    const reader = stream.getReader();
    const result = await reader.read();
    if (!result.done) throw new Error("unexpected data");
    reader.releaseLock();
}
