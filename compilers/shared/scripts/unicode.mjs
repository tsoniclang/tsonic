// The data of Unicode for the engines and the letters of a target, from the Node that runs it.

// The categories.
const categoryNames =
    "C Cased_Letter Cc Cf Close_Punctuation Cn Co Combining_Mark Connector_Punctuation Control Cs Currency_Symbol Dash_Punctuation Decimal_Number Enclosing_Mark Final_Punctuation Format Initial_Punctuation L LC Letter Letter_Number Line_Separator Ll Lm Lo Lowercase_Letter Lt Lu M Mark Math_Symbol Mc Me Mn Modifier_Letter Modifier_Symbol N Nd Nl No Nonspacing_Mark Number Open_Punctuation Other Other_Letter Other_Number Other_Punctuation Other_Symbol P Paragraph_Separator Pc Pd Pe Pf Pi Po Private_Use Ps Punctuation S Sc Separator Sk Sm So Space_Separator Spacing_Mark Surrogate Symbol Titlecase_Letter Unassigned Uppercase_Letter Z Zl Zp Zs cntrl digit punct";

// The properties that a character has or does not have.
const binaryNames =
    "AHex ASCII ASCII_Hex_Digit Alpha Alphabetic Any Assigned Bidi_C Bidi_Control Bidi_M Bidi_Mirrored CI CWCF CWCM CWKCF CWL CWT CWU Case_Ignorable Cased Changes_When_Casefolded Changes_When_Casemapped Changes_When_Lowercased Changes_When_NFKC_Casefolded Changes_When_Titlecased Changes_When_Uppercased DI Dash Default_Ignorable_Code_Point Dep Deprecated Dia Diacritic EBase EComp EMod EPres Emoji Emoji_Component Emoji_Modifier Emoji_Modifier_Base Emoji_Presentation Ext ExtPict Extended_Pictographic Extender Gr_Base Gr_Ext Grapheme_Base Grapheme_Extend Hex Hex_Digit IDC IDS IDSB IDST IDS_Binary_Operator IDS_Trinary_Operator ID_Continue ID_Start Ideo Ideographic Join_C Join_Control LOE Logical_Order_Exception Lower Lowercase Math NChar Noncharacter_Code_Point Pat_Syn Pat_WS Pattern_Syntax Pattern_White_Space QMark Quotation_Mark RI Radical Regional_Indicator SD STerm Sentence_Terminal Soft_Dotted Term Terminal_Punctuation UIdeo Unified_Ideograph Upper Uppercase VS Variation_Selector White_Space XIDC XIDS XID_Continue XID_Start space";

// The scripts.
const scriptNames =
    "Adlam Adlm Aghb Ahom Anatolian_Hieroglyphs Arab Arabic Armenian Armi Armn Avestan Avst Bali Balinese Bamu Bamum Bass Bassa_Vah Batak Batk Beng Bengali Bhaiksuki Bhks Bopo Bopomofo Brah Brahmi Brai Braille Bugi Buginese Buhd Buhid Cakm Canadian_Aboriginal Cans Cari Carian Caucasian_Albanian Chakma Cham Cher Cherokee Chorasmian Chrs Common Copt Coptic Cpmn Cprt Cuneiform Cypriot Cypro_Minoan Cyrillic Cyrl Deseret Deva Devanagari Diak Dives_Akuru Dogr Dogra Dsrt Dupl Duployan Egyp Egyptian_Hieroglyphs Elba Elbasan Elym Elymaic Ethi Ethiopic Geor Georgian Glag Glagolitic Gong Gonm Goth Gothic Gran Grantha Greek Grek Gujarati Gujr Gunjala_Gondi Gurmukhi Guru Han Hang Hangul Hani Hanifi_Rohingya Hano Hanunoo Hatr Hatran Hebr Hebrew Hira Hiragana Hluw Hmng Hmnp Hung Imperial_Aramaic Inherited Inscriptional_Pahlavi Inscriptional_Parthian Ital Java Javanese Kaithi Kali Kana Kannada Katakana Kawi Kayah_Li Khar Kharoshthi Khitan_Small_Script Khmer Khmr Khoj Khojki Khudawadi Kits Knda Kthi Lana Lao Laoo Latin Latn Lepc Lepcha Limb Limbu Lina Linb Linear_A Linear_B Lisu Lyci Lycian Lydi Lydian Mahajani Mahj Maka Makasar Malayalam Mand Mandaic Mani Manichaean Marc Marchen Masaram_Gondi Medefaidrin Medf Meetei_Mayek Mend Mende_Kikakui Merc Mero Meroitic_Cursive Meroitic_Hieroglyphs Miao Mlym Modi Mong Mongolian Mro Mroo Mtei Mult Multani Myanmar Mymr Nabataean Nag_Mundari Nagm Nand Nandinagari Narb Nbat New_Tai_Lue Newa Nko Nkoo Nshu Nushu Nyiakeng_Puachue_Hmong Ogam Ogham Ol_Chiki Olck Old_Hungarian Old_Italic Old_North_Arabian Old_Permic Old_Persian Old_Sogdian Old_South_Arabian Old_Turkic Old_Uyghur Oriya Orkh Orya Osage Osge Osma Osmanya Ougr Pahawh_Hmong Palm Palmyrene Pau_Cin_Hau Pauc Perm Phag Phags_Pa Phli Phlp Phnx Phoenician Plrd Prti Psalter_Pahlavi Qaac Qaai Rejang Rjng Rohg Runic Runr Samaritan Samr Sarb Saur Saurashtra Sgnw Sharada Shavian Shaw Shrd Sidd Siddham SignWriting Sind Sinh Sinhala Sogd Sogdian Sogo Sora Sora_Sompeng Soyo Soyombo Sund Sundanese Sylo Syloti_Nagri Syrc Syriac Tagalog Tagb Tagbanwa Tai_Le Tai_Tham Tai_Viet Takr Takri Tale Talu Tamil Taml Tang Tangsa Tangut Tavt Telu Telugu Tfng Tglg Thaa Thaana Thai Tibetan Tibt Tifinagh Tirh Tirhuta Tnsa Toto Ugar Ugaritic Unknown Vai Vaii Vith Vithkuqi Wancho Wara Warang_Citi Wcho Xpeo Xsux Yezi Yezidi Yi Yiii Zanabazar_Square Zanb Zinh Zyyy Zzzz";

export const version = "17.0";

const points = text => Array.from(text, character => character.codePointAt(0));

// All characters. A surrogate is none.
function* characters() {
    for (let code = 0; code < 0x110000; code += 1) {
        if (code < 0xd800 || code > 0xdfff) {
            yield code;
        }
    }
}

// `[first, last]` for the characters of which `has` is true.
export function rangesOf(has) {
    const ranges = [];
    for (const code of characters()) {
        if (!has(code)) {
            continue;
        }
        if (ranges.at(-1)?.[1] === code - 1) {
            ranges.at(-1)[1] = code;
        } else {
            ranges.push([code, code]);
        }
    }
    return ranges;
}

// The same for a class of a pattern, by one search through all characters.
function rangesIn(all, set) {
    const ranges = [];
    for (const [run] of all.matchAll(new RegExp(set + "+", "gu"))) {
        const first = run.codePointAt(0),
            last = points(run.slice(-2)).at(-1);
        if (first < 0xd800 && last > 0xdfff) {
            ranges.push([first, 0xd7ff], [0xe000, last]);
        } else {
            ranges.push([first, last]);
        }
    }
    return ranges;
}

function changes(change) {
    const rows = [];
    for (const code of characters()) {
        const text = String.fromCodePoint(code),
            changed = change(text);
        if (changed !== text) {
            rows.push([code, points(changed)]);
        }
    }
    return rows;
}

// The smallest of the characters that `i` makes equal, for each one that has another one. All of them change by some mapping.
function foldings(all) {
    const candidates = all.match(/[\p{Changes_When_Casemapped}\p{Changes_When_Casefolded}]/gu),
        text = candidates.join(""),
        rows = [];
    for (const character of candidates) {
        const equal = text.match(new RegExp(character, "giu"));
        if (equal.length > 1) {
            rows.push([character.codePointAt(0), equal[0].codePointAt(0)]);
        }
    }
    return rows;
}

export function unicode() {
    if (process.versions.unicode !== version) {
        throw new Error(`This Node has Unicode ${process.versions.unicode}, and the language ${version}`);
    }
    const all = Array.from(characters(), code => String.fromCodePoint(code)).join("");
    const sets = [],
        known = new Map();
    const numbers = (names, pattern) =>
        new Map(
            names.split(" ").map(name => {
                const ranges = rangesIn(all, pattern(name)),
                    key = ranges.join(" ");
                if (!known.has(key)) {
                    known.set(key, sets.push(ranges) - 1);
                }
                return [name, known.get(key)];
            }),
        );
    return {
        whiteSpace: rangesIn(all, "\\p{White_Space}"),
        cased: rangesIn(all, "\\p{Cased}"),
        ignorable: rangesIn(all, "\\p{Case_Ignorable}"),
        upper: changes(text => text.toUpperCase()),
        lower: changes(text => text.toLowerCase()),
        folding: foldings(all),
        categories: numbers(categoryNames, name => `\\p{${name}}`),
        properties: numbers(binaryNames, name => `\\p{${name}}`),
        scripts: numbers(scriptNames, name => `\\p{Script=${name}}`),
        extensions: numbers(scriptNames, name => `\\p{Script_Extensions=${name}}`),
        sets,
    };
}
