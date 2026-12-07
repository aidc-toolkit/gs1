import { type AppDataStorage, Cache, omit, type Promisable } from "@aidc-toolkit/core";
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
    readonly #appDataStorage: Promisable<AppDataStorage>;

    /**
     * GS1 Company Prefix application data.
     */
    #cacheGCPLengthAppData?: Promise<GCPLengthAppData>;

    /**
     * Constructor.
     *
     * @param appDataStorage
     * Application data storage.
     */
    constructor(appDataStorage: Promisable<AppDataStorage>) {
        super();

        this.#appDataStorage = appDataStorage;
    }

    /**
     * Application data storage.
     */
    protected get appDataStorage(): Promisable<AppDataStorage> {
        return this.#appDataStorage;
    }

    /**
     * GS1 Company Prefix length application data.
     */
    get cacheGCPLengthAppData(): Promise<GCPLengthAppData> {
        this.#cacheGCPLengthAppData ??= Promise.resolve(this.appDataStorage).then(
            async (appDataStorage) => {
                let cacheGCPLengthAppData: Promisable<GCPLengthAppData>;

                if (!appDataStorage.supportsBinary) {
                    // Everything is stored in a single object.
                    cacheGCPLengthAppData = appDataStorage.read(GCPLengthCache.APP_DATA_STORAGE_KEY).then(
                        appData => isGCPLengthAppData(appData) ?
                            appData :
                            {
                                nextCheckDateTime: new Date(),
                                gcpLengthData: undefined
                            }
                    );
                } else {
                    const nextCheckDateTime = await appDataStorage.read(GCPLengthCache.NEXT_CHECK_DATE_TIME_STORAGE_KEY);
                    const header = await appDataStorage.read(GCPLengthCache.HEADER_STORAGE_KEY);
                    const data = await appDataStorage.read(GCPLengthCache.DATA_STORAGE_KEY, true);

                    cacheGCPLengthAppData = {
                        nextCheckDateTime: nextCheckDateTime instanceof Date ? nextCheckDateTime : undefined,
                        gcpLengthData: isGCPLengthHeader(header) && data instanceof Uint8Array ?
                            {
                                ...header,
                                data
                            } :
                            undefined
                    };
                }

                return cacheGCPLengthAppData;
            }
        );

        return this.#cacheGCPLengthAppData;
    }

    /**
     * @inheritDoc
     */
    override get nextCheckDateTime(): Promise<Date | undefined> {
        return this.cacheGCPLengthAppData.then(gcpLengthAppData => gcpLengthAppData.nextCheckDateTime);
    }

    /**
     * @inheritDoc
     */
    override get cacheDateTime(): Promise<Date | undefined> {
        return this.cacheGCPLengthAppData.then(gcpLengthAppData => gcpLengthAppData.gcpLengthData?.dateTime);
    }

    /**
     * @inheritDoc
     */
    override get cacheData(): Promise<GCPLengthData> {
        return this.cacheGCPLengthAppData.then((gcpLengthAppData) => {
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
        const updatedGCPLengthAppData: GCPLengthAppData = {
            nextCheckDateTime,
            // Retain existing data if cache data is not provided.
            gcpLengthData: cacheData ?? (await this.#cacheGCPLengthAppData)?.gcpLengthData
        };

        const appDataStorage = await this.appDataStorage;

        if (!appDataStorage.supportsBinary) {
            // Everything is stored in a single object.
            await appDataStorage.write(GCPLengthCache.APP_DATA_STORAGE_KEY, updatedGCPLengthAppData);
        } else {
            await appDataStorage.write(GCPLengthCache.NEXT_CHECK_DATE_TIME_STORAGE_KEY, nextCheckDateTime);

            if (cacheData !== undefined) {
                await appDataStorage.write(GCPLengthCache.HEADER_STORAGE_KEY, omit(cacheData, "data"));
                await appDataStorage.write(GCPLengthCache.DATA_STORAGE_KEY, cacheData.data);
            }
        }

        this.#cacheGCPLengthAppData = Promise.resolve(updatedGCPLengthAppData);
    }
}
