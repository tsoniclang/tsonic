export function main(): void {
    const n: uint32 = /+++/p;
    if (n !== 3) {
        throw new Error("The package grammar did not run");
    }
    if (" +++ ".trim().characterCount() !== n || !new RegExp("^a$").test("a")) {
        throw new Error("Library call after literal");
    }
}
