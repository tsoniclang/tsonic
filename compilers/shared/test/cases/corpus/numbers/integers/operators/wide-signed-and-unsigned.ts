import { int128, uint128 } from "lang:numbers";

export function run(negative: boolean): boolean {
    const signed: int128 = negative ? -170141183460469231731687303715884105728 : 1;
    const unsigned: uint128 = negative ? 0xffff_ffff_ffff_ffff_ffff_ffff_ffff_ffff : 1;
    return (unsigned >>> 127) === 1 && signed < 0;
}
