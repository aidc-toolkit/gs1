import type { AppDataStorage } from "@aidc-toolkit/core";
import { type GCPLengthSourceJSON, isGCPLengthSourceJSON } from "../../src/index.js";
import { GCPLengthCacheTest } from "./gcp-length-cache-test.js";

export class GCPLengthCacheJSON extends GCPLengthCacheTest {
    readonly #pathKey: string;

    #gcpLengthSourceJSON!: GCPLengthSourceJSON;

    constructor(appDataStorage: Promise<AppDataStorage>, index: number) {
        super(appDataStorage);

        this.#pathKey = `gcpprefixformatlist-${index}`;
    }

    get sourceDateTime(): Promise<Date> {
        return this.read(this.#pathKey).then((appData) => {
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
