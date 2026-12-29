//@ts-nocheck
import { isEcoStraightener, syncEcoStraighteners } from "@/components/UMconstructor/utils/ecoStraighteners"
import { useAppData } from "@/store/appliction/useAppData";
import { useModelState } from "@/store/appliction/useModelState";
import { useEventBus } from "@/store/appliction/useEventBus";
import { useMechanism } from "./Mechanism/useMechanism";
import { useUMEditorContext } from "@/components/UMconstructor/ts/umEngineContext.ts";
import { NO_HINGE_DRILLING_OPTION, NO_LOOPS_OPTION } from "@/components/UMconstructor/ts/modules/OptionsManager.ts";
import { TRootOptionType, TOption, TTotalProps } from "@/types/types";
import { PLASTIC_LEG_HEIGHT } from "@/components/UMconstructor/utils/Const";
import { useExpressions } from "../../../../utils/useExpressions";

const mechanism = useMechanism();
const { expressionsReplace, calculateFromString } = useExpressions();


export const useOptions = ({ withMechanism = true } = {}) => {

    const appData = useAppData();
    const modelState = useModelState();
    const eventBus = useEventBus();
    // Внутри редактора УМ — его модель и стор. Во вложенной сессии (isolated)
    // объекта на сцене нет: 3D не уведомляется, он соберётся из конфига.
    const editor = useUMEditorContext();
    const UM_STORE = editor.store;
    const getCurrentModel = editor.getModel;
    const emitToScene = (...args: any[]) => {
        if (!editor.isolated) eventBus.emit(...args);
    };
    const { weightCalculation, createMeckhanizmList } = mechanism;


    const UNIVERSALE_MODULES = [3954672, 6469966, 9028125, 5168676];
    const NESTANDART_MODULES = [971222, 1814256];
    const NESTANDART_FASADE = [14831];
    const NO_HORIZONT_OPTIONS = [4722965, 5738924];
    const cutOptionsId = [4722787, 4722786];
    const cutOptionsTempSize = 20;
    const LOW_MODULE_MIN_HEIGHT = 150
    const LOW_MODULE_MAX_HEIGHT = 249
    const LOW_MODULE_FORCED_OPTION = [NO_HINGE_DRILLING_OPTION]
    const LOW_MODULE_HIDDEN_OPTIONS = [5738924]
    const LOW_MODULE_HIDDEN_GROUPS = [548, 549]

    // Механизмы модуля — по выбранному объекту сцены; у вложенной сессии его нет.
    const mechanismList = withMechanism && !editor.isolated ? createMeckhanizmList() : [];

    const syncHorizont = (options: any[], props: TTotalProps = modelState.getCurrentModel?.userData?.PROPS) => {
        // Низкий модуль: цоколь в него не помещается при любом наборе опций
        if (isLowModule(props)) {
            UM_STORE.onHorizont = false
            return
        }

        UM_STORE.onHorizont = !options.some(opt => NO_HORIZONT_OPTIONS.includes(+opt.id) && opt.active)
    }

    const isLowModule = (props: TTotalProps) => {
        if (!UNIVERSALE_MODULES.includes(props?.PRODUCT)) return false

        const height = Number(UM_STORE.totalHeight || props?.CONFIG?.SIZE?.height)

        return Number.isFinite(height)
            && height >= LOW_MODULE_MIN_HEIGHT
            && height <= LOW_MODULE_MAX_HEIGHT
    }

    const isLowModuleRestricted = (option: any) =>
        LOW_MODULE_HIDDEN_OPTIONS.includes(+(option?.id ?? option?.ID))
        || LOW_MODULE_HIDDEN_GROUPS.includes(+(option?.group ?? option?.GROUP))

    //  Опции Навесной/Корпус без присадки под петли 
    const isLowModuleLocked = (option: any) => LOW_MODULE_FORCED_OPTION.includes(+(option?.id ?? option?.ID))
        || isLowModuleRestricted(option)


    // Принудительное включение опций Навесной/Корпус без присадки под петли
    const applyLowModuleRules = (options: TOption[], props: TTotalProps) => {
        if (!isLowModule(props)) return

        syncHorizont(options, props)

        const forced = options?.filter(option =>
            LOW_MODULE_FORCED_OPTION.includes(+option.id) && !option.active) ?? []

        if (!forced.length) return
        forced.forEach(option => { option.active = true })
        eventBus.emit("A:SelectModelOption")
    }

    const syncNoLoops = (options: any[]) => {
        UM_STORE.noLoops = !!options?.some(opt => +opt.id === NO_HINGE_DRILLING_OPTION && opt.active)
    }

    const createOptionList = (editorGrid?) => {

        const { PROPS } = getCurrentModel().userData;
        const filtered = filterOptions(PROPS, editorGrid)
        let result = checkExeptionOptionForFasade(filtered, PROPS.CONFIG.OPTIONS)

        syncNoLoops(PROPS.CONFIG.OPTIONS)

        if (mechanismList.length > 0 && !NESTANDART_MODULES.includes(PROPS.PRODUCT)) /** (&& !NESTANDART_MODULES.includes....)  ДЛЯ МАСТЕРА   */ {

            result = [...result, ...mechanismList]
        }

        return {
            props: PROPS.CONFIG.OPTIONS,
            data: result
        }
    }

    const checkActive = (option: TRootOptionType, values: boolean) => {

        const { ID: id, cutSize } = option;

        const { PROPS } = getCurrentModel().userData;
        const { OPTIONS, MECHANISM_TEMP, ID, SHELFQUANT } = PROPS.CONFIG;

        const curOpt = OPTIONS.find(el => el.id == id);
        const curMech = MECHANISM_TEMP.find(el => el.ID == id);
        const isNestandart = NESTANDART_MODULES.includes(ID)

        if (curMech) {

            MECHANISM_TEMP.forEach(mech => {

                if (mech.close === curMech.close && mech.id !== curMech.ID) {
                    mech.active = false;
                }

            });

            PROPS.CONFIG.MECHANISM = values ? id : null
            curMech.active = values;

            emitToScene("A:SelectModelOption")
            if (isNestandart) {
                emitToScene("A:RecountShelfs", { data: SHELFQUANT.current });
            }

        }

        if (!curOpt)
            return;


        // Модуль 150: принудительно включённую опцию выключить нельзя

        if (!values && isLowModule(PROPS) && LOW_MODULE_FORCED_OPTION.includes(+curOpt.id)) {
            return curOpt.active;
        }

        const disabledOptions: typeof OPTIONS = [];

        if (values) {

            OPTIONS.forEach(opt => {

                const commonSection = hasCommonNumbers(opt.section, curOpt.section)

                const checkAvailable =
                    opt.group === curOpt.group &&
                    opt.close === curOpt.close &&
                    commonSection &&
                    opt.id !== curOpt.id ||
                    commonSection &&
                    opt.close === curOpt.close &&
                    opt.id !== curOpt.id


                if (checkAvailable) {

                    if (opt.active) {
                        disabledOptions.push(opt);
                        switch (+opt.id) {
                            case 7250452:   //Деревянная царга
                                delete PROPS.CONFIG.TSARGA
                                break;
                            case 7250589:   //Металлическая царга
                                delete PROPS.CONFIG.TSARGA
                                break;
                            case 5738924:   //Без дна
                                PROPS.CONFIG.BACKWALL = { COLOR: PROPS.CONFIG.MODULE_COLOR, SHOW: true };
                                UM_STORE.noBottom = false
                                break;
                            case NO_HINGE_DRILLING_OPTION:
                                UM_STORE.noLoops = false
                                break
                            case 4722965:   //Навесной
                                UM_STORE.onWallModule = false
                                modelState.createCurrentBackwallData(ID, UM_STORE.onWallModule);
                                break;
                            default:
                                break;
                        }
                    }
                    opt.active = false;
                }
            });

        }


        // Обязательная группа — не снимаем, если эта опция единственная активная
        if (!values && curOpt.close === '1') {
            const groupActives = OPTIONS.filter(opt =>
                opt.close === '1' &&
                opt.active &&
                hasCommonNumbers(opt.section, curOpt.section)
            );
            if (groupActives.length <= 1) {
                return curOpt.active;
            }
        }

        curOpt.active = values;

        if (!values && curOpt.close === '1') {
            checkNecessaryOptions([], OPTIONS)
        }

        switch (+curOpt.id) {
            case 7250452:   //Деревянная царга
                if (curOpt.active) {
                    PROPS.CONFIG.TSARGA = { TYPE: 'wood', COLOR: PROPS.CONFIG.MODULE_COLOR }
                } else
                    delete PROPS.CONFIG.TSARGA
                break;
            case 8390271:
                if (PROPS.CONFIG.eccentricOption)
                    curOpt.active = true;
                break;
            case 7250589:   //Металлическая царга
                if (curOpt.active) {
                    PROPS.CONFIG.TSARGA = { TYPE: 'metal', COLOR: 79065 }
                } else
                    delete PROPS.CONFIG.TSARGA
                break;
            case 4722965:   //Навесной
                UM_STORE.onWallModule = curOpt.active
                modelState.createCurrentBackwallData(ID, UM_STORE.onWallModule);
                let currentBackwallData = modelState.getCurrentBackwallData;

                if (UM_STORE.onWallModule && currentBackwallData.length > 0) {
                    if (!currentBackwallData[0]?.FASADES.includes(PROPS.CONFIG.BACKWALL.COLOR))
                        PROPS.CONFIG.BACKWALL = { COLOR: currentBackwallData[0]?.FASADES?.[0], SHOW: true };
                }

                break;
            case NO_HINGE_DRILLING_OPTION:
                UM_STORE.noLoops = curOpt.active
                break;
            case 5738924:   //Без дна
                if (curOpt.active) {
                    PROPS.CONFIG.BACKWALL = { COLOR: false, SHOW: false };
                    UM_STORE.noBottom = true
                } else {
                    PROPS.CONFIG.BACKWALL = { COLOR: PROPS.CONFIG.MODULE_COLOR, SHOW: true };
                    UM_STORE.noBottom = false
                }
                break;
            default:
                break;
        }

        // Пересчитываем цоколь только если менялась опция, которая им управляет.
        // Безусловный пересчёт затирал ручное переключение тумблера «Цоколь»
        // при клике по любой другой опции

        const horizontAffected = NO_HORIZONT_OPTIONS.includes(+curOpt.id) ||
            disabledOptions.some(opt => NO_HORIZONT_OPTIONS.includes(+opt.id))

        if (horizontAffected) {
            syncHorizont(OPTIONS, PROPS)
        }


        // Ножки и плинтус УМ попадают в сцену и корзину вместе при сохранении редактора.
        if (PROPS.CONFIG.MODULEGRID && PLASTIC_LEG_HEIGHT[+id]) return curOpt.active;

        const optionData = appData.getAppData.OPTION?.[id] ?? {}
        const emittedOption = { ...optionData, ...(option && typeof option === 'object' ? option : {}) }

        emitToScene("A:SelectModelOption", { option: emittedOption, values, disabledOptions })

        //  eventBus.emit("A:SelectModelOption")

        return curOpt.active;
    };

    const syncOptions = (model = getCurrentModel()) => {
        const PROPS = model?.userData?.PROPS as TTotalProps

        // Без тела нет trueSize, по которому считаются CONDITIONS и размер распила
        if (!PROPS?.CONFIG?.OPTIONS?.length || !PROPS.BODY?.userData?.trueSize) {
            return
        }

        checkExeptionOptionForFasade(filterOptions(PROPS), PROPS.CONFIG.OPTIONS, PROPS)
    }

    const checkExeptionOptionForFasade = (options, props, PROPS: TTotalProps = getCurrentModel().userData.PROPS) => {
        const { FASADE_PROPS } = PROPS.CONFIG
        const prepareColorId = FASADE_PROPS.map(el => {
            return el.COLOR
        })

        const result = filterGroups(options, prepareColorId, props, PROPS)

        return result
    }

    const filterOptions = (PROPS: TTotalProps, grid = PROPS.CONFIG.MODULEGRID) => {
        const data = appData.getAppData
        const options = data.OPTION as Record<string | number, TRootOptionType>
        const optGroup = data.OPTIONS_GROUP
        const curOptions = PROPS.CONFIG.OPTIONS

        syncEcoStraighteners(PROPS.PRODUCT, curOptions, options, grid)
        applyLowModuleRules(curOptions, PROPS)

        let filtered = []

        const curOptionsList = curOptions
            .map(el => {
                if (!options[el.id]) return
                const cloneOption = JSON.parse(JSON.stringify(options[el.id]))
                const cutSize = getCutSizeOption(el, cloneOption, PROPS)
                const disabled = checkDisabled(el, PROPS)

                return { ...cloneOption, active: el.active, visible: el.visible, cutSize: cutSize, disabled }
            })
            .filter(Boolean);

        for (const el in optGroup) {


            filtered.push({
                NAME: optGroup[el].NAME,
                CONTANT: curOptionsList.filter(opt => opt.GROUP == el)
            })
        }

        const checkExeption = curOptionsList.filter(el => el.GROUP == null)
        filtered.push({
            NAME: '',
            CONTANT: checkExeption
        })

        filtered = filtered.filter(item => {
            if (item.CONTANT.length > 0) return item

        })

        return filtered
    }

    const filterGroups = (groups, incomingIds, props, PROPS: TTotalProps = getCurrentModel()?.userData?.PROPS) => {
        const idStrs = incomingIds.map(id => id.toString());
        const tmp_active_options = getActiveOptionIds(props)
        const lowModule = isLowModule(PROPS)

        let result = groups.map(group => {
            const contant = group.CONTANT;

            // Проверяем, есть ли в CONTANT хотя бы один элемент с хотя бы одним incomingId в SHOW_ON_FASADE
            const hasMatching = contant.some(item =>
                item.SHOW_ON_FASADE && idStrs.some(idStr => item.SHOW_ON_FASADE.includes(idStr))
            );

            // Маппим CONTANT, создавая новые объекты с обновленным visible
            const modifiedContant = contant.filter(item => item.ID).map(item => {

                // Комплект выбирается по сетке до копирования опций в список.
                if (isEcoStraightener(PROPS.PRODUCT, item.ID)) {
                    return { ...item, disabled: true }
                }

                let shouldBeVisible;
                if (!hasMatching) {
                    // console.log('MATCH', checkAvailable(item))

                    if (checkAvailable(item, PROPS)) {
                        shouldBeVisible = !item.SHOW_ON_FASADE || item.SHOW_ON_FASADE.length === 0;
                    }
                    else {
                        shouldBeVisible = false
                    }

                } else {
                    // Если есть совпадения, видимыми только те, где есть хотя бы один incomingId в SHOW_ON_FASADE
                    // и ID элемента не входит в его собственный SHOW_ON_WITH
                    if (item.SHOW_ON_FASADE && idStrs.some(idStr => item.SHOW_ON_FASADE.includes(idStr))) {
                        const myId = item.ID;
                        const showOnWith = item.SHOW_ON_WITH || [];
                        // Очищаем от trailing \t для корректного сравнения
                        const cleanShowOnWith = showOnWith.map(s => s.replace(/\t$/, ''));
                        shouldBeVisible = !cleanShowOnWith.includes(myId);
                    } else {
                        shouldBeVisible = false;
                    }
                }

                if (props) {
                    const curOptionInConfig = props.find(el => el.id === item.ID)

                    if (curOptionInConfig) {
                        // Зависимость от другой опции: пересчитываем в обе стороны
                        if (!isRequirementMet(item, tmp_active_options)) {
                            shouldBeVisible = false
                        }

                        // Модуль 150: дно и опоры не настраиваются
                        if (lowModule && isLowModuleRestricted(item)) {
                            shouldBeVisible = false
                        }

                        curOptionInConfig.visible = shouldBeVisible

                        if (!shouldBeVisible && curOptionInConfig.active) {
                            curOptionInConfig.active = item.active = false
                            emitToScene("A:SelectModelOption")
                        }


                    } else {
                        return
                    }
                }

                return {
                    ...item,
                    visible: shouldBeVisible
                };
            });


            let visible_contant = modifiedContant.filter(item => item?.visible === true)
            if (visible_contant.length) {
                checkNecessaryOptions(visible_contant, props)
                return {
                    ...group,
                    CONTANT: visible_contant
                };
            }
        });

        return result.filter(item => item);
    }

    //Обязательная установка хотя бы одной опции активной
    const checkNecessaryOptions = (contant: any[], props?: any[]) => {
        if (contant.length > 0) {
            contant.forEach((optionCurrent) => {
                if (optionCurrent.CLOSE_OTHER_OPTIONS === '1') {
                    let closeOptions = []

                    contant.forEach(_item2 => {
                        if (_item2.CLOSE_OTHER_OPTIONS === '1' &&
                            optionCurrent.IBLOCK_SECTION_ID?.[0] !== undefined &&
                            _item2.IBLOCK_SECTION_ID?.[0] === optionCurrent.IBLOCK_SECTION_ID?.[0]) {
                            closeOptions.push(_item2)
                        }
                    });

                    if (!closeOptions.find(item => item.active)) {
                        optionCurrent.active = true
                        if (props) {
                            const curOptionInConfig = props?.find(el => el.id === optionCurrent.ID)
                            curOptionInConfig ? curOptionInConfig.active = optionCurrent.active : false
                        }
                        emitToScene("A:SelectModelOption")
                    }
                }
            })
        }
        else if (props?.length) {
            props.forEach((optionCurrent) => {
                if (optionCurrent.close === '1') {
                    let closeOptions = []

                    props.forEach(_item2 => {
                        if (_item2.close === '1' &&
                            hasCommonNumbers(_item2.section, optionCurrent.section)) {
                            closeOptions.push(_item2)
                        }
                    });

                    if (!closeOptions.find(item => item.active)) {
                        optionCurrent.active = true
                        emitToScene("A:SelectModelOption")
                    }
                }
            })
        }
    }

    const resetGlobal = () => {

        const { PROPS } = getCurrentModel().userData;
        syncOptions()
        PROPS.CONFIG.MECHANISM = null
        PROPS.CONFIG.MECHANISM_TEMP = []

    }

    // Габарит корпуса для условий опций и размера распила. У вложенной сессии
    // 3D-тела нет — габарит из стора редактора.
    const getTrueSize = (PROPS: TTotalProps) => PROPS.BODY?.userData?.trueSize ?? {
        BODY_WIDTH: UM_STORE.totalWidth || PROPS.CONFIG?.SIZE?.width,
        BODY_HEIGHT: UM_STORE.totalHeight || PROPS.CONFIG?.SIZE?.height,
        BODY_DEPTH: UM_STORE.totalDepth || PROPS.CONFIG?.SIZE?.depth,
    }

    const getCutSizeOption = (option, options, PROPS: TTotalProps = getCurrentModel().userData.PROPS) => {

        const { id } = option
        const { BODY_WIDTH, BODY_HEIGHT } = getTrueSize(PROPS)
        const getResult = (param) => { return param * 0.5 - cutOptionsTempSize * 0.5 }


        if (cutOptionsId.includes(parseInt(id))) {
            if (parseInt(id) === 4722787) {
                return getResult(BODY_WIDTH)
            }
            if (parseInt(id) === 4722786) {
                return getResult(BODY_HEIGHT)
            }
        }

        return null

    }

    const checkAvailable = (options: TRootOptionType, PROPS: TTotalProps = getCurrentModel().userData.PROPS) => {

        const { BODY_WIDTH, BODY_HEIGHT } = getTrueSize(PROPS)
        const isNestandartFasade = NESTANDART_FASADE.includes(PROPS.PRODUCT)
        const isConditions = options.CONDITIONS
        if (UNIVERSALE_MODULES.includes(PROPS.PRODUCT)) return true
        if (!isConditions) return true

        const convert = expressionsReplace(isConditions, {
            "#X#": BODY_WIDTH,
            "#Y#": BODY_HEIGHT,
            "#FASADE_HEIGHT_MAX#": isNestandartFasade ? BODY_HEIGHT : 0,
            "#FASADE_HEIGHT_MIN#": isNestandartFasade ? BODY_HEIGHT : 100000
        })

        const converted = calculateFromString(convert)

        return converted

    }

    // Поиск дублей в массивах
    const hasCommonNumbers = (a: number[], b: number[]): boolean => {
        const setA = new Set(a);
        return b.some(num => setA.has(num));
    }

    // Опция с REQUIRED_OPTIONS показывается, только если активна хотя бы одна из перечисленных.
    // Без REQUIRED_OPTIONS ограничения нет
    const isRequirementMet = (option, activeIds: number[]): boolean => {
        if (!option.REQUIRED_OPTIONS?.length) return true
        return option.REQUIRED_OPTIONS.some(id => activeIds.includes(+id))
    }

    // Активные опции из CONFIG.OPTIONS
    const getActiveOptionIds = (props?: any[]): number[] => {
        return props?.filter(item => item.active === true).map(item => +item.id) ?? []
    }

    // Проверка на принудительно отключённые опции
    const checkDisabled = (option: TOption, props: TTotalProps) => {
        if (isLowModule(props) && isLowModuleLocked(option)) return true

        // В старых проектах могла сохраниться блокировка от «Без присадки под петли».
        if (+option.id === NO_LOOPS_OPTION) return false

        return +option.id === 8390271
            ? !!(props.CONFIG.LEFTSIDECOLOR?.COLOR || props.CONFIG.RIGHTSIDECOLOR?.COLOR)
            : option.disabled;
    }


    return { createOptionList, checkActive, resetGlobal, syncOptions }
}
