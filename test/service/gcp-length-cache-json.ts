import type { AppDataStorage } from "@aidc-toolkit/core";
import { GCPLengthCache, type GCPLengthSourceJSON, isGCPLengthSourceJSON } from "../../src/index.js";

export class GCPLengthCacheJSON extends GCPLengthCache {
    readonly #pathKey: string;

    #gcpLengthSourceJSON!: GCPLengthSourceJSON;

    constructor(appDataStorage: AppDataStorage, index: number) {
        super(appDataStorage);

        this.#pathKey = `gcpprefixformatlist-${index}`;
    }

    get sourceDateTime(): Promise<Date> {
        return this.appDataStorage.read(this.#pathKey).then((appData) => {
            if (!isGCPLengthSourceJSON(appData)) {
                throw new Error(`File ${this.#pathKey}.json has invalid content`);
            }

            this.#gcpLengthSourceJSON = appData;

            return new Date(appData.GCPPrefixFormatList.date);
        });
    }

    get sourceData(): GCPLengthSourceJSON {
        return this.#gcpLengthSourceJSON;
    }
}
