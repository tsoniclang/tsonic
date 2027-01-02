// The body that is written for each function. Shared has one for all applications, with the parameters in it.
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import { TemplateTypes } from "@core/bodies/body";
import type { BodyId, ExternalKey, InstanceKey } from "@core/storage/key";
import type { DeclarationId } from "@names/declarations/declaration";
import { BodyList } from "@program/rows/body-list";
import type { Program } from "@program/rows/program";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Groups } from "@program/targets/needs/groups";
import type { WrittenDefinition, WrittenDefinitions } from "@program/targets/needs/supply";
import type { Selection } from "@program/targets/publication/select";
import type { Operations } from "./operation.js";
import type { GenericSources } from "./sources.js";

const noneNeeds: uint32 = 0;
const someNeed: uint32 = 2;

export class Routines {
    private readonly program: borrow<Program, sources>;
    private readonly natives: borrow<Operations, sources>;
    private readonly definitions: borrow<WrittenDefinitions, sources>;
    private readonly list: BodyList;
    // By body: the number of the one that is written for it.
    private firsts: Uint32Vector;
    // By the number of a written body: whether all its applications need the executor of the caller, or some of them.
    private callers: Uint32Vector;
    // By declaration: its written body.
    private declared: Map<uint32, uint32>;

    constructor(sources: GenericSources, selected: Selection) {
        const groups: borrow<Groups> = sources.requirements.groups();
        this.program = sources.program;
        this.natives = sources.natives;
        this.declared = new Map<uint32, uint32>();
        this.definitions = sources.written;
        this.list = new BodyList(sources.program);
        const count = this.list.count;
        this.firsts = zeros(count);
        this.callers = zeros(count);
        let without = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            this.firsts.replace(i, i);
            if (!selected.facts.index.body(i)) {
                continue;
            }
            const first = numberOf(this.list, groups.body(this.list.identity(i)));
            this.firsts.replace(i, first);
            const own = i < this.list.instances ? sources.program.rows.sourceOwner(new Id<InstanceKey>(i)) : null;
            if (own !== null) {
                this.declared.set(own.position, first);
            }
            if (selected.facts.needsExecutor(i)) {
                this.callers.replace(first, 1);
            } else {
                without.replace(first, 1);
            }
        }
        for (let i: uint32 = 0; i < count; i += 1) {
            if (this.callers.at(i) !== 0 && without.at(i) !== 0) {
                this.callers.replace(i, someNeed);
            }
        }
    }

    // The first application of a native operation that serves all of them.
    operation(target: Id<ExternalKey>): uint32 | null {
        return this.natives.first(target);
    }

    count(): uint32 {
        return this.list.count;
    }

    identity(number: uint32): BodyId {
        return this.list.identity(number);
    }

    first(number: uint32): uint32 {
        return this.firsts.at(number);
    }

    // The function that declares a body, also for an arrow in it. Null outside of a generic function or class.
    owner(number: uint32): DeclarationId | null {
        return this.program.rows.sourceOwner(this.root(number));
    }

    // The function around an arrow, and any other function itself.
    root(number: uint32): Id<InstanceKey> {
        const id = this.list.identity(number);
        return is<Id<InstanceKey>>(id) ? id : this.program.closure(id).owner;
    }

    // The place of an arrow in its function. Zero for the function.
    path(number: uint32): uint32 {
        const code = this.list.code(this.program, number);
        const template: borrow<TemplateTypes | null> = code.body.rows.template;
        return template === null ? 0 : template.path;
    }

    // Null for a function that no application reaches.
    find(declaration: DeclarationId): uint32 | null {
        return this.declared.get(declaration.position);
    }

    // The body of a function that a call names with the parameters of its caller.
    written(declaration: DeclarationId): uint32 {
        const number = this.find(declaration);
        if (number === null) {
            throw new Error("A call of a function that no application reaches");
        }
        return number;
    }

    definition(number: uint32): origins<WrittenDefinition, this> {
        return this.definitions.at(this.list.identity(number));
    }

    body(number: uint32): borrow<SelectedBody, this> {
        return this.definition(number).body;
    }

    // One body serves all applications, so it takes the executor if one of them needs it.
    needsExecutor(number: uint32): boolean {
        return this.callers.at(this.first(number)) !== noneNeeds;
    }

    // Some applications do not need it, and their callers can have none.
    optionalExecutor(number: uint32): boolean {
        return this.callers.at(this.first(number)) === someNeed;
    }
}

function numberOf(list: BodyList, id: BodyId): uint32 {
    return is<Id<InstanceKey>>(id) ? list.instance(id) : list.closure(id);
}
