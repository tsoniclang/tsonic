import { drop } from "lang:classes";
import { setImmediate, ReadableStream, console } from "js:globals";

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
    const note = new Note("failed");
    setImmediate(move((): void => {
        note.show();
        throw new Error("listener failure");
    }));
    const stream = new ReadableStream();
    const reader = stream.getReader();
    await reader.read();
    throw new Error("failed callback went unreported");
}
