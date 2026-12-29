import type { Coding } from "./options";
import { Input } from "./input";
import { Window } from "./window";

export class Matcher {
    private readonly bits: uint32;
    private readonly mask: uint32;
    private readonly limit: uint32;
    private readonly strategy: int32;
    private history: Window;
    private last: uint64[];
    private position: uint64;

    constructor(settings: Coding) {
        const bits = uint32(settings.windowBits);
        const size: uint32 = uint32(1) << uint32(settings.memLevel + 6);
        let last: uint64[] = [];
        last.resize(size, 0);
        this.bits = bits;
        this.mask = size - 1;
        this.limit = settings.level === 1 ? 32 : settings.level === 2 ? 128 : 258;
        this.strategy = settings.strategy;
        this.history = new Window(bits);
        this.last = move(last);
        this.position = 1;
    }

    reset(this: mut<Matcher>): void {
        this.history = new Window(this.bits);
        this.last.clear();
        this.last.resize(this.mask + 1, 0);
        this.position = 1;
    }

    private key(a: uint8, b: uint8, c: uint8): uint32 {
        return ((uint32(a) * 251 + uint32(b)) * 251 + uint32(c)) & this.mask;
    }

    private remember(this: mut<Matcher>, byte: uint8, key: uint32 | null): void {
        if (key !== null) {
            this.last[key] = this.position;
        }
        this.history.put(byte);
        this.position += 1;
    }

    seed(this: mut<Matcher>, dictionary: Slice<uint8>): void {
        const size = uint32(1) << this.bits;
        let at: uint32 = dictionary.len() > size ? dictionary.len() - size : 0;
        while (at < dictionary.len()) {
            let index: uint32 | null = null;
            if (dictionary.len() - at >= 3) {
                index = this.key(dictionary[at], dictionary[at + 1], dictionary[at + 2]);
            }
            this.remember(dictionary[at], index);
            at += 1;
        }
    }

    private index(input: Input): uint32 | null {
        if (input.left() < 3) {
            return null;
        }
        return this.key(input.at(0), input.at(1), input.at(2));
    }

    candidate(input: Input): uint32 {
        if (this.strategy === 2 || this.history.available() === 0) {
            return 0;
        }
        if (this.strategy === 3) {
            return 1;
        }
        const index = this.index(input);
        if (index === null) {
            return 0;
        }
        const at = this.last[index];
        if (at === 0 || this.position - at > uint64(this.history.available())) {
            return 0;
        }
        return uint32(this.position - at);
    }

    length(input: Input, distance: uint32): uint32 {
        if (distance === 0) {
            return 0;
        }
        const limit = input.left() < this.limit ? input.left() : this.limit;
        let i: uint32 = 0;
        while (i < limit) {
            const prior = i < distance ? this.history.previous(distance - i) : input.at(i - distance);
            if (prior !== input.at(i)) {
                break;
            }
            i += 1;
        }
        if (i < 3 || (this.strategy === 1 && i <= 5)) {
            return 0;
        }
        return i;
    }

    advance(this: mut<Matcher>, input: mut<Input>): uint8 {
        const index = this.index(input);
        const byte = input.byte();
        this.remember(byte, index);
        return byte;
    }
}
