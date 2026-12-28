// Part 13 §7. Source discovery is complete. Only the platform question is still open.
import { Id } from "../base/identity/id.js";
import { PairIndex } from "../base/identity/pair-index.js";
import { Uint32Vector, zeros } from "../base/identity/uint32-vector.js";
import { TextIndex } from "../base/text/text-index.js";
import { chargeResolution } from "../diagnostics/dimensions.js";
import type { Reports } from "../diagnostics/reports.js";
import { ModuleValues, nameAt } from "../names/declarations/outline.js";
import type { Discovery } from "../names/modules/discovery.js";
import { is, move, type mut, type uint32 } from "../platform/core.js";
import { rowAt, rowCount } from "../platform/list.js";
import { ForeignFact, RuntimeRole } from "../source/facts.js";
import type { ModuleKey } from "../source/project.js";
import type { ParsedFile } from "../syntax/events/file.js";
import { Siblings } from "../syntax/nodes/children.js";
import { Link, ModuleList, Routine } from "../syntax/nodes/declaration.js";
import { Binary, Call, Member, Unary } from "../syntax/nodes/expression.js";
import { Identifier } from "../syntax/nodes/production.js";
import { Block, Branch, Evaluation, Return } from "../syntax/nodes/statement.js";
import { moduleImport, ordinaryLink } from "../syntax/tokens/declaration-roles.js";
import { falseLiteral, type Primitive, primitiveBooleanType, trueLiteral } from "../syntax/tokens/leaves.js";
import { binaryLogicalAnd, binaryLogicalOr, evaluateThrow, unaryLogicalNot } from "../syntax/tokens/operation-roles.js";
import type { Admitted } from "./input.js";
import type { ProjectInput } from "./input-data.js";

// Index the exact named item, never an identifier spelling on its own. Full rule admission remains mandatory.
class Queries {
    private names: TextIndex;
    private declared: PairIndex;
    private exported: PairIndex;

    constructor(input: ProjectInput, admitted: Admitted) {
        this.names = new TextIndex(0xffff_ffff);
        this.declared = new PairIndex();
        this.exported = new PairIndex();
        let roles = new TextIndex(0xffff_ffff);
        for (let i: uint32 = 0; i < rowCount(input.statements); i += 1) {
            const statement = rowAt(input.statements, i);
            const row = statement.row;
            if (row !== null && is<RuntimeRole>(row.fact) && row.fact.key === "target.linux") roles.intern(statement.id);
        }
        if (roles.count() === 0) return;
        for (let i: uint32 = 0; i < rowCount(input.descriptions); i += 1) {
            const description = rowAt(input.descriptions, i);
            if (description.native !== null) continue;
            const module = admitted.catalog.find(description.key);
            if (module === null) continue;
            for (let j: uint32 = 0; j < rowCount(description.items); j += 1) {
                const item = rowAt(description.items, j);
                if (roles.lookup(item.id) === null) continue;
                const name = this.names.intern(item.name);
                if (name !== null) this.declared.insert(module.position, name, 1);
            }
        }
    }

    read(this: mut<Queries>, file: ParsedFile): void {
        if (this.names.count() === 0) return;
        const module = file.unit().id().position;
        const values = new ModuleValues(file);
        for (let i: uint32 = 0; i < file.rows.childCount(0); i += 1) {
            const node = file.rows.child(0, i);
            const row = file.rows.production(node);
            if (!is<Routine>(row) || row.body !== null || !row.modifiers.exported || row.result === null
                || row.parameters.inputs.count !== 0 || row.parameters.typeParameters !== null || row.parameters.receiver !== null) continue;
            const result = file.rows.production(node + row.result.offset);
            if (!is<Primitive>(result) || !result.same(primitiveBooleanType) || !values.unique(file, node + row.name.offset)) continue;
            const name = nameAt(file, node + row.name.offset);
            const word = this.names.lookup(name);
            if (word === null || this.declared.lookup(module, word) === null) continue;
            this.exported.insert(module, word, 1);
        }
    }

    private namesOf(file: ParsedFile, module: uint32, node: uint32, list: ModuleList, known: mut<TextIndex>): void {
        for (let i: uint32 = 0; i < list.links.count; i += 1) {
            const at = file.rows.child(node, list.links.first + i);
            const link = file.rows.production(at);
            if (!is<Link>(link) || !link.role.same(ordinaryLink)) continue;
            const name = nameAt(file, at + link.name.offset);
            const word = this.names.lookup(name);
            if (word === null || this.exported.lookup(module, word) === null) continue;
            known.intern(link.alias === null ? name : nameAt(file, at + link.alias.offset));
        }
    }

    local(discovery: Discovery, admitted: Admitted, position: uint32): TextIndex {
        let known = new TextIndex(0xffff_ffff);
        if (this.exported.count() === 0) return move(known);
        const file = discovery.file(position);
        let path: uint32 = 0;
        for (let i: uint32 = 0; i < file.rows.childCount(0); i += 1) {
            const node = file.rows.child(0, i);
            const list = file.rows.production(node);
            if (is<Routine>(list) && list.body === null && is<Identifier>(file.rows.production(node + list.name.offset))) {
                const name = nameAt(file, node + list.name.offset);
                const word = this.names.lookup(name);
                if (word !== null && this.exported.lookup(file.unit().id().position, word) !== null) known.intern(name);
            }
            if (!is<ModuleList>(list) || list.path === null) continue;
            const address = discovery.request(position, path);
            path += 1;
            if (address === null || !list.role.same(moduleImport)) continue;
            const owner = is<Id<ModuleKey>>(address) ? address : admitted.paths.destination(address);
            if (owner !== null) this.namesOf(file, owner.position, node, list, known);
        }
        return move(known);
    }
}

// Zero is unknown. The low bits distinguish yes and no. Bit four retains an evaluated prefix.
const yes: uint32 = 1;
const no: uint32 = 2;
const prefix: uint32 = 4;

function fixed(file: mut<ParsedFile>, index: uint32, choice: uint32): void {
    file.rows.select(index, null, choice === yes ? trueLiteral : falseLiteral);
}

function logic(file: mut<ParsedFile>, choices: Uint32Vector, index: uint32, row: Binary): uint32 {
    const and = row.operator.same(binaryLogicalAnd);
    if (!and && !row.operator.same(binaryLogicalOr)) return 0;
    const stop = and ? no : yes;
    const left = choices.at(index + row.left.offset);
    const right = choices.at(index + row.right.offset);
    if ((left & 3) === stop) {
        if (left === stop) fixed(file, index, stop);
        else fixed(file, index + row.right.offset, stop);
        return left;
    }
    if (left !== 0 && right !== 0) return right | (left & prefix);
    return (right & 3) === stop ? stop | prefix : 0;
}

function ends(file: ParsedFile, node: uint32): boolean {
    let at = node;
    while (true) {
        const row = file.rows.production(at);
        if (is<Return>(row)) return true;
        if (is<Evaluation>(row)) return row.role.same(evaluateThrow);
        if (!is<Block>(row) || row.statements.count === 0) return false;
        at = file.rows.child(at, row.statements.first + row.statements.count - 1);
    }
}

function empty(file: mut<ParsedFile>, at: uint32): void {
    file.rows.select(at, null, new Block(new Siblings(0, 0)));
}

function arm(file: mut<ParsedFile>, at: uint32, row: Branch, choice: uint32): boolean {
    const take = (choice & 3) === yes;
    if ((choice & prefix) !== 0) {
        if (!take) empty(file, at + row.consequent.offset);
        else if (row.alternative !== null) empty(file, at + row.alternative.offset);
        return false;
    }
    if (!take && row.alternative === null) empty(file, at);
    else file.rows.select(at, take ? 1 : 2, new Block(new Siblings(0, 1)));
    return ends(file, at);
}

function select(file: mut<ParsedFile>, uses: Uint32Vector, linux: boolean): void {
    let choices = zeros(file.count());
    let index = file.count();
    while (index !== 0) {
        index -= 1;
        const row = file.rows.production(index);
        if (is<Call>(row) && row.inputs.count === 0 && row.typeArguments === null) {
            if (uses.at(index + row.callee.offset) === 0) continue;
            const answer = linux ? yes : no;
            fixed(file, index, answer);
            choices.replace(index, answer);
        } else if (is<Unary>(row) && row.operator.same(unaryLogicalNot)) {
            const inner = choices.at(index + row.operand.offset);
            if (inner !== 0) choices.replace(index, inner ^ 3);
        } else if (is<Binary>(row)) {
            const answer = logic(file, choices, index, row);
            choices.replace(index, answer);
        } else if (is<Branch>(row)) {
            const test = choices.at(index + row.test.offset);
            if (test !== 0 && arm(file, index, row, test)) choices.replace(index, yes);
        } else if (is<Block>(row)) {
            let stopped = false;
            for (let i: uint32 = 0; i < row.statements.count; i += 1) {
                const child = file.rows.child(index, row.statements.first + i);
                if (stopped) empty(file, child);
                else stopped = choices.at(child) === yes;
            }
        }
    }
}

function hasModuleRequests(input: ProjectInput): boolean {
    for (let i: uint32 = 0; i < rowCount(input.statements); i += 1) {
        const row = rowAt(input.statements, i).row;
        if (row !== null && is<ForeignFact>(row.fact) && row.fact.name === "foreignModule") return true;
    }
    return false;
}

// Only the selector knows which references disappear. Keep the local words
// until ordinary binding can answer what they denote, including through aliases.
function referenced(file: ParsedFile, values: ModuleValues): Uint32Vector {
    let names = new Uint32Vector(0xffff_ffff);
    const visible = values.uses(file, null);
    for (let at: uint32 = 1; at < file.count(); at += 1) {
        if (visible.at(at) === 0) continue;
        const row = file.rows.production(at);
        if (!is<Identifier>(row)) continue;
        names.append(at);
        names.append(row.name.position);
        const parent = file.rows.production(at - 1);
        let member: uint32 = 0;
        if (is<Member>(parent) && parent.receiver.offset === 1) {
            const field = file.rows.production(at - 1 + parent.name.offset);
            if (is<Identifier>(field)) member = field.name.position + 1;
        }
        names.append(member);
    }
    return move(names);
}

function choose(file: mut<ParsedFile>, uses: Uint32Vector, linux: boolean, names: Uint32Vector | null): void {
    select(file, uses, linux);
    if (names === null) return;
    for (let i: uint32 = 0; i < names.count(); i += 3) {
        if (is<Identifier>(file.rows.production(names.at(i)))) continue;
        file.removedNames.append(names.at(i + 1));
        file.removedNames.append(names.at(i + 2));
    }
}

export function selectSystem(discovery: mut<Discovery>, admitted: Admitted, input: ProjectInput, linux: boolean, reports: mut<Reports>): void {
    let queries = new Queries(input, admitted);
    const requests = hasModuleRequests(input);
    for (let i: uint32 = 0; i < discovery.fileCount(); i += 1) {
        const file = discovery.file(i);
        if (!reports.admitWork(chargeResolution, file.count(), file.rows.span(0))) return;
        queries.read(file);
    }
    for (let i: uint32 = 0; i < discovery.fileCount(); i += 1) {
        const known = queries.local(discovery, admitted, i);
        if (known.count() === 0) continue;
        const file = discovery.file(i);
        const values = new ModuleValues(file);
        const uses = values.uses(file, known);
        const names = requests ? referenced(file, values) : null;
        choose(discovery.selectFile(i), uses, linux, names);
    }
    discovery.activeUses(admitted.paths);
}
