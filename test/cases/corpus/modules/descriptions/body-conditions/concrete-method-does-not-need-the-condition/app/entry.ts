import { attr, native } from "lang:attributes";
attr({ read: native({ requires: { text: "the input is valid" } }) });
interface Reader { read(): int32; }
class ReaderImpl implements Reader { constructor() {} read(): int32 { return 1; } }
export function run(): int32 { return new ReaderImpl().read(); }