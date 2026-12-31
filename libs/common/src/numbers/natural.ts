import { wrappingSubtract } from "lang:arithmetic";
// Little-endian words. A single extra word holds the carry of each step.
export class Natural {
    private words: uint32[];

    constructor(value: uint64) {
        this.words = [];
        if (value !== 0) {
            this.words.push(uint32(value));
        }
        if (value >> 32 !== 0) {
            this.words.push(uint32(value >> 32));
        }
    }

    length(): uint32 {
        const count = this.words.len();
        if (count === 0) {
            return 0;
        }
        let bits = (count - 1) * 32;
        let top = this.words[count - 1];
        while (top !== 0) {
            top >>= 1;
            bits += 1;
        }
        return bits;
    }

    compare(other: Natural): int32 {
        let i = this.words.len();
        if (i < other.words.len()) {
            return -1;
        }
        if (i > other.words.len()) {
            return 1;
        }
        while (i !== 0) {
            i -= 1;
            if (this.words[i] < other.words[i]) {
                return -1;
            }
            if (this.words[i] > other.words[i]) {
                return 1;
            }
        }
        return 0;
    }

    multiply(this: mut<Natural>, factor: uint32, digit: uint32): void {
        let carry = uint64(digit);
        for (let i: uint32 = 0; i < this.words.len(); i += 1) {
            const product = uint64(this.words[i]) * uint64(factor) + carry;
            this.words[i] = uint32(product);
            carry = product >> 32;
        }
        if (carry !== 0) {
            this.words.push(uint32(carry));
        }
    }

    twos(this: mut<Natural>, power: uint32): void {
        let n = power;
        while (n >= 31) {
            this.multiply(0x80000000, 0);
            n -= 31;
        }
        if (n !== 0) {
            this.multiply(uint32(1) << n, 0);
        }
    }

    tens(this: mut<Natural>, power: uint32): void {
        let n = power;
        while (n >= 9) {
            this.multiply(1000000000, 0);
            n -= 9;
        }
        if (n !== 0) {
            let factor: uint32 = 1;
            while (n !== 0) {
                factor *= 10;
                n -= 1;
            }
            this.multiply(factor, 0);
        }
    }

    add(this: mut<Natural>, other: Natural): void {
        let carry: uint64 = 0;
        for (let i: uint32 = 0; i < other.words.len() || carry !== 0; i += 1) {
            if (i === this.words.len()) {
                this.words.push(0);
            }
            let sum = uint64(this.words[i]) + carry;
            if (i < other.words.len()) {
                sum += uint64(other.words[i]);
            }
            this.words[i] = uint32(sum);
            carry = sum >> 32;
        }
    }

    // The caller has already compared the magnitudes.
    subtract(this: mut<Natural>, other: Natural): void {
        let debt: uint64 = 0;
        for (let i: uint32 = 0; i < other.words.len() || debt !== 0; i += 1) {
            if (i < other.words.len()) {
                debt += uint64(other.words[i]);
            }
            const value = uint64(this.words[i]);
            this.words[i] = uint32(wrappingSubtract(value, debt));
            debt = value < debt ? 1 : 0;
        }
        while (this.words.len() !== 0 && this.words[this.words.len() - 1] === 0) {
            this.words.pop();
        }
    }
}
