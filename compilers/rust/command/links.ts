import { type Assembly } from "@program/rows/program";
import { attrCname } from "@program/rows/attributes";
import type { ClassLayout } from "@core/storage/layout";
import { Output } from "@command/output/output";
import { rowAt, rowCount } from "@platform/list";
import { Id } from "@base/identity/id";
import { type ExternalKey, ExternalId } from "@core/storage/key";
import { External } from "@program/rows/boundary";
import { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { optionalPayload } from "@program/types/type-contents";
import { kindBoolean, kindCallable, kindSlice, kindUnion } from "@types/domains/domains";
import { pointerClass } from "../src/layout/class";
import { textOfType } from "@program/types/type-text";
import type { TypeId } from "@types/rows/type-rows";
import { Reader } from "../reader/describe";
import { Link } from "../reader/links";
import { closeLink, closeMember, compareClass, compareFunction, Declared, Match, renamed } from "../reader/native";
import { ExternalType } from "../src/selection/native";
import { OutputStructs } from "../src/selection/structs";
import { internalCode } from "../src/selection/diagnostic";
import { Selected, selectExports } from "../src/selection/exports";
import { workerContract } from "../src/selection/once";
import { RustOptions } from "../src/selection/options";
import {
    linkApplication,
    linkClass,
    linkField,
    linkTrait,
    linkCloneOn,
    linkMarker,
    linkActual,
    linkBound,
    linkValue,
    linkNeeds,
} from "../src/index";

export function reportEmission(output: mut<Output>, reason: Refusal): void {
    const site = reason.site;
    if (reason.code === internalCode) {
        if (site === null) {
            output.fail(reason.message);
        } else {
            output.fail(`${reason.message} at ${site.instance}/${site.source} (offset ${site.start})`);
        }
    } else if (site === null) {
        output.refuse(reason.code, reason.message);
    } else {
        output.refuseAt(site.instance, site.source, site.start, reason.code, reason.message);
    }
}

export class Bindings {
    private classes: { site: ExternalType; uses: TypeId[] }[];

    constructor() {
        this.classes = [];
    }

    prepare(
        this: mut<Bindings>,
        reader: Reader,
        assembly: mut<Assembly>,
        options: mut<RustOptions>,
        output: mut<Output>,
    ): Selected | null {
        const selected = selectExports(assembly, options);
        const program: borrow<Program> = assembly.program;
        if (is<Refusal>(selected)) {
            reportEmission(output, selected);
            return null;
        }
        this.collect(program, selected);
        for (let i: uint32 = 0; i < rowCount(selected.selection.facts.attributes); i += 1) {
            const row = program.attributes.at(rowAt(selected.selection.facts.attributes, i));
            const core = row.core;
            if (core !== null && core.same(attrCname)) {
                const name = program.attributes.text(row);
                if (reader.symbols.contains(name)) {
                    const site = siteOf(program, row.site);
                    output.refuseAt(
                        site.instance,
                        site.source,
                        site.start,
                        "RUST_ATTRIBUTE",
                        "Native Rust already exports the C symbol " + name,
                    );
                }
            }
            if (!row.library) {
                continue;
            }
            const missing = reader.missingEdge(row.marker);
            if (missing !== null) {
                const site = siteOf(program, row.site);
                output.refuseAt(site.instance, site.source, site.start, "RUST_LINK", missing);
                return null;
            }
            const marker = reader.marker(row.marker);
            if (marker !== null) {
                linkMarker(options, row.marker, marker.path, marker.derive);
            }
        }
        this.types(program, reader, options, output);
        if (output.refusals.len() !== 0) {
            return null;
        }
        const driver = selected.selection.facts.driver.executor;
        const executor = driver === null ? "" : rustText(program, reader, driver);
        for (let i: uint32 = 0; i < selected.providers.externals.count(); i += 1) {
            const key = selected.providers.externals.at(i);
            const row = program.external(key);
            if (row.rules.effects.runtime !== null) {
                continue;
            }
            const missing = reader.missingEdge(row.rules.id);
            if (missing !== null) {
                const site = siteOf(program, row.origin);
                output.refuseAt(site.instance, site.source, site.start, "RUST_LINK", missing);
                return null;
            }
            const link = reader.find(row.rules.id);
            if (link !== null) {
                let closed = closedBinding(program, row, reader, link);
                const chosen: borrow<Link | null> = closed.link;
                const issue =
                    chosen === null || !row.rules.id.endsWith("#binding")
                        ? ""
                        : compareFunction(chosen, declaration(program, row, reader), executor);
                if (!issue.isEmpty()) {
                    closed = new Match(null, issue);
                }
                supply(options, program, key, closed, output);
            }
        }
        return move(selected);
    }

    private collect(this: mut<Bindings>, program: Program, selection: Selected): void {
        const selected: borrow<OutputStructs> = selection.structs;
        let types = new Map<string, uint32>();
        for (let i: uint32 = 0; i < selected.types.count(); i += 1) {
            const type = selected.types.at(i);
            const layout: borrow<ClassLayout | null> = program.classLayout(type);
            if (layout === null || layout.form.runtime !== null) {
                continue;
            }
            const id = layout.form.external;
            if (id === null) {
                continue;
            }
            const known = types.get(id);
            if (known !== null) {
                this.classes[known].uses.push(type);
                continue;
            }
            types.set(id, this.classes.len());
            const site = new ExternalType(program, id, layout);
            this.classes.push({ site: site, uses: [type] });
        }
    }

    private types(program: Program, reader: Reader, options: mut<RustOptions>, output: mut<Output>): void {
        for (const entry of this.classes) {
            const site = entry.site;
            const missing = reader.missingEdge(site.id);
            if (missing !== null) {
                output.refuseAt(site.instance, site.source, site.start, "RUST_LINK", missing);
                return;
            }
            const link = reader.find(site.id);
            if (link === null) {
                continue;
            }
            for (const type of entry.uses) {
                const problem = classFields(program, type, link);
                if (!problem.isEmpty()) {
                    output.refuseAt(site.instance, site.source, site.start, "RUST_LINK", problem);
                    return;
                }
            }
            linkClass(options, site.id, link.path);
            for (const index of link.cloneOn) {
                linkCloneOn(options, site.id, index);
            }
            for (const trait of link.traits) {
                linkTrait(options, site.id, trait);
            }
            for (const field of link.fields) {
                linkField(options, site.id, field.source, field.native, field.storage);
            }
            for (const bound of link.bounds) {
                for (let j: uint32 = 0; j < link.parameters.len(); j += 1) {
                    const at = bound.start().after(link.parameters[j] + ":");
                    if (at !== null) {
                        linkBound(options, site.id, j, bound.slice(at));
                    }
                }
            }
        }
    }
}

function ownerArguments(program: Program, row: External): string[] {
    const owner = row.application.owner;
    let argumentsOfOwner: string[] = [];
    if (owner !== null) {
        for (let i: uint32 = 0; i < program.types.argumentCount(owner); i += 1) {
            argumentsOfOwner.push(textOfType(program, program.types.argument(owner, i)));
        }
    }
    return move(argumentsOfOwner);
}

// A file declaration binds the Rust function once. Its checked inputs
// select among the same alternatives the reader offered to ordinary imports.
function closedBinding(program: Program, row: External, reader: Reader, link: Link): Match {
    let primary = importedMember(program, row, reader, link);
    if (link.addressForms.len() === 0 || primary.link === null) {
        return move(primary);
    }
    if (addressInputs(program, row, primary.link)) {
        return move(primary);
    }
    for (const id of link.addressForms) {
        const alternative = reader.find(id);
        if (alternative === null) {
            continue;
        }
        let candidate = importedMember(program, row, reader, alternative);
        if (candidate.link !== null && addressInputs(program, row, candidate.link)) {
            return move(candidate);
        }
    }
    return new Match(null, link.path + ": no matching native address or range for the declared inputs");
}

// A class that stands for a Rust type has the name of that type in the text.
function rustText(program: Program, reader: Reader, type: TypeId): string {
    let names = new Map<string, string>();
    let work: TypeId[] = [type];
    let next = work.pop();
    while (next !== null) {
        const layout: borrow<ClassLayout | null> = program.classLayout(next);
        const id = layout === null ? null : layout.form.external;
        const link = id === null ? null : reader.find(id);
        if (layout !== null && link !== null) {
            const parts = link.path.split("::");
            names.set(layout.name, parts[parts.len() - 1]);
        }
        const kind = program.types.kind(next);
        if (kind.same(kindUnion)) {
            for (let i: uint32 = 0; i < program.types.alternativeCount(next); i += 1) {
                work.push(program.types.alternative(next, i));
            }
        } else if (kind.same(kindCallable)) {
            work.push(program.types.resultType(next));
            for (let i: uint32 = 0; i < program.types.parameterCount(next); i += 1) {
                work.push(program.types.parameterType(next, i));
            }
        } else if (program.types.applied(next)) {
            for (let i: uint32 = 0; i < program.types.argumentCount(next); i += 1) {
                work.push(program.types.argument(next, i));
            }
        }
        next = work.pop();
    }
    return renamed(textOfType(program, type), names);
}

function declaration(program: Program, row: External, reader: Reader): Declared {
    const signature = row.signature;
    const content = signature.content;
    const text = rustText(program, reader, signature.result);
    let declared = new Declared(content.owned() ? text : content.mutable() ? `mut<${text}>` : `borrow<${text}>`);
    for (let i: uint32 = 0; i < signature.inputs.count; i += 1) {
        const input = program.input(program.at(signature.inputs, i));
        const type = rustText(program, reader, input.type);
        const kind = program.types.kind(optionalPayload(program, input.type) ?? input.type);
        // Rust takes a number or a boolean by value in either mode.
        const scalar = kind.numeric() || kind.same(kindBoolean);
        declared.inputs.push(
            input.content.mutable() ? `mut<${type}>` : input.content.owned() && !scalar ? `owned<${type}>` : type,
        );
    }
    return move(declared);
}

function addressInputs(program: Program, row: External, link: Link): boolean {
    const inputs = row.signature.inputs;
    if (link.inputs.len() < inputs.count) {
        return false;
    }
    for (let i: uint32 = 0; i < inputs.count; i += 1) {
        const input = program.input(program.at(inputs, i));
        const type = input.type;
        const conversion = link.conversions[i];
        const expected = link.inputs[i];
        if (conversion === "raw-output") {
            continue;
        }
        const payload = optionalPayload(program, type);
        const pointer = payload ?? type;
        if (pointerClass(program, pointer)) {
            const element = textOfType(program, program.types.argument(pointer, 0));
            const suffix = payload === null ? "" : " | null";
            if (expected !== "Pointer<" + element + ">" + suffix) {
                return false;
            }
        } else if (
            conversion === "raw-address" ||
            conversion === "raw-const" ||
            conversion === "raw-result" ||
            conversion === "raw-constant"
        ) {
            return false;
        } else if (conversion === "raw-read" || conversion === "raw-write") {
            if (!program.types.kind(type).same(kindSlice) || input.content.mutable() !== (conversion === "raw-write")) {
                return false;
            }
            const range = "Slice<" + textOfType(program, program.types.argument(type, 0)) + ">";
            if (expected !== (input.content.mutable() ? "mut<" + range + ">" : range)) {
                return false;
            }
        } else if (program.types.kind(type).same(kindSlice) && (conversion === "&" || conversion === "&mut")) {
            return false;
        }
    }
    return true;
}

function importedMember(program: Program, row: External, reader: Reader, link: Link): Match {
    const owner = row.application.owner;
    const params = actuals(program, row);
    if (owner === null || program.types.argumentCount(owner) === 0) {
        return closeLink(link, params);
    }
    const layout: borrow<ClassLayout | null> = program.classLayout(owner);
    const id = layout === null ? null : layout.form.external;
    const typeLink = id === null ? null : reader.find(id);
    if (typeLink === null) {
        return new Match(null, link.path + ": missing generic owner");
    }
    return closeMember(link, params, typeLink, ownerArguments(program, row));
}

function actuals(program: Program, row: External): string[] {
    const args = row.application.actuals;
    let texts: string[] = [];
    for (let i: uint32 = 0; i < args.count; i += 1) {
        texts.push(textOfType(program, program.at(args, i)));
    }
    return move(texts);
}

function duringOnly(row: External, index: uint32): boolean {
    const rule = row.rules.input(index);
    return rule.calls.stated && !rule.calls.later && !rule.retained;
}

function supply(
    options: mut<RustOptions>,
    program: Program,
    key: ExternalId,
    matched: Match,
    output: mut<Output>,
): void {
    const link: borrow<Link | null> = matched.link;
    if (link === null) {
        const site = siteOf(program, program.external(key).origin);
        output.refuseAt(site.instance, site.source, site.start, "RUST_LINK", matched.error);
        return;
    }
    for (const index of link.requiresDuring) {
        const row = program.external(key);
        if (duringOnly(row, index)) {
            continue;
        }
        const site = siteOf(program, row.origin);
        output.refuseAt(
            site.instance,
            site.source,
            site.start,
            "RUST_LINK",
            "A retained native callback needs an explicit 'static bound",
        );
        return;
    }
    for (const bound of link.bounds) {
        for (let i: uint32 = 0; i < link.arguments.len(); i += 1) {
            const at = bound.start().after(link.arguments[i] + ":");
            if (at !== null) {
                linkActual(options, key.position, i, bound.slice(at));
                break;
            }
        }
    }
    const external = program.external(key);
    const count = external.signature.inputs.count;
    const caller = external.rules.effects.needsExecutor;
    if (caller && (link.conversions.len() !== count + 2 || link.conversions[count] !== "&")) {
        const origin = siteOf(program, external.origin);
        output.refuseAt(
            origin.instance,
            origin.source,
            origin.start,
            "RUST_LINK",
            "The caller executor must be the last shared reference before the result",
        );
        return;
    }
    linkApplication(options, program, key.position, link.path);
    // The adapter adds the caller's executor after the last declared input.
    for (let input: uint32 = 0; input < link.conversions.len(); input += 1) {
        if (!caller || input !== count) {
            const form = link.conversions[input];
            if (form === "send-once") {
                linkValue(options, workerContract(external, input) ? "worker" : "FnOnce(direct)");
            } else {
                linkValue(options, form);
            }
        }
    }
    linkNeeds(options, link.immediate, link.waits ? link.error : null, null, link.unsafe ? "unsafe" : "safe");
}

function classFields(program: Program, type: TypeId, link: Link): string {
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    if (layout === null || layout.fields.count === 0) {
        return "";
    }
    let args: string[] = [];
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        args.push(textOfType(program, program.types.argument(type, i)));
    }
    let fields: { name: string; type: string }[] = [];
    for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
        const field = program.field(program.at(layout.fields, i));
        if (!field.restricted) {
            fields.push({ name: field.name, type: textOfType(program, field.type) });
        }
    }
    return compareClass(link, args, fields);
}
