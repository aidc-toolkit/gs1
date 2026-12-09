import { getLogger, mapIterable, omit, type OrIterable, Timeout } from "@aidc-toolkit/core";
import type { Logger } from "tslog";
import { type IdentifierType, IdentifierTypes } from "../identifier-type.js";
import { LeaderTypes } from "../leader-type.js";
import { i18nextGS1T } from "../locale/i18n.js";
import { getIdentifierValidator, GTINValidator, isNumericIdentifierValidator } from "../validator/index.js";
import type { GCPLengthCache } from "./gcp-length-cache.js";
import { type GCPLengthData, isGCPLengthData } from "./gcp-length-data.js";
import { type Branch, type InterimBranch, isLeaf, type Node, type Root } from "./gcp-length-tree.js";

/**
 * GS1 Company Prefix length service. The constructor takes a {@linkcode GCPLengthCache} object, which is responsible
 * for managing the cache and source.
 *
 * The first step is to load the GS1 Company Prefix length data. This is done using the
 * {@linkcode GCPLength.load | load()} method, which works as follows:
 *
 * - If the next check date/time is in the future, the method returns immediately, regardless of whether any data is
 * available. It does this to prevent a large number of requests to the source in the event of a failure.
 * - Otherwise, if the cache date/time is undefined or less than the source date/time, it loads from the source,
 * converts the data if necessary, and updates the cache.
 * - Otherwise, it continues with the cached data.
 * - The next check date/time is updated to the later of the source date/time plus one week and the current date/time
 * plus one day.
 *
 * The base class implementation of the `GCPLengthCache` manages only the cache itself, and it requires an
 * application-provided storage implementation. The source is expected to be either a {@linkcode GCPLengthData} object
 * (created via another cache implementation) or a {@linkcode GCPLengthSourceJSON} object, which is the format of the
 * file provided by GS1.
 *
 * Once the data is loaded, the {@linkcode GCPLength.lengthOf | lengthOf()} method can be used to get the length of a
 * GS1 Company Prefix for an identifier type and identifier.
 */
export class GCPLength {
    /**
     * Entry in binary data to indicate that child node is undefined.
     */
    static readonly #BINARY_UNDEFINED = 0x0F;

    /**
     * Entry in binary data to indicate that child node is a branch.
     */
    static readonly #BINARY_BRANCH = 0x0E;

    /**
     * Retry delay in case of load failure (one hour).
     */
    static readonly #RETRY_DELAY = 60 * 60 * 1000;

    /**
     * GS1 Company Prefix length cache.
     */
    readonly #gcpLengthCache: GCPLengthCache;

    /**
     * If true, update is scheduled automatically.
     */
    readonly #autoUpdate: boolean;

    /**
     * Logger.
     */
    readonly #logger: Logger<object>;

    /**
     * GS1 Company Prefix length tree root.
     */
    #root?: Root;

    /**
     * Timeout.
     */
    #timeout?: Timeout;

    /**
     * Shared global instance if any.
     */
    static #instance?: GCPLength;

    /**
     * Constructor. No data is loaded in the constructor; client applications are responsible for calling {@linkcode
     * GCPLength.load} after construction, which will load the data and then set a background timeout to refresh it
     * periodically.
     *
     * An alternative (and preferred) approach is to rely solely on the global instance {@linkcode GCPLength.instance},
     * which is constructed and loaded via {@linkcode GCPLength.initialize}.
     *
     * @param gcpLengthCache
     * GS1 Company Prefix length cache.
     *
     * @param autoUpdate
     * If true, update is scheduled automatically.
     *
     * @param logger
     * Logger.
     */
    constructor(gcpLengthCache: GCPLengthCache, autoUpdate = true, logger = getLogger()) {
        this.#gcpLengthCache = gcpLengthCache;
        this.#autoUpdate = autoUpdate;
        this.#logger = logger.getSubLogger({
            name: "GCP Length"
        });
    }

    /**
     * Initialize the shared global instance and load its data. Repeated calls reassign the shared global instance.
     *
     * @param gcpLengthCache
     * GS1 Company Prefix length cache.
     *
     * @param autoUpdate
     * If true, update is scheduled automatically.
     *
     * @param logger
     * Logger.
     */
    static async initialize(gcpLengthCache: GCPLengthCache, autoUpdate = true, logger = getLogger()): Promise<void> {
        this.#instance = new GCPLength(gcpLengthCache, autoUpdate, logger);

        await this.#instance.load();
    }

    /**
     * Shared global instance.
     */
    static get instance(): GCPLength {
        if (this.#instance === undefined) {
            throw new RangeError(i18nextGS1T("GCPLength.instanceNotInitialized"));
        }

        return this.#instance;
    }

    /**
     * GS1 Company Prefix length tree root.
     */
    get root(): Root {
        if (this.#root === undefined) {
            throw new RangeError(i18nextGS1T("GCPLength.lengthDataNotLoaded"));
        }

        return this.#root;
    }

    /**
     * Date/time the GS1 Company Prefix length data was last updated.
     */
    get dateTime(): Date {
        return this.root.dateTime;
    }

    /**
     * Disclaimer for the GS1 Company Prefix length data.
     */
    get disclaimer(): string {
        return this.root.disclaimer;
    }

    /**
     * Build the GS1 Company Prefix length tree from a binary data array.
     *
     * @param binaryData
     * Binary data array.
     *
     * @param childNodes
     * Child nodes array to fill.
     *
     * @param startIndex
     * Start index into binary data array.
     *
     * @returns
     * End index into binary data array.
     */
    static #fromBinary(binaryData: Uint8Array, childNodes: Array<Node | undefined>, startIndex: number): number {
        let endIndex = startIndex;

        const decompressedLengths = new Array<number>(10);

        // Decompress lengths for the child nodes.
        for (let childNodeIndex = 0; childNodeIndex < 10; childNodeIndex += 2) {
            const byte = binaryData[endIndex++];

            decompressedLengths[childNodeIndex] = byte >> 4;
            decompressedLengths[childNodeIndex + 1] = byte & 0x0F;
        }

        for (let childNodeIndex = 0; childNodeIndex < 10; childNodeIndex++) {
            const length = decompressedLengths[childNodeIndex];

            if (length !== GCPLength.#BINARY_UNDEFINED) {
                let childNode: Node;

                if (length === GCPLength.#BINARY_BRANCH) {
                    const childNodes: Array<Node | undefined> = [];

                    endIndex = GCPLength.#fromBinary(binaryData, childNodes, endIndex);

                    childNode = {
                        childNodes
                    };
                } else {
                    childNode = {
                        length
                    };
                }

                // eslint-disable-next-line no-param-reassign -- Purpose is to build tree.
                childNodes[childNodeIndex] = childNode;
            }
        }

        return endIndex;
    }

    /**
     * Add an entry to the tree by recursively walking the tree to a leaf.
     *
     * @param branch
     * Current (interim) branch under construction.
     *
     * @param prefix
     * Remainder of current prefix.
     *
     * @param length
     * Current prefix length.
     *
     * @returns
     * Number of branches added; used to determine size of binary array.
     */
    static #addEntry(branch: InterimBranch, prefix: string, length: number): number {
        const childNodes = branch.childNodes;
        const digit = Number(prefix.charAt(0));

        let branchesAdded = 0;

        // Node at digit is defined if another prefix with the same start digits got here first.
        let childBranch = childNodes[digit];

        if (prefix.length !== 1) {
            if (childBranch === undefined) {
                childBranch = {
                    childNodes: []
                };

                // Add the child branch.
                childNodes[digit] = childBranch;

                branchesAdded++;
            } else if (isLeaf(childBranch)) {
                // File format error or application bug; localization not necessary.
                throw new Error("Overlapping entry");
            }

            // Continue with remainder of prefix.
            branchesAdded += GCPLength.#addEntry(childBranch, prefix.substring(1), length);
        } else {
            if (childBranch !== undefined) {
                // File format error or application bug; localization not necessary.
                throw new Error("Duplicate entry");
            }

            childNodes[digit] = {
                length
            };
        }

        return branchesAdded;
    }

    /**
     * Get the length of a child node if defined and it's a leaf, otherwise mark it with 0x0E if defined (branch) or 0x0F
     * (no branch) if not.
     *
     * @param childNode
     * Child node.
     *
     * @returns
     * Child node length, 0x0E (branch), or 0x0F (undefined).
     */
    static #childNodeValue(childNode: Node | undefined): number {
        return childNode !== undefined ? isLeaf(childNode) ? childNode.length : GCPLength.#BINARY_BRANCH : GCPLength.#BINARY_UNDEFINED;
    }

    /**
     * Add a branch to a binary data array.
     *
     * @param binaryData
     * Binary data array.
     *
     * @param branch
     * Branch.
     *
     * @param startIndex
     * Start index into binary data array.
     *
     * @returns
     * End index into binary data array.
     */
    static #toBinary(binaryData: Uint8Array, branch: Branch, startIndex: number): number {
        let endIndex = startIndex;

        const childNodes = branch.childNodes;

        // Add length or non-leaf indicators, compressing 10 nibbles into 5 bytes.
        for (let childNodeIndex = 0; childNodeIndex < 10; childNodeIndex += 2) {
            // eslint-disable-next-line no-param-reassign -- Purpose is to build array.
            binaryData[endIndex++] = (GCPLength.#childNodeValue(childNodes[childNodeIndex]) << 4) | GCPLength.#childNodeValue(childNodes[childNodeIndex + 1]);
        }

        // Process child nodes.
        for (const childNode of childNodes) {
            if (childNode !== undefined && !isLeaf(childNode)) {
                endIndex = GCPLength.#toBinary(binaryData, childNode, endIndex);
            }
        }

        return endIndex;
    }

    /**
     * Add days to a date.
     *
     * @param date
     * Date.
     *
     * @param days
     * Days.
     *
     * @returns
     * Future date.
     */
    static #addDays(date: Date, days: number): Date {
        const futureDate = new Date(date);

        futureDate.setDate(futureDate.getDate() + days);

        return futureDate;
    }

    /**
     * Load the GS1 Company Prefix length data. If the data has already been loaded, it will be reloaded if the data is
     * at least a week old, a check for an update was made more than a day ago, and an update is present. Regardless of
     * success or failure, a {@linkcode Timeout} is set or reset to check for updates if auto-update was specified in
     * the constructor.
     */
    async load(): Promise<void> {
        const gcpLengthCache = this.#gcpLengthCache;
        const logger = this.#logger;

        /**
         * Log a date/time element.
         *
         * @param type
         * Element type.
         *
         * @param dateTime
         * Date/time element.
         */
        function logDateTime(type: string, dateTime: Date | undefined): void {
            logger.info(`${type} date/time is ${dateTime?.toISOString()}`);
        }

        let [nextCheckDateTime, cacheDateTime] = await Promise.all([
            gcpLengthCache.nextCheckDateTime,
            gcpLengthCache.cacheDateTime
        ]).then(async ([nextCheckDateTime, cacheDateTime]) => {
            // Root is undefined if this is the first load or retrying after initial failure.
            if (this.#root === undefined && cacheDateTime !== undefined) {
                const cacheData = await gcpLengthCache.cacheData;

                const childNodes: Array<Node | undefined> = [];

                GCPLength.#fromBinary(cacheData.data, childNodes, 0);

                this.#root = {
                    ...omit(cacheData, "data"),
                    childNodes
                };

                logger.info("Loaded from cache");
            }

            return [nextCheckDateTime, cacheDateTime];
        }).catch((e: unknown) => {
            logger.error("Error loading from cache", e);

            // Setting next check date/time and cache date/time to undefined will force reload from source.
            return [undefined, undefined];
        });

        logDateTime("Next check", nextCheckDateTime);
        logDateTime("Cache", cacheDateTime);

        let timeoutAfterOrAt: number | Date = GCPLength.#RETRY_DELAY;

        try {
            const now = new Date();

            if (nextCheckDateTime === undefined || nextCheckDateTime.getTime() <= now.getTime()) {
                const sourceDateTime = await gcpLengthCache.sourceDateTime;

                logDateTime("Source", sourceDateTime);

                const tomorrow = GCPLength.#addDays(now, 1);

                if (cacheDateTime === undefined || cacheDateTime.getTime() < sourceDateTime.getTime()) {
                    logger.info("Source has been updated");

                    let root: Root;

                    const sourceData = await gcpLengthCache.sourceData;

                    let cacheData: GCPLengthData;

                    if (isGCPLengthData(sourceData)) {
                        logger.debug("Source data is native");

                        const childNodes: Array<Node | undefined> = [];

                        GCPLength.#fromBinary(sourceData.data, childNodes, 0);

                        root = {
                            dateTime: sourceData.dateTime,
                            disclaimer: sourceData.disclaimer,
                            childNodes
                        };

                        cacheData = sourceData;
                    } else {
                        logger.debug("Source data is JSON");

                        const interimRoot: InterimBranch = {
                            childNodes: []
                        };

                        let branchesAdded = 1;

                        for (const entry of sourceData.GCPPrefixFormatList.entry) {
                            branchesAdded += GCPLength.#addEntry(interimRoot, entry.prefix, entry.gcpLength);
                        }

                        logger.debug(`Total number of branches added is ${branchesAdded}`);

                        root = {
                            dateTime: new Date(sourceData.GCPPrefixFormatList.date),
                            // Join disclaimer as a single string.
                            disclaimer: `${sourceData._disclaimer.reduce<string[]>((lines, line) => {
                                if (lines.length === 0 || lines[lines.length - 1] === "" || line === "") {
                                    lines.push(line);
                                } else {
                                    // Lines are part of the same paragraph.
                                    lines.push(`${lines.pop()} ${line}`);
                                }

                                return lines;
                            }, []).join("\n")}\n`,
                            ...interimRoot
                        };

                        // Each branch has ten (some possibly undefined) entries, two per byte.
                        const data = new Uint8Array(branchesAdded * 5);

                        GCPLength.#toBinary(data, root, 0);

                        cacheData = {
                            ...omit(root, "childNodes"),
                            data
                        };
                    }

                    this.#root = root;

                    // Next check date/time is a week from source date/time or tomorrow, whichever is later.
                    nextCheckDateTime = GCPLength.#addDays(sourceDateTime, 7);
                    if (nextCheckDateTime.getTime() < tomorrow.getTime()) {
                        nextCheckDateTime = tomorrow;
                    }

                    cacheDateTime = sourceDateTime;

                    await gcpLengthCache.update(nextCheckDateTime, cacheDateTime, cacheData);
                } else {
                    logger.info("Cache is up to date");

                    // Next check date/time is tomorrow.
                    nextCheckDateTime = tomorrow;

                    await gcpLengthCache.update(nextCheckDateTime);
                }

                logDateTime("Updated next check", nextCheckDateTime);
            }

            // Load successful; set timeout per update logic.
            timeoutAfterOrAt = nextCheckDateTime;
        } catch (e: unknown) {
            logger.error("Error loading source data", e);

            throw e;
        } finally {
            if (this.#autoUpdate) {
                if (this.#timeout === undefined) {
                    const weakThis = new WeakRef(this);

                    this.#timeout = Timeout.set(() => {
                        // Weak reference allows GCPLength object to go out of scope without timeout hanging on to it.
                        const gcpLength = weakThis.deref();

                        if (gcpLength !== undefined) {
                            gcpLength.load().catch(() => {
                                // Do nothing; error is logged elsewhere.
                            });
                        }
                    }, timeoutAfterOrAt);
                } else {
                    // Reset the timeout.
                    this.#timeout.reset(timeoutAfterOrAt);
                }
            }
        }
    }

    /**
     * Get the length of a GS1 Company Prefix for an identifier.
     *
     * @param identifierType
     * Identifier type.
     *
     * @param identifier
     * Identifier.
     *
     * @returns
     * Length of GS1 Company Prefix, 0 if not a GS1 Company Prefix, or -1 if not found.
     */
    lengthOf(identifierType: IdentifierType, identifier: string): number;

    /**
     * Get the lengths of GS1 Company Prefixes for multiple identifiers.
     *
     * @param identifierType
     * Identifier type.
     *
     * @param identifiers
     * Identifiers.
     *
     * @returns
     * Lengths of GS1 Company Prefixes, 0 if not a GS1 Company Prefix, or -1 if not found.
     */
    lengthOf(identifierType: IdentifierType, identifiers: Iterable<string>): Iterable<number>;

    lengthOf(identifierType: IdentifierType, identifierOrIdentifiers: OrIterable<string>): OrIterable<number> {
        const logger = this.#logger;
        const root = this.root;

        /**
         * Validate an identifier and get the length of its GS1 Company Prefix.
         *
         * @param identifier
         * Identifier.
         *
         * @returns
         * Length of GS1 Company Prefix, 0 if not a GS1 Company Prefix, or -1 if not found.
         */
        function validateAndLengthOf(identifier: string): number {
            let identifierPrefix: string;

            if (identifierType === IdentifierTypes.GTIN) {
                // Convert the GTIN to GTIN-14 and extract the identifier prefix at the first character.
                identifierPrefix = GTINValidator.convertToGTIN14("", identifier).substring(1);
            } else {
                const identifierValidator = getIdentifierValidator(identifierType);

                identifierValidator.validate(identifier);

                identifierPrefix = !isNumericIdentifierValidator(identifierValidator) || identifierValidator.leaderType !== LeaderTypes.ExtensionDigit ? identifier : identifier.substring(1);
            }

            logger.trace(() => `Identifier ${identifier} normalized to ${identifierPrefix}`);

            let node: Node | undefined = root;

            let digitIndex = 0;

            // Traverse tree until exhausted or at a leaf.
            while (node !== undefined && !isLeaf(node)) {
                node = node.childNodes[Number(identifierPrefix.charAt(digitIndex++))];
            }

            logger.trace(() => `Leaf ${node !== undefined ? "" : "not "}found after ${digitIndex} characters`);

            return node?.length ?? -1;
        }

        return typeof identifierOrIdentifiers !== "object" ?
            validateAndLengthOf(identifierOrIdentifiers) :
            mapIterable(identifierOrIdentifiers, validateAndLengthOf);
    }
}
