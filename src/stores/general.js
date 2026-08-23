import { defineStore, acceptHMRUpdate } from 'pinia';

export const useGeneralStore = defineStore('general', {
  
  state: () => ({
    user: {},
  }),
});

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useGeneralStore, import.meta.hot));
}