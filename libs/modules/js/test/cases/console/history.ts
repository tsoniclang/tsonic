import { after, next, Position, end, slice, start } from "common:text";
import { Clone } from "lang:capabilities";

// Undo and redo: values that go from one list to another, a borrow of the last one, and a union that is copied.
import { console } from "js:console";

class Insert implements Clone {
    readonly at: uint32;
    readonly text: string;
    constructor(at: uint32, text: string) {
        this.at = at;
        this.text = text;
    }
}

class Delete implements Clone {
    readonly at: uint32;
    readonly text: string;
    constructor(at: uint32, text: string) {
        this.at = at;
        this.text = text;
    }
}

type Edit = Insert | Delete;

class History<T extends Clone> {
    private past: T[];
    private future: T[];
    constructor() {
        this.past = [];
        this.future = [];
    }

    record(this: mut<History<T>>, change: owned<T>): void {
        this.past.push(move(change));
        this.future.clear();
    }
    canUndo(): boolean {
        return this.past.len() > 0;
    }
    canRedo(): boolean {
        return this.future.len() > 0;
    }

    undo(this: mut<History<T>>): borrow<T> {
        const last = this.past.len() - 1;
        this.future.push(this.past.remove(last));
        return this.future[this.future.len() - 1];
    }
    redo(this: mut<History<T>>): borrow<T> {
        const last = this.future.len() - 1;
        this.past.push(this.future.remove(last));
        return this.past[this.past.len() - 1];
    }
}

class Document {
    text: string;
    private history: History<Edit>;
    constructor() {
        this.text = "";
        this.history = new History<Edit>();
    }

    apply(this: mut<Document>, edit: owned<Edit>): void {
        this.text = applied(this.text, edit);
        this.history.record(move(edit));
    }
    undo(this: mut<Document>): boolean {
        if (!this.history.canUndo()) return false;
        const edit: borrow<Edit> = this.history.undo();
        if (is<Insert>(edit)) this.text = applied(this.text, new Delete(edit.at, edit.text));
        else this.text = applied(this.text, new Insert(edit.at, edit.text));
        return true;
    }
    redo(this: mut<Document>): boolean {
        if (!this.history.canRedo()) return false;
        this.text = applied(this.text, this.history.redo());
        return true;
    }
}

function place(text: string, count: uint32): Position {
    let at = text.start();
    for (let i: uint32 = 0; i < count; i += 1) at = text.next(at) ?? text.end();
    return at;
}

function applied(text: string, edit: Edit): string {
    const at = place(text, edit.at);
    const before = text.slice(text.start(), at);
    if (is<Insert>(edit)) return before + edit.text + text.slice(at);
    return before + text.slice(text.after(at, edit.text) ?? at);
}

export function main(): void {
    let document = new Document();
    document.apply(new Insert(0, "Hello world"));
    document.apply(new Insert(5, ","));
    document.apply(new Delete(7, "world"));
    document.apply(new Insert(7, "you"));
    console.log(document.text);
    while (document.undo()) console.log(document.text);
    console.log(`${document.redo()} ${document.redo()} ${document.text}`);
    document.apply(new Insert(6, "!"));
    console.log(`${document.redo()} ${document.text}`);
}
