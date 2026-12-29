function length<N extends comptime<uint32>>(): uint32 { return N; }

const area: uint32 = length<size>();
const size: uint32 = false ? 4 : area;
export function read(): uint32 { return area; }