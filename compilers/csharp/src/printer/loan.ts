import type { Reference } from "../tree/expression.js";
import { typeName, type Symbols } from "./types.js";

// Capture a descriptor and its evaluated position at each out-of-line
// boundary. Inline fields follow the actual slot of their surviving owner.
export function retainedPlace(symbols: Symbols, value: Reference): string {
    let place = value.constant
        ? symbols.constantOwners.containsKey(value.slot)
            ? `${symbols.support("Loan")}.Of(${symbols.constant(value.slot)})`
            : `global::Tsonic.Runtime.Loan.Of(static () => ref ${symbols.constant(value.slot)})`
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
            place = `global::Tsonic.Runtime.Loan.Field(${place}, static cell => ref cell.Value.Value)`;
        } else if (name === "Value") {
            place += ".Value";
        } else if (name === "payload" && type !== null) {
            place = `${place}.Value.Place<${typeName(type)}>()`;
        } else if (name === "absence" || name === "emptyArm") {
            place = "global::Tsonic.Runtime.Loan.Snapshot((byte)0)";
        } else if (name === "common") {
            let arm =
                type === null
                    ? `global::Tsonic.Runtime.Loan.Field(${place}, static p => ref p.Value.Data.${symbols.arm(n)})`
                    : `${place}.Value.Place<${typeName(type)}>()`;
            if (part.payload !== null) {
                arm += `.Value.Place<${symbols.product(part.payload ?? 0)}>()`;
            }
            const field = `global::Tsonic.Runtime.Loan.Field(${arm}, static p => ref p.Value.${symbols.member(part.product, index ?? 0)})`;
            choice = choice === "" ? field : `(${place}.Value.Tag == ${symbols.tag(n)} ? ${field} : ${choice})`;
        } else if (name === "selected") {
            place = choice;
            choice = "";
        } else if (index !== null) {
            const key = name === "literal" ? `${index}U` : `${symbols.slots[index]}`;
            if (i === 0 && !value.constant && (symbols.lists.get(value.slot) ?? "") === "array") {
                place = `global::Tsonic.Runtime.Loan.Index(${place}.Source, ${key}, static (p, i) => ref p.Value[i])`;
                continue;
            }
            place = part.inline
                ? `global::Tsonic.Runtime.Loan.Index(${place}.Source, ${key}, static (p, n) => ref p.Value.Data[(int)n])`
                : `global::Tsonic.Runtime.Loan.Index(${place}.Value, ${key}, static (p, n) => ref p.Element(n))`;
        } else if (name === "Data" && i + 1 < value.fields.len() && value.fields[i + 1].name === "a") {
            i += 1;
            place = `global::Tsonic.Runtime.Loan.Field(${place}, static p => ref p.Value.Data.${symbols.arm(value.fields[i].position ?? 0)})`;
        } else if (name === "Data") {
            place = `global::Tsonic.Runtime.Loan.From(${place}.Value, static p => ref p.Data)`;
        } else if (name === "f") {
            place = `global::Tsonic.Runtime.Loan.Field(${place}, static p => ref p.Value.${symbols.member(part.product, n)})`;
        } else {
            place = `global::Tsonic.Runtime.Loan.Field(${place}, static p => ref p.Value.${name}${part.position === null ? "" : `${n}`})`;
        }
    }
    return place;
}
