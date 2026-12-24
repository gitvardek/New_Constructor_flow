//@ts-nocheck

import FasadesManager from "@/components/UMconstructor/ts/modules/FasadesManager.ts";
import type { Application } from "@/Application/Core/Application.ts";
import { UM_PARAMS, WITH_TSARGA, GLASS_SHELF_THICKNESS } from "./../utils/Const.ts";
import FillingsManager from "@/components/UMconstructor/ts/modules/FillingsManager.ts";
import ProfilesManager from "@/components/UMconstructor/ts/modules/ProfilesManager.ts";
import SidecolorsManager from "@/components/UMconstructor/ts/modules/SidecolorsManager.ts";
import SectionsManager from "@/components/UMconstructor/ts/modules/SectionsManager.ts";
import ShelvesManager from "@/components/UMconstructor/ts/modules/ShelvesManager.ts";
import WardrobeModule from "@/components/UMconstructor/wardrobe/WardrobeModule.ts";
import LoopsManager from "@/components/UMconstructor/ts/modules/LoopsManager.ts";
import { useUMStorage, type UMStorage } from "@/store/appStore/UniversalModule/useUMStorage.ts";
import { useAppData } from "@/store/appliction/useAppData.ts";
import { useToast } from "@/features/toaster/useToast.ts";
import { Ref, ref } from "vue";

import { saveUMGrid, ShapeAdjuster } from "@/components/UMconstructor/utils/PixiMethods.ts";
import { isWardrobeSystemProduct, migrateWardrobeGrid } from "@/components/UMconstructor/wardrobe/WardrobeSystem.ts";
import { createWardrobeGrid } from "@/components/UMconstructor/wardrobe/createWardrobeGrid.ts";
import { distributeProportionally } from "@/components/UMconstructor/editor-v2/grid/scaleGridWidth.ts";
import {
    alertType,
    constructorMode,
    FasadeObject,
    FillingObject,
    GridCell,
    GridCellsRow,
    GridModule,
    GridRowExtra,
    GridSection, LOOPSIDE, TSelectedCell
} from "./../types/UMtypes.ts";
import { TTotalProps } from "@/types/types.ts";

import * as THREE from "three";
import { TFasadeProp } from "@/types/types.ts";
import { UniversalGeometryBuilder } from "@/Application/Meshes/UniversalModuleUtils/UniversalGeometryBuilder.ts";
import OptionsManager from "@/components/UMconstructor/ts/modules/OptionsManager.ts";
import ResizeRefitManager from "@/components/UMconstructor/ts/modules/ResizeRefitManager.ts";
import { useModelState } from "@/store/appliction/useModelState.ts";
import Render2D from "@/components/UMconstructor/views/Render2D.vue";
import { Application } from "@/Application/Core/Application.ts";
import UMconstructor from "@/components/UMconstructor/UMconstructor.vue";

export default class UMconstructorClass {
    // Свой стор у каждого экземпляра: основной — useUMStorage(), вложенные
    // сессии — createUMStorage (см. createUMEngine.ts).
    UM_STORE: UMStorage;
    // Приложение — для создания вложенных сессий (createUMEngine).
    ROOT: Application;
    APP: ReturnType<typeof useAppData> = useAppData().getAppData;
    MODEL_STATE: ReturnType<typeof useModelState> = useModelState();
    CONST: typeof UM_PARAMS
    BUILDER: ReturnType<typeof UniversalGeometryBuilder.buildProduct>;
    AlERT: ReturnType<typeof useToast> = useToast();
    FASADES: FasadesManager
    FILLINGS: FillingsManager
    LOOPS: LoopsManager
    PROFILES: ProfilesManager
    SECTIONS: SectionsManager
    SHELVES: ShelvesManager
    WARDROBE: WardrobeModule
    SIDECOLORS: SidecolorsManager
    SHAPE_ADJUSTER: ShapeAdjuster
    OPTIONS: OptionsManager
    RESIZE: ResizeRefitManager
    RENDER_REF: Ref<typeof Render2D | undefined> = ref<typeof Render2D>()

    DEBOUNCES: {}

    // Своя модель вложенной сессии (см. getModel); у основного движка — null.
    SESSION_MODEL: any = null

    // Предел глубины наполнения жёстче глубины корпуса (null — нет такого).
    // Ставит сессия тумбочки гардеробной: её корпус ужимается под крышку и
    // фасад уже после того, как наполнение поставили, поэтому проверять надо
    // по худшей глубине (cabinet/cabinetDepth.getCabinetFillingDepthLimit).
    // Читается через FillingsCore.getFillingDepthLimit.
    FILLING_DEPTH_LIMIT: { depth: number; reason: string } | null = null

    constructor(root: Application, options: { store?: UMStorage; isolatedModel?: boolean } = {}) {
        this.UM_STORE = options.store ?? useUMStorage()
        this.ROOT = root
        if (options.isolatedModel) {
            const store = this.UM_STORE
            // Форма userData объекта сцены: PROPS — данные сессии, restrictData — лимиты материалов фасадов.
            this.SESSION_MODEL = { userData: { get PROPS() { return store.getUMData() }, restrictData: {} } }
        }
        this.CONST = UM_PARAMS
        this.BUILDER = root._universalGeometryBuilder?.buildProduct

        this.FASADES = new FasadesManager(this)
        this.FILLINGS = new FillingsManager(this)
        this.LOOPS = new LoopsManager(this)
        this.FILLINGS.initCollisionRules()
        this.PROFILES = new ProfilesManager(this)
        this.SECTIONS = new SectionsManager(this)
        this.SHELVES = new ShelvesManager(this)
        this.WARDROBE = new WardrobeModule(this)
        this.SIDECOLORS = new SidecolorsManager(this)
        this.SHAPE_ADJUSTER = new ShapeAdjuster({ scope: this })
        this.OPTIONS = new OptionsManager(this)
        this.RESIZE = new ResizeRefitManager(this)
        this.DEBOUNCES = {}
    }

    // Модель, от имени которой идут проверки размеров фасадов и работают общие
    // компоненты правого меню (материал, ручки): у основного движка — выбранный
    // 3D-объект, у вложенной сессии — своя (выбран родитель, например гардеробная).
    getModel(): any {
        return this.SESSION_MODEL ?? this.MODEL_STATE.getCurrentModel
    }

    selectCell(type: constructorMode, newSelected: TSelectedCell) {
        this.UM_STORE.setSelected(type, newSelected);
        // RENDER_REF может быть как Vue Ref (при вызове через сырой экземпляр), так и
        // уже развёрнутым через Proxy экземпляром Render2D — обрабатываем оба случая
        const render = this.RENDER_REF?.value ?? this.RENDER_REF;
        render?.selectCell(type, newSelected);
    };

    checkSelection(
        level: 'sec' | 'cell' | 'row' | 'extra' = 'sec',
        values?: { sec?: number | null; cell?: number | null; row?: number | null; extra?: number | null }
    ): boolean {
        const source = values ?? this.UM_STORE.getSelected("module");


        const checks = [
            { key: 'sec' as const, message: 'Необходимо выбрать секцию' },
            { key: 'cell' as const, message: 'Необходимо выбрать ячейку' },
            { key: 'row' as const, message: 'Необходимо выбрать ряд' },
            { key: 'extra' as const, message: 'Необходимо выбрать уровень' },
        ];
        const maxIndex = checks.findIndex(c => c.key === level);

        for (let i = 0; i <= maxIndex; i++) {
            const { key, message } = checks[i];
            if (source?.[key] === null || source?.[key] === undefined) {
                this.callAlert("warning", message);
                return false;
            }
        }
        return true;
    };

    debounce(timerKey: string, callback: Function, wait: number) {
        if (this.DEBOUNCES[timerKey]) {

            clearTimeout(this.DEBOUNCES[timerKey])
        } else {
            this.UM_STORE.pendingOperations++
        }

        this.DEBOUNCES[timerKey] = setTimeout(() => {

            delete this.DEBOUNCES[timerKey]
            try {
                callback();
            } finally {
                this.UM_STORE.pendingOperations = Math.max(0, this.UM_STORE.pendingOperations - 1)
            }
        }, wait)
    }

    createUMgrid(productData: TTotalProps, size: { width: number, height: number, depth: number }) {
        if (productData) {
            const PROPS = productData.PROPS;

            // Гардеробная система (временно, черновик) — полностью отдельная
            // ветка, не пересекается с логикой ниже (FASADE_POSITIONS/раздвижные
            // двери/петли — у гардеробной системы этого нет). Сетка хранится
            // под CONFIG.WARDROBEGRID, не CONFIG.MODULEGRID — см. WardrobeSystem.ts
            // и SESSION_CONTEXT.md про isUM/RoomManager.ts.
            if (isWardrobeSystemProduct(productData.globalData)) {
                if (!PROPS.CONFIG.WARDROBEGRID || !Object.keys(PROPS.CONFIG.WARDROBEGRID).length) {
                    return createWardrobeGrid(productData.globalData, size);
                }
                return migrateWardrobeGrid(PROPS.CONFIG.WARDROBEGRID);
            }

            const {
                MIN_FASADE_HEIGHT,
                MIN_FASADE_WIDTH,
                MAX_FASADE_WIDTH,
                MAX_SLIDE_DOOR_WIDTH,
                MIN_SLIDE_DOOR_WIDTH,
            } = this.CONST;

            const { width, height, depth } = size;
            let result
            if (!PROPS.CONFIG.MODULEGRID || !Object.keys(PROPS.CONFIG.MODULEGRID).length) {

                let FASADE = PROPS.CONFIG.FASADE_POSITIONS[0]

                let FASADE_PROPS = PROPS.CONFIG.FASADE_PROPS[0]
                if (!FASADE_PROPS) {
                    this.BUILDER.filters.filterFasadePosition(PROPS.CONFIG, this.APP.CATALOG.PRODUCTS[PROPS.PRODUCT]);
                    FASADE_PROPS = PROPS.CONFIG.FASADE_PROPS[0];
                }

                let fasadeColor = this.APP.FASADE[FASADE_PROPS.COLOR]
                let fasadePosition = this.APP.FASADE_POSITION[FASADE_PROPS.POSITION];
                fasadePosition = this.BUILDER.expressionsReplace(fasadePosition,
                    Object.assign(PROPS.CONFIG.EXPRESSIONS,
                        {
                            "#X#": width,
                            "#Y#": height - PROPS.CONFIG.EXPRESSIONS["#HORIZONT#"],
                            "#Z#": depth,
                        }))

                const isSlidingDoors = PROPS.CONFIG.isSlideDoor;
                let fasades;

                const moduleThickness = PROPS.CONFIG.EXPRESSIONS["#MATERIAL_THICKNESS#"] || 18;
                const horizont = PROPS.CONFIG.EXPRESSIONS["#HORIZONT#"] || 0;

                // Боковая панель может быть из другого материала и другой толщины, чем корпус создаём проверку по аналогии с reset()
                const leftWallThickness = this.APP.FASADE[PROPS.CONFIG.LEFTSIDECOLOR?.COLOR]?.DEPTH || moduleThickness;
                const rightWallThickness = this.APP.FASADE[PROPS.CONFIG.RIGHTSIDECOLOR?.COLOR]?.DEPTH || moduleThickness;
                const sectionWidth = width - leftWallThickness - rightWallThickness;

                let section: GridSection = {
                    number: 1,
                    width: sectionWidth,
                    height: height - moduleThickness * 2 - horizont,
                    cells: [],
                    type: "section",
                    position: new THREE.Vector2(leftWallThickness + sectionWidth / 2,
                        moduleThickness + horizont),
                }

                let _module: GridModule = {
                    width,
                    height,
                    depth,
                    moduleColor: PROPS.CONFIG.MODULE_COLOR,
                    moduleThickness,
                    leftWallThickness,
                    rightWallThickness,
                    horizont,
                    sections: [section],
                    type: "module",
                    productID: productData.globalData,
                    isSlidingDoors,
                }

                if (PROPS.CONFIG.isHiTech)
                    _module.isHiTech = true

                if (PROPS.CONFIG.isRestrictedModule)
                    _module.isRestrictedModule = true

                result = _module
                this.OPTIONS.syncNoLoops(result, PROPS.CONFIG.OPTIONS)

                if (isSlidingDoors) {
                    let FASADE_PROPS_2 = PROPS.CONFIG.FASADE_PROPS[1]

                    fasadePosition = this.FASADES.calcSlideDoor(FASADE_PROPS.POSITION, 1)
                    let fasadePosition2 = this.FASADES.calcSlideDoor(FASADE_PROPS_2.POSITION, 2)

                    fasades = [
                        [
                            <FasadeObject>{
                                id: 1,
                                width: fasadePosition.FASADE_WIDTH,
                                height: fasadePosition.FASADE_HEIGHT,
                                position: new THREE.Vector3(fasadePosition.POSITION_X, fasadePosition.POSITION_Y, fasadePosition.POSITION_Z),
                                material: <TFasadeProp>{
                                    ...FASADE_PROPS
                                },
                                type: "fasade",
                                minY: MIN_FASADE_HEIGHT,
                                maxY: fasadeColor.MAX_HEIGHT || fasadePosition.FASADE_HEIGHT,
                                maxX: MAX_SLIDE_DOOR_WIDTH,
                                minX: MIN_SLIDE_DOOR_WIDTH
                            }
                        ],
                        [
                            <FasadeObject>{
                                id: 2,
                                width: fasadePosition2.FASADE_WIDTH,
                                height: fasadePosition2.FASADE_HEIGHT,
                                position: new THREE.Vector3(fasadePosition2.POSITION_X, fasadePosition2.POSITION_Y, fasadePosition2.POSITION_Z),
                                material: <TFasadeProp>{
                                    ...FASADE_PROPS_2
                                },
                                type: "fasade",
                                minY: MIN_FASADE_HEIGHT,
                                maxY: fasadeColor.MAX_HEIGHT || fasadePosition2.FASADE_HEIGHT,
                                maxX: MAX_SLIDE_DOOR_WIDTH,
                                minX: MIN_SLIDE_DOOR_WIDTH
                            }
                        ]
                    ]
                    _module.fasades = fasades
                }
                else {

                    if (_module.isRestrictedModule) {
                        let fasade_width = (FASADE.FASADE_WIDTH / 2) - 2
                        fasades = [
                            [
                                <FasadeObject>{
                                    id: 1,
                                    width: fasade_width,
                                    height: FASADE.FASADE_HEIGHT,
                                    position: new THREE.Vector2(FASADE.POSITION_X, FASADE.POSITION_Y),
                                    material: <TFasadeProp>{
                                        ...FASADE_PROPS
                                    },
                                    loopsSide: LOOPSIDE["left"],
                                    type: "fasade",
                                    minY: MIN_FASADE_HEIGHT,
                                    maxY: fasadeColor.MAX_HEIGHT || parseInt(eval(fasadePosition.FASADE_HEIGHT)),
                                    maxX: fasadeColor.MAX_WIDTH || MAX_FASADE_WIDTH,
                                    minX: MIN_FASADE_WIDTH
                                }
                            ],
                            [
                                <FasadeObject>{
                                    id: 1,
                                    width: fasade_width,
                                    height: FASADE.FASADE_HEIGHT,
                                    position: new THREE.Vector2(FASADE.POSITION_X + fasade_width + 4, FASADE.POSITION_Y),
                                    material: <TFasadeProp>{
                                        ...FASADE_PROPS
                                    },
                                    loopsSide: LOOPSIDE["right"],
                                    type: "fasade",
                                    minY: MIN_FASADE_HEIGHT,
                                    maxY: fasadeColor.MAX_HEIGHT || parseInt(eval(fasadePosition.FASADE_HEIGHT)),
                                    maxX: fasadeColor.MAX_WIDTH || MAX_FASADE_WIDTH,
                                    minX: MIN_FASADE_WIDTH
                                }
                            ]
                        ];
                    }
                    else
                        fasades = [
                            [
                                <FasadeObject>{
                                    id: 1,
                                    width: FASADE.FASADE_WIDTH,
                                    height: FASADE.FASADE_HEIGHT - _module.horizont,
                                    position: new THREE.Vector2(FASADE.POSITION_X, FASADE.POSITION_Y),
                                    material: <TFasadeProp>{
                                        ...FASADE_PROPS
                                    },
                                    loopsSide: LOOPSIDE["left"],
                                    type: "fasade",
                                    minY: MIN_FASADE_HEIGHT,
                                    maxY: fasadeColor.MAX_HEIGHT || parseInt(eval(fasadePosition.FASADE_HEIGHT)),
                                    maxX: fasadeColor.MAX_WIDTH || MAX_FASADE_WIDTH,
                                    minX: MIN_FASADE_WIDTH
                                }
                            ]
                        ];

                    section.fasades = fasades
                    this.LOOPS.calcLoops(0, _module)
                    if (!_module.noLoops) section.loopsSides = { 0: LOOPSIDE["left"] }
                }

            }
            else {
                result = PROPS.CONFIG.MODULEGRID
                this.OPTIONS.syncNoLoops(result, PROPS.CONFIG.OPTIONS)
            }

            return result
        }
        else
            return false
    }

    getMinMaxModuleSize(productData: TTotalProps, _dimension: string, _minmax: string) {
        const dimension = _dimension.toUpperCase()
        const minmax = _minmax.toUpperCase()
        return +productData.CONFIG.SIZE_EDIT[`SIZE_EDIT_` + dimension + `_` + minmax];
    }

    setRenderRef(ref: Ref) {
        this.RENDER_REF = ref
    }

    // Завершение сессии: отложенные операции (debounce) не должны сработать
    // после закрытия и записать в чужую сетку.
    dispose() {
        Object.values(this.DEBOUNCES).forEach((timer) => clearTimeout(timer))
        this.DEBOUNCES = {}
        this.UM_STORE.pendingOperations = 0
        this.RENDER_REF = ref()
    }


    callAlert(type: alertType, message: string) {
        if (type)
            this.AlERT[type](message)
    }

    setShapeAdjuster(SHAPE_ADJUSTER: ShapeAdjuster) {
        this.SHAPE_ADJUSTER = SHAPE_ADJUSTER
    }

    // Смена высоты цоколя без пересчёта: секции и фасады сдвигаются на разницу
    // со старым #HORIZONT#, дальше reset() вызывающего дотягивает высоты. Отдельно
    // от updateHorizont — нужен и без debounce (тумбочка: переход на 0 при создании).
    applyHorizont(grid: GridModule, value: number | string) {
        // Цоколь двигает секции, фасады и стек внешних ящиков — наполнение подгоняем
        this.RESIZE.markResized()
        const PROPS = this.UM_STORE.getUMData();
        const delta = parseInt(value) - PROPS.CONFIG.EXPRESSIONS["#HORIZONT#"]

        grid.sections.forEach((section, secIndex) => {
            section.position.y += delta
            section.fasades.forEach((door) => {
                door.forEach((segment) => {
                    segment.position.y += delta;
                })
            })

            this.FASADES.EXTERNAL_FASADES.shiftStackWithHorizont(secIndex, delta, grid)
        })

        grid.horizont = PROPS.CONFIG.HORIZONT = PROPS.CONFIG.EXPRESSIONS["#HORIZONT#"] = parseInt(value);
    }

    updateHorizont(value) {
        this.debounce('horizont', () => {
            const grid = this.UM_STORE.getUMGrid()

            if (!grid?.sections?.length) {
                return
            }

            this.applyHorizont(grid, value)
            this.reset();
        }, 1000)
    };

    updateTotalHeight(value, event: Event) {
        this.debounce('totalHeight', () => {
            const grid = this.UM_STORE.getUMGrid()

            // Гардеробная система — своя ветка (см. ProfilesManager.
            // applyModuleHeightToProfiles): высота модуля производна от
            // высот профилей (reset() пересчитывает её как максимум по ним),
            // поэтому прямая запись grid.height здесь бессмысленна — нужно
            // менять сами профили, а канвас/UM_STORE.totalHeight обновит
            // сам reset() (как и при правке высоты профиля из "Настройка
            // профилей").
            if (grid.moduleKind === 'wardrobe') {
                this.WARDROBE.profiles.applyModuleHeightToProfiles(grid, parseInt(value));
            } else {
                grid.height = this.UM_STORE.totalHeight = parseInt(value);
                //this.RENDER_REF.updateTotalHeight(value);
                this.RENDER_REF.updateTotalSize(value, "height");

                this.RESIZE.markResized()
                this.checkSideColorsConversations()
                this.reset();
            }

            this.RENDER_REF.selectCell("module", 0, null);

        }, 1000)
    };

    updateTotalWidth(value) {
        this.debounce('totalWidth', () => {
            const grid = this.UM_STORE.getUMGrid()

            grid.width = this.UM_STORE.totalWidth = parseInt(value);

            //this.RENDER_REF.updateTotalWidth(value);
            this.RENDER_REF.updateTotalSize(value, "width");

            this.RESIZE.markResized()
            this.reset(grid);
            this.RENDER_REF.selectCell("module", 0, null);

        }, 1000)
    };

    updateTotalDepth(value) {
        this.debounce('totalDepth', () => {
            const grid = this.UM_STORE.getUMGrid()

            grid.depth = this.UM_STORE.totalDepth = parseInt(value)
            const PROPS = this.UM_STORE.getUMData();

            PROPS.CONFIG.SIZE.depth = parseInt(value);

            this.RESIZE.markResized()
            this.checkSideColorsConversations()
            this.reset();
        }, 1000)
    };

    checkSideColorsConversations() {
        const PROPS = this.UM_STORE.getUMData();
        let { CONFIG } = PROPS

        if (CONFIG['RIGHTSIDECOLOR']?.COLOR) {
            let check = this.FASADES.FASADES_CONVERSATION.checkFasadeConversations(CONFIG['RIGHTSIDECOLOR'].COLOR, {
                FASADE_WIDTH: this.UM_STORE.totalDepth,
                FASADE_HEIGHT: this.UM_STORE.totalHeight,
                isPanel: true
            })

            if (!check) {
                CONFIG['RIGHTSIDECOLOR'] = { COLOR: false }
                this.callAlert("error", "Цвет правого бока сброшен, размер не соответствует!")
            }
        }

        if (CONFIG['LEFTSIDECOLOR']?.COLOR) {
            let check = this.FASADES.FASADES_CONVERSATION.checkFasadeConversations(CONFIG['LEFTSIDECOLOR'].COLOR, {
                FASADE_WIDTH: this.UM_STORE.totalDepth,
                FASADE_HEIGHT: this.UM_STORE.totalHeight,
                isPanel: true
            })

            if (!check) {
                CONFIG['LEFTSIDECOLOR'] = { COLOR: false }
                this.callAlert("error", "Цвет левого бока сброшен, размер не соответствует!")
            }
        }
    }

    initSideProfile(grid: GridModule = this.UM_STORE.getUMGrid()) {
        if (!grid.profilesConfig?.sideProfile) {

            // Профиль встаёт к стенке, свободной от петель крайней секции. Если петли
            // стоят у обеих стенок, ставить его некуда
            const side = this.PROFILES.resolveProfileSide(grid)

            if (!side) {
                this.callAlert("error", "Нельзя установить боковой профиль: петли крайних секций стоят у обеих боковых стенок. Смените сторону открывания у крайней левой или крайней правой секции")
                this.UM_STORE.onSideProfile = false
                return
            }

            const product = this.APP.CATALOG.PRODUCTS[6513251] //C - образный профиль
            const productData = this.UM_STORE.getUMData()
            let profileData = {}

            if (!grid.profilesConfig) {
                grid.profilesConfig = { COLOR: product.COLOR[0] != null ? product.COLOR[0] : grid.moduleColor }
                grid.profilesConfig.colorsList = [...product.COLOR]
                productData.CONFIG['PROFILECOLOR'] = grid.profilesConfig.COLOR
            }

            profileData.COLOR = grid.profilesConfig?.COLOR ? grid.profilesConfig?.COLOR : grid.moduleColor

            let typeProfile = product.NAME.toLowerCase().split("-")[0].replace(/\s/g, '')
            if (typeProfile !== "c" && typeProfile !== "l")
                typeProfile = typeProfile.split(",").pop().replace(/\s/g, '')

            profileData.isProfile = true
            profileData.TYPE_PROFILE = typeProfile
            profileData.offsetFasades = typeProfile == "c" ? 36 : typeProfile == "l" ? 38 : 0
            profileData.manufacturerOffset = typeProfile == "c" ? -18.5 : typeProfile == "l" ? -19.5 : 0
            profileData.size = { x: grid.height, y: product.height, z: product.depth }
            profileData.product = 6513251

            grid.profilesConfig.sideProfile = profileData
            this.PROFILES.applyProfileSide(side, grid)
            this.UM_STORE.onSideProfile = true
        }
        else {
            delete grid.profilesConfig.sideProfile
            this.UM_STORE.onSideProfile = false
        }

        this.reset(grid)
    }

    getShelfThickness(container: any, grid: any) {
        if (container?.glassShelf) {
            return GLASS_SHELF_THICKNESS;
        }
        return grid?.moduleThickness ?? 18;
    };

    reset(grid: GridModule = this.UM_STORE.getUMGrid()) {

        if (!grid?.sections?.length && grid.moduleKind !== 'wardrobe') {
            return false
        }

        // Флаг одноразовый — снимаем до ветвлений, иначе он утечёт в следующий reset()
        const needRefit = this.RESIZE.consumeResized()

        this.UM_STORE.setLoad(true)
        // Гардеробная сетка пересчитывается отдельным путём: у неё нет
        // cells/rows/царги, а у товара нет FASADE_POSITION — box-UM пересчёт
        // ниже на ней падал (см. wardrobe/managers/WardrobeGridReset.ts).
        if (grid.moduleKind === 'wardrobe') {
            return this.WARDROBE.reset(grid)
        }

        const PROPS = this.UM_STORE.getUMData();
        const {
            MIN_SECTION_HEIGHT,
            MIN_SECTION_WIDTH,
        } = this.CONST;
        const MAX_SECTION_WIDTH = WITH_TSARGA.includes(grid.productID)
            ? this.CONST.MAX_SECTION_WIDTH_TSARGA
            : this.CONST.MAX_SECTION_WIDTH;

        let moduleGrid = saveUMGrid(grid)

        moduleGrid.moduleColor = PROPS.CONFIG.MODULE_COLOR;
        moduleGrid.moduleThickness = this.APP.FASADE[moduleGrid.moduleColor]?.DEPTH || 18;
        moduleGrid.horizont = PROPS.CONFIG.EXPRESSIONS["#HORIZONT#"] || 0;
        delete moduleGrid.errors

        const leftWidth = this.APP.FASADE[PROPS.CONFIG.LEFTSIDECOLOR?.COLOR]?.DEPTH || moduleGrid.moduleThickness;
        const rightWidth = this.APP.FASADE[PROPS.CONFIG.RIGHTSIDECOLOR?.COLOR]?.DEPTH || moduleGrid.moduleThickness;

        moduleGrid.leftWallThickness = leftWidth
        moduleGrid.rightWallThickness = rightWidth
        let NOBOTTOM = this.OPTIONS.checkOptionWithoutBottom(moduleGrid)

        let sectionsTotalWidth = moduleGrid.width - leftWidth - rightWidth - (moduleGrid.sections.length - 1) * moduleGrid.moduleThickness;
        let sectionsTotalHeight = moduleGrid.height - moduleGrid.moduleThickness * (NOBOTTOM ? 1 : 2) - moduleGrid.horizont;

        let deltaHeight = sectionsTotalHeight - moduleGrid.sections[0].height;  //Величина, на которую нужно увеличить высоту секций
        let newSectionsArray = <GridSection>[]

        let startPositionSections = new THREE.Vector2(leftWidth, moduleGrid.horizont + moduleGrid.moduleThickness)
        let module = grid
        try {
            const recalcSection = (section, positionSections) => {

                let newSection = <GridSection>{ ...section, position: new THREE.Vector2(section.position.x, section.position.y) }
                newSection.position.copy(positionSections.clone())
                newSection.position.x += newSection.width / 2

                if (newSection.cells?.length) {
                    let newCellsArray = <GridCell>[]
                    let positionCells = newSection.position.clone()

                    let lastCellHeight = newSection.height

                    let tmpCells = newSection.cells.slice().reverse()
                    for (let i = 0; i < tmpCells.length; i++) {
                        let newCell = <GridCell>{ ...tmpCells[i], position: new THREE.Vector2(tmpCells[i].position.x, tmpCells[i].position.y) }

                        newCell.width = newSection.width;
                        newCell.position.copy(positionCells.clone())

                        if (newCell.position.y - newSection.position.y >= newSection.height) {
                            break;
                        }

                        lastCellHeight -= newCell.height

                        const shelfAbove = this.getShelfThickness(tmpCells[i + 1], moduleGrid)

                        if (i === tmpCells.length - 1 || lastCellHeight <= 0) {
                            newCell.height += lastCellHeight

                            if (newCell.height < MIN_SECTION_HEIGHT) {
                                newCellsArray[newCellsArray.length - 1].height += newCell.height + this.getShelfThickness(newCell, moduleGrid)
                                break;
                            }
                        }
                        else {
                            lastCellHeight -= shelfAbove
                        }

                        if (newCell.cellsRows?.length) {
                            let newCellsRowArray = <GridCellsRow>[]
                            let positionCellsRow = new THREE.Vector2(newCell.position.x - newCell.width / 2, newCell.position.y)

                            // Ряды делят ширину ячейки ПРОПОРЦИОНАЛЬНО, не уже
                            // MIN_SECTION_WIDTH, сумма сходится точно. Раньше
                            // вся разница дописывалась ПОСЛЕДНЕМУ ряду после
                            // цикла: при сужении секции он уходил в минус
                            // (ширина -16 на дампе пользователя) и разделитель
                            // оказывался вне корпуса. Ширины считаются ДО
                            // цикла — ими же раскладываются позиции и
                            // наполнение внутри него.
                            const rowsTotalWidth = newCell.width - (newCell.cellsRows.length - 1) * moduleGrid.moduleThickness
                            const newRowsWidth = distributeProportionally(
                                newCell.cellsRows.map((row) => row.width),
                                rowsTotalWidth,
                                MIN_SECTION_WIDTH,
                            )

                            newCell.cellsRows.forEach((row, rowIndex) => {
                                let newRow = <GridCellsRow>{ ...row, position: new THREE.Vector2(row.position.x, row.position.y) }

                                newRow.width = newRowsWidth[rowIndex]
                                newRow.position.copy(positionCellsRow.clone())
                                newRow.position.x += newRow.width / 2
                                newRow.height = newCell.height;

                                if (newRow.fillings?.length) {
                                    newRow.fillings = <FillingObject>[...newRow.fillings]
                                    newRow.fillings.forEach((filling, index) => {
                                        if (filling.isVerticalItem) {
                                            this.FILLINGS.updateFilling(newRow.height, filling, 'height', moduleGrid)
                                        }
                                        else {
                                            if (filling.isProfile) {
                                                this.FILLINGS.updateFilling((moduleGrid.profilesConfig.onSectionSize || filling.isProfile.isBottomHiTechProfile) ? newSection.width : moduleGrid.width, filling, 'width', moduleGrid)
                                            }
                                            else
                                                this.FILLINGS.updateFilling(newRow.width, filling, 'width', moduleGrid, moduleGrid)
                                        }


                                    })
                                }

                                newCellsRowArray.push(newRow)
                                positionCellsRow.x += newRow.width + moduleGrid.moduleThickness

                                if (row.extras?.length) {
                                    let newRowExtrasArray = <GridRowExtra>[]
                                    let positionRowExtras = new THREE.Vector2(newRow.position.x, newRow.position.y)
                                    let lastExtraHeight = newRow.height

                                    let extras = row.extras.slice().sort((a, b) => a.position.y - b.position.y)
                                    for (let j = 0; j < extras.length; j++) {
                                        let extra = extras[j]

                                        let newExtra = <GridRowExtra>{ ...extra, position: new THREE.Vector2(extra.position.x, extra.position.y) }

                                        newExtra.position.copy(positionRowExtras.clone())
                                        newExtra.width = newRow.width;

                                        if (newExtra.position.y - newRow.position.y >= newRow.height) {
                                            break;
                                        }

                                        lastExtraHeight -= newExtra.height
                                        const shelfAbove = this.getShelfThickness(extras[j + 1], moduleGrid)

                                        if (j === extras.length - 1 || lastExtraHeight <= 0) {
                                            newExtra.height += lastExtraHeight

                                            if (newExtra.height < MIN_SECTION_HEIGHT) {
                                                newRowExtrasArray[newRowExtrasArray.length - 1].height += newExtra.height + this.getShelfThickness(newExtra, moduleGrid)
                                                break;
                                            }
                                        }
                                        else {
                                            lastExtraHeight -= shelfAbove
                                        }

                                        if (newExtra.fillings?.length) {
                                            newExtra.fillings = <FillingObject>[...newExtra.fillings]
                                            newExtra.fillings.forEach((filling, index) => {
                                                if (filling.isVerticalItem) {
                                                    this.FILLINGS.updateFilling(newExtra.height, filling, 'height', moduleGrid)
                                                }
                                                else {
                                                    if (filling.isProfile) {
                                                        this.FILLINGS.updateFilling((moduleGrid.profilesConfig.onSectionSize || filling.isProfile.isBottomHiTechProfile) ? newSection.width : moduleGrid.width, filling, 'width', moduleGrid)
                                                    }
                                                    else
                                                        this.FILLINGS.updateFilling(newExtra.width, filling, 'width', moduleGrid)
                                                }
                                            })
                                        }

                                        newRowExtrasArray.push(newExtra)
                                        positionRowExtras.y += newExtra.height + shelfAbove
                                    }

                                    newRow.extras = newRowExtrasArray.slice().sort((a, b) => b.position.y - a.position.y)
                                }
                            })

                            // Досчёта дельты последнему ряду здесь больше нет:
                            // distributeProportionally выше уже даёт сумму
                            // ровно в ширину ячейки (см. комментарий там же).

                            newCell.cellsRows = newCellsRowArray.slice()
                        }

                        positionCells.y += newCell.height + shelfAbove

                        if (newCell.fillings?.length) {
                            newCell.fillings = <FillingObject>[...newCell.fillings]
                            newCell.fillings.forEach((filling, index) => {
                                if (filling.isVerticalItem) {
                                    this.FILLINGS.updateFilling(newCell.height, filling, 'height', moduleGrid)
                                }
                                else {
                                    if (filling.isProfile) {
                                        this.FILLINGS.updateFilling((moduleGrid.profilesConfig.onSectionSize || filling.isProfile.isBottomHiTechProfile) ? newSection.width : moduleGrid.width, filling, 'width', moduleGrid)
                                    } else
                                        this.FILLINGS.updateFilling(newCell.width, filling, 'width', moduleGrid)
                                }
                            })
                        }

                        newCellsArray.push(newCell)
                    }

                    newSection.cells = newCellsArray.slice().sort((a, b) => b.position.y - a.position.y)
                }

                positionSections.x += newSection.width + moduleGrid.moduleThickness

                if (newSection.fillings?.length) {
                    newSection.fillings = <FillingObject>[...newSection.fillings]
                    newSection.fillings.forEach((filling, index) => {
                        if (filling.isVerticalItem) {
                            this.FILLINGS.updateFilling(newSection.height, filling, 'height', moduleGrid)
                        }
                        else {
                            if (filling.isProfile) {
                                this.FILLINGS.updateFilling((moduleGrid.profilesConfig.onSectionSize || filling.isProfile.isBottomHiTechProfile) ? newSection.width : moduleGrid.width, filling, 'width', moduleGrid)
                            } else
                                this.FILLINGS.updateFilling(newSection.width, filling, 'width', moduleGrid)
                        }
                    })
                }

                this.SHELVES.recalcSectionTsarga(newSection);

                return newSection
            }

            /** @Для_Распашного_класса */

            //moduleGrid.sections.length > 1

            if (moduleGrid.productID === UM_PARAMS.RASPASHNOY_ID) {
                const equalWidth = Math.floor(sectionsTotalWidth / moduleGrid.sections.length);
                const remainder = sectionsTotalWidth - equalWidth * moduleGrid.sections.length;
                moduleGrid.sections.forEach((section, i) => {
                    section.width = equalWidth + (i === moduleGrid.sections.length - 1 ? remainder : 0);
                });
            }

            moduleGrid.sections.forEach((section, secIndex) => {
                section.height += deltaHeight;

                let newSection = recalcSection(section, startPositionSections)
                newSectionsArray.push(newSection)
            })

            moduleGrid.sections = newSectionsArray.slice()

            let sectionsWidthSum = 0;
            moduleGrid.sections.forEach((section, secIndex) => {
                sectionsWidthSum += section.width;
            })

            let deltaWidth = sectionsTotalWidth - sectionsWidthSum;
            if (deltaWidth !== 0) {
                let lastSection = moduleGrid.sections[moduleGrid.sections.length - 1];
                lastSection.position.x = lastSection.position.x - lastSection.width / 2 + (lastSection.width + deltaWidth) / 2
                lastSection.width += deltaWidth

                if (lastSection.width > MAX_SECTION_WIDTH) {
                    let countSections = Math.floor(lastSection.width / MAX_SECTION_WIDTH);
                    this.SECTIONS.addSection?.({ grid: moduleGrid, secIndex: moduleGrid.sections.length - 1, count: countSections })
                }
                else if (lastSection.width < MIN_SECTION_WIDTH) {
                    while (moduleGrid.sections[moduleGrid.sections.length - 1].width < MIN_SECTION_WIDTH) {
                        this.SECTIONS.deleteSection?.(moduleGrid, moduleGrid.sections.length - 1)
                    }
                }
                else {
                    startPositionSections.copy(lastSection.position.clone())
                    startPositionSections.x -= lastSection.width / 2
                    moduleGrid.sections[moduleGrid.sections.length - 1] = recalcSection(lastSection, startPositionSections)
                }
            }
            else if (moduleGrid.sections.length < 2 && sectionsWidthSum > MAX_SECTION_WIDTH) {
                let countSections = Math.floor(moduleGrid.sections[0].width / MAX_SECTION_WIDTH);
                this.SECTIONS.addSection?.({ grid: moduleGrid, secIndex: 0, count: countSections })
            }

            module = <GridModule>{
                ...moduleGrid,
                width: this.UM_STORE.totalWidth,
                height: this.UM_STORE.totalHeight,
                depth: this.UM_STORE.totalDepth,
            }

            // Наполнение подгоняем до пересчёта фасадов: стек внешних ящиков
            // собирается уже по фактическим позициям тел (см. ResizeRefitManager)
            if (needRefit) {
                this.RESIZE.refit(module)
            }

            module = this.FASADES.updateFasades(module)

            this.FASADES.resetRestrictedFasadeMaterials(module)
            this.FASADES.resetErrorFasadeMaterials(module)
            this.FASADES.markOversizedFasades(module)
            this.FILLINGS.cleanupOrphanFillings(module)
            this.FILLINGS.cleanupOversizedFillings(module)
            this.FILLINGS.drawers.cleanupUniversalDrawers(module)

            this.PROFILES.updateSideProfile(module)

            if (this.SHELVES.cleanupOversizedGlassShelves(module)) {
                return this.reset(module)
            }
        }
        catch (error) {
            console.error(error)
            this.callAlert("error", "Ошибка расчёта модуля!")
        }

        if (module) {
            this.UM_STORE.setUMGrid(module)

            this.debounce("renderGrid", () => {
                this.RENDER_REF.renderGrid(module)
                this.UM_STORE.setLoad(false)
            }, 100)

            return module
        }
        else
            return false
    };
}
