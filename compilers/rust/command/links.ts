import { attrCname } from "@program/rows/attributes";
import type { ClassLayout } from "@core/storage/layout";
import { Output } from "@command/output/output";
import { rowAt, rowCount } from "@platform/list";
import { Id } from "@base/identity/id";
import { type ExternalKey, ExternalId } from "@core/storage/key";
import { External } from "@program/rows/boundary";
import { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { textOfType } from "@program/types/type-text";
import type { TypeId } from "@types/rows/type-rows";
import { Reader } from "../reader/describe";
import { Link } from "../reader/links";
import { closeLink, closeMember, compareClass, Match } from "../reader/native";
import { ExternalType } from "../src/selection/native";
import { OutputStructs } from "../src/selection/structs";
import { internalCode } from "../src/selection/diagnostic";
import { Selected, selectExports } from "../src/selection/exports";
import { RustOptions } from "../src/selection/options";
import {
    linkApplication,
    linkClass,
    linkField,
    linkTrait,
    linkCloneOn,
    linkMarker,
    linkLoop,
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
        program: Program,
        options: mut<RustOptions>,
        output: mut<Output>,
    ): Selected | null {
        for (let i: uint32 = 0; i < program.externals(); i += 1) {
            const id = program.external(new Id<ExternalKey>(i)).rules.id;
            const link = reader.find(id);
            if (link !== null && (link.immediate === "io" || link.error === "io")) {
                options.links.nativeIo(id);
            }
        }
        const selected = selectExports(program, options);
        if (is<Refusal>(selected)) {
            reportEmission(output, selected);
            return null;
        }
        this.collect(program, selected);
        for (let i: uint32 = 0; i < rowCount(selected.selection.attributes); i += 1) {
            const row = program.attributes.at(rowAt(selected.selection.attributes, i));
            const core = row.core;
            if (core !== null && core.same(attrCname)) {
                const name = program.attributes.text(row);
                if (reader.symbols.has(name)) {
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
            const marker = reader.marker(row.marker);
            if (marker !== null) {
                linkMarker(options, row.marker, marker.path, marker.derive);
            }
        }
        this.types(program, reader, options, output);
        for (let i: uint32 = 0; i < selected.providers.externals.count(); i += 1) {
            const key = selected.providers.externals.at(i);
            const row = program.external(key);
            if (row.rules.effects.runtime !== null) {
                continue;
            }
            const link = reader.find(row.rules.id);
            if (link !== null) {
                const closed = importedMember(program, row, reader, link);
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
                this.classes[known].uses.add(type);
                continue;
            }
            types.set(id, this.classes.count);
            const site = new ExternalType(program, id, layout);
            this.classes.add({ site: site, uses: [type] });
        }
    }

    private types(program: Program, reader: Reader, options: mut<RustOptions>, output: mut<Output>): void {
        for (const entry of this.classes) {
            const site = entry.site;
            const link = reader.find(site.id);
            if (link === null) {
                continue;
            }
            for (const type of entry.uses) {
                const problem = classFields(program, type, link);
                if (!problem.isEmpty) {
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
                for (let j: uint32 = 0; j < link.parameters.count; j += 1) {
                    const at = bound.start.after(link.parameters[j] + ":");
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
            argumentsOfOwner.add(textOfType(program, program.types.argument(owner, i)));
        }
    }
    return move(argumentsOfOwner);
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
        texts.add(textOfType(program, program.at(args, i)));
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
        for (let i: uint32 = 0; i < link.arguments.count; i += 1) {
            const at = bound.start.after(link.arguments[i] + ":");
            if (at !== null) {
                linkActual(options, key.position, i, bound.slice(at));
                break;
            }
        }
    }
    linkApplication(options, program, key.position, link.path);
    if (link.requiresLoop) {
        linkLoop(options, key.position);
    }
    for (const value of link.conversions) {
        linkValue(options, value);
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
        args.add(textOfType(program, program.types.argument(type, i)));
    }
    let fields: { name: string; type: string }[] = [];
    for (let i: uint32 = 0; i < layout.fields.count; i += 1) {
        const field = program.field(program.at(layout.fields, i));
        if (!field.restricted) {
            fields.add({ name: field.name, type: textOfType(program, field.type) });
        }
    }
    return compareClass(link, args, fields);
}
