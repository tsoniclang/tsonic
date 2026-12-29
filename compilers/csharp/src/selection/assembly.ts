import { rawAdapter, rawCall } from "./raw.js";
import { providerCall, providerAdapter } from "./bounded.js";
import type { ImplicitlyCopyable } from "@platform/core";
import { optionalPayload } from "@program/types/type-contents";
import type { Field, ClassLayout } from "@core/storage/layout";
import { clrHandle, fieldAt, fieldRun, opaqueValue } from "../layout/class.js";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { type TypeId, type PassingMode, ownedPassing } from "@types/rows/type-rows";
import { kindList } from "@types/domains/domains";
import type { Layout } from "../layout/layout.js";
import { managedType } from "../layout/shape.js";
import { armTag } from "../layout/union.js";
import { Adapter, OutputSlot, Transport } from "../tree/binding.js";
import { Type } from "../tree/type.js";
import { type Supplier } from "./names.js";
import { qualified } from "../layout/platform.js";
import { metadata, transport, outcome } from "./arguments.js";

class Name implements ImplicitlyCopyable {
    readonly signature: string;
    readonly spelling: string;
    constructor(signature: string, spelling: string) {
        this.signature = signature;
        this.spelling = spelling;
    }
}

function clrName(program: Program, layout: Layout, type: TypeId): Name | null {
    const scalar = transport(program, type);
    if (scalar !== null) {
        return new Name(metadata(scalar), scalar.keyword === "global::Tsonic.Runtime.Text" ? "string" : scalar.keyword);
    }
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    if (row === null || (!clrHandle(program, type) && !opaqueValue(program, type))) {
        return null;
    }
    const key = row.form.external;
    if (key === null) {
        return null;
    }
    const owner = layout.shapes.declarations.get(key);
    if (owner === null) {
        return null;
    }
    if (key === "net11.0::System.Array::ClrArray") {
        const part = clrName(program, layout, program.types.argument(type, 0));
        if (part === null) {
            return null;
        }
        return new Name(`Array<${part.signature}>`, part.spelling + "[]");
    }
    const args = containing(program, layout, type);
    return args === null ? null : constructed(owner, args);
}

function containing(program: Program, layout: Layout, owner: TypeId | null): Name[] | null {
    let args: Name[] = [];
    if (owner === null) {
        return move(args);
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
        const name = clrName(program, layout, program.types.argument(owner, i));
        if (name === null) {
            return null;
        }
        args.push(name);
    }
    return move(args);
}

function constructed(owner: string, args: Name[]): Name | null {
    const parts = owner.split("\u0060");
    const spelling = qualified(parts[0]);
    if (spelling === null) {
        return null;
    }
    if (parts.len() === 1) {
        return args.len() === 0 ? new Name(owner, "global::" + spelling) : null;
    }
    if (parts.len() !== 2 || parts[1] !== `${args.len()}`) {
        return null;
    }
    let native: string[] = [];
    let names: string[] = [];
    for (const arg of args) {
        native.push(arg.signature);
        names.push(arg.spelling);
    }
    return new Name(`${owner}<${native.join(",")}>`, `global::${spelling}<${names.join(", ")}>`);
}

function field(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    const part = optionalPayload(program, id) ?? id;
    if (opaqueValue(program, part)) {
        let result = outcome(program, layout, id, access);
        const native = clrName(program, layout, part);
        if (native !== null && result !== null) {
            result.native = part.same(id) ? native.signature : "System.Nullable\u00601<" + native.signature + ">";
            result.spelling = native.spelling;
        }
        return move(result);
    }
    if (!clrHandle(program, part)) {
        return outcome(program, layout, id, access);
    }
    if (access.mutable() && !part.same(id)) {
        return null;
    }
    const name = clrName(program, layout, part);
    const type = layout.select(program, id);
    if (type === null || name === null) {
        return null;
    }
    const optional = !part.same(id);
    const armIndex: uint32 = optional ? armTag(program, part) : 0;
    let result = new Transport(
        optional && access.read() ? new Type("global::Tsonic.Runtime.UnionLoan") : type,
        managedType(),
        armIndex,
        name.signature,
    );
    result.spelling = name.spelling;
    if (access.mutable()) {
        result.mode = "ref ";
    }
    if (access.read() && !optional) {
        result.mode = "in ";
    }
    return result;
}

// M0, M1, ... are method parameters only where a type token begins.
// Never substitute within a qualified name or the digits of another index.
function close(signature: string, args: Name[], owners: Name[]): string {
    let token = "";
    let result = "";
    for (const character of signature) {
        const code = character.code;
        const letter = fromCode(code) ?? "";
        if ("(<,>&):".contains(letter)) {
            result += substitute(token, args, owners) + letter;
            token = "";
        } else {
            token += letter;
        }
    }
    return result + substitute(token, args, owners);
}

function substitute(token: string, args: Name[], owners: Name[]): string {
    for (let i: uint32 = 0; i < owners.len(); i += 1) {
        if (token === `T${i}`) {
            return owners[i].signature;
        }
    }
    for (let i: uint32 = 0; i < args.len(); i += 1) {
        if (token === `M${i}`) {
            return args[i].signature;
        }
    }
    return token;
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
        const value = field(program, layout, member.type, ownedPassing);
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

function matches(link: Supplier, args: Name[], owners: Name[], types: mut<string[]>, adapter: mut<Adapter>): boolean {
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
    if (result.type.runner === "") {
        return false;
    }
    return (
        closed === prefix + "System.Threading.Tasks.ValueTask" + result.native.split("System.Threading.Tasks.Task")[1]
    );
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
        let value = field(program, layout, input.type, input.content);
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
        if (
            value.mode === "ref " &&
            value.scalar.keyword === "global::Tsonic.Runtime.Managed" &&
            !(link.exclusive && i === 0)
        ) {
            return false;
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

export function assemblyAdapter(
    program: Program,
    layout: mut<Layout>,
    row: External,
    id: uint32,
    link: Supplier,
): Adapter | null {
    const sig = row.signature;
    if (sig.receiver !== link.instance || !sig.content.owned()) {
        return null;
    }
    if (rawCall(link)) {
        return rawAdapter(program, layout, row, id, link);
    }
    if (providerCall(program, row, link)) {
        return providerAdapter(program, layout, row, id, link);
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
    let result = field(program, layout, sig.result, sig.content);
    if ((link.outputs.len() !== 0 || link.tuple.len() > 0) && program.recordLayout(sig.result) !== null) {
        const product = layout.select(program, sig.result);
        if (product === null) {
            return null;
        }
        result = new Transport(product, product, 0, product.keyword);
    }
    if (result === null || result.scalar.keyword === "global::Tsonic.Runtime.Foreign" || result.extent !== null) {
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
    if (!matches(link, args, owners, types, adapter)) {
        return null;
    }
    return move(adapter);
}
