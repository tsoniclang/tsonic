import { type BuiltIn, builtReplaceValue, builtShared, builtAtomic, builtMutex, builtLock, builtLoad, builtStore,
    builtUpgrade, builtWeaken } from "@types/builtins/operations";

export function sharedFunction(op: BuiltIn, releasing: boolean, fails: boolean): string | null {
    if (op.same(builtReplaceValue)) return "tsonic_runtime::place::exchange";
    if (op.same(builtShared) && fails) return "tsonic_runtime::shared::new_try";
    if (op.same(builtShared)) return releasing ? "tsonic_runtime::shared::new_releasing" : "tsonic_runtime::shared::new";
    if (op.same(builtWeaken)) return "tsonic_runtime::shared::weaken";
    if (op.same(builtUpgrade)) return "tsonic_runtime::shared::upgrade";
    if (op.same(builtAtomic)) return "tsonic_runtime::atomic::new";
    if (op.same(builtLoad)) return "tsonic_runtime::atomic::load";
    if (op.same(builtStore)) return "tsonic_runtime::atomic::store";
    if (op.same(builtMutex)) return "tsonic_runtime::mutex::new";
    if (op.same(builtLock)) return "tsonic_runtime::mutex::lock";
    return null;
}
