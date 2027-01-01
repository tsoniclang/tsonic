import { Atomic } from "../atomic";
import { Rc } from "../rc";
import { after, slice, start } from "../text";
import { URLSearchParamsEntry, parseForm, writeForm } from "./query";
import { removeName, setName, sortByName } from "./list";

export function standalone(text: string): URLSearchParamsEntry[] {
    return parseForm(text.slice(text.after(text.start(), "?") ?? text.start()));
}

export class Parameters {
    list: URLSearchParamsEntry[];
    private readonly changed: Rc<Atomic<boolean>> | null;

    constructor(entries: owned<URLSearchParamsEntry[]>, changed: Rc<Atomic<boolean>> | null) {
        this.list = move(entries);
        this.changed = changed.clone();
    }

    private edited(): void {
        const flag: borrow<Rc<Atomic<boolean>> | null> = this.changed;
        if (flag !== null) {
            flag.value.store(true);
        }
    }

    append(this: mut<Parameters>, name: string, value: string): void {
        this.list.push(new URLSearchParamsEntry(name, value));
        this.edited();
    }

    remove(this: mut<Parameters>, name: string, value: string | null): void {
        removeName(this.list, name, value);
        this.edited();
    }

    get(name: string): string | null {
        for (const entry of this.list) {
            if (entry.name === name) {
                return entry.value;
            }
        }
        return null;
    }

    getAll(name: string): string[] {
        let values: string[] = [];
        for (const entry of this.list) {
            if (entry.name === name) {
                values.push(entry.value);
            }
        }
        return move(values);
    }

    has(name: string, value: string | null): boolean {
        for (const entry of this.list) {
            if (entry.name === name && (value === null || entry.value === value)) {
                return true;
            }
        }
        return false;
    }

    set(this: mut<Parameters>, name: string, value: string): void {
        setName(this.list, name, value);
        this.edited();
    }

    sort(this: mut<Parameters>): void {
        sortByName(this.list);
        this.edited();
    }

    size(): uint32 {
        return this.list.len();
    }

    keys(): string[] {
        let keys: string[] = [];
        for (const entry of this.list) {
            keys.push(entry.name);
        }
        return move(keys);
    }

    values(): string[] {
        let values: string[] = [];
        for (const entry of this.list) {
            values.push(entry.value);
        }
        return move(values);
    }

    toString(): string {
        return writeForm(this.list);
    }
}
