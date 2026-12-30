import { comptime } from "lang:comptime";
function name<S extends comptime<string>>(): string {
    return S;
}
export function run(): int32 {
    const a = name<"a">();
    const b = name<"\u0061">();
    const c = name<"é">();
    const d = name<"e\u0301">();
    const x = name<"pppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppp1">();
    const y = name<"pppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppppp2">();
    return a === b && c !== d && x !== y && name<"\u0000">() !== name<"">() ? 1 : 0;
}
