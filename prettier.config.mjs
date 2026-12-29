export const sources = ["**/*.{ts,mts,js,mjs,cjs}"];

export const excluded = [
    // Test inputs with exact source positions, source maps or byte comparisons.
    "**/test/cases/corpus/**",
    "**/test/programs/corpus/**",
    "compilers/*/test/reader/**/*.{ts,js}",
    "libs/**/test/cases/**/*.{ts,js}",
    "libs/**/test/refused/**/*.ts",
    "libs/test/contracts/language/**",
    "libs/test/contracts/refusals/**",

    // The bootstrap reads these seed input declarations directly.
    "compilers/shared/bootstrap/host.d.ts",
    "compilers/*/build/target.d.ts",

    // Generator outputs. Edit the generators instead.
    "compilers/shared/src/syntax/tokens/name-rows.ts",
    "libs/common/src/{patterns,text,url}/data.ts",
    "libs/common/src/http2/tables.ts",
    "libs/common/src/readline/widths.ts",
    "libs/common/src/text/indexes.ts",

    // Reviewed native bytes.
    "compilers/shared/bootstrap/node.mjs",
    "libs/platform/js/src/native/**",
];

export default {
    arrowParens: "avoid",
    printWidth: 120,
    quoteProps: "preserve",
    tabWidth: 4,
};
