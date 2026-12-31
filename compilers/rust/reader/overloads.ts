import { Fact, InputShape, Item } from "./links";
import { Forms, inputText } from "./forms";
import { Json } from "./json";
import { Form, nameOf, parameter } from "./signatures";

function sendOnce(input: Form): boolean {
    return input.conversion === "FnOnce(direct)" && input.text === "() => void" && input.staticBound && input.sendBound;
}

function effects(item: mut<Item>, input: Form, position: uint32, subject: string, escapes: boolean): void {
    const conversion = input.conversion;
    if (conversion === "job" || conversion === "fresh") {
        if (subject !== "input" || position !== 0 || escapes) {
            item.reason = "a bounded input must be the first parameter and cannot escape in the result";
        } else if (conversion === "job" && (!item.link.receiver || item.link.conversions[0] !== "&")) {
            item.reason = "a bounded job needs a shared receiver";
        } else if (conversion === "fresh" && item.link.immediate === "none") {
            item.reason = "a fresh call needs a failure result";
        } else {
            item.facts.push(new Fact(subject, position, "region", conversion === "job" ? "receiver" : "fresh", ""));
        }
        return;
    }
    if (
        conversion === "copy" ||
        conversion.startsWith("raw-") ||
        conversion === "&" ||
        conversion === "&mut" ||
        conversion === "str" ||
        conversion === "ref-string"
    ) {
        item.facts.push(new Fact(subject, position, "escapes", escapes ? "result" : "no", ""));
    } else if (inputText(input).startsWith("owned<")) {
        if (subject === "input" && !item.nativeFile) {
            item.facts.push(new Fact(subject, position, "keeps", "yes", ""));
        }
        if (escapes) {
            item.facts.push(new Fact(subject, position, "escapes", "result", ""));
        }
    }
    if (!input.callback.isEmpty()) {
        const once = input.conversion.startsWith("once(");
        if (once && (!input.sendBound || !input.staticBound || !inputText(input).startsWith("owned<"))) {
            item.reason = "a native single call needs an owned Send + 'static input";
            return;
        }
        item.facts.push(
            new Fact(
                subject,
                position,
                "accepts",
                once || sendOnce(input) || conversion === "boxed-once" ? "native" : "no",
                "",
            ),
        );
        for (const how of ["during", "foreign", "later", "repeated", "overlapping"]) {
            if (how === "overlapping" && input.callback !== "Fn") {
                continue;
            }
            if (how === "repeated" && input.callback === "FnOnce") {
                continue;
            }
            item.facts.push(new Fact(subject, position, "calls", how, ""));
        }
    }
}

// The Safety section of the documentation, empty if there is none.
function safetySection(docs: string): string {
    const parts = ("\n" + docs).split("\n# Safety\n");
    return parts.len() < 2 ? "" : parts[1].split("\n# ")[0].trim();
}

function safety(item: mut<Item>, text: string): void {
    item.link.unsafe = true;
    if (text.isEmpty()) {
        item.whole("requires", "required");
    } else {
        item.facts.push(new Fact("whole", 0, "requires", "text", text));
    }
}

function supplies(input: Form, binder: string): boolean {
    if (input.binder === binder) {
        return true;
    }
    for (const argument of input.typeArguments) {
        if (argument === binder) {
            return true;
        }
    }
    return false;
}

function carries(result: Form, input: Form): boolean {
    if (!result.origin.isEmpty() || result.waits) {
        return false;
    }
    if (!result.binder.isEmpty() && supplies(input, result.binder)) {
        return true;
    }
    for (const argument of result.typeArguments) {
        if (supplies(input, argument)) {
            return true;
        }
    }
    return false;
}

function inputs(item: mut<Item>, forms: Forms, list: uint32, result: mut<Form>, generic: string): string {
    const j: borrow<Json> = forms.doc.json;
    let args: string[] = [];
    let seen = new Set<string>();
    let providers: string[] = [];
    let position: uint32 = 0;
    // An unsafe function has stated its condition already. A safe one that takes a raw address stays a safe call.
    let stated = item.link.unsafe;
    for (const pair of j.children(list)) {
        const name = nameOf(j, pair, position, forms.scalarOwner);
        const receiver = name === "this";
        if (!seen.insert(name)) {
            item.reason = "duplicate input name " + name;
            return "";
        }
        const input = forms.argument(parameter(j, pair));
        if (!input.error.isEmpty()) {
            item.reason = input.error;
            return "";
        }
        if (input.text === "void") {
            item.reason = "unit input";
            return "";
        }
        if (receiver) {
            item.link.receiver = true;
        }
        if (!input.bindingOnly.isEmpty()) {
            item.bindingOnly = input.bindingOnly;
        }
        item.requiresForm(input);
        const text = inputText(input);
        if (!receiver || text !== forms.owner) {
            args.push(name + ": " + text);
        }
        if (!input.callback.isEmpty() && !input.staticBound) {
            item.link.requiresDuring.push(item.link.inputs.len());
        }
        item.link.inputs.push(text);
        item.link.names.push(name);
        item.link.conversions.push(sendOnce(input) ? "send-once" : input.conversion);
        const lent = (" | " + result.origin + " | ").contains(" | " + name + " | ");
        if (receiver && forms.copiedSelf && input.conversion === "&" && lent) {
            item.reason = "a copied receiver needs an authored handle contract to lend storage";
        }
        const carried = carries(result, input);
        if (carried) {
            providers.push(name);
        }
        const raw = forms.doc.pointer(parameter(j, pair));
        if (raw !== 0) {
            if (!stated) {
                stated = true;
                const text =
                    "The address is valid for the call only. Check count, layout and initialization on every exit.";
                item.facts.push(new Fact("whole", 0, "requires", "text", text));
            }
            if (j.field(raw, "is_mutable") === "true" && (!input.pointer || input.conversion === "raw-output")) {
                const mode = input.conversion === "raw-write" ? "contents" : "replace";
                item.facts.push(
                    new Fact(
                        receiver ? "receiver" : "input",
                        position,
                        "writes",
                        mode,
                        item.link.immediate === "none" ? "none" : mode,
                    ),
                );
            }
        }
        effects(item, input, position, receiver ? "receiver" : "input", carried || lent);
        if (!receiver) {
            position += 1;
        }
    }
    item.constructs =
        !item.owner.isEmpty() &&
        item.name === "new" &&
        result.text === forms.owner &&
        generic.isEmpty() &&
        !item.link.receiver;
    if (!item.constructs && providers.len() !== 0 && item.link.inputs.len() > 1) {
        result.text = "origins<" + result.text + ", " + providers.join(" | ") + ">";
    }
    return args.join(", ");
}

// Retain a conservative call shape even if the return or a bound has no form.
function signature(forms: Forms, sig: uint32): InputShape[] | null {
    const j: borrow<Json> = forms.doc.json;
    if (j.field(sig, "is_c_variadic") === "true") {
        return null;
    }
    let inputs: InputShape[] = [];
    for (const pair of j.children(j.get(sig, "inputs"))) {
        if (!forms.scalarOwner && j.text(j.first(pair)) === "self") {
            continue;
        }
        const input = forms.argument(parameter(j, pair));
        const text = input.text;
        const plain =
            text === "string" ||
            text === "boolean" ||
            text === "int8" ||
            text === "int16" ||
            text === "int32" ||
            text === "int64" ||
            text === "int128" ||
            text === "uint8" ||
            text === "uint16" ||
            text === "uint32" ||
            text === "uint64" ||
            text === "uint128" ||
            text === "float32" ||
            text === "float64";
        const primitive = j.field(parameter(j, pair), "primitive");
        const number = primitive === "i128" || primitive === "u128";
        inputs.push(new InputShape(input.error.isEmpty() && plain ? text : null, number ? "number" : null));
    }
    return move(inputs);
}

function extra(item: mut<Item>, args: string, tail: string): string {
    if (tail.isEmpty()) {
        return args;
    }
    let expanded = args;
    for (const part of tail.split("+")) {
        if (!expanded.isEmpty()) {
            expanded += ", ";
        }
        expanded += promoted(item, part === "address");
    }
    return expanded;
}

function promoted(item: mut<Item>, address: boolean): string {
    let name = "extra";
    let names = new Set<string>();
    for (const input of item.link.names) {
        names.insert(input);
    }
    while (names.contains(name)) {
        name += "_";
    }
    const position = item.link.inputs.len();
    const type = address ? "mut<T>" : "int32";
    item.link.inputs.push(type);
    item.link.names.push(name);
    item.link.conversions.push(address ? "raw-variadic" : "direct");
    if (address) {
        item.link.parameters.push("T");
        item.facts.push(new Fact("type", 0, "takes", "any", ""));
        item.facts.push(new Fact("input", position, "escapes", "no", ""));
        item.facts.push(
            new Fact("input", position, "writes", "replace", item.link.immediate === "none" ? "none" : "replace"),
        );
    }
    return name + ": " + type;
}

function boundedResult(item: mut<Item>, result: Form): boolean {
    for (const fact of item.facts) {
        if (fact.name !== "region") {
            continue;
        }
        const count: uint32 = item.link.receiver ? 2 : 1;
        if (item.link.inputs.len() !== count || result.text !== "void" || result.waits) {
            item.reason = "a bounded call needs exactly one parameter and a synchronous void result";
            return false;
        }
    }
    return true;
}

export function overload(item: mut<Item>, forms: Forms, row: uint32, tail: string): void {
    const j: borrow<Json> = forms.doc.json;
    const fn = forms.doc.inner(row);
    const sig = j.get(fn, "sig");
    const header = j.get(fn, "header");
    item.nativeFile = forms.homes.nativeFile;
    item.signature = signature(forms, sig);
    if (
        j.field(sig, "is_c_variadic") === "true" &&
        (!item.owner.isEmpty() ||
            !forms.bounds.declaration.isEmpty() ||
            j.get(j.get(header, "abi"), "C") === 0 ||
            j.field(header, "is_unsafe") !== "true")
    ) {
        item.reason = "unresolved variadic ABI";
        return;
    }
    if (!forms.bounds.error.isEmpty()) {
        item.reason = forms.bounds.error;
        return;
    }
    if (!forms.loans.error.isEmpty()) {
        item.reason = forms.loans.error;
        return;
    }
    const nativeSafety = j.field(header, "is_unsafe");
    if (nativeSafety === "true") {
        safety(item, safetySection(j.field(row, "docs")));
    } else if (nativeSafety !== "false") {
        item.reason = "missing Rust call safety";
        return;
    }
    if (!item.reason.isEmpty()) {
        return;
    }
    let result = forms.read(j.get(sig, "output"), "result");
    if (!result.error.isEmpty()) {
        item.reason = result.error;
        return;
    }
    if (j.field(header, "is_async") === "true") {
        if (forms.loans.hasInputs()) {
            item.reason = "an async function captures its borrowed inputs";
            return;
        }
        result.waits = true;
        result.text = "Task<" + result.text + ">";
    }
    item.link.immediate = result.waits ? result.immediate : result.failure;
    item.link.error = result.failure;
    item.link.waits = result.waits;
    item.requiresTypes(forms.bounds.dependencies);
    item.requiresForm(result);
    const generic = tail === "address" ? "<T extends Plain>" : forms.bounds.declaration;
    const fixed = inputs(item, forms, j.get(sig, "inputs"), result, generic);
    item.link.result = result.text;
    const args = extra(item, fixed, tail);
    if (!item.reason.isEmpty()) {
        return;
    }
    if (!boundedResult(item, result)) {
        return;
    }
    item.link.conversions.push(forms.leaf(result));
    for (const fact of forms.bounds.proven) {
        item.link.proven.insert(fact);
    }
    for (const bound of forms.bounds.native) {
        item.link.bounds.push(bound);
    }
    for (let i: uint32 = 0; i < forms.bounds.names.len(); i += 1) {
        item.link.parameters.push(forms.bounds.names[i]);
        item.facts.push(new Fact("type", i, "takes", "any", ""));
    }
    if (!item.bindingOnly.isEmpty()) {
        item.reason = item.bindingOnly;
        return;
    }
    item.operation(item.link.immediate !== "none");
    if (!result.itemFailure.isEmpty()) {
        item.whole("failslater", result.itemFailure === "none" ? "no" : "yes");
    }
    if (result.conversion === "never") {
        item.whole("ends", "no");
        result.text = "never";
    }
    const member = !item.owner.isEmpty();
    const prefix = !member ? "export declare function " : item.link.receiver ? "" : "static ";
    if (item.constructs) {
        item.text = "constructor(" + args + ");";
    } else {
        item.text = prefix + item.name + generic + "(" + args + "): " + result.text + ";";
    }
}
