import { DEFAULT_LANGUAGE, i18nCoreCLILanguageDetector } from "@aidc-toolkit/core";
import i18next from "i18next";
import { beforeAll } from "vitest";
import { i18nGS1Init } from "../src/index.js";

beforeAll(
    async () => i18nGS1Init(i18next.use(i18nCoreCLILanguageDetector)).then(
        async () => i18next.changeLanguage(DEFAULT_LANGUAGE)
    )
);
