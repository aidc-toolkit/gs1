import {
    createDescribedIterable,
    type DescribedIterable,
    getIterableDescriptor,
    mapIterable,
    type OrDescribedIterable,
    type OrIterable
} from "@aidc-toolkit/core";
import { CharacterSetCreator, i18nextUtilityT } from "@aidc-toolkit/utility";
import {
    type SerializableNumericIdentifierDescriptor,
    SerializableNumericIdentifierDescriptors
} from "../descriptor/index.js";
import { i18nextGS1T } from "../locale/i18n.js";
import {
    ConcreteSerializableNumericIdentifierValidator
} from "../validator/concrete-serializable-numeric-identifier-validator.js";
import type { PrefixProvider, SerializableNumericIdentifierValidator } from "../validator/index.js";
import type { BaseSerializableNumericIdentifierCreator } from "./base-serializable-numeric-identifier-creator.js";
import { MixinAbstractNonGTINNumericIdentifierCreator } from "./mixin-abstract-non-gtin-numeric-identifier-creator.js";

/**
 * Concrete serializable numeric identifier creator.
 */
export class ConcreteSerializableNumericIdentifierCreator<
    TIdentifierDescriptor extends SerializableNumericIdentifierDescriptor,
    TIdentifierValidator extends TIdentifierDescriptor & SerializableNumericIdentifierValidator
// @ts-expect-error -- https://github.com/microsoft/TypeScript/issues/24122
> extends MixinAbstractNonGTINNumericIdentifierCreator<TIdentifierDescriptor, TIdentifierValidator, ConcreteSerializableNumericIdentifierValidator<TIdentifierDescriptor>>(ConcreteSerializableNumericIdentifierValidator)
    implements BaseSerializableNumericIdentifierCreator<TIdentifierValidator["identifierType"], TIdentifierValidator["serialComponentCharacterSet"]> {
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
        super(SerializableNumericIdentifierDescriptors[identifierType], prefixProvider);
    }

    /**
     * Concatenate a validated base identifier with serial components.
     *
     * @param baseIdentifier
     * Base identifier.
     *
     * @param serialComponentOrComponents
     * Serial component or components.
     *
     * @returns
     * Serialized identifier or identifiers.
     */
    #concatenateValidated(baseIdentifier: string, serialComponentOrComponents: OrIterable<string>): OrDescribedIterable<string, BaseSerializableNumericIdentifierCreator<
        TIdentifierValidator["identifierType"],
        TIdentifierValidator["serialComponentCharacterSet"]
    >, boolean> {
        let result: OrDescribedIterable<string, BaseSerializableNumericIdentifierCreator<
            TIdentifierValidator["identifierType"],
            TIdentifierValidator["serialComponentCharacterSet"]
        >, boolean>;

        const serialComponentCreator = this.serialComponentCreator;
        const serialComponentValidation = this.serialComponentValidation;

        /**
         * Create the final identifier.
         *
         * @param serialComponent
         * Serial component.
         *
         * @returns
         * Identifier.
         */
        function createFinal(serialComponent: string): string {
            return baseIdentifier + serialComponent;
        }

        if (typeof serialComponentOrComponents !== "object") {
            serialComponentCreator.validate(serialComponentOrComponents, serialComponentValidation);

            result = createFinal(serialComponentOrComponents);
        } else {
            let validatedSerialComponents;

            const iterableDescriptor = getIterableDescriptor(serialComponentOrComponents);

            if (iterableDescriptor !== undefined && iterableDescriptor.source instanceof CharacterSetCreator) {
                // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- Character set creator additional data is the length.
                const length = iterableDescriptor.additionalData as number;

                if (!serialComponentCreator.isSubset(iterableDescriptor.source)) {
                    throw new RangeError(i18nextGS1T("Identifier.invalidCharacterSet", {
                        component: i18nextGS1T("Identifier.serialComponent")
                    }));
                }

                if (length > this.serialComponentLength) {
                    throw new RangeError(i18nextUtilityT("CharacterSetValidator.lengthMustBeLessThanOrEqualTo", {
                        length,
                        maximumLength: this.serialComponentLength
                    }));
                }

                validatedSerialComponents = serialComponentOrComponents;
            } else {
                validatedSerialComponents = mapIterable(serialComponentOrComponents, (serialComponent) => {
                    serialComponentCreator.validate(serialComponent, serialComponentValidation);

                    return serialComponent;
                });
            }

            result = createDescribedIterable(mapIterable(validatedSerialComponents, createFinal), this, true);
        }

        return result;
    }

    /**
     * @inheritDoc
     */
    createSerialized(value: number | bigint, serialComponent: string, sparse?: boolean): string;

    /**
     * @inheritDoc
     */
    createSerialized(value: number | bigint, serialComponents: Iterable<string>, sparse?: boolean): DescribedIterable<string, BaseSerializableNumericIdentifierCreator<
        TIdentifierValidator["identifierType"],
        TIdentifierValidator["serialComponentCharacterSet"]
    >, boolean>;

    createSerialized(value: number | bigint, serialComponentOrComponents: OrIterable<string>, sparse?: boolean): OrDescribedIterable<string, BaseSerializableNumericIdentifierCreator<
        TIdentifierValidator["identifierType"],
        TIdentifierValidator["serialComponentCharacterSet"]
    >, boolean> {
        return this.#concatenateValidated(this.create(value, sparse), serialComponentOrComponents);
    }

    /**
     * @inheritDoc
     */
    concatenate(baseIdentifier: string, serialComponent: string): string;

    /**
     * @inheritDoc
     */
    concatenate(baseIdentifier: string, serialComponents: Iterable<string>): DescribedIterable<string, BaseSerializableNumericIdentifierCreator<
        TIdentifierValidator["identifierType"],
        TIdentifierValidator["serialComponentCharacterSet"]
    >, boolean>;

    concatenate(baseIdentifier: string, serialComponentOrComponents: OrIterable<string>): OrDescribedIterable<string, BaseSerializableNumericIdentifierCreator<
        TIdentifierValidator["identifierType"],
        TIdentifierValidator["serialComponentCharacterSet"]
    >, boolean> {
        this.validate(baseIdentifier);

        return this.#concatenateValidated(baseIdentifier, serialComponentOrComponents);
    }
}
