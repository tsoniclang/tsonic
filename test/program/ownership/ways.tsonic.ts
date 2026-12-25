import { Id } from "../../../src/base/identity/id.js";
import { IdList } from "../../../src/base/identity/list.js";
import { type Uint32Vector, zeros } from "../../../src/base/identity/uint32-vector.js";
import type { ExternalKey, InstanceKey } from "../../../src/core/storage/key.js";
import type { ScopeMark } from "../../../src/core/storage/marks.js";
import type { OperationRow } from "../../../src/core/operations/operation.js";
import { Release, type ReleaseList, type ReleaseListId, type ReleaseStep, type ScopeExit } from "../../../src/core/bodies/release.js";
import type { Slot } from "../../../src/core/storage/slot.js";
import type { Verified } from "../../../src/core/bodies/verified.js";
import { type borrow, is, move, type mut, type uint32 } from "../../../src/platform/core.js";
import { appendRow, createList, type List } from "../../../src/platform/list.js";
import { BodyList } from "../../../src/program/rows/body-list.js";
import { type Cases, Numbers } from "../../../src/program/targets/cases.js";
import { type ExitId, Exits, failure } from "../../../src/program/targets/exits.js";
import { Outline } from "../../../src/program/rows/outline.js";
import type { Program } from "../../../src/program/rows/program.js";
import { Regions } from "../../../src/program/targets/regions.js";
import { Releases } from "../../../src/program/targets/releases.js";
import { Releasing } from "../../../src/program/targets/releasing.js";
import { Supply } from "../../../src/program/targets/supply.js";

export function bodyCount(program: Program): uint32 { return new BodyList(program).count; }
export function releasing(program: Program): Releasing { return new Releasing(program, new BodyList(program), zeros(program.types.count())); }

// One for each step of the body, or for none.
function kept(code: Verified, all: boolean): Uint32Vector {
    let result = zeros(code.facts.releases.count());
    if (all) for (let position: uint32 = 0; position < result.count(); position += 1) result.replace(position, 1);
    return move(result);
}

// How many different lists the body has, with the empty one.
export function listCount(program: Program, releasing: Releasing, body: uint32, all: boolean): uint32 {
    const list = new BodyList(program);
    const code: borrow<Verified> = list.code(program, body);
    return new Releases(code, releasing, kept(code, all)).lists();
}

function acts(code: Verified, releasing: Releasing, all: boolean, id: Id<ReleaseStep>): boolean {
    const step = code.facts.releases.at(id);
    if (is<Release>(step)) return all || (!step.plain && releasing.has(step.type));
    return some(code, releasing, all, step.first) || some(code, releasing, all, step.second);
}

function some(code: Verified, releasing: Releasing, all: boolean, list: ReleaseListId | null): boolean { return length(code, releasing, all, list) !== 0; }

function length(code: Verified, releasing: Releasing, all: boolean, list: ReleaseListId | null): uint32 {
    let count: uint32 = 0;
    let next = list;
    while (next !== null) {
        const row = code.facts.lists.at(next);
        if (acts(code, releasing, all, row.step)) count += 1;
        next = row.rest;
    }
    return count;
}

// What is wrong with the answers about a body, or null.
export function wrongIn(program: Program, releasing: Releasing, body: uint32, all: boolean): string | null {
    const list = new BodyList(program);
    const code: borrow<Verified> = list.code(program, body);
    const outline = new Outline(code.body);
    const releases = new Releases(code, releasing, kept(code, all));
    for (let position: uint32 = 0; position < code.facts.lists.count(); position += 1) {
        const id = new Id<ReleaseList>(position);
        if (releases.count(releases.of(id)) !== length(code, releasing, all, id)) return "a list has other steps";
    }
    const exits = new Exits(code, program.types, releasing, releases, outline);
    return ordered(code, outline, exits) ?? chosen(code, outline, releases, exits);
}

// Every exit belongs to its operation once, the inner scopes first.
function ordered(code: Verified, outline: Outline, exits: Exits): string | null {
    let count: uint32 = 0;
    for (let position: uint32 = 0; position < code.body.rows.operations.count(); position += 1) {
        const operation = new Id<OperationRow>(position);
        let block = outline.count();
        let next = exits.first(operation);
        while (next !== null) {
            const id: ExitId = next;
            const exit = code.facts.exits.at(id);
            if (!exit.edge.operation.same(operation)) return "an exit of another operation";
            if (outline.scope(exit.scope) > block) return "an outer scope comes first";
            block = outline.scope(exit.scope);
            count += 1;
            next = exits.after(id);
        }
    }
    return count === code.facts.exits.count() ? null : "an exit is missing";
}

// Each exit with something to release has its list: written in place, or as the case that its number names.
function chosen(code: Verified, outline: Outline, releases: Releases, exits: Exits): string | null {
    const regions = new Regions(code, outline, exits);
    let numbers = new Numbers(code, outline, exits);
    for (let position: uint32 = 0; position < code.body.rows.scopes.count(); position += 1) {
        const scope = new Id<ScopeMark>(position);
        const region = regions.at(scope);
        const cases: Cases | null = region === null ? null : numbers.cases(releases, scope, region);
        const run = code.facts.scopes.at(scope);
        for (let index: uint32 = 0; index < run.count; index += 1) {
            const id = code.facts.pool.at<ScopeExit>(run, index);
            if (!exits.matters(id)) continue;
            const exit = code.facts.exits.at(id);
            if (numbers.placed(id)) {
                if (failure(code, exit.edge) && !exits.abandons(code.facts, id)) return "a failure without a handler";
                continue;
            }
            const number = numbers.at(id);
            if (cases === null || number === null) return "an exit without a case";
            if (cases.at(number) !== releases.of(exit.releases)) return "a case with another list";
        }
    }
    return null;
}

export function externalCount(program: Program): uint32 { return program.rows.externals.count(); }
export function externalName(program: Program, position: uint32): string { return program.rows.externals.at(new Id<ExternalKey>(position)).name; }

export class Links {
    ids: List<string>;

    constructor() { this.ids = createList<string>(); }
}
export function links(): Links { return new Links(); }
export function addLink(links: mut<Links>, id: string): void { appendRow(links.ids, id); }

// The links for all external functions of the program.
export function supply(program: Program, links: Links): Supply {
    let used = new IdList<ExternalKey>();
    for (let position: uint32 = 0; position < program.rows.externals.count(); position += 1) used.append(new Id<ExternalKey>(position));
    return new Supply(program, used, links.ids);
}
export function linkAt(supply: Supply, position: uint32): uint32 | null { return supply.at(position); }
export function linkedTwice(supply: Supply, position: uint32): boolean { return supply.repeated(position); }

class End {
    readonly body: string;
    readonly owner: string;
    readonly fails: boolean;

    constructor(body: string, owner: string, fails: boolean) {
        this.body = body;
        this.owner = owner;
        this.fails = fails;
    }
}

// For each named owner whose type can fail, the decision on its actual release.
export function endings(program: Program): List<End> {
    let result = createList<End>();
    const owners = releasing(program);
    const bodies = new BodyList(program);
    for (let i: uint32 = 0; i < bodies.instances; i += 1) {
        const name = program.rows.instances.at(new Id<InstanceKey>(i)).name;
        const code: borrow<Verified> = bodies.code(program, i);
        const steps = new Releases(code, owners, kept(code, true));
        for (let j: uint32 = 0; j < code.facts.releases.count(); j += 1) {
            const id = new Id<ReleaseStep>(j);
            const step = code.facts.releases.at(id);
            if (!is<Release>(step) || !owners.throws(step.type)) continue;
            const root = code.body.rows.places.at(step.place).root;
            if (!is<Id<Slot>>(root)) continue;
            const owner = code.body.rows.slots.at(root).name;
            if (owner === null || owner.text === null) continue;
            appendRow(result, new End(name, owner.text, steps.fails(id)));
        }
    }
    return move(result);
}
