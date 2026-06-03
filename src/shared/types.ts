export interface TabGroupRule {
  id: string
  domain: string
  groupName: string
  color?: 'grey' | 'blue' | 'red' | 'yellow' | 'green' | 'pink' | 'purple' | 'cyan' | 'orange'
}

export interface ExtensionSettings {
  enabled: boolean
  autoSortOnOpen: boolean
  rules: TabGroupRule[]
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  autoSortOnOpen: true,
  rules: [],
}
