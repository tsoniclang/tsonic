import { domainBFloat16 } from "@names/declarations/standard";
import type { ModuleRequest } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { Refusal, siteOf } from "@program/targets/refusal";
import { optionalPayload } from "@program/types/type-contents";
import { kindList, kindNever, kindSlice, kindTask, kindUnknown } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { Reader, Library } from "../libraries/describe";
import { scalar } from "../libraries/forms";
import { locate } from "../libraries/find";
import type { Item } from "../libraries/links";
import { metadata, transport } from "../src/selection/arguments";
import { type OutputNames, type Supplier } from "../src/selection/names";
import { identifier } from "../src/layout/platform";
import { assemblySupplier } from "./native";

// Compare types in the reader's own namespace. A projected alias is
// available only after checking the defining assembly and declaration.
class Projection {
    readonly program: borrow<Program, program>;
    readonly request: borrow<ModuleRequest, request>;
    readonly reader: borrow<Reader, reader>;
    readonly space: string;
    constructor(program: Program, request: ModuleRequest, reader: Reader, space: string) {
        this.program = program;
        this.request = request;
        this.reader = reader;
        this.space = space;
    }

    private imported(type: TypeId): string | null {
        const row = this.program.classForm(type);
        if (row === null) return null;
        const external = row.external;
        if (external === null) return null;
        if (external === "net11.0::System.Array::ClrArray") return "ClrArray";
        const parts = external.split("::");
        if (parts.count !== 2) return null;
        const index = locate(this.reader.assemblies, parts[1]);
        if (index === null || this.reader.assemblies.rows[index].id !== parts[0]) return null;
        return this.reader.assemblies.spellings.name(this.space, parts[1]);
    }

    form(type: TypeId): string | null {
        const slot = this.request.parameter(this.program.types, type);
        if (slot !== null) return `M${slot}`;
        const kind = this.program.types.kind(type);
        if (kind.same(kindUnknown)) return "Unknown";
        if (kind.same(kindNever)) return "never";
        const plain = transport(this.program, type);
        if (plain !== null) return scalar(metadata(plain));
        const payload = optionalPayload(this.program, type);
        if (payload !== null) {
            const part = this.form(payload);
            return part === null ? null : part + " | null";
        }
        if (kind.same(kindList)) {
            const element = this.form(this.program.types.argument(type, 0));
            return element === null ? null : element + "[]";
        }
        const head = kind.same(kindSlice) ? "Slice" : kind.same(kindTask) ? "Task" : this.imported(type);
        if (head === null) return null;
        let args: string[] = [];
        for (let i: uint32 = 0; i < this.program.types.argumentCount(type); i += 1) {
            const part = this.form(this.program.types.argument(type, i));
            if (part === null) return null;
            args.add(part);
        }
        return args.count === 0 ? head : head + "<" + args.join(", ") + ">";
    }

    // The CLR reader omits constrained methods. An unrestricted native
    // slot still needs a representable argument for every source instance.
    valid(): boolean {
        if (!this.program.types.resultBinding(this.request.signature).access.value()) return false;
        for (let i: uint32 = 0; i < this.request.arity; i += 1) {
            if (this.request.number(this.program.types, i, domainBFloat16) ?? true) return false;
        }
        return true;
    }

    private match(type: TypeId, form: string, fixed: mut<(TypeId | null)[]>): boolean {
        const actual = this.form(type);
        if (actual === null) return false;
        if (fixed.count === 0) return actual === form;
        for (let i: uint32 = 0; i < fixed.count; i += 1) {
            if (form !== `M${i}`) continue;
            const previous = fixed[i];
            if (previous !== null) return previous.same(type);
            if (optionalPayload(this.program, type) !== null || actual.endsWith("[]") || actual.startsWith("Slice<") ||
                actual.startsWith("Task<") || actual === "void" || actual === "never") return false;
            fixed[i] = type;
            return true;
        }
        const start = form.find("<");
        const end = form.findLast(">");
        if (start === null || end === null || !form.endsWith(">") || this.program.types.argumentCount(type) !== 1) return form === actual;
        const inner = this.program.types.argument(type, 0);
        const value = this.form(inner);
        if (value === null || actual !== form.slice(form.start, start) + "<" + value + ">") return false;
        return this.match(inner, form.slice(start.next() ?? end, end), fixed);
    }

    select(item: Item): Supplier | null {
        const signature = this.request.signature;
        if (item.forms.count !== this.program.types.parameterCount(signature)) return null;
        if (this.request.arity !== 0 && item.arity !== this.request.arity) return null;
        let fixed: (TypeId | null)[] = [];
        if (this.request.arity === 0) for (let i: uint32 = 0; i < item.arity; i += 1) fixed.add(null);
        for (let i: uint32 = 0; i < item.forms.count; i += 1) {
            const mode = this.program.types.parameterAccess(signature, i);
            const form = item.forms[i];
            if (mode.mutable() !== form.startsWith("mut<") || mode.owned() !== form.startsWith("owned<")) return null;
            const open = form.find("<");
            const close = form.findLast(">");
            const inner = !mode.read() && open !== null && close !== null ? form.slice(open.next() ?? close, close) : form;
            if (!this.match(this.program.types.parameterType(signature, i), inner, fixed)) return null;
        }
        if (!this.match(this.program.types.resultType(signature), item.returns, fixed)) return null;
        let supplier = assemblySupplier(item, this.request.rules.id);
        if (!supplier.supported) return null;
        for (const arg of fixed) {
            if (arg === null) return null;
            supplier.fixed.add(arg);
        }
        return move(supplier);
    }
}

function resolve(projection: Projection, library: Library, owner: string, member: string): Supplier | null {
    if (!library.error.isEmpty) throw new Error(library.error);
    if (!projection.valid()) return null;
    let choice: Supplier | null = null;
    for (const item of library.items) {
        if (item.type || item.name !== member || item.link.instance || item.link.method === 0 ||
            item.link.access !== "method" || item.link.owner !== owner) continue;
        let candidate = projection.select(item);
        if (candidate === null) continue;
        if (choice !== null) throw new Error("Ambiguous CLR method projection");
        choice = move(candidate);
    }
    return move(choice);
}

export function bindRequests(program: Program, reader: mut<Reader>, names: mut<OutputNames>): Refusal | null {
    let surfaces = new Map<string, Library>();
    for (let i: uint32 = 0; i < program.moduleRequests(); i += 1) {
        const row: borrow<ModuleRequest> = program.moduleRequest(i);
        const link = row.rules.effects.foreignModule;
        const site = siteOf(program, row.origin);
        if (link === null) return new Refusal("CSHARP_LINK", "Missing module request", site);
        const target = link.module + "." + link.name;
        try {
            const parts = link.name.split(".");
            if (parts.count !== 2 || !identifier(parts[0]) || !identifier(parts[1])) {
                throw new Error("Expected a type and a static method in the imported namespace");
            }
            if (!surfaces.has(target)) surfaces.set(target, reader.read(link.module, [parts[0]], [parts[1]]));
            const projection = new Projection(program, row, reader, link.module);
            const owner = link.module + "." + parts[0];
            let selected = resolve(projection, surfaces[target], owner, parts[1]);
            if (selected === null) throw new Error("No matching static method for the declared signature");
            names.suppliers.add(move(selected));
        } catch (error) { return new Refusal("CSHARP_LINK", target + ": " + error.message, site); }
    }
    return null;
}
