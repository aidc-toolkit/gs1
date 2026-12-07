import { LocalAppDataStorage } from "@aidc-toolkit/core";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
    GCPLength,
    type GCPLengthData,
    IdentifierTypes,
    PrefixManager,
    PrefixTypes,
    PrefixValidator,
    RemoteGCPLengthCache
} from "../../src/index.js";

import { DATA_DIRECTORY } from "./data-directory.js";
import { GCPLengthCacheBinary } from "./gcp-length-cache-binary.js";
import { GCPLengthCacheJSON } from "./gcp-length-cache-json.js";

const NEXT_CHECK_DATE_TIME_PATH = path.resolve(DATA_DIRECTORY, "gcp-length-next-check-date-time.json");

const BINARY_HEADER_PATH = path.resolve(DATA_DIRECTORY, "gcp-length-header.json");

const BINARY_DATA_PATH = path.resolve(DATA_DIRECTORY, "gcp-length-data.bin");

const BINARY_1_HEADER_PATH = path.resolve(DATA_DIRECTORY, "gcp-length-header-1.json");

const BINARY_1_DATA_PATH = path.resolve(DATA_DIRECTORY, "gcp-length-data-1.bin");

const BINARY_2_HEADER_PATH = path.resolve(DATA_DIRECTORY, "gcp-length-header-2.json");

const BINARY_2_DATA_PATH = path.resolve(DATA_DIRECTORY, "gcp-length-data-2.bin");

// Type Root is not exported.
type Root = GCPLength["root"];

// Type Node is not exported.
type Node = Root["childNodes"][number];

describe("GS1 Company Prefix length", () => {
    function verifyEqual(prefix: string, node1: Node | undefined, node2: Node | undefined): void {
        if (node1 !== undefined) {
            if (node2 === undefined) {
                throw new RangeError(`Prefix ${prefix}: node1 defined, node2 undefined`);
            }

            if ("length" in node1) {
                if (!("length" in node2)) {
                    throw new RangeError(`Prefix ${prefix}: node1 is leaf, node2 is branch`);
                }

                if (node1.length !== node2.length) {
                    throw new RangeError(`Prefix ${prefix}: node1.length = ${node1.length}, node2.length = ${node2.length}`);
                }
            } else if (!("length" in node2)) {
                for (let index = 0; index < 10; index++) {
                    verifyEqual(`${prefix}${index}`, node1.childNodes[index], node2.childNodes[index]);
                }
            } else {
                throw new RangeError(`Prefix ${prefix}: node1 is branch, node2 is leaf`);
            }
        } else if (node2 !== undefined) {
            throw new RangeError(`Prefix ${prefix}: node1 undefined, node2 defined`);
        }
    }

    function rm(...paths: string[]): void {
        for (const path of paths) {
            fs.rmSync(path, {
                force: true
            });
        }
    }

    function rmCache(): void {
        rm(
            NEXT_CHECK_DATE_TIME_PATH,
            BINARY_HEADER_PATH,
            BINARY_DATA_PATH,
            BINARY_1_HEADER_PATH,
            BINARY_1_DATA_PATH,
            BINARY_2_HEADER_PATH,
            BINARY_2_DATA_PATH
        );
    }

    function save(fileName: string, index: number): void {
        fs.renameSync(fileName, fileName.replace(".", `-${index}.`));
    }

    function saveBinary(index: number): void {
        save(BINARY_HEADER_PATH, index);
        save(BINARY_DATA_PATH, index);
    }

    function restore(fileName: string, index: number): void {
        fs.renameSync(fileName.replace(".", `-${index}.`), fileName);
    }

    function restoreBinary(index: number): void {
        restore(BINARY_HEADER_PATH, index);
        restore(BINARY_DATA_PATH, index);
    }

    beforeAll(rmCache);
    afterAll(rmCache);

    test("Load", async () => {
        const appDataStorage = await LocalAppDataStorage.get(DATA_DIRECTORY);

        const gcpLengthCacheJSON1 = new GCPLengthCacheJSON(appDataStorage, 1);
        const gcpLengthCacheJSON2 = new GCPLengthCacheJSON(appDataStorage, 2);
        const gcpLengthCacheBinary1 = new GCPLengthCacheBinary(appDataStorage, 1);
        const gcpLengthCacheBinary2 = new GCPLengthCacheBinary(appDataStorage, 2);

        let root1: Root | undefined;
        let root2: Root | undefined;
        let nextCheckDateTime: Date | undefined;

        const gcpLengthJSON1 = new GCPLength(gcpLengthCacheJSON1);

        // Binary not available, JSON 1 available.
        await expect(gcpLengthJSON1.load().then(() => {
            root1 = gcpLengthJSON1.root;
        })).resolves.not.toThrow(RangeError);

        nextCheckDateTime = await gcpLengthCacheJSON1.nextCheckDateTime;

        expect(root1).not.toBeUndefined();
        expect(nextCheckDateTime).not.toBeUndefined();

        // Check next check date/time is a day from now.
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion -- Known to be defined.
        expect(new Date().getTime() + 24 * 60 * 60 * 1000 - nextCheckDateTime!.getTime()).toBeLessThan(10000);

        const gcpLengthBinary1 = new GCPLength(gcpLengthCacheBinary1);

        // Binary available, binary 1 not available but not in next check date/time window.
        await expect(gcpLengthBinary1.load().then(() => {
            root2 = gcpLengthBinary1.root;
        })).resolves.not.toThrow(RangeError);

        expect(root2).not.toBeUndefined();

        // Load from JSON 1 equal to load from binary.
        expect(() => {
            verifyEqual("", root1, root2);
        }).not.toThrow(RangeError);

        saveBinary(1);
        rm(NEXT_CHECK_DATE_TIME_PATH);

        const gcpLengthJSON2 = new GCPLength(gcpLengthCacheJSON2);

        // Binary not available, JSON 2 available.
        await expect(gcpLengthJSON2.load().then(() => {
            root2 = gcpLengthJSON2.root;
        })).resolves.not.toThrow(RangeError);

        nextCheckDateTime = await gcpLengthCacheJSON2.nextCheckDateTime;

        expect(root2).not.toBeUndefined();
        expect(nextCheckDateTime).not.toBeUndefined();

        saveBinary(2);
        restoreBinary(1);

        const gcpLengthBinary2 = new GCPLength(gcpLengthCacheBinary2);

        // Binary available, binary 2 available and more recent but not in next check date/time window.
        await expect(gcpLengthBinary2.load().then(() => {
            root2 = gcpLengthBinary2.root;
        })).resolves.not.toThrow(RangeError);

        // No change.
        expect(() => {
            verifyEqual("", root1, root2);
        }).not.toThrow(RangeError);

        await gcpLengthCacheBinary2.update(new Date());

        // Binary 1 available, binary 2 available and more recent and in next check date/time window.
        await expect(gcpLengthBinary2.load().then(() => {
            root2 = gcpLengthBinary2.root;
        })).resolves.not.toThrow(RangeError);

        expect(root2).not.toBeUndefined();

        // Load from binary 1 not equal to load from binary 2.
        expect(() => {
            verifyEqual("", root1, root2);
        }).toThrow(RangeError);
    });

    test("Identifiers", async () => {
        const gcpLengthCacheJSON2 = new class extends GCPLengthCacheJSON {
            override get nextCheckDateTime(): Promise<Date | undefined> {
                return Promise.resolve(undefined);
            }

            override get cacheDateTime(): Promise<Date | undefined> {
                return Promise.resolve(undefined);
            }

            override async update(): Promise<void> {
                return Promise.resolve();
            }
        }(await LocalAppDataStorage.get(DATA_DIRECTORY), 2);

        const gcpLengthJSON2 = new GCPLength(gcpLengthCacheJSON2);

        await expect(gcpLengthJSON2.load()).resolves.not.toThrow(RangeError);

        function testIdentifiers(prefixManager: PrefixManager, prefixLength: number): void {
            expect(gcpLengthJSON2.lengthOf(IdentifierTypes.GTIN, prefixManager.gtinCreator.create(0, true))).toBe(prefixLength);
            expect(gcpLengthJSON2.lengthOf(IdentifierTypes.GTIN, prefixManager.gtinCreator.createGTIN14("4", 0, true))).toBe(prefixLength);

            if (prefixManager.prefixType !== PrefixTypes.GS18Prefix) {
                expect(gcpLengthJSON2.lengthOf(IdentifierTypes.GLN, prefixManager.glnCreator.create(0, true))).toBe(prefixLength);
                expect(gcpLengthJSON2.lengthOf(IdentifierTypes.SSCC, prefixManager.ssccCreator.create(0, true))).toBe(prefixLength);
                expect(gcpLengthJSON2.lengthOf(IdentifierTypes.GRAI, prefixManager.graiCreator.create(0, true))).toBe(prefixLength);
                expect(gcpLengthJSON2.lengthOf(IdentifierTypes.GRAI, prefixManager.graiCreator.createSerialized(0, "ABCD1234", true))).toBe(prefixLength);
                expect(gcpLengthJSON2.lengthOf(IdentifierTypes.GIAI, prefixManager.giaiCreator.create("EFGH5678"))).toBe(prefixLength);
            }
        }

        const gcpLengthJSON = gcpLengthCacheJSON2.sourceData;
        const entries = gcpLengthJSON.GCPPrefixFormatList.entry;

        for (let i = 0; i < 1000; i++) {
            // First entry is in range of "unused to avoid collision with GTIN-8".
            const entryIndex = Math.floor(Math.random() * (entries.length - 1)) + 1;
            const gcpLengthJSONEntry = entries[entryIndex];

            const prefixLength = gcpLengthJSONEntry.gcpLength;
            const testPrefixLength = prefixLength !== 0 ? prefixLength : Math.max(PrefixValidator.GS1_COMPANY_PREFIX_MINIMUM_LENGTH, PrefixValidator.UPC_COMPANY_PREFIX_MINIMUM_LENGTH + 1, PrefixValidator.GS1_8_PREFIX_MINIMUM_LENGTH + 5);

            let prefix = gcpLengthJSONEntry.prefix;

            while (prefix.length !== testPrefixLength) {
                prefix = `${prefix}${Math.floor(Math.random() * 10)}`;
            }

            testIdentifiers(PrefixManager.get(PrefixTypes.GS1CompanyPrefix, prefix), prefixLength);

            if (entryIndex !== entries.length - 1) {
                const nextGCPLengthJSONEntry = entries[entryIndex + 1];

                if (nextGCPLengthJSONEntry.prefix.length === gcpLengthJSONEntry.prefix.length && Number(nextGCPLengthJSONEntry.prefix) - Number(gcpLengthJSONEntry.prefix) !== 1) {
                    let nextPrefix = String(Number(gcpLengthJSONEntry.prefix) + 1).padStart(gcpLengthJSONEntry.prefix.length, "0");

                    while (nextPrefix.length !== testPrefixLength) {
                        nextPrefix = `${nextPrefix}${Math.floor(Math.random() * 10)}`;
                    }

                    testIdentifiers(PrefixManager.get(PrefixTypes.GS1CompanyPrefix, nextPrefix), -1);
                }
            }
        }
    });

    test("Remote", async () => {
        let savedNextCheckDateTime: Date | undefined;
        let savedCacheDateTime: Date | undefined;
        let savedCacheData: GCPLengthData | undefined;

        const gcpLengthCache = new class extends RemoteGCPLengthCache {
            override get nextCheckDateTime(): Promise<Date | undefined> {
                return Promise.resolve(savedNextCheckDateTime);
            }

            override get cacheDateTime(): Promise<Date | undefined> {
                return Promise.resolve(savedCacheDateTime);
            }

            override async update(nextCheckDateTime: Date, cacheDateTime?: Date, cacheData?: GCPLengthData): Promise<void> {
                savedNextCheckDateTime = nextCheckDateTime;
                savedCacheDateTime = cacheDateTime;
                savedCacheData = cacheData;

                return Promise.resolve();
            }
        }(await LocalAppDataStorage.get(DATA_DIRECTORY));

        const gcpLength = new GCPLength(gcpLengthCache);

        await expect(gcpLength.load()).resolves.not.toThrow(RangeError);

        expect(savedNextCheckDateTime).not.toBeUndefined();
        expect(savedCacheDateTime).not.toBeUndefined();
        expect(savedCacheData).not.toBeUndefined();
    });
});
