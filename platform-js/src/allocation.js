const empty = Symbol("vacant");

export class Allocation {
    #header;
    #value;

    constructor(header, value) {
        this.#header = header;
        this.#value = value;
    }

    header() {
        if (this.#header === empty) throw new Error("Allocation was released");
        return this.#header;
    }

    value() {
        if (this.#value === empty) throw new Error("The payload was taken");
        return this.#value;
    }

    ptrEq(other) { return this === other; }

    take() {
        const result = this.value();
        this.#value = empty;
        return result;
    }

    release() {
        if (this.#value !== empty) throw new Error("The allocation still owns its payload");
        const result = this.header();
        this.#header = empty;
        return result;
    }
}
