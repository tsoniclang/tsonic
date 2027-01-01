// The physical forms of one function. C# keeps a loan that outlives the call in an object, a Loan<T>, and passes any other
// loan as a ref, which cannot stand in an object. A function whose loan is kept in one application and only used in another
// one has a body for each of the two forms. The type arguments never decide this.
import { Id } from "@base/identity/id";
import { PairIndex } from "@base/identity/pair-index";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { InstanceKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import { Host, type Result, type Storage } from "@program/targets/control/bodies";
import type { Definitions } from "@program/targets/definitions";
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
        let own = zeros(count);
        for (let i: uint32 = 0; i < count; i += 1) {
            if (selected.facts.index.body(i)) {
                own.replace(i, this.signature(selected, i));
            }
        }
        let known: uint32 = 0;
        let found = this.distinct(own);
        this.forms = copied(own);
        // A caller names the form that it calls, so it has the forms of its callees too.
        while (found !== known) {
            known = found;
            let next = copied(own);
            for (let i: uint32 = 0; i < count; i += 1) {
                if (selected.facts.index.body(i)) {
                    next.replace(i, this.calls(program, selected, definitions, i, own.at(i)));
                }
            }
            found = this.distinct(next);
            this.forms = move(next);
        }
    }

    at(number: uint32): uint32 {
        return this.forms.at(number);
    }

    private distinct(forms: Uint32Vector): uint32 {
        let seen = new Set<uint32>();
        for (let i: uint32 = 0; i < forms.count(); i += 1) {
            seen.insert(forms.at(i));
        }
        return seen.len();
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
        let form = this.add(0, 0, kept(body.signature.result));
        for (let i: uint32 = 0; i < rowCount(body.bindings); i += 1) {
            const row = rowAt(body.bindings, i);
            if (row.declared !== null) {
                form = this.add(form, i + 1, kept(row.storage));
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
        start: uint32,
    ): uint32 {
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

function copied(source: Uint32Vector): Uint32Vector {
    let result = zeros(source.count());
    for (let i: uint32 = 0; i < source.count(); i += 1) {
        result.replace(i, source.at(i));
    }
    return move(result);
}

function kept(place: Storage | Result): uint32 {
    const stored: uint32 = place.storedLoan ? 1 : 0;
    return place.interfaceLoan ? stored + 2 : stored;
}
