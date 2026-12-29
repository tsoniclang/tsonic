import { pooled } from "common:threads";
// JavaScript must refuse the reached handoff at selection.
export async function main(): Task<void> {
    if ((await pooled<int32>(() => 42)) !== 42) {
        throw new Error("pool result");
    }
}
