function size<N extends comptime<uint32>>(): uint32 { return N; }
function run(): uint32 { const x = comptime(run()); const m = ((x)); return size<m>(); }