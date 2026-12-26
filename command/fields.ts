import type { Program } from "@program/rows/program";
import { siteOf, type SourceSite } from "@program/targets/refusal";
import type { TypeId } from "@types/rows/type-rows";
import { kindArray, kindList, kindUnknown } from "@types/domains/domains";
import type { ClassLayout, Field } from "@core/storage/layout";
import type { Output } from "@command/output/output";
import { join } from "node:path";
import { inspectFields } from "../libraries/packages/assets";
import { referenceVersion, targetFramework } from "../libraries/packages/sdk";
import { runtime } from "../libraries/tool";
import { fieldAt, opaqueValue } from "../src/layout/class";
import { transport } from "../src/selection/arguments";
import type { OutputNames } from "../src/selection/names";
import type { Providers } from "./providers";

function spelling(program: Program, names: OutputNames, id: TypeId): string {
    const kind = program.types.kind(id);
    if (kind.same(kindUnknown)) return "object";
    const scalar = transport(program, id);
    if (scalar !== null) return scalar.keyword === "Text" ? "string" : scalar.keyword;
    if (kind.same(kindList) || kind.same(kindArray)) {
        const item = spelling(program, names, program.types.argument(id, 0));
        return item.isEmpty ? "" : item + "[]";
    }
    const row: borrow<ClassLayout | null> = program.rows.classLayout(id);
    if (row === null) return "";
    const owner = names.owners.get(program.site(row.origin).module.position);
    if (owner === null) return "";
    let args: string[] = [];
    for (let i: uint32 = 0; i < program.types.argumentCount(id); i += 1) {
        const arg = spelling(program, names, program.types.argument(id, i));
        if (arg.isEmpty) return "";
        args.add(arg);
    }
    const name = owner + ".@" + row.name;
    return args.count === 0 ? name : name + "<" + args.join(", ") + ">";
}

export class FieldChecks {
    paths: Set<string>;
    types: TypeId[];
    named: Set<uint32>;
    private rows: string[];
    private sites: SourceSite[];
    private labels: string[];

    constructor() {
        this.paths = new Set<string>();
        this.types = [];
        this.named = new Set<uint32>();
        this.rows = [];
        this.sites = [];
        this.labels = [];
    }

    private add(this: mut<FieldChecks>, program: Program, names: OutputNames, id: TypeId): void {
        const row: borrow<ClassLayout | null> = program.rows.classLayout(id);
        if (row === null) return;
        const owner = spelling(program, names, id);
        if (owner.isEmpty) return;
        if (opaqueValue(program, id)) {
            this.rows.add(owner + "\t\t" + owner + "\tvalue");
            this.sites.add(siteOf(program, row.origin));
            this.labels.add(row.name);
            return;
        }
        const category = row.form.category;
        const tuple = category !== null && category.called("value") && !this.named.has(id.position)
            && row.fields.count >= 2 && row.fields.count <= 7;
        for (let i: uint32 = 0; i < row.fields.count; i += 1) {
            const field: borrow<Field> = fieldAt(program, id, i);
            if (field.restricted) continue;
            const expected = spelling(program, names, field.type);
            if (expected.isEmpty) continue;
            this.rows.add(owner + "\t" + field.name + "\t" + expected + "\t" + (tuple ? "tuple" : "named"));
            this.sites.add(siteOf(program, field.origin ?? row.origin));
            this.labels.add(row.name + "." + field.name);
        }
    }

    check(this: mut<FieldChecks>, program: Program, names: OutputNames, providers: Providers, output: mut<Output>): boolean {
        let seen = new Set<uint32>();
        for (let i: uint32 = 0; i < this.types.count; i += 1) {
            const id = this.types[i];
            if (seen.add(id.position)) this.add(program, names, id);
        }
        if (this.rows.count === 0) return true;
        let paths: string[] = [];
        for (const path of this.paths) paths.add(path);
        const source = join(runtime(), "inspection", "Fields.cs");
        const reference = join(join(providers.packRoot, "Microsoft.NETCore.App.Ref", referenceVersion), "ref", targetFramework);
        try {
            const messages = inspectFields(providers.tools, reference, source, paths, this.rows);
            if (messages.count !== this.rows.count) throw new Error("Incomplete SDK field report.");
            let valid = true;
            for (let i: uint32 = 0; i < messages.count; i += 1) {
                if (messages[i].isEmpty) continue;
                const at = this.sites[i];
                output.refuseAt(at.instance, at.source, at.start, "CSHARP_LINK", this.labels[i] + ": " + messages[i]);
                valid = false;
            }
            return valid;
        } catch (error) {
            const at = this.sites[0];
            output.refuseAt(at.instance, at.source, at.start, "CSHARP_LINK", "Cannot inspect native fields. " + error.message);
            return false;
        }
    }
}
