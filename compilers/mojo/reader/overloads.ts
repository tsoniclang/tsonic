// What one overload of Mojo is in Tsonic: a function for each number of inputs and each type of numbers, or the reason why it has none.
// Not here: which modules and names are read (`describe`), the form of a single type (`forms`).
// Design: LLD 06 sections 5 and 14.
import { DocFunction, DocInput, DocParameter } from "./document";
import { Omission, floats, inputForm, resultForm, wholeNumbers } from "./forms";
import { freeName } from "./homes";
import { TypeText, typeText } from "./signatures";

export class Overload {
    // `(x: float64): float64`
    readonly text: string;
    // The types of the inputs, which tell overloads apart.
    readonly form: string;
    readonly resultKind: boolean;
    readonly conversions: string[];
    // For each input whether it is changed.
    readonly changes: boolean[];

    constructor(
        text: string,
        form: string,
        conversions: owned<string[]>,
        changes: owned<boolean[]>,
        resultKind: boolean,
    ) {
        this.text = text;
        this.form = form;
        this.resultKind = resultKind;
        this.conversions = move(conversions);
        this.changes = move(changes);
    }

    converts(): boolean {
        for (const conversion of this.conversions) {
            if (conversion !== "") {
                return true;
            }
        }
        return false;
    }
}

// A concrete class is supplied only after checking the result path in its module.
export class CallForm {
    readonly owner: string;
    readonly result: string;
    readonly standard: boolean;

    constructor(owner: string, result: string, standard: boolean) {
        this.owner = owner;
        this.result = result;
        this.standard = standard;
    }
}

function pathBound(parameter: DocParameter, standard: boolean): boolean {
    if (parameter.bound === "PathLike") {
        return parameter.path === "/std/os/pathlike/PathLike";
    }
    return standard && parameter.path.isEmpty() && parameter.bound === "PathLike & Deinitable";
}

// All type parameters must be inferred from arguments actually present at this arity.
function paths(row: DocFunction, standard: boolean, count: uint32): boolean {
    if (row.parameters.len() === 0 || row.signature.contains(" where ")) {
        return false;
    }
    for (const parameter of row.parameters) {
        if (!pathBound(parameter, standard)) {
            return false;
        }
        let seen = false;
        for (let i: uint32 = 0; i < count; i += 1) {
            const input: borrow<DocInput> = row.inputs[i];
            if (input.type !== parameter.name) {
                continue;
            }
            if (input.convention !== "imm") {
                return false;
            }
            seen = true;
        }
        if (!seen) {
            return false;
        }
    }
    return true;
}

// The types that `dtype` can be, or an empty name if there is no such parameter. Mojo finds an origin by itself.
function numbersOf(row: DocFunction): string[] | Omission {
    let own = false;
    for (const parameter of row.parameters) {
        if (!parameter.inferred || !parameter.bound.contains("Origin")) {
            own = true;
        }
    }
    if (!own) {
        return [""];
    }
    const vector =
        row.parameters.len() === 2 &&
        row.parameters[0].inferred &&
        row.parameters[1].inferred &&
        row.parameters[0].bound === "DType" &&
        row.parameters[1].bound === "SIMDLength";
    if (!vector) {
        return new Omission("it has type parameters", false);
    }
    const parts = row.signature.split(" where ");
    const name = row.parameters[0].name;
    let result: string[] = [];
    const condition = parts.len() > 1 ? parts[1].trim() : "";
    if (condition !== "" && condition !== `${name}.is_floating_point()` && condition !== `${name}.is_integral()`) {
        return new Omission(`it has the condition ${condition}`, false);
    }
    if (condition !== `${name}.is_floating_point()`) {
        for (const number of wholeNumbers) {
            result.push(number);
        }
    }
    if (condition !== `${name}.is_integral()`) {
        for (const number of floats) {
            result.push(number);
        }
    }
    return move(result);
}

// The type of an input or a result, where a vector of one element is the number itself.
function typeOf(row: DocFunction, text: string, number: string, path: boolean): TypeText | Omission {
    if (path) {
        for (const parameter of row.parameters) {
            if (parameter.name === text) {
                return new TypeText("String", []);
            }
        }
    }
    if (number !== "" && text === `SIMD[${row.parameters[0].name}, ${row.parameters[1].name}]`) {
        return new TypeText(number, []);
    }
    const type = typeText(text);
    return type === null ? new Omission(`the type ${text} has no form in Tsonic`, true) : move(type);
}

function overload(row: DocFunction, number: string, call: CallForm, count: uint32): Overload | Omission {
    const path = paths(row, call.standard, count);
    let words: string[] = [];
    let forms: string[] = [];
    let conversions: string[] = [];
    let changes: boolean[] = [];
    for (let position: uint32 = 0; position < count; position += 1) {
        const input: borrow<DocInput> = row.inputs[position];
        if (position === 0 && !call.owner.isEmpty()) {
            const name = freeName(call.owner);
            const mode = input.convention;
            if (input.type !== "Self" || (mode !== "imm" && mode !== "mut" && mode !== "deinit")) {
                return new Omission("its receiver has no calling convention in Tsonic", false);
            }
            const receiver = mode === "imm" ? name : mode === "mut" ? `mut<${name}>` : `owned<${name}>`;
            words.push(`this: ${receiver}`);
            forms.push(receiver);
            changes.push(mode === "mut");
            conversions.push("");
            continue;
        }
        const type = typeOf(row, input.type, number, path);
        if (is<Omission>(type)) {
            return move(type);
        }
        const form = inputForm(type, input.convention, row.parameters);
        if (is<Omission>(form)) {
            return move(form);
        }
        words.push(`${freeName(input.name)}: ${form.text}`);
        forms.push(form.text);
        conversions.push(form.conversion);
        changes.push(input.convention === "mut");
    }
    let end = "void";
    if (!call.result.isEmpty()) {
        end = freeName(call.result);
        conversions.push("");
    } else if (row.result !== "") {
        const type = typeOf(row, row.result, number, path);
        if (is<Omission>(type)) {
            return new Omission(type.reason, false);
        }
        const form = resultForm(type);
        if (is<Omission>(form)) {
            return move(form);
        }
        end = form.text;
        conversions.push(form.conversion);
    } else {
        conversions.push("");
    }
    return new Overload(`(${words.join(", ")}): ${end}`, forms.join(", "), move(conversions), move(changes), false);
}

// §19. The bitwidth of the two types must be the same. The result width defaults
// to the inferred source width of one. Only the result DType is explicit.
export function scalarCasts(): Overload[] {
    let result: Overload[] = [];
    for (const width of ["8", "16", "32", "64", "128"]) {
        let names: string[] = [];
        for (const type of wholeNumbers) {
            if (type === `Int${width}` || type === `UInt${width}`) {
                names.push(type.toLowercase());
            }
        }
        for (const type of floats) {
            if (type.endsWith(width)) {
                names.push(type.toLowercase());
            }
        }
        const choices = names.join(" | ");
        for (const name of names) {
            result.push(new Overload(`<T extends ${choices}>(val: ${name}): T`, name, ["", ""], [false], true));
        }
    }
    return move(result);
}

// §20. T and the origin are inferred from the initialized argument.
export function scalarKeeps(): Overload[] {
    let result: Overload[] = [];
    result.push(new Overload("(value: boolean): void", "boolean", ["", ""], [false], false));
    for (const type of [...wholeNumbers, ...floats]) {
        const name = type.toLowercase();
        result.push(new Overload(`(value: ${name}): void`, name, ["", ""], [false], false));
    }
    return move(result);
}

// The functions in Tsonic for a function of Mojo.
export function overloadsOf(row: DocFunction, call: CallForm): Overload[] | Omission {
    if (row.waits) {
        return new Omission("it is asynchronous", false);
    }
    const path = paths(row, call.standard, row.inputs.len());
    const numbers: string[] | Omission = path ? [""] : numbersOf(row);
    if (is<Omission>(numbers)) {
        return move(numbers);
    }
    let needed: uint32 = 0;
    let count: uint32 = 0;
    for (const input of row.inputs) {
        if (input.name.startsWith("*")) {
            return new Omission("it takes any number of inputs", false);
        }
        if (input.passing === "kw") {
            if (!input.given) {
                return new Omission(`the input ${input.name} has to be named`, false);
            }
            continue;
        }
        count += 1;
        if (!input.given) {
            needed = count;
        }
    }
    let result: Overload[] = [];
    for (const number of numbers) {
        for (let size = needed; size <= count; size += 1) {
            if (path && !paths(row, call.standard, size)) {
                continue;
            }
            const made = overload(row, number, call, size);
            if (is<Omission>(made)) {
                return move(made);
            }
            result.push(move(made));
        }
    }
    return move(result);
}
