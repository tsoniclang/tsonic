import { ExternalForms } from "@program/targets/definitions";
import type { Bounds } from "./arguments.js";
import { nativeOwner } from "../layout/class.js";
import { Variable } from "@types/rows/type-rows";
import { PairIndex } from "@base/identity/pair-index";
import { TextIndex } from "@base/text/text-index";
import { Run } from "../tree/run.js";
import { has } from "@base/text/scalar-rows";
import { unitWidth } from "@platform/text";
import { rustParts, rustStarts } from "./identifiers.js";
import { kindTask } from "@types/domains/domains";
import type { Program } from "@program/rows/program";
import type { External } from "@program/rows/boundary";
import type { Selection } from "@program/targets/publication/select";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { internal } from "./diagnostic.js";
import { Supply } from "@program/targets/supply";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { ExternalKey } from "@core/storage/key";
import type { Origin } from "@core/storage/origin";
import { Refusal, siteOf } from "@program/targets/refusal";
import {
    type borrow,
    type owned,
    Error,
    is,
    move,
    type ImplicitlyCopyable,
    type mut,
    type uint32,
} from "@platform/core";
import { appendRow, createList, type List, rowAt, rowCount } from "@platform/list";
import { findUnits, scalarAt, sliceUnits, unitLength } from "@platform/strings";

export function constantAccess(form: string): boolean {
    if (form === "constant") {
        return true;
    }
    const at = findUnits(form, "constant(", 0);
    return at !== null && at === 0;
}

// Paths are Rust names supplied by the caller. No expressions or item text.
export function validPath(text: string): boolean {
    let first = true;
    for (let i: uint32 = 0; i < unitLength(text); i += 1) {
        const c = scalarAt(text, i);
        if (c === null) {
            return false;
        }
        if (c === 58 && !first) {
            i += 1;
            if (i === unitLength(text)) {
                return false;
            }
            const next = scalarAt(text, i);
            if (next === null || next !== 58) {
                return false;
            }
            first = true;
        } else if (c >= 128) {
            if (!has(first ? rustStarts : rustParts, c)) {
                return false;
            }
            i += unitWidth(c) - 1;
            first = false;
        } else if (c === 95 || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
            first = false;
        } else if (first || c < 48 || c > 57) {
            return false;
        }
    }
    return !first;
}

// Only functions can use a fully qualified trait member. Parse exactly
// the form supplied by the reader, leaving class and marker paths strict.
function functionPath(text: string): boolean {
    const start = scalarAt(text, 0);
    if (start === null || start !== 60) {
        return validPath(text);
    }
    const split = findUnits(text, " as ", 1);
    if (split === null) {
        return false;
    }
    const end = findUnits(text, ">::", split + 4);
    if (end === null) {
        return false;
    }
    const owner = sliceUnits(text, 1, split);
    const trait = sliceUnits(text, split + 4, end);
    const member = sliceUnits(text, end + 3, unitLength(text));
    if (owner === null || trait === null || member === null || findUnits(member, ":", 0) !== null) {
        return false;
    }
    return validPath(owner) && traitPath(trait) && validPath(member);
}

function traitPath(text: string): boolean {
    const open = findUnits(text, "<", 0);
    if (open === null) {
        return validPath(text);
    }
    const path = sliceUnits(text, 0, open);
    const last = unitLength(text) - 1;
    if (path === null || !validPath(path) || open + 1 >= last) {
        return false;
    }
    let argument = true;
    for (let i = open + 1; i < last; i += 1) {
        const c = scalarAt(text, i);
        if (c === null || (argument ? c !== 95 : c !== 44)) {
            return false;
        }
        argument = !argument;
    }
    const end = scalarAt(text, last);
    return !argument && end !== null && end === 62;
}

export function errorMode(mode: string): boolean {
    return (
        mode === "none" ||
        mode === "failure" ||
        mode === "debug" ||
        mode === "name" ||
        mode === "io" ||
        mode === "display"
    );
}

export class Providers {
    externals: IdList<ExternalKey>;
    origins: List<Origin>;

    constructor(selection: Selection) {
        this.externals = new IdList<ExternalKey>();
        this.origins = createList<Origin>();
        for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
            const row = rowAt(selection.facts.demand, i);
            const id = row.subject;
            if (is<Id<ExternalKey>>(id) && row.reason === "External") {
                this.externals.append(id);
                appendRow(this.origins, row.origin);
            }
        }
    }

    classProblem(program: Program, selection: Selection, type: TypeId, reason: string): Refusal {
        for (let i: uint32 = 0; i < this.externals.count(); i += 1) {
            const owner = program.external(this.externals.at(i)).application.owner;
            if (owner !== null && owner.position === type.position) {
                return new Refusal("RUST_LINK", reason, siteOf(program, rowAt(this.origins, i)));
            }
        }
        for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
            const use = rowAt(selection.facts.demand, i);
            const id = use.subject;
            if (use.reason === "Type" && is<Id<TypeRow>>(id) && id.position === type.position) {
                return new Refusal("RUST_LINK", reason, siteOf(program, use.origin));
            }
        }
        return internal("missing demand for native class", null);
    }
}

export class Effects implements ImplicitlyCopyable {
    readonly error: string;
    readonly completion: string | null;
    readonly close: string | null;
    constructor(error: owned<string>, completion: owned<string | null>, close: owned<string | null>) {
        this.error = error;
        this.completion = completion;
        this.close = close;
    }
}

export class Link implements ImplicitlyCopyable {
    readonly path: string;
    readonly count: uint32;
    readonly error: string;
    readonly completion: string | null;
    readonly close: string | null;
    readonly waits: boolean;
    readonly start: uint32;
    readonly safety: string;

    unsafe(): boolean {
        return this.safety === "unsafe";
    }

    constructor(path: owned<string>, conversions: Run<string>, effects: Effects, safety: owned<string>) {
        this.path = path;
        this.count = conversions.count;
        this.error = effects.error;
        this.completion = effects.completion;
        this.close = effects.close;
        this.waits = effects.completion !== null;
        this.start = conversions.first;
        this.safety = safety;
    }
}

// A row becomes visible only once all its conversions and effects are present.
export class Links {
    ids: List<string>;
    private rows: List<Link>;
    private applications: PairIndex;
    private templates: TextIndex;
    private path: string;
    private count: uint32;
    private values: List<string>;

    constructor() {
        this.ids = createList<string>();
        this.rows = createList<Link>();
        this.applications = new PairIndex();
        this.templates = new TextIndex(0xffff_fff0);
        this.path = "";
        this.count = 0;
        this.values = createList<string>();
    }

    // A uniform API provider has one row. The command supplies one row
    // per closed application, with only the template id visible to Supply.
    begin(this: mut<Links>, id: string, path: owned<string>): void {
        if (this.applications.count() !== 0) {
            throw new Error("Uniform binding in a template table");
        }
        if (rowCount(this.ids) !== rowCount(this.rows)) {
            this.finish("", null, null, "");
        }
        appendRow(this.ids, id);
        this.path = path;
        this.count = 0;
    }

    bind(this: mut<Links>, id: string, site: uint32, path: owned<string>): void {
        if (rowCount(this.rows) !== this.applications.count()) {
            throw new Error("Expected a complete template table");
        }
        const position = this.templates.intern(id);
        if (position === null) {
            throw new Error("Too many native templates");
        }
        if (position === rowCount(this.ids)) {
            appendRow(this.ids, id);
        }
        if (this.applications.insert(position, site, rowCount(this.rows)) !== null) {
            throw new Error("Repeated native application");
        }
        this.path = path;
        this.count = 0;
    }

    private pending(): boolean {
        const required = this.applications.count() === 0 ? rowCount(this.ids) : this.applications.count();
        return required !== rowCount(this.rows);
    }

    value(this: mut<Links>, conversion: string): void {
        if (!this.pending()) {
            throw new Error("Missing linkFunction");
        }
        appendRow(this.values, conversion);
        this.count += 1;
    }

    callback(this: mut<Links>, input: uint32, bound: string): void {
        const valid = bound === "Fn" || bound === "FnMut" || bound === "FnOnce";
        if (!valid || input !== this.count) {
            this.path = "";
        }
        this.value(bound);
    }

    finish(this: mut<Links>, error: string, completion: string | null, close: string | null, safety: string): void {
        if (!this.pending()) {
            throw new Error("Missing linkFunction");
        }
        const conversions = new Run<string>(rowCount(this.values) - this.count, this.count);
        appendRow(this.rows, new Link(this.path, conversions, new Effects(error, completion, close), safety));
    }

    conversion(link: Link, index: uint32): borrow<string, this> {
        if (index >= link.count) {
            throw new Error("Missing Rust conversion");
        }
        return rowAt(this.values, link.start + index);
    }

    at(position: uint32, site: uint32): Link | null {
        const index = this.applications.count() === 0 ? position : this.applications.lookup(position, site);
        return index !== null && index < rowCount(this.rows) ? rowAt(this.rows, index) : null;
    }

    find(id: string): Link | null {
        let match: Link | null = null;
        for (let i: uint32 = 0; i < rowCount(this.ids); i += 1) {
            if (rowAt(this.ids, i) !== id) {
                continue;
            }
            if (match !== null) {
                return null;
            }
            match = this.at(i, 0);
        }
        return match;
    }
}

function checked(program: Program, external: External, links: Links, link: Link | null, use: Origin): Link | Refusal {
    const site = siteOf(program, external.origin);
    if (link === null) {
        return new Refusal("RUST_LINK", "Expected exactly one link for this native function", siteOf(program, use));
    }
    if (link.safety !== "safe" && !link.unsafe()) {
        return new Refusal("RUST_LINK", "Missing Rust call safety", siteOf(program, use));
    }
    if (link.unsafe() && !external.rules.unsafe) {
        return new Refusal("RUST_LINK", "Unsafe Rust function needs a source safety condition", site);
    }
    if (!functionPath(link.path)) {
        return new Refusal("RUST_LINK", "Expected a Rust function path", site);
    }
    if (link.count !== external.signature.inputs.count + 1) {
        return new Refusal("RUST_LINK", "Supply one conversion per input and one for the result", siteOf(program, use));
    }
    const form = links.conversion(link, external.signature.inputs.count);
    const field = findUnits(form, "field-copy(", 0);
    if (constantAccess(form) || form === "field-write" || form === "field-ref" || (field !== null && field === 0)) {
        const count: uint32 = constantAccess(form) ? 0 : form === "field-write" ? 2 : 1;
        if (
            link.unsafe() ||
            link.count !== count + 1 ||
            link.waits ||
            link.error !== "none" ||
            !validPath(link.path) ||
            (count !== 0 && links.conversion(link, 0) !== (count === 2 ? "&mut" : "&"))
        ) {
            return new Refusal("RUST_LINK", "Invalid native member access", site);
        }
    }
    if (link.waits && !program.types.kind(external.signature.result).same(kindTask)) {
        return new Refusal("RUST_LINK", "A native future requires a Task result", site);
    }
    const close = link.close;
    const iterator = findUnits(form, "iterator(", 0);
    if (close !== null && ((!link.waits && (iterator === null || iterator !== 0)) || !functionPath(close))) {
        return new Refusal("RUST_LINK", "Expected a close adapter for a native future or iterator", site);
    }
    const completion = link.completion;
    if (!errorMode(link.error) || (completion !== null && !errorMode(completion))) {
        return new Refusal("RUST_LINK", "Invalid native error conversion", site);
    }
    const effects = external.rules.effects;
    if (link.error !== "none" && !effects.mayFail) {
        return new Refusal("RUST_LINK", "A fallible native call needs a failure edge", site);
    }
    const item = findUnits(form, "iterator(item-", 0);
    if (item !== null && item === 0 && !effects.executionMayFail) {
        return new Refusal("RUST_LINK", "A fallible iterator item needs an execution failure edge", site);
    }
    if (completion !== null && completion !== "none" && !effects.executionMayFail) {
        return new Refusal("RUST_LINK", "A fallible native completion needs an execution failure edge", site);
    }
    if (close !== null && !effects.closeMayFail) {
        return new Refusal("RUST_LINK", "A native close adapter needs a close failure edge", site);
    }
    return link;
}

// A device instance carries the host launch site in checked demand.
export function pendingKernel(program: Program, selection: Selection): Refusal | null {
    for (let i: uint32 = 0; i < rowCount(selection.facts.demand); i += 1) {
        const row = rowAt(selection.facts.demand, i);
        if (row.reason === "Placement" || row.reason === "Device" || row.reason === "DeviceCode") {
            return new Refusal(
                "RUST_LINK",
                "Rust does not support GPU kernel launches. Use Mojo for GPU execution.",
                siteOf(program, row.origin),
            );
        }
    }
    return null;
}

// Keep the exact checked rows in first-use order. An unselected declaration
// has no obligation to supply a native implementation.
export function resolveLinks(program: Program, providers: Providers, links: Links): List<Link | null> | Refusal {
    const supply = new Supply(program, providers.externals, links.ids);
    let result = createList<Link | null>();
    for (let i: uint32 = 0; i < providers.externals.count(); i += 1) {
        const row = program.external(providers.externals.at(i));
        const index = supply.at(i);
        const role = row.rules.effects.runtime;
        if (role !== null) {
            if (index !== null) {
                return new Refusal(
                    "RUST_LINK",
                    "Runtime operation already has a provider",
                    siteOf(program, row.origin),
                );
            }
            appendRow<Link | null>(result, null);
            continue;
        }
        const recipe =
            index === null || supply.repeated(i) ? null : links.at(index, providers.externals.at(i).position);
        const link = checked(program, row, links, recipe, rowAt(providers.origins, i));
        if (is<Refusal>(link)) {
            return link;
        }
        appendRow<Link | null>(result, link);
    }
    return move(result);
}

// The native function must accept the class arguments without inspecting
// them. A path alone is insufficient evidence for that claim.
function genericMember(program: Program, id: Id<ExternalKey>, link: Link, links: Links, bounds: Bounds): boolean {
    const member = program.external(id);
    const owner = member.application.owner;
    const signature = member.pattern;
    const parent = member.declaringClass;
    if (
        owner === null ||
        signature === null ||
        parent === null ||
        member.application.actuals.count !== 0 ||
        link.waits ||
        link.close !== null ||
        nativeOwner(program, owner) ||
        program.types.argumentCount(owner) === 0
    ) {
        return false;
    }
    const layout = program.classLayout(owner);
    if (layout === null || layout.form.external === null) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(bounds.required); i += 1) {
        const bound = rowAt(bounds.required, i).id;
        if (is<string>(bound) ? bound === layout.form.external : bound === id.position) {
            return false;
        }
    }
    const count = member.signature.inputs.count;
    const offset: uint32 = member.signature.receiver ? 1 : 0;
    if (program.types.parameterCount(signature) + offset !== count) {
        return false;
    }
    for (let i: uint32 = 0; i <= count; i += 1) {
        const form = links.conversion(link, i);
        const result = i === count;
        if (!result && i < offset) {
            if (form !== "&" && form !== "&mut") {
                return false;
            }
            continue;
        }
        if (result && !member.signature.receiver) {
            if (form !== "direct") {
                return false;
            }
            continue;
        }
        const open = result ? program.types.resultType(signature) : program.types.parameterType(signature, i - offset);
        const shape = program.types.at(open).shape;
        if (
            !is<Variable>(shape) ||
            shape.asked ||
            !shape.declaration.same(parent) ||
            (form !== "direct" && !(result && form === "borrow"))
        ) {
            return false;
        }
        const actual = program.types.argument(owner, shape.position);
        if (result) {
            if (!member.signature.result.same(actual)) {
                return false;
            }
        } else {
            const input = program.input(program.at(member.signature.inputs, i));
            if (!input.type.same(actual) || !input.content.owned()) {
                return false;
            }
        }
    }
    return true;
}

function sameBridge(links: Links, a: Link, b: Link): boolean {
    if (
        a.path !== b.path ||
        a.error !== b.error ||
        a.safety !== b.safety ||
        a.count !== b.count ||
        a.completion !== b.completion ||
        a.close !== b.close
    ) {
        return false;
    }
    for (let i: uint32 = 0; i < a.count; i += 1) {
        if (links.conversion(a, i) !== links.conversion(b, i)) {
            return false;
        }
    }
    return true;
}

export function uniformLinks(
    program: Program,
    providers: Providers,
    links: Links,
    selected: List<Link | null>,
    bounds: Bounds,
): ExternalForms {
    let result = new ExternalForms();
    let first = new PairIndex();
    for (let i: uint32 = 0; i < providers.externals.count(); i += 1) {
        const id = providers.externals.at(i);
        const link = rowAt(selected, i);
        if (link === null || !genericMember(program, id, link, links, bounds)) {
            continue;
        }
        const member = program.external(id);
        const prior = first.insert(member.origin.node.position, member.overload, i);
        if (prior === null) {
            result.offer(program, id, id);
        } else {
            const representative = rowAt(selected, prior);
            if (representative !== null && sameBridge(links, link, representative)) {
                result.offer(program, id, providers.externals.at(prior));
            }
        }
    }
    return move(result);
}
