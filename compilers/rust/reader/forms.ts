import { AddressChoice, addressable, addressForm, plainField, platformInteger } from "./addresses";
import { Json } from "./json";
import { Document } from "./document";
import { Homes } from "./homes";
import { Loans, freshToken, boxedAction } from "./lifetimes";
import { Bounds, defaults, family, traitOf } from "./bounds";
import {
    Form,
    direct,
    missing,
    argumentsOf,
    associated,
    nativePath,
    onType,
    projection,
    runtime,
    scalar,
    spelling,
} from "./signatures";

function converted(name: string, child: Form): string {
    return name + "(" + child.conversion + ")";
}

export function primitive(name: string, side: string): Form {
    const simple = scalar(name);
    if (!simple.isEmpty()) {
        return direct(simple, true);
    }
    if (name === "usize") {
        return new Form("uint64", "usize");
    }
    if (name === "isize") {
        return new Form("int64", "isize");
    }
    if (name === "char") {
        return direct("char", true);
    }
    if (side === "result" && name === "never") {
        return new Form("never", "never");
    }
    return missing("no " + side + " form for " + name);
}

export class Forms {
    readonly doc: borrow<Document, doc>;
    readonly homes: borrow<Homes, homes>;
    readonly bounds: Bounds;
    readonly loans: Loans;
    readonly owner: string;
    readonly scalarOwner: boolean;
    private readonly parent: uint32;
    readonly implicit: Set<string>;
    choice: AddressChoice;
    plainSelf: boolean;
    // A Copy implementation does not permit lending the receiver's storage.
    copiedSelf: boolean;

    constructor(doc: Document, homes: Homes, fn: uint32, owner: string, parent: uint32) {
        this.choice = new AddressChoice("");
        this.plainSelf = false;
        this.copiedSelf = false;
        this.implicit = defaults(doc, doc.json.get(parent, "generics"));
        this.doc = doc;
        this.homes = homes;
        this.owner = owner;
        this.scalarOwner = doc.json.key(parent) === "primitive";
        this.parent = parent;
        this.loans = new Loans(doc, doc.json.get(doc.json.get(fn, "sig"), "inputs"), parent);
        this.bounds = new Bounds(doc, homes, doc.json.get(fn, "generics"), fn === parent);
    }

    // A by-value Rust call may copy plain storage through a shared
    // input even when the source requires explicit ownership for it.
    argument(type: uint32): Form {
        const token = freshToken(this.doc, type);
        if (token !== 0) {
            const id = this.doc.item(this.doc.json.field(token, "id"));
            const name = this.homes.names.get(id);
            const path = this.homes.paths.get(id);
            if (name === null || path === null) {
                return missing("no public declaration for the group");
            }
            let body = new Form("(s: " + name + ") => void", "fresh");
            body.dependencies.push(path);
            return move(body);
        }
        let value = this.read(type, "input");
        if (value.copy || value.conversion !== "direct" || !value.error.isEmpty()) {
            return move(value);
        }
        const self = this.doc.json.field(type, "generic") === "Self";
        if (self ? this.plainSelf : plainField(this.doc, this.homes, type)) {
            value.copy = true;
            value.conversion = "copy";
        }
        return move(value);
    }

    read(type: uint32, side: string): Form {
        const j: borrow<Json> = this.doc.json;
        if (type === 0 || j.kind(type) === "null") {
            return direct("void", true);
        }
        const row = j.first(type);
        const kind = j.key(row);
        if (kind === "primitive") {
            return primitive(j.text(row), side);
        }
        if (kind === "generic") {
            return this.generic(j.text(row), side);
        }
        if (kind === "qualified_path") {
            const actual = projection(this.doc, this.parent, row);
            if (actual === 0) {
                return missing("no unique associated type for " + j.field(row, "name"));
            }
            return this.read(actual, side);
        }
        const pointer = this.doc.pointer(type);
        if (pointer !== 0) {
            return this.address(type, pointer, side);
        }
        if (kind === "borrowed_ref") {
            return this.reference(row, side);
        }
        if (kind === "resolved_path") {
            return this.path(row, side);
        }
        if (kind === "tuple") {
            return this.tuple(row, side);
        }
        if (kind === "array") {
            const length = j.field(row, "len");
            if (parseUint32(length) === null && !this.extent(length)) {
                return missing("unsupported array length " + length);
            }
            return this.container(j.get(row, "type"), "array", length, side);
        }
        if (kind === "impl_trait") {
            let path: uint32 = 0;
            let independent = false;
            let send = false;
            for (const bound of j.children(row)) {
                if (j.field(bound, "outlives") === "'static") {
                    independent = true;
                    continue;
                }
                const captures = j.get(bound, "use");
                if (captures !== 0) {
                    if (side !== "result" || j.kind(captures) !== "array") {
                        return missing("invalid capture list");
                    }
                    let typesOnly = true;
                    for (const capture of j.children(captures)) {
                        if (j.field(capture, "param").isEmpty()) {
                            typesOnly = false;
                        }
                    }
                    if (typesOnly) {
                        independent = true;
                    }
                    continue;
                }
                const trait = traitOf(j, bound);
                if (trait !== 0 && nativePath(this.doc, trait) === "core::marker::Send") {
                    send = true;
                    continue;
                }
                if (path !== 0 || trait === 0) {
                    return missing("compound impl Trait bound");
                }
                path = trait;
            }
            // Neither returned frame may hold a loan past this call.
            if (side === "result" && !independent && this.loans.hasInputs() && family(this.doc, path) === "Future") {
                return missing("a future may retain a loan beyond the call");
            }
            if (side === "result" && !independent && this.loans.hasInputs() && family(this.doc, path) === "Iterator") {
                return missing("iterator may retain an input loan without a stored origin");
            }
            let form = this.bound(path, side);
            if (!form.callback.isEmpty()) {
                form.staticBound = independent;
                form.sendBound = send;
            } else if (send) {
                return missing("Send bound on a non-callback impl Trait");
            }
            return move(form);
        }
        return missing("no form for " + kind);
    }
    private extent(name: string): boolean {
        if (this.bounds.extents.contains(name)) {
            return true;
        }
        const j: borrow<Json> = this.doc.json;
        for (const param of j.children(j.get(j.get(this.parent, "generics"), "params"))) {
            const kind = j.get(j.get(param, "kind"), "const");
            if (j.field(param, "name") === name && j.field(j.get(kind, "type"), "primitive") === "usize") {
                return true;
            }
        }
        return false;
    }
    private generic(key: string, side: string): Form {
        const name = this.bounds.keys.get(key) ?? key;
        if (this.implicit.contains(name)) {
            return missing("explicit use of a default type parameter");
        }
        const bound = this.bounds.paths.get(name) ?? 0;
        if (bound !== 0) {
            let form = this.bound(bound, side);
            if (!form.callback.isEmpty()) {
                const required = name + ":'static";
                for (const value of this.bounds.native) {
                    if (value === required) {
                        form.staticBound = true;
                    }
                    if (value === name + ":core::marker::Send") {
                        form.sendBound = true;
                    }
                }
            }
            return move(form);
        }
        if (name === "Self" && this.scalarOwner) {
            return primitive(this.owner, side);
        }
        if (name === "Self") {
            if (this.owner.isEmpty()) {
                return missing("unbound Self");
            }
            let owner = direct(this.owner, false);
            const tree: borrow<Json> = this.doc.json;
            for (const param of tree.children(tree.get(tree.get(this.parent, "generics"), "params"))) {
                const name = tree.field(param, "name");
                if (tree.get(tree.get(param, "kind"), "type") !== 0 && !this.implicit.contains(name)) {
                    owner.typeArguments.push(spelling(name));
                }
            }
            return move(owner);
        }
        const text = spelling(name);
        let value = direct(text, false);
        value.binder = text;
        for (const variable of this.bounds.names) {
            if (variable === text) {
                return move(value);
            }
        }
        const j: borrow<Json> = this.doc.json;
        for (const param of j.children(j.get(j.get(this.parent, "generics"), "params"))) {
            if (j.field(param, "name") === name && j.get(j.get(param, "kind"), "type") !== 0) {
                return move(value);
            }
        }
        return missing("unbound implementation type " + name);
    }

    recordRange(type: uint32): boolean {
        const j: borrow<Json> = this.doc.json;
        const raw = this.doc.pointer(type);
        if (raw === 0) {
            return false;
        }
        const target = j.get(raw, "type");
        return this.doc.kind(j.field(j.get(target, "resolved_path"), "id")) === "struct" && this.copyable(target);
    }

    directAddress(row: uint32): boolean {
        const target = this.doc.json.get(row, "type");
        return row !== 0 && addressable(this.doc, this.homes, target);
    }
    private address(type: uint32, row: uint32, side: string): Form {
        const j: borrow<Json> = this.doc.json;
        const input = side === "input";
        const target = j.get(row, "type");
        const nested = this.doc.pointer(target);
        const write = j.field(row, "is_mutable") === "true";
        if (nested !== 0 && (!write || !input)) {
            return missing("unresolved pointer indirection");
        }
        const choice = this.choice.inputs.get(type) ?? "";
        const pointer = nested !== 0 || !input || choice === "address" || choice === "nullable";
        const actual = nested === 0 ? row : nested;
        if (pointer && !this.directAddress(actual)) {
            return missing("no Plain pointer element");
        }
        const element = j.get(actual, "type");
        const path = j.get(element, "resolved_path");
        const name = nativePath(this.doc, path);
        const character = name === "core::ffi::primitives::c_char";
        if (!pointer && !write && character) {
            let value = new Form("CString", "raw-string");
            value.dependencies.push("alloc::ffi::c_str::CString");
            return move(value);
        }
        const bytes = name === "core::ffi::c_void" || (!pointer && character);
        let value = bytes ? direct("uint8", true) : this.read(element, "inner");
        if (!value.error.isEmpty()) {
            return move(value);
        }
        if (platformInteger(value.conversion)) {
            value = direct(value.text, true);
        }
        if (value.conversion !== "direct" || value.text === "void") {
            return missing("no exact pointer element for " + name);
        }
        if (pointer) {
            return addressForm(move(value), write, input && choice === "address", nested !== 0);
        }
        const record = this.doc.kind(j.field(path, "id")) === "struct";
        const range = !record || choice === "range";
        if (!record && !value.copy) {
            return missing("no initialized pointer range for " + name);
        }
        if (range) {
            value.text = "Slice<" + value.text + ">";
        }
        if (write) {
            value.text = "mut<" + value.text + ">";
        }
        value.conversion = range ? (write ? "raw-write" : "raw-read") : write ? "&mut" : "&";
        return move(value);
    }
    private reference(row: uint32, side: string): Form {
        const j: borrow<Json> = this.doc.json;
        const type = j.get(row, "type");
        const write = j.field(row, "is_mutable") === "true";
        const input = side === "input";
        if (
            j.field(type, "primitive") === "str" ||
            (this.scalarOwner && this.owner === "str" && j.field(type, "generic") === "Self")
        ) {
            if (write) {
                return missing("writable str");
            }
            return new Form("string", input ? "str" : "copy-str");
        }
        const parameter = j.field(type, "generic");
        if (input && !write && this.bounds.relaxed.contains(parameter)) {
            const bound = this.bounds.paths.get(parameter) ?? 0;
            if (bound !== 0 && family(this.doc, bound) === "AsRef") {
                let view = this.bound(bound, "input");
                if (view.conversion === "&") {
                    return move(view);
                }
            }
        }
        const slice = j.get(type, "slice");
        let child = this.read(slice === 0 ? type : slice, input ? "read-owner" : "inner");
        if (!child.error.isEmpty()) {
            return move(child);
        }
        if (!write && slice === 0 && child.conversion === "direct" && this.copyable(type)) {
            child.copy = true;
        }
        if (!write && slice === 0 && (child.conversion === "copy" || child.conversion === "copy-str")) {
            child.conversion = converted(input ? "ref-copy" : "deref", child);
            child.copy = true;
            return move(child);
        }
        // A fixed array can be lent directly when its closed element needs no conversion.
        // The link rejects a String substitution before the borrow is emitted.
        if (input && slice === 0 && child.conversion.startsWith("array(param(")) {
            child.conversion = "direct";
        }
        if (child.conversion !== "direct") {
            if (!write && slice === 0 && child.conversion === "string") {
                return new Form("string", input ? "ref-string" : "copy-string");
            }
            return missing("a loan would point into a conversion");
        }
        if (slice !== 0) {
            child.text = "Slice<" + child.text + ">";
            child.copy = false;
        }
        if (input) {
            child.conversion = write ? "&mut" : "&";
            if (write) {
                child.text = "mut<" + child.text + ">";
            }
        } else if (!write && child.copy) {
            child.conversion = "copy";
        } else {
            if (side !== "result") {
                return missing("nested reference to a noncopyable value");
            }
            const origin = this.loans.origin(j.field(row, "lifetime"));
            if (origin.isEmpty()) {
                return missing("result loan has no unique input origin");
            }
            child.payload = child.text;
            child.text = (write ? "mut<" : "borrow<") + child.text + ", " + origin + ">";
            child.origin = origin;
            child.conversion = write ? "mut" : "borrow";
        }
        return move(child);
    }
    private copyable(type: uint32): boolean {
        const j: borrow<Json> = this.doc.json;
        const path = j.get(type, "resolved_path");
        const item = this.doc.item(j.field(path, "id"));
        if (item === 0) {
            return false;
        }
        const inner = this.doc.inner(item);
        if (j.first(j.get(j.get(inner, "generics"), "params")) !== 0) {
            return false;
        }
        for (const ref of j.children(j.get(inner, "impls"))) {
            const impl = this.doc.inner(this.doc.item(j.text(ref)));
            if (j.field(impl, "is_negative") === "true" || j.kind(j.get(impl, "blanket_impl")) !== "null") {
                continue;
            }
            if (onType(this.doc, impl, item) && nativePath(this.doc, j.get(impl, "trait")) === "core::marker::Copy") {
                return true;
            }
        }
        return false;
    }
    private fallible(element: uint32, mode: string): Form {
        let value = this.read(element, "result");
        if (value.immediate !== "none" || (!value.waits && value.failure !== "none")) {
            return missing(
                "Nested Result has two failure paths. Return one Result from a Rust wrapper that combines the errors.",
            );
        }
        if (value.waits) {
            value.immediate = mode;
        } else {
            value.failure = mode;
        }
        return move(value);
    }
    private path(row: uint32, side: string): Form {
        const j: borrow<Json> = this.doc.json;
        const name = nativePath(this.doc, row);
        const alias = this.doc.primitive(j.field(row, "id"), this.homes.aliases);
        if (!alias.isEmpty()) {
            return primitive(alias, side);
        }
        const builtin = runtime(name);
        if (!builtin.isEmpty()) {
            return direct(builtin, builtin !== "Unknown" && builtin !== "Error");
        }
        if (name === "alloc::string::String") {
            return new Form("string", "string");
        }
        const args = argumentsOf(j, row);
        const thread = this.doc.canonical(j.field(row, "id"));
        if (side === "input" && boxedAction(this.doc, row)) {
            let action = new Form("() => void", "boxed-once");
            action.callback = "FnOnce";
            action.staticBound = true;
            return move(action);
        }
        if (thread === "tsonic_runtime::scope::Job") {
            if (side !== "input" || args.len() !== 0) {
                return missing("a bounded job is a consuming input");
            }
            return new Form("() => void", "job");
        }
        if (args.len() === 1 && (name === "alloc::vec::Vec" || name === "core::option::Option")) {
            return this.container(args[0], name === "alloc::vec::Vec" ? "vec" : "option", "", side);
        }
        if (
            side === "result" &&
            (name === "core::io::error::Result" || name === "std::io::error::Result") &&
            args.len() === 1
        ) {
            return this.fallible(args[0], "io");
        }
        if (side === "result" && name === "core::result::Result" && args.len() === 2) {
            const err = nativePath(this.doc, j.get(args[1], "resolved_path"));
            const mode =
                err === "tsonic_runtime::Failure" || err === "tsonic_runtime::fault::Failure"
                    ? "failure"
                    : this.errorMode(args[1]);
            return this.fallible(args[0], mode);
        }
        if (side === "result" && args.len() === 0) {
            const inner = this.doc.inner(this.doc.item(j.field(row, "id")));
            if (j.key(inner) === "type_alias" && j.first(j.get(j.get(inner, "generics"), "params")) === 0) {
                const actual = j.get(inner, "type");
                if (nativePath(this.doc, j.get(actual, "resolved_path")) === "core::result::Result") {
                    return this.read(actual, side);
                }
            }
        }
        if (side === "result" && args.len() === 1) {
            const scalarName = j.field(args[0], "primitive");
            if (name === "alloc::borrow::Cow" && scalarName === "str") {
                return new Form("string", "cow-str");
            }
            if (name === "core::ops::range::Range" || name === "core::num::nonzero::NonZero") {
                const value = primitive(scalarName, "result");
                if (value.error.isEmpty() && (value.text.startsWith("int") || value.text.startsWith("uint"))) {
                    if (name === "core::num::nonzero::NonZero") {
                        return new Form(value.text, converted("nonzero", value));
                    }
                    return new Form(
                        "{ start: " + value.text + "; end: " + value.text + " }",
                        converted("range", value),
                    );
                }
            }
        }
        if (wrapper(name) && args.len() === 1) {
            const inside = this.read(args[0], "inner");
            const target = this.doc.item(j.field(j.get(args[0], "resolved_path"), "id"));
            if (inside.error.isEmpty() && target !== 0 && this.homes.names.containsKey(target)) {
                let wrapper = direct(wrapperName(name) + "<" + inside.text + ">", false);
                for (const path of inside.dependencies) {
                    wrapper.dependencies.push(path);
                }
                return move(wrapper);
            }
            return missing("wrapper without a public crate type");
        }
        return this.named(row, side, args, name);
    }
    private named(row: uint32, side: string, args: uint32[], name: string): Form {
        const j: borrow<Json> = this.doc.json;
        const item = this.doc.item(j.field(row, "id"));
        const local = this.homes.names.get(item) ?? "";
        if (item === 0 && args.len() === 0) {
            const path = this.homes.imported.get(j.field(row, "id"));
            if (path !== null) {
                const parts = path.split("::");
                let value = this.ownerForm(row, spelling(parts[parts.len() - 1]), side);
                value.dependencies.push(path);
                return move(value);
            }
        }
        if (local.isEmpty() || item === 0) {
            return missing("no public declaration for " + name);
        }
        const generics = j.get(this.doc.inner(item), "generics");
        const implicit = defaults(this.doc, generics);
        let slots: string[] = [];
        for (const param of j.children(j.get(generics, "params"))) {
            if (j.get(j.get(param, "kind"), "lifetime") === 0) {
                slots.push(j.field(param, "name"));
            }
        }
        let paths: string[] = [this.homes.paths.get(item) ?? ""];
        let parameters: string[] = [];
        let carried: string[] = [];
        let position: uint32 = 0;
        for (const arg of args) {
            const slot = position < slots.len() ? slots[position] : "";
            position += 1;
            if (implicit.contains(slot)) {
                const actual = nativePath(this.doc, j.get(arg, "resolved_path"));
                if (
                    this.implicit.contains(j.field(arg, "generic")) ||
                    actual === "std::hash::random::RandomState" ||
                    actual === "alloc::alloc::Global"
                ) {
                    continue;
                }
                return missing("nondefault allocator or hasher");
            }
            if (arg === 0) {
                const angle = j.get(j.get(row, "args"), "angle_bracketed");
                let current: uint32 = 0;
                let expression = "";
                for (const actual of j.children(j.get(angle, "args"))) {
                    if (j.get(actual, "lifetime") !== 0) {
                        continue;
                    }
                    current += 1;
                    if (current === position) {
                        expression = j.field(j.get(actual, "const"), "expr");
                    }
                }
                if (parseUint32(expression) === null && !this.extent(expression)) {
                    return missing("const argument of " + name);
                }
                parameters.push(expression);
                continue;
            }
            const part = this.read(arg, "inner");
            if (part.text === "void") {
                return missing("unit type argument of " + name);
            }
            if (!part.error.isEmpty() || part.conversion !== "direct") {
                return missing("converted argument of " + name);
            }
            for (const path of part.dependencies) {
                paths.push(path);
            }
            parameters.push(part.text);
            if (!part.binder.isEmpty()) {
                carried.push(part.binder);
            }
            for (const binder of part.typeArguments) {
                carried.push(binder);
            }
        }
        const suffix = parameters.len() === 0 ? "" : "<" + parameters.join(", ") + ">";
        let result = this.ownerForm(row, spelling(local) + suffix, side);
        result.typeArguments = move(carried);
        result.dependencies = move(paths);
        return move(result);
    }
    private ownerForm(row: uint32, text: string, side: string): Form {
        const j: borrow<Json> = this.doc.json;
        const args = j.get(j.get(row, "args"), "angle_bracketed");
        let origin = "";
        for (const arg of j.children(j.get(args, "args"))) {
            if (j.get(arg, "lifetime") === 0) {
                continue;
            }
            if (side === "read-owner" && j.field(arg, "lifetime") === "'_") {
                continue;
            }
            if (side !== "result") {
                return missing("an owner loan requires an explicit origin");
            }
            const source = this.loans.origin(j.field(arg, "lifetime"));
            if (source.isEmpty()) {
                return missing("ambiguous stored loan origin");
            }
            if (origin.isEmpty()) {
                origin = source;
            } else if (!(" | " + origin + " | ").contains(" | " + source + " | ")) {
                origin += " | " + source;
            }
        }
        let result = direct(text, false);
        if (!origin.isEmpty()) {
            result.payload = text;
            result.origin = origin;
            result.text = "origins<" + text + ", " + origin + ">";
        }
        return move(result);
    }

    private errorMode(type: uint32): string {
        const j: borrow<Json> = this.doc.json;
        const path = j.get(type, "resolved_path");
        const name = nativePath(this.doc, path);
        if (name === "core::io::error::Error" || name === "std::io::error::Error" || name === "std::io::Error") {
            return "io";
        }
        if (name === "alloc::string::String") {
            return "display";
        }
        const item = this.doc.item(j.field(path, "id"));
        let mode = "name";
        for (const id of j.children(j.get(this.doc.inner(item), "impls"))) {
            const impl = this.doc.inner(this.doc.item(j.text(id)));
            const trait = nativePath(this.doc, j.get(impl, "trait"));
            if (trait === "core::fmt::Display") {
                return "display";
            }
            if (trait === "core::fmt::Debug") {
                mode = "debug";
            }
        }
        return mode;
    }

    // Record the conversion leaf before a surrounding form rewrites its type.
    // Rust parameter identifiers cannot contain either delimiter.
    leaf(form: Form): string {
        if (form.conversion !== "direct" || form.binder.isEmpty()) {
            return form.conversion;
        }
        return "param(" + form.binder + ")";
    }

    private container(type: uint32, kind: string, length: string, side: string): Form {
        if (type === 0) {
            return missing("missing element type");
        }
        if (kind === "option" && side === "input" && this.doc.json.get(type, "borrowed_ref") !== 0) {
            return missing("optional borrowed input needs a stable source");
        }
        const optional = kind === "option" && side === "result";
        let value = this.read(type, optional ? "result" : side === "input" || side === "element" ? "element" : "inner");
        if (!value.error.isEmpty()) {
            return move(value);
        }
        if (value.text === "void") {
            return missing(
                kind === "vec"
                    ? "Vec<()> carries only a count. Return its length from a Rust wrapper."
                    : "A unit element has no Tsonic value. Use a named Rust type.",
            );
        }
        const conversion = this.leaf(value);
        value.conversion = conversion;
        if (!optional) {
            value.binder = "";
        }
        const copied = kind === "option" && copiedInput(value);
        if (kind === "option") {
            if (value.text.split(" | null").len() > 1) {
                return missing(
                    "Nested Option loses the distinction between None and Some(None). Use a Rust wrapper with an enum for the cases.",
                );
            }
            if (!value.origin.isEmpty()) {
                if (value.conversion === "mut") {
                    return missing("optional exclusive loan: read, change and insert again or use a Map entry");
                }
                const head = value.conversion === "borrow" ? "borrow<" : "origins<";
                value.text = head + value.payload + " | null, " + value.origin + ">";
            } else {
                value.text += " | null";
            }
        } else {
            const text = value.text.split(" | ").len() > 1 ? "(" + value.text + ")" : value.text;
            value.text = text + "[" + length + "]";
        }
        if (value.conversion !== "direct") {
            value.conversion = converted(kind, value);
        }
        value.copy = copied;
        return move(value);
    }

    private tuple(row: uint32, side: string): Form {
        const names: string[] = [
            "first",
            "second",
            "third",
            "fourth",
            "fifth",
            "sixth",
            "seventh",
            "eighth",
            "ninth",
            "tenth",
            "eleventh",
            "twelfth",
        ];
        let fields: string[] = [];
        let paths: string[] = [];
        let conversions: string[] = [];
        for (const type of this.doc.json.children(row)) {
            if (fields.len() === names.len()) {
                return missing(
                    "Tuple fields are named first through twelfth. Use a named Rust struct for a longer tuple.",
                );
            }
            let value = this.read(type, side === "input" || side === "element" ? "element" : "inner");
            if (!value.error.isEmpty()) {
                return move(value);
            }
            const name = names[fields.len()];
            for (const path of value.dependencies) {
                paths.push(path);
            }
            fields.push(name + ": " + value.text);
            conversions.push(name + "=" + this.leaf(value));
        }
        if (fields.len() === 0) {
            return direct("void", true);
        }
        let tuple = new Form("{ " + fields.join("; ") + " }", "tuple(" + conversions.join(",") + ")");
        tuple.dependencies = move(paths);
        return move(tuple);
    }

    iteration(type: uint32): Form {
        let value = this.read(type, "result");
        if (!value.error.isEmpty()) {
            return move(value);
        }
        if (value.waits || !value.origin.isEmpty() || !value.itemFailure.isEmpty()) {
            return missing("iterator items need independent synchronous values");
        }
        const leaf = this.leaf(value);
        value.itemFailure = value.failure;
        value.failure = "none";
        value.conversion = value.itemFailure === "none" ? leaf : "item-" + value.itemFailure + "(" + leaf + ")";
        value.conversion = converted("iterator", value);
        value.text = "Sequence<" + value.text + ">";
        return move(value);
    }

    private bound(path: uint32, side: string): Form {
        const j: borrow<Json> = this.doc.json;
        const full = nativePath(this.doc, path);
        const kind = family(this.doc, path);
        if (side === "result" && (kind === "Future" || kind === "Iterator")) {
            const future = kind === "Future";
            const type = associated(j, path, future ? "Output" : "Item");
            if (type === 0) {
                return missing("missing associated type of " + full);
            }
            if (!future) {
                return this.iteration(type);
            }
            let value = this.read(type, "result");
            const conversion = this.leaf(value);
            value.conversion = conversion;
            value.text = "Task<" + value.text + ">";
            value.waits = true;
            return move(value);
        }
        if (side !== "input" && side !== "element") {
            return missing("input bound used as " + side);
        }
        if (side === "input" && this.homes.nativeFile && full === "core::marker::Sized") {
            let sized = direct("impl Sized", true);
            sized.bindingOnly = "an unconstrained sized input needs an authored type";
            return move(sized);
        }
        if (kind === "Fn" || kind === "FnMut" || kind === "FnOnce") {
            return this.callback(path, kind);
        }
        if (kind === "Replacer" || kind === "ToString" || kind === "ToSocketAddrs") {
            return new Form("string", "str");
        }
        if (kind === "IntoIterator") {
            const item = associated(j, path, "Item");
            return this.container(item, "vec", "", side);
        }
        const args = argumentsOf(j, path);
        if (args.len() !== 1 || args[0] === 0) {
            return missing("unsupported bound " + full);
        }
        const name = nativePath(this.doc, j.get(args[0], "resolved_path"));
        if (kind === "AsRef") {
            if (
                j.field(args[0], "primitive") === "str" ||
                name === "std::path::Path" ||
                name === "std::ffi::os_str::OsStr"
            ) {
                return new Form("string", "str");
            }
            if (j.field(j.get(args[0], "slice"), "primitive") === "u8") {
                return new Form("Slice<uint8>", "&");
            }
        }
        if (kind === "Into") {
            if (name === "std::path::PathBuf" || name === "alloc::string::String") {
                return new Form("string", "str");
            }
            return this.read(args[0], "inner");
        }
        return missing("unsupported bound " + full);
    }

    private callback(path: uint32, kind: string): Form {
        const j: borrow<Json> = this.doc.json;
        const sig = j.get(j.get(path, "args"), "parenthesized");
        if (sig === 0) {
            return missing("unresolved callback signature");
        }
        let params: string[] = [];
        let paths: string[] = [];
        let conversions: string[] = [];
        for (const arg of j.children(j.get(sig, "inputs"))) {
            let value = this.read(arg, "input");
            if (!value.error.isEmpty()) {
                return move(value);
            }
            for (const dependency of value.dependencies) {
                paths.push(dependency);
            }
            params.push(`arg${params.len()}: ${inputText(value)}`);
            conversions.push(this.leaf(value));
        }
        let result = this.read(j.get(sig, "output"), "result");
        if (!result.error.isEmpty()) {
            return move(result);
        }
        if (!result.origin.isEmpty()) {
            return missing("callback with a borrowed result");
        }
        const plain =
            kind === "FnOnce" &&
            params.len() === 0 &&
            result.failure === "none" &&
            !result.waits &&
            result.conversion === "direct";
        if (!plain && result.failure !== "failure") {
            return missing("callback must return Result<T, tsonic_runtime::Failure>");
        }
        conversions.push(this.leaf(result));
        const conversion = (plain ? "once" : kind) + "(" + conversions.join(",") + ")";
        let fn = new Form("(" + params.join(", ") + ") => " + result.text, conversion);
        for (const dependency of result.dependencies) {
            paths.push(dependency);
        }
        fn.dependencies = move(paths);
        fn.callback = kind;
        if (plain) {
            fn.binder = result.binder;
        }
        return move(fn);
    }
}

// Text and Position can be cloned when reading a field, but Rust consumes
// the handle when a native parameter takes it by value.
function copiedInput(form: Form): boolean {
    return form.copy && form.text !== "string" && form.text !== "Position";
}

export function inputText(form: Form): string {
    if (
        form.conversion === "fresh" ||
        copiedInput(form) ||
        form.conversion.startsWith("raw-") ||
        form.conversion === "&" ||
        form.conversion === "&mut" ||
        form.conversion === "str" ||
        form.conversion === "ref-string" ||
        form.conversion === "usize" ||
        form.conversion === "isize"
    ) {
        return form.text;
    }
    return "owned<" + form.text + ">";
}

export function wrapper(name: string): boolean {
    return (
        name === "alloc::boxed::Box" ||
        name === "alloc::rc::Rc" ||
        name === "alloc::sync::Arc" ||
        name === "alloc::borrow::Cow"
    );
}

export function wrapperName(name: string): string {
    const parts = name.split("::");
    return "Rust_" + parts[parts.len() - 1];
}
