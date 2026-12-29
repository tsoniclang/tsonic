import { hrtime, stdout } from "node:process";
import { ast } from "lang:ast";
import { type TypeAst, RecordType } from "common:ast";

function count(t: TypeAst): uint32 {
    if (!is<RecordType>(t)) {
        throw new Error("Expected a record");
    }
    return t.fields.len();
}

const one = count(ast<{ x: int32 }>());
const two = count(ast<{ x: int32; y: int32 }>());

export function main(): void {
    const counts: uint32[2] = [one, two];
    let state: uint32 = 0;
    let total: uint32 = 0;
    const begin = hrtime();
    for (let i: uint32 = 0; i < 65536; i += 1) {
        state = (state * 25173 + 13849) & 65535;
        const index = state >> 15;
        if (counts[index] === 2) {
            total += 1;
        }
    }
    const elapsed = hrtime() - begin;
    if (total !== 32768) {
        throw new Error("Wrong total");
    }
    stdout().write(`${elapsed} ${total}\n`);
}
