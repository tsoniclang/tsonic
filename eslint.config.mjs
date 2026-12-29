import parser from "@typescript-eslint/parser";
import { excluded, sources } from "./prettier.config.mjs";

export default [
    { ignores: excluded },
    {
        files: sources,
        languageOptions: { parser },
        rules: { curly: ["error", "all"] },
    },
];
