//@ts-nocheck

import UMconstructorClass from "@/components/UMconstructor/ts/UMconstructorClass.ts";
import {GridModule} from "@/components/UMconstructor/types/UMtypes.ts";

export const NO_HINGE_DRILLING_OPTION = 3955910
export const NO_LOOPS_OPTION = 1795067

export default class OptionsManager {
    scope: UMconstructorClass
    constructor(scope: UMconstructorClass) {
        this.scope = scope
    }

    syncNoLoops(grid: GridModule, options) {
        if (!options) return
        if (options.some(opt => +opt.id === NO_HINGE_DRILLING_OPTION && opt.active)) {
            grid.noLoops = true
        } else {
            delete grid.noLoops
        }
    }

    checkOptionsChanged(grid: GridModule) {
        const PROPS = this.scope.UM_STORE.getUMData();

        this.syncNoLoops(grid, PROPS.CONFIG.OPTIONS)
        PROPS.CONFIG.OPTIONS?.forEach(option => {
            switch (+option.id) {
                case 5738924:
                    if(option.active) {
                        grid.noBottom = true
                        grid.horizont = PROPS.CONFIG.HORIZONT = 0
                    }
                    else {
                        delete grid.noBottom
                    }
                    break;
                default:
                    break;
            }
        })

        this.checkNoBackwall(grid)
        this.scope.reset(grid)
    }
    
    checkNoBackwall(grid: GridModule) {
        const PROPS = this.scope.UM_STORE.getUMData();

        if(!PROPS.CONFIG.BACKWALL?.COLOR){
            grid.noBackwall = true
        }
        else {
            grid.noBackwall = false
        }

        return grid.noBackwall
    }

    checkOptionWithoutBottom(grid: GridModule) {
        const PROPS = this.scope.UM_STORE.getUMData();

        if(PROPS.CONFIG.OPTIONS?.find((opt, index) => {
            if (+opt.id === 5738924 && opt.active)
                return opt;
        })) {
            grid.noBottom = true
            grid.horizont = PROPS.CONFIG.HORIZONT = 0
        }
        else {
            delete grid.noBottom
        }

        this.checkNoBackwall(grid)

        return grid.noBottom
    }
}
