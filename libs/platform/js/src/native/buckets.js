export class KeyIndex {
    #slots = new Map();

    len() { return this.#slots.size; }
    find(key) { return this.#slots.get(key) ?? null; }
    set(key, slot) { this.#slots.set(key, slot); }
    remove(key) { this.#slots.delete(key); }
    clear() { this.#slots.clear(); }
}
