import type { Link } from "../src/selection/links";
import type { CSharpProject } from "../src/project/emission";
import type { Adapter, Transport } from "../src/tree/binding";
import type { Program } from "@program/rows/program";
import { siteOf, type SourceSite } from "@program/targets/refusal";
import type { TypeId } from "@types/rows/type-rows";
import { kindArray, kindList, kindUnknown } from "@types/domains/domains";
import type { ClassLayout, Field } from "@core/storage/layout";
import type { Output } from "@command/output/output";
import { isFile } from "@command/package/sources";
import { realpathSync } from "node:fs";
import { quoted } from "@command/output/json";
import { holds } from "@command/settings/paths";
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
    const row: borrow<ClassLayout | null> = program.classLayout(id);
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

// The transport table has already selected each legal conversion. Preserve
// its alternatives, tuple nesting and writable modes for symbol comparison.
function nativeType(adapter: Adapter, slot: Transport): string {
    const product = slot.product;
    if (product !== null) {
        let members: string[] = [];
        for (const field of adapter.products[product]) members.add(nativeType(adapter, field));
        return "(" + members.join(", ") + ")";
    }
    if (slot.conversion === "TextInput") return "string|System.ReadOnlySpan<char>";
    if (slot.conversion === "ByteInput") return "byte[]|System.ReadOnlySpan<byte>";
    if (slot.conversion === "Delegates") return slot.native + "[]";
    if (slot.conversion === "DelegateRecord") return "System.ValueTuple<" + slot.native + ">";
    if (slot.conversion === "Fields" || slot.conversion === "ref ") {
        return slot.native.startsWith("&") ? slot.native : "&" + slot.native;
    }
    return slot.native;
}

function contract(adapter: Adapter): string {
    const instance = adapter.access === "instance";
    const construct = adapter.name.startsWith("new ");
    const receiver = instance ? adapter.inputs[0].native : construct ? adapter.result.native : "";
    let result = nativeType(adapter, adapter.result);
    if (result === "tuple") {
        let parts: string[] = [];
        for (const item of adapter.outputs) parts.add(nativeType(adapter, item.transport));
        result = "(" + parts.join(", ") + ")";
    }
    let fields: string[] = [receiver, adapter.name, result, instance ? "instance" : construct ? "new" : "static"];
    for (let i: uint32 = instance ? 1 : 0; i < adapter.inputs.count; i += 1) {
        fields.add(nativeType(adapter, adapter.inputs[i]));
    }
    for (const value of adapter.values) fields.add("uint");
    if (!adapter.elementPolicy.isEmpty) {
        fields.add("function-pointer");
        fields.add("function-pointer");
    }
    return fields.join("\t");
}

export class FieldChecks {
    private declarations: string;
    private evaluations: string[];
    private paths: string[];
    private seen: Set<string>;
    types: TypeId[];
    named: Set<uint32>;
    private rows: string[];
    private sites: SourceSite[];
    private labels: string[];

    constructor() {
        this.declarations = "";
        this.evaluations = [];
        this.paths = [];
        this.seen = new Set<string>();
        this.types = [];
        this.named = new Set<uint32>();
        this.rows = [];
        this.sites = [];
        this.labels = [];
    }

    file(this: mut<FieldChecks>, path: string, space: string, at: SourceSite): void {
        if (!this.seen.add(realpathSync(path))) return;
        if (!space.isEmpty) {
            this.rows.add(`${this.paths.count}\t\t${space}\tnamespace`);
            this.sites.add(at);
            this.labels.add(path);
        }
        this.paths.add(realpathSync(path));
    }

    // SDK projects may split one supplier class across several Compile items.
    include(this: mut<FieldChecks>, providers: Providers, generated: string, output: mut<Output>): void {
        if (this.paths.count === 0) return;
        for (const scope of providers.parts) {
            let inputs: string[] = [];
            for (const path of scope.value.files) {
                if (holds(generated, path)) continue;
                output.uses(path);
                const actual = realpathSync(path);
                inputs.add(quoted(actual));
                if (!this.seen.add(actual)) continue;
                this.paths.add(actual);
            }
            this.evaluations.add(scope.value.describe(scope.key, inputs));
        }
    }

    operations(this: mut<FieldChecks>, program: Program, project: CSharpProject): void {
        // Closed provider arguments can nest runtime carriers around generated ones.
        if (project.adapters.count !== 0) {
            for (const name of project.runtime) this.paths.add(join(runtime(), name));
        }
        for (const file of project.files) {
            if (file.path === "generated/Types0.cs") this.declarations = file.text;
        }
        for (let i: uint32 = 0; i < project.bindings.count; i += 1) {
            const binding: borrow<Link> = project.bindings[i];
            const row = program.external(binding.key);
            if (row.rules.described || row.rules.effects.runtime !== null || row.rules.effects.foreign !== null || row.rules.effects.foreignModule !== null) continue;
            this.rows.add(contract(project.adapters[i]));
            this.sites.add(binding.site);
            this.labels.add(row.name);
        }
    }

    private add(this: mut<FieldChecks>, program: Program, names: OutputNames, id: TypeId): void {
        const row: borrow<ClassLayout | null> = program.classLayout(id);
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
            const field: Field = fieldAt(program, id, i);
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
        const sdk = providers.sdk;
        if (sdk === null) throw new Error("Missing SDK evaluation");
        const assembly = join(runtime(), "inspection", "Fields.dll");
        if (!isFile(assembly)) {
            output.refuse("CSHARP_PROJECT", "Missing " + assembly + ". Reinstall the C# command or set TSONIC_CSHARP_RUNTIME to a prepared runtime.");
            return false;
        }
        output.uses(assembly);
        const reference = join(join(sdk.root, "Microsoft.NETCore.App.Ref", referenceVersion), "ref", targetFramework);
        try {
            // Frame the generated declarations separately from the line-oriented contracts.
            let input: string[] = [this.evaluations.join("\u0000") + "\u0000" + this.declarations + "\u0000"];
            for (const row of this.rows) input.add(row);
            const messages = inspectFields(sdk.tools, reference, assembly, this.paths, input);
            if (messages.count !== this.rows.count) throw new Error("Incomplete SDK declaration report.");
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
            output.refuseAt(at.instance, at.source, at.start, "CSHARP_LINK", "Cannot inspect native declarations. " + error.message);
            return false;
        }
    }
}
