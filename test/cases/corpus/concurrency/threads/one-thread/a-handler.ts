class Request { id: int32; constructor(id: int32) { this.id = id; } }
async function pause(): Task<int32> { return 1; }
async function serve(handler: owned<(request: owned<Request>) => Task<int32>>): Task<int32> { let sum = await pause(); for (let i: int32 = 0; i < 3; i += 1) { const n = await handler(new Request(i)); sum += n; } return sum; }
export async function run(): Task<int32> { return await serve(async (request: owned<Request>): Task<int32> => { const n = await pause(); return request.id + n; }); }