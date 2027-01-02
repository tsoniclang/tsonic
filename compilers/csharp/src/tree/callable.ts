// A function value: the abstract class of its type, and one class for each function that becomes a value.
import type { ImplicitlyCopyable } from "@platform/core";
import type { Type } from "./type.js";

// What the type of a function says about one input. The name of the class has it, since a caller knows only the type.
// "in" for an input that is read, "ref" for one that is changed, "value" for one that is taken, and "loan" for one whose
// place the result of the type keeps.
export class CallableInput implements ImplicitlyCopyable {
    // In the form of an element of a container: Maybe<string>.
    readonly type: Type;
    readonly form: string;

    constructor(type: Type, form: string) {
        this.type = type;
        this.form = form;
    }
}

// What the class of a name with this number of inputs needs because of the functions behind it.
export class CallableFamily {
    readonly name: string;
    readonly inputs: string[];
    // "value", which includes Unit, and for a lent result "read", "change" or "optional".
    readonly result: string;
    // The inputs of which a function reads a value with a cell that can change. C# would copy it behind `in`.
    interior: Set<uint32>;
    // The changed inputs whose place a function keeps.
    kept: Set<uint32>;
    // The loan that Invoke returns is stored by a caller, so it is a Loan<T> and no reference.
    stored: boolean;
    // A lent result has a cell that can change. C# would copy it behind `ref readonly`.
    changes: boolean;
    private every: boolean;
    private some: boolean;

    constructor(name: string, inputs: owned<string[]>, result: string) {
        this.name = name;
        this.inputs = move(inputs);
        this.result = result === "void" ? "value" : result;
        this.interior = new Set<uint32>();
        this.kept = new Set<uint32>();
        this.stored = false;
        this.changes = false;
        this.every = true;
        this.some = false;
    }

    // One function of the name needs the executor, or does not.
    ask(this: mut<CallableFamily>, executor: boolean): void {
        this.every = this.every && executor;
        this.some = this.some || executor;
    }

    // The executor is the first input if every function needs it, and otherwise the last one with a default.
    first(): boolean {
        return this.every && this.some;
    }

    last(): boolean {
        return this.some && !this.every;
    }

    // `in `, `ref ` or nothing.
    mode(input: uint32): string {
        const form = this.inputs[input];
        if (form === "in") {
            return this.interior.contains(input) ? "ref " : "in ";
        }
        return form === "ref" && !this.kept.contains(input) ? "ref " : "";
    }

    // The input is a Loan<T>.
    loan(input: uint32): boolean {
        return this.inputs[input] === "loan" || this.kept.contains(input);
    }
}

// One application of such a class: Function<uint, string>.
export class CallableForm {
    readonly family: string;
    readonly inputs: CallableInput[];
    readonly output: Type;
    readonly result: string;

    constructor(family: string, inputs: owned<CallableInput[]>, output: Type, result: string) {
        this.family = family;
        this.inputs = move(inputs);
        this.output = output;
        this.result = result;
    }

    copy(): CallableForm {
        let inputs: CallableInput[] = [];
        for (const input of this.inputs) {
            inputs.push(input);
        }
        return new CallableForm(this.family, move(inputs), this.output, this.result);
    }

    // The result is a place that somebody else owns.
    lends(): boolean {
        return this.result === "read" || this.result === "change" || this.result === "optional";
    }

    keyword(): string {
        let names: string[] = [];
        for (const input of this.inputs) {
            names.push(slot(input.type));
        }
        names.push(this.result === "void" ? "global::Tsonic.Runtime.Unit" : slot(this.output));
        const name = this.family.split(" ")[0];
        return `global::Tsonic.Runtime.${name}<${names.join(", ")}>`;
    }
}

// The name of a type as an argument. A shared object is a handle there.
function slot(type: Type): string {
    return type.indirect ? "global::Tsonic.Runtime.Owner" : type.keyword;
}

// Function, FunctionRefIn, LendingFunction. Only inputs that are not all read stand in the name. A function without a result
// gives Unit, as void does in every other type argument: a field Function<T> of a class with T = void holds it.
export function callableName(inputs: string[], result: string): string {
    let words = "";
    let plain = true;
    for (const input of inputs) {
        plain = plain && input === "in";
        words += input === "in" ? "In" : input === "ref" ? "Ref" : input === "value" ? "Value" : "Loan";
    }
    const start =
        result === "void" || result === "value"
            ? "Function"
            : result === "read"
              ? "LendingFunction"
              : result === "change"
                ? "ChangingFunction"
                : "FindingFunction";
    return start + (plain ? "" : words);
}

// A class that calls a function which is not written inside of it: one with a name, or one of another assembly.
export class FunctionClass implements ImplicitlyCopyable {
    readonly method: uint32;
    readonly native: boolean;
    // The type that the class has: Function<uint, string>.
    readonly base: string;

    constructor(method: uint32, native: boolean, base: string) {
        this.method = method;
        this.native = native;
        this.base = base;
    }
}

// The same function as a value of another type is another class.
export function functionKey(method: uint32, native: boolean, base: string): string {
    return `${native ? "N" : "M"}${method}:${base}`;
}

// Everything about function values that the printers ask for.
export class Callables {
    // The class of each name and number of inputs.
    families: Map<string, CallableFamily>;
    // The parts of each closed function type, by its class: Function<uint, string>.
    forms: Map<string, CallableForm>;
    // The class of each function type of the program.
    types: Map<uint32, string>;
    // The types of which a function needs the executor.
    called: Set<uint32>;
    // The types whose call takes the function. Its body ends the captures itself.
    once: Set<uint32>;
    executor: string;

    constructor() {
        this.families = new Map<string, CallableFamily>();
        this.forms = new Map<string, CallableForm>();
        this.types = new Map<uint32, string>();
        this.called = new Set<uint32>();
        this.once = new Set<uint32>();
        this.executor = "";
    }
}
