import { invalidRange, type ImplicitlyCopyable } from "./core.js";

// A slot is not a reader. Only the functions closed over this class can
// project the value. No authority or accessor is a property of the slot.
const seal = Symbol();
const receivers = new WeakMap<object, Slot<unknown>>();

export let attach: <Owner extends object, Value>(owner: Owner, slot: Slot<Value>) => boolean;
export function attached<Owner extends object, Value>(owner: Owner, slot: Slot<Value>): boolean {
    return receivers.has(owner) && receivers.get(owner) === slot;
}

export let present: <Owner extends object>(owner: Owner, domain: string) => boolean;
export let inspect: <Owner extends object, Value>(owner: Owner, slot: Slot<Value>, domain: string) => Value;

class Slot<out Value> {
    readonly #value: Value;
    readonly #domain: string;
    #attached: boolean;

    constructor(key: symbol, domain: string, value: Value) {
        if (key !== seal) invalidRange("Invalid private record");
        this.#domain = domain;
        this.#value = value;
        this.#attached = false;
    }

    static {
        attach = (owner, slot) => {
            if (owner === null || (typeof owner !== "object" && typeof owner !== "function") || receivers.has(owner)) return false;
            if (slot === null || typeof slot !== "object" || !(#attached in slot) || slot.#attached) return false;
            slot.#attached = true;
            receivers.set(owner, slot);
            return true;
        };
        present = (owner, domain) => {
            const record = receivers.get(owner);
            return record !== undefined && record.#domain === domain;
        };
        inspect = (owner, slot, domain) => {
            if (receivers.get(owner) !== slot || slot.#domain !== domain) invalidRange("Invalid private access");
            return slot.#value;
        };
    }
}

export type PrivateValue<Value extends ImplicitlyCopyable> = Slot<Value>;

export function protect<Value extends ImplicitlyCopyable>(domain: string, value: Value): PrivateValue<Value> {
    return new Slot<Value>(seal, domain, value);
}

// An owned record uses the same receiver check. Its projection lends the
// contents of the slot, so callers cannot copy or consume an owner.
export type PrivateRecord<Value> = Slot<Value>;

export function storeRecord<Value>(domain: string, value: Value): PrivateRecord<Value> {
    return new Slot<Value>(seal, domain, value);
}

export { attach as attachRecord, attached as attachedRecord, inspect as readRecord };
