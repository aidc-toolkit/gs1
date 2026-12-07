import type { AppData } from "@aidc-toolkit/core";
import { GCPLengthCache } from "../../src/index.js";

export abstract class GCPLengthCacheTest extends GCPLengthCache {
    protected async read(pathKey: string, asBinary?: boolean): Promise<AppData | undefined> {
        return Promise.resolve(this.appDataStorage).then(
            async appDataStorage => appDataStorage.read(pathKey, asBinary)
        );
    }
}
