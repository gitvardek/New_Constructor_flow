
// @ts-nocheck

import * as THREE from 'three'
import type { Material } from 'three';
import * as THREEInterfases from "@/types/interfases"
import * as THREETypes from "@/types/types"

import { OBB } from 'three/examples/jsm/math/OBB.js';

import { useAppData } from "@/store/appliction/useAppData"
import { useSceneState } from "@/store/appliction/useSceneState"
import { useModelState } from '@/store/appliction/useModelState';
import { useMenuStore } from '@/store/appStore/useMenuStore.ts';
import { useRoomOptions } from "@/components/left-menu/option/roomOptions/useRoomOptons";

import { Resources } from '../Utils/Resources'
import { Ruler } from '../Utils/Ruler'

import { Filters } from './Utils/Filters'
import { syncTabletopServices } from '@/ConstructorTabletop/tabletopServices'

import { JsonBuilder } from './JsonProductBuilder'
import { ModelsBuilder } from './ModelsBuilder/ModelsBuilder.ts'
import { MillingBuilder } from './MillingBuilder';
import { ShowcaseBuilder } from './Showcase/ShowcaseBuilder.ts';
import { isDrawersEnabled, syncDrawers } from "@/components/right-menu/customiser-pages/DrawerRightPage/domain/drawers";

import { FasadeBuilder } from './FasadeBuilder';
import { TableTopBuilder } from './TableTopBuilder/TableTopBuilder.ts';
import { PaletteBuilder } from './PaletteBuilder';
import { AlumBuilder } from './AlumBuilder.ts';
import { UniformTextureBuilder } from './UniformTextureBuilder.ts';
import { BuildersHelper } from "./BuildersHelper"
import { EdgeBuilder } from './EdgeBuilder/EdgeBuilder.ts';
import { HandlesBuilder } from './Handles/Handles.ts';
import { PlinthBuilder } from './PlinthBuilder/PlinthBuilder.ts';
import { LegBuilder } from './LegBuilder/LegBuilder.ts';
import { DrowerBuilder } from './Drowers/DrowerBuilder.ts';
import { ShelfBuilder } from './Shelf/ShelfBuilder.ts';
import { MirrorBuilder } from './MirrorBuilder/MirrorBuilder.ts';
import { TsargaBuilder } from './TsargaBuilder/TsargaBuilder.ts';
import { UM_SAMPLE } from '../F-umModulesData.ts';
import { UM_PARAMS, WITHOUT_START_FASADE } from "@/components/UMconstructor/utils/Const";
import {
    filterKnownMaterials,
    hasMaterial,
    isEmptyMaterialId,
    TMaterialDictName,
    TMaterialId,
    TResolveParams,
} from './Utils/MaterialResolver'
//Временно
import { getUMGridFromConfig, isWardrobeSystemProduct, migrateWardrobeGrid, getWardrobeProfilesSpan } from '@/components/UMconstructor/wardrobe/WardrobeSystem.ts';
import { WardrobeGridParser } from './Wardrobe/WardrobeGridParser.ts';
import { WardrobeFillingMeshBuilder } from './Wardrobe/WardrobeFillingMeshBuilder.ts';
import { createWardrobeGrid } from '@/components/UMconstructor/wardrobe/createWardrobeGrid.ts';

export class BuildProduct extends BuildersHelper {

    root: THREETypes.TApplication;
    resources: Resources;

    project = useSceneState().getCurrentProjectParams;
    menuStore: ReturnType<typeof useMenuStore> = useMenuStore();
    roomOptions: ReturnType<typeof useRoomOptions> = useRoomOptions();
    modelState: ReturnType<typeof useModelState> = useModelState();
    um_sample: ReturnType<typeof UM_SAMPLE> = UM_SAMPLE();

    ruler: THREETypes.TRuler
    filters: Filters;
    json_builder: JsonBuilder;
    models_builder: ModelsBuilder;
    milling_builder: MillingBuilder;
    showcase_builder: ShowcaseBuilder;
    handles_builder: HandlesBuilder
    fasade_builder: FasadeBuilder;
    palette_bulider: PaletteBuilder
    tabletop_builder: TableTopBuilder
    alum_builder: AlumBuilder
    edge_builder: EdgeBuilder
    plinth_builder: PlinthBuilder
    leg_builder: LegBuilder
    drower_builder: DrowerBuilder
    shelf_builder: ShelfBuilder
    mirror_builder: MirrorBuilder
    uniform_texture_builder: UniformTextureBuilder
    useEdgeBuilder: THREETypes.TUseEdgeBuilder
    tsarga_builder: TsargaBuilder
    // Гардеробная система (WARDROBE) — Вариант B: пайплайн, параллельный
    // BuildUniversalModule (см. SESSION_CONTEXT.md). Инъекция this — как у
    // остальных *_builder здесь.
    wardrobe_grid_parser: WardrobeGridParser
    wardrobe_filling_mesh_builder: WardrobeFillingMeshBuilder
    private readonly _UM_LIST: number[] = [3954672, 1942652, 5168676, 6469966, 15342627];
    private readonly copy: boolean = false
    private readonly catalogBoundsParts = new WeakMap<THREE.Object3D, {
        total: THREE.Object3D;
        parts: (THREE.Object3D | null)[];
        fasade: THREE.Object3D;
    }>();


    constructor(root: THREETypes.TApplication) {
        super(root)

        this.root = root
        this.ruler = root.ruler!
        this.resources = root._resources!
        this.useEdgeBuilder = root.useEdgeBuilder
        this.disabledProducts = {};

        this.filters = new Filters(root);
        this.json_builder = new JsonBuilder(this);
        this.edge_builder = new EdgeBuilder(this);
        this.models_builder = new ModelsBuilder(this);
        this.milling_builder = new MillingBuilder(root);
        this.showcase_builder = new ShowcaseBuilder(root);
        this.palette_bulider = new PaletteBuilder(this);
        this.alum_builder = new AlumBuilder(this);
        this.uniform_texture_builder = new UniformTextureBuilder(root, this);
        this.handles_builder = new HandlesBuilder(this)
        this.fasade_builder = new FasadeBuilder(this);
        this.tabletop_builder = new TableTopBuilder(this);
        this.drower_builder = new DrowerBuilder(this)
        this.plinth_builder = new PlinthBuilder(this)
        this.leg_builder = new LegBuilder(this)
        this.shelf_builder = new ShelfBuilder(this)
        this.mirror_builder = new MirrorBuilder(this)
        this.tsarga_builder = new TsargaBuilder(this)
        this.wardrobe_grid_parser = new WardrobeGridParser()
        this.wardrobe_filling_mesh_builder = new WardrobeFillingMeshBuilder(this)
    }

    get _currentProduct() {
        return this
    }

    set _copy(value) {
        this.copy = value
    }

    //========================================================================================================

    getModel(
        product_data: THREETypes.TObject,
        loaded_props?: THREETypes.TTotalProps,
        loaded_size?: THREETypes.TObject
    ): Promise<THREE.Object3D> {
        return new Promise(async (resolve, reject) => {
            try {
                const type = this._MODELS[product_data.models[0]];

                if (type.DAE) {
                    const props = this.createStartProps(product_data, loaded_props);
                    let useContentSizeForDae = false;
                    // Размер из схемы (2D → content.size); иначе ModelsBuilder для DAE не применяет loaded_size
                    if (
                        loaded_size
                        && typeof loaded_size === 'object'
                        && (Number(loaded_size.width) > 0
                            || Number(loaded_size.height) > 0
                            || Number(loaded_size.depth) > 0)
                    ) {
                        props.CONFIG.SIZE = {
                            width: Number(loaded_size.width),
                            height: Number(loaded_size.height),
                            depth: Number(loaded_size.depth),
                        };
                    }
                    return this.models_builder.create({
                        props,
                        forceContentSizeScale: useContentSizeForDae,
                    })
                        .then(model => this.finalizeModel(model, resolve, type))
                        .catch(err => reject(err));
                }

                const um_params = await this.um_sample.example(product_data.ID)
                    .then(data => data ? JSON.parse(JSON.stringify(data)) : null)
                    .catch(() => null);

                if (loaded_props) {
                    this.restoreLoadedOptions(loaded_props, um_params?.CONFIG.OPTIONS)
                }

                if (!loaded_props && um_params) {
                    this.resetStartFasades(um_params)
                }

                const income_props = loaded_props ?? um_params

                const parentGroup = this.createPerentGroup(product_data, type, income_props, loaded_size);

                return this.finalizeModel(parentGroup, resolve);
            } catch (error) {
                reject(error);
            }
        });
    }

    // FIX: был баг — onTextureLoad() вызывался немедленно вместо передачи как callback
    private finalizeModel(
        model: THREE.Object3D,
        resolve: (obj: THREE.Object3D) => void,
        type?: any
    ) {
        if (type) {
            resolve(model);
            return;
        }

        const pendingTextures = this.collectPendingTextures(model);

        if (pendingTextures.length === 0) {
            resolve(model);
            return;
        }

        let loadedCount = 0;
        const onTextureLoad = () => {
            if (++loadedCount === pendingTextures.length) {
                pendingTextures.forEach(tex => tex.removeEventListener('load', onTextureLoad));
                resolve(model);
            }
        };

        pendingTextures.forEach(tex => {
            // FIX: передаём ссылку на функцию, а не результат её вызова
            tex.image?.complete ? onTextureLoad() : tex.addEventListener('load', onTextureLoad);
        });
    }

    // Выделено из finalizeModel для читаемости и переиспользования
    private collectPendingTextures(model: THREE.Object3D): THREE.Texture[] {
        const MAP_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'lightMap'] as const;
        const textures: THREE.Texture[] = [];

        model.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) return;

            const materials: THREE.Material[] = Array.isArray(child.material)
                ? child.material
                : [child.material];

            for (const mat of materials) {
                if (!mat) continue;
                for (const key of MAP_KEYS) {
                    const tex = (mat as any)[key];
                    if (tex instanceof THREE.Texture && !tex.image) {
                        textures.push(tex);
                    }
                }
            }
        });

        return textures;
    }

    private restoreLoadedOptions(data: THREETypes.TTotalProps, template?: THREETypes.TOption[]) {
        const { CONFIG } = data
        if (!CONFIG.OPTIONS && !template?.length) return

        const options: THREETypes.TOption[] = CONFIG.OPTIONS ?? []
        for (const option of options) {
            // В старых проектах section хранился числом.
            if (!Array.isArray(option.section)) {
                option.section = [option.section]
            }
        }

        // Добавляем новые опции УМ без автоматического изменения комплектации проекта.
        if (template?.length) {
            const ids = new Set(options.map(option => String(option.id)))
            for (const option of template) {
                const id = String(option.id)
                if (ids.has(id)) continue
                options.push({ ...option, active: false })
                ids.add(id)
            }
        }
        CONFIG.OPTIONS = options
    }

    private resetStartFasades(data: THREETypes.TTotalProps) {
        if (!WITHOUT_START_FASADE.includes(data.PRODUCT)) {
            return
        }

        const { FASADE_PROPS, MODULEGRID } = data.CONFIG
        const gridMaterials = (MODULEGRID?.fasades ?? []).flat().map(fasade => fasade.material)
        const materials = [...(FASADE_PROPS ?? []), ...gridMaterials].filter(Boolean)

        materials.forEach(material => {
            material.COLOR = material.RESET_COLOR ?? UM_PARAMS.NO_FASADE_ID
            material.SHOW = false
            material.MANUAL_NO_FASADE = true
        })
    }

    //========================================================================================================

    /** Создание данных модели */
    createPerentGroup(
        product_data: THREETypes.TObject,
        type: THREETypes.TObject,
        loadedProps?: THREETypes.TObject,
        loaded_size?: THREETypes.TObject
    ) {


        const parent_group = new THREE.Object3D();
        const props: THREETypes.TObject = loadedProps ?? this.createStartProps(product_data);

        parent_group.userData.PROPS = props;
        parent_group.product_id = product_data.ID

        if (type.DAE) return parent_group;

        if (Array.isArray(loadedProps?.RASPIL?.data) && this._USLUGI) {
            const { uslugi } = this.filters.filterUslugi(product_data.USLUGI, product_data);
            syncTabletopServices(props.CONFIG, props.RASPIL.data, uslugi, this.modelState._PROFILE);
        }

        const product = loaded_size
            ? this.createProductBody(parent_group, loaded_size, false, true)
            : this.createProductBody(parent_group);

        parent_group.add(product as THREE.Object3D);

        // const aabb = new THREE.Box3().setFromObject(parent_group);
        // const obb = new OBB().fromBox3(aabb);

        const aabb = product?.userData.aabb;
        const obb = product?.userData.obb;
        const productSize = new THREE.Vector3();
        aabb.getSize(productSize);

        if (this._UM_LIST.includes(product_data.ID)) {
            parent_group.name = 'UNIVERSAL'
        }

        if (product.userData.isTopTable) {
            parent_group.name = 'TOP_TABLE'
        }

        parent_group.userData.elementType = product_data.element_type;
        parent_group.elementType = product_data.element_type;
        parent_group.userData.trueSizes = product.userData.trueSizes ?? {
            DEPTH: productSize.z * 0.5,
            HEIGHT: productSize.y * 0.5,
            WIDTH: productSize.x * 0.5,
        };

        parent_group.userData.aabb = product.userData.aabb ?? aabb;
        parent_group.userData.obb = product.userData.obb ?? obb;
        // Смещения центров габарита — см. setBounds и createProductBody
        parent_group.userData.obbCenter = product.userData.obbCenter ?? new THREE.Vector3();
        parent_group.userData.clampCenter = product.userData.clampCenter ?? new THREE.Vector3();
        parent_group.userData.restrictData = {};

        return parent_group;
    }

    createStartProps(product_data: THREEInterfases.IProduct, loadedProps?: THREETypes.TObject) {
        const props: THREETypes.TTotalProps = {
            ARROWS: [],
            BODY: [],
            CONFIG: {},
            DRAWERS: {},
            EXPRESSIONS: {},
            FASADE: [],
            FASADE_DEFAULT: [],
            GLASS: {},
            HANDLES: {},
            HIDDENCHILDREN: {},
            HIDDEN: false,
            JSON_FILLINGS: [],
            LEG: {},
            MILLINGS: [],
            PRODUCT: product_data.ID,
            PLINTH_MESH: null,
            RASPIL: [],
            RASPIL_LIST: [],
            RASPIL_COUNT: 0,
            SHELF: [],
            SEPARATED: [],
            SECTIONSOBJ: [],
            SECTIONCONTROL: [],
            TABLETOP: null,
            NAME: product_data.NAME,
            RAYCAST: product_data.disable_raycast == 1,
            DISABLE_MOVE: false
        };

        props.CONFIG = this.createProductObject(product_data, props, loadedProps);
        return props;
    }

    private createProductObject(
        product_data: THREEInterfases.IProduct,
        props: THREETypes.TObject,
        loadedProps?: THREETypes.TObject
    ): THREETypes.TConfig {
        const isDae = this._MODELS[product_data.models[0]].DAE;

        const {
            element_type, ID, models, width, height, depth,
            tabletop, FASADE_SIZES, FACADE, MODULECOLOR,
            type_showcase, USLUGI, leg_length, OPTION, SHELFQUANT
        } = product_data;

        // Определяем тип элемента
        const elType: THREETypes.TElementType =
            (element_type === null && Number.isInteger(leg_length)) ? "element_down" : element_type;

        const PARAMS: THREETypes.TConfig = {
            // DISABLE_MOVE: false,
            ELEMENT_TYPE: elType,
            ID,
            FASADE_PROPS: [],
            FASADE_SIZE: {},
            FASADE_POSITIONS: [],
            FASADE_TYPE: [],
            FILLING: null,
            FILLING_LIST: [],
            HANDLES: {},
            HANDLES_POSITION: {},
            HAVETABLETOP: tabletop != null && this.project.table_top_type_auto,
            TABLETOP_ID: null,
            HIDE_FASADE: false,
            HIDDEN: false,
            MODELID: models[0],
            MODEL: models,
            MODULE_COLOR: null,
            MECHANISM: null,
            MECHANISM_TEMP: [],
            SIZE: { width, height, depth },
            SIZE_OFFSET: { width: 0, height: 0, depth: 0 },
            SIZE_EDIT: {
                SIZE_EDIT_WIDTH_MIN: null,
                SIZE_EDIT_WIDTH_MAX: null,
                SIZE_EDIT_HEIGHT_MIN: null,
                SIZE_EDIT_HEIGHT_MAX: null,
                SIZE_EDIT_DEPTH_MIN: null,
                SIZE_EDIT_DEPTH_MAX: null,
                SIZE_EDIT_STEP_HEIGHT: null,
                SIZE_EDIT_STEP_DEPTH: null,
                SIZE_EDIT_STEP_WIDTH: null,
                SIZE_EDIT_JOINDEPTH_MIN: null,
                SIZE_EDIT_JOINDEPTH_MAX: null,
            },
            SHOWCASE: [],
            SHELFQUANT: { max: SHELFQUANT ?? null, current: SHELFQUANT ? 0 : null },
            POSITION: null,
            PLINTH_ACTIONS: {},
            PRODUCT_SHOWCASE: null,
            UNIFORM_TEXTURE: {
                group: null, level: null, index: null,
                column_index: null, backupFasadId: null, color: null,
            },
            OPTIONS: [],
            USLUGI: [],
            PROFILE: [],
            KROMKA: null,
            SIZEEDITJOINDEPTH: product_data.SIZE_EDIT_JOINDEPTH_MIN ? 310 : null,
            DAE: isDae,

        };

        // Все дополнительные данные заполняем только если не DAE-модель
        if (!isDae) {
            if (product_data.FILLING.length && product_data.FILLING[0]) {
                const filling_list = this.filters.filterFilling(this._FILLING, {
                    PR: PARAMS,
                    ID: product_data.FILLING,
                });
                PARAMS.FILLING = PARAMS.FILLING ?? filling_list[0]?.ID;
                PARAMS.FILLING_LIST = product_data.FILLING;
            }

            if (this._PRODUCTS[ID].leg_length) {
                PARAMS.PLINTH_ACTIONS = this.createPlinthParams(this._PRODUCTS[ID].models);
            }

            if (OPTION.length && OPTION[0] !== null) {
                PARAMS.OPTIONS = this.filters.filterOption(OPTION);
            }

            if (FASADE_SIZES?.length) {
                PARAMS.FASADE_SIZE = this.filters.filterFasadeSizer(FASADE_SIZES, product_data) as any[];
            }

            if (FACADE?.[0]) {
                this.filters.filterFasadePosition(PARAMS, product_data);
            }

            this.filters.filterDrawers(PARAMS, product_data);

            if (MODULECOLOR?.[0] != null) {
                const moduleColors = this.filters.filterModuleColor(MODULECOLOR);
                PARAMS.MODULE_COLOR = moduleColors.includes(this.project.default_module_color)
                    ? this.project.default_module_color
                    : moduleColors[0];

                // У новой модели цвет ряда может быть доступен даже без базового цвета проекта.
                if (!loadedProps && !this.copy && (elType === "element_up" || elType === "element_down")) {
                    const { defModuleTop, defModuleBottom } = this.getDefaultOptionsConfig();
                    const roomColor = elType === "element_up" ? defModuleTop : defModuleBottom;
                    PARAMS.MODULE_COLOR = moduleColors.find(id => String(id) === String(roomColor)) ?? PARAMS.MODULE_COLOR;
                }
            }

            if (type_showcase?.[0] != null) {
                PARAMS.SHOWCASE = [...type_showcase];
                PARAMS.PRODUCT_SHOWCASE = type_showcase[0];
            }

            if (USLUGI?.[0] != null) {
                const { uslugi, profile } = this.filters.filterUslugi(USLUGI, product_data);
                PARAMS.PROFILE = profile;
                PARAMS.USLUGI = uslugi;
                props.RASPIL = this.createStartTopTableCutData(uslugi, product_data);
            }
        }

        PARAMS.SIZE = loadedProps ? loadedProps.CONFIG.SIZE : this.getProductSize(PARAMS, product_data);
        PARAMS.SIZE_EDIT = { ...this.getSizeEdit(product_data, PARAMS) };
        PARAMS.SIZE_OFFSET = loadedProps ? loadedProps.CONFIG.SIZE_OFFSET : { width: 0, height: 0, depth: 0 };
        PARAMS.SIZE_BASE = loadedProps?.CONFIG?.SIZE_BASE;
        // Гардеробная система: без CONFIG.WARDROBEGRID The3D.vue не откроет
        // панель UM-конструктора (аналог CONFIG.MODULEGRID у обычного УМ).
        // Раньше писалось пустое {}, и товар до первого сохранения 2D-
        // редактора не показывал НИЧЕГО (createProductBody пропускает сборку
        // при пустом sections). Сидируем дефолт ТОЙ ЖЕ createWardrobeGrid,
        // что зовёт UMconstructorClass — единый источник, без повторной
        // генерации.
        if (isWardrobeSystemProduct(ID)) {
            PARAMS.WARDROBEGRID = migrateWardrobeGrid(loadedProps?.CONFIG?.WARDROBEGRID)
                ?? createWardrobeGrid(ID, PARAMS.SIZE);
        }

        return PARAMS;
    }

    /** Создание тела продукта */
    public createProductBody(
        parentGroup: THREE.Object3D,
        size?: { width: number; height: number; depth: number } | null,
        resize: boolean = false,
        isLoad: false,
        nstShalfs: false
    ) {
        const drowMode = this.menuStore.getDrowModeValue;
        const total = new THREE.Object3D();

        const { PROPS } = parentGroup.userData;
        const { CONFIG } = PROPS;
        this.catalogBoundsParts.delete(parentGroup);
        /* Валидация */
        this.sanitizeProductMaterials(PROPS);
        const defaultConfig: THREETypes.TDefaultOptionsConfig = this.getDefaultOptionsConfig();

        PROPS.FASADE = [];
        PROPS.FASADE_DEFAULT = [];
        PROPS.SHELF = [];
        PROPS.ARROWS = [];
        PROPS.BODY = [];

        const productId = CONFIG.ID;
        // ВРЕМЕННО: гардеробная система опознаётся по MODELID==3954678.
        // Риск: это общий шаблон "Новый нестандартный модуль", им могут
        // пользоваться и другие товары — тогда они попадут в эту же ветку.
        // Заменить на проверку по productId/CONFIG.ID, когда появится
        // постоянное решение.
        const isWardrobeSystemTemp = CONFIG.MODELID == 3954678;
        // Модель НЕ подменяется на WARDROBE_MODEL_DATA (она описывала ровно 2
        // хардкод-профиля): {} + isEmpty() ниже пропускают createBody целиком
        // — штатный путь для товаров без "коробочного" тела, body/
        // tempMaterial/move остаются null. Профили/полки/штанги строятся
        // отдельно через wardrobe_grid_parser/wardrobe_filling_mesh_builder.
        const modelData = isWardrobeSystemTemp ? {} : this._MODELS[CONFIG.MODELID];
        const modelSize = size ?? CONFIG.SIZE;
        const bodyExceptions = this.project.default_overlay_id;
        const legsHeight = this._PRODUCTS[productId]?.leg_length;
        const fasadeProps = Object.values(CONFIG.FASADE_PROPS);
        const shelfCount = CONFIG.SHELFQUANT.current;

        // Обновляем размер в конфиге
        if (size) {
            PROPS.CONFIG.SIZE = resize
                ? this.getProductSize(CONFIG, size)
                : size;
        }

        total.userData.prodSize = PROPS.CONFIG.SIZE;

        if (!modelData) return;

        const data = this.createModelData(modelData, PROPS, modelSize);
        const curBodyExceptions = bodyExceptions?.includes(modelData.id);

        const { body, tempMaterial, move, isTopTable } = !this.isEmpty(modelData)
            ? this.createBody(data, PROPS, defaultConfig, modelSize)
            : { body: null, tempMaterial: null, move: null };

        const shelf = shelfCount
            ? this.shelf_builder.buildShelves(PROPS, tempMaterial)
            : this._SHELF_POSITION[productId]
                ? this.shelf_builder.createShelfs(PROPS, this._SHELF_POSITION[productId], tempMaterial, move)
                : null;

        // Гардеробная система: явный отвод от "коробочных" legs/plinth — это
        // и была причина проваливания модуля под пол. legsHeight
        // (_PRODUCTS[productId]?.leg_length — каталог ТОВАРА) бывает truthy и
        // здесь, а buildLegs упал бы на data.json.legs при data={} (см.
        // modelData выше). Плюс baseY берёт длину ножки из ДРУГОГО источника
        // (modelState.getModels[props.PRODUCT].leg_length) и может быть 0 —
        // рассинхрон ломал позиционирование/bounds. У гардеробной системы
        // свой механизм ножек (buildWardrobeLegs, по fasteningType профиля).
        const legs = (!isWardrobeSystemTemp && legsHeight) ? this.leg_builder.buildLegs(PROPS, data, total) : null;
        // move — поправка корпуса из карточки (corr_x/corr_z). Цоколь ставится
        // по корпусу, поэтому получает её же, см. PlinthBuilder.buildPlinth
        const plinth = (!isWardrobeSystemTemp && legsHeight > 0) ? this.plinth_builder.buildPlinth(PROPS, legsHeight, move) : null;

        // ==== Гардеробная система (WARDROBE) — Вариант B ====
        // Сборка из 2D-данных (PROPS.CONFIG.WARDROBEGRID, см.
        // WardrobeSystem.getUMGridFromConfig/UMconstructor.vue::saveUMData):
        // N секторов -> N+1 профилей + полки/штанги каждого сектора. Раньше
        // тут был черновик только для N=1 (2 профиля по краям, полок нет) —
        // раскладку и исправленное расхождение с PROPS.CONFIG.SIZE.width см.
        // в WardrobeGridParser.ts.
        const wardrobeGrid = isWardrobeSystemTemp ? migrateWardrobeGrid(PROPS.CONFIG.WARDROBEGRID ?? {}) : null;
        const wardrobeParsed = wardrobeGrid?.sections?.length
            ? this.wardrobe_grid_parser.parseWardrobeGrid(wardrobeGrid)
            : null;

        const wardrobeProfilesMesh = wardrobeParsed
            ? this.wardrobe_filling_mesh_builder.buildProfiles(PROPS, wardrobeParsed)
            : null;

        const wardrobeFillings = wardrobeParsed
            ? this.wardrobe_filling_mesh_builder.buildShelves(PROPS, wardrobeParsed)
            : null;

        const wardrobeLegs = wardrobeParsed
            ? this.leg_builder.buildWardrobeLegs(PROPS, wardrobeParsed.profiles)
            : null;

        // Размерная подпись ВЫСОТЫ в 3D (Ruler.drawRullerObjects читает
        // userData.prodSize, см. addArrowSize ниже) у гардеробной системы —
        // ОБЩАЯ высота вместе с ножками: они уходят ниже пола и выше торца
        // профиля, и подпись по CONFIG.SIZE.height занижала габарит на них.
        // Та же величина, что у размерной линии слева в 2D
        // (WardrobeSystem.getWardrobeTotalHeight) — считается одним хелпером.
        //
        // Сам CONFIG.SIZE НЕ меняется (это высота профилей: длина #Y#,
        // диапазоны креплений, поле "Высота", корзина), поэтому здесь копия,
        // а не правка объекта.
        if (wardrobeParsed) {
            const span = getWardrobeProfilesSpan(wardrobeParsed.profiles);
            total.userData.prodSize = { ...PROPS.CONFIG.SIZE, height: Math.round(span.above + span.below) };
        }

        const fasade = fasadeProps.length
            ? this.fasade_builder.buildAllFasades({ props: PROPS, defaultConfig, curBodyExceptions, isLoad, nstShalfs })
            : null;

        const hasDrawers = fasadeProps.length > 0 && fasadeProps.some(item => item.DRAWER.drawer);
        // Проекты, сохранённые до появления ящиков, приходят без выбора — достраиваем
        // дефолтами, чтобы ящики красились и попадали в заказ
        if (hasDrawers && isDrawersEnabled()) {
            CONFIG.DRAWERS = syncDrawers(this._DRAWERS, PROPS.PRODUCT, CONFIG.DRAWERS);
        }
        const drower = hasDrawers ? this.drower_builder.createDrowers({ props: PROPS }) : null;
        PROPS.DRAWERS = drower ?? {};

        /** Добавляем столешницу если есть */
        const tableTop = CONFIG.HAVETABLETOP ? this.tabletop_builder.createTableTop({ props: PROPS }) : null;

        // Фолбэк для гардеробной системы: у неё body ВСЕГДА null (см.
        // modelData выше), а Ruler.drawRullerObjects зовёт
        // object.updateWorldMatrix() без проверки — падало с TypeError при
        // вытаскивании товара на сцену. wardrobeProfilesMesh есть всегда,
        // когда в сетке хотя бы 1 сектор (N+1 профилей строятся безусловно);
        // total — крайний фолбэк для сетки вообще без секторов (Box3 на
        // пустом total не крашится, даёт нулевой размер стрелок).
        const arrows = this.addArrowSize({ object: body ?? wardrobeProfilesMesh ?? total, props: PROPS, group: total });

        // Позиционирование по Y
        const baseY = this.leg_builder.getLegLength(PROPS) * 0.5;
        const topTablePos = this.getTableTopPosition(legs, body, tableTop, baseY)

        const parts: Array<[THREE.Object3D | null, number]> = [
            [legs, baseY],
            [body, baseY],
            [shelf, baseY],
            [fasade, baseY],
            [drower, baseY],
            [plinth, 0],
            [tableTop, topTablePos],
            [arrows, baseY],
        ];

        parts.forEach(([part, y]) => {
            if (!part) return;
            part.position.y = y;

        });

        if (body) {
            body.position.set(move.x, baseY, move.z);
            body.visible = !curBodyExceptions;
            // body.updateMatrixWorld(true);
        }

        if (arrows) arrows.position.copy(body?.position ?? new THREE.Vector3());

        // Формируем итоговую группу в зависимости от исключений
        const totalParts = curBodyExceptions
            ? [body, shelf, fasade, tableTop, arrows, plinth]
            : [plinth, legs, body, shelf, fasade, drower, tableTop, arrows];


        totalParts.filter(Boolean).forEach(part => total.add(part as THREE.Object3D));

        // Гардеробная система: профили/ножки/полки-штанги собираются в ОДИН
        // wardrobeGroup и центрируются по Y по ИЗМЕРЕННОМУ bounding box'у.
        //
        // Сборка несимметрична относительно floorY=-height/2: у профилей
        // 'floor_wall' нижняя ножка (createWardrobeLeg) уходит на
        // WARDROBE_LEG_HEIGHT (45мм) НИЖЕ профиля, а верхняя пластина
        // (createWardrobeWallBracket) выше него не выступает — центр смещён
        // вниз на ~WARDROBE_LEG_HEIGHT/2 = 22.5мм. Комнатное позиционирование
        // (OBBCollider.getCorrectPosition ставит position.y = trueSizes.HEIGHT
        // - 0.001) сажает объект на пол ТОЛЬКО при центре строго на 0, иначе
        // он оседал на те же ~23мм ниже пола.
        //
        // Измерение вместо хардкода 22.5 работает для любой комбинации типов
        // крепления, числа профилей и секторов.
        const wardrobeGroup = wardrobeParsed ? new THREE.Object3D() : null;
        if (wardrobeGroup) {
            [wardrobeProfilesMesh, wardrobeLegs, wardrobeFillings].filter(Boolean).forEach(part => wardrobeGroup.add(part as THREE.Object3D));

            const wardrobeBox = new THREE.Box3().setFromObject(wardrobeGroup);
            const wardrobeCenter = wardrobeBox.getCenter(new THREE.Vector3());
            wardrobeGroup.position.y -= wardrobeCenter.y;

            total.add(wardrobeGroup);
        }

        const boundsParts = [legs, body, curBodyExceptions ? plinth : shelf, wardrobeGroup];
        const sourceForBounds = this.createBoundsSource(boundsParts, curBodyExceptions ? null : fasade);
        this.setBounds(total, sourceForBounds);
        if (!size) {
            // Скрытые фасады могут сделать замер уже номинальной ширины.
            CONFIG.SIZE_OFFSET.width = Math.max(total.userData.trueSizes.WIDTH * 2 - CONFIG.SIZE.width, 0);
        }
        if (!curBodyExceptions && fasade && !isWardrobeSystemTemp && !getUMGridFromConfig(CONFIG).grid) {
            this.catalogBoundsParts.set(parentGroup, { total, parts: boundsParts, fasade });
        }

        // Центр объёма, которым коллайдер выталкивает из стен. Там в ходу пара
        // BODY_DEPTH/BODY_WIDTH ?? trueSizes, поэтому и центр берётся у ТОГО ЖЕ
        // объёма: смещение, посчитанное по другому телу, не сойдётся с
        // полуразмером и уведёт модуль в стену. У гардеробной системы BODY нет
        // — там это центр всей сборки.
        const clampSource = PROPS.BODY instanceof THREE.Object3D ? PROPS.BODY : sourceForBounds;
        total.userData.clampCenter = new THREE.Box3().setFromObject(clampSource).getCenter(new THREE.Vector3());

        if (drowMode) this.useEdgeBuilder.drawingMode(drowMode, total);

        // Поправка карточки corr_x/corr_z — сдвиг корпуса от origin группы.
        // Нужна цоколю и номинальным габаритам: и то и другое строится от
        // origin, а корпус стоит не там
        total.userData.bodyOffset = move ?? new THREE.Vector3();

        total.userData.isTopTable = isTopTable

        return total;
    }

    /** Создание тела модели */
    private createBody(
        data: THREETypes.TObject,
        props: THREETypes.TObject,
        defaultConfig: THREETypes.TDefaultOptionsConfig,
        modelSize
    ) {
        const { CONFIG } = props;
        const { ELEMENT_TYPE, MODULE_COLOR, ID } = CONFIG;
        const { defModuleTop, defModuleBottom, moduleTop, moduleBottom } = defaultConfig;
        const product = this._PRODUCTS[ID];
        const texture = product.texture;

        const defaultColors = this.modelState.createFlatModuleData(product.MODULECOLOR);
        const materislExist = defaultColors.includes(MODULE_COLOR);/** Проверка на существование материала по ID */


        const isRoomElement = product.element_type === "element_room"
        const wallTextureId = isRoomElement && CONFIG.MODULE_COLOR === null
            ? parseInt(this.root._roomManager._currentWallTextureId)
            : CONFIG.MODULE_COLOR

        const resolveColorId = (): string => {
            // const defaultColors = this.modelState.createFlatModuleData(product.MODULECOLOR);
            const isDefault = !CONFIG.MANUAL_MODULE_COLOR && MODULE_COLOR === this.project.default_module_color;

            const resolveForType = (defColor: string, globalFlag: boolean): string => {
                const materislExist = defaultColors.includes(MODULE_COLOR);

                const isAvailable = product.MODULECOLOR.includes(defColor);

                return (defColor && isDefault && isAvailable) || (globalFlag && isAvailable)
                    ? defColor
                    : MODULE_COLOR;
            };

            switch (ELEMENT_TYPE) {
                case "element_down": return resolveForType(defModuleBottom, moduleBottom.global);
                case "element_up": return resolveForType(defModuleTop, moduleTop.global);
                default: return MODULE_COLOR;
            }
        };

        const moduleColorId = this.copy ? MODULE_COLOR : !materislExist ? defaultColors[0] : texture?.src && !this._FASADE[MODULE_COLOR]
            ? MODULE_COLOR
            : resolveColorId();

        CONFIG.MODULE_COLOR = isRoomElement ? wallTextureId : moduleColorId;

        const moduleColorObject = isRoomElement ?
            this._WALL[wallTextureId] :
            this._FASADE[moduleColorId]

        const moduleColor = isRoomElement ?
            moduleColorObject?.texture :
            moduleColorObject?.TEXTURE;

        const isTopTable = texture?.src && !moduleColor;

        // console.log(isTopTable, moduleColorObject, '❌ === MODULE_COLOR === ❌')

        // Применяем кастомные перекрытия элементов через вспомогательный метод
        this.applyBodyOverrides(data, CONFIG, moduleColorObject);

        const body = this.json_builder.createMesh({
            data: { ...data, ...modelSize },
            textureUrl: moduleColor,
            left: CONFIG.LEFTSIDECOLOR?.SHOW ? Object.assign({}, CONFIG.LEFTSIDECOLOR) : undefined,
            right: CONFIG.RIGHTSIDECOLOR?.SHOW ? Object.assign({}, CONFIG.RIGHTSIDECOLOR) : undefined,
            back: CONFIG.BACKWALL?.SHOW ? Object.assign({}, CONFIG.BACKWALL) : undefined,
            top: CONFIG.TOPFASADECOLOR?.SHOW ? Object.assign({}, CONFIG.TOPFASADECOLOR) : undefined,
            tsarga: CONFIG.TSARGA ? Object.assign({}, CONFIG.TSARGA) : undefined,
            isTopTable,
            isRoomElement
        });

        const edge = this.edge_builder.createEdge(body);
        const deffEdge = this.edge_builder.createVisibleEdge(body)

        body.add(edge, deffEdge);

        if (isTopTable) {

            const { geometryType } = body.userData;
            const isExtrude = geometryType === "ExtrudeGeometry";
            body.children.forEach((child) => {
                if (!(child instanceof THREE.Mesh)) return;
                const params: any = { material: child.material, url: texture.src };

                if (isExtrude) {
                    params.texture_size = { width: texture.width, height: texture.height };
                    params.rotation = Math.PI * 0.5;
                }
                this.getTexture(params);
                body.userData.MATERIAL = child.material;
            });
        }

        if (product.productType === this.project.mirror_type) {
            body.traverse(el => {
                if (el instanceof THREE.Mesh && !el.userData.edge) {
                    this.mirror_builder.createMirrorMaterial(el, moduleColor);
                }
            });
        }

        body.matrixWorldNeedsUpdate = true;
        body.name = "BODY";
        body.userData.MATERIAL_TYPE = data.json.material.type;

        const move = new THREE.Vector3(eval(data.corr_x) ?? 0, 0, eval(data.corr_z) ?? 0);
        props.BODY = body;

        const size = new THREE.Box3().setFromObject(body).getSize(new THREE.Vector3());

        body.userData.trueSize = {
            BODY_WIDTH: size.x ?? 0,
            BODY_HEIGHT: size.y ?? 0,
            BODY_DEPTH: size.z ?? 0,
        };

        props.BODY_DEFAULT = body.clone();
        return { body, tempMaterial: body.children[0]?.material, move, isTopTable };
    }

    /**
     * Модифицирует json.items в data на основе TOPFASADECOLOR, TSARGA, BACKWALL и т.д.
     * Выделено из createBody для снижения его сложности.
     */
    private applyBodyOverrides(
        data: THREETypes.TObject,
        CONFIG: THREETypes.TConfig,
        moduleColor: any
    ) {
        const { TOPFASADECOLOR, TSARGA, BACKWALL } = CONFIG;
        const moduleThickness = this._FASADE[CONFIG.FASADE_PROPS[0]?.COLOR]?.DEPTH || moduleColor?.DEPTH || 18;
        const startPos = this.getStartPosition(CONFIG.SIZE);

        if (TOPFASADECOLOR?.SHOW) {
            // По умолчанию накладка в ширину корпуса и глубже него на фасад со
            // свесом; тумбочка гардеробной задаёт свои габариты (ширина — по
            // секции, глубина — по глубине системы) — CabinetMeshBuilder.
            const topFasade_width = CONFIG.TOPFASADE_WIDTH ?? CONFIG.SIZE.width;
            const topFasade_depth = CONFIG.TOPFASADE_DEPTH ?? CONFIG.SIZE.depth + moduleThickness + 2;
            let top, topFasade_thickness
            if (TOPFASADECOLOR.TABLE) {
                top = this._PRODUCTS[TOPFASADECOLOR.TABLE];
                topFasade_thickness = top?.height
            }
            else {
                top = this._FASADE[TOPFASADECOLOR.COLOR];
                topFasade_thickness = top?.DEPTH
            }


            if (!topFasade_thickness) {
                console.warn('Верхняя панель пропущена: её материал недоступен', TOPFASADECOLOR)
            }
            else {
                Object.assign(TOPFASADECOLOR, {
                    width: topFasade_width,
                    depth: topFasade_depth,
                    thickness: topFasade_thickness,
                });

                data.json.items.push({
                    id: 'top_fasade',
                    type: "object",
                    geometry: {
                        type: "BoxGeometry",
                        opt: { x: topFasade_width, y: topFasade_thickness, z: topFasade_depth },
                    },
                    rotation: { x: 0, y: 0, z: 0 },
                    position: {
                        x: 0,
                        y: startPos.y + CONFIG.SIZE.height + topFasade_thickness / 2,
                        z: startPos.z + topFasade_depth / 2,
                    },
                });
            }
        }

        if (TSARGA) {
            this.tsarga_builder.applyModuleTsarga(data, TSARGA, moduleThickness, startPos, CONFIG.SIZE);
        }

        if (BACKWALL && !BACKWALL.SHOW) {
            data.json.items = data.json.items.filter(item => item.id !== 'back');
        }
    }

    /** Создание стрелок размеров модели */
    private addArrowSize({
        group,
        object,
        props,
    }: {
        group: THREE.Object3D;
        object: THREE.Object3D;
        props: THREETypes.TObject;
    }) {
        const arrows = new THREE.Object3D();
        const rulerObjects = this.ruler.drawRullerObjects(object, group);
        const isVisible = this.menuStore.getRulerVisibility;

        rulerObjects.forEach(item => {
            Object.values(item).forEach(obj => {
                if (!isVisible) {
                    obj.visible = false;
                    obj.traverse(child => { child.visible = false; });
                }
                arrows.add(obj);
            });
        });

        arrows.name = "ARROWS";
        props.ARROWS = arrows;
        return arrows;
    }

    /**
     * Box3.setFromObject учитывает скрытые меши. Убираем их вместе с кромками
     * до клонирования, пока edgeID совпадает с id кромки.
     */
    protected getFasadeForBounds(fasade: THREE.Object3D | null) {
        if (!fasade) return null;

        const dropped = new Set<number>();

        for (const child of fasade.children.filter(child => !child.visible)) {
            dropped.add(child.id);

            if (child.userData?.edgeID != null) dropped.add(child.userData.edgeID);
        }

        if (!dropped.size) return fasade.clone();

        const group = new THREE.Object3D();

        group.position.copy(fasade.position);
        group.rotation.copy(fasade.rotation);
        group.scale.copy(fasade.scale);

        fasade.children
            .filter(child => !dropped.has(child.id))
            .forEach(child => group.add(child.clone()));

        return group;
    }

    private createBoundsSource(parts: (THREE.Object3D | null)[], fasade: THREE.Object3D | null) {
        const source = new THREE.Object3D();
        for (const part of parts) {
            if (part) source.add(part.clone());
        }
        const visibleFasade = this.getFasadeForBounds(fasade);
        if (visibleFasade) source.add(visibleFasade);
        return source;
    }

    public refreshCatalogFasadeBounds(product: THREE.Object3D): boolean {
        const assembly = this.catalogBoundsParts.get(product);
        const { obb, obbCenter } = product.userData;
        if (!assembly || assembly.total.parent !== product || !obb || !obbCenter) return false;

        const { total, parts, fasade } = assembly;
        // Ресайз некоторых товаров задаёт номинальную высоту и её центр.
        const keepHeight = obb.halfSize.y !== total.userData.obb.halfSize.y
            || obbCenter.y !== total.userData.obbCenter.y;
        this.setBounds(total, this.createBoundsSource(parts, fasade));

        const measuredObb = total.userData.obb.clone();
        const measuredCenter = total.userData.obbCenter.clone();
        if (keepHeight) {
            measuredObb.halfSize.y = obb.halfSize.y;
            measuredCenter.y = obbCenter.y;
        }
        product.userData.obb = measuredObb;
        product.userData.obbCenter = measuredCenter;
        return true;
    }

    private setBounds(target: THREE.Object3D, source: THREE.Object3D) {
        const aabb = new THREE.Box3().setFromObject(source);
        const obb = new OBB().fromBox3(aabb);
        const size = new THREE.Vector3();
        aabb.getSize(size);

        target.userData.trueSizes = {
            DEPTH: size.z * 0.5,
            HEIGHT: size.y * 0.5,
            WIDTH: size.x * 0.5,
        };

        target.userData.aabb = aabb;
        target.userData.obb = obb;

        // Локальный центр габарита. Origin объекта не обязан совпадать с
        // центром сборки: у гардеробной системы крепёжные кронштейны уходят
        // назад по Z, и центр смещён. Коллайдер меряет расстояние до стены от
        // ЦЕНТРА, поэтому смещение нужно хранить отдельно — obb.center до него
        // не доживает, SetObject и MoveManager перезаписывают его мировыми
        // координатами.
        target.userData.obbCenter = aabb.getCenter(new THREE.Vector3());
    }

    private getTableTopPosition(legs, body, tableTop, baseY) {
        // Вычисление высот
        const legsHeight = legs ? this.calculateHeight(legs) : 0;
        const bodyHeight = body ? this.calculateHeight(body) : 0;
        const tableTopHeight = tableTop ? this.calculateHeight(tableTop) : 0;
        if (tableTop) tableTop.userData.withoutTopHeight = baseY + bodyHeight * 0.5
        return tableTop ? baseY + bodyHeight * 0.5 + tableTopHeight * 0.5 : 0


    }

    /** Дефолтные глобальные значения цвета фасада/модуля */
    getDefaultOptionsConfig(): THREETypes.TDefaultOptionsConfig {
        const { moduleTop, moduleBottom, fasadsTop, fasadsBottom, tableTop, plinth, handles } =
            this.roomOptions.getGlobalOptions;

        return {
            defModuleTop: moduleTop.id ?? this.project.default_module_color_top,
            defModuleBottom: moduleBottom.id ?? this.project.default_module_color_bottom,
            defFasadeTop: fasadsTop.id ?? this.project.default_fasade_top,
            defFasadeBottom: fasadsBottom.id ?? this.project.default_fasade_bottom,
            deffShowcase: this.project.default_showcase,
            defMilling: this.project.default_milling,
            defPatina: this.project.default_patina,
            moduleTop,
            moduleBottom,
            fasadsTop,
            fasadsBottom,
            tableTop,
            plinth,
            handles
        };
    }

    /* --------- Валидация материалов -------------------------------------------------------------------- */

    /**
   * Подставляет замену в поле конфига, если сохранённого материала больше нет.
   * Параметры принимает и функцией: списки доступных материалов стоят недёшево,
   * а сборка идёт на каждое изменение модели — считаем их, только когда дело дошло
   * до замены
   */
    private applyMaterial(
        target: THREETypes.TObject | undefined,
        key: string,
        dictName: TMaterialDictName,
        params: TResolveParams | (() => TResolveParams) = {},
    ) {
        if (!target) {
            return;
        }

        const id = target[key] as TMaterialId;

        if (isEmptyMaterialId(id) || hasMaterial(this.getMaterialDict(dictName), id)) {
            return;
        }

        const result = this.resolveMaterial(dictName, id, typeof params === 'function' ? params() : params);

        // Записываем только найденную замену: пустой id ломает сборку не меньше удалённого,
        // а без замены деталь просто отрисуется без текстуры — за это отвечают билдеры
        if (result.replaced && !isEmptyMaterialId(result.id)) {
            target[key] = result.id;
        }
    }

    /**
     * Приводит сохранённые в конфиге материалы к актуальному каталогу. Материал, снятый
     * с производства, пропадает из справочника, но остаётся в сохранённом проекте, и
     * дальше на него падает и сборка 3D, и корзина. Замену выбираем по общему правилу:
     * дефолт проекта, если он доступен товару, иначе первый доступный материал товара
     */
    public sanitizeProductMaterials(PROPS: THREETypes.TObject) {
        const CONFIG = PROPS?.CONFIG;
        const product = this._PRODUCTS[CONFIG?.ID];

        if (!CONFIG || !product) {
            return;
        }

        // У элементов комнаты MODULE_COLOR — это id текстуры стены из справочника WALL,
        // а не цвет ЛДСП: общее правило замены к нему неприменимо. Пропавшую текстуру
        // обнуляем — дальше сборка сама возьмёт текущую текстуру стены. Фасадов, кромки
        // и сетки у таких элементов нет, поэтому на этом и заканчиваем
        if (product.element_type === 'element_room') {
            if (!isEmptyMaterialId(CONFIG.MODULE_COLOR) && !hasMaterial(this._WALL, CONFIG.MODULE_COLOR)) {
                console.warn(`Текстура стены ${CONFIG.MODULE_COLOR} недоступна, берём текущую текстуру комнаты`);
                CONFIG.MODULE_COLOR = null;
            }

            return;
        }

        // Списки доступных материалов считаем лениво и один раз: до замены дело обычно
        // не доходит, а фильтрация с сортировкой идёт по всему каталогу цветов товара
        const colorsOf = (field: string) => {
            let cache: TMaterialId[] | null = null;

            return () => cache ??= (product[field]?.[0] != null
                ? this.filters.filterModuleColor(product[field])
                : []);
        };

        const moduleColors = colorsOf('MODULECOLOR');
        const backwallColors = colorsOf('BACKWALL');
        const sideColors = colorsOf('SIDEWALL');

        // Цвет корпуса правим только у товаров, которым он вообще назначается: у столешниц
        // с собственной текстурой MODULE_COLOR ссылается на другой справочник, и подмена
        // увела бы его в чужой
        if (product.MODULECOLOR?.[0] != null) {
            this.applyMaterial(CONFIG, 'MODULE_COLOR', 'FASADE', () => ({
                allowed: moduleColors(),
                fallback: this.project.default_module_color,
            }));
        }

        this.applyMaterial(CONFIG.BACKWALL, 'COLOR', 'FASADE', () => ({
            allowed: backwallColors(),
            fallback: CONFIG.MODULE_COLOR,
        }));

        this.applyMaterial(CONFIG.LEFTSIDECOLOR, 'COLOR', 'FASADE', () => ({
            allowed: sideColors(),
            fallback: CONFIG.MODULE_COLOR,
        }));
        this.applyMaterial(CONFIG.RIGHTSIDECOLOR, 'COLOR', 'FASADE', () => ({
            allowed: sideColors(),
            fallback: CONFIG.MODULE_COLOR,
        }));

        // Деревянная царга идёт в цвет корпуса, металлическая — со своим цветом фурнитуры
        if (CONFIG.TSARGA?.TYPE === 'wood') {
            this.applyMaterial(CONFIG.TSARGA, 'COLOR', 'FASADE', () => ({
                allowed: moduleColors(),
                fallback: CONFIG.MODULE_COLOR,
            }));
        }

        // Покрытия фасада ограничены размерами и конверсиями, поэтому доступный список
        // здесь не построить — проверяем само существование записи
        const fasadeFallback = this.project.default_fasade_color;

        this.applyMaterial(CONFIG.TOPFASADECOLOR, 'COLOR', 'FASADE', { fallback: fasadeFallback });

        Object.values(CONFIG.FASADE_PROPS ?? {}).forEach((fasade: THREETypes.TObject) => {
            this.applyMaterial(fasade, 'COLOR', 'FASADE', { fallback: fasadeFallback });
            this.applyMaterial(fasade, 'RESET_COLOR', 'FASADE', { fallback: fasadeFallback });
        });

        // Кромка приходит из карточки товара, и даже рекомендованная (REC_HEM) может
        // указывать на запись, которой в справочнике уже нет: берём рекомендованную,
        // если она жива, иначе первую доступную у товара
        const kromkaParams = (owner: THREETypes.TObject) => () => ({
            allowed: filterKnownMaterials(this.getMaterialDict('HEM'), owner.HEM),
            fallback: owner.REC_HEM?.[0],
        });

        this.applyMaterial(CONFIG, 'KROMKA', 'HEM', kromkaParams(product));

        // У столешницы УМ кромка своя, и список допустимых — у её товара, а не у модуля
        const topTable = this._PRODUCTS[CONFIG.TOPFASADECOLOR?.TABLE];

        if (topTable) {
            this.applyMaterial(CONFIG.TOPFASADECOLOR, 'KROMKA', 'HEM', kromkaParams(topTable));
        }

        this.sanitizeGridMaterials(CONFIG, moduleColors, fasadeFallback);
    }

    /** Та же уборка для сетки УМ: она хранит собственные копии цветов корпуса и профилей */
    private sanitizeGridMaterials(
        CONFIG: THREETypes.TObject,
        moduleColors: () => TMaterialId[],
        fasadeFallback: TMaterialId,
    ) {
        const grid = CONFIG.MODULEGRID;

        if (!grid?.sections?.length) {
            return;
        }

        this.applyMaterial(grid, 'moduleColor', 'FASADE', () => ({
            allowed: moduleColors(),
            fallback: CONFIG.MODULE_COLOR,
        }));

        const profilesConfig = grid.profilesConfig;
        const profileColors = () => profilesConfig?.colorsList ?? [];
        const profileParams = () => ({ allowed: profileColors(), fallback: profilesConfig?.COLOR });

        if (profilesConfig) {
            // Палитра профилей приходит из каталога и тоже может поредеть
            const knownColors = filterKnownMaterials(this._COLOR, profilesConfig.colorsList);

            if (knownColors.length !== (profilesConfig.colorsList?.length ?? 0)) {
                profilesConfig.colorsList = knownColors;
            }

            this.applyMaterial(profilesConfig, 'COLOR', 'COLOR', () => ({ allowed: profileColors() }));
            this.applyMaterial(profilesConfig.sideProfile, 'COLOR', 'COLOR', profileParams);
            this.applyMaterial(CONFIG, 'PROFILECOLOR', 'COLOR', profileParams);
        }

        const sanitizeFasade = (fasade: THREETypes.TObject) => {
            if (!fasade?.material) {
                return;
            }

            this.applyMaterial(fasade.material, 'COLOR', 'FASADE', { fallback: fasadeFallback });
            this.applyMaterial(fasade.material, 'RESET_COLOR', 'FASADE', { fallback: fasadeFallback });
        };

        const sanitizeFilling = (filling: THREETypes.TObject) => {
            if (!filling) {
                return;
            }

            // Цвет у наполнения есть только у профилей, остальные красятся корпусом
            if (filling.isProfile) {
                this.applyMaterial(filling, 'color', 'COLOR', profileParams);
                this.applyMaterial(filling.isProfile, 'COLOR', 'COLOR', profileParams);
            }

            sanitizeFasade(filling.fasade);
        };

        // Наполнение лежит на всех уровнях вложенности: секция → ячейка → ряд → доп. область
        const walkContainer = (container: THREETypes.TObject) => {
            container?.fillings?.forEach(sanitizeFilling);
            container?.cells?.forEach(walkContainer);
            container?.cellsRows?.forEach(walkContainer);
            container?.extras?.forEach(walkContainer);
        };

        grid.sections.forEach((section: THREETypes.TObject) => {
            walkContainer(section);

            section.fasades?.forEach((door: THREETypes.TObject[]) => door?.forEach(sanitizeFasade));
            section.fasadesDrawers?.forEach(sanitizeFasade);
            section.hiTechProfiles?.forEach(sanitizeFilling);
        });

        // Двери-купе лежат на самом модуле, а не в секциях
        grid.fasades?.forEach((door: THREETypes.TObject[]) => door?.forEach(sanitizeFasade));
    }
}
