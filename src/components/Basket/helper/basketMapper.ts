//@ts-nocheck
import { PACKAGE_ENABLED } from "@/config/featureFlags";
import LoopsManager from "@/components/UMconstructor/ts/modules/LoopsManager.ts";
import { NO_HINGE_DRILLING_OPTION, NO_LOOPS_OPTION } from "@/components/UMconstructor/ts/modules/OptionsManager.ts";
import { IBasket, IBasketFacade } from "@/types/basket";
import { TTotalProps } from "@/types/types";
import { EMPTY_PLINTH_ID, UM_PARAMS } from "@/components/UMconstructor/utils/Const";
import { useAppData } from "@/store/appliction/useAppData"
import { useRoomOptions } from "@/components/left-menu/option/roomOptions/useRoomOptons";
import { useRoomContantData } from '@/store/appliction/useRoomContantData'
import { useBasketStorage } from '@/store/appStore/basket/useBasketStorage'
import { useModelState } from "@/store/appliction/useModelState"
import { getWardrobeAngledShelfLength, getWardrobeShelfDepth, getWardrobeShelfThickness, getWardrobeFillingWidth, getWardrobeProfilePositionY, migrateWardrobeGrid } from "@/components/UMconstructor/wardrobe/WardrobeSystem"
import { getCabinetHeight, getCabinetWidth } from "@/components/UMconstructor/cabinet/CabinetSystem"
import { WARDROBE_PROFILE_DEPTH } from "@/Application/F-wardrobeData"
import { isDrawersEnabled } from "@/components/right-menu/customiser-pages/DrawerRightPage/domain/drawers"
import { getTabletopCutServiceId } from "@/ConstructorTabletop/tabletopServices"

const appDataStore = useAppData();
const modelState = useModelState();
const emptyTableTopId = 69919
const tableTopLengthDefault = 3000
const CORNER_CABINET_IDS = [2106690, 5766313, 10252974, 11451643, 11451679]

function createFacadeProps(objProps: any): IBasketFacade[] {
  const isStandardModule = !objProps.CONFIG.SECTIONS && !objProps.CONFIG.WARDROBEGRID;

  return objProps.CONFIG.FASADE_PROPS
    ? objProps.CONFIG.FASADE_PROPS.map((fp: any, index: number) => {
      fp ??= {};

      const trueSize = objProps.FASADE?.[index]?.object?.userData?.trueSize;
      const result: any = {};

      // Добавляем свойства только если они имеют значения
      if (fp.COLOR != null) result.COLOR = fp.COLOR;
      if (fp.MILLING != null) result.MILLING = fp.MILLING;
      if (fp.PALETTE != null) result.PALETTE = fp.PALETTE;
      if (fp.SHOWCASE != null) result.SHOWCASE = fp.SHOWCASE;
      if (fp.ALUM != null) result.ALUM = fp.ALUM;
      if (fp.GLASS != null) result.GLASS = fp.GLASS;
      if (fp.PATINA != null) result.PATINA = fp.PATINA;
      if (PACKAGE_ENABLED && fp.PACKAGE != null) result.PACKAGE = fp.PACKAGE;
      if (fp.TYPE != null) result.TYPE = fp.TYPE;
      if (fp.HANDLES != null) result.HANDLES = { ID: fp.HANDLES.id };
      if (fp.SIZES != null) result.SIZES = fp.SIZES;
      if (fp.SIZES != null) result.SIZES2 = fp.SIZES;
      if (fp.TYPE != null || fp.MILLING_TYPE != null) result.FASADETYPE = fp.TYPE ?? fp.MILLING_TYPE;
      if (fp.MECHANISM != null) result.MECHANISM = fp.MECHANISM;

      if (
        isStandardModule && fp.COLOR != null && Number(fp.COLOR) !== UM_PARAMS.NO_FASADE_ID &&
        Number.isFinite(trueSize?.FASADE_WIDTH) &&
        Number.isFinite(trueSize?.FASADE_HEIGHT) &&
        Number.isFinite(trueSize?.FASADE_DEPTH)
      ) {
        result.DIMENSIONS = {
          FASADE_WIDTH: trueSize.FASADE_WIDTH,
          FASADE_HEIGHT: trueSize.FASADE_HEIGHT,
          FASADE_DEPTH: trueSize.FASADE_DEPTH,
        };
      }

      // Добавляем SIZE только если есть хотя бы одно измерение
      const size: any = {};
      if (trueSize?.WIDTH != null) size.WIDTH = trueSize.WIDTH;
      if (trueSize?.HEIGHT != null) size.HEIGHT = trueSize.HEIGHT;
      if (trueSize?.DEPTH != null) size.DEPTH = trueSize.DEPTH;

      // Если есть хотя бы одно измерение, добавляем объект SIZE
      if (Object.keys(size).length > 0) {
        result.SIZE = size;
      }

      // Добавляем HANDLES только если массив не пустой
      if (fp.HANDLES && Array.isArray(fp.HANDLES) && fp.HANDLES.length > 0) {
        result.HANDLES = fp.HANDLES;
      }

      return result;
    })
    : [];
}

function createBodyProps(objProps: any) {
  // const trueSize = objProps.BODY?.object?.userData?.trueSize;
  const sizeObj = {
    WIDTH: null,
    HEIGHT: null,
    DEPTH: null,
  };

  if (!CORNER_CABINET_IDS.includes(+objProps.PRODUCT)) {
    const curBDdata = modelState._PRODUCTS[objProps.PRODUCT]

    const isSizeEdit = appDataStore.getAppData.CATALOG.PRODUCTS[`${objProps.PRODUCT}`].SIZE_EDIT;
    const isSizeEditStepWidth = appDataStore.getAppData.CATALOG.PRODUCTS[`${objProps.PRODUCT}`].SIZE_EDIT_STEP_WIDTH;
    const isSizeEditStepHeight = appDataStore.getAppData.CATALOG.PRODUCTS[`${objProps.PRODUCT}`].SIZE_EDIT_STEP_HEIGHT;
    const isSizeEditStepDepth = appDataStore.getAppData.CATALOG.PRODUCTS[`${objProps.PRODUCT}`].SIZE_EDIT_STEP_DEPTH;

    if (isSizeEdit === "obligatory") {
      if (isSizeEditStepWidth) {
        sizeObj.WIDTH = objProps.CONFIG.SIZE.width;
      }
      if (isSizeEditStepHeight) {
        sizeObj.HEIGHT = objProps.CONFIG.SIZE.height;
      }
      if (isSizeEditStepDepth) {
        sizeObj.DEPTH = objProps.CONFIG.SIZE.depth;
      }
    } else {
      // sizeObj.WIDTH = objProps.CONFIG.EXPRESSIONS['#MWIDTH#'] !== objProps.CONFIG.SIZE.width ? objProps.CONFIG.SIZE.width : null;
      // sizeObj.HEIGHT = objProps.CONFIG.EXPRESSIONS['#MHEIGHT#'] !== objProps.CONFIG.SIZE.height ? objProps.CONFIG.SIZE.height : null;
      // sizeObj.DEPTH = objProps.CONFIG.EXPRESSIONS['#MDEPTH#'] !== objProps.CONFIG.SIZE.depth ? objProps.CONFIG.SIZE.depth : null;


      const { SIZE, EXPRESSIONS } = objProps.CONFIG;

      sizeObj.WIDTH = (curBDdata.width || EXPRESSIONS['#MWIDTH#']) !== SIZE.width ? SIZE.width : null;
      sizeObj.HEIGHT = (curBDdata.height || EXPRESSIONS['#MHEIGHT#']) !== SIZE.height ? SIZE.height : null;
      sizeObj.DEPTH = (curBDdata.depth || EXPRESSIONS['#MDEPTH#']) !== SIZE.depth ? SIZE.depth : null;
    }
  }

  return {
    COLOR: objProps.CONFIG.MODULE_COLOR ?? null,
    SIZE: sizeObj
    // SIZE: {
    //   WIDTH: trueSize?.BODY_WIDTH?.toFixed(0) ?? null,
    //   HEIGHT: trueSize?.BODY_HEIGHT?.toFixed(0) ?? null,
    //   DEPTH: trueSize?.BODY_DEPTH?.toFixed(0) ?? null,
    // },
  };

}

function createOptionsProps(objProps: any) {
  const options: any[] = [];
  (objProps.CONFIG.OPTIONS || []).map(el => {
    if (el.active) options.push(+el.id);
  });
  return options;
}

function createRaspilData(objProps: any) {
  if (!objProps.RASPIL?.data) return {};

  const raspilData = objProps.RASPIL.data.flat().map((el: any) => ({
    height: el.height,
    width: el.width,
    depth: objProps.RASPIL.modelHeight,
    serviseData: (el.serviseData || [])
      .filter((service: any) => service.value === true)
      .map(({ NAME, value, error, ...rest }: any) => rest),
    holes: el.holes,
    roundCut: el.roundCut
  }));

  return {
    RASPIL_COUNT: objProps.RASPIL_COUNT,
    RASPIL: raspilData,
  };
}

function createUniformTexture(objProps: any) {
  const texture = objProps.CONFIG.UNIFORM_TEXTURE;

  return {
    GROUP: texture?.group ?? null,
    LEVEL: texture?.level ?? null,
    INDEX: texture?.index ?? null,
    column_INDEX: texture?.column_index ?? null,
  };
}

function generateDoorsSimple(moduleData) {
  const DOORS = {};

  //Двери-купе
  if (moduleData?.fasades) {
    moduleData.fasades?.forEach((fasadeArray, index) => {
      const doorNum = index + 1;
      DOORS[doorNum] = {};

      fasadeArray.forEach((fasade, index) => {
        const segmentNum = index; // номер сегмента = индекс в массиве
        const color = fasade.material.COLOR;

        DOORS[doorNum][segmentNum] = color;
      });
    });
  }
  else {
    moduleData?.sections?.forEach((section, number) => {
      const sectionNum = number + 1;
      DOORS[sectionNum] = {};

      section.fasades?.forEach((fasadeArray, doorIndex) => {
        fasadeArray.forEach((fasade, index) => {
          // door проставляет 3D-сборка; у сетки тумбочки его нет — см. комментарий
          // в convertModuleToLegacyFormat. Откат на 1 свёл бы все двери в первую.
          const doorNum = fasade.door ?? doorIndex + 1;
          const segmentNum = fasade.id - 1;
          const color = fasade.material?.COLOR;

          if (!DOORS[sectionNum][doorNum]) {
            DOORS[sectionNum][doorNum] = {};
          }

          DOORS[sectionNum][doorNum][segmentNum] = color;
        });
      });
    });
  }

  return DOORS;
}

function generateMechanizmSimple(moduleData) {
  const Mechanizm = [];
  const seen = new Set();

  moduleData.sections?.forEach((section, number) => {
    const sectionNum = number + 1;

    section.fasades?.forEach((fasadeArray, doorIndex) => {
      fasadeArray.forEach((fasade, index) => {
        const elem = {}
        const doorNum = fasade.door ?? doorIndex + 1;
        const segmentNum = index;
        elem.mechanizm = fasade.material?.MECHANISM
        elem.section = sectionNum
        elem.doorNum = doorNum
        elem.segmentNum = segmentNum

        const key = `${elem.mechanizm}_${elem.section}_${elem.doorNum}_${elem.segmentNum}`;

        if (elem.mechanizm && !seen.has(key)) {
          seen.add(key);
          Mechanizm.push(elem);
        }
      });
    });
  });

  return Mechanizm;
}

function transformLoops({ sections, horizont = 0, moduleThickness = 0 }, schematicLoops = null) {
  const coordsResult = {};
  const sidesResult = {};
  sections.forEach((section, index) => {
    const key = index + 1
    const sectionKey = String(section.number ?? key);
    const loops = schematicLoops?.[key] ?? section.loops;

    if (loops?.length) {
      loops.forEach((loopArray, loopKey) => {
        if (!loopArray.length) return;
        coordsResult[key] ??= {};
        sidesResult[key] ??= {};
        coordsResult[key][loopKey + 1] = loopArray.flatMap(loop => {
          return loop.coords.map(coord => coord - horizont - moduleThickness)
        });
        sidesResult[key][loopKey + 1] = loopArray[0].side;

        // if (loopArray && loopArray.length > 0) {
        //     const firstLoop = loopArray[0];

        //     // Для координат
        //     if (firstLoop && firstLoop.coords && !coordsResult[sectionKey]) {
        //         coordsResult[sectionKey] = firstLoop.coords;
        //     }

        //     // Для стороны
        //     if (firstLoop && firstLoop.side !== undefined && !sidesResult[sectionKey]) {
        //         // sidesResult[sectionKey] = firstLoop.side;
        //     }
        // }
      });
    }

    // Альтернативно: если данные в loopsSides
    if (section.loopsSides && Object.keys(section.loopsSides).length > 0 && !sidesResult[sectionKey]) {
      const firstSideValue = Object.values(section.loopsSides)[0];
      sidesResult[sectionKey] = firstSideValue;
    }
  });

  return {
    coords: coordsResult,
    sides: sidesResult
  };
}

function creatSectionFilling(arr: any[] | null | undefined, drawerFasades: any[] = []): any[] {
  if (!arr || !Array.isArray(arr)) {
    return [];
  }

  const getfasadePath = (el) => {
    if (!el.fasade) {
      return false;
    }

    const actual = drawerFasades?.find(item => item?.fasadeDrawerId === el.fasade.fasadeDrawerId);

    return (actual?.id ?? el.fasade.id) - 1;
  };

  const createFasadeData = (data) => {

    if (!data.fasade) return false

    const { COLOR, GLASS, MILLING, PALETTE, PATINA, PACKAGE } = data.fasade.material


    if (COLOR === 7397) {
      return false // 7397 - id без фасада
    }

    const extras = Object.fromEntries(
      Object.entries({ GLASS, MILLING, PALETTE, PATINA, PACKAGE: PACKAGE_ENABLED ? PACKAGE : null }).filter(([, value]) => value)
    )


    if (!COLOR) return false;

    return {
      fasade: { COLOR, ...extras },
      size: {
        height: data.fasade.height,
        width: data.fasade.width
      }
    }
  }

  const item = arr.flatMap(el => {

    let base = {
      ID: el.product,
      PATH: getfasadePath(el),
      MATERIAL_ID: el.material,
      PRODUCT_TYPE: el.type,
      SIZE: {
        width: el.size?.x || 0,
        height: el.size?.y || 0,
        depth: el.size?.z || 0
      },
      ADDITIVES: el.ADDITIVES || {},
      basketRenderPosition: el.basketRenderPosition || false,
    }

    let mainItem
    if (el.type === 'section_partition') {
      mainItem = {
        ...base,
        PARTITION_ID: el.product,
        SECTION_ID: el.id,
        UP_POSITION: el.ADDITIVES?.top?.additive_position,
        DOWN_POSITION: el.ADDITIVES?.bottom?.additive_position,
      }
    } else if (el.type === 'profile') {
      mainItem = {
        ...base,
        VALUE: el.VALUE,
        MATERIAL_ID: el.isProfile.COLOR,
        SIZE: el.size?.x || 0
      }
    } else if (el.type === 'tsarga') {
      mainItem = {
        "ID": el.ID,
        "PRODUCT_ID": el.PRODUCT_ID,
        "MATERIAL_ID": el.MATERIAL_ID,
        "WIDTH": el.WIDTH,
        "PRODUCT_TYPE": el.type,
      }
    } else {
      const fasadeData = createFasadeData(el)
      mainItem = fasadeData
        ? { ...base, FASADE: fasadeData, VALUE: el.VALUE }
        : { ...base, VALUE: el.VALUE }
    }

    // Если есть tsarga — возвращаем ДВА объекта
    if (el.tsarga?.PRODUCT_ID) {
      const tsargaData = {
        "ID": el.tsarga.ID,
        "PRODUCT_ID": el.tsarga.PRODUCT_ID,
        "MATERIAL_ID": el.tsarga.MATERIAL_ID,
        "WIDTH": el.tsarga.WIDTH,
        "PRODUCT_TYPE": el.tsarga.type,
      }
      return [tsargaData, mainItem]
    }

    return [mainItem]
  })

  return item
}

function convertModuleToLegacyFormat(newModuleObject) {
  if (!newModuleObject?.CONFIG) {
    return {};
  }


  const { CONFIG } = newModuleObject;
  const sectionCount = Object.keys(CONFIG.SECTIONS).length;

  const legacyProps = {
    SIZEEDITWIDTH: CONFIG.SIZE?.width || 0,
    SIZEEDITHEIGHT: CONFIG.SIZE?.height || 0,
    SIZEEDITDEPTH: CONFIG.SIZE?.depth || 0,
    MODULECOLOR: CONFIG.MODULE_COLOR || 0,
    BACKWALL: CONFIG.BACKWALL || {},
    FILLING: 4619580,
    HORIZONT: CONFIG.MODULEGRID?.horizont || CONFIG.EXPRESSIONS['#HORIZONT#'],
    OPTION: createOptionsProps(newModuleObject),
    // DOORS: CONFIG.FASADE_PROPS || {}
    DOORS: generateDoorsSimple(CONFIG.MODULEGRID),
    UM_MECHANIZM: generateMechanizmSimple(CONFIG.MODULEGRID)

  };

  if (CONFIG.LEFTSIDECOLOR && CONFIG.LEFTSIDECOLOR.COLOR !== 199683 && CONFIG.LEFTSIDECOLOR.COLOR) {
    legacyProps.LEFTSIDECOLOR = CONFIG.LEFTSIDECOLOR;
  }

  if (CONFIG.RIGHTSIDECOLOR && CONFIG.RIGHTSIDECOLOR.COLOR !== 199683 && CONFIG.RIGHTSIDECOLOR.COLOR) {
    legacyProps.RIGHTSIDECOLOR = CONFIG.RIGHTSIDECOLOR;
  }

  if (CONFIG.TOPFASADECOLOR && CONFIG.TOPFASADECOLOR.COLOR !== 7397) {
    legacyProps.TOPFASADECOLOR = CONFIG.TOPFASADECOLOR;
  }

  if (CONFIG.FASADE_PROPS && !Object.keys(legacyProps.DOORS).length) {
    CONFIG.FASADE_PROPS.forEach((el, index) => {
      const count = 1 + index;
      legacyProps[`FASADE${count}`] = {
        [index]: el.COLOR
      }
      if (PACKAGE_ENABLED && el.PACKAGE != null) legacyProps[`PACKAGE${count}`] = { [index]: el.PACKAGE };
    })
  }


  // Динамически добавляем заполнения секций
  if (!Object.keys(CONFIG.MODULEGRID).length) {
    Object.keys(CONFIG.SECTIONS).forEach(sectionKey => {
      const section = CONFIG.SECTIONS[sectionKey];

      if (section?.size)
        legacyProps[`SECTIONS${sectionKey}`] = section.size.x

      // if (section?.position) 
      //   legacyProps[`FASADEHORIZONTALPOSITION${sectionKey}`] = {
      //       "0": section?.position.x
      //   } 

      legacyProps[`FASADESIZES${sectionKey}`] = [638];
      legacyProps[`FASADEWIDTH${sectionKey}`] = 596;
      legacyProps[`LOOPS`] = {
        "1": [
          86,
          520
        ]
      };
      legacyProps[`LOOPSSIDE`] = {
        "1": 4693746
      };
    });
  }
  else {
    const result = {}

    CONFIG.MODULEGRID.sections.forEach((section, number) => {
      const sectionNumber = number + 1;
      const sectionKey = `SECTIONS${sectionNumber}`;
      const fasadesSizeKey = `FASADESIZES${sectionNumber}`;
      const fasadesWidthKey = `FASADEWIDTH${sectionNumber}`;
      const fasadesHorizontlPositionKey = `FASADEHORIZONTALPOSITION${sectionNumber}`;
      const fasadesMillingKey = `MILLING${sectionNumber}`;
      const fasadesPaletteKey = `PALETTE${sectionNumber}`;
      const fasadesPattinaKey = `PATINA${sectionNumber}`;
      const fasadesGlassKey = `GLASS${sectionNumber}`;
      // const fasadesTypeKey = `FASADETYPE${sectionNumber}`;
      // const fasadesInterTypeKey = `FASADETYPE${sectionNumber}`;

      result[fasadesSizeKey] = {};
      result[fasadesWidthKey] = {};
      result[fasadesMillingKey] = {};
      result[fasadesPaletteKey] = {};
      result[fasadesPattinaKey] = {};
      result[fasadesGlassKey] = {};
      // result[fasadesTypeKey] = {};
      // result[fasadesInterTypeKey] = {};


      section.fasades?.forEach((doorGroup, doorIndex) => {
        doorGroup.forEach((fasade, index) => {
          // fasade.door проставляет ModulegridParser при 3D-сборке (door = doorID + 1),
          // но в сетке тумбочки его нет: она собирается на КОПИИ конфига
          // (CabinetMeshBuilder), и ключи уходили как "undefined". Номер двери —
          // это индекс группы в section.fasades, считаем по тому же правилу.
          const doorNumber = fasade.door ?? doorIndex + 1;
          const fasId = fasade.id - 1

          if (!result[fasadesSizeKey][doorNumber]) {
            result[fasadesSizeKey][doorNumber] = {};
          }

          if (fasade.height) {
            result[fasadesSizeKey][doorNumber][fasId] = fasade.height
          }

          if (!result[fasadesWidthKey][doorNumber]) {
            result[fasadesWidthKey][doorNumber] = fasade.width;
          }
          if (!result[fasadesHorizontlPositionKey]) {
            result[fasadesHorizontlPositionKey] = {};
          }
          if (!result[fasadesHorizontlPositionKey][doorNumber]) {
            result[fasadesHorizontlPositionKey][doorNumber] = {};
          }
          result[fasadesHorizontlPositionKey][doorNumber][0] = fasade.position.x;

          if (!fasade.material) return;

          if (fasade.material.MILLING) {
            if (!result[fasadesMillingKey]) {
              result[fasadesMillingKey] = {};
            }
            if (!result[fasadesMillingKey][doorNumber]) {
              result[fasadesMillingKey][doorNumber] = {};
            }
            result[fasadesMillingKey][doorNumber][fasId] = fasade.material.MILLING;
          }
          if (PACKAGE_ENABLED && fasade.material.PACKAGE != null) {
            const packages = legacyProps[`PACKAGE${sectionNumber}`] ??= {};
            (packages[doorNumber] ??= {})[fasId] = fasade.material.PACKAGE;
          }
          if (fasade.material.PATINA) {
            if (!result[fasadesPattinaKey]) {
              result[fasadesPattinaKey] = {};
            }
            if (!result[fasadesPattinaKey][doorNumber]) {
              result[fasadesPattinaKey][doorNumber] = {};
            }
            result[fasadesPattinaKey][doorNumber][fasId] = fasade.material.PATINA;
          }
          if (fasade.material.PALETTE) {
            if (!result[fasadesPaletteKey]) {
              result[fasadesPaletteKey] = {};
            }
            if (!result[fasadesPaletteKey][doorNumber]) {
              result[fasadesPaletteKey][doorNumber] = {};
            }
            result[fasadesPaletteKey][doorNumber][fasId] = fasade.material.PALETTE;
          }
          if (fasade.material.GLASS) {
            if (!result[fasadesGlassKey]) {
              result[fasadesGlassKey] = {};
            }
            if (!result[fasadesGlassKey][doorNumber]) {
              result[fasadesGlassKey][doorNumber] = {};
            }
            result[fasadesGlassKey][doorNumber][fasId] = fasade.material.GLASS;
          }
          // if (fasade.material.MILLING_TYPE
          // ) {
          //   if (!result[fasadesTypeKey]) {
          //     result[fasadesTypeKey] = {};
          //   }
          //   if (!result[fasadesTypeKey][doorNumber]) {
          //     result[fasadesTypeKey][doorNumber] = {};
          //   }
          //   result[fasadesTypeKey][doorNumber][fasId] = fasade.material.MILLING_TYPE;
          // }
          // if (fasade.material.TYPE
          // ) {
          //   if (!result[fasadesInterTypeKey]) {
          //     result[fasadesInterTypeKey] = {};
          //   }
          //   if (!result[fasadesInterTypeKey][doorNumber]) {
          //     result[fasadesInterTypeKey][doorNumber] = {};
          //   }
          //   result[fasadesInterTypeKey][doorNumber][fasId] = typeof fasade.material.TYPE === 'object' ? fasade.material.TYPE?.id : fasade.material.TYPE
          // }
        });
      });

      legacyProps[`${sectionKey}`] = section.width;
      legacyProps[`${fasadesSizeKey}`] = result[fasadesSizeKey]
      legacyProps[`${fasadesWidthKey}`] = result[fasadesWidthKey]
      // legacyProps[`${fasadesHorizontlPositionKey}`] = result[fasadesHorizontlPositionKey]
      legacyProps[`${fasadesMillingKey}`] = result[fasadesMillingKey]
      legacyProps[`${fasadesPattinaKey}`] = result[fasadesPattinaKey]
      legacyProps[`${fasadesPaletteKey}`] = result[fasadesPaletteKey]
      legacyProps[`${fasadesGlassKey}`] = result[fasadesGlassKey]
      // legacyProps[`${fasadesTypeKey}`] = result[fasadesTypeKey]
      // legacyProps[`${fasadesInterTypeKey}`] = result[fasadesInterTypeKey]
    });


    //Двери-купе
    CONFIG.MODULEGRID.fasades?.forEach((doorGroup, doorId) => {
      const sectionNumber = doorId + 1;

      const fasadesSizeKey = `FASADESIZES${sectionNumber}`;
      const fasadesWidthKey = `FASADEWIDTH${sectionNumber}`;
      const fasadesHorizontlPositionKey = `FASADEHORIZONTALPOSITION${sectionNumber}`;
      const fasadesMillingKey = `MILLING${sectionNumber}`;
      const fasadesPaletteKey = `PALETTE${sectionNumber}`;
      const fasadesPattinaKey = `PATINA${sectionNumber}`;
      const fasadesGlassKey = `GLASS${sectionNumber}`;
      // const fasadesTypeKey = `FASADETYPE${sectionNumber}`;
      // const fasadesInterTypeKey = `FASADETYPE${sectionNumber}`;

      result[fasadesSizeKey] = {};
      result[fasadesWidthKey] = false;
      result[fasadesMillingKey] = {};
      result[fasadesPaletteKey] = {};
      result[fasadesPattinaKey] = {};
      result[fasadesGlassKey] = {};
      // result[fasadesTypeKey] = {};
      // result[fasadesInterTypeKey] = {};

      doorGroup.forEach((fasade, index) => {

        result[fasadesSizeKey][index] = fasade.height;

        if (!result[fasadesWidthKey]) {
          result[fasadesWidthKey] = fasade.width;
        }

        if (!result[fasadesHorizontlPositionKey]) {
          result[fasadesHorizontlPositionKey] = {};
        }

        result[fasadesHorizontlPositionKey][index] = fasade.position.x;


        if (fasade.material.MILLING) {
          if (!result[fasadesMillingKey]) {
            result[fasadesMillingKey] = {};
          }
          result[fasadesMillingKey][index] = fasade.material.MILLING;
        }

        if (PACKAGE_ENABLED && fasade.material.PACKAGE != null) {
          const packages = legacyProps[`PACKAGE${sectionNumber}`] ??= {};
          packages[index] = fasade.material.PACKAGE;
        }

        if (fasade.material.PATINA) {
          if (!result[fasadesPattinaKey]) {
            result[fasadesPattinaKey] = {};
          }

          result[fasadesPattinaKey][index] = fasade.material.PATINA;
        }

        if (fasade.material.PALETTE) {
          if (!result[fasadesPaletteKey]) {
            result[fasadesPaletteKey] = {};
          }

          result[fasadesPaletteKey][index] = fasade.material.PALETTE;
        }

        if (fasade.material.GLASS) {
          if (!result[fasadesGlassKey]) {
            result[fasadesGlassKey] = {};
          }

          result[fasadesGlassKey][index] = fasade.material.GLASS;
        }

        // if (fasade.material.MILLING_TYPE
        // ) {
        //   if (!result[fasadesTypeKey]) {
        //     result[fasadesTypeKey] = {};
        //   }

        //   result[fasadesTypeKey][index] = fasade.material.MILLING_TYPE;
        // }

        // if (fasade.material.TYPE?.id
        // ) {
        //   if (!result[fasadesInterTypeKey]) {
        //     result[fasadesInterTypeKey] = {};
        //   }

        //   result[fasadesInterTypeKey][index] = fasade.material.TYPE.id;
        // }

      });

      legacyProps[`${fasadesSizeKey}`] = result[fasadesSizeKey]
      legacyProps[`${fasadesWidthKey}`] = result[fasadesWidthKey]
      legacyProps[`${fasadesMillingKey}`] = result[fasadesMillingKey]
      legacyProps[`${fasadesPattinaKey}`] = result[fasadesPattinaKey]
      legacyProps[`${fasadesPaletteKey}`] = result[fasadesPaletteKey]
      legacyProps[`${fasadesGlassKey}`] = result[fasadesGlassKey]
      // legacyProps[`${fasadesTypeKey}`] = result[fasadesTypeKey]
      // legacyProps[`${fasadesInterTypeKey}`] = result[fasadesInterTypeKey]
    });

    const schematicLoops = legacyProps.OPTION.includes(NO_HINGE_DRILLING_OPTION)
      && !legacyProps.OPTION.includes(NO_LOOPS_OPTION)
      ? LoopsManager.getSchematicLoops(CONFIG)
      : null;
    const { coords, sides } = transformLoops(CONFIG.MODULEGRID, schematicLoops);
    legacyProps[`LOOPS`] = coords;
    legacyProps[`LOOPSSIDE`] = sides;

    const sideProfile = CONFIG.MODULEGRID?.profilesConfig?.sideProfile;

    if (sideProfile?.product) {
      legacyProps[`SIDEPROFILE`] = {
        1: {
          PRODUCT_ID: sideProfile.product,
          SIDE: sideProfile.side,
        },
      };
    }
  }

  // Динамически добавляем заполнения секций
  if (CONFIG.SECTIONS) {
    Object.keys(CONFIG.SECTIONS).forEach(sectionKey => {
      const section = CONFIG.SECTIONS[sectionKey];
      if (section?.fillings && section.fillings.length) {
        const gridSection = CONFIG.MODULEGRID?.sections?.[+sectionKey - 1];
        legacyProps[`SECTIONSFILLING${sectionKey}`] = creatSectionFilling(section.fillings, gridSection?.fasadesDrawers);
      }
    });
  }

  return legacyProps;
}

// BASKETID позиции тумбочки: id объекта сцены (гардеробной) + номер секции +
// id тумбочки. id тумбочки уникален только внутри секции
// (CabinetManager.addWardrobeCabinet), поэтому номер секции обязателен.
// Разделитель даёт обратный разбор (getCabinetParentBasketId) — по нему UI
// корзины находит гардеробную, у самой тумбочки объекта на сцене нет.
const CABINET_BASKETID_SEPARATOR = '-cabinet-';

export function createCabinetBasketId(parentBasketId: any, secIndex: number, cabinetId: number): string {
  return `${parentBasketId}${CABINET_BASKETID_SEPARATOR}${secIndex + 1}-${cabinetId}`;
}

// BASKETID гардеробной, в которой стоит тумбочка; null — позиция не тумбочки
export function getCabinetParentBasketId(basketId: any): string | null {
  const raw = String(basketId ?? '');
  const separator = raw.indexOf(CABINET_BASKETID_SEPARATOR);

  return separator > 0 ? raw.slice(0, separator) : null;
}

// Конфиг УМ тумбочки, пригодный для legacy-маппинга. Его держит актуальным
// syncCabinetConfig на каждом пересчёте гардеробной, но при неудачной сборке
// конфига может не быть вовсе.
function getCabinetUMConfig(item: any) {
  const config = item.cabinet?.config;

  return config?.SECTIONS && config.MODULEGRID ? config : null;
}

// Габариты тумбочки задаёт гардеробная: ширина — секция минус отступы по бокам,
// глубина — вылет, высота своя (cabinetLimits.ts).
function createCabinetSize(item: any, sectionWidth: number, shelfDepth: number) {
  return {
    width: getCabinetWidth(sectionWidth),
    height: getCabinetHeight(item),
    depth: shelfDepth,
  };
}

// Элемент наполнения секции гардеробной — полка, штанга или метка тумбочки.
// VALUE — высота установки от низа модуля, мм. Размеры — ФАКТИЧЕСКИЕ, по типу:
//   полка   — SIZE.width ширина секции, SIZE.height толщина материала (ЛДСП из
//             _FASADE, стекло из товара-стекла), SIZE.depth на всю глубину
//             модуля у прямой и длина наклонной доски у наклонной
//             (getWardrobeAngledShelfLength — ею же строится 3D);
//   штанга  — только длина (SIZE.width): сечение из сетки служебное, в цену не идёт;
//   тумбочка — МЕТКА без ID товара, цена считается по её отдельной позиции
//             корзины (createCabinetItems); здесь только состав секции и
//             ссылка BASKETID на ту позицию.
function createWardrobeFillingItem(item: any, sectionWidth: number, shelfDepth: number, wardrobeProductId: number, cabinetBasketId?: string) {

  const type = item.type ?? 'shelf';

  if (type === 'cabinet') {
    const result: any = {
      PRODUCT_TYPE: type,
      VALUE: item.positionY,
      SIZE: createCabinetSize(item, sectionWidth, shelfDepth),
    };

    // Позиции нет, если у тумбочки не собрался конфиг УМ — ссылаться не на что
    if (cabinetBasketId) result.BASKETID = cabinetBasketId;

    return result;
  }

  // Длина — фактическая деталь, с зазорами от профилей
  // (WardrobeSystem.getWardrobeFillingWidth), а не ширина секции: тот же
  // размер, что построен в 3D.
  if (type === 'rail') {
    return {
      ID: item.productId,
      PRODUCT_TYPE: type,
      VALUE: item.positionY,
      SIZE: {
        width: getWardrobeFillingWidth(sectionWidth, type),
      },
    };
  }

  const result: any = {
    ID: item.productId,
    PRODUCT_TYPE: type,
    VALUE: item.positionY,
    SIZE: {
      width: getWardrobeFillingWidth(sectionWidth, type),
      height: 0,
      depth: shelfDepth,
    },
  };

  if (type === 'shelf') {
    const material = item.material ?? 'ldsp';
    const shelfType = item.shelfType ?? 'flat';

    result.MATERIAL = material;
    result.SHELF_TYPE = shelfType;
    result.SIZE.height = getWardrobeShelfThickness(item.colorId, material, wardrobeProductId);

    // Наклонная доска ДЛИННЕЕ прямой: под углом она перекрывает ту же глубину
    // модуля. Длина — из того же хелпера, по которому её строит 3D.
    if (shelfType === 'angled') {
      result.SIZE.depth = Math.round(getWardrobeAngledShelfLength(item, shelfDepth, wardrobeProductId));
    }

    // У стеклянной полки материал не выбирается — colorId нет
    if (item.colorId != null) result.MATERIAL_ID = item.colorId;
  }

  return result;
}

// Состав гардеробной системы для расчёта цены.
// Структура зеркалит CONFIG.WARDROBEGRID, а не нумерованные legacy-ключи
// SECTIONS{n}/SECTIONSFILLING{n}: число секций ничем не ограничено (ширина
// секции от 200мм), а записей в propsLabel конечное число. Поля элементов —
// те же, что у box-УМ в creatSectionFilling.
// Элементы идут поштучно, одинаковые не склеиваются: позиция по высоте у
// каждого своя.
// Тумбочки остаются метками без цены — у каждой своя позиция корзины
// (createCabinetItems), basketId нужен для ссылки на неё.
function createWardrobeGridData(objProps: any, basketId: any = '') {

  const grid = migrateWardrobeGrid(objProps.CONFIG?.WARDROBEGRID);
  if (!grid?.sections?.length) return null;

  const wardrobeProductId = grid.productID ?? objProps.CONFIG?.ID;
  const shelfDepth = getWardrobeShelfDepth(grid);

  // Профилей на один больше, чем секций: они стоят на границах секций и
  // секциям не принадлежат. SIZE — длина профиля (своя у каждого, высота
  // модуля — максимум по всем), DEPTH — сечение по глубине: каталожное
  // значение товара-профиля (строкой), откат на константу, по которой профиль
  // строится в 3D (WardrobeFillingMeshBuilder.buildProfiles). VALUE — отступ
  // нижнего торца от пола (то же имя поля, что у положения наполнения, см.
  // createWardrobeFillingItem): ненулевой только у навесного "стена-стена",
  // берётся нормализованным (getWardrobeProfilePositionY), чтобы в заказ не
  // ушёл отступ, оставшийся от прежнего крепления.
  const profilesCatalog = modelState._WARDROBE_SYSTEM[wardrobeProductId]?.profile;

  const PROFILES = (grid.wardrobeProfiles ?? []).map((profile: any) => {

    const result: any = {
      ID: profile.profileProductId,
      PRODUCT_TYPE: 'profile',
      SIZE: profile.height ?? grid.height,
      VALUE: getWardrobeProfilePositionY(grid, profile),
      DEPTH: Number(profilesCatalog?.[profile.profileProductId]?.depth) || WARDROBE_PROFILE_DEPTH,
    };

    if (profile.colorId != null) result.MATERIAL_ID = profile.colorId;
    if (profile.fasteningId != null) result.FASTENING_ID = profile.fasteningId;

    return result;
  });

  // WIDTH — внутреннее расстояние между профилями, сами профили в секцию не входят
  const SECTIONS = grid.sections.map((section: any, secIndex: number) => ({
    WIDTH: section.width,
    FILLING: (section.wardrobeFilling ?? []).map((item: any) => createWardrobeFillingItem(
      item,
      section.width,
      shelfDepth,
      wardrobeProductId,
      item.type === 'cabinet' && getCabinetUMConfig(item)
        ? createCabinetBasketId(basketId, secIndex, item.id)
        : undefined,
    )),
  }));

  return {
    SIZE: {
      width: grid.width,
      height: grid.height,
      depth: grid.depth,
    },
    PROFILES,
    SECTIONS,
    BASKETID: basketId
  };
}

function removeEmptyObjects(obj) {
  const result = {};

  for (const [key, value] of Object.entries(obj)) {
    // Если значение - объект и он не пустой, сохраняем его
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      if (Object.keys(value).length > 0) {
        result[key] = value;
      }
    } else {
      // Сохраняем все остальные значения (строки, числа, массивы и т.д.)
      result[key] = value;
    }
  }

  return result;
}

function createPlinthData(filteredData: TTotalProps) {

  if (!filteredData) return;

  const plinthLengthDefault = 4000
  const { getGlobalOptions } = useRoomOptions()
  const plinthID = getGlobalOptions?.plinth?.id
  const plinthSurfase = getGlobalOptions?.plinth?.plinthSurfase

  const plinth = filteredData.map((obj: TTotalProps, key: string) => {
    const data = obj.data
    if (!data) return
    const { CONFIG: { PLINTH_ACTIONS } } = data
    let totalWidth = 0
    for (let el in PLINTH_ACTIONS) {
      if (PLINTH_ACTIONS[el].value) {
        totalWidth += PLINTH_ACTIONS[el].plinthWidth
      }
    }

    return totalWidth

  }).filter(Boolean)

  const globalWidth = plinth.reduce((total, amount) => total + amount, 0);
  const count = Math.ceil(globalWidth / plinthLengthDefault)

  if (count > 0 && Number(plinthID) !== EMPTY_PLINTH_ID) {
    return {
      PRODUCT: plinthID,
      PROPS: { COLOR: plinthSurfase },
      QUANTITY: count,
      BASKETID: 'plinth', // Уникальный фиксированный ID для плинтусов
      TOTAL_WIDTH: globalWidth,
      TYPE: "scene"
    }
  }
  return false

}

function createDefaultTableTopData(filteredData: TTotalProps) {

  if (!filteredData) return;

  const { getGlobalOptions } = useRoomOptions()
  const tableTopId = getGlobalOptions?.tableTop?.id
  const _PRODUCTS = appDataStore.getAppData.CATALOG.PRODUCTS

  if (tableTopId === emptyTableTopId) return false

  const tableTop = filteredData.map((obj: TTotalProps, key: string) => {

    const haveTable = obj.id && _PRODUCTS[obj.id]?.tabletop
    if (!haveTable || (obj.type !== 'element_down' && haveTable !== 'Y')) return;

    const data = obj.data
    if (!data) return
    const { CONFIG: { SIZE } } = data
    let totalWidth = 0
    if (SIZE.width) totalWidth += SIZE.width

    return totalWidth

  }).filter(Boolean)

  const globalWidth = tableTop.reduce((total, amount) => total + amount, 0);
  const count = Math.ceil(globalWidth / tableTopLengthDefault)

  if (count > 0) {
    return {
      PRODUCT: tableTopId,
      PROPS: {},
      QUANTITY: count,
      BASKETID: 'tabletop', // Уникальный фиксированный ID для столешниц
      TOTAL_WIDTH: globalWidth,
      TYPE: "scene"
    }
  }
  return false
}


export function createBasketItem(objProps: TTotalProps, index: number, key: any = ''): IBasket {

  const props: any = {};

  // Добавляем свойства только если они существуют и не пустые
  const facadeProps = createFacadeProps(objProps);

  if (facadeProps && facadeProps.length > 0) {
    props.FASADE = facadeProps;
  }

  const bodyProps = createBodyProps(objProps);
  if (bodyProps && Object.keys(bodyProps).length > 0) {
    props.BODY = bodyProps;
  }

  const optionsProps = createOptionsProps(objProps);
  if (optionsProps && Object.keys(optionsProps).length > 0) {
    props.OPTION = optionsProps;
  }

  const uniformTexture = createUniformTexture(objProps);
  if (uniformTexture != null) {
    props.UNIFORM_TEXTURE = uniformTexture;
  }

  if (objProps.CONFIG.MODULE_COLOR != null) {
    props.MODULECOLOR = objProps.CONFIG.MODULE_COLOR;
  }

  // Ящики стандартных модулей: по записи на каждую позицию из DRAWERS.POSITION.
  // Фича выключена — DRAWERS не уходит в заказ даже из проекта, сохранённого с включённой
  if (isDrawersEnabled() && Array.isArray(objProps.CONFIG.DRAWERS) && objProps.CONFIG.DRAWERS.length) {
    props.DRAWERS = objProps.CONFIG.DRAWERS.map(item => ({
      POSITION: item.POSITION,
      ID: item.ID,
      COLOR: item.COLOR,
    }));
  }

  if (objProps.RASPIL && objProps.RASPIL.length !== 0) {

    props.RASPIL = {
      data: objProps.RASPIL.data.flat().map(el => {
        return {
          height: el.height,
          width: el.width,
          serviseData: el.serviseData.filter(el => el.value).map(el => {

            if (parseInt(el.separated) === 0) return
            if (el.EURO_WIDTH) {
              return {
                ID: el.ID,
                width: parseInt(el.EURO_WIDTH),
                NAME: el.NAME
              }
            } else {
              return {
                ID: el.ID,
                NAME: el.NAME
              }
            }
          }).filter(Boolean)
        }
      })
    }

    // props.PROFILE = '251698';
    props.PROFILE = objProps.CONFIG.PROFILE.filter(el => el.value === true)[0]?.ID
  }

  props.USLUGI = []
  const pushGlobalUslugi = () => {
    (objProps.CONFIG.USLUGI || []).forEach(el => {
      if (el.value && parseInt(el.separated) === 0) {
        props.USLUGI.push(el.ID);
      }
    });
  }

  if (objProps.RASPIL.data && objProps.RASPIL.data.length > 1) {
    const product = modelState._PRODUCTS[objProps.PRODUCT];
    const raspilId = getTabletopCutServiceId(product?.USLUGI, modelState._USLUGI);
    props.USLUGI.push(raspilId);
    pushGlobalUslugi();
  }

  if (objProps.RASPIL.data) {

    props.PROFILE = objProps.CONFIG.PROFILE.filter(el => el.value)[0]?.ID;
    props.RASPIL_COUNT = objProps.RASPIL.data.length

    function createRaspil(data) {
      return data.flat().map(el => { return `${el.width}мм` }).join(' x ');
    }

    props.USLUGIraspil = createRaspil(objProps.RASPIL.data);
  }

  if (objProps.CONFIG.KROMKA) {
    props.KROMKA = objProps.CONFIG.KROMKA;
  }

  if (objProps.RASPIL.data && objProps.RASPIL.data.length === 1) {
    pushGlobalUslugi();
  }

  if (objProps.CONFIG.MECHANISM) {
    props.MECHANISM = objProps.CONFIG.MECHANISM;
    props.MECHANISMNAME = objProps.CONFIG.MECHANISM_TEMP.find(el => el.active).NAME;
  }

  if (objProps.CONFIG.FILLING) {
    props.FILLING = objProps.CONFIG.FILLING;
  }

  if (objProps.CONFIG?.SHELFQUANT) {
    props.SHELFQUANT = objProps.CONFIG.SHELFQUANT?.current;
  }

  if (objProps.CONFIG.SIZEEDITJOINDEPTH) { props.SIZEEDITJOINDEPTH = objProps.CONFIG.SIZEEDITJOINDEPTH }

  // У гардеробной системы нет CONFIG.SECTIONS (её создаёт только
  // BuildUniversalModule для box-УМ), поэтому позиция уходит ветку ниже —
  // TYPE: "scene", а состав едет в PROPS.WARDROBEGRID
  const wardrobeGridData = createWardrobeGridData(objProps, key);
  if (wardrobeGridData) {
    props.WARDROBEGRID = wardrobeGridData;
  }

  if (objProps.CONFIG.SECTIONS) {
    const propsUM = convertModuleToLegacyFormat(objProps);
    const cleanedData = removeEmptyObjects(propsUM);

    let HANDLES = []
    facadeProps.forEach(fasade => {
      if (fasade.HANDLES) {
        HANDLES.push(fasade.HANDLES)
      }
    })

    return {
      BASKETID: key,
      PRODUCT: objProps.CONFIG.ID,
      PROPS: cleanedData,
      QUANTITY: 1,
      TYPE: "umscene",
      HANDLES,
    };
  } else {
    return {
      BASKETID: key,
      PRODUCT: objProps.CONFIG.ID,
      PROPS: props,
      QUANTITY: 1,
      TYPE: "scene",
    };
  }
}

// Позиции корзины для тумбочек гардеробной — по одной на каждую.
// Тумбочка — обычный товар УМ (cabinetProduct.ts) со своим CONFIG в
// item.cabinet.config, поэтому PROPS собирает тот же маппер, что и для box-УМ,
// и TYPE тот же — "umscene". В сетке гардеробной от неё остаётся метка без
// цены со ссылкой на этот BASKETID (createWardrobeFillingItem).
// Размеры берутся из MODULEGRID, а не из CONFIG.SIZE: сохранённый SIZE
// обновляется только при открытии сессии тумбочки (cabinetEditSession
// .prepareConfig), после правки высоты в редакторе он отстаёт от сетки.
export function createCabinetItems(objProps: TTotalProps, key: any = ''): IBasket[] {

  const grid = migrateWardrobeGrid(objProps.CONFIG?.WARDROBEGRID);
  if (!grid?.sections?.length) return [];

  const items: IBasket[] = [];

  grid.sections.forEach((section: any, secIndex: number) => {
    (section.wardrobeFilling ?? []).forEach((item: any) => {

      if (item.type !== 'cabinet') return;

      const config = getCabinetUMConfig(item);
      if (!config) {
        console.warn(`Тумбочка ${item.id} в секции ${secIndex + 1}: нет конфига УМ, в корзину не попала`);
        return;
      }

      const cabinetProps = {
        CONFIG: {
          ...config,
          SIZE: {
            ...config.SIZE,
            width: config.MODULEGRID.width ?? config.SIZE?.width,
            height: config.MODULEGRID.height ?? getCabinetHeight(item),
            depth: config.MODULEGRID.depth ?? config.SIZE?.depth,
          },
        },
        // Объекта на сцене нет; createFacadeProps берёт отсюда только trueSize фасадов
        FASADE: [],
      };

      const HANDLES = [];
      createFacadeProps(cabinetProps).forEach(fasade => {
        if (fasade.HANDLES) HANDLES.push(fasade.HANDLES);
      });

      const props = removeEmptyObjects(convertModuleToLegacyFormat(cabinetProps));

      // Место тумбочки в гардеробной — отдельным блоком, чтобы не смешиваться с
      // legacy-ключами, по которым считается цена УМ.
      // BASKETID — ровно то же значение, что у позиции гардеробной
      // (не строка от него), POSITION_Y — высота от низа модуля, как VALUE у
      // метки в сетке.
      props.WARDROBE = {
        PARENT_BASKETID: key,
        BASKETID: createCabinetBasketId(key, secIndex, item.id),
        PRODUCT: grid.productID ?? objProps.CONFIG?.ID,
        SECTION: secIndex + 1,
        POSITION_Y: item.positionY,
      };

      items.push({
        BASKETID: createCabinetBasketId(key, secIndex, item.id),
        PRODUCT: item.productId,
        PROPS: props,
        QUANTITY: 1,
        TYPE: "umscene",
        HANDLES,
      });
    });
  });

  return items;
}

export function createGlobalData(filteredData: TTotalProps) {

  /**
   *  Создание общей data для плинтусов
   */
  const totalData = new Array

  const { getGlobalOptions } = useRoomOptions()

  const plinthData = createPlinthData(filteredData)
  const tableTopData = createDefaultTableTopData(filteredData)

  if (plinthData) totalData.push(plinthData)
  if (tableTopData) totalData.push(tableTopData)

  return totalData

}

export function updateGlobalData() {

  const exeptedId = ['plinth', 'tabletop'];

  const content = useRoomContantData().getRoomContantDataForBasket
  let roomDataCopy: any
  try {
    roomDataCopy = typeof content === 'string' ? JSON.parse(content) : content
  } catch {
    roomDataCopy = []
  }
  const { mainConstructor } = useBasketStorage()

  try {
    const updatedData = mainConstructor.value.filter(el => !exeptedId.includes(String(el.BASKETID)))
    const plinthData = createPlinthData(roomDataCopy);
    const tableTopData = createDefaultTableTopData(roomDataCopy)

    updatedData.push(plinthData, tableTopData);
    const result = updatedData.filter(Boolean);

    mainConstructor.value = result

  } catch (e) {
    console.warn(`Ошибка в методе updateGlobalData ${e}`)
  }
}

// Определения свойств (перенесено из Angular кода)
export const propsLabel = {
  ...(PACKAGE_ENABLED ? Object.fromEntries(["", "1", "2", "3", "4", "5"].map(section => [
    "PACKAGE" + section,
    { type: "PACKAGE", val: "int", NAME: section ? "Упаковка " + section : "Упаковка", SORT: 1850 },
  ])) : {}),

  COLOR: { type: "COLOR", val: "int", NAME: "Цвет", SORT: 300 },
  MODULECOLOR: { type: "FASADE", val: "int", NAME: "Цвет корпуса", SORT: 300 },
  SIZE: { type: "SIZE", val: "int", NAME: "Размер", SORT: 400 },
  THICKNESS: { type: "THICKNESS", val: "int", NAME: "Толщина", SORT: 500 },
  OPTION: { type: "OPTION", val: "array", NAME: "Опции", SORT: 600 },
  SIZEEDITHEIGHT: { type: false, val: "int", NAME: "Высота", SORT: 800 },
  SIZEEDITDEPTH: { type: false, val: "int", NAME: "Глубина", SORT: 800 },
  SIZEEDITWIDTH: { type: false, val: "int", NAME: "Ширина", SORT: 800 },
  HEM: { type: "HEM", val: "int", NAME: "Кромка", SORT: 900 },
  SHELFQUANT: { type: false, val: "int", NAME: "Количество полок", SORT: 900 },
  SIZEEDITJOINDEPTH: {
    type: false,
    val: "int",
    NAME: "Глубина пристыковочного модуля",
    SORT: 1000,
  },
  BACKWALL: { type: "FASADE", val: "color_obj_list", NAME: "Задняя стенка", SORT: 100 },
  LEFTSIDECOLOR: { type: "FASADE", val: "color_obj_list", NAME: "Левая стенка", SORT: 100 },
  RIGHTSIDECOLOR: { type: "FASADE", val: "color_obj_list", NAME: "Правая стенка", SORT: 100 },
  TOPFASADECOLOR: { type: "FASADE", val: "color_obj_list", NAME: "Накладка на крышку", SORT: 100 },
  DRAWERS: { type: "DRAWERS", val: "obj_list", NAME: "Ящики", SORT: 150 },

  DOORS: { type: "FASADE", val: "obj_list", NAME: "Двери", SORT: 100 },
  FACADE: { type: "FASADE", val: "int", NAME: "Цвет фасада", SORT: 100 },
  FASADE: { type: "FASADE", val: "int", NAME: "Фасад", SORT: 100 },
  FASADE1: { type: "FASADE", val: "int", NAME: "Цвет фасада 1", SORT: 1000 },
  FASADE2: { type: "FASADE", val: "int", NAME: "Цвет фасада 2", SORT: 1100 },
  FASADE3: { type: "FASADE", val: "int", NAME: "Цвет фасада 3", SORT: 1200 },
  FASADE4: { type: "FASADE", val: "int", NAME: "Цвет фасада 4", SORT: 1300 },
  FASADE5: { type: "FASADE", val: "int", NAME: "Цвет фасада 5", SORT: 1300 },

  UM_MECHANIZM: { type: "UM_MECHANIZM", val: "array", NAME: "Подъёмные механизмы", SORT: 100 },

  FASADEWIDTH: { type: false, val: "int", NAME: "Ширина фасада", SORT: 1360 },
  FASADE_WIDTH: { type: false, val: "int", NAME: "Ширина фасада", SORT: 1360 },
  FASADESIZE: { type: "FASADESIZE", val: "int", NAME: "Высота фасада", SORT: 1350 },
  SIZES: {
    type: "SIZES",
    val: "int",
    NAME: "Высота фасада",
    SORT: 1350
  },

  SIZES2: {
    type: "SIZES2",
    val: "int",
    NAME: "Ширина фасада",
    SORT: 1350
  },

  FASADESIZE1: {
    type: "FASADESIZE",
    val: "int",
    NAME: "Размер фасада 1",
    SORT: 1350,
  },
  FASADESIZE2: {
    type: "FASADESIZE",
    val: "int",
    NAME: "Размер фасада 2",
    SORT: 1350,
  },
  FASADESIZE3: {
    type: "FASADESIZE",
    val: "int",
    NAME: "Размер фасада 3",
    SORT: 1350,
  },
  FASADESIZE4: {
    type: "FASADESIZE",
    val: "int",
    NAME: "Размер фасада 4",
    SORT: 1350,
  },
  FASADESIZE5: {
    type: "FASADESIZE",
    val: "int",
    NAME: "Размер фасада 5",
    SORT: 1350,
  },

  FASADESIZEWIDTH1: {
    type: false,
    val: "int",
    NAME: "Ширина фасада 1",
    SORT: 1350,
  },
  FASADESIZEWIDTH2: {
    type: false,
    val: "int",
    NAME: "Ширина фасада 2",
    SORT: 1350,
  },
  FASADESIZEWIDTH3: {
    type: false,
    val: "int",
    NAME: "Ширина фасада 3",
    SORT: 1350,
  },
  FASADESIZEWIDTH4: {
    type: false,
    val: "int",
    NAME: "Ширина фасада 4",
    SORT: 1350,
  },
  FASADESIZEWIDTH5: {
    type: false,
    val: "int",
    NAME: "Ширина фасада 5",
    SORT: 1350,
  },

  GLASS: { type: "GLASS", val: "int", NAME: "Стекло", SORT: 700 },
  GLASS1: { type: "GLASS", val: "int", NAME: "Стекло 1", SORT: 1400 },
  GLASS2: { type: "GLASS", val: "int", NAME: "Стекло 2", SORT: 1500 },
  GLASS3: { type: "GLASS", val: "int", NAME: "Стекло 3", SORT: 1600 },
  GLASS4: { type: "GLASS", val: "int", NAME: "Стекло 4", SORT: 1700 },
  GLASS5: { type: "GLASS", val: "int", NAME: "Стекло 5", SORT: 1700 },

  PATINA: { type: "PATINA", val: "int", NAME: "Патина", SORT: 1800 },
  PATINA1: { type: "PATINA", val: "int", NAME: "Патина 1", SORT: 1800 },
  PATINA2: { type: "PATINA", val: "int", NAME: "Патина 2", SORT: 1800 },
  PATINA3: { type: "PATINA", val: "int", NAME: "Патина 3", SORT: 1800 },
  PATINA4: { type: "PATINA", val: "int", NAME: "Патина 4", SORT: 1800 },
  PATINA5: { type: "PATINA", val: "int", NAME: "Патина 5", SORT: 1800 },

  SHOWCASE: { type: "SHOWCASE", val: "int", NAME: "Тип витрины", SORT: 1800 },
  SHOWCASE1: { type: "SHOWCASE", val: "int", NAME: "Тип витрины 1", SORT: 1800 },
  SHOWCASE2: { type: "SHOWCASE", val: "int", NAME: "Тип витрины 2", SORT: 1800 },
  SHOWCASE3: { type: "SHOWCASE", val: "int", NAME: "Тип витрины 3", SORT: 1800 },
  SHOWCASE4: { type: "SHOWCASE", val: "int", NAME: "Тип витрины 4", SORT: 1800 },
  SHOWCASE5: { type: "SHOWCASE", val: "int", NAME: "Тип витрины 5", SORT: 1800 },

  PALETTE: { type: "PALETTE", val: "int", NAME: "Палитра", SORT: 1800 },
  PALETTE1: { type: "PALETTE", val: "int", NAME: "Палитра 1", SORT: 1800 },
  PALETTE2: { type: "PALETTE", val: "int", NAME: "Палитра 2", SORT: 1800 },
  PALETTE3: { type: "PALETTE", val: "int", NAME: "Палитра 3", SORT: 1800 },
  PALETTE4: { type: "PALETTE", val: "int", NAME: "Палитра 4", SORT: 1800 },
  PALETTE5: { type: "PALETTE", val: "int", NAME: "Палитра 5", SORT: 1800 },

  FASADEALIGN: {
    type: "FASADEALIGN",
    val: "list",
    NAME: "Сторона открывания",
    SORT: 1800,
    VALUE: { left: "Левая", right: "Правая" },
  },
  FASADEALIGN1: {
    type: "FASADEALIGN",
    val: "list",
    NAME: "Сторона открывания 1",
    SORT: 1800,
  },
  FASADEALIGN2: {
    type: "FASADEALIGN",
    val: "list",
    NAME: "Сторона открывания 2",
    SORT: 1800,
  },
  FASADEALIGN3: {
    type: "FASADEALIGN",
    val: "list",
    NAME: "Сторона открывания 3",
    SORT: 1800,
  },
  FASADEALIGN4: {
    type: "FASADEALIGN",
    val: "list",
    NAME: "Сторона открывания 4",
    SORT: 1800,
  },
  FASADEALIGN5: {
    type: "FASADEALIGN",
    val: "list",
    NAME: "Сторона открывания 5",
    SORT: 1800,
  },

  FASADEFIRST: {
    type: "FASADEFIRST",
    val: "list",
    NAME: "Передний фасад",
    SORT: 1800,
    VALUE: { left: "Левый", right: "Правый" },
  },

  MILLING: { type: "MILLING", val: "int", NAME: "Фрезеровка", SORT: 200 },
  MILLING1: { type: "MILLING", val: "int", NAME: "Фрезеровка 1", SORT: 1800 },
  MILLING2: { type: "MILLING", val: "int", NAME: "Фрезеровка 2", SORT: 1900 },
  MILLING3: { type: "MILLING", val: "int", NAME: "Фрезеровка 3", SORT: 2000 },
  MILLING4: { type: "MILLING", val: "int", NAME: "Фрезеровка 4", SORT: 2100 },
  MILLING5: { type: "MILLING", val: "int", NAME: "Фрезеровка 5", SORT: 2100 },

  USLUGI: { type: "USLUGI", val: "array", NAME: "Услуга", SORT: 2110 },
  USLUGIL: { type: "USLUGI", val: "array", NAME: "Услуга левая часть", SORT: 2120 },
  USLUGIR: {
    type: "USLUGI",
    val: "array",
    NAME: "Услуга правая часть",
    SORT: 2130,
  },
  USLUGI1: { type: "USLUGI", val: "array", NAME: "Услуга 1", SORT: 2201 },
  USLUGI2: { type: "USLUGI", val: "array", NAME: "Услуга 2", SORT: 2202 },
  USLUGI3: { type: "USLUGI", val: "array", NAME: "Услуга 3", SORT: 2203 },
  USLUGI4: { type: "USLUGI", val: "array", NAME: "Услуга 4", SORT: 2204 },
  USLUGI5: { type: "USLUGI", val: "array", NAME: "Услуга 5", SORT: 2205 },

  USLUGIraspil: { type: false, val: "str", NAME: "Распил", SORT: 2300 },

  PROFILE: { type: "USLUGI", val: "int", NAME: "Тип завала", SORT: 2200 },
  FILLING: { type: "FILLING", val: "int", NAME: "Вариант компоновки", SORT: 2400 },

  FASADETYPE: { type: "FASADETYPE", val: "int", NAME: "Тип фасада", SORT: 2500 },
  FASADETYPE1: { type: "FASADETYPE", val: "int", NAME: "Тип фасада 1", SORT: 2510 },
  FASADETYPE2: { type: "FASADETYPE", val: "int", NAME: "Тип фасада 2", SORT: 2520 },
  FASADETYPE3: { type: "FASADETYPE", val: "int", NAME: "Тип фасада 3", SORT: 2530 },
  FASADETYPE4: { type: "FASADETYPE", val: "int", NAME: "Тип фасада 4", SORT: 2540 },
  FASADETYPE5: { type: "FASADETYPE", val: "int", NAME: "Тип фасада 5", SORT: 2550 },

  SECTIONS: { type: false, val: "int", NAME: "Размер секции", SORT: 2550 },
  SECTIONS1: { type: false, val: "int", NAME: "Размер секции 1", SORT: 2550 },
  SECTIONS2: { type: false, val: "int", NAME: "Размер секции 2", SORT: 2550 },
  SECTIONS3: { type: false, val: "int", NAME: "Размер секции 3", SORT: 2550 },
  SECTIONS4: { type: false, val: "int", NAME: "Размер секции 4", SORT: 2550 },
  SECTIONS5: { type: false, val: "int", NAME: "Размер секции 5", SORT: 2550 },

  SHELFPOSITION: { type: false, val: "int", NAME: "Позиции полок", SORT: 2550 },
  SHELFPOSITION1: { type: false, val: "int", NAME: "Позиции полок 1", SORT: 2550 },
  SHELFPOSITION2: { type: false, val: "int", NAME: "Позиции полок 2", SORT: 2550 },
  SHELFPOSITION3: { type: false, val: "int", NAME: "Позиции полок 3", SORT: 2550 },
  SHELFPOSITION4: { type: false, val: "int", NAME: "Позиции полок 4", SORT: 2550 },
  SHELFPOSITION5: { type: false, val: "int", NAME: "Позиции полок 5", SORT: 2550 },
  SHELFPOSITION6: { type: false, val: "int", NAME: "Позиции полок 6", SORT: 2550 },
  SHELFPOSITION7: { type: false, val: "int", NAME: "Позиции полок 7", SORT: 2550 },
  SHELFPOSITION8: { type: false, val: "int", NAME: "Позиции полок 8", SORT: 2550 },
  SHELFPOSITION9: { type: false, val: "int", NAME: "Позиции полок 9", SORT: 2550 },
  SHELFPOSITION10: {
    type: false,
    val: "int",
    NAME: "Позиции полок 10 ",
    SORT: 2550,
  },

  SECTIONSFILLING: {
    type: "PRODUCTS",
    val: "int",
    NAME: "Наполнение секции",
    SORT: 2550,
  },
  SECTIONSFILLING1: {
    type: "PRODUCTS",
    val: "int",
    NAME: "Наполнение секции 1",
    SORT: 2550,
  },
  SECTIONSFILLING2: {
    type: "PRODUCTS",
    val: "int",
    NAME: "Наполнение секции 2",
    SORT: 2550,
  },
  SECTIONSFILLING3: {
    type: "PRODUCTS",
    val: "int",
    NAME: "Наполнение секции 3",
    SORT: 2550,
  },
  SECTIONSFILLING4: {
    type: "PRODUCTS",
    val: "int",
    NAME: "Наполнение секции 4",
    SORT: 2550,
  },
  SECTIONSFILLING5: {
    type: "PRODUCTS",
    val: "int",
    NAME: "Наполнение секции 5",
    SORT: 2550,
  },
  SECTIONSFILLING6: {
    type: "PRODUCTS",
    val: "int",
    NAME: "Наполнение секции 6",
    SORT: 2550,
  },
  SECTIONSFILLING7: {
    type: "PRODUCTS",
    val: "int",
    NAME: "Наполнение секции 7",
    SORT: 2550,
  },
  SECTIONSFILLING8: {
    type: "PRODUCTS",
    val: "int",
    NAME: "Наполнение секции 8",
    SORT: 2550,
  },
  SECTIONSFILLING9: {
    type: "PRODUCTS",
    val: "int",
    NAME: "Наполнение секции 9",
    SORT: 2550,
  },
  SECTIONSFILLING10: {
    type: "PRODUCTS",
    val: "int",
    NAME: "Наполнение секции 10",
    SORT: 2550,
  },
  MECHANISM: {
    type: "MECHANISM",
    val: "int",
    NAME: "Подъемный механизм",
    SORT: 2560,
  },
};
