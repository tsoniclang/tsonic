export class ConsoleState {
    #counts = new Map();
    #times = new Map();
    #depth = 0;

    depth() {
        return this.#depth;
    }
    setDepth(value) {
        this.#depth = value;
    }

    count(label) {
        return this.#counts.get(label) ?? null;
    }
    setCount(label, value) {
        this.#counts.set(label, value);
    }

    start(label) {
        return this.#times.get(label) ?? null;
    }
    setStart(label, value) {
        if (value === null) {
            this.#times.delete(label);
        } else {
            this.#times.set(label, value);
        }
    }
}
