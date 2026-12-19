import type { ComponentMetadata, FrameworkAdapter } from './types';

interface VueComponentInstance {
  type?: {
    name?: string;
    __name?: string;
    __file?: string;
  };
  parent?: VueComponentInstance | null;
}

export const VueAdapter: FrameworkAdapter = {
  name: 'vue',
  detect(el: Element): ComponentMetadata | null {
    const instance = (el as unknown as Record<string, VueComponentInstance | undefined>)
      .__vueParentComponent;
    if (!instance) return null;

    const componentName = instance.type?.__name || instance.type?.name;
    const filePath = instance.type?.__file;

    return {
      framework: 'vue',
      componentName,
      filePath,
    };
  },
};
