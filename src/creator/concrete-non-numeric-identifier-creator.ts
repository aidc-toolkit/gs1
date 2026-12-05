import {
    createDescribedIterable,
    type DescribedIterable,
    getIterableDescriptor,
    mapIterable,
    type OrDescribedIterable,
    type OrIterable
} from "@aidc-toolkit/core";
import { CharacterSetCreator, type CharacterSetValidation, i18nextUtilityT } from "@aidc-toolkit/utility";
import { checkCharacterPair } from "../check.js";
import {
    getIdentifierDescriptor,
    type NonNumericIdentifierDescriptor,
    NonNumericIdentifierDescriptors
} from "../descriptor/index.js";
import { i18nextGS1T } from "../locale/i18n.js";
import { ConcreteNonNumericIdentifierValidator } from "../validator/concrete-non-numeric-identifier-validator.js";
import type {
    NonNumericIdentifierValidation,
    NonNumericIdentifierValidator,
    PrefixProvider
} from "../validator/index.js";
import type { BaseNonNumericIdentifierCreator } from "./base-non-numeric-identifier-creator.js";
import { MixinAbstractIdentifierCreator } from "./mixin-abstract-identifier-creator.js";

/**
 * Concrete non-numeric identifier creator.
 */
export class ConcreteNonNumericIdentifierCreator<
    TIdentifierDescriptor extends NonNumericIdentifierDescriptor,
    TIdentifierValidator extends TIdentifierDescriptor & NonNumericIdentifierValidator
// @ts-expect-error -- https://github.com/microsoft/TypeScript/issues/24122
> extends MixinAbstractIdentifierCreator<TIdentifierDescriptor, TIdentifierValidator, NonNumericIdentifierValidation, ConcreteNonNumericIdentifierValidator<TIdentifierDescriptor>>(ConcreteNonNumericIdentifierValidator)
    implements BaseNonNumericIdentifierCreator<TIdentifierValidator["identifierType"], TIdentifierValidator["referenceCharacterSet"]> {
    /**
     * Reference validation parameters.
     */
    readonly #referenceValidation: CharacterSetValidation;

    /**
     * Constructor.
     *
     * @param identifierType
     * Identifier type.
     *
     * @param prefixProvider
     * Prefix provider.
     */
    constructor(identifierType: TIdentifierValidator["identifierType"], prefixProvider: PrefixProvider) {
        super(NonNumericIdentifierDescriptors[identifierType], prefixProvider, prefixProvider.gs1CompanyPrefix, 2 * Number(getIdentifierDescriptor(identifierType).requiresCheckCharacterPair));

        this.#referenceValidation = {
            minimumLength: 1,
            // Maximum reference length has to account for prefix and check character pair.
            maximumLength: this.referenceLength,
            component: () => i18nextGS1T("Identifier.reference")
        };
    }

    /**
     * @inheritDoc
     */
    create(reference: string): string;

    /**
     * @inheritDoc
     */
    create(references: Iterable<string>): DescribedIterable<string, typeof this>;

    create(referenceOrReferences: OrIterable<string>): OrDescribedIterable<string, typeof this> {
        let result: OrDescribedIterable<string, typeof this>;

        const referenceCreator = this.referenceCreator;
        const referenceValidation = this.#referenceValidation;
        const prefix = this.prefix;
        const requiresCheckCharacterPair = this.requiresCheckCharacterPair;

        /**
         * Create the final identifier.
         *
         * @param reference
         * Reference.
         *
         * @returns
         * Identifier.
         */
        function createFinal(reference: string): string {
            const partialIdentifier = prefix + reference;

            return requiresCheckCharacterPair ? partialIdentifier + checkCharacterPair(partialIdentifier) : partialIdentifier;
        }

        if (typeof referenceOrReferences !== "object") {
            referenceCreator.validate(referenceOrReferences, referenceValidation);
            
            result = createFinal(referenceOrReferences);
        } else {
            let validatedReferences;

            const iterableDescriptor = getIterableDescriptor(referenceOrReferences);

            if (iterableDescriptor !== undefined && iterableDescriptor.source instanceof CharacterSetCreator) {
                // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- Character set creator additional data is the length.
                const length = iterableDescriptor.additionalData as number;

                if (!referenceCreator.isSubset(iterableDescriptor.source)) {
                    throw new RangeError(i18nextGS1T("Identifier.invalidCharacterSet", {
                        component: i18nextGS1T("Identifier.reference")
                    }));
                }

                if (length > this.referenceLength) {
                    throw new RangeError(i18nextUtilityT("CharacterSetValidator.lengthMustBeLessThanOrEqualTo", {
                        length,
                        maximumLength: this.referenceLength
                    }));
                }

                validatedReferences = referenceOrReferences;
            } else {
                validatedReferences = mapIterable(referenceOrReferences, (reference) => {
                    referenceCreator.validate(reference, referenceValidation);

                    return reference;
                });
            }

            result = createDescribedIterable(mapIterable(validatedReferences, createFinal), this);
        }

        return result;
    }
}
