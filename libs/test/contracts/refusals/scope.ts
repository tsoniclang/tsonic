import { scope } from "common:threads";
import { ThreadBound } from "lang:capabilities";

class Cell implements ThreadBound {
    value: int32;
    constructor() { this.value = 0; }
}

function set(cell: mut<Cell>): void { cell.value = 1; }

export function main(): void {
    let cell = new Cell();
    scope(group => {
        group.spawn(() => set(cell));
    });
}
