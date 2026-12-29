import { Src } from "lib";
function first(s: mut<Src<void>>): void { s.next(); }
function other(): int32 { return true; }