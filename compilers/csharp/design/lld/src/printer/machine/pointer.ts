import { design } from "../../../design.js";
import type { Adapter, PlainRow } from "../../tree/binding.js";

export function rawSource(adapters: Adapter[], layouts: PlainRow[], compare: boolean): string {
    design();
}

export function addressType(lines: mut<string[]>, origin: string, compare: boolean): void {
    design();
}

export function printPointer(lines: mut<string[]>, row: Adapter): void {
    design();
}

export function printRawCall(lines: mut<string[]>, row: Adapter): void {
    design();
}
