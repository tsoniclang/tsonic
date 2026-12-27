class Box<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
async function make(): Task<int32> { return 8; }
export async function run(): Task<int32> {
    const box: Box<Task<int32>> = new Box<Promise<int32>>(make());
    const { value } = move(box);
    return await move(value);
}