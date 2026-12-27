import { extent } from "./relay.js";
class Dim<N extends comptime<uint32>> implements ImplicitlyCopyable { count(): uint32 { return N; } }
type Four = Dim<extent>;
function input(value: Four): Dim<4> { return value; }
export function run(): uint32 { return input(new Dim<extent>()).count(); }