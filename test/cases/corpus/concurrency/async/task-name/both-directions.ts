async function make(): Task<int32> { return 6; }
async function take(value: owned<Task<int32>>): Task<int32> { return await move(value); }
export async function run(): Task<int32> {
    const first: Task<int32> = make();
    const second: Task<int32> = take(move(first));
    return await move(second);
}