import { record as note, notes } from "./boundary";
class File {
    number: int32;
    constructor(number: int32) { this.number = number; }
    @drop close(this: mut<File>): void { note(this.number); }
}
export function open(number: int32): Mutex<File> { return new Mutex<File>(new File(number)); }
export function change(file: Mutex<File>, number: int32): void { using guard = file.lock(); guard.value = new File(number); }
export function close(file: owned<Mutex<File>>): void {}
export function local(): void { const files = new Shared<Mutex<File[]>>(new Mutex<File[]>([new File(7)])); const other = copy(files); }
export function changeAndClose(): void {
    const file = open(1);
    note(8);
    change(file, 2);
    note(9);
    close(move(file));
}
export function events(): int32[] { return notes(); }