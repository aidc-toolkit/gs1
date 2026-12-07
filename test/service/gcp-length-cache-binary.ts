import type { AppDataStorage } from "@aidc-toolkit/core";
import { GCPLengthCache, type GCPLengthData, type GCPLengthHeader, isGCPLengthHeader } from "../../src/index.js";

export class GCPLengthCacheBinary extends GCPLengthCache {
    readonly #headerPathKey: string;

    readonly #dataPathKey: string;

    #gcpLengthHeader!: GCPLengthHeader;

    constructor(appDataStorage: AppDataStorage, index: number) {
        super(appDataStorage);

        this.#headerPathKey = `${GCPLengthCache.HEADER_STORAGE_KEY}-${index}`;
        this.#dataPathKey = `${GCPLengthCache.DATA_STORAGE_KEY}-${index}`;
    }

    get sourceDateTime(): Promise<Date> {
        return this.appDataStorage.read(this.#headerPathKey).then((appData) => {
            if (!isGCPLengthHeader(appData)) {
                throw new Error(`File ${this.#headerPathKey}.json not found or has invalid content`);
            }

            this.#gcpLengthHeader = appData;

            return appData.dateTime;
        });
    }

    get sourceData(): Promise<GCPLengthData> {
        return this.appDataStorage.read(this.#dataPathKey, true).then((appData) => {
            if (!(appData instanceof Uint8Array)) {
                throw new Error(`File ${this.#dataPathKey}.bin not found or has invalid content`);
            }

            return {
                ...this.#gcpLengthHeader,
                data: appData
            };
        });
    }
}
