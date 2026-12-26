export function runtimeFiles(numbers: boolean, faults: boolean, objects: boolean): string[] {
    let files: string[] = [];
    if (numbers || faults) files.add("Fault.cs");
    if (numbers) files.add("numbers/Number.cs");
    if (objects) {
        files.add("storage/Allocation.cs");
        files.add("storage/Object.cs");
    }
    return move(files);
}
