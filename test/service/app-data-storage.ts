import { LocalAppDataStorage } from "@aidc-toolkit/core";

export const DATA_DIRECTORY = "test/data";

export const APP_DATA_STORAGE = LocalAppDataStorage.get(DATA_DIRECTORY);
