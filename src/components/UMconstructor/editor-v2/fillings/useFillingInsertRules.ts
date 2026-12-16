// Можно ли вставить наполнение в выбранную область ("module"-выбор стора):
// слишком широкая или низкая область, универсальный ящик при тонких стенках.
// Общая логика "Вставки" обычного УМ (FillingsInsertPanel) и редактора v2.
import { isLowArea } from "../../ts/modules/fillings/fillingHeight.ts";
import { computed } from "vue";
import {
    FILLINGS_RESTRICTION_EXCEPTIONS,
    FILLINGS_WIDTH_UNRESTRICTED_GROUPS,
    UM_DRAWERS_IDS,
    UM_PARAMS,
} from "../../utils/Const";
import { resolveCellPath } from "../grid/cellPath.ts";

interface UseFillingInsertRulesOptions {
    getEngine: () => any;
    getModule: () => any;
}

export const useFillingInsertRules = ({ getEngine, getModule }: UseFillingInsertRulesOptions) => {
    const selectedArea = computed(() => {
        const { sec = null, cell = null, row = null, extra = null } = getEngine()?.UM_STORE.getSelected("module") ?? {};
        return resolveCellPath(getModule(), { sec, cell, row, extra })?.area ?? null;
    });

    const isWidthUnrestrictedGroup = (groupID: string | number) =>
        FILLINGS_WIDTH_UNRESTRICTED_GROUPS.includes(+groupID);

    const isFillingWidthRestricted = computed(() => (selectedArea.value?.width ?? 0) > UM_PARAMS.FILLINGS_MAX_WIDTH);

    const isFillingHeightRestricted = computed(() => !!selectedArea.value && isLowArea(selectedArea.value.height));

    const drawerZone = computed(() => getEngine().FILLINGS.drawerZone(getModule()));

    const blockingReason = (groupID: string | number, filling: any): string => {
        if (FILLINGS_RESTRICTION_EXCEPTIONS.includes(+filling?.ID)) return "";
        if (!selectedArea.value) return "Выберите область";
        if (isFillingWidthRestricted.value && !isWidthUnrestrictedGroup(groupID)) {
            return `Ширина области больше ${UM_PARAMS.FILLINGS_MAX_WIDTH} мм`;
        }

        const manager = getEngine().FILLINGS;
        const grid = getModule();
        if (UM_DRAWERS_IDS.UNIVERSAL.includes(+groupID) && !manager.drawers.isUniversalDrawerAllowed(grid, filling)) {
            return `Нужны стенки толщиной ${manager.drawers.getUniversalDrawerThickness(filling)} мм`;
        }
        if (!isFillingHeightRestricted.value) return "";
        return manager.checkLowArea(filling, +groupID, selectedArea.value, grid, drawerZone.value).reason ?? "";
    };

    return {
        selectedArea,
        isFillingWidthRestricted,
        isFillingHeightRestricted,
        blockingReason,
    };
};
