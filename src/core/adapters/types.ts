export interface ComponentMetadata {
  framework: 'react' | 'vue' | 'dom';
  componentName?: string;
  filePath?: string;
  lineNumber?: number;
  props?: Record<string, string>;
}

export interface FrameworkAdapter {
  name: ComponentMetadata['framework'];
  detect(el: Element): ComponentMetadata | null;
}
