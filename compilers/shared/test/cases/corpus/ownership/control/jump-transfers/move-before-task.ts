import { later } from "./turn";
import {record, notes} from "./boundary";
class Token {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Token>): void { record(this.id); }
}
function use(part: owned<Token>): void { record(part.id + 10); }

async function read(leave: owned<boolean>): Task<void> {
    rows: for (let r: int32 = 1; r < 3; r += 1) {
        const part = new Token(r);
        await later();
        for (let n: int32 = 0; n < 2; n += 1) {
            if (leave && n === 1) {
                use(move(part));
                break rows;
            }
        }
        record(part.id + 20);
    }
}

export async function run(leave: owned<boolean>): Task<int32[]> {
    await read(leave);
    return notes();
}