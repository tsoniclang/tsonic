interface Source { read(): Task<int32>; }
class File implements Source { async read(): Task<int32> { return 1; } }
export async function run(source: Source): Task<int32> { const task = source.read(); return await move(task); }