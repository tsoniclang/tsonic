import type { Expectation, Production } from "../../platform/vocabulary.js";
import { assignment, stepping } from "../tokens/assignment.js";
import type { Scanner } from "../tokens/scan.js";
import {
    tokenAssign,
    tokenBang,
    tokenColon,
    tokenComma,
    tokenDot,
    tokenInteger,
    tokenLBracket,
    tokenOther,
    tokenQuestion,
    tokenSpread,
    tokenLParen,
    tokenString,
    tokenWord,
    tokenPower,
    type Terminal,
} from "../tokens/terminals.js";

// Forms of TypeScript that the language does not have, and what to write instead. The place in the grammar and the token there
// decide. Each sentence is true at this place, also if the author wanted something else.

const noInheritance = "There is no inheritance. Use an interface, or a field that holds the other object.";
const noDefault =
    "There is no export or import without a name. Write the name in braces, as in export { name } and import { name } from.";
const noClaim =
    "The type of a value is never claimed. Test it with is<T>(value) or === null, or convert a number as in int64(value).";
const askType = "Test the type of a value with is<T>(value).";
const noValue = "An assignment has no value. Write it as a statement of its own.";
const inModule =
    "A module has only imports, functions, classes, interfaces, types and constants. Statements belong inside a function.";

// The word that begins something.
function ofWord(scanner: Scanner): string | null {
    if (scanner.wordIs("enum")) {
        return "There is no enum. Use a union of classes, or constants.";
    }
    if (scanner.wordIs("var")) {
        return "Write const, or let for a place that changes.";
    }
    if (scanner.wordIs("namespace") || scanner.wordIs("module")) {
        return "There are no namespaces. Each file is a module, and import * as name gives all its names.";
    }
    if (scanner.wordIs("abstract") || scanner.wordIs("extends")) {
        return noInheritance;
    }
    if (scanner.wordIs("with")) {
        return "There is no with.";
    }
    if (scanner.wordIs("delete")) {
        return "There is no delete. A class has exactly the fields that it declares. Use a Map.";
    }
    if (scanner.wordIs("typeof")) {
        return askType;
    }
    if (scanner.wordIs("function")) {
        return "A function inside a function is an arrow function, as in const name = (n: int32) => n * 2;";
    }
    if (scanner.wordIs("class") || scanner.wordIs("interface")) {
        return "A class and an interface are declared in the module.";
    }
    return scanner.wordIs("void") ? "There is no void operator. A call can stand alone as a statement." : null;
}

// The word behind a value.
function ofOperator(scanner: Scanner): string | null {
    if (scanner.wordIs("as") || scanner.wordIs("satisfies")) {
        return noClaim;
    }
    return scanner.wordIs("instanceof") || scanner.wordIs("in") ? askType : null;
}

// Signs that are read as one token and have no meaning.
function ofSign(scanner: Scanner, production: Production, expected: Expectation | null): string | null {
    if (expected !== null) {
        return null;
    }
    if (production === "Class" && scanner.wordIs("#")) {
        return "Write private before the name.";
    }
    if (production !== "Expression") {
        return null;
    }
    if (scanner.wordIs("==")) {
        return "Write ===. Both sides have the same type.";
    }
    return scanner.wordIs("!=") ? "Write !==. Both sides have the same type." : null;
}

// An assignment in the place of a value.
function assigns(kind: Terminal): boolean {
    return assignment(kind) !== null || stepping(kind) !== null;
}

// For a token that the grammar does not know at this place.
export function refusedForm(scanner: Scanner, production: Production, expected: Expectation | null): string | null {
    const kind = scanner.kind();
    if (kind.same(tokenOther)) {
        return ofSign(scanner, production, expected);
    }
    if (kind.same(tokenPower)) {
        return "Say what the sign belongs to: (-a) ** b, or -(a ** b).";
    }
    if (production === "Declaration") {
        if (scanner.wordIs("default")) {
            return noDefault;
        }
        return ofWord(scanner) ?? inModule;
    }
    if (production !== "ModuleList") {
        return ofWord(scanner);
    }
    return scanner.wordIs("as")
        ? "A module is no value and has no name for others. Write export * from, or export { a, b } from."
        : noDefault;
}

// Behind the name of a member or an input.
function ofName(scanner: Scanner, production: Production): string | null {
    const kind = scanner.kind();
    if (production === "Expression" || production === "Switch") {
        return null;
    }
    if (kind.same(tokenQuestion)) {
        return "Nothing is optional. Write a type with null, as in name: string | null.";
    }
    if (production === "Record") {
        return kind.same(tokenLParen) ? "A function is a value here, as in name: (n: int32) => n * 2." : null;
    }
    if (production !== "Class") {
        return null;
    }
    if (kind.same(tokenAssign)) {
        return "A field has a type, and the constructor gives it its value.";
    }
    return kind.same(tokenWord)
        ? "The words before a member are public, private, static, readonly and async. There are no getters and setters."
        : null;
}

function ofType(scanner: Scanner): string | null {
    const kind = scanner.kind();
    if (kind.same(tokenLBracket)) {
        return "There are no tuples. Use an object with names, as in { first: int32, second: string }.";
    }
    return kind.same(tokenString) || kind.same(tokenInteger)
        ? "A value is no type. Use a union of classes, or string and int32."
        : null;
}

function ofValue(scanner: Scanner): string | null {
    const kind = scanner.kind();
    if (kind.same(tokenDot)) {
        return "There is no ?. here. Compare the value with null first.";
    }
    if (kind.same(tokenSpread)) {
        return "... stands in a list, in a record, or before the last argument, as in [first, ...names], { ...person, age: 56 } and longest(...names). An arrow function takes a Slice<T>.";
    }
    return assigns(kind) ? noValue : null;
}

function ofEnd(scanner: Scanner, production: Production): string | null {
    const kind = scanner.kind();
    if (kind.same(tokenBang)) {
        return noClaim;
    }
    if (assigns(kind)) {
        return noValue;
    }
    if (kind.same(tokenComma)) {
        return "Declare each name on its own.";
    }
    if (production === "TypeAlias" && scanner.wordIs("extends")) {
        return "There are no conditional types. Use overloads or a type function.";
    }
    return ofOperator(scanner);
}

function ofInput(scanner: Scanner): string | null {
    const kind = scanner.kind();
    if (kind.same(tokenAssign)) {
        return "An input has no value of its own. Write a second function with the same name and fewer inputs.";
    }
    if (kind.same(tokenComma)) {
        return "An input with ... is the last one, and no comma follows it.";
    }
    return kind.same(tokenSpread)
        ? "Only functions, methods and constructors with a body can have an input with .... Take a Slice<T>."
        : null;
}

// For a token where the grammar asks for a certain one.
export function otherForm(scanner: Scanner, expected: Expectation, production: Production): string | null {
    if (expected === "Colon") {
        return ofName(scanner, production);
    }
    if (expected === "Type") {
        return ofType(scanner);
    }
    if (expected === "Expression") {
        return ofValue(scanner);
    }
    if (expected === "Semicolon") {
        return ofEnd(scanner, production);
    }
    if (expected === "RParen" && production === "Arguments") {
        return "An array with ... is the last argument, and no comma follows it.";
    }
    if (expected === "RParen") {
        return production === "Parameters" ? ofInput(scanner) : assigns(scanner.kind()) ? noValue : ofOperator(scanner);
    }
    if (expected === "Assign" && production === "Class") {
        return "A static readonly has its value here, as in static readonly limit: uint32 = 16;";
    }
    if (expected === "Assign") {
        return scanner.wordIs("in") ? "There is no for…in. Write for (const item of items)." : null;
    }
    if (expected === "LBrace" && scanner.wordIs("extends")) {
        return production === "Interface"
            ? "An interface has no other one inside. A class names all its interfaces after implements."
            : noInheritance;
    }
    if (
        expected === "LParen" &&
        (production === "Parameters" || production === "Interface" || production === "Class")
    ) {
        if (scanner.kind().same(tokenColon) || scanner.kind().same(tokenAssign)) {
            if (production === "Interface") {
                return "An interface declares methods. Write a parameter list, even for a method with no inputs.";
            }
            if (production === "Class") {
                return "A static method needs a parameter list. For a class constant, write static readonly limit: uint32 = 16;";
            }
            return "Write a parameter list. Use () for no inputs.";
        }
        return ofName(scanner, "Parameters");
    }
    if (expected !== "BindingName") {
        return null;
    }
    if (scanner.kind().same(tokenLBracket)) {
        return "Only a written name can stand here. Use Map<K, V> for names that the program computes.";
    }
    return scanner.kind().same(tokenSpread) ? ofValue(scanner) : null;
}
