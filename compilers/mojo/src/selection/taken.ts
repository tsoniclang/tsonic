import { concat } from "../platform/format.js";
import { PairIndex } from "@base/identity/pair-index";
import { TextIndex } from "@base/text/text-index";
import { Error, type mut, type uint32 } from "@platform/core";
import { numberedName } from "@base/text/digits";

// The names that are taken in each of several places, such as modules or folders.
export class TakenNames {
    private words: TextIndex;
    private taken: PairIndex;

    constructor() {
        this.words = new TextIndex(0xffff_fff0);
        this.taken = new PairIndex();
    }

    // False if the name is taken there already.
    take(this: mut<TakenNames>, place: uint32, name: string): boolean {
        const word = this.words.intern(name);
        if (word === null) {
            throw new Error("Too many names");
        }
        return this.taken.insert(place, word, 0) === null;
    }

    has(place: uint32, name: string): boolean {
        const word = this.words.lookup(name);
        return word !== null && this.taken.lookup(place, word) !== null;
    }

    // The wanted name, or the first one with a number that is free there.
    free(this: mut<TakenNames>, place: uint32, preferred: string): string {
        return this.suggested(place, preferred, 1, false);
    }

    suggested(this: mut<TakenNames>, place: uint32, preferred: string, firstSuffix: uint32, multiple: boolean): string {
        const wanted = preferred === "" ? "generated" : preferred;
        if (!multiple && this.take(place, wanted)) {
            return wanted;
        }
        let number = firstSuffix;
        let name = numberedName(wanted, number);
        while (!this.take(place, name)) {
            number += 1;
            name = numberedName(wanted, number);
        }
        return name;
    }
}

// Count only competing declarations in a single native scope. A unique short
// name wins. Otherwise try closed arguments before numbering equal stems.
export class Stems {
    private ready: TakenNames;
    private overloaded: TakenNames;
    private short: TakenNames;
    private long: TakenNames;
    private shared: TakenNames;
    private repeated: TakenNames;

    constructor() {
        this.ready = new TakenNames();
        this.overloaded = new TakenNames();
        this.short = new TakenNames();
        this.long = new TakenNames();
        this.shared = new TakenNames();
        this.repeated = new TakenNames();
    }

    request(this: mut<Stems>, place: uint32, plain: string, expanded: string, source: string): void {
        const preferred = plain === "" ? expanded : plain;
        if (source === preferred && !this.ready.take(place, preferred)) {
            this.overloaded.take(place, preferred);
        }
        if (!this.short.take(place, preferred)) {
            this.shared.take(place, preferred);
        }
        if (!this.long.take(place, expanded)) {
            this.repeated.take(place, expanded);
        }
    }

    choose(names: mut<TakenNames>, place: uint32, plain: string, expanded: string, source: string): string {
        const preferred = plain === "" ? expanded : plain;
        if (this.ready.has(place, preferred) && preferred !== source && expanded === preferred) {
            return names.free(place, concat(preferred, "_local"));
        }
        const unique = source === preferred && !this.overloaded.has(place, preferred);
        if (unique || !this.shared.has(place, preferred)) {
            return names.suggested(place, preferred, 2, false);
        }
        return names.suggested(place, expanded, 1, this.repeated.has(place, expanded));
    }
}
