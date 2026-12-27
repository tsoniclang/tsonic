import { get } from "g";
export function f(): void { get<(a: int32) => void>(); get<(a: owned<() => void>) => void>(); }