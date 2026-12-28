// Owns the JavaScript natives for console.
export function nativeLog(text) { console.log(text); }
export function nativeError(text) { console.error(text); }
export function nativeWarn(text) { console.warn(text); }
export function nativeInfo(text) { console.info(text); }
export function nativeDebug(text) { console.debug(text); }
export function nativeTrace(text) { console.trace(text); }
export function nativeTraceEmpty() { console.trace(); }
export function nativeAssert(condition) { console.assert(condition); }
export function nativeAssertText(condition, text) { console.assert(condition, text); }
export function nativeCount() { console.count(); }
export function nativeCountLabel(label) { console.count(label); }
export function nativeCountReset() { console.countReset(); }
export function nativeCountResetLabel(label) { console.countReset(label); }
export function nativeTime() { console.time(); }
export function nativeTimeLabel(label) { console.time(label); }
export function nativeTimeLog() { console.timeLog(); }
export function nativeTimeLogLabel(label) { console.timeLog(label); }
export function nativeTimeEnd() { console.timeEnd(); }
export function nativeTimeEndLabel(label) { console.timeEnd(label); }
export function nativeGroup(text) { console.group(text); }
export function nativeGroupEmpty() { console.group(); }
export function nativeGroupCollapsed(text) { console.groupCollapsed(text); }
export function nativeGroupCollapsedEmpty() { console.groupCollapsed(); }
export function nativeGroupEnd() { console.groupEnd(); }
export function nativeDir(text) { console.dir(text); }
