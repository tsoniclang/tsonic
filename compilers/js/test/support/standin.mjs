import assert from "node:assert/strict";

const kinds = ["text", "number", "truth", "list", "function", "object", "null"];

// Takes the steps of the reader in place of the command. It refuses what breaks a rule of part 11 of the design of the
// frontend that the reader can break. It does not read the text of a declaration.
export class StandIn {
    modules = new Map();
    // By id: { name, text, owner, facts } of a declaration, and { name, owner, inputs, reason } of an omission.
    declared = new Map();
    omitted = new Map();
    #module = null;
    #class = null;
    #inputs = null;

    constructor(steps) {
        this.steps = steps;
        for (const [word, ...values] of steps) {
            if (this.#inputs !== null) {
                this.#omission(word, values[0]);
            } else if (word in this.#words) {
                this.#words[word](...values);
            } else {
                assert.fail("an unknown step: " + word);
            }
        }
        assert.ok(this.#inputs === null, "an omission does not end");
    }

    #words = {
        module: (instance, module, native, content) => {
            const key = JSON.stringify([instance, module]);
            assert.ok(!this.modules.has(key) && native && content, "a module is described twice: " + key);
            this.#module = { names: new Set(), refers: [], passes: [], shown: native };
            this.modules.set(key, this.#module);
        },
        item: (id, name, native, text) => {
            assert.ok(native && text.startsWith("export declare ") && !text.startsWith("export declare class "), text);
            this.#declare(id, name, text, null);
            this.#class = null;
        },
        type: (id, name, native, text) => {
            assert.ok(native && text.startsWith("export declare class ") && !text.includes("{"), text);
            this.#declare(id, name, text, null);
            this.#class = id;
        },
        member: (id, native, text) => {
            assert.ok(this.#class !== null && native, "a member without a class: " + text);
            this.#declare(id, native, text, this.#class);
        },
        refer: (name, id) => {
            assert.ok(!this.#module.refers.some(row => row.name === name), "a name is used twice: " + name);
            this.#module.refers.push({ name, id });
        },
        pass: (name, id) => {
            this.#module.passes.push({ name, id });
        },
        omit: (id, owner, name, reason) => {
            this.#omit(id, owner, name, null, reason);
        },
        call: (id, owner, name, reason) => {
            this.#inputs = [];
            this.#omit(id, owner, name, this.#inputs, reason);
        },
        fact: (id, subject, position, fact) => {
            this.#state(id, fact, subject, position);
        },
        requires: (id, subject, position) => {
            this.#state(id, "requires", subject, position);
        },
        thread: id => {
            this.#state(id, "thread");
        },
        calls: (id, subject, position, how) => {
            assert.ok(["never", "during", "later", "repeated", "foreign", "overlapping"].includes(how), how);
            this.#state(id, "calls", subject, position, how);
        },
        allow: (id, position, value) => {
            this.#state(id, "allow", position, value);
        },
    };

    #fresh(id) {
        assert.ok(!this.declared.has(id) && !this.omitted.has(id), "an id is used twice: " + id);
    }
    #declare(id, name, text, owner) {
        this.#fresh(id);
        this.declared.set(id, { name, text, owner, facts: [] });
        if (owner === null) {
            this.#module.names.add(name);
        }
    }
    #state(id, ...fact) {
        assert.ok(this.declared.has(id), "a fact for an id that is not declared: " + id);
        const { facts } = this.declared.get(id),
            place = JSON.stringify(fact);
        assert.ok(!facts.some(row => JSON.stringify(row) === place), "a fact is stated twice: " + place);
        facts.push(fact);
    }
    #omit(id, owner, name, inputs, reason) {
        this.#fresh(id);
        assert.ok(owner === null || this.declared.has(owner), "an omission of a class that is not declared: " + name);
        assert.ok(reason);
        this.omitted.set(id, { owner, name, inputs, reason });
    }
    // The steps from `call` to `end`.
    #omission(word, value) {
        if (word === "end") {
            this.#inputs = null;
        } else if (word === "input") {
            this.#inputs.push([]);
        } else if (word === "alternative") {
            this.#inputs.at(-1).push({ text: value, kinds: [], values: [] });
        } else {
            const type = this.#inputs.at(-1)?.at(-1);
            assert.ok(type !== undefined, "a " + word + " without a type");
            if (word === "kind") {
                assert.ok(
                    kinds.includes(value) && !type.kinds.includes(value),
                    "an unknown kind, or one that is there twice: " + value,
                );
            } else {
                assert.ok(word === "value" && type.text !== undefined, "a value without a type");
            }
            type[word + "s"].push(value);
        }
    }

    // What can be tested only when every module is there.
    finish() {
        for (const { refers, passes, names } of this.modules.values()) {
            for (const { name, id } of [...refers, ...passes]) {
                assert.ok(this.declared.has(id), "a name for an id that is not declared: " + name);
            }
            for (const { name } of [...refers, ...passes]) {
                assert.ok(!names.has(name), "a name is declared twice: " + name);
            }
        }
        for (const [id, { text, facts }] of this.declared) {
            if (!text.includes("(") || text.startsWith("export declare class ") || /^[\w$]+: /.test(text)) {
                continue;
            }
            for (const fact of ["requires", "thread"]) {
                assert.ok(
                    facts.some(row => row[0] === fact),
                    id + " does not state " + fact + ": " + text,
                );
            }
        }
    }
}
