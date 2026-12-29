// The native files of a package against the declarations that they implement.
// Not here: which declarations are used and where their files are (`command/links`).
// Design: LLD 06 section 8.
import { replace } from "lang:storage";
import { DocFunction, DocInput, DocModule, DocParameter, DocStruct } from "./document";
import { acceptsSpan } from "./forms";
import { has } from "./homes";
import { Before, CallbackLink, NativeLink, Requirement } from "./links";
import { TypeText, typeText } from "./signatures";

// An input or the result of a declaration as its native file has to write it. An empty type has no form there.
export class Expected {
    readonly convention: string;
    readonly type: string;

    readonly callback: boolean;
    readonly listOfCallbacks: boolean;
    readonly projected: boolean;

    constructor(convention: string, type: string, callback: boolean, listOfCallbacks: boolean, projected: boolean) {
        this.projected = projected;
        this.listOfCallbacks = listOfCallbacks;
        this.callback = callback;
        this.convention = convention;
        this.type = type;
    }
}

// The member selected by the compiler. The id is opaque.
export class Member {
    readonly id: string;
    readonly owner: string;
    readonly name: string;

    constructor(id: string, owner: string, name: string) {
        this.id = id;
        this.owner = owner;
        this.name = name;
    }
}

// A function without a body. `owner` is its class or empty, and `method` says whether the first input is its object.
export class Declaration {
    readonly id: string;
    readonly owner: string;
    readonly name: string;
    readonly method: boolean;
    readonly fails: boolean;
    readonly inputs: Expected[];
    readonly result: Expected;
    providers: uint32[];
    rawSpan: boolean;

    constructor(member: Member, method: boolean, fails: boolean, inputs: owned<Expected[]>, result: owned<Expected>) {
        this.id = member.id;
        this.owner = member.owner;
        this.name = member.name;
        this.method = method;
        this.fails = fails;
        this.inputs = move(inputs);
        this.result = move(result);
        this.providers = [];
        this.rawSpan = false;
    }

    // `count(var String)`, as a message shows it.
    text(): string {
        let words: string[] = [];
        for (const input of this.inputs) {
            words.push(input.convention === "imm" ? input.type : `${input.convention} ${input.type}`);
        }
        const end = this.result.type === "NoneType" ? "" : ` -> ${this.result.type}`;
        return `${this.owner === "" ? "" : `${this.owner}.`}${this.name}(${words.join(", ")})${end}`;
    }
}

class Matching {
    chosen: Map<string, string>;
    required: Requirement[];
    input: uint32;

    constructor() {
        this.chosen = new Map<string, string>();
        this.required = [];
        this.input = 0;
    }
}

// Whether both are the same type, where a type parameter of the native function stands for any type, but always for the same one.
function same(
    found: TypeText,
    wanted: TypeText,
    parameters: DocParameter[],
    match: mut<Matching>,
    path: uint32[],
): boolean {
    let ordinal: uint32 = 0;
    for (const parameter of parameters) {
        if (parameter.name !== found.name || found.inputs.len() > 0) {
            if (!parameter.inferred) {
                ordinal += 1;
            }
            continue;
        }
        const text = wanted.text();
        if (match.chosen.containsKey(parameter.name)) {
            return match.chosen[parameter.name] === text;
        }
        match.chosen.set(parameter.name, text);
        match.required.push(
            new Requirement(match.input, [...path], parameter.bound, parameter.inferred ? null : ordinal),
        );
        return true;
    }
    if (match.chosen.containsKey(found.name) && found.inputs.len() === 0) {
        return match.chosen[found.name] === wanted.text();
    }
    // The binding of a span is read. Its origin decides whether the elements can change.
    if (wanted.name === "Span" || wanted.name === "MutSpan") {
        if (!acceptsSpan(found, parameters, wanted.name === "MutSpan")) {
            return false;
        }
        return same(found.inputs[0], wanted.inputs[0], parameters, match, [...path, 0]);
    }
    if (found.inputs.len() !== wanted.inputs.len()) {
        return false;
    }
    if (found.name !== wanted.name) {
        return false;
    }
    for (let position: uint32 = 0; position < found.inputs.len(); position += 1) {
        if (!same(found.inputs[position], wanted.inputs[position], parameters, match, [...path, position])) {
            return false;
        }
    }
    return true;
}

// Only a projected input leaves the outer type name to the provider's associated type.
function projected(found: string, wanted: string, parameters: DocParameter[], match: mut<Matching>): boolean {
    const left = typeText(found);
    const right = typeText(wanted);
    if (left === null || right === null || left.inputs.len() !== right.inputs.len()) {
        return false;
    }
    for (let i: uint32 = 0; i < left.inputs.len(); i += 1) {
        if (!same(left.inputs[i], right.inputs[i], parameters, match, [i])) {
            return false;
        }
    }
    return true;
}

function fits(found: string, wanted: string, parameters: DocParameter[], match: mut<Matching>): boolean {
    const left = typeText(found);
    const right = typeText(wanted);
    return left !== null && right !== null && same(left, right, parameters, match, []);
}

// `count` inputs of the function from `start` on are more than the declaration has: the loop, then one state. Null if they are
// something else.
function before(row: DocFunction, start: uint32, count: uint32, module: DocModule): Before | null {
    let next = start;
    const looped = count > 0 && row.inputs[next].type === "Loop" && row.inputs[next].convention === "mut";
    if (looped) {
        next += 1;
    }
    if (next === start + count) {
        return new Before(count, looped, "");
    }
    if (next + 1 !== start + count || row.inputs[next].convention !== "mut") {
        return null;
    }
    for (const struct of module.structs) {
        if (struct.name === row.inputs[next].type && has(struct.traits, "Defaultable")) {
            return new Before(count, looped, struct.name);
        }
    }
    return null;
}

// `ref` is a loan for reading that keeps its place, and `deinit` an input that is used up.
function takes(input: DocInput, wanted: Expected): boolean {
    if (input.convention === wanted.convention) {
        return true;
    }
    return (
        (input.convention === "ref" && wanted.convention === "imm") ||
        (input.convention === "deinit" && wanted.convention === "var")
    );
}

// The module of a documented path /package/sub/module/Trait inside the linked native package.
export function callbackOf(
    row: DocFunction,
    input: DocInput,
    home: string,
    position: uint32,
    device: boolean,
): CallbackLink | null {
    for (const parameter of row.parameters) {
        if (!parameter.inferred || input.type !== parameter.name) {
            continue;
        }
        const path = device ? parameter.path : parameter.callback;
        if (path === "") {
            continue;
        }
        const names = path.split("/");
        if (names.len() < 3 || names[names.len() - 1] !== parameter.bound) {
            continue;
        }
        const local = names.slice(1, names.len() - 1).join(".");
        if (home === local || home.endsWith(`.${local}`)) {
            return new CallbackLink(position, home, parameter.bound);
        }
        const root = home.split(".").slice(0, 2).join(".");
        const inside = names.slice(2, names.len() - 1).join(".");
        return new CallbackLink(position, inside === "" ? root : `${root}.${inside}`, parameter.bound);
    }
    return null;
}

function kernelInput(row: DocFunction, input: DocInput): boolean {
    for (const parameter of row.parameters) {
        if (parameter.inferred && input.type === parameter.name && parameter.bound === "Kernel") {
            return true;
        }
    }
    return false;
}

// Methods and fields of the same struct see the same arguments, by position.
function bindReceiver(struct: DocStruct, receiver: string, match: mut<Matching>): boolean {
    const actual = typeText(receiver);
    if (actual === null || actual.name !== struct.name || actual.inputs.len() !== struct.parameters.len()) {
        return false;
    }
    for (let i: uint32 = 0; i < struct.parameters.len(); i += 1) {
        match.chosen.set(struct.parameters[i].name, actual.inputs[i].text());
    }
    match.chosen.set("Self", actual.text());
    return true;
}

export function fieldProblem(struct: DocStruct, receiver: string, name: string, wanted: string): string | null {
    for (const field of struct.fields) {
        if (field.name !== name) {
            continue;
        }
        if (wanted === "") {
            return `The field ${receiver}.${name} has no native type in Mojo.`;
        }
        let match = new Matching();
        if (bindReceiver(struct, receiver, match) && fits(field.type, wanted, [], match)) {
            return null;
        }
        return `The field ${receiver}.${name} needs ${wanted} in Mojo, found ${field.type}.`;
    }
    return `The native struct ${receiver} has no public field ${name}.`;
}

// The link if the function implements the declaration.
function linked(row: DocFunction, declaration: Declaration, module: DocModule, home: string): NativeLink | null {
    const parameters: borrow<DocParameter[]> = row.parameters;
    if (declaration.method && (row.inputs.len() === 0 || !takes(row.inputs[0], declaration.inputs[0]))) {
        return null;
    }
    if (row.waits || row.inputs.len() < declaration.inputs.len()) {
        return null;
    }
    const ahead = before(row, declaration.method ? 1 : 0, row.inputs.len() - declaration.inputs.len(), module);
    if (ahead === null) {
        return null;
    }
    let match = new Matching();
    const struct = structOf(module, declaration.owner);
    if (struct !== null && struct.parameters.len() > 0) {
        const receiver = declaration.method ? declaration.inputs[0].type : declaration.result.type;
        if (!bindReceiver(struct, receiver, match)) {
            return null;
        }
    } else {
        match.chosen.set("Self", declaration.owner);
    }
    let link = new NativeLink(declaration.id, home, declaration.owner, row, ahead);
    for (let position: uint32 = declaration.method ? 1 : 0; position < declaration.inputs.len(); position += 1) {
        const input: borrow<DocInput> = row.inputs[ahead.count + position];
        const wanted: borrow<Expected> = declaration.inputs[position];
        if (!takes(input, wanted)) {
            return null;
        }
        match.input = position;
        if (wanted.callback && wanted.type === "Kernel") {
            if (!kernelInput(row, input)) {
                return null;
            }
        } else if (wanted.callback) {
            const callback = callbackOf(row, input, home, position, wanted.type === "DeviceCallback");
            if (callback === null) {
                return null;
            }
            link.callbacks.push(move(callback));
        } else if (wanted.projected) {
            if (!projected(input.type, wanted.type, parameters, match)) {
                return null;
            }
        } else if (!fits(input.type, wanted.type, parameters, match)) {
            return null;
        }
    }
    if (declaration.name !== "__init__") {
        match.input = declaration.inputs.len();
        const result =
            row.result === ""
                ? "NoneType"
                : row.result.startsWith("ref[")
                  ? row.result.slice(row.result.start().after("ref[") ?? row.result.start())
                  : row.result;
        const lent = result.split("] ");
        const type = row.result.startsWith("ref[") ? lent.slice(1).join("] ") : result;
        if (row.result.startsWith("ref[") && !borrows(row, declaration, ahead.count, lent[0])) {
            return null;
        }
        if (!spanOrigin(row, declaration, ahead.count)) {
            return null;
        }
        if (
            row.result.startsWith("ref[") !== (declaration.result.convention === "ref") ||
            !fits(type, declaration.result.type, parameters, match)
        ) {
            return null;
        }
    }
    link.required = replace(match.required, []);
    return move(link);
}

// A projected place keeps the origin of its root. Mojo doc calls a
// subscript ["element"]. An unsafe or untracked origin names no input.
function borrows(row: DocFunction, declaration: Declaration, hidden: uint32, origin: string): boolean {
    const root = origin.split(".")[0].split("[")[0];
    for (const slot of declaration.providers) {
        const position = slot === 0 && declaration.method ? 0 : slot + hidden;
        if (row.inputs[position].name === root) {
            return true;
        }
    }
    return false;
}

function spanOrigin(row: DocFunction, declaration: Declaration, hidden: uint32): boolean {
    if (!declaration.result.type.startsWith("Span[") && !declaration.result.type.startsWith("MutSpan[")) {
        return true;
    }
    const type = typeText(row.result);
    if (type === null || type.inputs.len() !== 2 || declaration.providers.len() === 0) {
        return false;
    }
    const origin = type.inputs[1].name;
    if (origin === "ImmUnsafeAnyOrigin" || origin === "MutUnsafeAnyOrigin") {
        return declaration.rawSpan;
    }
    for (const slot of declaration.providers) {
        const position = slot === 0 && declaration.method ? 0 : slot + hidden;
        const input = typeText(row.inputs[position].type);
        if (input !== null && input.inputs.len() === 2 && input.inputs[1].name === origin) {
            return true;
        }
    }
    return false;
}

export function structOf(module: DocModule, name: string): borrow<DocStruct | null, module> {
    for (const struct of module.structs) {
        if (struct.name === name) {
            return struct;
        }
    }
    return null;
}

// The link of a declaration, or what is wrong with its native file, as the end of a sentence that begins with the file. `home` is the module
// in the output.
export function implement(declaration: Declaration, module: DocModule, home: string): NativeLink | string {
    for (const input of declaration.inputs) {
        if (input.type !== "") {
            continue;
        }
        if (input.listOfCallbacks) {
            return `cannot implement ${declaration.name}. Traverse the list of functions in a Tsonic target file such as boundary.mojo.ts`;
        }
        if (input.callback) {
            return `cannot implement ${declaration.name}: the callback uses a program type or a task. Pass a function such as () => f(value) with only native inputs and result`;
        }
        return `cannot implement ${declaration.name}: one of its types has no form in Mojo`;
    }
    if (declaration.result.type === "") {
        const what = declaration.result.callback ? "return the function" : "construct the program result";
        return `cannot implement ${declaration.name}. Use a Tsonic target file such as boundary.mojo.ts to ${what} and declare just its native operations`;
    }
    const struct: borrow<DocStruct | null> = declaration.owner === "" ? null : structOf(module, declaration.owner);
    if (declaration.owner !== "" && struct === null) {
        return `has no struct ${declaration.owner}`;
    }
    const rows: borrow<DocFunction[]> = struct === null ? module.functions : struct.functions;
    let known = false;
    let match: NativeLink | null = null;
    for (const row of rows) {
        if (row.name !== declaration.name) {
            continue;
        }
        known = true;
        const link = linked(row, declaration, module, home);
        if (link === null) {
            continue;
        }
        // The loop and state are invisible to the caller. A second matching signature is ambiguous even if only one raises.
        if (match !== null) {
            return `has several implementations of ${declaration.text()}`;
        }
        match = move(link);
    }
    if (match !== null) {
        if (match.raises && !declaration.fails) {
            return `has ${declaration.name}, which raises, and the rules say that it cannot fail`;
        }
        return move(match);
    }
    return known
        ? `has another ${declaration.name}. The declaration needs ${declaration.text()}`
        : `has no ${declaration.name}`;
}
