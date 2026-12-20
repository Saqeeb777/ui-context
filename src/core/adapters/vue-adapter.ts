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

    let current: VueComponentInstance | null | undefined = instance;
    let componentName: string | undefined;
    let filePath: string | undefined;
    let steps = 0;

    while (current && steps < 20) {
      const name = current.type?.__name || current.type?.name;
      if (!componentName && name) componentName = name;
      if (!filePath && current.type?.__file) filePath = current.type.__file;
      if (componentName && filePath) break;
      current = current.parent;
      steps++;
    }

    return {
      framework: 'vue',
      componentName,
      filePath,
    };
  },
};
