import { EnvironmentHome } from "../tree/choices.js";
import type { Type } from "../tree/type.js";
import type { Run } from "../tree/run.js";
import { sliceUnits } from "@platform/strings";
import type { CheckedPayload } from "../tree/statement.js";
import { Authored } from "./files.js";
import { Error, is, type mut, type uint32, type ImplicitlyCopyable } from "@platform/core";
import { numberText } from "./numbers.js";
import { quote } from "./words.js";
import { Literal } from "../tree/literal.js";
import { type Expression, type Global, TextValue, VariantPath } from "../tree/expression.js";
import type { Writer } from "./writer.js";
import type { Id } from "@base/identity/id";
import { concat, decimal } from "../platform/format.js";
import type { RoutineName } from "../tree/routine.js";
import type { Binding } from "../tree/binding.js";
import type { Tree } from "../tree/tree.js";

export function payloadVariant(tree: Tree, label: uint32, id: Id<Binding>): string | null {
    const index = tree.pendingVariants.lookup(label, id.position);
    return index === null ? null : concat(concat("Ts0Payload", decimal(label)), concat("::P", decimal(index)));
}

// The names that a type gives to its loans: one for an address, and one or several for what is inside. 0 has no name.
export class Names implements ImplicitlyCopyable {
    readonly address: uint32;
    readonly content: uint32;
    // The first of several names of the content in Tree.lifetimes.
    readonly several: uint32 | null;

    readonly permanent: boolean;
    readonly inferred: boolean;

    constructor(address: uint32, content: uint32, several: uint32 | null, permanent: boolean, inferred: boolean) {
        this.inferred = inferred;
        this.permanent = permanent;
        this.address = address;
        this.content = content;
        this.several = several;
    }

    // Behind a reference.
    inside(): Names {
        return new Names(this.content, this.content, this.several, this.permanent, this.inferred);
    }

    field(tree: Tree, type: Type): Names {
        const named = this.several;
        const permanent = this.permanent || type.permanent;
        if (named === null || permanent) {
            const name = this.content === 0 ? this.address : this.content;
            return new Names(name, name, null, permanent, this.inferred);
        }
        const inner = type.inner;
        const lent = type.name === "&" || type.name === "&mut";
        const content = lent && inner !== null ? tree.types.at(inner) : type;
        const address: uint32 = lent ? tree.lifetimes.at(named + type.letter - 1) : 0;
        const start = named + type.inside - 1;
        const carries = content.lifetimes !== 0 || content.name === "Option";
        const first: uint32 = carries ? tree.lifetimes.at(start) : 0;
        const several: uint32 | null = content.lifetimes > 1 ? start : null;
        return new Names(address, first, several, false, this.inferred);
    }

    // A value that holds its loan itself has one name for both.
    one(): string {
        return this.permanent ? "'static" : lifetimeName(this.content === 0 ? this.address : this.content);
    }
}

export function namedArguments(tree: Tree, type: Type, names: Names): string {
    const several = names.several;
    if (
        names.inferred &&
        !names.permanent &&
        !type.permanent &&
        names.address === 0 &&
        names.content === 0 &&
        several === null
    ) {
        return "";
    }
    if (several === null || type.lifetimes < 2) {
        return lifetimePrefix(type.lifetimes, names.one());
    }
    let result = "";
    for (let i: uint32 = 0; i < type.lifetimes; i += 1) {
        const name = lifetimeName(tree.lifetimes.at(several + i));
        result = concat(result, concat(i === 0 ? "<" : ", ", name));
    }
    return result;
}

export function lifetimeName(number: uint32): string {
    if (number === 0) {
        return "'_";
    }
    // A second pass through the alphabet adds a numeric suffix. It
    // cannot produce a Rust keyword or collide with a single letter.
    const offset: uint32 = (number - 1) % 26;
    const letter = sliceUnits("abcdefghijklmnopqrstuvwxyz", offset, offset + 1) ?? "a";
    const name = concat("'", letter);
    return number <= 26 ? name : concat(name, decimal((number - 1) / 26 + 1));
}

export function lifetimePrefix(count: uint32, spelling: string | null): string {
    let result = "";
    for (let i: uint32 = 1; i <= count; i += 1) {
        result = concat(result, concat(i === 1 ? "<" : ", ", spelling ?? lifetimeName(i)));
    }
    return result;
}

export function declaredLifetimes(count: uint32): string {
    return count === 0 ? "" : concat(lifetimePrefix(count, null), ">");
}

export function lifetimeArguments(count: uint32, spelling: string): string {
    return count === 0 ? "" : concat(lifetimePrefix(count, spelling), ">");
}

export function binding(tree: Tree, id: Id<Binding>): string {
    if (tree.receiver(id)) {
        return "self";
    }
    const capture = tree.bindings.at(id).capture;
    if (capture !== null) {
        const receiver = binding(tree, capture.receiver);
        return concat(receiver, concat(".field", decimal(capture.position)));
    }
    const source = tree.localName(id);
    if (source !== null && source.authored) {
        return source.word;
    }
    if (tree.liveFlag(id) && !tree.observedName(id)) {
        return concat("_", tree.bindings.at(id).spelling);
    }
    const role = tree.bindings.at(id).role;
    if (role !== null && is<EnvironmentHome>(role) && !tree.observedName(id)) {
        return "_";
    }
    return tree.bindings.at(id).spelling;
}

export function keyPatterns(out: mut<Writer>, tree: Tree, keys: Run<Expression>): void {
    const group = out.parts.begin(out.depth, null);
    for (let i: uint32 = 0; i < keys.count; i += 1) {
        if (i !== 0) {
            out.parts.infix("|");
        }
        keyPattern(out, tree, tree.expressions.item(keys, i));
    }
    out.parts.end(group, "", null);
}

function keyPattern(out: mut<Writer>, tree: Tree, key: Id<Expression> | VariantPath): void {
    if (is<VariantPath>(key)) {
        return pattern(out, key, false);
    }
    const literal = tree.expressionAt(key);
    if (is<TextValue>(literal)) {
        return quote(out, literal.text);
    }
    if (is<Literal>(literal)) {
        return out.text(numberText(literal, false));
    }
    if (is<Global>(literal) && !literal.lazy) {
        return globalName(out, literal);
    }
    throw new Error("Expected a literal pattern");
}

export function payloadBinding(out: mut<Writer>, tree: Tree, row: CheckedPayload): void {
    const tag = row.tag;
    if (tag === null) {
        out.text("Some(");
    } else {
        openVariant(out, tag);
    }
    out.text(binding(tree, row.name));
    if (tag === null) {
        out.text(")");
    } else {
        closeVariant(out, tag);
    }
}

export function pattern(out: mut<Writer>, tag: VariantPath, bind: boolean): void {
    if (tag.path === "") {
        out.text("None");
        return;
    }
    openVariant(out, tag);
    out.text(bind ? tag.word : "_");
    closeVariant(out, tag);
}

export function openVariant(out: mut<Writer>, tag: VariantPath): void {
    if (tag.optional) {
        out.text("Some(");
    }
    out.path(tag.path);
    out.text("(");
}

export function closeVariant(out: mut<Writer>, tag: VariantPath): void {
    out.text(tag.optional ? "))" : ")");
}

export function declarationSite(out: mut<Writer>, word: string): void {
    out.parts.mark(new Authored(out.lineNumber, word, true, false, true));
}

export function origin(out: mut<Writer>, tree: Tree, id: Id<Binding>, declaration: boolean, write: boolean): void {
    const local = tree.localName(id);
    if (local === null || !local.authored || tree.receiver(id) || tree.bindings.at(id).capture !== null) {
        return;
    }
    out.parts.mark(new Authored(out.lineNumber, local.word, declaration, write, false));
}

// The author keeps a name that nothing reads, such as the owner of a value that only has to end.
export function unreadName(tree: Tree, id: Id<Binding>): boolean {
    const name = tree.localName(id);
    return name !== null && name.authored && !tree.observedName(id);
}

export function bindingAttributes(out: mut<Writer>, tree: Tree, id: Id<Binding>): void {
    const source = tree.localName(id);
    if (source === null) {
        return;
    }
    if (tree.receiver(id)) {
        return;
    }
    if (unreadName(tree, id)) {
        out.text("#[allow(unused_variables)]");
        out.line();
    }
    // The author gives a first value that every path replaces before a read.
    if (tree.unreadStart(id)) {
        out.text("#[allow(unused_assignments)]");
        out.line();
    }
}

export function globalName(out: mut<Writer>, row: Global): void {
    if (row.lazy) {
        out.text("(*");
    }
    out.path(row.path);
    if (row.lazy) {
        out.text(")");
    }
}

export function routinePath(out: mut<Writer>, item: RoutineName): void {
    out.path(concat("crate::", concat(item.scope(), concat("::", item.name))));
}

export function typeParameters(tree: Tree, args: Run<Type> | null, initial: string, declares: boolean): string {
    let text = initial;
    if (args !== null) {
        for (let i: uint32 = 0; i < args.count; i += 1) {
            const param = tree.types.at(tree.types.item(args, i));
            const domain = param.constDomain;
            const name =
                declares && domain !== null ? concat("const ", concat(param.name, concat(": ", domain))) : param.name;
            text = concat(text, concat(text === "" ? "<" : ", ", name));
            const requirement = param.requirement;
            if (declares && requirement !== null) {
                text = concat(text, concat(": ", requirement));
            }
        }
    }
    return text === "" ? "" : concat(text, ">");
}

export function sequenceAlias(out: mut<Writer>, tree: Tree, type: Type): boolean {
    const inner = type.inner;
    if (inner === null) {
        return false;
    }
    for (let i: uint32 = 0; i < tree.publicNames.count(); i += 1) {
        const row = tree.publicNames.row(i);
        const value = row.representation;
        if (value === null || value.name !== type.name) {
            continue;
        }
        const element = value.inner;
        if (element !== null && element.same(inner)) {
            out.text(concat("crate::types::", row.name));
            return true;
        }
    }
    return false;
}

export function published(tree: Tree, name: string): string {
    for (let i: uint32 = 0; i < tree.publicNames.count(); i += 1) {
        const row = tree.publicNames.row(i);
        if (name === row.target) {
            return concat("crate::types::", row.name);
        }
    }
    return name;
}
