import type { Type } from "./type.js";

// One input of a chosen function, as its interface and each policy write it.
export class ChoiceInput {
    readonly name: string;
    readonly mode: string;

    constructor(name: string, mode: string) {
        this.name = name;
        this.mode = mode;
    }
}

// interface HashItems<T> { static abstract uint Hash(in T key); }
export class Choice {
    readonly name: string;
    readonly result: Type;
    readonly inputs: ChoiceInput[];
    // For a function of an interface: one that answers it, which has the same inputs and the same result.
    sample: uint32 | null;
    // How it takes the value: `ref ` or `in `.
    receiver: string;

    constructor(name: string, result: Type, inputs: owned<ChoiceInput[]>) {
        this.name = name;
        this.result = result;
        this.inputs = move(inputs);
        this.sample = null;
        this.receiver = "";
    }
}

// What one policy calls for a chosen function. Null if the program has no application for the type.
export class ChoiceTarget {
    readonly choice: uint32;
    readonly method: uint32 | null;

    constructor(choice: uint32, method: uint32 | null) {
        this.choice = choice;
        this.method = method;
    }
}

// struct ItemsUint32 : Items<uint>, EqualItems<uint>, HashItems<uint>
export class ItemPolicy {
    readonly name: string;
    readonly type: Type;
    // The policy that copies and ends the values.
    readonly storage: string;
    equal: boolean;
    // The end of a value can need the executor.
    called: boolean;
    targets: ChoiceTarget[];

    constructor(name: string, type: Type, storage: string) {
        this.name = name;
        this.type = type;
        this.storage = storage;
        this.equal = false;
        this.called = false;
        this.targets = [];
    }
}

// struct HookAllocatedListUint8Heap : EndHook<AllocatedList<byte, …>>
export class HookPolicy {
    readonly name: string;
    readonly type: Type;
    // Null if the program never ends a value of this application.
    readonly method: uint32 | null;
    // The class of the executor, for a cleanup that needs it.
    readonly executor: string;

    constructor(name: string, type: Type, method: uint32 | null, executor: string) {
        this.executor = executor;
        this.name = name;
        this.type = type;
        this.method = method;
    }
}
