type Milling = { fasade_type?: readonly (number | null)[] | null };
type Position = { FASADE_TYPE?: readonly (number | null)[] | null };
type FasadeConfig = {
    FASADE_TYPE?: readonly (number | null)[] | boolean | null;
    FASADE_POSITIONS?: readonly Position[];
};

export function getMillingHandleTypeIds(
    milling: Milling | null | undefined,
    config: FasadeConfig,
    index: number,
    catalog: Readonly<Record<number, unknown>>,
): number[] {
     console.log('ТЕСТ ПММ')

    const millingTypes = milling?.fasade_type;
    const fasadeTypes = config.FASADE_POSITIONS?.[index]?.FASADE_TYPE ?? config.FASADE_TYPE;
    if (!Array.isArray(millingTypes) || millingTypes[0] == null || !Array.isArray(fasadeTypes)) return [];

    return millingTypes.filter((id): id is number =>
        id != null && fasadeTypes.includes(id) && Boolean(catalog[id])
    );
}

export function resolveHandleTypeForMilling(
    milling: Milling | null | undefined,
    config: FasadeConfig,
    index: number,
    catalog: Readonly<Record<number, unknown>>,
    currentType?: number | null,
): number | null {
    const allowed = getMillingHandleTypeIds(milling, config, index, catalog);
    return currentType != null && allowed.includes(currentType) ? currentType : allowed[0] ?? null;
}
