// What one overload of Mojo is in Tsonic: a function for each number of inputs and each type of numbers, or the reason why it has none.
// Not here: which modules and names are read (`describe`), the form of a single type (`forms`).
// Design: LLD 06 section 5.
import { DocFunction, DocInput } from "./document";
import { Omission, floats, inputForm, resultForm, wholeNumbers } from "./forms";
import { freeName } from "./homes";
import { TypeText, typeText } from "./signatures";

export class Overload {
    // `(x: float64): float64`
    readonly text: string;
    // The types of the inputs, which tell overloads apart.
    readonly form: string;
    readonly conversions: string[];
    // For each input whether it is changed.
    readonly changes: boolean[];

    constructor(text: string, form: string, conversions: owned<string[]>, changes: owned<boolean[]>) {
        this.text = text;
        this.form = form;
        this.conversions = move(conversions);
        this.changes = move(changes);
    }

    converts(): boolean {
        for (const conversion of this.conversions) if (conversion !== "") return true;
        return false;
    }
}

// The types that `dtype` can be, or an empty name if there is no such parameter. Mojo finds an origin by itself.
function numbersOf(row: DocFunction): string[] | Omission {
    let own = false;
    for (const parameter of row.parameters) if (!parameter.inferred || !parameter.bound.contains("Origin")) own = true;
    if (!own) return [""];
    const vector = row.parameters.count === 2 && row.parameters[0].inferred && row.parameters[1].inferred && row.parameters[0].bound === "DType"
        && row.parameters[1].bound === "SIMDLength";
    if (!vector) return new Omission("it has type parameters", false);
    const parts = row.signature.split(" where ");
    const name = row.parameters[0].name;
    let result: string[] = [];
    const condition = parts.count > 1 ? parts[1].trim() : "";
    if (condition !== "" && condition !== `${name}.is_floating_point()` && condition !== `${name}.is_integral()`) return new Omission(`it has the condition ${condition}`, false);
    if (condition !== `${name}.is_floating_point()`) for (const number of wholeNumbers) result.add(number);
    if (condition !== `${name}.is_integral()`) for (const number of floats) result.add(number);
    return move(result);
}

// The type of an input or a result, where a vector of one element is the number itself.
function typeOf(row: DocFunction, text: string, number: string): TypeText | Omission {
    if (number !== "" && text === `SIMD[${row.parameters[0].name}, ${row.parameters[1].name}]`) return new TypeText(number, []);
    const type = typeText(text);
    return type === null ? new Omission(`the type ${text} has no form in Tsonic`, true) : move(type);
}

function overload(row: DocFunction, number: string, inputs: DocInput[], count: uint32): Overload | Omission {
    let words: string[] = [];
    let forms: string[] = [];
    let conversions: string[] = [];
    let changes: boolean[] = [];
    for (let position: uint32 = 0; position < count; position += 1) {
        const type = typeOf(row, inputs[position].type, number);
        if (is<Omission>(type)) return move(type);
        const form = inputForm(type, inputs[position].convention, row.parameters);
        if (is<Omission>(form)) return move(form);
        words.add(`${freeName(inputs[position].name)}: ${form.text}`);
        forms.add(form.text);
        conversions.add(form.conversion);
        changes.add(inputs[position].convention === "mut");
    }
    let end = "void";
    if (row.result !== "") {
        const type = typeOf(row, row.result, number);
        if (is<Omission>(type)) return new Omission(type.reason, false);
        const form = resultForm(type);
        if (is<Omission>(form)) return move(form);
        end = form.text;
        conversions.add(form.conversion);
    } else conversions.add("");
    return new Overload(`(${words.join(", ")}): ${end}`, forms.join(", "), move(conversions), move(changes));
}

// The functions in Tsonic for a function of Mojo.
export function overloadsOf(row: DocFunction): Overload[] | Omission {
    if (row.waits) return new Omission("it is asynchronous", false);
    const numbers = numbersOf(row);
    if (is<Omission>(numbers)) return move(numbers);
    let needed: uint32 = 0;
    let count: uint32 = 0;
    for (const input of row.inputs) {
        if (input.name.startsWith("*")) return new Omission("it takes any number of inputs", false);
        if (input.passing === "kw") {
            if (!input.given) return new Omission(`the input ${input.name} has to be named`, false);
            continue;
        }
        count += 1;
        if (!input.given) needed = count;
    }
    let result: Overload[] = [];
    for (const number of numbers) {
        for (let size = needed; size <= count; size += 1) {
            const made = overload(row, number, row.inputs, size);
            if (is<Omission>(made)) return move(made);
            result.add(move(made));
        }
    }
    return move(result);
}
