interface Stop { stop(): never; }
class Halt implements Stop { stop(): never { throw new Error("end"); } }
function stop<S extends Stop>(s: S): boolean { s.stop(); }
export function run(): boolean { return stop(new Halt()); }