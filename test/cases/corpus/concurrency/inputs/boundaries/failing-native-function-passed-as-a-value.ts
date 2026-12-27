import { failClose, notes, record } from "./boundary";
function invoke(f: () => void): void { f(); }
function done(): void { record(3); }
export function run(bad: boolean): int32[] {
    const call: () => void = bad ? failClose : done;
    try { invoke(call); } catch (e) { if (e.message === "close") record(2); }
    return notes();
}