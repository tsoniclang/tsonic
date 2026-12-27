async function make(): Task<int32> { return 9; }
function maybe(yes: boolean): Promise<int32> | null { if (yes) return make(); return null; }
export async function run(yes: boolean): Task<int32> {
    const item: Task<int32> | null = maybe(yes);
    if (item === null) return 0;
    return await move(item);
}