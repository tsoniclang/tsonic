import { toLowercase, trim } from "../text";
// Resolve a label after trying the standard Unicode and single-byte codecs.
export function legacyLabel(label: string): string {
    const name = label.trim().toLowercase();
    if (name === "866" || name === "cp866" || name === "csibm866" || name === "ibm866") {
        return "ibm866";
    }
    if (
        name === "csisolatin2" ||
        name === "iso-8859-2" ||
        name === "iso-ir-101" ||
        name === "iso8859-2" ||
        name === "iso88592" ||
        name === "iso_8859-2" ||
        name === "iso_8859-2:1987" ||
        name === "l2" ||
        name === "latin2"
    ) {
        return "iso-8859-2";
    }
    if (
        name === "csisolatin3" ||
        name === "iso-8859-3" ||
        name === "iso-ir-109" ||
        name === "iso8859-3" ||
        name === "iso88593" ||
        name === "iso_8859-3" ||
        name === "iso_8859-3:1988" ||
        name === "l3" ||
        name === "latin3"
    ) {
        return "iso-8859-3";
    }
    if (
        name === "csisolatin4" ||
        name === "iso-8859-4" ||
        name === "iso-ir-110" ||
        name === "iso8859-4" ||
        name === "iso88594" ||
        name === "iso_8859-4" ||
        name === "iso_8859-4:1988" ||
        name === "l4" ||
        name === "latin4"
    ) {
        return "iso-8859-4";
    }
    if (
        name === "csisolatincyrillic" ||
        name === "cyrillic" ||
        name === "iso-8859-5" ||
        name === "iso-ir-144" ||
        name === "iso8859-5" ||
        name === "iso88595" ||
        name === "iso_8859-5" ||
        name === "iso_8859-5:1988"
    ) {
        return "iso-8859-5";
    }
    if (
        name === "arabic" ||
        name === "asmo-708" ||
        name === "csiso88596e" ||
        name === "csiso88596i" ||
        name === "csisolatinarabic" ||
        name === "ecma-114" ||
        name === "iso-8859-6" ||
        name === "iso-8859-6-e" ||
        name === "iso-8859-6-i" ||
        name === "iso-ir-127" ||
        name === "iso8859-6" ||
        name === "iso88596" ||
        name === "iso_8859-6" ||
        name === "iso_8859-6:1987"
    ) {
        return "iso-8859-6";
    }
    if (
        name === "csisolatingreek" ||
        name === "ecma-118" ||
        name === "elot_928" ||
        name === "greek" ||
        name === "greek8" ||
        name === "iso-8859-7" ||
        name === "iso-ir-126" ||
        name === "iso8859-7" ||
        name === "iso88597" ||
        name === "iso_8859-7" ||
        name === "iso_8859-7:1987" ||
        name === "sun_eu_greek"
    ) {
        return "iso-8859-7";
    }
    if (
        name === "csiso88598e" ||
        name === "csisolatinhebrew" ||
        name === "hebrew" ||
        name === "iso-8859-8" ||
        name === "iso-8859-8-e" ||
        name === "iso-ir-138" ||
        name === "iso8859-8" ||
        name === "iso88598" ||
        name === "iso_8859-8" ||
        name === "iso_8859-8:1988" ||
        name === "visual"
    ) {
        return "iso-8859-8";
    }
    if (name === "csiso88598i" || name === "iso-8859-8-i" || name === "logical") {
        return "iso-8859-8-i";
    }
    if (
        name === "csisolatin6" ||
        name === "iso-8859-10" ||
        name === "iso-ir-157" ||
        name === "iso8859-10" ||
        name === "iso885910" ||
        name === "l6" ||
        name === "latin6"
    ) {
        return "iso-8859-10";
    }
    if (name === "iso-8859-13" || name === "iso8859-13" || name === "iso885913") {
        return "iso-8859-13";
    }
    if (name === "iso-8859-14" || name === "iso8859-14" || name === "iso885914") {
        return "iso-8859-14";
    }
    if (
        name === "csisolatin9" ||
        name === "iso-8859-15" ||
        name === "iso8859-15" ||
        name === "iso885915" ||
        name === "iso_8859-15" ||
        name === "l9"
    ) {
        return "iso-8859-15";
    }
    if (name === "cskoi8r" || name === "koi" || name === "koi8" || name === "koi8-r" || name === "koi8_r") {
        return "koi8-r";
    }
    if (name === "koi8-ru" || name === "koi8-u") {
        return "koi8-u";
    }
    if (name === "csmacintosh" || name === "mac" || name === "macintosh" || name === "x-mac-roman") {
        return "macintosh";
    }
    return more(name, label);
}

function more(name: string, label: string): string {
    if (
        name === "dos-874" ||
        name === "iso-8859-11" ||
        name === "iso8859-11" ||
        name === "iso885911" ||
        name === "tis-620" ||
        name === "windows-874"
    ) {
        return "windows-874";
    }
    if (name === "cp1250" || name === "windows-1250" || name === "x-cp1250") {
        return "windows-1250";
    }
    if (name === "cp1251" || name === "windows-1251" || name === "x-cp1251") {
        return "windows-1251";
    }
    if (name === "cp1253" || name === "windows-1253" || name === "x-cp1253") {
        return "windows-1253";
    }
    if (
        name === "cp1254" ||
        name === "csisolatin5" ||
        name === "iso-8859-9" ||
        name === "iso-ir-148" ||
        name === "iso8859-9" ||
        name === "iso88599" ||
        name === "iso_8859-9" ||
        name === "iso_8859-9:1989" ||
        name === "l5" ||
        name === "latin5" ||
        name === "windows-1254" ||
        name === "x-cp1254"
    ) {
        return "windows-1254";
    }
    if (name === "cp1255" || name === "windows-1255" || name === "x-cp1255") {
        return "windows-1255";
    }
    if (name === "cp1256" || name === "windows-1256" || name === "x-cp1256") {
        return "windows-1256";
    }
    if (name === "cp1257" || name === "windows-1257" || name === "x-cp1257") {
        return "windows-1257";
    }
    if (name === "cp1258" || name === "windows-1258" || name === "x-cp1258") {
        return "windows-1258";
    }
    if (name === "x-mac-cyrillic" || name === "x-mac-ukrainian") {
        return "x-mac-cyrillic";
    }
    if (
        name === "chinese" ||
        name === "csgb2312" ||
        name === "csiso58gb231280" ||
        name === "gb2312" ||
        name === "gb_2312" ||
        name === "gb_2312-80" ||
        name === "gbk" ||
        name === "iso-ir-58" ||
        name === "x-gbk"
    ) {
        return "gbk";
    }
    if (name === "gb18030") {
        return "gb18030";
    }
    if (name === "big5" || name === "big5-hkscs" || name === "cn-big5" || name === "csbig5" || name === "x-x-big5") {
        return "big5";
    }
    if (name === "cseucpkdfmtjapanese" || name === "euc-jp" || name === "x-euc-jp") {
        return "euc-jp";
    }
    if (name === "csiso2022jp" || name === "iso-2022-jp") {
        return "iso-2022-jp";
    }
    if (
        name === "csshiftjis" ||
        name === "ms932" ||
        name === "ms_kanji" ||
        name === "shift-jis" ||
        name === "shift_jis" ||
        name === "sjis" ||
        name === "windows-31j" ||
        name === "x-sjis"
    ) {
        return "shift_jis";
    }
    if (
        name === "cseuckr" ||
        name === "csksc56011987" ||
        name === "euc-kr" ||
        name === "iso-ir-149" ||
        name === "korean" ||
        name === "ks_c_5601-1987" ||
        name === "ks_c_5601-1989" ||
        name === "ksc5601" ||
        name === "ksc_5601" ||
        name === "windows-949"
    ) {
        return "euc-kr";
    }
    throw new Error(`ERR_INVALID_ARG_VALUE: The "${label}" encoding is not supported`);
}
