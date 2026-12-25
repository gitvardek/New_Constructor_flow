
// @ts-nocheck

import * as THREE from 'three'
import * as THREETypes from "@/types/types"
import { TCreateHandleParams } from '../Handles/Handles';
// import GUI from 'lil-gui';

import { useMillingAction } from '../MillingsUtils/useMillingActions';
import { resolveHandleTypeForMilling } from '../MillingsUtils/resolveHandleTypeForMilling';
import { useEventBus } from '@/store/appliction/useEventBus';
import { DeepDispose } from '@/Application/Utils/DeepDispose';
import { BuildProduct } from '../BuildProduct';
import { LoopBuilder } from '../UniversalModuleUtils/LoopBuilder';
import { NO_HINGE_DRILLING_OPTION, NO_LOOPS_OPTION } from '@/components/UMconstructor/ts/modules/OptionsManager.ts';
import { useAppData } from '@/store/appliction/useAppData';
import { useModelState } from "@/store/appliction/useModelState";
import { useUniformState } from "@/store/appliction/useUniformState";
import { useMenuStore } from '@/store/appStore/useMenuStore';
import { useRoomOptions } from '@/components/left-menu/option/roomOptions/useRoomOptons';
import { useOptions } from '@/components/right-menu/customiser-pages/RailsRightPage/useOptions';
import { getDefaultPatinaForMilling } from '@/components/right-menu/customiser-pages/ColorRightPage/domain/fasadeOptions';
import { BuildersHelper } from '../BuildersHelper';


import { MILLINGS, additionalMillingKeys } from '@/Application/F-millings';
// import { directionToColor } from 'three/webgpu';
// import { VertexNormalsHelper } from "three/examples/jsm/Addons.js";
import { BuildUniversalModule } from "@/Application/Meshes/UniversalModuleUtils/BuildUniversalModule.ts";
import { getUMGridFromConfig, WARDROBE_GRID_CONFIG_KEY } from "@/components/UMconstructor/wardrobe/WardrobeSystem.ts";
import { getCenterOffset, getWorldRotationMatrix } from "@/Application/Room/OBBCollider";

type TRotateActions = Record<number, number>
export type TDataCreateHandle = { data: TCreateHandleParams; fasadeNdx: number }
export type TDataWithNdx = { data: number | string, fasadeNdx: number, action?: number } | { data: Record<string, any>, fasadeNdx: number, action?: number };
export type TDataWithType = { data: { [key: string]: any }, type: string }
export type TResizeModel = { data: { width: number, height: number, depth: number }, mesh?: THREE.Object3D, type?: string, fillingId?: number, shalfs?: boolean }

export class MeshEvents extends BuildersHelper {

    root: THREETypes.TApplication;
    scene: THREETypes.TScene
    events: ReturnType<typeof useEventBus> = useEventBus()
    uniformState: ReturnType<typeof useUniformState> = useUniformState()
    modelState: ReturnType<typeof useModelState> = useModelState()
    menuStore: ReturnType<typeof useMenuStore> = useMenuStore()
    roomOptions: ReturnType<typeof useRoomOptions> = useRoomOptions()
    options: ReturnType<typeof useOptions> = useOptions({ withMechanism: false })
    trafficManager: THREETypes.TTrafficManager

    resources: THREETypes.TResources
    dispose: DeepDispose
    buildProduct: BuildProduct
    buildUMProduct: BuildUniversalModule
    buildMilling: THREETypes.TMillingBuilder
    millingActions: ReturnType<typeof useMillingAction>

    buildShowcase: THREETypes.TShowcaseBuilder
    buildPalette: THREETypes.TPaletteBulider
    buildAlum: THREETypes.TAlumBuilder
    buildUniformTexture: THREETypes.TUniformTextureBuilder
    plinthBuilder: THREETypes.TPlinthBuilder
    useEdgeBuilder: THREETypes.TUseEdgeBuilder
    handlesBuilder: THREETypes.THandlesBuilder
    private millings: any | null = MILLINGS
    private additionalMillingKeys: any | null = additionalMillingKeys
    // private cutFasadeId = [4722786, 4722787]
    // private alumTextures: string | null = alumTextures

    private _overrideMesh?: THREE.Object3D | null;

    _APP: THREETypes.TObject = useAppData().getAppData

    // millHelper = new GUI()

    private onChangeModuleTexture: (data: { [key: string]: any }) => void;
    private onChangeTotalModuleTexture: ({ data, type }: TDataWithType) => void;

    private onChangeFasade: ({ data, fasadeNdx }: TDataWithNdx) => void;
    private onChangeTotalFasadsTexture: ({ data, type }: TDataWithType) => void;
    private onApplyFasadeToProduct: ({ fasadeNdx, targets }: { fasadeNdx: number, targets: number[] }) => void;

    private onChangeGlobalTopTable: ({ data, type }: TDataWithType) => void;

    private onChangePaletteColor: ({ data, fasadeNdx }: TDataWithNdx) => void;
    private onChangePaletteTotal: ({ data, type }: TDataWithType) => void;

    private onChangeGlassColor: ({ data, fasadeNdx }: TDataWithNdx) => void;

    private onChangeMilling: ({ data, fasadeNdx, action }: TDataWithNdx) => void;
    private onDeliteMilling: (fasadeNdx: number) => void;
    private onChangeMillingTotal: ({ data, type }: TDataWithType) => void;

    private onChangeShowcase: ({ data, fasadeNdx, action }: TDataWithNdx) => void;
    private onDeliteShowcase: (fasadeNdx: number) => void;

    private onDrawPatina: ({ data, fasadeNdx }: TDataWithNdx) => void;
    private onDelitePatina: (fasadeNdx: number) => void;

    private onUpdateUMModel: (data: Object) => void;
    private onToggleFasade: (value: boolean) => void;
    private onDeliteFasade: (fasad_ndx: number) => void;
    private onCreateUniformGroup: () => void
    private onDeliteUniformGroup: (id: number) => void

    private onChangeDrawer: (data: { position: number, id: number | string, color: number | string | null }) => void

    private onAddHandle: ({ data, fasadeNdx }: TDataWithNdx) => void
    private onDeleteHandle: ({ data, fasadeNdx }: TDataWithNdx) => void
    private onChangeHandlePos: ({ data, fasadeNdx }: TDataWithNdx) => void
    private onChangePlinth: () => void

    private onChangeModelSize: ({ data, mesh, type }: TResizeModel) => void;
    private onCgangeRotation: (data: number) => void
    private onChangeRootModel: ({ data, mesh }) => void;
    private onChangeFillingModel: ({ data, mesh }) => void;
    private onRecountShelfs: ({ data, mesh }) => void;
    private onResizeJoinDepth: ({ data, mesh }) => void;
    private onProcessOptions: (data: Record<string, any>) => void
    private onChangeTotalHandles: (data: number) => void

    private searchElementsByType: Record<string, string> = {
        moduleTop: "element_up",
        fasadsTop: "element_up",
        moduleBottom: "element_down",
        fasadsBottom: "element_down"

    }

    private rotateActions: TRotateActions = {
        1: Math.PI,
        3: Math.PI * -0.5,
        4: Math.PI * -0.25,
        5: Math.PI * 0.5,
        7: 0
    }

    private readonly EXTRAS_Y_SIZE = new Set<number[]>([2050360, 1059832, 971222, 3140746, 77333, 14831]);

    constructor(root: THREETypes.TApplication) {

        super(root)

        this.root = root;
        this.scene = root._scene!;
        this.resources = root._resources!;
        this.dispose = root._deepDispose!;
        this.trafficManager = root._trafficManager!;
        this.useEdgeBuilder = root._useEdgeBuilder!;


        this.buildProduct = root._geometryBuilder!.buildProduct;
        this.buildUMProduct = root._universalGeometryBuilder!.buildProduct;

        this.onChangeDrawer = this.changeDrawer.bind(root);

        this.onChangeModuleTexture = this.changeModuleTexture.bind(root);
        this.onChangeTotalModuleTexture = this.changeTotalModuleTexture.bind(root);

        this.onChangeFasade = this.changeFasade.bind(root);
        this.onChangeTotalFasadsTexture = this.changeTotalFasadsTexture.bind(root);
        this.onApplyFasadeToProduct = this.applyFasadeToProduct.bind(root);

        this.onChangeGlobalTopTable = this.changeGlobalTopTable.bind(root);

        this.onChangePaletteColor = this.changePaletteColor.bind(root);
        this.onChangePaletteTotal = this.changePaletteTotal.bind(root)

        this.onChangeGlassColor = this.changeGlassColor.bind(root);

        this.onChangeMilling = this.changeMilling.bind(root);
        this.onDeliteMilling = this.deliteMilling.bind(root);
        this.onChangeMillingTotal = this.changeMillingTotal.bind(root);

        this.onChangeShowcase = this.changeShowcase.bind(root);
        this.onDeliteShowcase = this.deliteShowcase.bind(root)

        this.onDrawPatina = this.drawPatina.bind(root);
        this.onDelitePatina = this.delitePatina.bind(root);

        this.onCreateUniformGroup = this.сreateUniformGroup.bind(root);
        this.onDeliteUniformGroup = this.deliteUniformGroup.bind(root);

        this.onUpdateUMModel = this.updateUMModel.bind(root);

        this.onToggleFasade = this.toggleFasade.bind(root);
        this.onDeliteFasade = this.deliteFasade.bind(root);

        this.onAddHandle = this.addHandle.bind(root);
        this.onDeleteHandle = this.deleteHandle.bind(root);
        this.onChangeHandlePos = this.changeHandlePos.bind(root);
        this.onChangePlinth = this.changePlinth.bind(root)

        this.onChangeModelSize = this.changeModelSize.bind(root);
        this.onCgangeRotation = this.changeRotation.bind(root);
        this.onChangeRootModel = this.changeRootModel.bind(root);

        this.onRecountShelfs = this.recountShelfs.bind(root)
        this.onResizeJoinDepth = this.resizeJoinDepth.bind(root)
        this.onProcessOptions = this.processOptions.bind(root)
        this.onChangeTotalHandles = this.changeTotalHandles.bind(root)

        this.addVueEvents();

        this.buildMilling = this.buildProduct.milling_builder;
        this.buildPalette = this.buildProduct.palette_bulider;
        this.buildShowcase = this.buildProduct.showcase_builder;
        this.buildAlum = this.buildProduct.alum_builder;
        this.buildUniformTexture = this.buildProduct.uniform_texture_builder;
        this.handlesBuilder = this.buildProduct.handles_builder;
        this.plinthBuilder = this.buildProduct.plinth_builder

        // this.millingActions = useMillingAction(this.buildProduct.milling_builder)
    }

    get _currentMesh() {
        return this._overrideMesh ?? this.trafficManager._currentObject;
    }

    set _currentMesh(mesh: THREE.Object3D | undefined | null) {
        this._overrideMesh = mesh;
    }

    async resetFasade({ fasadeNdx, incomingModel, totalFasad, remove = false }: { fasadeNdx: number, incomingModel?: any, totalFasad?: THREE.Object3D, remove: boolean }) {


        const fTypeMap: Record<string, keyof THREETypes.TOptionsMap> = {
            element_up: 'fasadsTop',
            element_down: 'fasadsBottom'

        }
        const product = totalFasad ?? this._currentMesh

        if (!product) return;

        const { PROPS } = product.userData
        const { CONFIG, FASADE, FASADE_DEFAULT } = PROPS
        const { FASADE_PROPS, ELEMENT_TYPE } = CONFIG
        const defaultConfig: THREETypes.TDefaultOptionsConfig = this.buildProduct.getDefaultOptionsConfig();
        const fasadeExist = FASADE[fasadeNdx]
        const curGlobalOptions: THREETypes.TOptionsMap = this.roomOptions.getGlobalOptions
        const globalMilling = curGlobalOptions[fTypeMap[ELEMENT_TYPE]] ? curGlobalOptions[fTypeMap[ELEMENT_TYPE]].milling : null

        const rebuild = (fasadeNdx) => {
            this.buildProduct.fasade_builder.updateFasade(
                {
                    props: PROPS,
                    model_data: this._MODELS[CONFIG.MODELID],
                    fasadeNdx,
                    incomingModel,
                    defaultConfig,
                    remove
                })
        }

        if (fasadeExist) {
            rebuild(fasadeNdx)
        }

        if (incomingModel) return
    }

    //------------------
    /** @Цвет_корпуса  */
    //------------------

    async catchChangeModuleTexture(data: { [key: string]: any }, currentMesh?: THREE.Object3D) {

        const product = currentMesh ?? this._currentMesh;
        const { CONFIG, SHELF, BODY, JSON_FILLINGS } = product.userData.PROPS;
        const { ID } = CONFIG;
        const productData = this._PRODUCTS[ID];

        [BODY, ...(SHELF ?? []), ...(JSON_FILLINGS ?? [])].forEach((obj) => {
            if (obj instanceof THREE.Object3D) {
                obj?.traverse((child: THREE.Object3D) => {
                    // Пропускаем меш чертежа
                    if ((child.userData && child.userData.edge) || child.parent?.userData?.edge) return


                    if (child instanceof THREE.Mesh) {

                        if (productData.productType === this.buildProduct.project.mirror_type) {
                            this.buildProduct.mirror_builder.createMirrorMaterial(child, data)
                            return;
                        }

                        if (productData.element_type === "element_room") {
                            const geometry = child.geometry
                            const { width: x, height: y } = geometry.parameters
                            const { comand } = geometry.userData

                            const material = this.createNishaMaterial(data.TEXTURE ?? data.texture, { x, y }, comand);
                            child.material = material;
                            child.material.needsUpdate = true;
                            return;
                        }

                        this.changeColor({ object: child, url: data.TEXTURE ?? data.texture });
                    }
                })
            }
        }
        );

        CONFIG.MODULE_COLOR = data.ID;
        if (data.RESET) {
            delete CONFIG.MANUAL_MODULE_COLOR;
        } else {
            CONFIG.MANUAL_MODULE_COLOR = true;
        }
    }

    async changeModuleTexture(data: { [key: string]: any }) {

        if (!this._currentMesh) return;
        await this.catchChangeModuleTexture(data)
        this.events.emit('U:ChangeModule')

    }

    changeTotalModuleTexture({ data, type }: TDataWithType) {

        const currentType = this.searchElementsByType[type] /**@Тип_элемента -- @верхний / @нижний */
        const elementsList = this.scene.getObjectsByProperty('elementType', currentType) /** @Находим все элементы выбранного типа */

        if (Array.isArray(elementsList) && elementsList[0]) {
            elementsList.forEach(async (el) => {

                const { PROPS } = el.userData
                const { PRODUCT } = PROPS
                const currentProduct = this._PRODUCTS[PRODUCT]

                const includeIncomeFasade = currentProduct.MODULECOLOR.includes(data.ID);

                if (includeIncomeFasade) {
                    await this.catchChangeModuleTexture(data, el)
                }
            })
        }
    }

    //------------------
    /** @Ящики  */
    //------------------

    changeDrawer({ position, color }: { position: number, id: number | string, color: number | string | null }) {
        if (!this._currentMesh) return;

        const { PROPS } = this._currentMesh.userData;

        this.buildProduct.drower_builder.updateDrowerColor(PROPS, position, color);
        this.events.emit('U:ChangeModule');
    }

    //------------------
    /** @Изменение_поверхности_фасада  */
    //------------------

    async catchFasadeChange({ data, fasadeNdx, mesh }: TDataWithNdx) {

        const meshData = mesh ?? this._currentMesh

        // const product = this._currentMesh;
        const drowMode = this.menuStore.getDrowModeValue

        const { CONFIG, FASADE, FASADE_DEFAULT, ELEMENT_TYPE } = meshData.userData.PROPS;
        const { FASADE_PROPS, UNIFORM_TEXTURE } = CONFIG;

        const incomingModel = data.MODEL;
        const fasade = FASADE[fasadeNdx] ?? FASADE_DEFAULT[fasadeNdx];
        const fasadeProp = FASADE_PROPS[fasadeNdx];
        const isNewMaterial = fasadeProp.COLOR != data.ID;

        fasadeProp.COLOR = data.ID
        this.modelState.syncFasadePackage(fasadeProp);
        if (fasadeProp.MANUAL_NO_FASADE)
            delete fasadeProp.MANUAL_NO_FASADE

        fasadeProp.ALUM = incomingModel;

        if (isNewMaterial) {
            fasadeProp.PATINA = this.getDefaultFasadePatina(
                data.ID,
                this.modelState._MILLING[fasadeProp.MILLING]?.PATINAOFF
            );
            fasadeProp.GLASS = null;
        }

        if (UNIFORM_TEXTURE.group !== null) {
            this.removeFromUniformGroup(meshData);
        }

        await this.resetFasade({ fasadeNdx, incomingModel, totalFasad: meshData });

        this.buildProduct.fasade_builder.applyFasadeChange({
            data,
            fasadeNdx,
            fasadeProp,
            fasade,
            fasadeDefault: FASADE_DEFAULT[fasadeNdx],
            incomingModel,
            CONFIG,
        });

        if (drowMode) {
            const edgeMeshID = FASADE[fasadeNdx].userData.edgeID
            const edgeMesh = FASADE[fasadeNdx].parent.getObjectById(edgeMeshID)
            this.useEdgeBuilder.drawingMode(drowMode, FASADE[fasadeNdx])
            this.useEdgeBuilder.drawingMode(drowMode, edgeMesh)
        }
    }

    private removeFromUniformGroup(product: THREE.Object3D) {
        this.buildUniformTexture.removeFromUniformGroup(product);
    }

    public async changeFasade({ data, fasadeNdx }: TDataWithNdx) {

        const product = this._currentMesh;
        if (!product) return;

        await this.catchFasadeChange({ data, fasadeNdx, mesh: product })
        this.refreshFasadeBounds([product]);
        this.events.emit('U:ChangeFasade')
    }

    public async changeTotalFasadsTexture({ data, palitte, milling, type }: TDataWithType) {

        const currentType = this.searchElementsByType[type];

        const elementsList = this.scene.getObjectsByProperty('elementType', currentType);

        if (!Array.isArray(elementsList) || elementsList.length === 0) {
            return;
        }

        // Ждём обработки ВСЕХ элементов и ВСЕХ их фасадов
        await Promise.all(
            elementsList.map(async (el) => {
                const { PROPS } = el.userData;
                const { CONFIG, FASADE, PRODUCT } = PROPS;
                const { FASADE_PROPS, FASADE_POSITIONS } = CONFIG;
                const currentProduct = this._PRODUCTS[PRODUCT];
                const currentFasade = this._FASADE[data.ID];

                const includeIncomeFasade = currentProduct.FACADE.includes(data.ID);
                const includeIncomMilling = milling ? currentProduct.MILLING.includes(milling.ID) : false;

                if (FASADE.length === 0) return;

                // Обрабатываем все фасады последовательно или параллельно
                await Promise.all(
                    FASADE.map(async (fasade, fasadeNdx) => {
                        const { SHOWCASE } = FASADE_POSITIONS[fasadeNdx];
                        const fasadeProp = FASADE_PROPS[fasadeNdx];
                        // Полотно и фрезеровка до смены — от них зависит патина
                        const prevColor = fasadeProp.COLOR;
                        const prevMilling = fasadeProp.MILLING;

                        if (data.ID == 7397 || !includeIncomeFasade) {
                            await this.catchDeliteFasade(fasadeNdx, el);
                        } else {
                            await this.catchFasadeChange({ data, fasadeNdx, mesh: el });

                            // Фрезеровка из опций комнаты — только если она есть в списке фасада, иначе
                            // первая из списка: то же правило, что при сборке (buildAllFasades). Раньше
                            // глобальная ставилась и продуктам, которые её не поддерживают, и фасадам,
                            // чей размер её не допускает, а на витринах оставалась фрезеровка прежнего полотна
                            const millingList = this.modelState.createCurrentMillingData({
                                fasadeId: fasadeProp.COLOR,
                                productId: PRODUCT,
                                fasadeNdx,
                                fasadeSize: fasade.userData?.trueSize,
                            });
                            const nextMilling = milling && millingList.some(item => item.ID == milling.ID)
                                ? milling
                                : millingList[0] ?? null;

                            if (prevColor != fasadeProp.COLOR || prevMilling != nextMilling?.ID) {
                                fasadeProp.PATINA = this.getDefaultFasadePatina(fasadeProp.COLOR, nextMilling?.PATINAOFF);
                            }

                            if (palitte) {
                                await this.changePaletteColor({ data: palitte, fasadeNdx, mesh: el });
                            }
                            const millingType = resolveHandleTypeForMilling(
                                nextMilling, CONFIG, fasadeNdx, this.modelState._FASADE_TYPE,
                            );

                            fasadeProp.MILLING_TYPE = millingType;

                            if (nextMilling) {
                                if (SHOWCASE) {
                                    // На витрине фрезеровка только в конфиге (для заказа и цены), без отрисовки
                                    fasadeProp.MILLING = nextMilling.ID;
                                } else {
                                    const action = this.modelState.getCurrentMillingActionMap(millingType, nextMilling.ID) ?? null;
                                    await this.catchChangeMilling({ data: nextMilling.ID, fasadeNdx, action, mesh: el });
                                }
                            }
                        }
                    })
                );
            })
        );
        this.refreshFasadeBounds(elementsList);
        elementsList.forEach(el => this.options.syncOptions(el));
        // Только здесь — всё гарантированно завершено
        setTimeout(() => {
            this.events.emit('A:GlobalParamsSelect');
        }, 10)
    }

    //------------------
    /** @Применение_отделки_ко_всем_фасадам_объекта  */
    //------------------

    public async applyFasadeToProduct({ fasadeNdx, targets }: { fasadeNdx: number, targets: number[] }) {

        const product = this._currentMesh;

        if (!product || !Array.isArray(targets) || targets.length === 0) return;

        const { PROPS } = product.userData;
        const { CONFIG, FASADE, PRODUCT } = PROPS;
        const { FASADE_PROPS, FASADE_POSITIONS } = CONFIG;

        const source = FASADE_PROPS[fasadeNdx];

        if (!source) return;

        // У источника нет полотна — переносится само «Без фасада»: фасады снимаются
        const isNoFasade = !source.COLOR || source.COLOR == 7397;
        const material = this._FASADE[source.COLOR];

        if (!isNoFasade && !material) return;

        for (const ndx of targets) {
            const fasadeProp = FASADE_PROPS[ndx];

            if (ndx === fasadeNdx || !fasadeProp || !FASADE[ndx]) continue;

            // Снятие фасада: updateFasade сбрасывает полотно и все зависящие от него значения
            if (isNoFasade) {
                await this.catchDeliteFasade(ndx, product);
                continue;
            }

            const isShowcase = FASADE_POSITIONS[ndx]?.SHOWCASE === 1;

            // Полотно: COLOR, ALUM и пересборка фасада. Внутри уже применяются палитра,
            // текстура или алюминий, а на витринной позиции — рамка витрины
            await this.catchFasadeChange({ data: material, fasadeNdx: ndx, mesh: product });
            this.modelState.syncFasadePackage(fasadeProp, source);

            // Витрина источника — только на витринной позиции и не под алюминием:
            // у остальных фасадов витрины нет (FasadeBuilder держит SHOWCASE = null)
            if (source.SHOWCASE && isShowcase && !fasadeProp.ALUM) {
                fasadeProp.SHOWCASE = source.SHOWCASE;
                this.applyShowcase({ data: source.SHOWCASE, fasadeNdx: ndx, mesh: product });
            }

            // Фрезеровка источника — только если она есть в списке этого фасада (список
            // фильтруется по его размеру), иначе первая из списка: правило глобальной смены
            const millingList = this.modelState.createCurrentMillingData({
                fasadeId: fasadeProp.COLOR,
                productId: PRODUCT,
                fasadeNdx: ndx,
                fasadeSize: FASADE[ndx]?.userData?.trueSize,
            });

            const nextMilling = millingList.find(item => item.ID == source.MILLING) ?? millingList[0] ?? null;

            // Патина источника — если новая фрезеровка её допускает (PATINAOFF == 0), иначе
            // по умолчанию для фрезеровки. Полотно у фасадов общее, значит и список патин тот же.
            // Пишем до отрисовки: палитра и фрезеровка рисуют патину из конфига
            fasadeProp.PATINA = nextMilling?.PATINAOFF == 0 && source.PATINA
                ? source.PATINA
                : this.getDefaultFasadePatina(fasadeProp.COLOR, nextMilling?.PATINAOFF);

            if (source.PALETTE) {
                await this.changePaletteColor({ data: source.PALETTE, fasadeNdx: ndx, mesh: product });
            }

            // Положение интегрированной ручки у каждого фасада своё, но оно должно быть
            // допустимо для фрезеровки: прежнее оставляем, иначе первое допустимое
            fasadeProp.MILLING_TYPE = resolveHandleTypeForMilling(
                nextMilling,
                CONFIG, ndx, this.modelState._FASADE_TYPE,
                fasadeProp.MILLING_TYPE,
            );

            if (nextMilling) {
                if (isShowcase) {
                    // На витрине фрезеровка только в конфиге (для заказа и цены), без отрисовки
                    fasadeProp.MILLING = nextMilling.ID;
                } else {
                    const action = this.modelState.getCurrentMillingActionMap(fasadeProp.MILLING_TYPE, nextMilling.ID) ?? null;
                    await this.catchChangeMilling({ data: nextMilling.ID, fasadeNdx: ndx, action, mesh: product });
                }
            }

            // Стекло есть только у витрин и алюминиевых полотен; список — по полотну и продукту,
            // то есть общий с фасадом-источником
            if (source.GLASS && (isShowcase || fasadeProp.ALUM)) {
                await this.catchChangeGlassColor({ data: source.GLASS, fasadeNdx: ndx });
            }
        }

        // От цвета фасадов зависит видимость опций (SHOW_ON_FASADE), а вместе с ней и
        // обязательные опции. Пересчитываем до GlobalParamsSelect, чтобы корзина собралась
        // уже по новому набору — так же, как после глобальной смены полотна
        this.refreshFasadeBounds([product]);
        this.options.syncOptions(product);

        setTimeout(() => {
            this.events.emit('A:GlobalParamsSelect');
        }, 10)
    }

    //------------------
    /** @Цвет_палитры  */
    //------------------

    async catchChangePaletteColor({ data, fasadeNdx, mesh }: TDataWithNdx) {

        const meshData = mesh ?? this._currentMesh

        if (!meshData) return;

        const props = meshData.userData.PROPS
        const { FASADE, CONFIG } = props
        const { FASADE_PROPS } = CONFIG
        const fasade = FASADE[fasadeNdx]
        const fasadeProps = FASADE_PROPS[fasadeNdx]

        // console.log({ data, fasadeNdx }, 'PALLIT')

        this.buildPalette.createPaletteColor({ fasade, data, fasadeProps })
    }

    async changePaletteColor({ data, fasadeNdx, mesh }: TDataWithNdx) {

        const meshData = mesh ?? this._currentMesh

        if (!meshData) return;

        const props = meshData.userData.PROPS
        const { FASADE, CONFIG } = props
        const { FASADE_PROPS, FASADE_POSITIONS } = CONFIG
        const patina = FASADE_PROPS[fasadeNdx]?.PATINA

        const isShowcase = FASADE_POSITIONS[fasadeNdx]?.SHOWCASE === 1
        // console.log(data, 'data')

        await this.catchChangePaletteColor({ data, fasadeNdx, mesh: meshData } as TDataWithNdx)
        if (patina && !isShowcase) {

            await this.catchDrawPatina({ data: patina, fasadeNdx, mesh: meshData })
        }
        // console.log(FASADE_PROPS[fasadeNdx].PATINA, 'FASADE')
        this.events.emit("U:ChangePaletteColor")

    }

    changePaletteTotal({ data, type, fasade }: TDataWithType) {

        const currentType = this.searchElementsByType[type];
        const elementsList = this.scene.getObjectsByProperty('elementType', currentType);

        if (Array.isArray(elementsList) && elementsList.length > 0) {
            elementsList.forEach((el) => {

                const { FASADE, CONFIG } = el.userData.PROPS
                const { FASADE_PROPS } = CONFIG

                if (FASADE.length > 0) {
                    FASADE.forEach(async (_fasade, fasadeNdx) => {
                        // this._currentMesh = el;
                        await this.changePaletteColor({ data: data.ID, fasadeNdx, mesh: el });
                        // this._currentMesh = null

                        // FASADE_PROPS[fasadeNdx].PATINA = 475428
                    });
                }
            });
        }
    }

    //------------------
    /** @Алюминевая_поверхнорсть  */
    //------------------

    createAlumColor({ data, fasadeNdx }: TDataWithNdx) {
        if (!this._currentMesh) return;

        const props = this._currentMesh.userData.PROPS
        const { FASADE, CONFIG } = props
        const { FASADE_PROPS } = CONFIG
        const fasade = FASADE[fasadeNdx]

        this.buildAlum.createAlum({ fasade, data })
    }

    //------------------
    /** @Стекло_витринн  */
    //------------------

    async catchChangeGlassColor({ data, fasadeNdx }: TDataWithNdx) {
        if (!this._currentMesh) return;

        const props = this._currentMesh.userData.PROPS
        const { FASADE, CONFIG } = props
        const { FASADE_PROPS } = CONFIG
        const fasade = FASADE[fasadeNdx]

        this.buildShowcase.changeGlassColor({ fasade, glassId: data })

        FASADE_PROPS[fasadeNdx].GLASS = data
    }


    async changeGlassColor({ data, fasadeNdx }: TDataWithNdx) {

        if (!this._currentMesh) return;

        await this.catchChangeGlassColor({ data, fasadeNdx })
        this.events.emit("U:ChangeGlassColor")

    }

    //------------------
    /** @Фрезеровка  */
    //------------------

    async catchChangeMilling({ data, fasadeNdx, action, mesh }: TDataWithNdx) {

        const meshData = mesh ?? this._currentMesh
        const props = meshData.userData.PROPS
        const { FASADE, FASADE_DEFAULT, CONFIG } = props
        const { FASADE_PROPS } = CONFIG

        const fasade: THREE.Mesh = FASADE[fasadeNdx]
        const defaultGeometry = FASADE_DEFAULT[fasadeNdx]
        const patina = FASADE_PROPS[fasadeNdx]?.PATINA

        let millingData;

        if (action) {
            millingData = action
        } else {
            millingData = this.modelState.getCurrentMillingMap(data)
        }

        // trueSize всегда синхронен с FASADE_DEFAULT (оба из одного processFasadeCreation),
        // тогда как FASADE_POSITIONS может быть обновлён позже без обновления FASADE_DEFAULT
        const fasadePosition = {
            FASADE_WIDTH: fasade.userData.trueSize.FASADE_WIDTH,
            FASADE_HEIGHT: fasade.userData.trueSize.FASADE_HEIGHT,
            FASADE_DEPTH: fasade.userData.trueSize.FASADE_DEPTH
        };

        this.buildMilling.createMillingFasade(fasade, fasadePosition, millingData, defaultGeometry, patina)

        FASADE_PROPS[fasadeNdx].MILLING = data
        FASADE_PROPS[fasadeNdx].SHOW = fasade.userData.SHOW ?? fasade.visible

    }

    async changeMilling({ data, fasadeNdx, action }: TDataWithNdx) {
        const product = this._currentMesh;
        if (!product) return;

        await this.catchChangeMilling({ data, fasadeNdx, action, mesh: product })
        this.refreshFasadeBounds([product]);

        this.events.emit("U:ChangeMilling")
    }

    async deliteMilling(fasadeNdx: number) {
        if (!this._currentMesh) return;
        const product = this._currentMesh
        const { PROPS } = product.userData
        const { CONFIG, FASADE, PRODUCT, FASADE_DEFAULT } = PROPS
        const { FASADE_PROPS } = CONFIG
        const fasade = FASADE_PROPS[fasadeNdx]

        const firstMilling = this.modelState.createCurrentMillingData({
            fasadeId: fasade.COLOR,
            productId: PRODUCT,
            fasadeNdx,
            fasadeSize: FASADE[fasadeNdx]?.userData?.trueSize,
        })[0]

        if (!firstMilling) {
            return;
        }

        fasade.PATINA = this.getDefaultFasadePatina(fasade.COLOR, firstMilling.PATINAOFF)

        fasade.MILLING_TYPE = null
        await this.changeMilling({ data: firstMilling.ID, fasadeNdx })
    }

    private getDefaultFasadePatina(colorId: number | string, millingPatinaOff: number | string | null | undefined) {
        const materialPatina = (this.modelState._FASADE[colorId]?.PATINA ?? [])
            .filter(id => id != null && Object.prototype.hasOwnProperty.call(this.modelState._PATINA, id))

        return getDefaultPatinaForMilling(millingPatinaOff, materialPatina)
    }

    async changeMillingTotal({ data, type, fasade }: TDataWithType) {

        const currentType = this.searchElementsByType[type];
        const elementsList = this.scene.getObjectsByProperty('elementType', currentType);

        if (Array.isArray(elementsList) && elementsList.length > 0) {
            await Promise.all(
                elementsList.map(async (el) => {
                    const { FASADE, CONFIG } = el.userData.PROPS
                    const { PRODUCT_SHOWCASE, FASADE_PROPS } = CONFIG
                    if (PRODUCT_SHOWCASE) return

                    if (FASADE.length > 0) {
                        await Promise.all(
                            FASADE.map(async (_fasade, fasadeNdx) => {
                                const millingType = resolveHandleTypeForMilling(
                                    data, CONFIG, fasadeNdx, this.modelState._FASADE_TYPE,
                                )
                                FASADE_PROPS[fasadeNdx].MILLING_TYPE = millingType
                                const action = this.modelState.getCurrentMillingActionMap(millingType, data.ID) ?? null
                                FASADE_PROPS[fasadeNdx].PATINA = 475428

                                await this.catchChangeMilling({ data: data.ID, fasadeNdx, action, mesh: el });
                            })
                        );
                    }
                })
            );
            this.refreshFasadeBounds(elementsList);
        }
    }

    //------------------
    /** @Патина  */
    //------------------

    async catchDrawPatina({ data, fasadeNdx, mesh }: TDataWithNdx) {

        const meshData = mesh ?? this._currentMesh

        if (!meshData) return;

        const props = meshData.userData.PROPS

        const { FASADE, CONFIG } = props
        const { FASADE_PROPS } = CONFIG
        const fasade = FASADE[fasadeNdx]

        const fasadeGeometry = fasade.geometry
        const startMaterial = fasade.userData.millingMaterial

        const patinaResult = this.buildMilling.patinaBuilder.createPatinaColor({ geometry: fasadeGeometry, patinaId: data, startMaterial })
        if (patinaResult) {
            fasade.geometry = patinaResult.geometry
            fasade.material = patinaResult.material
            fasade.material.needsUpdate = true
        }

        // const helper = new VertexNormalsHelper(fasade, 100, 0xff00ff);
        // this.scene.add(helper);

        // console.log(material)

        FASADE_PROPS[fasadeNdx].PATINA = data
    }

    async drawPatina({ data, fasadeNdx, mesh }: TDataWithNdx) {

        const meshData = mesh ?? this._currentMesh

        if (!meshData) return;
        await this.catchDrawPatina({ data, fasadeNdx, mesh: meshData })
        this.events.emit("U:DrawPatina")

    }

    public delitePatina(fasadeNdx: number) {
        if (!this._currentMesh) return;
        const product = this._currentMesh
        const { PROPS } = product.userData
        const { CONFIG, FASADE, FASADE_DEFAULT } = PROPS
        const { FASADE_PROPS } = CONFIG
        const fasade = FASADE_PROPS[fasadeNdx]
        fasade.PATINA = null
        const color = fasade.PALETTE
        this.changePaletteColor({ data: color, fasadeNdx })

        // this.changeMilling({ data: fasade.MILLING, fasadeNdx })

    }

    //------------------
    /** @Витрина  */
    //------------------

    public changeShowcase({ data, fasadeNdx, action, mesh }: TDataWithNdx) {
        const meshData = mesh ?? this._currentMesh
        if (!meshData) return;
        this.applyShowcase({ data, fasadeNdx, action, mesh: meshData });
        this.refreshFasadeBounds([meshData]);
    }

    private applyShowcase({ data, fasadeNdx, action, mesh }: TDataWithNdx) {
        const props = mesh.userData.PROPS
        const { FASADE, FASADE_DEFAULT, CONFIG } = props
        const { FASADE_POSITIONS, FASADE_PROPS } = CONFIG

        const fasade: THREE.Mesh = FASADE[fasadeNdx]
        const defaultGeometry = FASADE_DEFAULT[fasadeNdx]
        const curFasadeData = FASADE_PROPS[fasadeNdx]
        const { ALUM } = curFasadeData

        const fasadePosition = {
            FASADE_WIDTH: eval(FASADE_POSITIONS[fasadeNdx].FASADE_WIDTH),
            FASADE_HEIGHT: eval(FASADE_POSITIONS[fasadeNdx].FASADE_HEIGHT),
            FASADE_DEPTH: eval(FASADE_POSITIONS[fasadeNdx].FASADE_DEPTH)
        };

        this.buildShowcase.createShowcase({
            fasade,
            fasadePosition,
            data,
            defaultGeometry,
            alum: ALUM,
            curFasadeData,
            action
        });

        this.buildProduct.edge_builder.updateFasadeEdges(fasade, 'showcase')
        FASADE_PROPS[fasadeNdx].SHOW = fasade.userData.SHOW ?? fasade.visible
        FASADE_PROPS[fasadeNdx].GLASS = FASADE_PROPS[fasadeNdx].GLASS ?? '76033'

    }

    public deliteShowcase(fasadeNdx: number) {
        if (!this._currentMesh) return;
        const product = this._currentMesh
        const { PROPS } = product.userData
        const { CONFIG, FASADE, FASADE_DEFAULT } = PROPS
        const { FASADE_PROPS } = CONFIG
        const fasade = FASADE_PROPS[fasadeNdx]

        fasade.SHOWCASE = 1013628
        this.changeShowcase({ data: 1013628, fasadeNdx })

    }

    //------------------
    /** @Переходящий_рисунок  */
    //------------------

    public сreateUniformGroup() {

        this.buildUniformTexture.crteateUniformGroup({})
        this.uniformState.setPreGroup(0)
        /** Очищаем helper для выделения объектов */
        this.root._customBoxHelper?.clearSelect()
    }

    public deliteUniformGroup(id: number) {

        this.buildUniformTexture.deliteUniformGroup(id)
    }

    //------------------
    /** @Стандартная_столешница  */
    //------------------

    public changeGlobalTopTable({ data, type }: TDataWithType) {
        const elementsList = this.scene.getObjectsByProperty('name', type) /** @Находим все элементы выбранного типа */

        if (Array.isArray(elementsList) && elementsList[0]) {
            elementsList.forEach(el => {
                const parent = this.getRootObject(el)
                this.buildProduct.tabletop_builder.updateTableTop(parent, data)
            })
        }
    }

    //------------------
    /** @Методы_работы_с_фасадом  */
    //------------------

    // Скрыть фасад
    public toggleFasade(value: number) {

        if (!this._currentMesh) return;

        const product = this._currentMesh

        const { FASADE, CONFIG } = product.userData.PROPS
        const { FASADE_PROPS } = CONFIG
        if (FASADE.length === 0) return

        FASADE.forEach((el, key) => {

            if (FASADE_PROPS[key].COLOR === 7397) return
            el.visible = !el.visible
            FASADE_PROPS[key].SHOW = el.visible

        })
        this.refreshFasadeBounds([product]);

    }

    // Удалить фасад

    public async catchDeliteFasade(fasadeNdx: number, el: THREE.Object3D) {

        // console.log('==== ❌ catchDeliteFasade ❌ ====')

        const drowMode = this.menuStore.getDrowModeValue
        const product = el ?? this._currentMesh

        const { PROPS } = product.userData
        const { CONFIG, FASADE, FASADE_DEFAULT } = PROPS
        const { FASADE_PROPS, UNIFORM_TEXTURE } = CONFIG

        if (UNIFORM_TEXTURE.group !== null) {
            this.buildUniformTexture.removeFromUniformGroup(product)
        }

        await this.resetFasade({ fasadeNdx, totalFasad: el, remove: true })
        if (drowMode) {

            const edgeMeshID = FASADE[fasadeNdx].userData.edgeID
            const edgeMesh = FASADE[fasadeNdx].parent.getObjectById(edgeMeshID)
            this.useEdgeBuilder.drawingMode(drowMode, FASADE[fasadeNdx])
            this.useEdgeBuilder.drawingMode(drowMode, edgeMesh)
        }

    }

    public async deliteFasade(fasadeNdx: number) {
        const product = this._currentMesh;
        if (!product) return;
        await this.catchDeliteFasade(fasadeNdx, product)
        this.refreshFasadeBounds([product]);
        this.events.emit("U:DeliteFasad")
    }

    public async processOptions(data) {

        if (!data) return
        const { NAME, ID } = data.option ?? {}
        if (!this._currentMesh) return;

        const product = this._currentMesh;
        const { FASADE, FASADE_DEFAULT, LEG, CONFIG, PRODUCT } = product.userData.PROPS;

        const affectsHinges = (id: number) => +id === NO_LOOPS_OPTION || +id === NO_HINGE_DRILLING_OPTION
        if (affectsHinges(ID) || data.disabledOptions?.some(opt => affectsHinges(opt.id))) {
            const hinges = product.getObjectByName(LoopBuilder.groupName)
            if (hinges?.parent && CONFIG.LOOPS) {
                const replacement = this.buildUMProduct.loop_builder.createLoop(
                    this._PRODUCTS[CONFIG.ID], product.userData.PROPS, hinges.position.y,
                )
                hinges.parent.add(replacement)
                hinges.removeFromParent()
                this.dispose.clearParent(hinges)
            }
        }

        if (NAME?.includes('Опоры')) {
            const { width, height, depth } = CONFIG.SIZE_BASE ?? this._PRODUCTS[PRODUCT];
            this.changeModelSize({ data: { width, height, depth }, type: 'resize' })
            return
        }
        this.buildProduct.fasade_builder.processOptions({ mesh: FASADE, defaultMesh: FASADE_DEFAULT, data });
        const { cutIds } = this.buildProduct.fasade_builder;
        if (cutIds.includes(ID) || data.disabledOptions?.some(option => cutIds.includes(option.id))) {
            this.refreshFasadeBounds([product]);
        }

    }

    private refreshFasadeBounds(products: THREE.Object3D[]) {
        let changed = false;
        for (const product of products) {
            if (!this.buildProduct.refreshCatalogFasadeBounds(product)) continue;
            this.syncBoundsToWorld(product);
            changed = true;
        }
        if (changed) this.root._roomManager?.createTotalObbBounds();
    }

    /**
     * Пересчитывает габариты объекта (userData.aabb и userData.obb) по его
     * текущей геометрии и положению. Нужен после каждой пересборки: родитель
     * держит ссылку на OBB ПЕРВОЙ сборки, а новый setBounds пишет его в
     * дочерний total — без переноса у родителя оставались старые полуразмеры.
     *
     * Центр OBB — именно центр габарита (origin + повёрнутое userData.obbCenter),
     * а не origin: иначе несимметричная сборка уходит в стену на величину
     * расхождения (см. OBBCollider.getCenterOffset).
     */
    private syncBoundsToWorld(object: THREE.Object3D) {
        object.updateMatrixWorld(true);
        object.userData.aabb = new THREE.Box3().setFromObject(object);

        const obb = object.userData.obb;
        if (!obb) return;

        obb.rotation.setFromMatrix4(getWorldRotationMatrix(object));
        obb.center.copy(object.position).add(getCenterOffset(object, object.rotation, 'obbCenter'));
    }

    /**
     * Полуразмер, подменённый на номинальный, парен не измеренному центру
     * сборки, а центру номинального габарита: это origin плюс поправка
     * карточки (bodyOffset, corr_x/corr_z), на которую сдвинут корпус. Пара
     * halfSize/obbCenter обязана быть из одного объёма, иначе OBB уезжает на
     * их расхождение (см. RoomManager.createTotalObbBounds).
     */
    private alignObbCenterAxes(
        object: THREE.Object3D,
        axes: Array<'x' | 'y' | 'z'>,
        bodyOffset?: THREE.Vector3,
    ) {
        const center = object.userData.obbCenter;

        if (!center) return;

        // Копия: на этот же вектор держит ссылку пересобранное тело
        const aligned = center.clone();

        axes.forEach(axis => { aligned[axis] = bodyOffset?.[axis] ?? 0 });

        object.userData.obbCenter = aligned;
    }

    //------------------
    /** @Универсальный_модуль  */
    //------------------

    public updateUMModel(data: object) {

        if (!this._currentMesh)
            return

        const { PROPS } = this._currentMesh!.userData
        const { CONFIG } = PROPS
        const { POSITION, UNIFORM_TEXTURE } = CONFIG

        // const position = this._currentMesh!.userData.PROPS.CONFIG.POSITION as THREE.Vector3

        /** Очищаем родительский объект */
        this.dispose.clearParent(this._currentMesh as THREE.Object3D)
        let size = { width: data.width, height: data.height, depth: data.depth }

        // Гардеробная система держит сетку под ОТДЕЛЬНЫМ ключом
        // CONFIG.WARDROBEGRID (не MODULEGRID) именно чтобы не попадать в
        // BuildUniversalModule — та понимает только box-UM-структуру
        // sections->cells->cellsRows->extras (см. WardrobeSystem.ts).
        // Раньше buildUMProduct звался здесь БЕЗУСЛОВНО на любой "A:UM-update"
        // (его шлёт UMconstructor.vue::saveUMData при каждом сохранении 2D —
        // и box-UM, и гардеробной), так что сохранение гардеробной сетки не
        // доходило до ветки isWardrobeSystemTemp в BuildProduct — её задевало
        // только первичное создание товара через drag&drop.
        const isWardrobe = getUMGridFromConfig(CONFIG).key === WARDROBE_GRID_CONFIG_KEY;

        /** Пересоздаём по новым параметрам */
        let body = isWardrobe
            ? this.buildProduct.createProductBody(this._currentMesh as THREE.Object3D, size, false, false, false)
            : this.buildUMProduct.createProductBody(this._currentMesh as THREE.Object3D, size, data);

        /** Добавляем к родителю */
        this._currentMesh?.add(body as THREE.Object3D);
        this._currentMesh?.position.set(POSITION.x, POSITION.y, POSITION.z)
        this._currentMesh?.updateMatrixWorld(true);

        const aabb = new THREE.Box3().setFromObject(this._currentMesh);
        size = new THREE.Vector3()
        aabb.getSize(size);

        /** Для корректного примагничивания к стенам */
        // trueSizes — ЛОКАЛЬНЫЕ полуразмеры модуля, и берутся они у setBounds:
        // тот меряет sourceForBounds, объект без трансформаций, то есть по осям
        // САМОГО модуля. Box3.setFromObject(_currentMesh) для этого не годится
        // — он даёт габарит по МИРОВЫМ осям, и у модуля, развёрнутого к боковой
        // стене (поворот 90°), WIDTH и DEPTH меняются местами: коллайдер
        // отодвигал его от стены на половину ШИРИНЫ (модуль уезжал к центру
        // комнаты) и пускал боковину за угол в соседнюю стену.
        //
        // Заодно уходит прежний расчёт через size.depth/size.width: таких полей
        // у THREE.Vector3 нет (они есть только у Vector2), DEPTH и WIDTH шли
        // NaN. У гардеробной системы PROPS.BODY пуст, поэтому фолбэк
        // BODY_DEPTH ?? DEPTH в OBBCollider отдавал тот же NaN — оба сравнения
        // с ним ложны, выталкивание из стен молча отключалось целиком.
        this._currentMesh.userData.trueSizes = body.userData.trueSizes ?? {
            DEPTH: size.z * 0.5, HEIGHT: size.y * 0.5, WIDTH: size.x * 0.5
        }

        // Смещения центров габарита пересобранного тела: ими коллайдер меряет
        // расстояние до стены (см. BuildProduct.setBounds/createProductBody)
        this._currentMesh.userData.obbCenter = body.userData.obbCenter ?? new THREE.Vector3()
        this._currentMesh.userData.clampCenter = body.userData.clampCenter ?? new THREE.Vector3()
        /** Пересоздаём UNIFORM_TEXTURE*/
        if (UNIFORM_TEXTURE.group !== null) {

            const uniformGroupCash = { ...UNIFORM_TEXTURE }

            const currentUniformGroup = this.buildUniformTexture._uniformGroups.find(group => {
                return group.id === uniformGroupCash.group
            })

            if (currentUniformGroup?.parts.flat().length < 2) {
                this.buildUniformTexture.removeFromUniformGroup(this._currentMesh)
                this.buildUniformTexture.loadUniformGroup([{
                    objects: [this._currentMesh],
                    id: uniformGroupCash.group,
                    fasadId: uniformGroupCash.backupFasadId
                }])
            }
            else {
                this.buildUniformTexture.removeFromUniformGroup(this._currentMesh)
                this.buildUniformTexture.addToUniformGroup(this._currentMesh, uniformGroupCash.group)
                /** Скрываем helper переходящего рисунка */
            }

            this.root._customBoxHelper.hideGroupBox(this.buildUniformTexture._groupsBoxHelper)


        }

        //Применение позиционирования после изменений

        // Свежий OBB нужен ДО расчёта позиции: по нему коллайдер выталкивает из
        // стен объекты на полу. Родитель держал OBB ПЕРВОЙ сборки (ссылка из
        // createPerentGroup), а setBounds после пересборки пишет новый в
        // дочерний total — до родителя он не доходил, глубина оставалась старой.
        const rebuiltObb = body.userData.obb?.clone();
        if (rebuiltObb) {
            // У гардеробной системы полуразмеры только измеренные: её сборка
            // занимает не всю номинальную глубину, и номинальные значения
            // разъехались бы с trueSizes, по которым идёт выталкивание из стен.
            if (!isWardrobe) {
                // rebuiltObb.halfSize.x = data.width * 0.5;
                // rebuiltObb.halfSize.y = data.height * 0.5;
                // this.alignObbCenterAxes(this._currentMesh, ['x', 'y'], body.userData.bodyOffset);

                rebuiltObb.halfSize.x = data.width * 0.5;

                this.alignObbCenterAxes(
                    this._currentMesh,
                    ['x'],
                    body.userData.bodyOffset
                );
            }
            this._currentMesh.userData.obb = rebuiltObb;
        }
        this.syncBoundsToWorld(this._currentMesh);

        const adjustedPosition = this.root._roomManager!.adjustPositionWithRaycasting({
            object: this._currentMesh,
            targetPosition: this._currentMesh.userData.targetPosition,
            wall: this._currentMesh.userData.currentWall
        });

        this._currentMesh.position.copy(adjustedPosition.position);
        this._currentMesh.rotation.copy(adjustedPosition.rotation);

        /** @Корректная_коллизия — габариты родителя по факту новой геометрии */
        this.syncBoundsToWorld(this._currentMesh);

        this.root._customBoxHelper!.updateBoxHelper();

    }

    //------------------
    /** @Изменение_размеров_модели  */
    //------------------

    public async changeModelSize({ data, mesh, type, fillingId, nstShalfs }: TResizeModel) {
        const currentMesh = mesh ?? this._currentMesh;
        if (!currentMesh) return;

        if (currentMesh.name === 'MODEL') {
            await this.buildProduct.models_builder.refillModelFromSource(
                currentMesh,
                { width: data.width, height: data.height, depth: data.depth },
                type
            );
            this.root._customBoxHelper!.updateBoxHelper();
            return;
        }

        const { PROPS } = currentMesh.userData;
        const { CONFIG, PRODUCT } = PROPS;
        const { POSITION, UNIFORM_TEXTURE, SIZE_OFFSET } = CONFIG as THREETypes.TConfig;
        const fasadeSize = type === 'resize';

        if (!type) CONFIG.SIZE_BASE = { width: data.width, height: data.height, depth: data.depth }

        if (fillingId !== undefined) {
            const product = this._PRODUCTS[PRODUCT];
            CONFIG.FILLING = fillingId;
            CONFIG.OPTIONS = this.buildProduct.filters.filterOption(product.OPTION);
            this.buildProduct.filters.filterFasadePosition(CONFIG, product);
        }

        this.dispose.clearParent(currentMesh as THREE.Object3D);

        // Пересоздаём по новым параметрам
        // Пересоздаём по новым параметрам
        let body = this.buildProduct.createProductBody(currentMesh as THREE.Object3D, data, fasadeSize, false, nstShalfs);

        if (this.buildProduct.filters.revalidateOptions(PROPS)) {
            this.dispose.clearParent(currentMesh as THREE.Object3D);
            body = this.buildProduct.createProductBody(currentMesh as THREE.Object3D, data, fasadeSize, false, nstShalfs);
        }

        currentMesh.add(body as THREE.Object3D);
        currentMesh.position.set(POSITION.x, POSITION.y, POSITION.z);
        currentMesh.updateMatrixWorld(true);

        // CONFIG.SIZE читаем здесь, а не из снятой выше копии: его пересобрал
        // createProductBody, и по копии габарит отставал на один шаг
        const halfWidth = fasadeSize ? CONFIG.SIZE.width * 0.5 : (data.width + SIZE_OFFSET.width) * 0.5;
        const halfDepth = fasadeSize ? CONFIG.SIZE.depth * 0.5 : data.depth * 0.5;

        currentMesh.userData.trueSizes = {
            DEPTH: halfDepth,
            HEIGHT: body.userData.trueSizes.HEIGHT,
            WIDTH: halfWidth,
        };

        // Пересоздаём UNIFORM_TEXTURE
        if (UNIFORM_TEXTURE.group !== null) {
            const uniformGroupCash = { ...UNIFORM_TEXTURE };
            const currentUniformGroup = this.buildUniformTexture._uniformGroups.find(
                g => g.id === uniformGroupCash.group
            );

            this.buildUniformTexture.removeFromUniformGroup(currentMesh);

            if (currentUniformGroup?.parts.flat().length < 2) {
                this.buildUniformTexture.loadUniformGroup([{
                    objects: [currentMesh],
                    id: uniformGroupCash.group,
                    fasadId: uniformGroupCash.backupFasadId,
                }]);
            } else {
                this.buildUniformTexture.addToUniformGroup(currentMesh, uniformGroupCash.group);
            }

            this.root._customBoxHelper.hideGroupBox(this.buildUniformTexture._groupsBoxHelper);
        }

        // Смещения центров габарита пересобранного тела — см.
        // BuildProduct.setBounds/createProductBody.
        // clampCenter парный к тому объёму, по которому коллайдер выталкивает
        // из стен. Если у товара есть BODY, это его размеры и его же центр.
        // Если BODY нет, в ход идут trueSizes — а они здесь НОМИНАЛЬНЫЕ
        // (halfWidth/halfDepth из data), и номинальный габарит центрирован на
        // origin, поэтому смещение нулевое. Измеренный центр сборки тут не
        // подходит: он сдвинул бы модуль от стены на величину смещения.
        currentMesh.userData.obbCenter = body.userData.obbCenter ?? new THREE.Vector3();
        currentMesh.userData.clampCenter = PROPS.BODY instanceof THREE.Object3D
            ? (body.userData.clampCenter ?? new THREE.Vector3())
            : new THREE.Vector3();

        // Коллайдер выталкивает из стен по OBB, поэтому новые габариты нужны ему
        // ДО расчёта позиции. Родитель до этого держал OBB ПЕРВОЙ сборки (ссылка
        // из createPerentGroup): полуразмеры по Y оставались от исходной высоты.
        const rebuiltObb = body.userData.obb?.clone();
        if (rebuiltObb) {
            // По X/Z полуразмеры и центр берутся из замера вместе с фасадами.
            if (PROPS.FASADE.length === 0 || this.EXTRAS_Y_SIZE.has(PRODUCT)) {
                rebuiltObb.halfSize.y = data.height * 0.5;
                this.alignObbCenterAxes(currentMesh, ['y'], body.userData.bodyOffset);
            }

            currentMesh.userData.obb = rebuiltObb;
        }
        this.syncBoundsToWorld(currentMesh);

        const adjusted = this.root._roomManager!.adjustPositionWithRaycasting({
            object: currentMesh,
            targetPosition: currentMesh.userData.targetPosition,
            wall: currentMesh.userData.currentWall,
        });

        currentMesh.position.copy(adjusted.position);
        currentMesh.rotation.copy(adjusted.rotation);

        /** @Корректная_коллизия — габариты родителя по факту новой геометрии */
        this.syncBoundsToWorld(currentMesh);

        this.root._customBoxHelper!.updateBoxHelper();

        if (type !== 'raspil') {
            this.events.emit('U:Model-resize');
        }
    }

    //------------------
    /** @Изменение_позиционирования_модели  */
    //------------------

    public async changeRootModel({ data, mesh }) {
        if (!this._currentMesh) return

        const currentMesh = mesh ? mesh : this._currentMesh
        const { PROPS } = currentMesh.userData
        const { CONFIG } = PROPS
        const { POSITION, UNIFORM_TEXTURE, OPTIONS, FASADE_PROPS } = CONFIG
        const product = this._PRODUCTS[PROPS.PRODUCT]
        const { width, height, depth } = CONFIG.SIZE_BASE ?? product;
        const clone = FASADE_PROPS.map(el => el)


        CONFIG.MODELID = data
        this.buildProduct.filters.filterFasadePosition(CONFIG, product)
        this.buildProduct.filters.filterFasadeSizer(product.FASADE_SIZES, product)

        CONFIG.FASADE_PROPS = clone

        this.changeModelSize({ data: { width, height, depth }, type: 'resize' })

    }

    //------------------
    /** @Изменение_компановки_модели  */
    //------------------

    public async changeFillingModel({ data, mesh }) {
        if (!this._currentMesh) return

        const currentMesh = mesh ? mesh : this._currentMesh
        const { PROPS } = currentMesh.userData
        const { CONFIG } = PROPS
        const { POSITION, UNIFORM_TEXTURE, OPTIONS, FASADE_PROPS } = CONFIG
        const product = this._PRODUCTS[PROPS.PRODUCT]
        const { width, height, depth } = CONFIG.SIZE_BASE ?? product;

        // CONFIG.FASADE_PROPS = []
        CONFIG.FILLING = data
        CONFIG.OPTIONS = this.buildProduct.filters.filterOption(product.OPTION)
        this.buildProduct.filters.filterFasadePosition(CONFIG, product)
        // this.buildProduct.filters.filterFasadeSizer(product.FASADE_SIZES, product)

        this.changeModelSize({ data: { width, height, depth }, type: 'resize' })

    }

    //------------------
    /** @Изменение_количества_полок  */
    //------------------

    public async recountShelfs({ data, mesh }) {

        const currentMesh = mesh ? mesh : this._currentMesh
        if (!currentMesh) return

        const { PROPS } = currentMesh.userData
        const { CONFIG } = PROPS
        const { POSITION, UNIFORM_TEXTURE, OPTIONS, FASADE_PROPS, SHELFQUANT } = CONFIG
        const { width, height, depth } = CONFIG.SIZE;
        SHELFQUANT.current = data

        this.changeModelSize({ data: { width, height, depth }, nstShalfs: true })

    }

    //------------------
    /** @Изменение_размера  */
    //------------------

    public async resizeJoinDepth({ data, mesh }) {

        const currentMesh = mesh ? mesh : this._currentMesh
        if (!currentMesh) return

        const { PROPS } = currentMesh.userData
        const { CONFIG } = PROPS
        const { POSITION, UNIFORM_TEXTURE, OPTIONS, FASADE_PROPS, SHELFQUANT } = CONFIG
        const { width, height, depth } = CONFIG.SIZE;

        CONFIG.SIZEEDITJOINDEPTH = data
        this.changeModelSize({ data: { width, height, depth }, type: "resize" })
    }

    //------------------
    /** @Вращение  */
    //------------------

    public async changeRotation(actionId: number) {

        const currentMesh = this._currentMesh
        if (!currentMesh) return

        const curAction = this.rotateActions[actionId]
        if (actionId === 4) {
            currentMesh.rotation.y += curAction
            this.root._customBoxHelper?.updateBoxHelper()
            return
        }
        currentMesh.rotation.y = curAction

        this.root._customBoxHelper?.updateBoxHelper()

    }

    //------------------
    /** @Ручки  */
    //------------------

    public async createHandle({ data, fasadeNdx }: TDataCreateHandle) {
        if (!this._currentMesh) return;
        const product = this._currentMesh;

        const { CONFIG, FASADE, FASADE_DEFAULT } = product.userData.PROPS;
        const { FASADE_PROPS, UNIFORM_TEXTURE } = CONFIG;
        const curFasadData = FASADE_PROPS[fasadeNdx]
        const curFasadeMesh = FASADE[fasadeNdx]

        await this.handlesBuilder.createHandle(data, curFasadeMesh, curFasadData)
        // curFasadData.HANDLES.id = data.id

    }

    public async addHandle({ data, fasadeNdx }: TDataCreateHandle) {
        if (!this._currentMesh)
            return;

        if (typeof fasadeNdx === 'number') {
            await this.createHandle({ data, fasadeNdx })
            this.events.emit('U:AddHandle')
        }

    }

    public async removeHandle({ data, fasadeNdx }: TDataWithNdx) {

        if (!this._currentMesh || !data) return;
        const product = this._currentMesh;
        const { FASADE, CONFIG } = product.userData.PROPS;
        const { FASADE_PROPS } = CONFIG;
        const curFasadeMesh = FASADE[fasadeNdx]
        const curFasad = FASADE_PROPS[fasadeNdx]

        await this.handlesBuilder.deleteHandle(curFasadeMesh)
        curFasad.HANDLES.id = data.ID
    }

    public async deleteHandle({ data, fasadeNdx }: TDataWithNdx) {
        if (!this._currentMesh || !data) return;
        await this.removeHandle({ data, fasadeNdx });
        this.events.emit('U:RemoveHandle')

    }

    public async changeHandlePos({ data, fasadeNdx }: TDataWithNdx) {
        if (!this._currentMesh) return;
        const product = this._currentMesh;
        const { FASADE, CONFIG } = product.userData.PROPS;
        const { FASADE_PROPS } = CONFIG;

        const curFasadData = FASADE_PROPS[fasadeNdx]
        const curFasadeMesh = FASADE[fasadeNdx]
        const handle = curFasadeMesh.getObjectByProperty('name', 'HANDLE')

        await this.handlesBuilder.getHandlesPosition(data, handle, curFasadeMesh);
        curFasadData.HANDLES.position = data
    }

    public async changeTotalHandles(data) {

        const topElements: THREE.Object3D[] = this.scene.getObjectsByProperty('elementType', "element_up");
        const bottomElements: THREE.Object3D[] = this.scene.getObjectsByProperty('elementType', "element_down");
        const totalElements: THREE.Object3D[] = [...topElements, ...bottomElements]


        await this.buildProduct.handles_builder.changeTotalHandles(totalElements, data);
        setTimeout(() => {
            this.events.emit('A:GlobalParamsSelect');
        }, 10)
    }

    //------------------
    /** @Плинтусы  */
    //------------------

    async changePlinth() {
        const elType = 'element_down'
        const elementsList = this.scene.getObjectsByProperty('elementType', elType) /** @Находим все элементы выбранного типа */
        elementsList.forEach((el: THREE.Object3D) => {
            this.plinthBuilder.updatePlinth(el)
        })
    }


    addVueEvents() {

        this.onChangeModuleTexture = (data) => {
            this.changeModuleTexture(data);
        }

        this.onChangeTotalModuleTexture = ({ data, type }) => {
            this.changeTotalModuleTexture({ data, type })
        }

        this.onChangeFasade = ({ data, fasadeNdx }) => {
            this.changeFasade({ data, fasadeNdx });
        }

        this.onChangeTotalFasadsTexture = ({ data, palitte, milling, type }) => {
            this.changeTotalFasadsTexture({ data, palitte, milling, type })
        }

        this.onApplyFasadeToProduct = ({ fasadeNdx, targets }) => {
            this.applyFasadeToProduct({ fasadeNdx, targets })
        }

        this.onChangeGlobalTopTable = ({ data, type }) => {
            this.changeGlobalTopTable({ data, type })
        }

        this.onChangePaletteColor = ({ data, fasadeNdx }) => {
            this.changePaletteColor({ data, fasadeNdx });
        }

        this.onChangePaletteTotal = ({ data, type }) => {
            this.changePaletteTotal({ data, type })
        }

        this.onChangeGlassColor = ({ data, fasadeNdx }) => {
            this.changeGlassColor({ data, fasadeNdx });
        }

        this.onChangeMilling = ({ data, fasadeNdx, action }) => {
            this.changeMilling({ data, fasadeNdx, action });
        }

        this.onDeliteMilling = (fasadeNdx) => {
            this.deliteMilling(fasadeNdx);
        }

        this.onChangeMillingTotal = ({ data, type }) => {
            this.changeMillingTotal({ data, type })
        }

        this.onChangeShowcase = ({ data, fasadeNdx, action }) => {
            this.changeShowcase({ data, fasadeNdx, action });
        }

        this.onDeliteShowcase = (fasadeNdx) => {
            this.deliteShowcase(fasadeNdx)
        }

        this.onDrawPatina = (data) => {
            this.drawPatina(data);
        }

        this.onDelitePatina = (fasadeNdx) => {
            this.delitePatina(fasadeNdx);
        }

        this.onCreateUniformGroup = () => {
            this.сreateUniformGroup();
        }

        this.onDeliteUniformGroup = (id) => {
            this.deliteUniformGroup(id);
        }

        this.onChangeModelSize = (data) => {
            this.changeModelSize(data)
        }

        this.onToggleFasade = (value) => {
            this.toggleFasade(value);
        }

        this.onDeliteFasade = (fasad_ndx) => {
            this.deliteFasade(fasad_ndx)
        }

        this.onUpdateUMModel = (data) => {
            this.updateUMModel(data)
        }

        this.onAddHandle = (data) => {
            this.addHandle(data)
        }

        this.onDeleteHandle = (fasad_ndx) => {
            this.deleteHandle(fasad_ndx)
        }

        this.onChangeHandlePos = (data) => {
            this.changeHandlePos(data)
        }

        this.onChangePlinth = () => {
            this.changePlinth()
        }

        this.onCgangeRotation = (data) => {
            this.changeRotation(data)
        }

        this.onChangeRootModel = ({ data, mesh }) => {
            this.changeRootModel({ data, mesh })
        }

        this.onChangeFillingModel = ({ data, mesh }) => {
            this.changeFillingModel({ data, mesh })
        }

        this.onRecountShelfs = ({ data, mesh }) => {
            this.recountShelfs({ data, mesh })
        }

        this.onResizeJoinDepth = ({ data, mesh }) => {
            this.resizeJoinDepth({ data, mesh })
        }

        this.onProcessOptions = (data) => {
            this.processOptions(data)
        }

        this.onChangeTotalHandles = (data) => {
            this.changeTotalHandles(data)
        }

        this.onChangeDrawer = (data) => {
            this.changeDrawer(data)
        }

        this.events.on('A:ChangeModuleTexture', this.onChangeModuleTexture);
        this.events.on('A:ChangeModuleTotalTexture', this.onChangeTotalModuleTexture);

        this.events.on('A:ChangeDrawer', this.onChangeDrawer);

        this.events.on('A:ChangeFasade', this.onChangeFasade);

        this.events.on('A:ChangeFasadsTopTexture', this.onChangeTotalFasadsTexture)
        this.events.on('A:ChangeFasadsBottomTexture', this.onChangeTotalFasadsTexture)
        this.events.on('A:ApplyFasadeToProduct', this.onApplyFasadeToProduct)

        this.events.on("A:ChangeTableTop", this.onChangeGlobalTopTable)

        this.events.on('A:ChangePaletteColor', this.onChangePaletteColor);
        this.events.on('A:ChangePaletteTotal', this.onChangePaletteTotal)

        this.events.on('A:ChangeGlassColor', this.onChangeGlassColor);

        this.events.on('A:ChangeMilling', this.onChangeMilling);
        this.events.on('A:DeliteMilling', this.onDeliteMilling);
        this.events.on('A:ChangeMillingTotal', this.onChangeMillingTotal)

        this.events.on('A:ChangeShowcase', this.onChangeShowcase);
        this.events.on("A:DeliteShowcase", this.onDeliteShowcase)

        this.events.on('A:DrawPatina', this.onDrawPatina);
        this.events.on('A:DelitePatina', this.onDelitePatina);

        this.events.on('A:Create-Uniform-Group', this.onCreateUniformGroup);
        this.events.on('A:Delite-Uniform-Group', this.onDeliteUniformGroup);

        this.events.on('A:Model-resize', this.onChangeModelSize)
        this.events.on('A:Toggle-Fasad', this.onToggleFasade)

        this.events.on('A:Delite-Fasad', this.onDeliteFasade)

        this.events.on('A:UM-update', this.onUpdateUMModel)

        this.events.on('A:AddHandle', this.onAddHandle)
        this.events.on('A:DeleteHandle', this.onDeleteHandle)
        this.events.on('A:ChangeHandlePose', this.onChangeHandlePos)
        this.events.on('A:ChangePlinthColor', this.onChangePlinth)

        this.events.on('A:RotateModel', this.onCgangeRotation);

        this.events.on('A:ChangeRootModel', this.onChangeRootModel);
        this.events.on('A:ChangeFilling', this.onChangeFillingModel);

        this.events.on('A:RecountShelfs', this.onRecountShelfs);

        this.events.on('A:ResizeJoinDepth', this.onResizeJoinDepth);
        this.events.on('A:SelectModelOption', this.onProcessOptions);
        this.events.on('A:ChangeHandlesTotal', this.onChangeTotalHandles)



    }

    removeVueEvents() {
        this.events.off('A:ChangeModuleTexture', this.onChangeModuleTexture);
        this.events.off('A:ChangeModuleTotalTexture', this.onChangeModuleTexture);

        this.events.off('A:ChangeFasade', this.onChangeFasade);
        this.events.off('A:ChangePaletteColor', this.onChangePaletteColor);
        this.events.off('A:ChangeGlassColor', this.onChangeGlassColor);
        this.events.off('A:ApplyFasadeToProduct', this.onApplyFasadeToProduct);

        this.events.off("A:ChangeTableTop", this.onChangeGlobalTopTable)

        this.events.off('A:ChangeMilling', this.onChangeMilling);
        this.events.off('A:DeliteMilling', this.onDeliteMilling);

        this.events.off('A:ChangeShowcase', this.onChangeShowcase);

        this.events.off('A:DrawPatina', this.onDrawPatina);
        this.events.off('A:DelitePatina', this.onDelitePatina);

        this.events.off('A:Create-Uniform-Group', this.onCreateUniformGroup);
        this.events.off('A:Delite-Uniform-Group', this.onDeliteUniformGroup);

        this.events.off('A:Model-resize', this.onChangeModelSize)
        this.events.off('A:UM-update', this.onUpdateUMModel)
        this.events.off('A:Toggle-Fasad', this.onToggleFasade)
        this.events.off('A:Delite-Fasad', this.onDeliteFasade)

        this.events.off('A:AddHandle', this.onAddHandle)
        this.events.off('A:DeleteHandle', this.onDeleteHandle)

        // this.alumTextures = null
        this.millings = null
    }

}

