import { PairIndex } from "../../base/identity/pair-index.js";
import { TextIndex } from "../../base/text/text-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Error, is, type mut, type uint32 } from "../../platform/core.js";
import { Scalar } from "../../types/domains/value.js";
import { type ObjectId, TextValue, type Value } from "./value.js";

const none: uint32 = 0;

// Finds the entries of all maps and sets of one evaluation by their keys.
export class Entries {
    // Each key has a number. A map has keys of one type, so a number and a text can have the same one.
    private texts: TextIndex;
    private numbers: PairIndex;
    // By map and key a row of `places`, and there one more than the position of the entry, or zero.
    private rows: PairIndex;
    private places: Uint32Vector;
    // By map a row of `counts`.
    private maps: PairIndex;
    private counts: Uint32Vector;

    constructor() {
        this.texts = new TextIndex(0xffff_ffff);
        this.numbers = new PairIndex();
        this.rows = new PairIndex();
        this.places = new Uint32Vector(0xffff_ffff);
        this.maps = new PairIndex();
        this.counts = new Uint32Vector(0xffff_ffff);
    }

    count(map: ObjectId): uint32 {
        const row = this.maps.lookup(map.position, 0);
        return row === null ? 0 : this.counts.at(row);
    }

    // Where the entry with this key is.
    find(map: ObjectId, key: Value): uint32 | null {
        const number = this.known(key);
        const row = number === null ? null : this.rows.lookup(map.position, number);
        const place = row === null ? none : this.places.at(row);
        return place === 0 ? null : place - 1;
    }

    // The key is new.
    add(this: mut<Entries>, map: ObjectId, key: Value, position: uint32): void {
        const number = this.number(key);
        const next = this.places.count();
        const row = this.rows.insert(map.position, number, next);
        if (row === null) this.places.append(position + 1);
        else this.places.replace(row, position + 1);
        const fresh = this.counts.count();
        const counted = this.maps.insert(map.position, 0, fresh);
        if (counted === null) {
            this.counts.append(1);
            return;
        }
        const count = this.counts.at(counted);
        this.counts.replace(counted, count + 1);
    }

    // The caller has found this key, or selected the live entry while clearing the map.
    remove(this: mut<Entries>, map: ObjectId, key: Value): void {
        const number = this.known(key);
        const row = number === null ? null : this.rows.lookup(map.position, number);
        const counted = this.maps.lookup(map.position, 0);
        if (row === null || counted === null) throw new Error("No such entry");
        this.places.replace(row, 0);
        const count = this.counts.at(counted);
        this.counts.replace(counted, count - 1);
    }

    private known(key: Value): uint32 | null {
        if (is<TextValue>(key)) return this.texts.lookup(key.text);
        if (!is<Scalar>(key)) throw new Error("Expected a key");
        return this.numbers.lookup(key.bits.low, key.bits.high);
    }

    private number(this: mut<Entries>, key: Value): uint32 {
        if (is<TextValue>(key)) {
            const text = this.texts.intern(key.text);
            if (text === null) throw new Error("Too many keys");
            return text;
        }
        if (!is<Scalar>(key)) throw new Error("Expected a key");
        const next = this.numbers.count();
        return this.numbers.insert(key.bits.low, key.bits.high, next) ?? next;
    }
}
