export enum ChannelItemContextGroupType {
  Parent = 'parent',
  Child = 'child',
  LastChild = 'lastChild',
  Alone = 'alone',
}

export type ChannelItemType = 'channel' | 'private' | 'im' | 'mpim';

export interface ChannelItemContext {
  index: number;
  name: string;
  channelItemType: ChannelItemType | null;
  // Identifies the sidebar section the item belongs to. Grouping never
  // crosses a section boundary: the same prefix in two sections forms two
  // independent groups. Null when the section cannot be determined (all
  // such items are treated as one section, the pre-existing behaviour).
  sectionKey?: string | null;
}

export interface GroupedChannelItemContext extends ChannelItemContext {
  prefix: string | null;
  groupType: ChannelItemContextGroupType;
  // Second-level (sub) grouping. subPrefix is the second segment when the
  // channel belongs to a second-level group, otherwise null.
  subPrefix: string | null;
  subGroupType: ChannelItemContextGroupType;
}

export interface ChannelManipulator {
  getChannelItemContexts(): ChannelItemContext[];
  persistGroupedChannelItemContexts(channelItemContexts: GroupedChannelItemContext[]): void;
  updateChannelItems(channelItemContexts: GroupedChannelItemContext[]): void;
}
