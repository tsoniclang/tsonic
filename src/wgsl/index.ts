import { type Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import { type borrow, type owned, is, move, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "../platform/list.js";
import { Layouts, type Member } from "./layout.js";
import type { Binding } from "./memory.js";
import type { Fragment } from "./print.js";
import type { Validator } from "./profile.js";
import { limitation, Module, type Request, Selection, Variant } from "./selection.js";
import { Restriction } from "./tree.js";
import { validate } from "./validate.js";

// The layout ids belong to this selection. A capture's byte encoding is invariant across variants.
export class Leaf {
    variant: Variant;
    layouts: Layouts;
    captures: List<Member>;
    bindings: List<Binding>;
    constructor(module: owned<Module>) {
        let variant = new Variant();
        let layouts = new Layouts();
        let captures = createList<Member>();
        let bindings = createList<Binding>();
        this.variant = move(module.variant);
        module.variant = move(variant);
        this.layouts = move(module.types.layouts);
        module.types.layouts = move(layouts);
        this.captures = move(module.captures);
        module.captures = move(captures);
        this.bindings = move(module.bindings);
        module.bindings = move(bindings);
    }
}

export class Shader {
    readonly entry: string;
    selection: List<Selection>;
    leaves: List<Leaf>;
    fragments: List<Fragment>;
    constructor() {
        this.entry = "main";
        this.selection = createList<Selection>();
        this.leaves = createList<Leaf>();
        this.fragments = createList<Fragment>();
    }

    private leaf<V extends Validator>(this: mut<Shader>, request: Request, answers: Uint32Vector, validator: mut<V>,
        position: uint32, remaining: mut<Uint32Vector>): Restriction | null {
        let module = new Module(request.program, request.profile);
        const failed = module.lower(request, answers);
        if (failed !== null) return failed;
        const result = validate(module, validator, remaining.at(0));
        if (is<Restriction>(result)) return result;
        const rest = remaining.at(0) - result.length;
        remaining.replace(0, rest);
        const shared = this.fragment(result);
        if (shared === null) {
            module.variant.fragment = rowCount(this.fragments);
            appendRow(this.fragments, move(result));
        } else module.variant.fragment = shared;
        editRow(this.selection, position).leaf = rowCount(this.leaves);
        appendRow(this.leaves, new Leaf(move(module)));
        return null;
    }

    private fragment(value: Fragment): uint32 | null {
        for (let i: uint32 = 0; i < rowCount(this.fragments); i += 1) {
            if (rowAt(this.fragments, i).same(value)) return i;
        }
        return null;
    }

    // The provider supplies its available features after the adapter is chosen.
    choose(features: List<string>): uint32 | null {
        let index: uint32 = 0;
        for (let step: uint32 = 0; step < rowCount(this.selection); step += 1) {
            if (index >= rowCount(this.selection)) return null;
            const item = rowAt(this.selection, index);
            const leaf = item.leaf;
            if (leaf !== null) {
                const required: borrow<List<string>> = rowAt(this.leaves, leaf).variant.requirements;
                for (let i: uint32 = 0; i < rowCount(required); i += 1) {
                    if (!includes(features, rowAt(required, i))) return null;
                }
                return leaf;
            }
            index = includes(features, item.query) ? item.yes : item.no;
        }
        return null;
    }

    select<V extends Validator>(this: mut<Shader>, request: Request, answers: mut<Uint32Vector>, validator: mut<V>,
        remaining: mut<Uint32Vector>): Restriction | null {
        if (rowCount(this.selection) >= request.profile.budget) return limitation("Feature selection exceeds the shader budget");
        const position = rowCount(this.selection);
        appendRow(this.selection, new Selection());
        const question = request.launch.plan.question(answers);
        if (question === null) return this.leaf(request, answers, validator, position, remaining);
        const name = rowAt(request.launch.plan.queries, question).name;
        editRow(this.selection, position).query = name;
        const next = rowCount(this.selection);
        editRow(this.selection, position).no = next;
        answers.replace(question, 2);
        const failed = this.select(request, answers, validator, remaining);
        if (failed !== null) return failed;
        if (request.profile.supports(name)) {
            const otherIndex = rowCount(this.selection);
            editRow(this.selection, position).yes = otherIndex;
            answers.replace(question, 1);
            const other = this.select(request, answers, validator, remaining);
            if (other !== null) return other;
        } else {
            const no = rowAt(this.selection, position).no;
            editRow(this.selection, position).yes = no;
        }
        answers.replace(question, 0);
        return null;
    }
}

export function translate<V extends Validator>(request: Request, validator: mut<V>): Shader | Restriction {
    let result = new Shader();
    let answers = zeros(rowCount(request.launch.plan.queries));
    let remaining = zeros(1);
    remaining.replace(0, request.profile.budget);
    const failed = result.select(request, answers, validator, remaining);
    if (failed !== null) return failed;
    return move(result);
}

function includes(features: List<string>, name: string): boolean {
    for (let i: uint32 = 0; i < rowCount(features); i += 1) {
        if (rowAt(features, i) === name) return true;
    }
    return false;
}
