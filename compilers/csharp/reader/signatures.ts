import { Nulls } from "./packages/attributes";
import { Scope } from "./find";
import { Spellings } from "./packages/identity";
import { iteration } from "./iteration";
import { disposes, providerOwner, valueType } from "./interfaces";
import { Assembly } from "./packages/assemblies";
import { Document } from "./packages/document";
import { Signature, Type, fieldType } from "./packages/signatures";
import { Item, Fact, Link } from "./links";
import { Form, project, scalar, annotated } from "./forms";
import { operation } from "./guarantees";
import { callback, delegate } from "./callbacks";

// Pointer syntax is admitted only from the inspector's separate compilation.
function pointerForm(type: Type): Form {
    if (type.reference || type.args.len() !== 1) {
        throw new Error("Expected a single scalar pointer");
    }
    const part: borrow<Type> = type.args[0];
    const name = scalar(part.name);
    if (
        part.reference ||
        part.args.len() !== 0 ||
        name.isEmpty() ||
        name === "string" ||
        name === "void" ||
        part.name === "System.Char" ||
        part.name === "System.IntPtr" ||
        part.name === "System.UIntPtr"
    ) {
        throw new Error("Unsupported pointer element " + part.name);
    }
    return new Form("Pointer<" + name + ">", "Pointer", false);
}

export function parameter(doc: Document, method: uint32, slot: uint32): uint32 {
    const end = doc.limit(6, method, 5, 8);
    for (let n = doc.get(6, method, 5); n < end; n += 1) {
        if (doc.get(8, n, 1) === slot) {
            return n;
        }
    }
    return 0;
}

function annotations(source: Assembly, method: uint32, parameterRow: uint32): Nulls {
    const owner = source.members.parents.get(method) ?? 0;
    let context = source.attrs.context(source.doc, method * 32);
    if (context === 3) {
        context = source.attrs.context(source.doc, owner * 32 + 3);
    }
    let flags = new Nulls(context);
    if (parameterRow !== 0) {
        flags.read(
            source.doc,
            source.attrs.index(parameterRow * 32 + 4, "System.Runtime.CompilerServices.NullableAttribute"),
        );
    }
    return move(flags);
}

export function optional(source: Assembly, method: uint32, count: uint32): uint32 {
    let n = count;
    while (n > 0) {
        const row = parameter(source.doc, method, n);
        if (row === 0 || (source.doc.get(8, row, 0) & 16) === 0) {
            break;
        }
        n -= 1;
    }
    return count - n;
}

function vector(type: Type, text: string): string | null {
    if (type.reference || type.name !== "Array" || type.args.len() !== 1 || text.endsWith(" | null")) {
        return null;
    }
    const part = type.args[0].name;
    if (part === "System.Char" || part === "System.IntPtr" || part === "System.UIntPtr") {
        return null;
    }
    const name = scalar(part);
    if (name.isEmpty() || name === "string" || name === "void") {
        return null;
    }
    return name;
}

export class Parameters {
    lists: boolean;
    vectorInput: boolean;
    readonly omitted: uint32;
    readonly spread: uint32 | null;
    private labels: string[];
    private variableOut: boolean;
    text: string[];
    forms: string[];
    outputs: string[];
    constructor(omitted: uint32, spread: uint32 | null) {
        this.lists = false;
        this.vectorInput = false;
        this.omitted = omitted;
        this.spread = spread;
        this.labels = [];
        this.variableOut = false;
        this.text = [];
        this.forms = [];
        this.outputs = [];
    }

    private bounded(this: mut<Parameters>, item: mut<Item>, scope: Scope, type: Type): boolean {
        if (
            !scope.source.project ||
            type.reference ||
            !type.value ||
            type.definition === 0 ||
            (type.definition & 3) !== 0
        ) {
            return false;
        }
        const slot = this.text.len();
        const label = `arg${slot}`;
        let text = "";
        if (type.name === "Tsonic.Native.BoundedJob" && type.args.len() === 0) {
            text = "owned<() => void>";
            item.facts.push(new Fact("input", slot, "region", "receiver", ""));
            item.link.conversions.push("Receiver");
            this.labels.push("");
        } else if (type.name === "Tsonic.Native.ScopeBody\u00601" && type.args.len() === 1) {
            const token: borrow<Type> = type.args[0];
            if (
                (token.definition & 3) !== 0 ||
                token.args.len() !== 0 ||
                token.value ||
                !providerOwner(scope.source.doc, token.definition >> 2)
            ) {
                throw new Error("Expected a local scope owner");
            }
            references(item.link, token, scope.names);
            text = "(s: " + scope.names.local(token.name) + ") => void";
            item.facts.push(new Fact("input", slot, "region", "fresh", ""));
            item.link.conversions.push("Fresh");
            this.labels.push("");
        } else {
            return false;
        }
        this.text.push(label + ": " + text);
        this.forms.push(text);
        return true;
    }

    add(
        this: mut<Parameters>,
        item: mut<Item>,
        scope: Scope,
        type: Type,
        index: uint32,
        variableResult: boolean,
    ): void {
        const source: borrow<Assembly> = scope.source;
        const method = item.link.method;
        const row = parameter(source.doc, method, index + 1);
        const flags: uint32 = row === 0 ? 0 : source.doc.get(8, row, 0);
        const output = outOnly(type, flags);
        const name = row === 0 ? `arg${index}` : source.doc.text(8, row, 2);
        let flagsOfType = annotations(source, method, row);
        if (this.bounded(item, scope, type)) {
            return;
        }
        if (callback(type)) {
            const position = this.text.len();
            const signature = delegate(type, flagsOfType, item, position, scope);
            for (const arg of type.args) {
                references(item.link, arg, scope.names);
            }
            this.labels.push("");
            this.text.push(`arg${position}: ${signature}`);
            this.forms.push(signature);
            return;
        }
        references(item.link, type, scope.names);
        const form =
            source.raw && type.name === "*"
                ? pointerForm(type)
                : annotated(type, output, flagsOfType, false, scope.names);
        if (output) {
            if (name.isEmpty() || name === "returned") {
                throw new Error("Ambiguous out name");
            }
            this.variableOut = type.parameter();
            this.outputs.push(name + ": " + form.text);
            item.link.outputs.push(name);
            item.link.conversions.push("out:" + form.conversion);
            return;
        }
        const slot = this.text.len();
        const write = type.reference && (flags & 1) === 0;
        const mode = write ? "ref:" : type.reference ? "in:" : "";
        const part = vector(type, form.text);
        if (part !== null) {
            this.vectorInput = true;
        }
        const transfer = !type.reference && (type.variable === "type" || (variableResult && type.parameter()));
        const text =
            part !== null && this.lists
                ? "owned<" + part + "[]>"
                : write
                  ? "mut<" + form.text + ">"
                  : transfer || structOwned(source, type)
                    ? "owned<" + form.text + ">"
                    : form.text;
        const label = `arg${slot}`;
        this.text.push(label + ": " + text);
        this.forms.push(text);
        item.link.conversions.push(mode + form.conversion);
        // A transferred variable can still supply the contents of a result.
        this.labels.push(text.startsWith("owned<") && !(transfer && variableResult) ? "" : label);
        if (write || text.startsWith("mut<")) {
            const effect = form.conversion === "span" ? "contents" : "replace";
            item.facts.push(new Fact("input", slot, "writes", effect, effect));
        }
    }

    expand(this: mut<Parameters>, item: mut<Item>, sig: Signature, names: Spellings): void {
        const count = this.spread;
        if (count === null) {
            return;
        }
        const element = project(sig.inputs[sig.inputs.len() - 1].args[0], false, 3, names);
        const list = count === 9;
        const total: uint32 = list ? 1 : count;
        const type = list ? element.text + "[]" : element.text;
        for (let i: uint32 = 0; i < total; i += 1) {
            const label = `arg${this.text.len()}`;
            this.labels.push(label);
            this.text.push(`${label}: ${type}`);
            this.forms.push(type);
        }
        item.link.conversions.push(list ? "params:list" : `params:${count}`);
        item.id += `:params:${count}`;
        item.link.defaults = 0;
        item.rank = 4;
    }

    // The declaration and escapes facts describe exactly the same sources,
    // after out slots, omitted arguments and params expansion have been resolved.
    result(item: mut<Item>, type: Type, text: string, providers: Set<uint32> | null): string {
        const variable =
            this.outputs.len() === 0
                ? type.parameter()
                : this.outputs.len() === 1 && type.name === "System.Void" && this.variableOut;
        const escape = variable ? "result" : "no";
        let names: string[] = [];
        if (item.link.instance) {
            if (variable) {
                names.push("this");
            }
            item.facts.push(new Fact("receiver", 0, "escapes", escape, ""));
        }
        for (let i: uint32 = 0; i < this.labels.len(); i += 1) {
            if (this.labels[i].isEmpty()) {
                continue;
            }
            const carries = variable || (providers !== null && providers.contains(i));
            if (carries) {
                names.push(this.labels[i]);
            }
            item.facts.push(new Fact("input", i, "escapes", carries ? "result" : "no", ""));
        }
        if (providers !== null) {
            return "origins<" + text + ", " + (names.len() === 0 ? "never" : names.join(" | ")) + ">";
        }
        return variable && names.len() > 1 ? "origins<" + text + ", " + names.join(" | ") + ">" : text;
    }
}

function propertyName(item: mut<Item>, source: Assembly, method: uint32, name: string): void {
    if ((source.doc.get(6, method, 2) & 2048) !== 0 && (name.startsWith("get_") || name.startsWith("set_"))) {
        item.link.access = name.startsWith("get_") ? "read" : "write";
        const prefixOfMember = name.startsWith("get_") ? "get_" : "set_";
        const segments = name.split(prefixOfMember);
        item.name = segments[1];
        for (let k: uint32 = 2; k < segments.len(); k += 1) {
            item.name += prefixOfMember + segments[k];
        }
        const read = name.startsWith("get_");
        if (
            item.name === "Item" &&
            item.link.instance &&
            item.link.conversions.len() > (read ? uint32(0) : uint32(1))
        ) {
            item.name = read ? "get" : "set";
            item.link.access = read ? "index:get" : "index:set";
        }
    }
}

export function requireStaticUse(source: Assembly, method: uint32, name: string): void {
    if ((source.doc.get(6, method, 2) & 2048) !== 0 && name.startsWith("op_")) {
        throw new Error("CLR operator " + name + " cannot be called as a C# method");
    }

    for (const attr of ["RequiresDynamicCodeAttribute", "RequiresUnreferencedCodeAttribute"]) {
        if (source.attrs.has(method * 32, "System.Diagnostics.CodeAnalysis." + attr)) {
            throw new Error(attr);
        }
    }
}

// A capability's payload is the checked closed type, not an object whose
// nullability can be changed by nullable metadata on a type parameter.
function resultForm(scope: Scope, type: Type, flags: mut<Nulls>): Form {
    if (scope.source.raw && type.name === "*") {
        return pointerForm(type);
    }
    if (
        !scope.source.project ||
        type.reference ||
        (type.definition & 3) !== 0 ||
        !providerOwner(scope.source.doc, type.definition >> 2)
    ) {
        return annotated(type, true, flags, true, scope.names);
    }
    // A struct cannot be null. The compiler records a flag for it only when it has type arguments.
    const present = (type.value && type.args.len() === 0) || flags.next() === 1 || type.value;
    if (!present) {
        throw new Error("A provider owner must have a non-null return guarantee");
    }
    let args: string[] = [];
    for (const arg of type.args) {
        if (!arg.parameter()) {
            throw new Error("Expected a provider payload parameter");
        }
        args.push(arg.name);
    }
    const suffix = args.len() === 0 ? "" : "<" + args.join(", ") + ">";
    return new Form(scope.names.local(type.name) + suffix, "owner", false);
}

// A struct owner that a method takes by value moves into the method.
function structOwned(source: Assembly, type: Type): boolean {
    return (
        source.project &&
        type.value &&
        !type.reference &&
        (type.definition & 3) === 0 &&
        providerOwner(source.doc, type.definition >> 2)
    );
}

function outOnly(type: Type, flags: uint32): boolean {
    return type.reference && (flags & 3) === 2;
}

// The result of a void method with a single out parameter is that parameter.
function returnsVariable(doc: Document, method: uint32, sig: Signature): boolean {
    if (sig.result.parameter()) {
        return true;
    }
    if (sig.result.name !== "System.Void") {
        return false;
    }
    let found = false;
    for (let i: uint32 = 0; i < sig.inputs.len(); i += 1) {
        if (!sig.inputs[i].reference) {
            continue;
        }
        const row = parameter(doc, method, i + 1);
        if (row !== 0 && outOnly(sig.inputs[i], doc.get(8, row, 0))) {
            if (found || !sig.inputs[i].parameter()) {
                return false;
            }
            found = true;
        }
    }
    return found;
}

export function methodItem(
    scope: Scope,
    owner: string,
    method: uint32,
    sig: Signature,
    params: owned<Parameters>,
): Item {
    const source: borrow<Assembly> = scope.source;
    const name = source.doc.text(6, method, 3);
    let item = new Item(new Link(source.id, owner, name, method));
    item.owner = source.id + "::" + owner;
    item.link.instance = (sig.convention & 32) !== 0 && name !== ".ctor";
    const defaults = params.omitted;
    item.link.defaults = defaults;
    item.rank = defaults === 0 ? 0 : 2;
    const generic = genericParameters(source, method, sig.generic);
    const variableResult = returnsVariable(source.doc, method, sig);
    for (let i: uint32 = 0; i < sig.inputs.len() - defaults; i += 1) {
        params.add(item, scope, sig.inputs[i], i, variableResult);
    }
    const row = parameter(source.doc, method, 0);
    if (callback(sig.result)) {
        throw new Error("Unknown callback result lifetime");
    }
    references(item.link, sig.result, scope.names);
    let flags = annotations(source, method, row);
    const result = resultForm(scope, sig.result, flags);
    if (result.conversion === "owner" || generic.contains(" extends Plain")) {
        for (let i: uint32 = 0; i < sig.generic; i += 1) {
            item.facts.push(new Fact("type", i, "takes", "any", ""));
        }
    }
    item.link.signature = sig.native();
    item.id += `:${item.link.signature}:${defaults}`;
    if (params.vectorInput && params.spread === null) {
        if (params.lists) {
            item.id += ":owned-vectors";
        } else {
            item.vectors = true;
        }
    }
    params.expand(item, sig, scope.names);
    item.link.result = result.conversion;
    if (generic === "<M0 extends Plain>" && sig.inputs.len() === 0 && result.conversion === "direct") {
        item.link.result = "LayoutQuery";
    }
    item.link.waits = result.conversion.startsWith("await(");
    if (params.outputs.len() > 0) {
        item.rank += 1;
    }
    let text = outputText(result.text, params.outputs);
    const cursor =
        source.framework &&
        (sig.result.name === "System.Collections.IEnumerator" ||
            sig.result.name === "System.Collections.IDictionaryEnumerator");
    if (
        name === "GetEnumerator" &&
        !cursor &&
        sig.inputs.len() === 0 &&
        sig.result.definition !== 0 &&
        (sig.result.definition & 3) === 0
    ) {
        text = iteration(source, sig.result.definition >> 2, scope.names);
        item.link.result = "sequence:MoveNext:Current:Dispose";
    }
    item.returns = text;
    item.arity = sig.generic;
    let providers: Set<uint32> | null = null;
    // A copied scalar or a closed CLR handle has no Tsonic loan position.
    // The factory takes no reference to the caller's slot.
    if (
        result.conversion === "owner" &&
        sig.result.args.len() !== 0 &&
        !item.link.instance &&
        name !== ".ctor" &&
        params.outputs.len() === 0 &&
        params.spread === null &&
        defaults === 0 &&
        item.link.conversions.len() === sig.inputs.len()
    ) {
        let known = true;
        let owners = new Set<uint32>();
        for (let i: uint32 = 0; i < sig.inputs.len(); i += 1) {
            const input: borrow<Type> = sig.inputs[i];
            const form = scalar(input.name);
            const plain = !form.isEmpty() && form !== "string" && form !== "void";
            const handle =
                item.link.conversions[i] === "handle" && !input.value && !callback(input) && input.definition !== 0;
            if (input.reference || input.parameter() || input.args.len() !== 0 || (!plain && !handle)) {
                known = false;
                break;
            }
            if (handle && (input.definition & 3) === 0 && providerOwner(source.doc, input.definition >> 2)) {
                owners.insert(i);
            }
        }
        if (known) {
            providers = move(owners);
        }
    }
    text = params.result(item, sig.result, text, providers);
    const prefix = item.link.instance ? "" : "static ";
    propertyName(item, source, method, name);
    const receiver = receiverOf(item, scope, params.text.len() === 0);
    const args = generic + "(" + receiver + params.text.join(", ") + ")";
    for (const form of params.forms) {
        item.forms.push(form);
    }
    item.key = prefix + item.name + generic + "(" + params.forms.join(",") + ")";
    item.text = name === ".ctor" ? "constructor" + args + ";" : prefix + item.name + args + ": " + text + ";";
    if (source.attrs.has(method * 32, "System.Diagnostics.CodeAnalysis.DoesNotReturnAttribute")) {
        item.whole("ends", "no");
        item.returns = "never";
        item.text = prefix + item.name + args + ": never;";
    }
    operation(item, source, sig.result, sig.inputs);
    return move(item);
}

function changesReceiver(source: Assembly, declaring: uint32, method: uint32): boolean {
    return (
        valueType(source.doc, declaring) &&
        !source.attrs.has(declaring * 32 + 3, "System.Runtime.CompilerServices.IsReadOnlyAttribute") &&
        !source.attrs.has(method * 32, "System.Runtime.CompilerServices.IsReadOnlyAttribute")
    );
}

// A method of a disposable struct that is not readonly.
export function changesOwner(source: Assembly, method: uint32): boolean {
    const declaring = source.members.parents.get(method) ?? 0;
    return disposes(source, declaring) && changesReceiver(source, declaring, method);
}

function receiverOf(item: mut<Item>, scope: Scope, empty: boolean): string {
    const source: borrow<Assembly> = scope.source;
    const method = item.link.method;
    const owner = item.link.owner;
    const declaring = source.members.parents.get(method) ?? 0;
    let receiver = "";
    if (item.link.instance && changesReceiver(source, declaring, method)) {
        let types: string[] = [];
        const parts = owner.split("\u0060");
        const count: uint32 = parts.len() > 1 ? (parseUint32(parts[1]) ?? 0) : 0;
        if (count > 256) {
            throw new Error("Invalid receiver arity");
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            types.push(`T${i}`);
        }
        const suffix = count === 0 ? "" : "<" + types.join(", ") + ">";
        receiver = "this: mut<" + scope.names.local(owner) + suffix + ">" + (empty ? "" : ", ");
        item.link.exclusive = true;
        item.facts.push(new Fact("receiver", 0, "writes", "replace", "replace"));
    }
    return receiver;
}

export function genericParameters(source: Assembly, method: uint32, count: uint32): string {
    const doc: borrow<Document> = source.doc;
    if (count === 0) {
        return "";
    }
    let names: string[] = [];
    for (let row: uint32 = 1; row <= doc.count(42); row += 1) {
        if (doc.get(42, row, 2) !== method * 2 + 1) {
            continue;
        }
        const flags = doc.get(42, row, 1);
        const plain =
            source.project &&
            flags === 24 &&
            source.attrs.has(row * 32 + 19, "System.Runtime.CompilerServices.IsUnmanagedAttribute");
        if (flags !== 0 && !plain) {
            throw new Error("Special generic constraint");
        }
        let constraints: uint32 = 0;
        for (let i: uint32 = 1; i <= doc.count(44); i += 1) {
            if (doc.get(44, i, 0) === row) {
                constraints += 1;
            }
        }
        const expected: uint32 = plain ? 1 : 0;
        if (constraints !== expected) {
            throw new Error("Generic constraint requires a closed proof");
        }
        names.push(`M${doc.get(42, row, 0)}` + (plain ? " extends Plain" : ""));
    }
    if (names.len() !== count) {
        throw new Error("Invalid generic arity");
    }
    return "<" + names.join(", ") + ">";
}

export function variadic(source: Assembly, method: uint32, sig: Signature): boolean {
    const n = sig.inputs.len();
    if (n === 0 || sig.inputs[n - 1].name !== "Array") {
        return false;
    }
    const row = parameter(source.doc, method, n);
    return row !== 0 && source.attrs.has(row * 32 + 4, "System.ParamArrayAttribute");
}

function references(link: mut<Link>, type: Type, names: Spellings): void {
    // The CLR can encode a named handle without a TypeDefOrRef token
    // (ELEMENT_TYPE_OBJECT). The projection determines which heads we need.
    if (type.parameter() || type.name === "*") {
        return;
    }
    for (const arg of type.args) {
        references(link, arg, names);
    }
    const name = type.name;
    if (name === "Array") {
        link.references.push("Array");
        return;
    }
    if (!scalar(name).isEmpty() || name.startsWith("System.ValueTuple\u0060")) {
        return;
    }
    const form = project(type, false, 1, names);
    if (form.conversion === "value" || form.conversion === "handle") {
        link.references.push(name);
    }
}

export function fieldItem(scope: Scope, owner: string, row: uint32): Item {
    const source: borrow<Assembly> = scope.source;
    const doc: borrow<Document> = source.doc;
    const flags = doc.get(4, row, 0);
    const name = doc.text(4, row, 1);
    const type = fieldType(doc, row);
    let item = new Item(new Link(source.id, owner, name, 0));
    item.owner = source.id + "::" + owner;
    item.link.field = row;
    item.link.access = "field";
    item.link.instance = (flags & 16) === 0;
    item.link.signature = "field:" + type.native();
    item.id += ":" + item.link.signature;
    const parent = source.members.names.get(owner) ?? 0;
    let flagsOfType = new Nulls(source.attrs.context(doc, parent * 32 + 3));
    flagsOfType.read(doc, source.attrs.index(row * 32 + 1, "System.Runtime.CompilerServices.NullableAttribute"));
    const form = annotated(type, true, flagsOfType, true, scope.names);
    item.link.result = form.conversion;
    references(item.link, type, scope.names);
    item.key = (item.link.instance ? "" : "static ") + name + "()";
    const params = new Parameters(0, null);
    const result = params.result(item, type, form.text, null);
    item.text = item.key + ": " + result + ";";
    operation(item, source, type, []);
    return move(item);
}

function outputText(text: string, outputs: mut<string[]>): string {
    if (outputs.len() === 0) {
        return text;
    }
    if (outputs.len() === 1 && text === "void") {
        return outputs[0].split(": ")[1];
    }
    if (text !== "void") {
        outputs.push("returned: " + text);
    }
    return "{ " + outputs.join("; ") + " }";
}
