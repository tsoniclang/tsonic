import { typefn } from "lang:comptime";

type Factory<F extends typefn<[{ id: int32 } & { id: string }]>> = int32;
