import {record, notes} from "./boundary";
class Token {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Token>): void { record(this.id); }
}
function use(part: owned<Token>): void { record(part.id + 10); }

function read(leave: owned<boolean>): void {
    for (let r: int32 = 1; r < 3; r += 1) {
        const part = new Token(r);
        if (leave) {
            use(move(part));
            break;
        }
        record(part.id + 20);
    }
}

export function run(leave: owned<boolean>): int32[] {
    read(leave);
    return notes();
}