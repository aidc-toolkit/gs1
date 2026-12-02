import { type AppDataStorage, Cache, omit } from "@aidc-toolkit/core";
import {
    type GCPLengthAppData,
    type GCPLengthData,
    type GCPLengthSourceJSON,
    isGCPLengthAppData,
    isGCPLengthHeader
} from "./gcp-length-data.js";

/**
 * GS1 Company Prefix length cache.
 */
export abstract class GCPLengthCache extends Cache<GCPLengthData, GCPLengthData | GCPLengthSourceJSON> {
    /**
     * Storage key for full application data object.
     */
    static APP_DATA_STORAGE_KEY = "gcp-length";

    /**
     * Storage key for next check date/time.
     */
    static NEXT_CHECK_DATE_TIME_STORAGE_KEY = "gcp-length-next-check-date-time";

    /**
     * Storage key for header information (date/time and disclaimer).
     */
    static HEADER_STORAGE_KEY = "gcp-length-header";

    /**
     * Storage key for data only.
     */
    static DATA_STORAGE_KEY = "gcp-length-data";

    /**
     * Application data storage.
     */
    readonly #appDataStorage: AppDataStorage;

    /**
     * GS1 Company Prefix application data.
     */
    #cacheGCPLengthAppData?: GCPLengthAppData;

    /**
     * Constructor.
     *
     * @param appDataStorage
     * Application data storage.
     */
    constructor(appDataStorage: AppDataStorage) {
        super();

        this.#appDataStorage = appDataStorage;
    }

    /**
     * Application data storage.
     */
    get appDataStorage(): AppDataStorage {
        return this.#appDataStorage;
    }

    /**
     * Load cached GS1 Company Prefix length application data from application data storage.
     *
     * @returns
     * GS1 Company Prefix length application data.
     */
    async #loadCache(): Promise<GCPLengthAppData> {
        if (this.#cacheGCPLengthAppData === undefined) {
            if (!this.appDataStorage.supportsBinary) {
                // Everything is stored in a single object.
                const appData = await this.appDataStorage.read(GCPLengthCache.APP_DATA_STORAGE_KEY);

                if (isGCPLengthAppData(appData)) {
                    this.#cacheGCPLengthAppData = appData;
                }
            } else {
                const nextCheckDateTime = await this.appDataStorage.read(GCPLengthCache.NEXT_CHECK_DATE_TIME_STORAGE_KEY);
                const header = await this.appDataStorage.read(GCPLengthCache.HEADER_STORAGE_KEY);
                const data = await this.appDataStorage.read(GCPLengthCache.DATA_STORAGE_KEY, true);

                this.#cacheGCPLengthAppData = {
                    nextCheckDateTime: nextCheckDateTime instanceof Date ? nextCheckDateTime : undefined,
                    gcpLengthData: isGCPLengthHeader(header) && data instanceof Uint8Array ?
                        {
                            ...header,
                            data
                        } :
                        undefined
                };
            }
        }

        // If there's nothing in the cache yet, create an object with the next check date/time set to now.
        if (this.#cacheGCPLengthAppData === undefined) {
            this.#cacheGCPLengthAppData = {
                nextCheckDateTime: new Date(),
                gcpLengthData: undefined
            };
        }

        return this.#cacheGCPLengthAppData;
    }

    /**
     * @inheritDoc
     */
    override get nextCheckDateTime(): Promise<Date | undefined> {
        return this.#loadCache().then(gcpLengthAppData => gcpLengthAppData.nextCheckDateTime);
    }

    /**
     * @inheritDoc
     */
    override get cacheDateTime(): Promise<Date | undefined> {
        return this.#loadCache().then(gcpLengthAppData => gcpLengthAppData.gcpLengthData?.dateTime);
    }

    /**
     * @inheritDoc
     */
    override get cacheData(): Promise<GCPLengthData> {
        return this.#loadCache().then((gcpLengthAppData) => {
            if (gcpLengthAppData.gcpLengthData === undefined) {
                // Application error; no localization necessary.
                throw new Error("GS1 Company Prefix length application data not loaded");
            }

            return gcpLengthAppData.gcpLengthData;
        });
    }

    /**
     * @inheritDoc
     */
    override async update(nextCheckDateTime: Date, _cacheDateTime?: Date, cacheData?: GCPLengthData): Promise<void> {
        this.#cacheGCPLengthAppData = {
            nextCheckDateTime,
            // Retain existing data if cache data is not provided.
            gcpLengthData: cacheData ?? this.#cacheGCPLengthAppData?.gcpLengthData
        };

        if (!this.appDataStorage.supportsBinary) {
            // Everything is stored in a single object.
            await this.appDataStorage.write(GCPLengthCache.APP_DATA_STORAGE_KEY, this.#cacheGCPLengthAppData);
        } else {
            await this.appDataStorage.write(GCPLengthCache.NEXT_CHECK_DATE_TIME_STORAGE_KEY, nextCheckDateTime);

            if (cacheData !== undefined) {
                await this.appDataStorage.write(GCPLengthCache.HEADER_STORAGE_KEY, omit(cacheData, "data"));
                await this.appDataStorage.write(GCPLengthCache.DATA_STORAGE_KEY, cacheData.data);
            }
        }
    }
}
