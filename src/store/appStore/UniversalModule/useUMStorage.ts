import { computed, ref } from 'vue'
import { defineStore, getActivePinia } from "pinia";
import { TConfig, TTotalProps, TPlinthActions } from "@/types/types.ts";
import { canvasConfig, constructorMode, GridModule, TSelectedCell } from "@/components/UMconstructor/types/UMtypes.ts";

const defaultCanvas = <canvasConfig>{
    canvasHeight: 720,
    canvasWidth: 600,
}

const defaultSelectedCell = <TSelectedCell>{ sec: 0, cell: null, row: null, extra: null }
const defaultSelectedFilling = <TSelectedCell>{ sec: 0, cell: null, row: null, extra: null, item: null }
const defaultSelectedFasade = <TSelectedCell>{ sec: 0, cell: null, row: null }

// Состояние одной сессии редактора УМ. Дефолты копируются: объекты не должны делиться между сторами.
const umStorageSetup = () => {
    const UM_GRID = ref<GridModule>(<GridModule>{})
    const UM_DATA = ref<TTotalProps>(<TTotalProps>{})
    const UM_CASH_GRID = ref<GridModule>(<GridModule>{})
    const UM_CASH_CONFIG = ref<TConfig>(<TConfig>{})
    const UM_CANVAS_PROPS = ref<canvasConfig>({ ...defaultCanvas })

    const loadUM = ref<boolean>(false)

    const selectedCell = ref<TSelectedCell>({ ...defaultSelectedCell });
    const selectedFasade = ref<TSelectedCell>({ ...defaultSelectedFasade });
    const selectedFilling = ref<TSelectedCell>({ ...defaultSelectedFilling });

    const totalHeight = ref<number>(0);
    const totalWidth = ref<number>(0);
    const totalDepth = ref<number>(0);
    const onHorizont = ref<boolean>(true);
    const plinthDraft = ref<TPlinthActions | null>(null);
    const onSideProfile = ref<boolean>(false);
    const noBottom = ref<boolean>(false);
    const onWallModule = ref<boolean>(false);
    const noLoops = ref<boolean>(false);
    const noBackwall = ref<boolean>(false);

    // Гардеробная система — режим размерных линий полок/штанг на канвасе
    // (SceneBuilder.ts::createWardrobeSector, переключатель в WardrobeRightPanelView.vue):
    // 'floor' — расстояние от КАЖДОЙ полки до низа модуля (пола), накопительно
    // (уточнение пользователя, новое поведение по умолчанию); 'gap' — прежний
    // режим (зазор МЕЖДУ соседними полками). Не сбрасывается в clearStorage()
    // ниже вместе с остальным состоянием модуля — это чисто визуальная
    // настройка канваса, не часть данных изделия.
    const wardrobeShelfDimensionMode = ref<'gap' | 'floor'>('floor');

    // Гардеробная система — true во время активного драга полки/профиля на
    // канвасе (WardrobeDragEngine.onWardrobeShelfDragStart/
    // onWardrobeProfileDragStart..DragEnd). Зеркалит
    // RenderContext.wardrobeDragActive: та копия для PIXI-стороны, эта —
    // реактивная, для Vue. Нужна против фризов, которые оставались и после
    // оптимизации самого PIXI-рендера: ту же реактивную grid-структуру живьём
    // читает WardrobeFillingsView.vue "Конфигурация" (панель открывается по
    // клику на полку), и мутация shelf.positionY на каждый pointermove
    // заставляла Vue пересчитывать границы "Положение по Y"
    // (getWardrobeShelfDragBounds) и перерисовывать ВСЕ карточки сектора —
    // при большом их числе дороже PIXI-рендера. См. использование там же.
    const wardrobeDragActive = ref<boolean>(false);

    // Гардеробная система — id выбранного ПРОФИЛЯ (или null), двусторонняя
    // синхронизация канвас <-> WardrobeProfilesView.vue "Настройка профилей"
    // (уточнение пользователя, тот же принцип, что и у выбора полки —
    // UM_STORE.selectedFilling — но профили не привязаны к сектору/типу
    // TSelectedCell и не наполнение, поэтому отдельное простое поле, а не
    // расширение generic-механизма setSelected/getSelected). Пишется из
    // SelectionHighlighter.selectWardrobeProfile (канвас) и
    // WardrobeModule.selectProfile (панель) — см. там же.
    const selectedWardrobeProfileId = ref<number | null>(null);

    const pendingOperations = ref<number>(0);

    const setUMGrid = (value: GridModule) => {
        if (value)
            UM_GRID.value = value
        else
            UM_GRID.value = <GridModule>{}
    }
    const setUMData = (value: TTotalProps) => {
        if (value)
            UM_DATA.value = value
        else
            UM_DATA.value = <TTotalProps>{}
    }
    const setUMCashConfig = (value: TConfig) => {
        if (value)
            UM_CASH_CONFIG.value = value
        else
            UM_CASH_CONFIG.value = <TConfig>{}
    }
    const setUMCashGrid = (value: GridModule) => {
        if (value)
            UM_CASH_GRID.value = value
        else
            UM_CASH_GRID.value = <GridModule>{}
    }

    const getUMGrid = () => {
        return UM_GRID.value
    }

    const getUMData = () => {
        return UM_DATA.value
    }

    const getUMCashConfig = () => {
        return UM_CASH_CONFIG.value
    }

    const getUMCashGrid = () => {
        return UM_CASH_GRID.value
    }


    const setCanvasConfig = (config: canvasConfig) => {
        if (config)
            UM_CANVAS_PROPS.value = config
        else
            UM_CANVAS_PROPS.value = { ...defaultCanvas }
    }

    const getCanvasConfig = () => {
        return UM_CANVAS_PROPS.value
    }

    const setSelected = (type: constructorMode, newSelected: TSelectedCell) => {
        const { sec, cell, row, extra, item } = newSelected || {};

        const validateValue = (value: any) => {
            if (value !== undefined)
                return value;
            else
                return null;
        }

        switch (type) {
            case "fasades":
                selectedFasade.value = newSelected ?
                    <TSelectedCell>{ sec: validateValue(sec), cell: validateValue(cell), row: validateValue(row) } :
                    { ...defaultSelectedFasade }
                break;
            case "module":
                selectedCell.value = newSelected ?
                    <TSelectedCell>{
                        sec: validateValue(sec),
                        cell: validateValue(cell),
                        row: validateValue(row),
                        extra: validateValue(extra)
                    } :
                    { ...defaultSelectedCell }
                break;
            case "fillings":
                selectedFilling.value = newSelected ?
                    <TSelectedCell>{
                        sec: validateValue(sec),
                        cell: validateValue(cell),
                        row: validateValue(row),
                        extra: validateValue(extra),
                        item: validateValue(item)
                    } :
                    { ...defaultSelectedFilling }
                break;
        }
    }

    const getSelected = (type: constructorMode) => {
        switch (type) {
            case "fasades":
                return selectedFasade.value
            case "module":
                return selectedCell.value
            case "fillings":
                return selectedFilling.value
        }
    }

    const setLoad = (value: boolean) => {
        loadUM.value = value;
    }

    const getLoad = computed(() => {
        return loadUM.value
    })

    const clearStorage = () => {
        UM_GRID.value = <GridModule>{}
        UM_DATA.value = <TTotalProps>{}
        UM_CASH_GRID.value = <GridModule>{}
        UM_CASH_CONFIG.value = <TConfig>{}
        UM_CANVAS_PROPS.value = { ...defaultCanvas }

        loadUM.value = false

        selectedCell.value = { ...defaultSelectedCell };
        selectedFasade.value = { ...defaultSelectedFasade };
        selectedFilling.value = { ...defaultSelectedFilling };

        totalHeight.value = 0;
        totalWidth.value = 0;
        totalDepth.value = 0;
        onHorizont.value = true;
        plinthDraft.value = null;
        onSideProfile.value = false;
        noBottom.value = false;
        onWallModule.value = false;
        noLoops.value = false;
        noBackwall.value = false;
        pendingOperations.value = 0
    }

    return {
        clearStorage,
        setLoad,
        getLoad,
        totalHeight,
        noBackwall,
        totalWidth,
        totalDepth,
        onHorizont,
        plinthDraft,
        onSideProfile,
        noBottom,
        onWallModule,
        noLoops,
        wardrobeShelfDimensionMode,
        wardrobeDragActive,
        selectedWardrobeProfileId,
        pendingOperations,
        setUMGrid,
        setUMData,
        setUMCashConfig,
        setUMCashGrid,
        getUMGrid,
        getUMData,
        getUMCashConfig,
        getUMCashGrid,
        setCanvasConfig,
        getCanvasConfig,
        setSelected,
        getSelected,
    }
}

const defineUMStorage = (id: string) => defineStore(id, umStorageSetup)

export type UMStorage = ReturnType<ReturnType<typeof defineUMStorage>>

// Основной редактор УМ (и внешние потребители вне редактора).
export const useUMStorage = defineUMStorage('um-data')

// Отдельный стор вложенной сессии редактора (тумбочка внутри гардеробной и т.п.).
// После закрытия сессии — disposeUMStorage.
export const createUMStorage = (sessionId: string): UMStorage =>
    defineUMStorage(`um-data:${sessionId}`)()

export const disposeUMStorage = (store: UMStorage) => {
    const id = store.$id
    store.$dispose()
    const pinia = getActivePinia()
    if (pinia) delete pinia.state.value[id]
}
