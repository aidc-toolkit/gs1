import type { AppData } from "@aidc-toolkit/core";
import { GCPLengthCache } from "../../src/index.js";
import { APP_DATA_STORAGE } from "./app-data-storage.js";

export abstract class GCPLengthCacheTest extends GCPLengthCache {
    constructor() {
        super(APP_DATA_STORAGE);
    }

    protected async read(pathKey: string, asBinary?: boolean): Promise<AppData | undefined> {
        return Promise.resolve(this.appDataStorage).then(
            async appDataStorage => appDataStorage.read(pathKey, asBinary)
        );
    }
}
