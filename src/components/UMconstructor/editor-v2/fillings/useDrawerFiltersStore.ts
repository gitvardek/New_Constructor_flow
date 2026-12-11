import { defineStore } from "pinia";
import type { DrawerFilterState } from "./drawerFilters.ts";

export const useDrawerFiltersStore = defineStore("umDrawerFilters", {
  state: () => ({
    byGroup: {} as Partial<Record<string, DrawerFilterState>>,
  }),
});
