import { PairIndex } from "@base/identity/pair-index";
import { TextIndex } from "@base/text/text-index";
import { Error, type mut, type uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";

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
        const wanted = preferred === "" ? "generated" : preferred;
        return this.suggested(place, wanted, 1, false);
    }

    suggested(this: mut<TakenNames>, place: uint32, wanted: string, firstSuffix: uint32, multiple: boolean): string {
        if (!multiple && this.take(place, wanted)) {
            return wanted;
        }
        const stem = concat(wanted, "_");
        let number = firstSuffix;
        let name = concat(stem, decimal(number));
        while (!this.take(place, name)) {
            number += 1;
            name = concat(stem, decimal(number));
        }
        return name;
    }
}
