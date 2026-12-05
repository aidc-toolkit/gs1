import type { DescribedIterable, OrDescribedIterable, OrUnionIterable, UnionIterable } from "@aidc-toolkit/core";
import { type CharacterSetValidation, Exclusions, NUMERIC_CREATOR } from "@aidc-toolkit/utility";
import { checkDigit } from "../check.js";
import { type GTINDescriptor, GTINDescriptors } from "../descriptor/index.js";
import { GTINLengths } from "../gtin-length.js";
import { i18nextGS1T } from "../locale/i18n.js";
import { ConcreteGTINValidator } from "../validator/concrete-gtin-validator.js";
import type { GTINValidator, PrefixProvider } from "../validator/index.js";
import type { BaseGTINCreator } from "./base-gtin-creator.js";
import { MixinAbstractNumericIdentifierCreator } from "./mixin-abstract-numeric-identifier-creator.js";

/**
 * GTIN creator. Applicable to GTIN-13, GTIN-12, and GTIN-8 types; not applicable to GTIN-14 type.
 */
export class ConcreteGTINCreator<
    TIdentifierDescriptor extends GTINDescriptor,
    TIdentifierValidator extends TIdentifierDescriptor & GTINValidator
// @ts-expect-error -- https://github.com/microsoft/TypeScript/issues/24122
> extends MixinAbstractNumericIdentifierCreator<TIdentifierDescriptor, TIdentifierValidator, ConcreteGTINValidator<TIdentifierDescriptor>>(ConcreteGTINValidator)
    implements BaseGTINCreator<TIdentifierValidator["prefixType"]> {
    /**
     * Validation parameters for required indicator digit.
     */
    static readonly #REQUIRED_INDICATOR_DIGIT_VALIDATION: CharacterSetValidation = {
        minimumLength: 1,
        maximumLength: 1,
        component: () => i18nextGS1T("Identifier.indicatorDigit")
    };

    /**
     * Constructor.
     *
     * @param prefixProvider
     * Prefix provider.
     */
    constructor(prefixProvider: PrefixProvider) {
        super(GTINDescriptors[prefixProvider.prefixType], prefixProvider, prefixProvider.prefix);
    }

    /**
     * @inheritDoc
     */
    override get prefix(): string {
        return this.prefixProvider.prefix;
    }

    /**
     * @inheritDoc
     */
    createGTIN14(indicatorDigit: string, value: number | bigint, sparse?: boolean): string;

    /**
     * @inheritDoc
     */
    createGTIN14(indicatorDigit: string, values: UnionIterable<number | bigint>, sparse?: boolean): DescribedIterable<string, BaseGTINCreator<
        TIdentifierValidator["prefixType"]
    >>;

    createGTIN14(indicatorDigit: string, valueOrValues: OrUnionIterable<number | bigint>, sparse?: boolean): OrDescribedIterable<string, BaseGTINCreator<
        TIdentifierValidator["prefixType"]
    >> {
        NUMERIC_CREATOR.validate(indicatorDigit, ConcreteGTINCreator.#REQUIRED_INDICATOR_DIGIT_VALIDATION);

        const gs1CompanyPrefix = this.prefixProvider.gs1CompanyPrefix;
        const referenceLength = GTINLengths.GTIN13 - gs1CompanyPrefix.length - 1;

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
            const partialIdentifier = indicatorDigit + gs1CompanyPrefix + reference;

            return partialIdentifier + checkDigit(partialIdentifier);
        }

        return typeof valueOrValues !== "object" ?
            NUMERIC_CREATOR.create(referenceLength, valueOrValues, Exclusions.None, sparse === true ? this.tweak : undefined, createFinal) :
            NUMERIC_CREATOR.create(referenceLength, valueOrValues, Exclusions.None, sparse === true ? this.tweak : undefined, createFinal, this);
    }
}
