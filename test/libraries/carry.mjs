import { copyPart, makeBytes } from "../../dist/runtime/bytes.mjs";
import { errorFrom, textFrom } from "../../dist/runtime/library.mjs";


// What the kind of a part of a union is, for a value of the program and for one of the library.
const kinds = { text: value => typeof value === "string", number: value => typeof value === "number", truth: value => typeof value === "boolean",
    bytes: value => value instanceof Uint8Array || value.data instanceof Uint8Array, list: Array.isArray, function: value => typeof value === "function",
    error: value => value instanceof Error, object: () => true };

// Carries out the links of a description. A value of the program is written as in the output: null for absence, a list as
// an array, a list of uint8 as { data, count }, a value class as an object with all its fields, a task with take and close.
export class Carrier {
    constructor(modules, load) {
        this.modules = modules;
        this.load = load;
        this.links = new Map(modules.flatMap(row => row.links).map(row => [row.id, row]));
    }

    give(form, value, types) {
        const inner = (form, value) => this.give(form, value, types);
        switch (form.kind) {
            case "nullable": return value === null ? (form.empty === "undefined" ? undefined : null) : inner(form.of, value);
            case "bytes": return copyPart(value.data, 0, value.count);
            case "list": case "spread": return value.map(item => inner(form.of, item));
            case "data": return this.#object(this.links.get(form.id).fields, value, types);
            case "function": return this.#between(form, value, (...row) => this.take(...row, types), inner);
            case "promise": return value.then(result => inner(form.of, result));
            case "union": return inner(form.of.find(part => kinds[part.test](value)).form, value);
            case "type": return types[form.index] === undefined ? value : inner(types[form.index], value);
            default: return value;
        }
    }

    take(form, value, types) {
        const inner = (form, value) => this.take(form, value, types);
        switch (form.kind) {
            case "text": return textFrom(value);
            case "nullable": return value === undefined || value === null ? null : inner(form.of, value);
            case "bytes": return makeBytes(copyPart(value, 0, value.length));
            case "list": return value.map(item => inner(form.of, item));
            case "function": return this.#between(form, value, (...row) => this.give(...row, types), inner);
            case "task": return value.then(result => inner(form.of, result));
            case "error": return errorFrom(value);
            case "unknown": return value === undefined ? null : value;
            case "union": return inner(form.of.find(part => kinds[part.test](value)).form, value);
            case "type": return types[form.index] === undefined ? value : inner(types[form.index], value);
            default: return value;
        }
    }

    #object(fields, value, types) {
        const made = {};
        for (const field of fields) {
            if (field.fixed !== undefined) made[field.name] = field.fixed;
            else if (!field.optional || (value[field.name] ?? null) !== null) made[field.name] = this.give(field.convert, value[field.name] ?? null, types);
        }
        return made;
    }

    #between({ inputs, rest, result }, call, input, output) {
        return (...values) => {
            const given = rest ? [...values.slice(0, inputs.length - 1), values.slice(inputs.length - 1)] : values;
            return output(result, call(...inputs.map((form, index) => input(form, given[index]))));
        };
    }

    async #target({ module, how, name }) {
        const space = await this.load(module);
        return [how === "member" ? space.default : space, name];
    }

    // Calls the declaration with this text in a module. The first input of a member is its object. `types` has the conversions of the type arguments.
    async call(module, text, inputs, types = []) {
        const row = this.modules.find(row => row.module === module), items = row.items.flatMap(item => [item, ...(item.members ?? []).map(one => ({ ...one, text: item.name + "." + one.text }))]);
        const found = items.find(item => item.text === text);
        if (found === undefined) throw new Error("There is no " + text + " in\n" + items.map(item => item.text).join("\n"));
        const { kind, access, name, inputs: forms, result } = this.links.get(found.id), member = ["method", "base"].includes(kind) || (access === null);
        const [self, ...given] = member ? inputs : [null, ...inputs], values = given.flatMap((value, index) => forms[index].kind === "spread" ? this.give(forms[index], value, types) : [this.give(forms[index], value, types)]);
        if (given.length !== forms.length) throw new Error("The number of inputs of " + text);
        const [holder, key] = member ? [self, name] : await this.#target(access);
        const act = { function: () => holder[key](...values), method: () => holder[key](...values), static: () => holder[key][name](...values),
            new: () => new holder[key](...values), read: () => holder[key], write: () => { holder[key] = values[0]; }, base: () => self };
        return this.take(result, act[kind](), types);
    }
}
