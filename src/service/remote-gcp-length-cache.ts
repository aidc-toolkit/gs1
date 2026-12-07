import {
    type AppData,
    type AppDataStorage,
    defaultHTTPFetch,
    type HTTPFetch,
    type Promisable,
    RemoteAppDataStorage,
    WEBSITE_BASE_URL
} from "@aidc-toolkit/core";
import { i18nextGS1T } from "../locale/i18n.js";
import { GCPLengthCache } from "./gcp-length-cache.js";
import { type GCPLengthData, type GCPLengthHeader, isGCPLengthHeader } from "./gcp-length-data.js";

/**
 * GS1 Company Prefix length cache with remote source. This class provides access to the data from a remote source, by
 * default the AIDC Toolkit website. If any error occurs, the next check date/time is set to the current date/time plus
 * ten minutes to prevent the network from being overloaded.
 *
 * The data on the AIDC Toolkit website is updated regularly with the data provided by GS1, and it's stored in binary
 * format for faster retrieval.
 */
export class RemoteGCPLengthCache extends GCPLengthCache {
    /**
     * Default base URL pointing to AIDC Toolkit website data directory.
     */
    static DEFAULT_BASE_URL = `${WEBSITE_BASE_URL}/data`;

    /**
     * Remote application data storage.
     */
    readonly #remoteAppDataStorage: RemoteAppDataStorage;

    /**
     * Remote GS1 Company Prefix header data.
     */
    #remoteGCPLengthHeader?: GCPLengthHeader;

    /**
     * Constructor.
     *
     * @param appDataStorage
     * Application data storage.
     *
     * @param baseURL
     * Base URL. The URL must not end with a slash and must host the `gcp-length-header.json` and `gcp-length-data.bin`
     * files.
     *
     * @param httpFetch
     * HTTP fetch function.
     */
    constructor(appDataStorage: Promisable<AppDataStorage>, baseURL: string = RemoteGCPLengthCache.DEFAULT_BASE_URL, httpFetch: HTTPFetch = defaultHTTPFetch) {
        super(appDataStorage);

        this.#remoteAppDataStorage = new RemoteAppDataStorage(baseURL, httpFetch);
    }

    /**
     * Get remote application data. If an exception is thrown while retrieving or processing the data, retrying is
     * delayed for ten minutes to prevent repeated network calls.
     *
     * @param pathKey
     * Key relative to base URL.
     *
     * @param asBinary
     * True if binary data is requested, false if string data is requested.
     *
     * @param callback
     * Callback function to process the application data.
     *
     * @returns
     * Application data.
     */
    async #getRemoteAppData<T>(pathKey: string, asBinary: boolean, callback: (appData: AppData) => T): Promise<T> {
        return this.#remoteAppDataStorage.read(pathKey, asBinary).then((appData) => {
            if (appData === undefined) {
                throw new RangeError(i18nextGS1T("GCPLength.lengthDataFileNotFound", {
                    key: pathKey
                }));
            }

            return callback(appData);
        }).catch(async (e: unknown) => {
            // Try again in ten minutes.
            const nowPlus10Minutes = new Date();
            nowPlus10Minutes.setMinutes(nowPlus10Minutes.getMinutes() + 10);

            await this.update(nowPlus10Minutes);

            throw e;
        });
    }

    /**
     * @inheritDoc
     */
    override get sourceDateTime(): Promise<Date> {
        // Header is fetched on each call.
        return this.#getRemoteAppData(RemoteGCPLengthCache.HEADER_STORAGE_KEY, false, (appData) => {
            if (!isGCPLengthHeader(appData)) {
                // Application error; no localization necessary.
                throw new Error("Invalid GS1 Company Prefix length header");
            }

            this.#remoteGCPLengthHeader = appData;

            return this.#remoteGCPLengthHeader.dateTime;
        });
    }

    /**
     * @inheritDoc
     */
    override get sourceData(): Promise<GCPLengthData> {
        return this.#getRemoteAppData(RemoteGCPLengthCache.DATA_STORAGE_KEY, true, (appData) => {
            const gcpLengthHeader = this.#remoteGCPLengthHeader;

            if (gcpLengthHeader === undefined) {
                // Application error; no localization necessary.
                throw new Error("GS1 Company Prefix length header not loaded");
            }

            if (!(appData instanceof Uint8Array)) {
                // Application error; no localization necessary.
                throw new Error("Invalid GS1 Company Prefix length data");
            }

            return {
                ...gcpLengthHeader,
                data: appData
            };
        });
    }
}
