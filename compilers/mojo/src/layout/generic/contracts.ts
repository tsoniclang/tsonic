// The traits of own interfaces. There is one for each interface that some bound of the program needs: each type of the
// declared range is then a struct of the program, which has the member itself.
//     trait Rule:
//         def keeps(self, n: Int32) -> Bool: ...
import { PairIndex } from "@base/identity/pair-index";
import type { DeclarationId } from "@names/declarations/declaration";
import { type borrow, move, type mut, type uint32 } from "@platform/core";
import { appendRow, createList, editRow, type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { Members } from "@program/targets/needs/members";
import type { Provider } from "@program/targets/needs/range";
import { kindNominal } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";

export class Trait {
    readonly contract: DeclarationId;
    // The entries of the member table that are its methods.
    members: List<uint32>;
    // One class answers for several arguments, `Keep<int32>` and `Keep<string>`. A struct has one value for each member
    // type of a trait, so the parameters of the interface then stand on the method.
    several: boolean;

    constructor(contract: DeclarationId) {
        this.contract = contract;
        this.members = createList<uint32>();
        this.several = false;
    }
}

export class Contracts {
    private traits: List<Trait>;
    // By declaration of an interface: its trait.
    private numbers: PairIndex;
    // By trait and declaration of a class: the first contract that it answers.
    private answers: PairIndex;

    constructor(program: Program, members: Members) {
        this.traits = createList<Trait>();
        this.numbers = new PairIndex();
        this.answers = new PairIndex();
        for (let i: uint32 = 0; i < members.count(); i += 1) {
            const contract = members.at(i).contract;
            if (contract === null || !members.bound(i)) {
                continue;
            }
            const next = rowCount(this.traits);
            const number = this.numbers.insert(contract.position, 0, next) ?? next;
            if (number === next) {
                const fresh = new Trait(contract);
                appendRow(this.traits, move(fresh));
            }
            const row = editRow(this.traits, number);
            appendRow(row.members, i);
            this.implement(program, number, members.providers(i));
        }
    }

    private implement(this: mut<Contracts>, program: Program, number: uint32, providers: List<Provider>): void {
        for (let i: uint32 = 0; i < rowCount(providers); i += 1) {
            const provider = rowAt(providers, i);
            const contract = provider.contract;
            if (contract === null || !program.types.kind(provider.receiver).same(kindNominal)) {
                continue;
            }
            const owner = program.types.nominalOwner(provider.receiver).position;
            const first = this.answers.insert(number, owner, contract.position);
            if (first !== null && first !== contract.position) {
                const row = editRow(this.traits, number);
                row.several = true;
            }
        }
    }

    count(): uint32 {
        return rowCount(this.traits);
    }

    at(number: uint32): borrow<Trait, this> {
        return rowAt(this.traits, number);
    }

    // Null if the members of the interface are functions for all types.
    find(contract: DeclarationId): uint32 | null {
        return this.numbers.lookup(contract.position, 0);
    }

    // The traits that the struct of a class implements.
    implemented(program: Program, type: TypeId): List<uint32> {
        let result = createList<uint32>();
        if (!program.types.kind(type).same(kindNominal)) {
            return move(result);
        }
        const owner = program.types.nominalOwner(type).position;
        for (let i: uint32 = 0; i < rowCount(this.traits); i += 1) {
            if (this.answers.lookup(i, owner) !== null) {
                appendRow(result, i);
            }
        }
        return move(result);
    }
}
