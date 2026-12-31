import { coversCondition } from "../../source/conditions.js";
import {
    type Item,
    type Items,
    bindingClass,
    bindingConstructor,
    bindingMethod,
    bindingFunction,
    bindingStatic,
} from "../../source/items.js";
import {
    Fails,
    InputThread,
    ProgramThread,
    Keeps,
    Writes,
    Reenters,
    subjectInput,
    subjectReceiver,
    subjectWhole,
} from "../../source/facts.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import { Member } from "../../syntax/nodes/expression.js";
// Resolve the provider separately from the source contract. Resolve class identities before
// comparing any member or function, including one declared earlier than its result class.
import { issueEXTERNAL02 } from "../../diagnostics/codes.js";
import { chargeRelation } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import { routineStaticMethod } from "../../syntax/tokens/declaration-roles.js";
import { ClassValue, Family, NativeValue } from "../../names/declarations/symbol.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import type { ExternalRules, ParameterRule } from "../../source/external.js";
import { AllowedNumber, AllowedText, AllowedTruth, type AllowedValue, type Write } from "../../source/facts.js";
import { Constructor, Field, Routine } from "../../syntax/nodes/declaration.js";
import { externalClass } from "../../syntax/nodes/production.js";
import type { Headers } from "../contracts/completed.js";
import { CallableHeader, ClassHeader } from "../types/publication.js";
import { Sides } from "./counterpart.js";
import { Forms, publicMember } from "./form.js";

function refuse(bindings: Bindings, id: DeclarationId, reports: mut<Reports>): boolean {
    const syntax = bindings.syntax();
    const node = bindings.nativeReference(id) ?? bindings.definition(id);
    const form = syntax.production(node);
    let reason: string | null = null;
    if (is<Member>(form)) {
        let text = createText();
        appendText(text, "No matching static native member for ");
        appendText(text, spelling(syntax, form.receiver.of(node)));
        appendText(text, ".");
        appendText(text, spelling(syntax, form.name.of(node)));
        appendText(text, ".");
        reason = finishText(text);
    }
    reports.report(Finding.hinted(issueEXTERNAL02, syntax.span(node), syntax.span(bindings.nameNode(id)), reason));
    return false;
}

function described(bindings: Bindings, id: DeclarationId): boolean {
    const syntax = bindings.syntax();
    const node = bindings.definition(id);
    const position = syntax.items.placed(node.position);
    return (
        position !== null &&
        syntax.items.at(position).place.start !== null &&
        syntax.fileOf(node).parsed.unit().described()
    );
}

function covers(source: Write, native: Write): boolean {
    if (native.whole()) {
        return source.whole();
    }
    return !native.changes() || source.changes();
}

function sameValue(first: AllowedValue | null, second: AllowedValue | null): boolean {
    if (is<AllowedText>(first)) {
        return is<AllowedText>(second) && first.text === second.text;
    }
    if (is<AllowedNumber>(first)) {
        return is<AllowedNumber>(second) && first.value === second.value;
    }
    return is<AllowedTruth>(first) && is<AllowedTruth>(second) && first.value === second.value;
}

function safeInput(source: ParameterRule, native: ParameterRule): boolean {
    if (native.plain !== source.plain) {
        return false;
    }
    if (!native.sameExecutor(source)) {
        return false;
    }
    if (
        native.byteCount === null
            ? source.byteCount !== null
            : source.byteCount === null || native.byteCount !== source.byteCount
    ) {
        return false;
    }
    const limit = native.bound;
    const bound = source.bound;
    if (limit === null ? bound !== null : bound === null || !limit.same(bound)) {
        return false;
    }
    if (
        native.calls.stated &&
        (!source.calls.stated ||
            (native.calls.later && !source.calls.later) ||
            (native.calls.overlapping && !source.calls.overlapping) ||
            (native.calls.foreign && !source.calls.foreign) ||
            native.calls.kernel !== source.calls.kernel ||
            (native.calls.refusal !== null && source.calls.refusal === null))
    ) {
        return false;
    }
    if (!native.limited()) {
        return true;
    }
    if (!source.limited()) {
        return false;
    }
    for (let i: uint32 = 0; i < source.valueCount(); i += 1) {
        let found = false;
        for (let j: uint32 = 0; j < native.valueCount(); j += 1) {
            if (sameValue(source.value(i), native.value(j))) {
                found = true;
            }
        }
        if (!found) {
            return false;
        }
    }
    return true;
}

// Only the reader's statements are evidence against a separate contract.
// In particular the fallback for an unbound direct call is never a statement.
function permitsReentry(item: Item): boolean {
    for (let i: uint32 = 0; i < item.count(); i += 1) {
        const fact = item.at(i).fact;
        if (is<Reenters>(fact)) {
            return fact.possible;
        }
    }
    return true;
}

function honors(input: ParameterRule, fact: Keeps | Writes): boolean {
    if (is<Keeps>(fact)) {
        return !fact.possible || input.retained;
    }
    return covers(input.normal, fact.success) && covers(input.failure, fact.error);
}

function stated(source: ExternalRules, author: Item, reader: Item): boolean {
    const have = source.effects;
    for (let i: uint32 = 0; i < reader.count(); i += 1) {
        const row = reader.at(i);
        const fact = row.fact;
        if (row.subject.same(subjectWhole)) {
            if (is<InputThread>(fact) || (is<ProgramThread>(fact) && have.independent)) {
                return false;
            }
            if (is<Reenters>(fact) && fact.possible && !permitsReentry(author)) {
                return false;
            }
            if (is<Fails>(fact) && fact.possible) {
                if (fact.name === "fails" && !have.mayFail) {
                    return false;
                }
                if (fact.name === "failslater" && !have.executionMayFail) {
                    return false;
                }
                if (fact.name === "failsclose" && !have.closeMayFail) {
                    return false;
                }
            }
        } else if (is<Keeps | Writes>(fact)) {
            if (row.subject.same(subjectReceiver)) {
                if (source.receiver === null || !honors(source.receiver, fact)) {
                    return false;
                }
            } else if (!honors(source.parameter(row.position), fact)) {
                return false;
            }
        }
    }
    return true;
}

function safe(source: ExternalRules, native: ExternalRules, author: Item, reader: Item): boolean {
    const need = native.effects;
    const have = source.effects;
    if (have.runtime !== null || have.foreign !== null || have.device !== null || have.fixed) {
        return false;
    }
    if (!coversCondition(author.safety(subjectWhole, 0), reader.safety(subjectWhole, 0))) {
        return false;
    }
    if (have.needsExecutor !== need.needsExecutor) {
        return false;
    }
    if (!(have.ends ?? true) && (need.ends ?? true)) {
        return false;
    }
    if (source.parameterCount() !== native.parameterCount()) {
        return false;
    }
    if (!stated(source, author, reader)) {
        return false;
    }
    if (source.receiver === null || native.receiver === null) {
        if (source.receiver !== null || native.receiver !== null) {
            return false;
        }
    } else if (
        !coversCondition(author.safety(subjectReceiver, 0), reader.safety(subjectReceiver, 0)) ||
        !safeInput(source.receiver, native.receiver)
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < source.parameterCount(); i += 1) {
        if (!coversCondition(author.safety(subjectInput, i), reader.safety(subjectInput, i))) {
            return false;
        }
        if (!safeInput(source.parameter(i), native.parameter(i))) {
            return false;
        }
    }
    return true;
}

function equivalent(sides: Sides, id: DeclarationId, target: DeclarationId, forms: mut<Forms>): boolean {
    const source = sides.headers.at(id);
    const reader = sides.headers.at(target);
    if (is<ClassHeader>(source) && is<ClassHeader>(reader)) {
        const a = source.rule;
        const b = reader.rule;
        return (
            a !== null &&
            b !== null &&
            a.category.same(b.category) &&
            a.finish === b.finish &&
            (!a.identity || b.identity) &&
            (!a.equality || b.equality) &&
            forms.parameters(sides, id, target)
        );
    }
    if (!is<CallableHeader>(source) || !is<CallableHeader>(reader)) {
        return false;
    }
    const a = source.external;
    const b = reader.external;
    const items: borrow<Items> = sides.bindings.syntax().items;
    const author = items.placed(sides.bindings.definition(id).position);
    const provider = items.placed(sides.bindings.definition(target).position);
    return (
        a !== null &&
        b !== null &&
        author !== null &&
        provider !== null &&
        safe(sides.headers.rules(a), sides.headers.rules(b), items.at(author), items.at(provider)) &&
        forms.callable(sides, id, target)
    );
}

function candidate(sides: Sides, id: DeclarationId, forms: Forms): Family | null {
    const parent = sides.bindings.parent(id);
    if (parent !== null) {
        const owner = sides.bindings.provider(parent);
        return owner === null ? null : forms.member(sides, owner, id);
    }
    const reference = sides.bindings.nativeReference(id);
    if (reference === null) {
        return null;
    }
    const form = sides.bindings.syntax().production(reference);
    if (is<Member>(form)) {
        const owner = sides.bindings.importedValue(form.receiver.of(reference));
        if (!is<ClassValue>(owner) || !described(sides.bindings, owner.owner)) {
            return null;
        }
        const member = sides.bindings.staticMember(owner.owner, form.name.of(reference));
        if (member === null || !is<Routine>(sides.bindings.syntax().production(sides.bindings.definition(member)))) {
            return null;
        }
        return sides.bindings.siblings(member);
    }
    const value = sides.bindings.importedValue(reference);
    return is<Family>(value) ? value : null;
}

function match(sides: Sides, id: DeclarationId, forms: mut<Forms>): DeclarationId | null {
    forms.native();
    const owner = sides.bindings.provider(id);
    if (owner !== null) {
        return equivalent(sides, id, owner, forms) ? owner : null;
    }
    const family = candidate(sides, id, forms);
    if (family === null) {
        return null;
    }
    let found: DeclarationId | null = null;
    for (let slot: uint32 = 0; slot < family.count(); slot += 1) {
        const target = sides.bindings.overload(family, slot);
        if (!described(sides.bindings, target) || !publicMember(sides.bindings, target)) {
            continue;
        }
        if (!equivalent(sides, id, target, forms)) {
            continue;
        }
        if (found !== null) {
            return null;
        }
        found = target;
    }
    return found;
}

function pairedMember(bindings: Bindings, id: DeclarationId): boolean {
    const owner = bindings.parent(id);
    if (owner === null || bindings.provider(owner) === null) {
        return false;
    }
    const data = bindings.syntax().production(bindings.definition(id));
    return is<Constructor | Routine>(data);
}

// A shape has no source-level type. Match only the ABI facts supplied
// by the reader, before publishing any external id.
function nativeCallable(
    bindings: mut<Bindings>,
    headers: Headers,
    id: DeclarationId,
    owner: uint32 | null,
    reference: uint32 | null,
): boolean {
    const syntax = bindings.syntax();
    const data = syntax.production(bindings.definition(id));
    let kind = bindingFunction;
    let target = reference;
    const slots = syntax.items.slots;
    let receiver: ClassHeader | null = null;
    if (is<Constructor>(data)) {
        if (owner === null) {
            return false;
        }
        kind = bindingConstructor;
        target = syntax.items.nativeMember(owner, "constructor", false);
    } else if (is<Routine>(data)) {
        if (owner !== null) {
            let shared = data.modifiers.role.same(routineStaticMethod);
            if (!shared && slots !== null) {
                const parent = bindings.parent(id);
                const header = parent === null ? null : headers.at(parent);
                if (
                    is<ClassHeader>(header) &&
                    header.rule !== null &&
                    slots.explicitReceiver(header.rule.category, header.rule.runtime)
                ) {
                    receiver = header;
                    shared = true;
                }
            }
            kind = shared ? bindingStatic : bindingMethod;
            target = syntax.items.nativeMember(owner, spelling(syntax, bindings.nameNode(id)), shared);
        } else {
            const site = bindings.nativeReference(id);
            if (site !== null) {
                const form = syntax.production(site);
                if (is<Member>(form)) {
                    if (reference === null) {
                        return false;
                    }
                    kind = bindingStatic;
                    target = syntax.items.nativeMember(reference, spelling(syntax, form.name.of(site)), true);
                }
            }
        }
    } else {
        return false;
    }
    if (target === null) {
        return false;
    }
    const source = headers.at(id);
    if (!is<CallableHeader>(source) || source.external === null) {
        return false;
    }
    const types = headers.types();
    const signature = source.signature;
    const count = types.parameterCount(signature);
    let arity = count;
    if (slots !== null) {
        if (receiver !== null) {
            const access = source.receiver;
            if (access === null) {
                return false;
            }
            arity += 1;
            if (types.nativeKey(receiver.type, access.local(), slots)) {
                arity += 1;
            }
        }
        for (let position: uint32 = 0; position < count; position += 1) {
            const input = types.input(signature, position);
            if (types.nativeKey(input.type, input.access.local(), slots)) {
                arity += 1;
            }
        }
        if (types.nativeKey(types.resultType(signature), types.resultBinding(signature).access, slots)) {
            arity += 1;
        }
    }
    if (headers.rules(source.external).effects.needsExecutor) {
        arity += 1;
    }
    const selected = syntax.items.nativeForm(target, arity);
    if (selected === null || !syntax.items.binding(selected).kind.same(kind)) {
        return false;
    }
    bindings.bindNative(id, selected);
    return true;
}

function nativeReference(bindings: Bindings, id: DeclarationId): uint32 | null {
    const ref = bindings.nativeReference(id);
    if (ref === null) {
        return null;
    }
    const form = bindings.syntax().production(ref);
    const value = bindings.importedValue(is<Member>(form) ? form.receiver.of(ref) : ref);
    return is<NativeValue>(value) ? value.position : null;
}

export function bindProviders(bindings: mut<Bindings>, headers: mut<Headers>, reports: mut<Reports>): boolean {
    if (!bindings.hasReferences()) {
        return true;
    }
    const count = bindings.count();
    if (
        !reports.admitWork(
            chargeRelation,
            count,
            bindings.syntax().span(bindings.definition(bindings.declarationAt(0))),
        )
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const id = bindings.declarationAt(i);
        const ref = bindings.nativeReference(id);
        if (ref === null || !externalClass(bindings.syntax().production(bindings.definition(id)))) {
            continue;
        }
        if (is<Member>(bindings.syntax().production(ref))) {
            return refuse(bindings, id, reports);
        }
        const value = bindings.importedValue(ref);
        if (is<NativeValue>(value)) {
            if (!bindings.syntax().items.binding(value.position).kind.same(bindingClass)) {
                return refuse(bindings, id, reports);
            }
            bindings.bindNative(id, value.position);
            continue;
        }
        if (!is<ClassValue>(value) || !described(bindings, value.owner)) {
            return refuse(bindings, id, reports);
        }
        bindings.provide(id, value.owner);
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const id = bindings.declarationAt(i);
        if (bindings.boundNative(id) !== null) {
            continue;
        }
        const parent = bindings.parent(id);
        const owner = parent === null ? null : bindings.boundNative(parent);
        // Class storage is checked by checkFields. A field has no callable provider.
        if (owner !== null && is<Field>(bindings.syntax().production(bindings.definition(id)))) {
            continue;
        }
        const reference = nativeReference(bindings, id);
        if (owner !== null || reference !== null) {
            if (!nativeCallable(bindings, headers, id, owner, reference)) {
                return refuse(bindings, id, reports);
            }
            continue;
        }
        if (bindings.nativeReference(id) === null && !pairedMember(bindings, id)) {
            continue;
        }
        let forms = new Forms(reports);
        const target = match(new Sides(bindings, headers), id, forms);
        const excluded = target !== null && forms.excluded(bindings, headers) !== null;
        if (reports.stopped()) {
            return false;
        }
        if (target === null || excluded) {
            return refuse(bindings, id, reports);
        }
        if (bindings.provider(id) === null) {
            bindings.provide(id, target);
        }
    }
    return true;
}
