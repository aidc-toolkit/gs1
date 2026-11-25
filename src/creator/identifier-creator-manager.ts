import { type IdentifierType, IdentifierTypes } from "../identifier-type.js";
import { i18nextGS1T } from "../locale/i18n.js";
import { isNonNumericIdentifierType } from "../non-numeric-identifier-type.js";
import { isNonSerializableNumericIdentifierType } from "../non-serializable-numeric-identifier-type.js";
import { PrefixTypes } from "../prefix-type.js";
import { isSerializableNumericIdentifierType } from "../serializable-numeric-identifier-type.js";
import type { PrefixProvider } from "../validator/index.js";
import { ConcreteGTINCreator } from "./concrete-gtin-creator.js";
import { ConcreteNonNumericIdentifierCreator } from "./concrete-non-numeric-identifier-creator.js";
import {
    ConcreteNonSerializableNumericIdentifierCreator
} from "./concrete-non-serializable-numeric-identifier-creator.js";
import { ConcreteSerializableNumericIdentifierCreator } from "./concrete-serializable-numeric-identifier-creator.js";
import type { GTINCreator } from "./gtin-creator.js";
import type { IdentifierCreators } from "./identifier-creator.js";
import type { CPIDCreator, GIAICreator, GINCCreator, GMNCreator } from "./non-numeric-identifier-creator.js";
import type {
    GLNCreator,
    GSINCreator,
    GSRNCreator,
    SSCCCreator
} from "./non-serializable-numeric-identifier-creator.js";
import type { GCNCreator, GDTICreator, GRAICreator } from "./serializable-numeric-identifier-creator.js";

/**
 * Identifier creator manager. Constructs identifier creators as needed for a given {@linkcode PrefixProvider}, which is
 * provided via the {@linkcode IdentifierCreatorManager.prefixProvider} property by a derived class.
 *
 * The preferred approach to identifier creation is the {@link PrefixManager | prefix manager} class, which guarantees
 * normalization of the prefix and manages tweaks for sparse creation. This class should be extended and used only when
 * there is a strong case for an alternate approach.
 */
export abstract class IdentifierCreatorManager {
    /**
     * Cached identifier creators.
     */
    readonly #identifierCreators: Partial<IdentifierCreators> = {};

    /**
     * Prefix provider.
     */
    protected abstract get prefixProvider(): PrefixProvider;

    /**
     * Initialize an identifier creator after construction and on reinitialize all.
     *
     * @param identifierCreator
     * Identifier creator.
     */
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- Default implementation does nothing.
    protected initialize(identifierCreator: IdentifierCreators[IdentifierType]): void {
    }

    /**
     * Reinitialize all instantiated identifier creators.
     */
    protected reinitializeAll(): void {
        for (const identifierCreator of Object.values(this.#identifierCreators)) {
            this.initialize(identifierCreator);
        }
    }

    /**
     * Get an identifier creator.
     *
     * @param identifierType
     * Identifier type for which to retrieve or construct identifier creator.
     *
     * @returns
     * Identifier creator.
     */
    getIdentifierCreator<TIdentifierType extends IdentifierType>(identifierType: TIdentifierType): IdentifierCreators[TIdentifierType] {
        let identifierCreator: IdentifierCreators[IdentifierType] | undefined = this.#identifierCreators[identifierType];

        if (identifierCreator === undefined) {
            const prefixProvider = this.prefixProvider;

            if (identifierType === IdentifierTypes.GTIN) {
                identifierCreator = new ConcreteGTINCreator(prefixProvider);
            } else {
                if (prefixProvider.prefixType === PrefixTypes.GS18Prefix) {
                    throw new RangeError(i18nextGS1T("Prefix.identifierTypeNotSupportedByGS18Prefix", {
                        identifierType
                    }));
                }

                if (isNonSerializableNumericIdentifierType(identifierType)) {
                    identifierCreator = new ConcreteNonSerializableNumericIdentifierCreator(prefixProvider, identifierType);
                } else if (isSerializableNumericIdentifierType(identifierType)) {
                    identifierCreator = new ConcreteSerializableNumericIdentifierCreator(prefixProvider, identifierType);
                } else if (isNonNumericIdentifierType(identifierType)) {
                    identifierCreator = new ConcreteNonNumericIdentifierCreator(prefixProvider, identifierType);
                } else {
                    // Application error; no localization necessary.
                    throw new Error("Unknown identifier type");
                }
            }

            this.initialize(identifierCreator);

            // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- Types are known to match.
            this.#identifierCreators[identifierType] = identifierCreator as IdentifierCreators[TIdentifierType];
        }

        // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- Types are known to match.
        return identifierCreator as IdentifierCreators[TIdentifierType];
    }

    /**
     * GTIN creator.
     */
    get gtinCreator(): GTINCreator {
        return this.getIdentifierCreator(IdentifierTypes.GTIN);
    }

    /**
     * GLN creator.
     */
    get glnCreator(): GLNCreator {
        return this.getIdentifierCreator(IdentifierTypes.GLN);
    }

    /**
     * SSCC creator.
     */
    get ssccCreator(): SSCCCreator {
        return this.getIdentifierCreator(IdentifierTypes.SSCC);
    }

    /**
     * GRAI creator.
     */
    get graiCreator(): GRAICreator {
        return this.getIdentifierCreator(IdentifierTypes.GRAI);
    }

    /**
     * GIAI creator.
     */
    get giaiCreator(): GIAICreator {
        return this.getIdentifierCreator(IdentifierTypes.GIAI);
    }

    /**
     * GSRN creator.
     */
    get gsrnCreator(): GSRNCreator {
        return this.getIdentifierCreator(IdentifierTypes.GSRN);
    }

    /**
     * GDTI creator.
     */
    get gdtiCreator(): GDTICreator {
        return this.getIdentifierCreator(IdentifierTypes.GDTI);
    }

    /**
     * GINC creator.
     */
    get gincCreator(): GINCCreator {
        return this.getIdentifierCreator(IdentifierTypes.GINC);
    }

    /**
     * GSIN creator.
     */
    get gsinCreator(): GSINCreator {
        return this.getIdentifierCreator(IdentifierTypes.GSIN);
    }

    /**
     * GCN creator.
     */
    get gcnCreator(): GCNCreator {
        return this.getIdentifierCreator(IdentifierTypes.GCN);
    }

    /**
     * CPID creator.
     */
    get cpidCreator(): CPIDCreator {
        return this.getIdentifierCreator(IdentifierTypes.CPID);
    }

    /**
     * GMN creator.
     */
    get gmnCreator(): GMNCreator {
        return this.getIdentifierCreator(IdentifierTypes.GMN);
    }
}
