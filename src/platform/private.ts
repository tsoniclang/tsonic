import { invalidRange, type ImplicitlyCopyable } from "./core.js";

// A slot is not a reader. Only the functions closed over this class can
// project the value. No authority or accessor is a property of the slot.
const seal = Symbol();

export let attach: <Owner extends object, Value>(owner: Owner, slot: Slot<Value>) => boolean;
export let present: <Owner extends object>(owner: Owner, domain: string) => boolean;
export let inspect: <Owner extends object, Value>(owner: Owner, slot: Slot<Value>, domain: string) => Value;

class Slot<out Value> {
    readonly #value: Value;
    readonly #domain: string;
    #attached = false;

    constructor(key: symbol, domain: string, value: Value) {
        if (key !== seal) invalidRange("Invalid private record");
        this.#domain = domain;
        this.#value = value;
    }

    static {
        attach = (owner, slot) => {
            if (!receiver(owner) || Receiver.has(owner)) return false;
            if (slot === null || typeof slot !== "object" || !(#attached in slot) || slot.#attached) return false;
            new Receiver(owner, slot);
            slot.#attached = true;
            return true;
        };
        present = (owner, domain) => receiver(owner) && Receiver.has(owner) && Receiver.get(owner).#domain === domain;
        inspect = (owner, slot, domain) => {
            if (!attached(owner, slot) || slot.#domain !== domain) invalidRange("Invalid private access");
            return slot.#value;
        };
    }
}

// The derived class installs its private field on the object returned
// by super. Neither constructor is reachable from an attached object's
// prototype, and copying the object's public properties cannot copy it.
class Target {
    constructor(owner: object) { return owner; }
}

class Receiver extends Target {
    readonly #slot: Slot<unknown>;

    constructor(owner: object, slot: Slot<unknown>) {
        super(owner);
        this.#slot = slot;
    }

    static has(owner: object): owner is Receiver { return #slot in owner; }
    static get(owner: Receiver): Slot<unknown> { return owner.#slot; }
}

function receiver(owner: object): boolean {
    return owner !== null && (typeof owner === "object" || typeof owner === "function");
}

export function attached<Owner extends object, Value>(owner: Owner, slot: Slot<Value>): boolean {
    return receiver(owner) && Receiver.has(owner) && Receiver.get(owner) === slot;
}

export type PrivateValue<Value extends ImplicitlyCopyable> = Slot<Value>;

export function protect<Value extends ImplicitlyCopyable>(domain: string, value: Value): PrivateValue<Value> {
    return new Slot<Value>(seal, domain, value);
}

export type PrivateRecord<Value> = Slot<Value>;

export function storeRecord<Value>(domain: string, value: Value): PrivateRecord<Value> {
    return new Slot<Value>(seal, domain, value);
}

export { attach as attachRecord, attached as attachedRecord, inspect as readRecord };
