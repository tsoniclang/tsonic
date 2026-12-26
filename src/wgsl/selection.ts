import { kindFloat16 } from "../types/domains/domains.js";
import type { Body } from "../core/bodies/body.js";
import { concat, decimal } from "./tree.js";
import { Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import { type origins, type borrow, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List, replaceRow, rowAt, rowCount } from "../platform/list.js";
import { BodyList } from "../program/rows/body-list.js";
import type { KernelLaunch } from "../program/rows/kernels.js";
import type { Program } from "../program/rows/program.js";
import { Routine } from "./body.js";
import { Faults, protocol } from "./faults.js";
import { aligned, Member } from "./layout.js";
import { Binding } from "./memory.js";
import type { Profile } from "./profile.js";
import { Definition, type Location, Restriction, Statement, Tree } from "./tree.js";
import { Types } from "./types.js";

export class Request {
    readonly program: borrow<Program, program>;
    readonly launch: borrow<KernelLaunch, launch>;
    readonly profile: borrow<Profile, profile>;
    constructor(program: Program, launch: KernelLaunch, profile: Profile) {
        this.program = program;
        this.launch = launch;
        this.profile = profile;
    }
}

export class Selection {
    query: string;
    yes: uint32;
    no: uint32;
    leaf: uint32 | null;
    constructor() { this.query = ""; this.yes = 0; this.no = 0; this.leaf = null; }
}

export class Variant {
    // The first selected path from the launch to each closed instance.
    parents: List<Location | null>;
    requirements: List<string>;
    enables: List<string>;
    sharedBytes: uint32;
    links: Uint32Vector;
    accesses: Uint32Vector;
    sites: Faults;
    fragment: uint32;
    enable(this: mut<Variant>, name: string): void {
        if (name === "") return;
        for (let i: uint32 = 0; i < rowCount(this.enables); i += 1) {
            if (rowAt(this.enables, i) === name) return;
        }
        appendRow(this.enables, name);
    }
    require(this: mut<Variant>, name: string): void {
        if (name === "float16") this.enable("f16");
        for (let i: uint32 = 0; i < rowCount(this.requirements); i += 1) {
            if (rowAt(this.requirements, i) === name) return;
        }
        appendRow(this.requirements, name);
    }
    constructor() {
        this.parents = createList<Location | null>();
        this.requirements = createList<string>();
        this.enables = createList<string>();
        this.sharedBytes = 0;
        this.links = new Uint32Vector(0xffff_ffff);
        this.accesses = new Uint32Vector(0xffff_ffff);
        this.sites = new Faults();
        this.fragment = 0;
    }
}

export function limitation(reason: string): Restriction {
    return new Restriction(null, reason, "Check the selected provider and the closed kernel");
}

function include(target: mut<Tree>, source: Tree): void {
    if (source.failure !== null) target.failure = source.failure;
    for (let i: uint32 = 0; i < rowCount(source.rows); i += 1) target.add(rowAt(source.rows, i));
}

export class Module {
    private decoded: Uint32Vector;
    private visited: Uint32Vector;
    private linked: Uint32Vector;
    private bodies: BodyList;
    private functions: Tree;
    private native: Tree;
    types: origins<Types, { program: program; profile: profile }>;
    bindings: List<Binding>;
    captures: List<Member>;
    variant: Variant;
    tree: Tree;

    constructor(program: Program, profile: Profile) {
        this.decoded = zeros(1);
        this.visited = zeros(rowCount(program.kernels.devices));
        this.linked = zeros(rowCount(profile.links) + rowCount(profile.resolved));
        this.bodies = new BodyList(program);
        this.functions = new Tree(profile.budget);
        this.native = new Tree(profile.budget);
        this.tree = new Tree(profile.budget);
        this.types = new Types(program, profile);
        this.bindings = createList<Binding>();
        this.captures = createList<Member>();
        this.variant = new Variant();
        for (let i: uint32 = 0; i < rowCount(program.kernels.devices); i += 1) appendRow<Location | null>(this.variant.parents, null);
    }

    private link(this: mut<Module>, key: uint32, site: Location, profile: Profile): Restriction | null {
        if (key >= this.linked.count()) return new Restriction(site, "Unknown native dependency", "Supply its shader definition");
        if (this.linked.at(key) === 2) return null;
        if (this.linked.at(key) === 1) return new Restriction(site, "Recursive native dependency", "Remove the cycle");
        this.linked.replace(key, 1);
        for (let i: uint32 = 0; i < rowCount(profile.dependencies); i += 1) {
            const edge = rowAt(profile.dependencies, i);
            if (edge.user !== key) continue;
            const failed = this.link(edge.needs, site, profile);
            if (failed !== null) return failed;
        }
        const link = profile.definition(key);
        if (link.feature !== "") {
            if (!profile.supports(link.feature)) return new Restriction(site, "Unavailable link feature", link.feature);
            this.variant.require(link.feature);
        }
        for (let i: uint32 = 0; i < rowCount(profile.resources); i += 1) {
            const resource = rowAt(profile.resources, i);
            if (resource.key !== key) continue;
            const offset = aligned(this.variant.sharedBytes, resource.alignment);
            if (offset === null || offset > profile.maximumShared || resource.sharedBytes > profile.maximumShared - offset) {
                return new Restriction(site, "Workgroup memory exceeds the provider limit", "Reduce shared storage");
            }
            this.variant.sharedBytes = offset + resource.sharedBytes;
            this.variant.enable(resource.enable);
        }
        this.variant.links.append(key);
        this.native.add(new Statement(site, new Definition(key, link.source)));
        this.linked.replace(key, 2);
        return null;
    }

    private visit(this: mut<Module>, request: Request, answers: Uint32Vector, index: uint32): Restriction | null {
        if (this.visited.at(index) === 2) return null;
        this.visited.replace(index, 1);
        const program: borrow<Program> = request.program;
        const device = rowAt(program.kernels.devices, index);
        const code = this.bodies.code(program, device.body);
        let routine = new Routine(index, request.launch, answers, request.profile);
        if (!routine.lower(code, this.types, this.variant.sites, program)) {
            const error = routine.tree.failure;
            return error === null ? limitation("Device signature or local has no shader type") : error;
        }
        for (let i: uint32 = 0; i < routine.links.count(); i += 1) {
            const failed = this.link(routine.links.at(i), rowAt(routine.linkSites, i), request.profile);
            if (failed !== null) return failed;
        }
        for (let i: uint32 = 0; i < routine.children.count(); i += 1) {
            const child = routine.children.at(i);
            const site = rowAt(routine.childSites, i);
            if (this.visited.at(child) === 1) return new Restriction(site, "Selected recursive device call", "Remove the cycle");
            if (this.visited.at(child) === 0) replaceRow<Location | null>(this.variant.parents, child, site);
            const failed = this.visit(request, answers, child);
            if (failed !== null) return failed;
        }
        include(this.functions, routine.tree);
        this.visited.replace(index, 2);
        return null;
    }

    private environment(this: mut<Module>, launch: KernelLaunch, fixed: uint32, entry: boolean, program: Program): string | null {
        const fn = rowAt(program.kernels.functions, fixed);
        const body: borrow<Body> = this.bodies.code(program, fn.body).body;
        let args = entry && body.inputs.count !== 0 ? "position" : "";
        if (entry && body.inputs.count > 1) return null;
        for (let i: uint32 = 0; i < body.captures.count; i += 1) {
            const slot = body.rows.pool.at(body.captures, i);
            const nested = program.kernels.fixed(fn.bindings, slot);
            let value = "";
            if (nested !== null) {
                const child = this.environment(launch, nested, false, program);
                if (child === null) return null;
                value = child;
            } else {
                const next = this.decoded.at(0);
                if (next >= rowCount(launch.captures)) return null;
                const capture = rowAt(launch.captures, next);
                if (capture.fixed !== fixed || capture.position !== i) return null;
                const member = rowAt(this.captures, next);
                value = concat(concat("decode", decimal(member.layout)), concat("(", concat(decimal(member.offset), "u)")));
                this.decoded.replace(0, next + 1);
            }
            args = concat(args, concat(args === "" ? "" : ", ", value));
        }
        return entry ? args : concat(concat("Env", decimal(fixed)), concat("(", concat(args, ")")));
    }

    private arguments(this: mut<Module>, launch: KernelLaunch, program: Program): string | null {

        let size: uint32 = 0;
        for (let i: uint32 = 0; i < rowCount(launch.captures); i += 1) {
            const capture = rowAt(launch.captures, i);
            const id = this.types.layouts.find(capture.type);
            if (id === null) return null;
            const row = rowAt(this.types.layouts.rows, id);
            const offset = aligned(size, row.alignment);
            if (offset === null || row.size > 0xffff_ffff - offset) return null;
            size = offset + row.size;
            appendRow(this.captures, new Member(id, offset));
        }
        const bytes = aligned(size, 4);
        if (bytes === null) return null;
        const profile: borrow<Profile> = this.types.profile;
        appendRow(this.bindings, new Binding(profile.group, profile.first, "captures", bytes === 0 ? 4 : bytes, false));
        appendRow(this.bindings, new Binding(profile.group, profile.first + 1, "faults", 16, true));
        const args = this.environment(launch, launch.kernel, true, program);
        return this.decoded.at(0) === rowCount(launch.captures) ? args : null;
    }

    lower(this: mut<Module>, request: Request, answers: Uint32Vector): Restriction | null {
        const profile: borrow<Profile> = request.profile;
        const launch: borrow<KernelLaunch> = request.launch;
        if (profile.first === 0xffff_ffff) return limitation("No free binding for a fault note");
        for (let i: uint32 = 0; i < rowCount(profile.native); i += 1) {
            const item = rowAt(profile.native, i);
            if (!this.types.layouts.native(item.type, item.size, item.alignment)) return limitation("Invalid native layout");
        }
        for (let i: uint32 = 0; i < rowCount(launch.plan.requirements); i += 1) {
            const use = rowAt(launch.plan.requirements, i);
            if (!launch.plan.enabled(answers, use.guard)) continue;
            if (!profile.supports(use.name)) return limitation(concat("Unsupported device feature ", use.name));
            this.variant.require(use.name);
        }
        for (let i: uint32 = 0; i < rowCount(launch.plan.accesses); i += 1) {
            if (launch.plan.enabled(answers, rowAt(launch.plan.accesses, i).guard)) this.variant.accesses.append(i);
        }
        const failed = this.visit(request, answers, launch.entry);
        if (failed !== null) return failed;
        for (let i: uint32 = 0; i < rowCount(this.types.layouts.rows); i += 1) {
            const row = rowAt(this.types.layouts.rows, i);
            if (row.encoding !== "bits" || !request.program.types.kind(row.type).same(kindFloat16)) continue;
            if (!profile.supports("float16")) return limitation("Selected float16 needs shader-f16");
            this.variant.require("float16");
        }
        const args = this.arguments(launch, request.program);
        if (args === null) return limitation("No representation for the entry environment");
        for (let i: uint32 = 0; i < rowCount(profile.bindings); i += 1) appendRow(this.bindings, rowAt(profile.bindings, i));
        for (let i: uint32 = 0; i < rowCount(this.variant.enables); i += 1) {
            this.tree.line(null, concat("enable ", concat(rowAt(this.variant.enables, i), ";")));
        }
        if (profile.prelude !== "") this.tree.line(null, profile.prelude);
        for (let i: uint32 = 0; i < rowCount(this.bindings); i += 1) {
            const binding = rowAt(this.bindings, i);
            this.tree.line(null, binding.declaration());
            if (binding.name !== "faults") this.tree.line(null, binding.accessors());
        }
        this.tree.line(null, protocol());
        if (!this.decoders()) return limitation("Cannot decode capture data");
        include(this.tree, this.types.declarations);
        include(this.tree, this.native);
        include(this.tree, this.functions);
        this.tree.line(null, entry(launch.entry, args));
        return this.tree.failure;
    }

    private decoders(this: mut<Module>): boolean {
        const count = rowCount(this.types.layouts.rows);
        let needed = zeros(count);
        for (let i: uint32 = 0; i < rowCount(this.captures); i += 1) needed.replace(rowAt(this.captures, i).layout, 1);
        for (let i = count; i !== 0; i -= 1) {
            if (needed.at(i - 1) === 0) continue;
            const layout = rowAt(this.types.layouts.rows, i - 1);
            for (let j: uint32 = 0; j < rowCount(layout.members); j += 1) needed.replace(rowAt(layout.members, j).layout, 1);
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            if (needed.at(i) !== 0 && !this.types.decoder(i)) return false;
        }
        return true;
    }
}

function entry(index: uint32, args: string): string {
    return concat(concat(concat(concat("override threadsX:u32 = 1u;\noverride threadsY:u32 = 1u;\noverride threadsZ:u32 = 1u;\n@compute @workgroup_size(threadsX, threadsY, threadsZ)\nfn main(@builtin(global_invocation_id) globalId:vec3<u32>,\n        @builtin(local_invocation_id) localId:vec3<u32>,\n        @builtin(workgroup_id) groupId:vec3<u32>) {\n  position = globalId;\n  localPosition = localId;\n  groupPosition = groupId;\n  device", decimal(index)), "("), args), ");\n}");
}
