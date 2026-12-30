import type { ImplicitlyCopyable } from "@platform/core";
import { Name, constructed, close, containing, clrName, clrField } from "./signature.js";
import { rawAdapter, rawCall } from "./raw.js";
import { providerCall, providerAdapter } from "./bounded.js";
import type { Field } from "@core/storage/layout";
import { fieldAt, fieldRun, opaqueValue } from "../layout/class.js";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { type TypeId, ownedPassing } from "@types/rows/type-rows";
import { kindList, kindArray, kindTask } from "@types/domains/domains";
import type { Layout } from "../layout/layout.js";
import { Adapter, OutputSlot, Transport } from "../tree/binding.js";
import { type Supplier } from "./names.js";
import { displayScalar, errorInput, metadata, scalarLoan, transport } from "./arguments.js";

export class Mismatch implements ImplicitlyCopyable {
    readonly matched: uint32;
    readonly reason: string;
    constructor(matched: uint32, reason: string) {
        this.matched = matched;
        this.reason = reason;
    }
}

// The selected reader row may omit a suffix of optional parameters.
// Leave that suffix off the C# call so the SDK applies its actual defaults.
function visible(signature: string, omitted: uint32): string {
    if (omitted === 0) {
        return signature;
    }
    const open = signature.find("(");
    const close = signature.find(")");
    if (open === null || close === null) {
        return "";
    }
    const inputs = splitTypes(signature.slice(open.next() ?? close, close));
    if (omitted > inputs.len()) {
        return "";
    }
    return (
        signature.slice(signature.start(), open) +
        "(" +
        inputs.slice(0, inputs.len() - omitted).join(",") +
        signature.slice(close)
    );
}

// Commas within a nested generic type do not separate arguments.
function splitTypes(text: string): string[] {
    let inputs: string[] = [];
    let depth: uint32 = 0;
    let item = "";
    for (const character of text) {
        const code = character.code;
        if (code === 60) {
            depth += 1;
        }
        if (code === 62) {
            depth -= 1;
        }
        if (code === 44 && depth === 0) {
            inputs.push(item);
            item = "";
        } else {
            item += fromCode(code) ?? "";
        }
    }
    inputs.push(item);
    return move(inputs);
}

function nativeName(token: string): Name | null {
    const begin = token.find("<");
    if (begin === null) {
        return constructed(token, []);
    }
    const end = token.findLast(">");
    if (end === null || !token.endsWith(">")) {
        return null;
    }
    const path = token.slice(token.start(), begin);
    let args: Name[] = [];
    for (const part of splitTypes(token.slice(begin.next() ?? end, end))) {
        const arg = nativeName(part);
        if (arg === null) {
            return null;
        }
        args.push(arg);
    }
    if (path === "Array" && args.len() === 1) {
        return new Name(token, args[0].spelling + "[]");
    }
    return constructed(path, args);
}

// Even the zero-argument form needs the selected array type for overload resolution.
function pack(signature: string, count: uint32, types: mut<string[]>, adapter: mut<Adapter>): boolean {
    const begin = signature.find("(");
    const end = signature.find(")");
    if (begin === null || end === null || count > types.len()) {
        return false;
    }
    const inputs = splitTypes(signature.slice(begin.next() ?? end, end));
    const array = inputs[inputs.len() - 1];
    if (!array.startsWith("Array<") || !array.endsWith(">")) {
        return false;
    }
    const start = array.find("<");
    const stop = array.findLast(">");
    if (start === null || stop === null) {
        return false;
    }
    const element = nativeName(array.slice(start.next() ?? stop, stop));
    if (element === null) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const actual = types.pop();
        if (actual === null || actual !== element.signature) {
            return false;
        }
    }
    types.push(array);
    adapter.packType = element.spelling;
    adapter.packCount = count;
    return true;
}

function output(
    program: Program,
    layout: mut<Layout>,
    result: TypeId,
    name: string,
    position: uint32,
): OutputSlot | null {
    const fields = fieldRun(program, result);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const member: Field = fieldAt(program, result, i);
        if (member.name !== name) {
            continue;
        }
        const value = clrField(program, layout, member.type, ownedPassing);
        if (
            value === null ||
            value.type.block ||
            value.type.runner !== "" ||
            value.scalar.keyword === "global::Tsonic.Runtime.Foreign"
        ) {
            return null;
        }
        return new OutputSlot(value, position, i, name === "returned");
    }
    return null;
}

function tuple(program: Program, layout: mut<Layout>, type: TypeId, link: Supplier, adapter: mut<Adapter>): boolean {
    const count = fieldRun(program, type).count;
    if (count === 0 || count > link.tuple.len()) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const member = output(program, layout, type, link.tuple[i], i + 1);
        if (member === null) {
            return false;
        }
        adapter.outputs.push(new OutputSlot(member.transport, i + 1, member.member, true));
    }
    return true;
}

function outputs(
    program: Program,
    layout: mut<Layout>,
    result: TypeId,
    link: Supplier,
    adapter: mut<Adapter>,
): boolean {
    const signature = link.signature;
    if (signature === null || link.positions.len() !== link.outputs.len()) {
        return false;
    }
    const returned = !signature.endsWith("):System.Void");
    const shift: uint32 = link.instance ? 1 : 0;
    if (!returned && link.outputs.len() === 1) {
        adapter.outputs.push(new OutputSlot(adapter.result, link.positions[0] + shift, null, false));
        return true;
    }
    if (program.recordLayout(result) === null) {
        return false;
    }
    for (let i: uint32 = 0; i < link.outputs.len(); i += 1) {
        const slot = output(program, layout, result, link.outputs[i], link.positions[i] + shift);
        if (slot === null) {
            return false;
        }
        adapter.outputs.push(slot);
    }
    if (returned) {
        const slot = output(program, layout, result, "returned", 0);
        if (slot === null) {
            return false;
        }
        adapter.outputs.push(slot);
    }
    return adapter.outputs.len() === fieldRun(program, result).count;
}

function outputType(link: Supplier, adapter: Adapter, types: mut<string[]>): string {
    if (link.tuple.len() > 0) {
        let fields: string[] = [];
        for (const member of adapter.outputs) {
            fields.push(member.transport.native);
        }
        return "System.ValueTuple\u0060" + `${fields.len()}<${fields.join(",")}>`;
    }
    if (adapter.outputs.len() === 0) {
        return adapter.result.native;
    }
    const shift: uint32 = link.instance ? 1 : 0;
    for (const slot of adapter.outputs) {
        if (slot.returned) {
            return slot.transport.native;
        }
        types.insert(slot.position - shift, "&" + slot.transport.native);
    }
    return "System.Void";
}

function display(token: string): string {
    const open = token.find("<");
    const end = token.findLast(">");
    if (open === null || end === null || !token.endsWith(">")) {
        return displayScalar(token.replaceAll("+", "."));
    }
    const name = token.slice(token.start(), open).split("\u0060")[0].replaceAll("+", ".");
    let items: string[] = [];
    for (const part of splitTypes(token.slice(open.next() ?? end, end))) {
        items.push(display(part));
    }
    return name === "Array" ? items[0] + "[]" : name + "<" + items.join(", ") + ">";
}

function difference(closed: string, inputs: string[], output: string): Mismatch {
    const parts = closed.split("):");
    if (parts.len() !== 2 || !parts[0].contains("(")) {
        return new Mismatch(0, "invalid CLR method signature");
    }
    const args = parts[0].split("(")[1];
    const found: string[] = args.isEmpty() ? [] : splitTypes(args);
    for (let i: uint32 = 0; i < inputs.len() && i < found.len(); i += 1) {
        if (inputs[i] !== found[i]) {
            return new Mismatch(i, `input ${i + 1} expected ${display(inputs[i])}, found ${display(found[i])}`);
        }
    }
    if (inputs.len() !== found.len()) {
        return new Mismatch(0, `expected ${inputs.len()} inputs, found ${found.len()}`);
    }
    if (parts[1] !== output) {
        return new Mismatch(inputs.len(), `result expected ${display(output)}, found ${display(parts[1])}`);
    }
    return new Mismatch(0, "expected matching generic arity and calling convention");
}

function matches(
    link: Supplier,
    args: Name[],
    owners: Name[],
    types: mut<string[]>,
    adapter: mut<Adapter>,
): boolean | Mismatch {
    const signature = link.signature;
    if (signature === null) {
        return false;
    }
    const result = adapter.result;
    if (link.access.startsWith("array:")) {
        return link.instance && result.type.runner === "";
    }
    if (link.access === "field") {
        return close(signature, args, owners) === "field:" + result.native;
    }
    const ctor = link.access === "constructor";
    const convention: int32 = (link.instance || ctor ? 32 : 0) + (args.len() === 0 ? 0 : 16);
    const closed = close(visible(signature, link.omitted), args, owners);
    if (!link.expansion.isEmpty() && link.expansion !== "list") {
        const count = parseUint32(link.expansion);
        if (count === null || !pack(closed, count, types, adapter)) {
            return false;
        }
    }
    const expected = outputType(link, adapter, types);
    const prefix = `${convention}/${args.len()}(${types.join(",")}):`;
    if (closed === prefix + (ctor ? "System.Void" : expected)) {
        return true;
    }
    if (
        !link.resultForm.isEmpty() &&
        (result.scalar.scalar || result.scalar.keyword === "global::Tsonic.Runtime.Text") &&
        closed === prefix + "readonly&" + expected
    ) {
        return true;
    }
    if (
        !result.type.runner.isEmpty() &&
        result.native.startsWith("System.Threading.Tasks.Task") &&
        closed === prefix + "System.Threading.Tasks.ValueTask" + result.native.split("System.Threading.Tasks.Task")[1]
    ) {
        return true;
    }
    return difference(closed, types, ctor ? "System.Void" : expected);
}

// Only a closed scalar lane can reverse the shared source spelling.
// Preserve the real type in the signature check as well as in the call.
function scalarForm(value: mut<Transport>, form: string): boolean {
    if (form !== "System.IntPtr" && form !== "System.UIntPtr" && form !== "System.Char") {
        return true;
    }
    const projected =
        form === "System.Char" ? "System.UInt16" : form === "System.IntPtr" ? "System.Int64" : "System.UInt64";
    if (value.native !== projected || value.mode === "ref " || !value.conversion.isEmpty()) {
        return false;
    }
    value.native = form;
    value.spelling = form === "System.Char" ? "char" : form === "System.IntPtr" ? "nint" : "nuint";
    value.conversion = "ClrScalar";
    return true;
}

function inputsOf(
    program: Program,
    layout: mut<Layout>,
    row: External,
    link: Supplier,
    adapter: mut<Adapter>,
): boolean {
    const sig = row.signature;
    for (let i: uint32 = 0; i < sig.inputs.count; i += 1) {
        const input = program.input(program.at(sig.inputs, i));
        let value =
            errorInput(program, layout, input.type, input.content) ??
            clrField(program, layout, input.type, input.content);
        if (value === null || value.scalar.keyword === "global::Tsonic.Runtime.Foreign") {
            return false;
        }
        const vector = input.content.owned() && value.conversion === "Arrays" && value.type.block;
        if (vector || (link.expansion === "list" && i + 1 === sig.inputs.count)) {
            if (!program.types.kind(input.type).same(kindList)) {
                return false;
            }
            const part = clrName(program, layout, program.types.argument(input.type, 0));
            if (part === null) {
                return false;
            }
            value.native = "Array<" + part.signature + ">";
            value.spelling = part.spelling;
        } else if (value.type.block) {
            return false;
        }
        if (value.mode === "ref " && value.scalar.keyword === "global::Tsonic.Runtime.Managed" && !link.exclusive) {
            // A method of a CLR class changes its object. Only a struct needs its own location.
            if (!link.instance || i !== 0) {
                return false;
            }
            value.mode = "in ";
        }
        if (
            link.instance &&
            i === 0 &&
            value.scalar.keyword !== "global::Tsonic.Runtime.Managed" &&
            !opaqueValue(program, input.type)
        ) {
            return false;
        }
        if (i < link.forms.len()) {
            const form = link.forms[i];
            value.byReference = form.startsWith("in:");
            if (!scalarForm(value, value.byReference ? form.split(":")[1] : form)) {
                return false;
            }
        }
        adapter.inputs.push(value);
    }
    return true;
}

// Stored parameters keep their closed physical representation, including
// function bindings and non-CLR records. Match all positions together so
// equal arguments at different generic indices remain interchangeable.
function storageName(program: Program, type: TypeId, owner: TypeId, home: Name, args: Name[]): string | null {
    if (type.same(owner)) {
        return home.signature;
    }
    for (let i: uint32 = 0; i < args.len(); i += 1) {
        if (type.same(program.types.argument(owner, i))) {
            return args[i].signature;
        }
    }
    const scalar = transport(program, type);
    if (scalar === null) {
        return null;
    }
    return metadata(scalar);
}

function tupleType(adapter: Adapter, field: Transport): string {
    const index = field.product;
    if (index === null) {
        return field.native;
    }
    let parts: string[] = [];
    for (const child of adapter.products[index]) {
        parts.push(tupleType(adapter, child));
    }
    return `System.ValueTuple\u0060${parts.len()}<${parts.join(",")}>`;
}

function productInput(adapter: Adapter, value: Transport, actual: string): string {
    if (value.conversion === "TextInput") {
        return actual === "System.ReadOnlySpan\u00601<System.Char>" ? actual : "System.String";
    }
    if (value.conversion === "ByteInput") {
        return actual === "System.ReadOnlySpan\u00601<System.Byte>" ? actual : "Array<System.Byte>";
    }
    if (value.callback !== null && value.conversion === "Method") {
        const open = actual.find("<");
        const end = actual.findLast(">");
        if (open !== null && end !== null && actual.endsWith(">")) {
            const stem = actual.slice(actual.start(), open).split("\u0060");
            let args: string[] = [];
            for (const arg of splitTypes(actual.slice(open.next() ?? end, end))) {
                args.push(display(arg));
            }
            if (
                stem.len() === 2 &&
                stem[1] === `${args.len()}` &&
                value.native === "global::" + stem[0] + "<" + args.join(", ") + ">"
            ) {
                return actual;
            }
        }
        return value.native.replaceAll("global::", "");
    }
    return tupleType(adapter, value);
}

export function productMatch(link: Supplier, adapter: Adapter): Mismatch | null {
    const signature = link.signature;
    if (signature === null) {
        return new Mismatch(0, "missing CLR signature");
    }
    const ctor = link.access === "constructor";
    const convention = link.instance || ctor ? "32/0(" : "0/0(";
    const parts = signature.split("):");
    if (parts.len() !== 2 || !parts[0].startsWith(convention)) {
        return new Mismatch(0, "expected matching calling convention");
    }
    const text = parts[0].split("(")[1];
    const actuals: string[] = text.isEmpty() ? [] : splitTypes(text);
    let inputs: string[] = [];
    for (let i: uint32 = link.instance ? 1 : 0; i < adapter.inputs.len(); i += 1) {
        const actual = inputs.len() < actuals.len() ? actuals[inputs.len()] : "";
        inputs.push(productInput(adapter, adapter.inputs[i], actual));
    }
    let expected = ctor ? "System.Void" : adapter.result.native;
    if (!ctor && adapter.result.native === "tuple") {
        let items: string[] = [];
        for (const output of adapter.outputs) {
            items.push(tupleType(adapter, output.transport));
        }
        expected = `System.ValueTuple\u0060${items.len()}<${items.join(",")}>`;
    }
    if (signature !== convention + inputs.join(",") + "):" + expected) {
        return difference(signature, inputs, expected);
    }
    return null;
}

export function storageMatches(
    program: Program,
    layout: mut<Layout>,
    row: External,
    owner: TypeId,
    link: Supplier,
): boolean {
    const sig = row.signature;
    const signature = link.signature;
    const ctor = link.access === "constructor";
    const declaration = program.classLayout(owner);
    if (
        signature === null ||
        row.application.actuals.count !== 0 ||
        sig.receiver !== link.instance ||
        ctor !== row.constructs() ||
        declaration === null
    ) {
        return false;
    }
    const key = declaration.form.external;
    const target = key === null ? null : layout.shapes.declarations.get(key);
    if (target === null || target !== link.owner) {
        return false;
    }
    let args: Name[] = [];
    for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
        const id = program.types.argument(owner, i);
        const item = layout.select(program, id);
        if (item === null) {
            return false;
        }
        args.push(new Name(item.keyword, item.keyword));
    }
    const home = constructed(link.owner, args);
    if (home === null) {
        return false;
    }
    let inputs: string[] = [];
    for (let i: uint32 = sig.receiver ? 1 : 0; i < sig.inputs.count; i += 1) {
        const input = program.input(program.at(sig.inputs, i));
        const type = storageName(program, input.type, owner, home, args);
        if (type === null || input.content.mutable()) {
            return false;
        }
        inputs.push(type);
    }
    const output = ctor ? "System.Void" : storageName(program, sig.result, owner, home, args);
    if (output === null || (ctor && !sig.result.same(owner))) {
        return false;
    }
    const ref = sig.content.owned() ? "" : "&";
    const convention = ctor || sig.receiver ? "32" : "0";
    return close(signature, [], args) === `${convention}/0(${inputs.join(",")}):${ref}${output}`;
}

// Metadata encodes vectors structurally, independently of the C# spelling.
function closeResult(program: Program, layout: Layout, id: TypeId, result: mut<Transport>): boolean {
    const task = program.types.kind(id).same(kindTask);
    const value = task ? program.types.argument(id, 0) : id;
    const kind = program.types.kind(value);
    const vector = kind.same(kindList) || kind.same(kindArray);
    if (!vector && !task) {
        return true;
    }
    const item = vector ? program.types.argument(value, 0) : value;
    const name = clrName(program, layout, item);
    if (name === null) {
        return !vector;
    }
    const part = vector ? "Array<" + name.signature + ">" : name.signature;
    if (part !== "System.Void") {
        result.native = task ? "System.Threading.Tasks.Task\u00601<" + part + ">" : part;
    }
    if (vector) {
        result.spelling = name.spelling;
    }
    return true;
}

export function assemblyAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | Mismatch | null {
    const sig = row.signature;
    if (sig.receiver !== link.instance) {
        return null;
    }
    if (rawCall(link)) {
        return rawAdapter(program, layout, row, id, link);
    }
    if (providerCall(program, row, link)) {
        return providerAdapter(program, layout, row, id, link);
    }
    if (!sig.content.owned() && !scalarLoan(program, row)) {
        return null;
    }
    const actuals = row.application.actuals;
    let args: Name[] = [];
    let names: string[] = [];
    if (link.fixed.len() !== 0 && actuals.count !== 0) {
        return null;
    }
    for (let i: uint32 = 0; i < actuals.count + link.fixed.len(); i += 1) {
        const name = clrName(program, layout, link.fixed.len() === 0 ? program.at(actuals, i) : link.fixed[i]);
        if (name === null) {
            return null;
        }
        names.push(name.spelling);
        args.push(name);
    }
    let result = clrField(program, layout, sig.result, sig.content);
    if ((link.outputs.len() !== 0 || link.tuple.len() > 0) && program.recordLayout(sig.result) !== null) {
        const product = layout.select(program, sig.result);
        if (product === null) {
            return null;
        }
        result = new Transport(product, product, 0, product.keyword);
    }
    if (
        result === null ||
        (result.extent !== null && result.taskPart === null) ||
        !closeResult(program, layout, sig.result, result)
    ) {
        return null;
    }
    if (link.outputs.len() === 0 && !scalarForm(result, link.resultForm)) {
        return null;
    }
    const owners = containing(program, layout, row.application.owner);
    if (owners === null) {
        return null;
    }
    const owner = constructed(link.owner, owners);
    if (owner === null && !link.instance) {
        return null;
    }
    const method = names.len() === 0 ? link.name : `${link.name}<${names.join(", ")}>`;
    let name = method;
    if (owner !== null && !link.instance) {
        name =
            link.access === "enum"
                ? owner.spelling
                : link.access === "constructor"
                  ? "new " + owner.spelling
                  : owner.spelling + "." + method;
    }
    let adapter = new Adapter(id, name, result, row.rules.effects.mayFail, row.rules.effects.executionMayFail);
    adapter.exclusive = link.exclusive;
    adapter.access = link.access === "constructor" ? "method" : link.instance ? "instance:" + link.access : link.access;
    let types: string[] = [];
    if (!inputsOf(program, layout, row, link, adapter)) {
        return null;
    }
    for (let i: uint32 = link.instance ? 1 : 0; i < adapter.inputs.len(); i += 1) {
        const value = adapter.inputs[i];
        types.push((value.byReference ? "&" : "") + value.native);
    }
    if (link.exclusive && (adapter.inputs.len() === 0 || adapter.inputs[0].mode !== "ref ")) {
        return null;
    }
    if (link.tuple.len() > 0 && !tuple(program, layout, sig.result, link, adapter)) {
        return null;
    }
    if (link.outputs.len() !== 0 && !outputs(program, layout, sig.result, link, adapter)) {
        return null;
    }
    const match = matches(link, args, owners, types, adapter);
    if (is<Mismatch>(match)) {
        return match;
    }
    if (!match) {
        return null;
    }
    return move(adapter);
}
