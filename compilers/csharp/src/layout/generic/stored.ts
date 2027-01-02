// The physical forms of one function. C# keeps a loan that outlives the call in an object, a Loan<T>, and passes any other
// loan as a ref, which cannot stand in an object. A function whose loan is kept in one application and only used in another
// one has a body for each of the two forms. The type arguments never decide this.
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { InstanceKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host } from "@program/targets/control/bodies";
import type { Definitions } from "@program/targets/definitions";
import { applicationLoan } from "@program/targets/family-loans";
import { instanceTarget } from "@program/targets/parameters/dependence";
import { routineSubject } from "@program/targets/parameters/subject";
import type { Selection } from "@program/targets/publication/select";

export class StoredForms {
    // By instance. Two bodies of one function with the same number have the same physical form. Zero if no loan is kept.
    private forms: Uint32Vector;
    private numbers: PairIndex;

    constructor(program: Program, selected: Selection, definitions: Definitions) {
        const count = program.instances();
        this.forms = zeros(count);
        this.numbers = new PairIndex();
        for (let i: uint32 = 0; i < count; i += 1) {
            if (selected.facts.index.body(i)) {
                const own = this.signature(selected, i);
                this.forms.replace(i, own);
            }
        }
        let known: uint32 = 0;
        let found = this.separated(program, selected);
        // A caller names the form that it calls, so it has the forms of its callees too. Each round starts at the forms of
        // the one before it. Two bodies of one function that differ stay different, so the same count is the same division.
        while (found !== known) {
            known = found;
            let next = zeros(count);
            for (let i: uint32 = 0; i < count; i += 1) {
                if (selected.facts.index.body(i)) {
                    next.replace(i, this.calls(program, selected, definitions, i));
                }
            }
            this.forms = move(next);
            found = this.separated(program, selected);
        }
    }

    at(number: uint32): uint32 {
        return this.forms.at(number);
    }

    // The physical forms of every function together. The same number in two functions counts twice.
    private separated(program: Program, selected: Selection): uint32 {
        let seen = new PairIndex();
        for (let i: uint32 = 0; i < this.forms.count(); i += 1) {
            if (selected.facts.index.body(i)) {
                const origin = program.instance(new Id<InstanceKey>(i)).origin;
                seen.insert(origin.node.position, this.forms.at(i), 0);
            }
        }
        return seen.count();
    }

    // The same number for the same value at the same position behind the same start.
    private add(this: mut<StoredForms>, start: uint32, position: uint32, value: uint32): uint32 {
        if (value === 0) {
            return start;
        }
        const place = this.number(start, position + 1);
        return this.number(place, value);
    }

    private number(this: mut<StoredForms>, left: uint32, right: uint32): uint32 {
        const next = this.numbers.count() + 1;
        return this.numbers.insert(left, right, next) ?? next;
    }

    private signature(this: mut<StoredForms>, selected: Selection, number: uint32): uint32 {
        const body = selected.body(number, new Host());
        let form = this.add(0, 0, applicationLoan(body.signature.result));
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const row = rowAt(body.bindings, i);
            if (row.declared !== null) {
                form = this.add(form, i + 1, applicationLoan(row.storage));
            }
        }
        return form;
    }

    private calls(
        this: mut<StoredForms>,
        program: Program,
        selected: Selection,
        definitions: Definitions,
        number: uint32,
    ): uint32 {
        const start = this.forms.at(number);
        const id = new Id<InstanceKey>(number);
        if (routineSubject(program, selected, id).count === 0) {
            return start;
        }
        const body = selected.body(number, new Host());
        const first = rowCount(body.bindings) + 1;
        let form = start;
        for (let i: uint32 = 0; i < body.expressionCount(); i += 1) {
            const ref = body.expressionRef(i);
            const row = body.expression(ref);
            const target = row.reachable ? instanceTarget(row.kind) : null;
            if (target === null || this.forms.at(target.position) === 0) {
                continue;
            }
            // The policy of a type names the function that answers for it.
            if (definitions.requirement(id, ref) === null) {
                form = this.add(form, first + i, this.forms.at(target.position));
            }
        }
        return form;
    }
}
