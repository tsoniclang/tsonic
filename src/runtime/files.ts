export function runtimeFiles(numbers: boolean, faults: boolean): string[] {
    let files: string[] = [];
    if (numbers || faults) files.add("Fault.cs");
    if (numbers) files.add("numbers/Number.cs");
    return move(files);
}
