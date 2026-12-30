import { AddressChoice, implementsTrait, plainRecord } from "./addresses";
import { family, traitOf } from "./bounds";
import { Document } from "./document";
import { Forms, inputText, primitive, wrapperName } from "./forms";
import { Home, Homes } from "./homes";
import { Json } from "./json";
import { Binding, Fact, Item, Library, Reference } from "./links";
import { ioError, standardMembers } from "./standard";
import { overload } from "./overloads";
import { argumentsOf, nativePath, onType, parameter, qualifiedTrait, Form, scalar, spelling } from "./signatures";

function availableTrait(doc: Document, homes: Homes, trait: uint32): boolean {
    const j: borrow<Json> = doc.json;
    if (!homes.available(nativePath(doc, trait))) {
        return false;
    }
    for (const arg of argumentsOf(j, trait)) {
        const path = j.get(arg, "resolved_path");
        if (path !== 0 && !availableTrait(doc, homes, path)) {
            return false;
        }
    }
    return true;
}

function methods(doc: Document, homes: Homes, owner: uint32, traits: mut<Map<uint32, string>>): uint32[] {
    const j: borrow<Json> = doc.json;
    let rows: uint32[] = [];
    for (const id of j.children(j.get(doc.inner(owner), "impls"))) {
        const impl = doc.inner(doc.item(j.text(id)));
        if (j.field(impl, "is_negative") === "true" || j.kind(j.get(impl, "blanket_impl")) !== "null") {
            continue;
        }
        if (!onType(doc, impl, owner)) {
            continue;
        }
        const trait = j.get(impl, "trait");
        const inherent = j.kind(trait) === "null";
        if (!inherent && j.key(doc.inner(owner)) === "primitive") {
            continue;
        }
        if (!inherent) {
            const path = nativePath(doc, trait);
            if (path === "core::ops::drop::Drop" || !availableTrait(doc, homes, trait)) {
                continue;
            }
        }
        for (const ref of j.children(j.get(impl, "items"))) {
            const row = doc.item(j.text(ref));
            if (j.key(doc.inner(row)) !== "function") {
                continue;
            }
            if (inherent && j.field(row, "visibility") !== "public") {
                continue;
            }
            const name = j.field(row, "name");
            if (homes.partial && name !== "new" && !homes.members.contains(name)) {
                continue;
            }
            if (!inherent) {
                const target = doc.item(j.field(trait, "id"));
                const path = target === 0 ? nativePath(doc, trait) : (homes.paths.get(target) ?? "");
                traits.set(row, qualifiedTrait(j, trait, path));
            }
            rows.push(row);
        }
    }
    return move(rows);
}

function members(lib: mut<Library>, parent: Forms, owner: Home, type: string, plain: boolean): void {
    const doc: borrow<Document> = parent.doc;
    const homes: borrow<Homes> = parent.homes;
    const j: borrow<Json> = doc.json;
    let traits = new Map<uint32, string>();
    const list = methods(doc, homes, owner.item, traits);
    let seen = new Set<string>();
    let repeated = new Set<string>();
    for (const row of list) {
        if (!seen.insert(j.field(row, "name"))) {
            repeated.insert(j.field(row, "name"));
        }
    }
    if (j.key(doc.inner(owner.item)) !== "primitive") {
        standardMembers(lib, doc, owner, type, seen);
    }
    const copied = implementsTrait(doc, owner.item, "core::marker::Copy") === "yes";
    let groups = new Map<string, uint32>();
    let pending: Item[] = [];
    let direct = new Set<uint32>();
    for (const row of list) {
        const name = j.field(row, "name");
        const path = owner.path + "::" + name;
        const suffix = repeated.contains(name) ? "#" + j.field(row, "id") : "";
        let member = new Item(lib.instance, name, path + suffix, lib.instance + "::" + owner.path);
        member.link.path = path;
        let forms = new Forms(doc, homes, doc.inner(row), type, doc.inner(owner.item));
        forms.plainSelf = plain;
        overload(member, forms, row, "");
        const trait = traits.get(row);
        if (copied && member.link.receiver && member.link.conversions[0] === "&") {
            for (const fact of member.facts) {
                if (fact.subject === "receiver" && fact.name === "escapes" && fact.value === "result") {
                    member.reason = "a copied receiver needs an authored handle contract to lend storage";
                }
            }
        }
        const sig = j.get(doc.inner(row), "sig");
        // A remote struct may be exported later by a native file. Keep its
        // shape, but never pick one of two traits by traversal order.
        const eligible = trait === null || (!trait.isEmpty() && !repeated.contains(name));
        if (eligible && j.field(sig, "is_c_variadic") !== "true") {
            const inputs = j.get(sig, "inputs");
            const count = j.children(inputs).len();
            const receiver = count !== 0 && j.text(j.first(j.first(inputs))) === "self";
            const arity = receiver ? count - 1 : count;
            const form = member.constructs ? "constructor" : receiver ? "method" : "static";
            const exposed = member.constructs ? "constructor" : member.name;
            member.binding = new Binding(member.id, spelling(owner.name), exposed, form, arity);
        }
        if (trait !== null) {
            if (trait.isEmpty()) {
                member.reason = "the implementing trait is private";
            } else {
                member.link.path = "<" + owner.path + " as " + trait + ">::" + name;
            }
        }
        if (!repeated.contains(name) || !member.reason.isEmpty()) {
            lib.add(move(member));
            continue;
        }
        const key = name + `#${forms.bounds.names.len()}(` + member.link.inputs.join(",") + ")";
        const old = groups.get(key);
        if (old !== null) {
            const reason = "ambiguous Rust method " + name;
            if (direct.contains(old) || trait !== null) {
                member.reason = reason;
            }
            if (!direct.contains(old) || trait === null) {
                pending[old].reason = reason;
            }
            if (direct.contains(old) && trait !== null) {
                lib.add(move(member));
                continue;
            }
        }
        groups.set(key, pending.len());
        if (trait === null) {
            direct.insert(pending.len());
        }
        pending.push(move(member));
    }
    while (pending.len() > 0) {
        let member = pending.pop();
        if (member !== null) {
            lib.add(move(member));
        }
    }
}

function visibleParameters(j: Json, node: uint32, visible: mut<Set<string>>): void {
    const name = j.field(node, "generic");
    if (!name.isEmpty()) {
        visible.insert(name);
    }
    for (const child of j.children(node)) {
        visibleParameters(j, child, visible);
    }
}

function fields(lib: mut<Library>, forms: Forms, home: Home, type: string, copy: boolean): Set<string> {
    let visible = new Set<string>();
    const j: borrow<Json> = forms.doc.json;
    const kind = j.get(forms.doc.inner(home.item), "kind");
    const plain = j.get(kind, "plain");
    const owner = lib.instance + "::" + home.path;
    for (const id of j.children(j.get(plain, "fields"))) {
        const row = forms.doc.item(j.text(id));
        if (j.field(row, "visibility") !== "public") {
            continue;
        }
        const name = j.field(row, "name");
        const form = forms.read(forms.doc.inner(row), "inner");
        let field = new Item(lib.instance, name, home.path + "::" + name, owner);
        field.requiresForm(form);
        field.field = form.text;
        if (form.pointer || form.conversion === "usize" || form.conversion === "isize") {
            field.fieldForm = form.conversion;
        }
        if (!form.error.isEmpty()) {
            field.reason = form.error;
        } else if (copy) {
            visibleParameters(j, forms.doc.inner(row), visible);
            field.text = field.name + ": " + form.text + ";";
        } else {
            const copied = form.copy || form.conversion === "string";
            field.link.result = copied ? form.text : "borrow<" + form.text + ", this>";
            field.text = field.name + "(): " + field.link.result + ";";
            field.link.receiver = true;
            field.link.inputs.push(type);
            field.link.names.push("this");
            field.link.conversions.push("&");
            field.link.conversions.push(copied ? "field-copy(" + form.conversion + ")" : "field-ref");
            field.operation(false);
            field.facts.push(new Fact("receiver", 0, "escapes", copied ? "no" : "result", ""));
        }
        const writable = !copy && field.reason.isEmpty();
        lib.add(move(field));
        if (writable) {
            setter(lib, home, type, name, form);
        }
    }
    return move(visible);
}

function setter(lib: mut<Library>, home: Home, type: string, name: string, form: Form): void {
    const path = home.path + "::" + name;
    let item = new Item(lib.instance, name, path + "#write", lib.instance + "::" + home.path);
    item.requiresForm(form);
    const input = inputText(form);
    item.text = item.name + "(this: mut<" + type + ">, value: " + input + "): void;";
    item.link.path = path;
    item.link.receiver = true;
    item.link.names.push("this");
    item.link.names.push("value");
    item.link.inputs.push("mut<" + type + ">");
    item.link.inputs.push(input);
    item.link.result = "void";
    item.link.conversions.push("&mut");
    item.link.conversions.push(form.conversion);
    item.link.conversions.push("field-write");
    item.operation(false);
    item.facts.push(new Fact("receiver", 0, "escapes", "no", ""));
    item.facts.push(new Fact("receiver", 0, "writes", "contents", "none"));
    if (input.startsWith("owned<")) {
        item.facts.push(new Fact("input", 0, "keeps", "yes", ""));
    }
    lib.add(move(item));
}

function variants(lib: mut<Library>, doc: Document, home: Home, type: string): void {
    const j: borrow<Json> = doc.json;
    const ids = j.get(doc.inner(home.item), "variants");
    for (const id of j.children(ids)) {
        const row = doc.item(j.text(id));
        const name = j.field(row, "name");
        let variant = new Item(lib.instance, name, home.path + "::" + name, lib.instance + "::" + home.path);
        if (j.field(doc.inner(row), "kind") === "plain") {
            variant.text = "static " + variant.name + "(): " + type + ";";
            variant.link.result = type;
            variant.link.conversions.push("constant");
            variant.whole("fails", "no");
            variant.whole("thread", "any");
            variant.whole("requires", "nothing");
            variant.whole("reenters", "no");
            variant.whole("fixed", "yes");
        } else {
            variant.reason = "variant payload requires a closed union";
        }
        lib.add(move(variant));
    }
}

// Only infer conditions from an impl over the full, unspecialized owner.
// An impl for a particular lane or length cannot prove a generic copy.
function cloneConditions(doc: Document, row: uint32, owner: uint32): uint32[] {
    const j: borrow<Json> = doc.json;
    const path = j.get(j.get(row, "for"), "resolved_path");
    if (doc.item(j.field(path, "id")) !== owner) {
        return [];
    }
    const generics = j.get(row, "generics");
    if (j.first(j.get(generics, "where_predicates")) !== 0) {
        return [];
    }
    const args = j.get(j.get(path, "args"), "angle_bracketed");
    const list = j.get(args, "args");
    let arg = j.first(list);
    let required: uint32[] = [];
    let index: uint32 = 0;
    for (const param of j.children(j.get(generics, "params"))) {
        const kind = j.first(j.get(param, "kind"));
        const name = j.field(param, "name");
        if (j.key(kind) === "type") {
            if (j.field(j.get(arg, "type"), "generic") !== name) {
                return [];
            }
            for (const bound of j.children(j.get(kind, "bounds"))) {
                if (nativePath(doc, traitOf(j, bound)) !== "core::clone::Clone") {
                    return [];
                }
                required.push(index);
            }
        } else if (j.key(kind) !== "const" || j.field(j.get(arg, "const"), "expr") !== name) {
            return [];
        }
        index += 1;
        arg = j.next(list, arg);
    }
    if (arg !== 0) {
        return [];
    }
    return move(required);
}

function conditionalClone(doc: Document, owner: uint32): uint32[] {
    const j: borrow<Json> = doc.json;
    for (const id of j.children(j.get(doc.inner(owner), "impls"))) {
        const row = doc.inner(doc.item(j.text(id)));
        if (j.field(row, "is_negative") === "true" || j.kind(j.get(row, "blanket_impl")) !== "null") {
            continue;
        }
        if (onType(doc, row, owner) && nativePath(doc, j.get(row, "trait")) === "core::clone::Clone") {
            return cloneConditions(doc, row, owner);
        }
    }
    return [];
}

// One private loan for each lifetime parameter of a native type. The class of a type and the class of each case of a data
// enum call it: a value of a case has the lifetimes of its enum, also if the case itself holds nothing.
function loans(lib: mut<Library>, doc: Document, inner: uint32, owner: string, path: string): void {
    const j: borrow<Json> = doc.json;
    let index: uint32 = 0;
    for (const param of j.children(j.get(j.get(inner, "generics"), "params"))) {
        if (j.get(j.get(param, "kind"), "lifetime") === 0) {
            continue;
        }
        const field = `_loan_${index}`;
        let loan = new Item(lib.instance, field, path + "::" + field, owner);
        loan.text = "private " + field + ": borrow<uint8>;";
        lib.add(move(loan));
        index += 1;
    }
}

function classShape(lib: mut<Library>, doc: Document, homes: Homes, home: Home): void {
    const inner = doc.inner(home.item);
    const name = spelling(home.name);
    const forms = new Forms(doc, homes, inner, name, inner);
    const copy = implementsTrait(doc, home.item, "core::marker::Copy") === "yes";
    let item = new Item(lib.instance, name, home.path, "");
    item.type = true;
    if (doc.json.key(inner) === "struct") {
        item.binding = new Binding(item.id, null, name, "class", 0);
    }
    item.equality = implementsTrait(doc, home.item, "core::cmp::PartialEq") === "yes";
    item.requiresTypes(forms.bounds.dependencies);
    item.text = "export declare class " + name + forms.bounds.declaration + (copy ? " implements Copy" : "");
    const plain = copy && plainRecord(doc, homes, inner);
    item.link.plain = plain;
    if (plain) {
        item.text += ", Plain";
    }
    if (ioError(lib, doc, home)) {
        item.whole("nativeError", "yes");
    }
    item.whole("category", copy ? "value" : "owner");
    if (!copy) {
        item.whole("release", "platform");
    }
    const send = implementsTrait(doc, home.item, "core::marker::Send");
    const sync = implementsTrait(doc, home.item, "core::marker::Sync");
    item.whole("sendable", send);
    item.whole("shareable", sync);
    if (item.equality) {
        item.link.traits.push("core::cmp::PartialEq");
    }
    if (copy) {
        item.link.traits.push("core::marker::Copy");
    }
    if (copy || implementsTrait(doc, home.item, "core::clone::Clone") === "yes") {
        item.link.traits.push("core::clone::Clone");
    } else {
        item.link.cloneOn = conditionalClone(doc, home.item);
    }
    if (send === "yes") {
        item.link.traits.push("core::marker::Send");
    }
    if (sync === "yes") {
        item.link.traits.push("core::marker::Sync");
    }
    for (const bound of forms.bounds.native) {
        item.link.bounds.push(bound);
    }
    const params: borrow<string[]> = forms.bounds.names;
    for (const parameter of params) {
        item.link.parameters.push(parameter);
    }
    const future = implementsTrait(doc, home.item, "core::future::future::Future");
    if (!forms.bounds.error.isEmpty()) {
        item.reason = forms.bounds.error;
        lib.add(move(item));
        return;
    }
    const head = lib.items.len();
    lib.add(move(item));
    const type = name + (params.len() === 0 ? "" : "<" + params.join(", ") + ">");
    let visible = new Set<string>();
    loans(lib, doc, inner, lib.instance + "::" + home.path, home.path);
    if (doc.json.key(inner) === "enum") {
        if (!opaque(doc, home.item)) {
            variants(lib, doc, home, type);
        }
    } else {
        visible = fields(lib, forms, home, type, copy);
    }
    for (let i: uint32 = 0; i < params.len(); i += 1) {
        if (forms.bounds.extents.contains(params[i])) {
            continue;
        }
        lib.items[head].facts.push(new Fact("type", i, "takes", "any", ""));
        if (!visible.contains(params[i])) {
            lib.items[head].facts.push(new Fact("type", i, "storage", future === "no" ? "stored" : "pending", ""));
        }
    }
    members(lib, forms, home, type, plain);
    iterator(lib, forms, home, type);
}

function constant(item: mut<Item>, forms: Forms, row: uint32): void {
    const j: borrow<Json> = forms.doc.json;
    const value = forms.read(j.get(row, "type"), "result");
    item.requiresForm(value);
    const constantRow = j.get(row, "const");
    let literal = j.field(constantRow, "value").split("_").join("");
    if (literal.isEmpty() && j.field(constantRow, "is_literal") === "true") {
        literal = j.field(constantRow, "expr");
    }
    const type = j.get(row, "type");
    let suffix = j.field(type, "primitive");
    if (suffix.isEmpty()) {
        suffix = forms.doc.primitive(j.field(j.get(type, "resolved_path"), "id"), forms.homes.aliases);
    }
    if (!suffix.isEmpty() && literal.endsWith(suffix)) {
        literal = literal.split(suffix)[0];
    }
    if (!value.error.isEmpty()) {
        item.reason = value.error;
        return;
    }
    if (j.field(row, "is_mutable") === "true") {
        item.reason = "mutable static requires a native contract";
        return;
    }
    if (
        !literal.isEmpty() &&
        (parseInt128(literal) !== null || parseUint128(literal) !== null || literal === "true" || literal === "false")
    ) {
        item.text = "export const " + item.name + ": " + value.text + " = " + literal + ";";
        return;
    }
    item.text = "export declare function " + item.name + "(): " + value.text + ";";
    const conversion = value.conversion;
    item.link.conversions.push(conversion === "direct" ? "constant" : "constant(" + conversion + ")");
    item.link.result = value.text;
    item.operation(false);
}

// Extend each existing choice independently. A single argument can take
// one form, determined by its own raw pointer row.
function addressChoices(lib: mut<Library>, forms: mut<Forms>, home: Home, base: uint32): void {
    const id = lib.items[base].path;
    const name = lib.items[base].name;
    const j: borrow<Json> = forms.doc.json;
    const sig = j.get(forms.doc.inner(home.item), "sig");
    let choices: AddressChoice[] = [new AddressChoice("")];
    let position: uint32 = 0;
    for (const pair of j.children(j.get(sig, "inputs"))) {
        const type = parameter(j, pair);
        const row = forms.doc.pointer(type);
        if (row !== 0) {
            const range = forms.recordRange(type);
            const address = forms.directAddress(row);
            const count = choices.len();
            for (let i: uint32 = 0; i < count; i += 1) {
                if (range) {
                    choices.push(choices[i].withInput(type, position, "range"));
                }
                if (address) {
                    choices.push(choices[i].withInput(type, position, "address"));
                    choices.push(choices[i].withInput(type, position, "nullable"));
                }
            }
        }
        position += 1;
    }
    const variadic = j.field(sig, "is_c_variadic") === "true";
    while (choices.len() > 0) {
        let choice = choices.pop();
        if (choice === null) {
            break;
        }
        forms.choice = move(choice);
        const suffix = forms.choice.suffix;
        if (!suffix.isEmpty()) {
            let variant = new Item(lib.instance, name, id + suffix, "");
            variant.link.path = home.path;
            overload(variant, forms, home.item, "");
            if (lib.items[base].binding !== null && variant.reason.isEmpty()) {
                lib.items[base].link.addressForms.push(variant.id);
            }
            lib.add(move(variant));
        }
        if (!variadic) {
            continue;
        }
        for (const tail of ["int32", "address", "int32+int32"]) {
            let promoted = new Item(lib.instance, name, id + suffix + "#" + tail, "");
            promoted.link.path = home.path;
            overload(promoted, forms, home.item, tail);
            lib.add(move(promoted));
        }
    }
}

export function describeItem(lib: mut<Library>, doc: Document, homes: Homes, home: Home, name: string): void {
    const inner = doc.inner(home.item);
    const kind = doc.json.key(inner);
    if (kind === "module") {
        return;
    }
    if (kind === "trait") {
        describeTrait(lib, doc, homes, home);
        return;
    }
    if (kind === "enum" && union(lib, doc, homes, home)) {
        return;
    }
    if (
        kind === "primitive" &&
        (home.module === "std::primitive" || home.module === "core::primitive") &&
        (!scalar(home.name).isEmpty() || home.name === "str")
    ) {
        classShape(lib, doc, homes, home);
        return;
    }
    if (kind === "struct" || kind === "enum") {
        classShape(lib, doc, homes, home);
        return;
    }
    const id = name === spelling(home.name) ? home.path : home.path + "#value";
    let item = new Item(lib.instance, name, id, "");
    item.link.path = home.path;
    let forms = new Forms(doc, homes, inner, "", 0);
    if (kind === "function") {
        overload(item, forms, home.item, "");
        const valid = item.reason.isEmpty();
        const sig = doc.json.get(inner, "sig");
        if (homes.nativeFile && doc.json.field(sig, "is_c_variadic") !== "true") {
            const count = doc.json.children(doc.json.get(sig, "inputs")).len();
            item.binding = new Binding(item.id, null, name, "function", count);
        }
        const base = lib.items.len();
        lib.add(move(item));
        if (valid) {
            addressChoices(lib, forms, home, base);
        }
        return;
    } else if (!home.primitiveAlias.isEmpty()) {
        const target = homes.aliases.get(home.primitiveAlias);
        if (target === null) {
            item.reason = "unresolved alias " + home.path;
        } else {
            const form = primitive(target, "inner");
            item.reason = form.error;
            item.text = "export type " + item.name + " = " + form.text + ";";
        }
    } else if (kind === "type_alias") {
        const form = forms.read(doc.json.get(inner, "type"), "inner");
        item.requiresTypes(forms.bounds.dependencies);
        item.requiresForm(form);
        item.reason = form.error.isEmpty() ? forms.bounds.error : form.error;
        item.text = "export type " + item.name + forms.bounds.declaration + " = " + form.text + ";";
    } else if (kind === "constant" || kind === "static") {
        constant(item, forms, inner);
    } else {
        item.reason = kind.isEmpty() ? "unresolved reexport " + home.path : "no form for " + kind;
    }
    lib.add(move(item));
}

function describeTrait(lib: mut<Library>, doc: Document, homes: Homes, home: Home): void {
    const j: borrow<Json> = doc.json;
    const inner = doc.inner(home.item);
    const name = spelling(home.name);
    const forms = new Forms(doc, homes, inner, name, inner);
    let item = new Item(lib.instance, name, home.path, "");
    let members: Item[] = [];
    if (j.field(inner, "is_unsafe") === "true" || j.first(j.get(inner, "bounds")) !== 0) {
        item.reason = "unsafe trait or additional supertrait obligations";
    }
    if (!forms.bounds.error.isEmpty()) {
        item.reason = forms.bounds.error;
    }
    for (const id of j.children(j.get(inner, "items"))) {
        const row = doc.item(j.text(id));
        const fn = doc.inner(row);
        if (j.key(fn) !== "function") {
            item.reason = "associated requirement without a method";
            break;
        }
        const method = j.field(row, "name");
        let member = new Item(lib.instance, method, home.path + "::" + method, item.id);
        const signature = new Forms(doc, homes, fn, "this", inner);
        overload(member, signature, row, "");
        if (!member.reason.isEmpty() || !member.link.receiver || member.link.unsafe) {
            item.reason = "no interface form for " + method + " " + member.reason;
            break;
        }
        item.requiresTypes(member.dependencies);
        item.link.bounds.push(member.path + ":" + member.link.error);
        // A requirement states the signature. The implementation owns the native effects.
        member.facts = [];
        members.push(move(member));
    }
    item.requiresTypes(forms.bounds.dependencies);
    item.type = true;
    item.text = "export interface " + name + forms.bounds.declaration;
    const supported = item.reason.isEmpty();
    lib.add(move(item));
    if (supported) {
        while (members.len() > 0) {
            lib.add(members.remove(0));
        }
    }
}

function opaque(doc: Document, item: uint32): boolean {
    const j: borrow<Json> = doc.json;
    if (j.field(doc.inner(item), "has_stripped_variants") === "true") {
        return true;
    }
    for (const attr of j.children(j.get(item, "attrs"))) {
        if (j.text(attr).contains("non_exhaustive") || j.get(attr, "non_exhaustive") !== 0) {
            return true;
        }
    }
    return false;
}

function union(lib: mut<Library>, doc: Document, homes: Homes, home: Home): boolean {
    const j: borrow<Json> = doc.json;
    const inner = doc.inner(home.item);
    const variants = j.children(j.get(inner, "variants"));
    const name = spelling(home.name);
    let payload = false;
    if (opaque(doc, home.item)) {
        return false;
    }
    for (const id of variants) {
        if (j.field(doc.inner(doc.item(j.text(id))), "kind") !== "plain") {
            payload = true;
        }
    }
    if (!payload) {
        return false;
    }
    const forms = new Forms(doc, homes, inner, name, inner);
    const args = forms.bounds.names.len() === 0 ? "" : "<" + forms.bounds.names.join(", ") + ">";
    let arms: string[] = [];
    let alias = new Item(lib.instance, name, home.path, "");
    for (const id of variants) {
        const row = doc.item(j.text(id));
        const variant = j.field(row, "name");
        const arm = name + "_" + variant;
        arms.push(arm + args);
        let item = new Item(lib.instance, arm, home.path + "::" + variant, "");
        const owner = item.id;
        item.type = true;
        item.text = "export declare class " + arm + forms.bounds.declaration;
        item.whole("category", "owner");
        item.whole("release", "platform");
        lib.add(move(item));
        loans(lib, doc, inner, owner, home.path + "::" + variant);
        payloadFields(lib, forms, row, owner, home.path + "::" + variant);
    }
    alias.requiresTypes(forms.bounds.dependencies);
    alias.text = "export type " + name + forms.bounds.declaration + " = " + arms.join(" | ") + ";";
    lib.add(move(alias));
    return true;
}

function payloadFields(lib: mut<Library>, forms: Forms, row: uint32, owner: string, path: string): void {
    const j: borrow<Json> = forms.doc.json;
    const kind = j.get(forms.doc.inner(row), "kind");
    const tuple = j.get(kind, "tuple");
    let position: uint32 = 0;
    for (const id of j.children(tuple !== 0 ? tuple : j.get(j.get(kind, "struct"), "fields"))) {
        const field = forms.doc.item(j.text(id));
        const value = forms.read(forms.doc.inner(field), "inner");
        const name = tuple === 0 ? j.field(field, "name") : "item" + `${position}`;
        let item = new Item(lib.instance, name, path + "::" + name, owner);
        item.text = name + ": " + value.text + ";";
        item.requiresForm(value);
        item.field = value.text;
        item.reason = value.error;
        lib.add(move(item));
        position += 1;
    }
}

export function wrappers(lib: mut<Library>, homes: mut<Map<string, string>>): void {
    for (const path of ["alloc::boxed::Box", "alloc::rc::Rc", "alloc::sync::Arc", "alloc::borrow::Cow"]) {
        const name = wrapperName(path);
        let used = false;
        for (const item of lib.items) {
            if (item.text.contains(name + "<")) {
                used = true;
                break;
            }
        }
        if (!used) {
            continue;
        }
        const key = lib.instance + "::" + path;
        const owner = homes.get(key);
        if (owner !== null && owner !== lib.module) {
            lib.references.push(new Reference(owner, name, key, false));
            continue;
        }
        homes.set(key, lib.module);
        let item = new Item(lib.instance, name, path, "");
        item.type = true;
        item.text = "export declare class " + name + "<T>";
        item.whole("category", "owner");
        item.whole("release", "platform");
        item.facts.push(new Fact("type", 0, "takes", "any", ""));
        item.facts.push(new Fact("type", 0, "storage", "stored", ""));
        lib.add(move(item));
    }
}

function iterator(lib: mut<Library>, forms: Forms, home: Home, type: string): void {
    const j: borrow<Json> = forms.doc.json;
    const inner = forms.doc.inner(home.item);
    for (const id of j.children(j.get(inner, "impls"))) {
        const impl = forms.doc.inner(forms.doc.item(j.text(id)));
        if (!onType(forms.doc, impl, home.item) || family(forms.doc, j.get(impl, "trait")) !== "Iterator") {
            continue;
        }
        if (j.kind(j.get(impl, "blanket_impl")) !== "null" || j.field(impl, "is_negative") === "true") {
            continue;
        }
        for (const ref of j.children(j.get(impl, "items"))) {
            const row = forms.doc.item(j.text(ref));
            if (j.field(row, "name") !== "Item") {
                continue;
            }
            const element = forms.iteration(j.get(forms.doc.inner(row), "type"));
            let item = new Item(lib.instance, "sequence", home.path + "#sequence", lib.instance + "::" + home.path);
            item.reason = element.error;
            item.requiresTypes(element.dependencies);
            item.link.path = "core::iter::IntoIterator::into_iter";
            item.link.receiver = true;
            item.link.inputs.push("owned<" + type + ">");
            item.link.names.push("this");
            item.link.result = element.text;
            item.link.conversions.push("direct");
            item.link.conversions.push(element.conversion);
            item.whole("failslater", element.itemFailure === "none" ? "no" : "yes");
            item.text = "sequence(this: owned<" + type + ">): " + item.link.result + ";";
            item.operation(false);
            lib.add(move(item));
            return;
        }
    }
}
