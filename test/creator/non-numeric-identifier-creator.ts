import { DEFAULT_LANGUAGE } from "@aidc-toolkit/core";
import { Exclusions, NUMERIC_CREATOR, Sequence } from "@aidc-toolkit/utility";
import { describe, expect, test } from "vitest";
import {
    AI39_CREATOR,
    AI82_CREATOR,
    ContentCharacterSets,
    hasValidCheckCharacterPair,
    isIdentifierCreator,
    isNonNumericIdentifierCreator,
    type NonNumericIdentifierCreator
} from "../../src/index.js";

const TEST_REFERENCE_LENGTH = 2;

export function testNonNumericIdentifierCreator(creator: NonNumericIdentifierCreator): void {
    describe(creator.identifierType, () => {
        const prefix = creator.prefix;
        const prefixLength = prefix.length;
        const referenceLength = creator.length - prefixLength - 2 * Number(creator.requiresCheckCharacterPair);
        const referenceCount = creator.referenceCreator.characterSetSize ** TEST_REFERENCE_LENGTH;
        const referenceSubstringStart = prefixLength;
        const referenceSubstringEnd = prefixLength + TEST_REFERENCE_LENGTH;

        test("Mapping", () => {
            expect(isIdentifierCreator(creator)).toBe(true);
            expect(isNonNumericIdentifierCreator(creator)).toBe(true);
        });

        test("Straight", () => {
            expect(creator.referenceLength).toBe(referenceLength);

            let index = 0;

            for (const identifier of creator.create(creator.referenceCreator.create(TEST_REFERENCE_LENGTH, new Sequence(0, referenceCount)))) {
                expect(() => {
                    creator.validate(identifier);
                }).not.toThrow(RangeError);

                expect(Number(creator.referenceCreator.valueFor(identifier.substring(referenceSubstringStart, referenceSubstringEnd)))).toBe(index);

                expect(identifier.length).toBeLessThanOrEqual(creator.length);
                expect(identifier.substring(0, prefixLength)).toBe(prefix);
                expect(!creator.requiresCheckCharacterPair || hasValidCheckCharacterPair(identifier)).toBe(true);

                expect(identifier).toBe(creator.referenceCreator.create(TEST_REFERENCE_LENGTH, index, Exclusions.None, undefined, creator.create.bind(creator)));

                index++;
            }

            expect(index).toBe(referenceCount);
        });

        test("Sparse", () => {
            let sequential = true;

            let index = 0;

            for (const identifier of creator.create(creator.referenceCreator.create(TEST_REFERENCE_LENGTH, new Sequence(0, referenceCount), Exclusions.None, 123456n))) {
                expect(() => {
                    creator.validate(identifier);
                }).not.toThrow(RangeError);

                expect(Number(creator.referenceCreator.valueFor(identifier.substring(referenceSubstringStart, referenceSubstringEnd), Exclusions.None, 123456n))).toBe(index);

                sequential &&= Number(creator.referenceCreator.valueFor(identifier.substring(referenceSubstringStart, referenceSubstringEnd))) === index;

                expect(identifier.length).toBeLessThanOrEqual(creator.length);
                expect(identifier.substring(0, prefixLength)).toBe(prefix);
                expect(!creator.requiresCheckCharacterPair || hasValidCheckCharacterPair(identifier)).toBe(true);

                expect(identifier).toBe(creator.referenceCreator.create(TEST_REFERENCE_LENGTH, index, Exclusions.None, 123456n, creator.create.bind(creator)));

                index++;
            }

            expect(sequential).toBe(false);
            expect(index).toBe(referenceCount);
        });

        test("Not all numeric", () => {
            expect(() => {
                creator.validate(creator.create("01234"), {
                    exclusion: Exclusions.AllNumeric
                });
            }).toThrow("Reference can't be all-numeric");

            expect(() => {
                creator.validate(creator.create("O1234"), {
                    exclusion: Exclusions.AllNumeric
                });
            }).not.toThrow(RangeError);
        });

        test("Described iterable", () => {
            expect(() => creator.create(NUMERIC_CREATOR.create(creator.referenceLength, new Sequence(0, 10)))).not.toThrow(RangeError);

            const incompatibleCharacterSetErrorMessage = "Incompatible character set for reference";

            expect(() => creator.create((creator.referenceCharacterSet === ContentCharacterSets.AI82 ? AI39_CREATOR : AI82_CREATOR).create(creator.referenceLength, new Sequence(0, 10)))).toThrow(incompatibleCharacterSetErrorMessage);

            const invalidLengthErrorMessage = `Length ${(creator.referenceLength + 1).toLocaleString(DEFAULT_LANGUAGE)} of reference must be less than or equal to ${creator.referenceLength.toLocaleString(DEFAULT_LANGUAGE)}`;

            expect(() => creator.create(creator.referenceCreator.create(creator.referenceLength + 1, new Sequence(0, 10)))).toThrow(invalidLengthErrorMessage);
        });
    });
}
