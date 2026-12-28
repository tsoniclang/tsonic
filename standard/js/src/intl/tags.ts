import { NativeIntl } from "./icu";

export declare function nativeOverride(service: NativeIntl, locale: string, key: string, value: string): string;
export declare function nativeOptions(service: NativeIntl, locale: string, calendar: owned<string | null>, numbers: owned<string | null>, cycle: owned<string | null>): string;
export declare function nativeSystem(service: NativeIntl, locale: string): string;
