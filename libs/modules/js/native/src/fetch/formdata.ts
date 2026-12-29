import { Mutex } from "common:mutex";
import { Rc } from "common:rc";
import { Clone } from "lang:capabilities";

import { FetchInput } from "./handles";
import { Blob, File, bytesOf } from "./blob";
import { FormDataEntry } from "./model";

export class Field implements Clone {
    readonly name: string;
    readonly value: string | Blob;
    readonly fileName: string | null;

    constructor(name: string, value: string | Blob, fileName: string | null) {
        this.name = name;
        this.value = value.clone();
        this.fileName = fileName;
    }
}

class List {
    items: Field[];
    constructor() {
        this.items = [];
    }
    find(name: string): uint32 {
        let i: uint32 = 0;
        while (i < this.items.len() && this.items[i].name !== name) {
            i += 1;
        }
        return i;
    }
    remove(this: mut<List>, name: string): uint32 {
        const start = this.find(name);
        let i = start;
        while (i < this.items.len()) {
            if (this.items[i].name === name) {
                this.items.remove(i);
            } else {
                i += 1;
            }
        }
        return start;
    }
}

export class NativeFormData implements Clone {
    readonly list: Rc<Mutex<List>>;
    constructor() {
        this.list = new Rc<Mutex<List>>(new Mutex<List>(new List()));
    }
}

export function fieldsOf(form: FormData): Field[] {
    let slot = new FetchInput<NativeFormData>();
    form.prepare(slot);
    const handle = slot.get();
    let guard = handle.list.value.lock();
    let snapshot: Field[] = [];
    snapshot.reserve(guard.value.items.len());
    for (const field of guard.value.items) {
        snapshot.push(field.clone());
    }
    return move(snapshot);
}

export class FormData implements Clone {
    private readonly handle: NativeFormData;
    constructor() {
        this.handle = new NativeFormData();
    }
    constructor(handle: NativeFormData) {
        this.handle = handle.clone();
    }
    prepare(target: mut<FetchInput<NativeFormData>>): void {
        target.value = this.handle.clone();
    }

    private put(
        this: mut<FormData>,
        name: string,
        value: string | Blob,
        fileName: string | null,
        replacing: boolean,
    ): void {
        let guard = this.handle.list.value.lock();
        const at = replacing ? guard.value.remove(name) : guard.value.items.len();
        guard.value.items.insert(at, new Field(name, value, fileName));
    }

    append(this: mut<FormData>, name: string, value: string): void {
        this.put(name, value, null, false);
    }

    append(this: mut<FormData>, name: string, value: Slice<uint8>, fileName: string): void {
        this.put(name, new Blob(value, "application/octet-stream"), fileName, false);
    }

    append(this: mut<FormData>, name: string, value: Blob): void {
        this.put(name, value, "blob", false);
    }

    append(this: mut<FormData>, name: string, value: Blob, fileName: string): void {
        this.put(name, value, fileName, false);
    }

    append(this: mut<FormData>, name: string, value: File): void {
        this.put(name, value.blob(), value.name, false);
    }

    append(this: mut<FormData>, name: string, value: File, fileName: string): void {
        this.put(name, value.blob(), fileName, false);
    }

    set(this: mut<FormData>, name: string, value: string): void {
        this.put(name, value, null, true);
    }

    set(this: mut<FormData>, name: string, value: Slice<uint8>, fileName: string): void {
        this.put(name, new Blob(value, "application/octet-stream"), fileName, true);
    }

    set(this: mut<FormData>, name: string, value: Blob): void {
        this.put(name, value, "blob", true);
    }

    set(this: mut<FormData>, name: string, value: Blob, fileName: string): void {
        this.put(name, value, fileName, true);
    }

    set(this: mut<FormData>, name: string, value: File): void {
        this.put(name, value.blob(), value.name, true);
    }

    set(this: mut<FormData>, name: string, value: File, fileName: string): void {
        this.put(name, value.blob(), fileName, true);
    }

    get(name: string): string | null {
        let guard = this.handle.list.value.lock();
        const i = guard.value.find(name);
        if (i === guard.value.items.len()) {
            return null;
        }
        const value: borrow<string | Blob> = guard.value.items[i].value;
        return is<string>(value) ? value : null;
    }

    getBytes(name: string): uint8[] | null {
        let guard = this.handle.list.value.lock();
        const i = guard.value.find(name);
        if (i === guard.value.items.len()) {
            return null;
        }
        const value: borrow<string | Blob> = guard.value.items[i].value;
        return is<Blob>(value) ? bytesOf(value) : null;
    }

    getAll(name: string): (string | uint8[])[] {
        let result: (string | uint8[])[] = [];
        let guard = this.handle.list.value.lock();
        for (const item of guard.value.items) {
            if (item.name !== name) {
                continue;
            }
            if (is<string>(item.value)) {
                result.push(item.value);
            } else {
                result.push(bytesOf(item.value));
            }
        }
        return move(result);
    }

    has(name: string): boolean {
        let guard = this.handle.list.value.lock();
        return guard.value.find(name) !== guard.value.items.len();
    }

    delete(this: mut<FormData>, name: string): void {
        let guard = this.handle.list.value.lock();
        guard.value.remove(name);
    }

    entries(): FormDataEntry[] {
        let result: FormDataEntry[] = [];
        let guard = this.handle.list.value.lock();
        for (const item of guard.value.items) {
            if (is<string>(item.value)) {
                result.push(new FormDataEntry(item.name, item.value, null, null));
            } else {
                result.push(new FormDataEntry(item.name, null, bytesOf(item.value), item.fileName));
            }
        }
        return move(result);
    }

    count(): uint32 {
        let guard = this.handle.list.value.lock();
        return guard.value.items.len();
    }

    forEach(callback: (entry: FormDataEntry) => void): void {
        for (const entry of this.entries()) {
            callback(entry);
        }
    }
}
