export function resolveHandleTypeForMilling(
    milling: { fasade_type?: readonly (number | null)[] | null } | null | undefined,
    fasadeTypes: readonly number[] | undefined,
    currentType: number | null | undefined,
): number | null {
    const millingTypes = milling?.fasade_type;
    if (millingTypes?.[0] == null || !fasadeTypes?.length) return null;

    const allowed = millingTypes.filter(typeId => typeId != null && fasadeTypes.includes(typeId));
    return currentType != null && allowed.includes(currentType) ? currentType : allowed[0] ?? null;
}
