import type { ComponentMetadata, FrameworkAdapter } from './types';

export const DomAdapter: FrameworkAdapter = {
  name: 'dom',
  detect(): ComponentMetadata {
    return { framework: 'dom' };
  },
};
