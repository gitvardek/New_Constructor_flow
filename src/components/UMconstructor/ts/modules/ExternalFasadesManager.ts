//@ts-nocheck

import FasadesManager from "@/components/UMconstructor/ts/modules/FasadesManager.ts";
import * as THREE from "three";
import {
    DrawerFasadeObject,
    FasadeObject,
    FillingObject,
    GridModule,
    LOOPSIDE
} from "@/components/UMconstructor/types/UMtypes.ts";
import { TFasadeProp } from "@/types/types.ts";
import { UM_PARAMS } from "@/components/UMconstructor/utils/Const.ts";

import UMconstructorClass from "@/components/UMconstructor/ts/UMconstructorClass.ts";


type SplitGroup = {
    id: number,
    count: number,
    from: number,
    to: number,
    segments: { height: number, material: TFasadeProp, loopsSide: number | boolean }[],
} | null


const splitOverlap = (fasade: FasadeObject, split: SplitGroup) => {
    const top = Math.min(fasade.position.y + fasade.height, split.to)
    const bottom = Math.max(fasade.position.y, split.from)

    return Math.max(top - bottom, 0)
}

const isSplitContiguous = (group: FasadeObject[], gap: number) => {
    const sorted = group.slice().sort((a, b) => a.position.y - b.position.y)

    return sorted.every((fasade, index) => {
        if (!index) return true

        const prev = sorted[index - 1]
        return fasade.position.y - (prev.position.y + prev.height) <= gap + 1
    })
}

export default class ExternalFasadesManager {
    FASADES_MANAGER: FasadesManager
    scope: UMconstructorClass
    constructor(FASADES_MANAGER: FasadesManager) {
        this.FASADES_MANAGER = FASADES_MANAGER;
        this.scope = this.FASADES_MANAGER.scope;
    }

    calcDrawersFasades(secIndex: number, fillingData: FillingObject = false, grid: GridModule = this.FASADES_MANAGER.scope.UM_STORE.getUMGrid(), ceiling?: number) {

        if (fillingData) {
            if (fillingData.fasade && grid.sections[secIndex].fasadesDrawers) {
                fillingData.fasade.position.y = grid.height - (fillingData.position.y + fillingData.height + fillingData.fasade.manufacturerOffset)

                let drawerInfoId = grid.sections[secIndex].fasadesDrawers.findIndex(item => (
                    item.sec === fillingData.fasade.sec &&
                    item.cell === fillingData.fasade.cell &&
                    item.row === fillingData.fasade.row &&
                    item.extra === fillingData.fasade.extra &&
                    item.item === fillingData.fasade.item
                ))

                grid.sections[secIndex].fasadesDrawers[drawerInfoId] = fillingData.fasade
            }
            else if (fillingData.isProfile && grid.sections[secIndex].hiTechProfiles) {
                let profileInfoId = grid.sections[secIndex].hiTechProfiles?.findIndex(item => (
                    item.sec === fillingData.sec &&
                    item.cell === fillingData.cell &&
                    item.row === fillingData.row &&
                    item.extra === fillingData.extra &&
                    item.id === fillingData.id
                ))
                grid.sections[secIndex].hiTechProfiles[profileInfoId] = fillingData
            }
        }

        const leftWidth = grid.leftWallThickness || grid.moduleThickness;
        const rightWidth = grid.rightWallThickness || grid.moduleThickness;
        const currentSection = grid.sections[secIndex];
        const correctSectionFasadeWidth =
            grid.sections.length > 1 ?
                secIndex > 0 && secIndex < grid.sections.length - 1 ? currentSection.width + grid.moduleThickness - 4 :
                    currentSection.width + ((secIndex == 0 ? leftWidth : rightWidth) - 2) + (grid.moduleThickness / 2 - 2) :
                grid.width - 4;


        let baseFasade = grid.sections[secIndex]?.fasades?.[0]?.find(item => !item.manufacturerOffset)

        if (!baseFasade) {
            const PROPS = this.FASADES_MANAGER.scope.UM_STORE.getUMData();

            let FASADE_PROPS = PROPS.CONFIG.FASADE_PROPS[0];
            if (!FASADE_PROPS) {
                this.scope.BUILDER.filters.filterFasadePosition(PROPS.CONFIG, this.scope.APP.CATALOG.PRODUCTS[PROPS.PRODUCT]);
                FASADE_PROPS = PROPS.CONFIG.FASADE_PROPS[0];
            }

            const FASADE = this.FASADES_MANAGER.getFasadePosition(FASADE_PROPS.POSITION);

            const width = currentSection.fasades[0]?.[0] ? Math.floor(currentSection.fasades[0][0].width / 2 - 2) :
                grid.sections.length === 1 ? grid.width - 4 :
                    (secIndex > 0 && secIndex < grid.sections.length - 1) ? currentSection.width + grid.moduleThickness - 4 :
                        currentSection.width + ((secIndex == 0 ? leftWidth : rightWidth) - 2) + (grid.moduleThickness / 2 - 2);

            let startX = secIndex > 0 ? currentSection.position.x - currentSection.width / 2 - grid.moduleThickness / 2 + 2 : FASADE.POSITION_X;

            let newDoorPosition = new THREE.Vector2(startX, grid.isRestrictedModule ? FASADE.POSITION_Y : grid.horizont + 2);
            baseFasade = <FasadeObject>{
                id: 1,
                width,
                height: grid.height - grid.horizont - 4,
                position: newDoorPosition,
                type: "fasade",
                material: <TFasadeProp>{
                    ...FASADE_PROPS,
                },
            };
            let fasadeMinMax = this.FASADES_MANAGER.getFasadePositionMinMax(baseFasade);
            baseFasade = Object.assign(baseFasade, fasadeMinMax);
            baseFasade.loopsSide = LOOPSIDE['none']
        }

        if (baseFasade.minY === undefined) {
            let fasadeMinMax = this.FASADES_MANAGER.getFasadePositionMinMax(baseFasade);
            baseFasade = Object.assign(baseFasade, fasadeMinMax);
        }

        let baseFasade2 = grid.sections[secIndex].fasades[1]?.find(item => !item.manufacturerOffset)
        if (baseFasade2 && baseFasade2.minY === undefined) {
            let fasadeMinMax = this.FASADES_MANAGER.getFasadePositionMinMax(baseFasade2);
            baseFasade2 = Object.assign(baseFasade2, fasadeMinMax);
        }


        let fasadesDrawers = grid.sections[secIndex].fasadesDrawers || []

        let baseDrawerFasade = fasadesDrawers[0]

        // Промежуточные фасады в двери появляются от внешних ящиков и от хай-тек профилей
        const hasFasadeSplitters = !!(fasadesDrawers.length || grid.sections[secIndex].hiTechProfiles?.length)

        const prevSegments = (grid.sections[secIndex].fasades ?? []).map(door => {
            if (!door?.length) return []

            // Пересборка создаёт фасады клонированием baseFasade
            const describe = (group: FasadeObject[]) => {
                const sorted = group.slice().sort((a, b) => a.position.y - b.position.y)
                const last = sorted[sorted.length - 1]

                return {
                    count: sorted.length,
                    from: sorted[0].position.y,
                    to: last.position.y + last.height,
                    segments: sorted.map(fasade => ({
                        height: fasade.height,
                        material: fasade.material,
                        loopsSide: fasade.loopsSide,
                    })),
                }
            }

            const marked = door.filter(fasade => fasade?.splitGroup)

            if (marked.length) {

                const ids = [...new Set(marked.map(fasade => fasade.splitGroup))]

                const groups = ids
                    .map(id => marked.filter(fasade => fasade.splitGroup === id))
                    .filter(group => group.length > 1)
                    .map(group => ({ id: group[0].splitGroup, ...describe(group) }))

                if (groups.length) return groups
            }

            if (marked.length === 0 && door.length > 1 && !hasFasadeSplitters) {
                const id = Date.now()
                door.forEach(fasade => { fasade.splitGroup = id })
                return [{ id, ...describe(door) }]
            }

            return []
        })

        this.liftStackAboveBottom(secIndex, grid, ceiling)

        let fasadesList = this.calcDrawersFasadesPositons(secIndex, grid) || []


        grid.sections[secIndex].fasades[0] = []
        if (grid.sections[secIndex].fasades[1])
            grid.sections[secIndex].fasades[1] = []

        grid.sections[secIndex].fasadesDrawers = fasadesDrawers.sort((a, b) => a.position.y - b.position.y)

        let drawerIndex = 0
        fasadesList = fasadesList.filter((item) => {
            return item.type != "profile"
        })

        fasadesList.forEach((item, index) => {

            switch (item.type) {
                case "drawer":
                    let drawerFasade = fasadesDrawers[drawerIndex]
                    let filling = this.scope.FILLINGS.getFillingObject({
                        grid,
                        sec: drawerFasade.sec,
                        cell: drawerFasade.cell,
                        row: drawerFasade.row,
                        extra: drawerFasade.extra,
                        item: drawerFasade.item - 1,
                    });

                    drawerFasade.id = index + 1
                    drawerFasade.width = correctSectionFasadeWidth
                    drawerFasade.position.x = baseFasade.position.x

                    if (filling)
                        filling.fasade = drawerFasade

                    drawerIndex += 1
                    break;
                case "fasade":
                    let fasadeClone = Object.assign(<FasadeObject>{}, baseFasade)
                    delete fasadeClone.splitGroup
                    fasadeClone.id = index + 1
                    fasadeClone.height = item.height
                    fasadeClone.material = { ...baseFasade.material }
                    fasadeClone.material.HANDLES = { ...fasadeClone.material.HANDLES }

                    fasadeClone.position = new THREE.Vector2(baseFasade.position.x, item.y)

                    if (fasadeClone.height < fasadeClone.minY || fasadeClone.width < fasadeClone.minX)
                        fasadeClone.error = true
                    else
                        delete fasadeClone.error;

                    grid.sections[secIndex].fasades[0].push(fasadeClone)

                    if (baseFasade2) {
                        let fasadeClone2 = Object.assign(<FasadeObject>{}, fasadeClone)
                        fasadeClone2.position = new THREE.Vector2(baseFasade2.position.x, item.y)
                        fasadeClone2.material = { ...fasadeClone.material }
                        fasadeClone2.material.HANDLES = { ...fasadeClone2.material.HANDLES }
                        fasadeClone2.loopsSide = baseFasade2.loopsSide

                        grid.sections[secIndex].fasades[1].push(Object.assign(<FasadeObject>{}, fasadeClone2))
                    }
                    break
                default:
                    break;
            }
        })
        this.restoreFasadeSegments(grid.sections[secIndex].fasades, prevSegments, grid)
        this.renumberSectionFasades(secIndex, grid)
        this.FASADES_MANAGER.scope.LOOPS.calcLoops(secIndex, grid)
    };

    static readonly MIN_SPLIT_HEIGHT = 784

    // Возвращает ручное разделение фасада, потерянное при пересборке списка:
    // делит самый высокий сегмент пополам, пока их число не совпадёт с прежним.
    // Деление прекращается, если половина окажется ниже минимально допустимой высоты
    restoreFasadeSegments(fasades: FasadeObject[][], prevSegments: SplitGroup[][], grid: GridModule) {
        if (!fasades?.length) return

        fasades.forEach((door, doorIndex) => {
            const splits = prevSegments[doorIndex] ?? []
            if (!door?.length || !splits.length) return

            splits.forEach(split => this.restoreSplitGroup(door, split, grid))

        })
    };

    private restoreSplitGroup(door: FasadeObject[], split: SplitGroup, grid: GridModule) {
        const gap = grid.isSlidingDoors ? 0 : 4

        const minSplitHeight = ExternalFasadesManager.MIN_SPLIT_HEIGHT

        // Пересборка сохранила часть сегментов группы — восстанавливаем остальные.
        // Считаем каждый раз заново: сегменты группы могли не сохраниться совсем
        const groupSegments = () => door.filter(fasade => fasade.splitGroup === split.id)

        const separated = groupSegments()
        if (separated.length > 1 && !isSplitContiguous(separated, gap)) {
            separated.forEach(fasade => delete fasade.splitGroup)
            return
        }

        while (groupSegments().length < split.count) {
            const group = groupSegments()

            // Пока сегменты группы есть — делим самый высокий из них. Если пересборка
            // не сохранила ни одного, ищем область, на которой разделение было раньше
            let segment = group.length ? group[0] : door[0]

            if (group.length)
                group.forEach(fasade => { if (fasade.height > segment.height) segment = fasade })
            else
                door.forEach(fasade => {
                    if (splitOverlap(fasade, split) > splitOverlap(segment, split)) segment = fasade
                })

            const index = door.indexOf(segment)
            const half = Math.floor((segment.height - gap) / 2)

            // Делим, только если разделение поместится по суммарной высоте
            if (segment.height < minSplitHeight) break
            if (half < (segment.minY ?? 0)) break

            segment.splitGroup = split.id

            const delta = segment.height - half * 2 - gap
            segment.height = half + delta

            const nextY = segment.position.y + gap + segment.height

            const clone = <FasadeObject>{
                ...segment,
                height: half,
                position: grid.isSlidingDoors
                    ? new THREE.Vector3(segment.position.x, nextY, segment.position.z)
                    : new THREE.Vector2(segment.position.x, nextY),
                material: { ...segment.material, HANDLES: { ...segment.material.HANDLES } },
            }

            door.splice(index + 1, 0, clone)
        }

        const group = groupSegments().sort((a, b) => a.position.y - b.position.y)
        const totalHeight = group.reduce((sum, fasade) => sum + fasade.height, 0)
            + gap * (group.length - 1)

        // Сохраняем ручные размеры снизу вверх. Верхний сегмент занимает остаток.
        const lastHeight = totalHeight - split.segments.slice(0, -1)
            .reduce((sum, saved) => sum + saved.height + gap, 0)
        const restoreHeights = group.length === split.count && lastHeight >= (group[group.length - 1].minY ?? 0)
        let y = group[0]?.position.y
        group.forEach((fasade, index) => {
            const saved = split.segments[index]
            fasade.material = saved.material
            fasade.loopsSide = saved.loopsSide
            if (restoreHeights) {
                fasade.position.y = y
                fasade.height = index === group.length - 1 ? lastHeight : saved.height
                y += fasade.height + gap
            }
        })

        // Условия не сошлись: сегментов меньше пары или суммарная высота ниже
        // допустимой — идентификатор снимается, дальше фасад ведёт себя как обычный.
        // Обратно он не вернётся: в следующий раз группы в двери уже не будет
        if (group.length < 2 || totalHeight < minSplitHeight) {
            const first = group[0]

            if (first) {
                first.height = totalHeight
                group.slice(1).forEach(fasade => door.splice(door.indexOf(fasade), 1))
            }

            group.forEach(fasade => delete fasade.splitGroup)
        }
    };

    calcDrawersFasadesPositons(secIndex: number, _grid: GridModule) {
        const fasadeList = []
        const { CONFIG } = this.FASADES_MANAGER.scope.UM_STORE.getUMData()
        const grid = _grid || this.FASADES_MANAGER.scope.UM_STORE.getUMGrid()

        // let moduleThickness = grid.moduleThickness || 18
        // moduleThickness = !grid.horizont ? -2 : moduleThickness - 2

        //Ящики с фасадами
        const BOX_FASADE = grid.sections[secIndex].fasadesDrawers || []
        const HI_TECH_PROFILES = grid.sections[secIndex].hiTechProfiles || []

        const boxesArray = []
        BOX_FASADE.forEach((box, box_key) => {
            if (!box.position) {
                box.position = new THREE.Vector3()
            }
            boxesArray.push(box)
        })

        HI_TECH_PROFILES.forEach((_profile, box_key) => {
            let profile = Object.assign(<FillingObject>{}, _profile)
            if (!profile.position) {
                profile.position = new THREE.Vector3()
            }
            else {
                profile.position = {
                    x: profile.position.x,
                    y: grid.height - (profile.position.y + profile.height + profile.isProfile.manufacturerOffset)
                }
            }
            boxesArray.push(profile)
        })

        const sortedBoxesByIncrease = boxesArray.sort((a, b) => a.position.y - b.position.y)

        let fasadePosition = this.FASADES_MANAGER.getFasadePosition(this.FASADES_MANAGER.scope.APP.CATALOG.PRODUCTS[grid.productID].FASADE_POSITION[0])
        if (!fasadePosition)
            return

        const otstup = UM_PARAMS.FASADES_MIN_GAP

        let fullFasadelSize = fasadePosition.FASADE_HEIGHT
        let bottomFasadePosition = grid.horizont + 2
        const firstFasadePosition = bottomFasadePosition

        if (!sortedBoxesByIncrease.length) {
            fasadeList.push({
                y: Math.floor(firstFasadePosition),
                height: Math.floor(fullFasadelSize),
                type: "fasade",
            })

            return fasadeList
        }

        const firstBox = sortedBoxesByIncrease[0] //нижний ящик
        if ((firstBox.position.y - (firstBox.isProfile ? 0 : otstup)) > bottomFasadePosition) {
            let firstFasadeSize = Math.abs(firstBox.position.y - (firstBox.isProfile ? 0 : otstup) - bottomFasadePosition)

            if (firstFasadeSize > 200) {
                fasadeList.push({
                    y: firstFasadePosition,
                    height: Math.floor(firstFasadeSize),
                    type: "fasade",
                })
            }

            fullFasadelSize = fullFasadelSize - firstFasadeSize - (firstBox.isProfile ? 0 : otstup)
            bottomFasadePosition = bottomFasadePosition + firstFasadeSize + (firstBox.isProfile ? 0 : otstup)
        }

        for (let index = 0; index < sortedBoxesByIncrease.length; index++) {
            let box = sortedBoxesByIncrease[index]

            if (!box.position?.y) {
                box.position = new THREE.Vector3()
            }

            const boxFasadeHeight = box.isProfile?.isBottomHiTechProfile
                ? 0
                : box.isProfile && box.isProfile.offsetFasades ? box.isProfile.offsetFasades : box.height

            fasadeList.push({
                y: Math.floor(bottomFasadePosition),
                height: Math.floor(boxFasadeHeight),
                type: box.isProfile ? "profile" : "drawer",
            })

            const topBox = sortedBoxesByIncrease[index + 1]
            let upperFasadeSize = false

            // Зазор нужен между двумя фасадами; к профилю фасад примыкает вплотную,
            // он для того и стоит. Промежуточный фасад зажат между box и topBox, так
            // что снизу его отбивает один зазор, сверху — другой
            const gapOverBox = box.isProfile ? 0 : otstup
            const gapUnderTopBox = topBox ? (topBox.isProfile ? 0 : otstup) : gapOverBox

            fullFasadelSize = fullFasadelSize - boxFasadeHeight - gapOverBox
            bottomFasadePosition = bottomFasadePosition + boxFasadeHeight + gapOverBox

            //Условие для нижней планки
            if (topBox) {
                upperFasadeSize = Math.abs(topBox.position.y - bottomFasadePosition) - gapUnderTopBox
            } else {
                upperFasadeSize = Math.abs(this.FASADES_MANAGER.scope.UM_STORE.totalHeight - 2 - bottomFasadePosition)
            }

            if (upperFasadeSize > 200)
                fasadeList.push({
                    y: Math.floor(bottomFasadePosition),
                    height: Math.floor(upperFasadeSize),
                    type: "fasade",
                })

            //Если между ящиками расстояние <= 4мм, то туда фасад не нужен, НО если информациб об этом "фасаде" не положить - сломется
            //логика приложения. Поэтому, если у нас такой промежуток есть, то мы кладём его размер и позицию, но не смещаем её и не уменьшаем\
            //общий фасад, тогда фасады отобразятся корректно.
            if (upperFasadeSize > 0) {
                fullFasadelSize = fullFasadelSize - upperFasadeSize - gapUnderTopBox
                bottomFasadePosition = bottomFasadePosition + upperFasadeSize + gapUnderTopBox
            } else if (topBox) {
                fullFasadelSize = fullFasadelSize - (topBox.position.y - bottomFasadePosition)
                bottomFasadePosition = topBox.position.y
            }
        }

        if (fullFasadelSize >= this.FASADES_MANAGER.scope.CONST.MIN_FASADE_HEIGHT)
            fasadeList.push({
                y: Math.floor(bottomFasadePosition),
                height: Math.floor(fullFasadelSize),
                type: "fasade",
            })

        return fasadeList
    }

    // Верх двери секции — потолок для стека фасадов (та же величина, по которой
    // раскладывает calcDrawersFasadesPositons).
    doorTop(grid: GridModule): number {
        const product = this.scope.APP.CATALOG.PRODUCTS[grid.productID]
        const fasadePosition = this.FASADES_MANAGER.getFasadePosition(product?.FASADE_POSITION?.[0], grid)

        return grid.horizont + 2 + (fasadePosition?.FASADE_HEIGHT || grid.height - grid.horizont - 4)
    };

    // Стек фасадов ящиков секции снизу вверх.
    private drawerStack(secIndex: number, grid: GridModule): DrawerFasadeObject[] {
        return (grid.sections?.[secIndex]?.fasadesDrawers ?? [])
            .filter(item => item?.position)
            .sort((a, b) => a.position.y - b.position.y)
    };

    // Высота, до которой фасад может вырасти ВВЕРХ, не двигая тело: до нижней
    // границы следующего ящика с зазором FASADES_MIN_GAP, у верхнего — до верха
    // двери. Профили хай-тек здесь не учитываются — их разводит раскладка стека.
    maxDrawerFasadeHeight(fasade: DrawerFasadeObject, secIndex: number, grid: GridModule): number {
        const above = this.drawerStack(secIndex, grid).find(item => item.position.y > fasade.position.y)

        if (above) {
            return above.position.y - fasade.position.y - UM_PARAMS.FASADES_MIN_GAP
        }

        return this.doorTop(grid) - fasade.position.y
    };

    // Рост фасада: сначала вверх в свободное место над ним, остаток — вниз вместе
    // с телом ящика, нижние ящики при этом уезжают каскадом до низа двери.
    // Уменьшение тело не двигает: низ фасада привязан к телу, фасад просто ниже.
    // Возвращает фактически применённую высоту (может быть меньше запрошенной).
    applyDrawerFasadeHeight(fasade: DrawerFasadeObject, newHeight: number, secIndex: number, grid: GridModule): number {
        const growth = newHeight - fasade.height

        if (growth <= 0) {
            fasade.height = newHeight
            return newHeight
        }

        const gap = UM_PARAMS.FASADES_MIN_GAP
        const stack = this.drawerStack(secIndex, grid)
        const index = stack.findIndex(item => this.isSameDrawerFasade(item, fasade))

        // Свободное место сверху выбираем первым — тело остаётся на месте
        const up = Math.max(this.maxDrawerFasadeHeight(fasade, secIndex, grid) - fasade.height, 0)
        const grownUp = Math.min(growth, up)

        // Вниз — до низа двери, но каждому нижнему ящику нужен свой фасад и зазор
        let reserved = grid.horizont + 2
        for (let i = index - 1; i >= 0; i--) {
            reserved += stack[i].height + gap
        }

        const grownDown = Math.min(growth - grownUp, Math.max(fasade.position.y - reserved, 0))

        fasade.height += grownUp + grownDown

        if (grownDown > 0) {
            this.shiftDrawerDown(fasade, grownDown, grid)

            // Нижние соседи освобождают место ровно настолько, насколько на них налезли
            let limit = fasade.position.y - gap
            for (let i = index - 1; i >= 0; i--) {
                const overlap = (stack[i].position.y + stack[i].height) - limit

                if (overlap <= 0) {
                    break
                }

                this.shiftDrawerDown(stack[i], overlap, grid)
                limit = stack[i].position.y - gap
            }
        }

        return fasade.height
    };

    // После saveUMGrid фасад может прийти другой копией — сверяем по координатам
    private isSameDrawerFasade(item: DrawerFasadeObject, fasade: DrawerFasadeObject): boolean {
        return item === fasade || (
            item.sec === fasade.sec &&
            item.cell === fasade.cell &&
            item.row === fasade.row &&
            item.extra === fasade.extra &&
            item.item === fasade.item
        )
    };

    // Опускает ящик на delta: position.y тела отсчитывается от потолка, позиция
    // фасада — от дна, поэтому знаки противоположны
    private shiftDrawerDown(fasade: DrawerFasadeObject, delta: number, grid: GridModule) {
        const section = grid.sections?.[fasade.sec]
        const cell = section?.cells?.[fasade.cell]
        const row = cell?.cellsRows?.[fasade.row]
        const extra = row?.extras?.[fasade.extra]
        const container = extra || row || cell || section

        const filling = container?.fillings?.[fasade.item - 1]

        fasade.position.y -= delta

        if (!filling?.position) {
            return
        }

        filling.position.y += delta

        if (filling.distances) {
            filling.distances.top += delta
            filling.distances.bottom -= delta
        }

        // Вложенные ящики едут вместе с внешним; delta там считается вверх
        this.scope.FILLINGS.drawers.moveLinkedInnerDrawers(container, filling, -delta)
    };

    // Тела стопки секции: ящики с фасадами и хай-тек профили. Тело ящика ищем так же,
    // как calcDrawersFasades: фасад может принадлежать наполнению вложенной ячейки,
    // а не самой секции
    private stackBodies(secIndex: number, grid: GridModule): FillingObject[] {
        const section = grid.sections?.[secIndex]
        const bodies = []

        const collect = (body) => {
            if (body?.position && !bodies.includes(body)) {
                bodies.push(body)
            }
        }

        section?.fasadesDrawers?.forEach(fasade => {
            collect(this.scope.FILLINGS.getFillingObject({
                grid,
                sec: fasade.sec ?? secIndex,
                cell: fasade.cell,
                row: fasade.row,
                extra: fasade.extra,
                item: fasade.item - 1,
            }) ?? section?.fillings?.find(filling => filling.id === fasade.item))
        })

        section?.hiTechProfiles?.forEach(profile => {
            const twin = this.scope.FILLINGS.getFillingObject({
                grid,
                sec: profile.sec ?? secIndex,
                cell: profile.cell,
                row: profile.row,
                extra: profile.extra,
                item: profile.id - 1,
            })

            collect(twin?.isProfile && twin.id === profile.id ? twin : profile)
        })

        return bodies
    };

    // Деталь в координатах фасадов — тех, что раскладывает calcDrawersFasadesPositons.
    // В координатах тел те же промежутки выглядят иначе: фасад выше тела и свисает ниже
    // него на manufacturerOffset, поэтому стоящие вплотную ящики разнесены там на полсотни
    // миллиметров, и стопка ошибочно разрывается по первому же ящику
    private fasadeBox(body, grid: GridModule): { y: number, height: number } {
        if (body.isProfile) {
            return {
                y: grid.height - (body.position.y + body.height + (body.isProfile.manufacturerOffset || 0)),
                height: body.isProfile.isBottomHiTechProfile ? 0 : (body.isProfile.offsetFasades || body.height),
            }
        }

        return {
            y: body.fasade?.position?.y ?? grid.height - (body.position.y + body.height),
            height: body.fasade?.height ?? body.height,
        }
    };

    // Применяет посчитанные сдвиги к телам стопки и пересчитывает позиции фасадов.
    // floorDelta — насколько уехал пол (цоколь): до потолка секции стало ближе ровно
    // на сдвиг, до пола — на разницу сдвига и цоколя
    private applyStackShifts(
        secIndex: number,
        grid: GridModule,
        sorted: FillingObject[],
        shiftOf: Map<FillingObject, number>,
        floorDelta: number = 0,
    ) {
        const section = grid.sections?.[secIndex]

        // После saveUMGrid fillings[].fasade, hiTechProfiles и fasadesDrawers могут быть
        // как одним объектом, так и разными копиями — двигаем каждый объект ровно один раз
        const moved = new Set()
        const moveBody = (body, shift: number) => {
            if (!body?.position || moved.has(body)) {
                return
            }
            moved.add(body)

            // Тела живут в системе сверху вниз, поэтому подъём — это вычитание
            body.position.y -= shift
            if (body.distances) {
                body.distances.top -= shift
                body.distances.bottom += shift - floorDelta
            }
        }

        sorted.forEach(body => moveBody(body, shiftOf.get(body)))

        // На живой сетке профиль в hiTechProfiles и в fillings — один объект, после
        // saveUMGrid это копии: догоняем по id, иначе списки разъедутся
        section?.hiTechProfiles?.forEach(profile => {
            const twin = sorted.find(body => body.isProfile && body.id === profile.id)

            if (twin) {
                moveBody(profile, shiftOf.get(twin))
            }
        })

        // Позицию фасада пересчитываем от тела — единственного источника истины
        const placeFasade = (fasade, body) => {
            if (!fasade?.position || !body?.position) {
                return
            }
            fasade.position.y = grid.height - (body.position.y + body.height + fasade.manufacturerOffset)
        }

        sorted.forEach(body => placeFasade(body.fasade, body))
        section?.fasadesDrawers?.forEach(fasade => {
            const body = sorted.find(item => item.id === fasade.item)
            placeFasade(fasade, body)
        })
    };

    // Поднимает стопку так, чтобы нижний фасад ящика не уходил под низ модуля: с опцией
    // «Без дна» низ области совпадает с краем модуля, и фасад свисает наружу.
    // Поднимается только то, чему не хватает места: верхнюю деталь двигает лишь сосед
    // снизу, иначе хай-тек профиль, и так стоящий у потолка, уезжал за габарит модуля
    // на каждом пересчёте фасадов
    liftStackAboveBottom(secIndex: number, grid: GridModule, ceiling = grid.height - 2) {
        const OTSTUP = UM_PARAMS.FASADES_MIN_GAP
        const floor = (grid.horizont ?? 0) + 2

        const drawerFasades = grid.sections?.[secIndex]?.fasadesDrawers ?? []
        if (!drawerFasades.length) return

        const lowest = Math.min(...drawerFasades.map(fasade => fasade.position?.y ?? 0))
        if (lowest >= floor) return

        const bodies = this.stackBodies(secIndex, grid)
        if (!bodies.length) return

        const sorted = bodies.slice().sort((a, b) => this.fasadeBox(a, grid).y - this.fasadeBox(b, grid).y)
        const boxes = sorted.map(body => this.fasadeBox(body, grid))

        // Зазор нужен между фасадами ящиков; к профилю фасад примыкает вплотную
        // (так же считает calcDrawersFasadesPositons)
        const gapBelow = (index: number) => sorted[index].isProfile || sorted[index - 1].isProfile ? 0 : OTSTUP

        // Снизу вверх: нижняя деталь встаёт на пол, каждая следующая отступает от соседа
        const target = boxes.map(box => box.y)
        for (let i = 0; i < target.length; i++) {
            const limit = i === 0 ? floor : target[i - 1] + boxes[i - 1].height + gapBelow(i)

            target[i] = Math.max(target[i], limit)
        }

        // Сверху вниз: выше потолка подниматься некуда. Ниже исходной позиции не опускаем —
        // это подъём, а не перераскладка: деталь, уже стоящая у потолка, остаётся на месте
        for (let i = target.length - 1; i >= 0; i--) {
            const limit = i === target.length - 1
                ? ceiling - boxes[i].height
                : target[i + 1] - gapBelow(i + 1) - boxes[i].height

            target[i] = Math.max(Math.min(target[i], limit), boxes[i].y)
        }

        const shiftOf = new Map()
        sorted.forEach((body, index) => {
            shiftOf.set(body, target[index] - boxes[index].y)
        })

        this.applyStackShifts(secIndex, grid, sorted, shiftOf)
    };

    renumberSectionFasades(secIndex: number, grid: GridModule) {
        const section = grid.sections?.[secIndex]
        if (!section) {
            return
        }

        const drawerFasades = (section.fasadesDrawers ?? []).filter(fasade => fasade?.position)
        const doors = (section.fasades ?? []).filter(door => door?.length)

        if (!doors.length) {
            drawerFasades.slice()
                .sort((a, b) => a.position.y - b.position.y)
                .forEach((fasade, index) => { fasade.id = index + 1 })
        }
        else {
            doors.forEach((door, doorIndex) => {
                // В старых сетках фасад ящика мог лежать и внутри двери — тот же объект
                // не должен попасть в список дважды, иначе счёт уедет
                const ordered = [...drawerFasades, ...door]
                    .filter((fasade, index, list) => fasade?.position && list.indexOf(fasade) === index)
                    .sort((a, b) => a.position.y - b.position.y)

                ordered.forEach((fasade, index) => {
                    // Фасады ящиков общие для всех дверей: их номера берём по первой двери,
                    // иначе вторая переписала бы их своей раскладкой
                    if (doorIndex > 0 && drawerFasades.includes(fasade)) {
                        return
                    }

                    fasade.id = index + 1
                })
            })
        }

        // После saveUMGrid fillings[].fasade — уже копия, а не тот же объект, что лежит
        // в fasadesDrawers (заново их связывает только calcDrawersFasades). В корзину
        // номер фасада ящика уходит именно из копии — PATH в SECTIONSFILLING, — поэтому
        // проставляем его и там, иначе PATH расходится с id фасада
        drawerFasades.forEach(fasade => {
            const filling = this.scope.FILLINGS.getFillingObject({
                grid,
                sec: fasade.sec ?? secIndex,
                cell: fasade.cell,
                row: fasade.row,
                extra: fasade.extra,
                item: fasade.item - 1,
            })

            if (filling?.fasade && filling.fasade !== fasade) {
                filling.fasade.id = fasade.id
            }
        })
    };

    shiftStackWithHorizont(secIndex: number, delta: number, grid: GridModule) {
        if (!delta) {
            return
        }

        const OTSTUP = UM_PARAMS.FASADES_MIN_GAP

        const bodies = this.stackBodies(secIndex, grid)

        if (!bodies.length) {
            return
        }

        const sorted = bodies.slice().sort((a, b) => this.fasadeBox(a, grid).y - this.fasadeBox(b, grid).y)
        const boxes = sorted.map(body => this.fasadeBox(body, grid))

        // Пол поднимается вместе с цоколем, потолок фасадной зоны от цоколя не зависит.
        // grid.horizont на этот момент ещё старый — новый выставляется после сдвига
        const floor = (grid.horizont ?? 0) + delta + 2
        const ceiling = grid.height - 2

        // Сначала уносим всю стопку за полом: расстояние до цоколя у каждого ящика
        // сохраняется. Дальше двумя проходами загоняем её в фасадную зону
        const target = boxes.map((box, index) => box.y + (sorted[index].isProfile ? 0 : delta))

        // Сверху вниз: выше потолка подниматься некуда, и каждый нижний уступает соседу.
        // Этот проход и забирает недостающие миллиметры из промежутков внутри стопки —
        // раньше их никто не отдавал, и забитый под завязку модуль не двигался вовсе
        for (let i = target.length - 1; i >= 0; i--) {
            const limit = i === target.length - 1
                ? ceiling - boxes[i].height
                : target[i + 1] - OTSTUP - boxes[i].height

            target[i] = Math.min(target[i], limit)
        }

        // Снизу вверх: ниже пола опускаться некуда, и каждый верхний уступает соседу
        for (let i = 0; i < target.length; i++) {
            const limit = i === 0
                ? floor
                : target[i - 1] + boxes[i - 1].height + OTSTUP

            target[i] = Math.max(target[i], limit)
        }

        // Сдвиг у каждой детали свой: у одних сохранилось расстояние до пола, у других
        // его срезал потолок
        const shiftOf = new Map()
        sorted.forEach((body, index) => {
            shiftOf.set(body, target[index] - boxes[index].y)
        })

        this.applyStackShifts(secIndex, grid, sorted, shiftOf, delta)
    };
}
