import ts from "typescript";
import { mark } from "./homes.mjs";
import { freeName, isName } from "./inputs.mjs";
import { given, returned } from "./origins.mjs";
import { plainSymbol } from "./program.mjs";

const K = ts.SyntaxKind;
const same = { kind: "same" };
const primitive = (text, kind, convert = same) => ({ text, kind, convert, copy: true });
const arrays = new Map([
    ["Uint8Array", "uint8"],
    ["Uint8ClampedArray", "uint8"],
    ["Int8Array", "int8"],
    ["Int16Array", "int16"],
    ["Uint16Array", "uint16"],
    ["Int32Array", "int32"],
    ["Uint32Array", "uint32"],
    ["BigInt64Array", "int64"],
    ["BigUint64Array", "uint64"],
    ["Float16Array", "float16"],
    ["Float32Array", "float32"],
    ["Float64Array", "float64"],
]);
export class Unsupported extends Error {}
export function reject(reason) {
    throw new Unsupported(reason);
}
export const inside = (at, name) => ({ ...at, name: at.name + "_" + name });
const held = form => form.held ?? form.text;
const group = (form, text) => (form.kind === "function" || text.includes(" | ") ? "(" + text + ")" : text);
const plain = form => ({ ...form, text: held(form), held: undefined });
const owned = form => ({ ...form, text: "owned<" + held(form) + ">", held: held(form) });
export const nothing = primitive("void", "void");

export function nullable(form, empty) {
    if (form.convert.kind === "nullable") {
        return form;
    }
    if (form.kind === "never" || form.kind === "void") {
        reject("a nullable result without a value");
    }
    // A union arm must have a size. Only a direct input may borrow a slice.
    const own = form.text.startsWith("owned<"),
        inner = held(form);
    const made = {
        ...form,
        text: group(form, inner) + " | null",
        held: form.held && group(form, held(form)) + " | null",
        convert: { kind: "nullable", empty, of: form.convert },
    };
    return own ? owned(made) : made;
}

function list(item, input, kind = "list") {
    if (["void", "never"].includes(item.kind)) {
        reject("a list without element values");
    }
    const value = held(item),
        heldList = group(item, value) + "[]";
    const text = !input ? heldList : item.calls ? "owned<" + heldList + ">" : "Slice<" + value + ">";
    const convert = kind === "list" ? { kind, of: item.convert } : { kind };
    return { text, held: heldList, calls: item.calls, places: item.places, kind, convert, copy: false };
}

const names = new Map([
    [K.ConditionalType, "conditional type"],
    [K.MappedType, "mapped type"],
    [K.IndexedAccessType, "indexed access"],
    [K.TypeOperator, "type operator"],
    [K.TypeQuery, "type query"],
    [K.TupleType, "tuple"],
    [K.IntersectionType, "intersection"],
    [K.LiteralType, "literal type"],
    [K.TemplateLiteralType, "template literal"],
]);

export function one(symbol) {
    const declarations = symbol?.declarations ?? [];
    if (declarations.length === 0) {
        reject("unresolved declaration");
    }
    if (declarations.length > 1) {
        reject("overloaded or merged declaration " + symbol.name);
    }
    return declarations[0];
}

export function memberName(node) {
    if (ts.isConstructorDeclaration(node)) {
        return "constructor";
    }
    if (node.name && ts.isComputedPropertyName(node.name)) {
        reject("computed member name");
    }
    if (!node.name || !ts.isIdentifier(node.name) || !isName(node.name.text)) {
        reject("non-identifier member or parameter");
    }
    return node.name.text;
}

function fieldsOnly(node) {
    return !ts.isClassDeclaration(node) && node.members.length > 0 && node.members.every(ts.isPropertySignature);
}

// Parameters reverse the direction of conversion at every callback boundary.
export class Forms {
    data = new Map();
    constructor(checker, homes) {
        this.checker = checker;
        this.homes = homes;
    }

    read(type, at, input) {
        if (!type) {
            reject("missing declared type");
        }
        switch (type.kind) {
            case K.ParenthesizedType:
                return this.read(type.type, at, input);
            case K.StringKeyword:
                return primitive("string", "text", input ? same : { kind: "text" });
            case K.NumberKeyword:
                return primitive("float64", "number");
            case K.BooleanKeyword:
                return primitive("boolean", "truth");
            case K.VoidKeyword:
                return nothing;
            case K.NeverKeyword:
                return primitive("never", "never");
            case K.ArrayType:
                return list(this.read(type.elementType, inside(at, "item"), input), input);
            case K.UnionType: {
                const parts = type.types.filter(
                    t => t.kind !== K.UndefinedKeyword && t.literal?.kind !== K.NullKeyword,
                );
                if (parts.length !== 1) {
                    reject("union without exactly one nonempty type");
                }
                const empty = type.types.some(t => t.literal?.kind === K.NullKeyword) ? "null" : "undefined";
                return nullable(this.read(parts[0], at, input), input ? empty : "both");
            }
            case K.TypeLiteral:
                return this.object(type, at, input);
            case K.TypeReference:
                return this.reference(type, at, input);
            case K.ThisType:
                if (!at.receiver) {
                    reject("this outside a class");
                }
                return primitive(mark(at.receiver), "object");
            case K.FunctionType:
                return this.callback(type, at, input);
            default:
                reject(names.get(type.kind) ?? type.getText());
        }
    }

    reference(type, at, input) {
        if (!ts.isIdentifier(type.typeName)) {
            reject("qualified type");
        }
        const name = type.typeName.text,
            symbol = this.checker.getSymbolAtLocation(type.typeName);
        if (!symbol?.declarations?.length && name === "Promise" && type.typeArguments?.length === 1) {
            const value = this.read(type.typeArguments[0], inside(at, "value"), input);
            const result = {
                text: "Task<" + held(value) + ">",
                kind: "promise",
                places: value.places,
                calls: value.calls,
                convert: { kind: input ? "promise" : "task", of: value.convert },
                copy: false,
            };
            return input ? owned(result) : result;
        }
        if (type.typeArguments) {
            reject("generic type " + name);
        }
        if (!symbol?.declarations?.length && arrays.has(name)) {
            const form = list(primitive(arrays.get(name), "number"), input, name === "Uint8Array" ? "bytes" : name);
            return { ...form, kind: name === "Uint8Array" ? "bytes" : "list" };
        }
        if (!symbol?.declarations?.length) {
            if (name === "Error") {
                return { text: "Error", kind: "error", convert: { kind: "error" }, copy: false };
            }
            reject("unresolved type " + name);
        }
        return this.object(one(plainSymbol(this.checker, symbol)), at, input);
    }

    object(node, at, input) {
        if (ts.isTypeAliasDeclaration(node)) {
            reject(names.get(node.type.kind) ?? "type alias " + node.name.text);
        }
        if (node.typeParameters) {
            reject("generic declaration " + node.name.text);
        }
        if (!ts.isClassDeclaration(node) && !ts.isInterfaceDeclaration(node) && !ts.isTypeLiteralNode(node)) {
            reject("unsupported type declaration");
        }
        if (ts.isInterfaceDeclaration(node) && node.heritageClauses) {
            reject("inherited interface fields");
        }
        if (node.heritageClauses?.some(c => c.types.some(t => t.typeArguments))) {
            reject("generic base");
        }
        for (const member of node.members) {
            if (ts.isIndexSignatureDeclaration(member)) {
                reject("index signature");
            }
            if (ts.isCallSignatureDeclaration(member) || ts.isConstructSignatureDeclaration(member)) {
                reject("call or construct signature");
            }
            if (!member.name || !ts.isPrivateIdentifier(member.name)) {
                memberName(member);
            }
        }
        const data = fieldsOnly(node),
            row = this.homes.type(node, data && !input, at);
        if (input && data) {
            return this.record(row);
        }
        row.handle = true;
        return primitive(mark(row), "object");
    }

    record(row) {
        if (this.data.get(row) === null) {
            reject("recursive record input");
        }
        if (!this.data.has(row)) {
            this.data.set(row, null);
            try {
                const fields = row.node.members.map(field => {
                    const name = memberName(field),
                        optional = Boolean(field.questionToken);
                    const item = plain(this.read(field.type, inside(row, name), true));
                    const form = optional ? nullable(item, "undefined") : item;
                    const convert = optional ? form.convert.of : form.convert;
                    return { name, optional, form, convert };
                });
                this.data.set(row, fields);
            } catch (error) {
                this.data.delete(row);
                throw error;
            }
        }
        const fields = this.data.get(row),
            calls = fields.some(field => field.form.calls);
        row.copy = fields.every(field => field.form.copy);
        const form = { text: mark(row), calls, kind: "object", convert: { kind: "data", id: row.key }, copy: row.copy };
        return calls ? owned(form) : form;
    }

    parameters(node, at, input) {
        if (node.typeParameters) {
            reject("generic function");
        }
        const taken = new Set();
        return node.parameters.map(item => {
            const name = freeName(memberName(item), other => taken.has(other));
            if (item.name.text === "this") {
                reject("explicit this parameter");
            }
            taken.add(name);
            const form = this.read(item.type, inside(at, name), input);
            if (["void", "never"].includes(form.kind)) {
                reject("input without a value");
            }
            const rest = Boolean(item.dotDotDotToken),
                optional = Boolean(item.questionToken);
            if (rest && form.convert.kind !== "list") {
                reject("rest parameter without an array");
            }
            return { ...form, name, optional, rest, nativeType: item.type.getText() };
        });
    }

    callback(node, at, input) {
        const params = this.parameters(node, at, !input);
        const result = this.read(node.type, inside(at, "result"), input);
        const args = params.map(item => {
            if (item.optional) {
                return nullable(item, input ? "both" : "undefined");
            }
            return item.calls || item.places ? owned(item) : plain(item);
        });
        if (!input && args.at(-1)?.rest) {
            reject("returned variadic function");
        }
        const { text: output, texts } = input
            ? { text: returned(args, plain(result)), texts: args.map(item => item.text) }
            : given(args, result);
        const text = "(" + args.map((item, i) => item.name + ": " + texts[i]).join(", ") + ") => " + output;
        const convert = {
            kind: "function",
            inputs: args.map(item => item.convert),
            rest: args.at(-1)?.rest === true,
            result: result.convert,
        };
        if (input) {
            return owned({ text, calls: true, kind: "function", copy: false, convert });
        }
        return {
            text,
            kind: "function",
            copy: true,
            convert,
            places: [...args.map(item => item.calls === true), ...(result.places ?? [])],
        };
    }
}
