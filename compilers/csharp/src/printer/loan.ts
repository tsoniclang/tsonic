import type { Member, Reference } from "../tree/expression.js";
import { typeName, type Symbols } from "./types.js";

// Capture a descriptor and its evaluated position at each out-of-line
// boundary. Inline fields follow the actual slot of their surviving owner.
export function retainedPlace(symbols: Symbols, value: Reference): string {
    let place = value.constant
        ? symbols.constantOwners.containsKey(value.slot)
            ? `${symbols.support("Loan")}.Of(${symbols.constant(value.slot)})`
            : `${symbols.support("Loan")}.Of(static () => ref ${symbols.constant(value.slot)})`
        : symbols.backing[value.slot].isEmpty()
          ? `loan${value.slot}`
          : symbols.backing[value.slot];
    let choice = "";
    for (let i: uint32 = 0; i < value.fields.len(); i += 1) {
        const part = value.fields[i];
        const name = part.name;
        const n = part.position ?? 0;
        const index = part.index;
        const type = part.armType;
        if (name === "object") {
            place = `${place}.Value.Place<${symbols.product(n)}>()`;
        } else if (name === "cell") {
            place = `${symbols.support("Loan")}.Field(${place}, static cell => ref cell.Value.Value)`;
        } else if (name === "Value") {
            place += ".Value";
        } else if (name === "payload" && type !== null) {
            place = `${place}.Value.Place<${symbols.spelling(typeName(type))}>()`;
        } else if (name === "absence" || name === "emptyArm") {
            place = `${symbols.support("Loan")}.Snapshot((byte)0)`;
        } else if (name === "common") {
            let arm =
                type === null
                    ? `${symbols.support("Loan")}.Field(${place}, static p => ref p.Value.Data.${symbols.arm(n)})`
                    : `${place}.Value.Place<${symbols.spelling(typeName(type))}>()`;
            if (part.payload !== null) {
                arm += `.Value.Place<${symbols.product(part.payload ?? 0)}>()`;
            }
            const field = `${symbols.support("Loan")}.Field(${arm}, static p => ref p.Value.${symbols.member(part.product, index ?? 0)})`;
            choice = choice === "" ? field : `(${place}.Value.Tag == ${symbols.tag(n)} ? ${field} : ${choice})`;
        } else if (name === "selected") {
            place = choice;
            choice = "";
        } else if (index !== null) {
            const key = name === "literal" ? `${index}U` : `${symbols.slots[index]}`;
            if (i === 0 && !value.constant && (symbols.lists.get(value.slot) ?? "") === "array") {
                place = `${symbols.support("Loan")}.Index(${place}.Source, ${key}, static (p, i) => ref p.Value[i])`;
                continue;
            }
            place = part.inline
                ? `${symbols.support("Loan")}.Index(${place}.Source, ${key}, static (p, n) => ref p.Value.Data[(int)n])`
                : `${symbols.support("Loan")}.Index(${place}.Value, ${key}, static (p, n) => ref p.Element(n))`;
        } else if (name === "Data" && i + 1 < value.fields.len() && value.fields[i + 1].name === "a") {
            i += 1;
            place = `${symbols.support("Loan")}.Field(${place}, static p => ref p.Value.Data.${symbols.arm(value.fields[i].position ?? 0)})`;
        } else if (name === "Data") {
            place = `${symbols.support("Loan")}.From(${place}.Value, static p => ref p.Data)`;
        } else if (name === "f") {
            place = `${symbols.support("Loan")}.Field(${place}, static p => ref p.Value.${symbols.member(part.product, n)})`;
        } else {
            place = `${symbols.support("Loan")}.Field(${place}, static p => ref p.Value.${name}${part.position === null ? "" : `${n}`})`;
        }
    }
    return place;
}

export function referenceCode(symbols: Symbols, value: Reference): string {
    if (value.lend) {
        return `${symbols.support("UnionLoan")}.From(${retainedPlace(symbols, value)})`;
    }
    if (value.arm !== null && !value.scalarArm) {
        return `${symbols.support("UnionLoan")}.Of(${value.arm}U, ${retainedPlace(symbols, value)})`;
    }
    const cell =
        value.constant && symbols.constantCells.contains(value.slot) && symbols.constantOwners.containsKey(value.slot);
    const base = value.constant ? symbols.constant(value.slot) + (cell ? ".value" : "") : symbols.slots[value.slot];
    if (!value.constant && symbols.nullable.contains(value.slot) && value.fields.len() !== 0) {
        return base + ".GetValueOrDefault()";
    }
    return projection(symbols, base, value);
}

function projection(symbols: Symbols, base: string, value: Reference): string {
    const native = !value.constant && symbols.lists.containsKey(value.slot);
    let name = base;
    let selection = "";
    for (const member of value.fields) {
        if (member.name === "emptyArm" || member.name === "absence") {
            name = symbols.support("UnionLoan") + ".Absent";
            continue;
        }
        if (member.name === "selected") {
            name = selection;
            selection = "";
            continue;
        }
        const object = member.position;
        if (member.name === "object" && object !== null) {
            name += `.Data<${symbols.spelling(symbols.product(object))}>()`;
            continue;
        }
        const type = member.armType;
        if (member.name === "payload" && type !== null) {
            name += type.scalar
                ? `.Read<${symbols.spelling(typeName(type))}>()`
                : `.As<${symbols.spelling(typeName(type))}>()`;
            continue;
        }
        const index = member.index;
        const armIndex = member.position;
        if (member.name === "common" && armIndex !== null && index !== null) {
            const arm =
                type === null
                    ? `${name}.Data.${symbols.arm(armIndex)}`
                    : `${name}.As<${symbols.spelling(typeName(type))}>()`;
            const objectId = member.payload;
            const payload = objectId === null ? arm : `${arm}.Data<${symbols.spelling(symbols.product(objectId))}>()`;
            const field = `${payload}.${symbols.member(member.product, index)}`;
            selection =
                selection === ""
                    ? field
                    : `(${name}.Tag == ${symbols.tag(armIndex)} ? ref ${field} : ref ${selection})`;
            continue;
        }
        if (index !== null) {
            name += indexAccess(symbols, member, index, native && name === base);
            continue;
        }
        if (member.name === "a" && armIndex !== null) {
            name += "." + symbols.arm(armIndex);
            continue;
        }
        if (member.name === "f" && member.position !== null) {
            name += "." + symbols.member(member.product, member.position);
            continue;
        }
        name += member.name === "cell" ? ".Value" : "." + member.name;
        const position = member.position;
        if (position !== null) {
            name += `${position}`;
        }
    }
    const arm = value.arm;
    if (arm !== null && value.scalarArm) {
        return `${symbols.support("UnionLoan")}.Scalar(${symbols.tag(arm)}, ${name})`;
    }
    const materialize = value.materialize;
    if (materialize !== null) {
        return `${symbols.qualifier(symbols.product(materialize))}.Read(${name})`;
    }
    if (native && value.fields.len() === 0) {
        return name;
    }
    if (value.retain) {
        return name + ".Copy()";
    }
    return value.take ? name + ".Take()" : name;
}

function indexAccess(symbols: Symbols, member: Member, index: uint32, native: boolean): string {
    const slot = member.name === "variable";
    if (!native && !member.inline) {
        return slot ? `.Element(${symbols.slots[index]})` : `.Element(${index}U)`;
    }
    const offset = slot ? `(int)${symbols.slots[index]}` : `${index}`;
    return native ? `[${offset}]` : `.Data[${offset}]`;
}
