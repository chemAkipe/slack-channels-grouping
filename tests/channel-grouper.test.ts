import { describe, expect, it } from 'vitest';
import ChannelGrouper from '../app/scripts/content/channel-grouper';
import {
  type ChannelItemContext,
  ChannelItemContextGroupType,
  type ChannelManipulator,
  type GroupedChannelItemContext,
} from '../app/scripts/content/channel-manipulators/channel-manipulator';

class MockChannelManipulator implements ChannelManipulator {
  private channels: ChannelItemContext[] = [];
  private groupedChannels: GroupedChannelItemContext[] = [];

  getChannelItemContexts(): ChannelItemContext[] {
    return this.channels;
  }

  persistGroupedChannelItemContexts(channelItemContexts: GroupedChannelItemContext[]): void {
    this.groupedChannels = channelItemContexts;
  }

  updateChannelItems(channelItemContexts: GroupedChannelItemContext[]): void {
    this.groupedChannels = channelItemContexts;
  }

  getGroupedChannelItemContexts(): GroupedChannelItemContext[] {
    return this.groupedChannels;
  }

  setChannels(channels: ChannelItemContext[]): void {
    this.channels = channels;
  }
}

describe('ChannelGrouper test with multiple scenarios', () => {
  const testCases: {
    name: string;
    channels: ChannelItemContext[];
    expected: Partial<GroupedChannelItemContext>[];
  }[] = [
    {
      name: 'only one channel',
      channels: [{ index: 0, name: 'general', channelItemType: 'channel' }],
      expected: [{ prefix: null, groupType: ChannelItemContextGroupType.Alone }],
    },
    {
      name: 'should group channels correctly with various patterns',
      channels: [
        { index: 0, name: 'general', channelItemType: 'channel' },
        { index: 1, name: 'prefix-aaa', channelItemType: 'channel' },
        { index: 2, name: 'prefix-bbb', channelItemType: 'channel' },
        { index: 3, name: 'prefix-ccc', channelItemType: 'channel' },
        { index: 4, name: 'another-xxx', channelItemType: 'channel' },
        { index: 5, name: 'another-yyy', channelItemType: 'channel' },
        { index: 6, name: 'solo-aaa', channelItemType: 'channel' },
        { index: 7, name: 'random', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: null, groupType: ChannelItemContextGroupType.Alone },
        { prefix: 'prefix', groupType: ChannelItemContextGroupType.Parent },
        { prefix: 'prefix', groupType: ChannelItemContextGroupType.Child },
        { prefix: 'prefix', groupType: ChannelItemContextGroupType.LastChild },
        { prefix: 'another', groupType: ChannelItemContextGroupType.Parent },
        { prefix: 'another', groupType: ChannelItemContextGroupType.LastChild },
        { prefix: 'solo', groupType: ChannelItemContextGroupType.Alone },
        { prefix: null, groupType: ChannelItemContextGroupType.Alone },
      ],
    },
    {
      name: 'should handle all channels without prefix',
      channels: [
        { index: 0, name: 'general', channelItemType: 'channel' },
        { index: 1, name: 'random', channelItemType: 'channel' },
        { index: 2, name: 'announcements', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: null, groupType: ChannelItemContextGroupType.Alone },
        { prefix: null, groupType: ChannelItemContextGroupType.Alone },
        { prefix: null, groupType: ChannelItemContextGroupType.Alone },
      ],
    },
    {
      name: 'should handle single group correctly',
      channels: [
        { index: 0, name: 'prefix-aaa', channelItemType: 'channel' },
        { index: 1, name: 'prefix-bbb', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'prefix', groupType: ChannelItemContextGroupType.Parent },
        { prefix: 'prefix', groupType: ChannelItemContextGroupType.LastChild },
      ],
    },
    {
      name: 'should handle multiple different prefixes',
      channels: [
        { index: 0, name: 'a-1', channelItemType: 'channel' },
        { index: 1, name: 'b-1', channelItemType: 'channel' },
        { index: 2, name: 'c-1', channelItemType: 'channel' },
        { index: 3, name: 'a-2', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'a', groupType: ChannelItemContextGroupType.Alone },
        { prefix: 'b', groupType: ChannelItemContextGroupType.Alone },
        { prefix: 'c', groupType: ChannelItemContextGroupType.Alone },
        { prefix: 'a', groupType: ChannelItemContextGroupType.Alone },
      ],
    },
    {
      name: 'should handle mix of prefixed and non-prefixed channels',
      channels: [
        { index: 0, name: 'general', channelItemType: 'channel' },
        { index: 1, name: 'a-1', channelItemType: 'channel' },
        { index: 2, name: 'a-2', channelItemType: 'channel' },
        { index: 3, name: 'random', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: null, groupType: ChannelItemContextGroupType.Alone },
        { prefix: 'a', groupType: ChannelItemContextGroupType.Parent },
        { prefix: 'a', groupType: ChannelItemContextGroupType.LastChild },
        { prefix: null, groupType: ChannelItemContextGroupType.Alone },
      ],
    },
    {
      name: 'should handle single channel groups (Alone cases)',
      channels: [
        { index: 0, name: 'a-1', channelItemType: 'channel' },
        { index: 1, name: 'b-1', channelItemType: 'channel' },
        { index: 2, name: 'c-1', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'a', groupType: ChannelItemContextGroupType.Alone },
        { prefix: 'b', groupType: ChannelItemContextGroupType.Alone },
        { prefix: 'c', groupType: ChannelItemContextGroupType.Alone },
      ],
    },
    {
      name: 'should handle prefixes starting with numbers',
      channels: [
        { index: 0, name: '1-project-a', channelItemType: 'channel' },
        { index: 1, name: '1-project-b', channelItemType: 'channel' },
        { index: 2, name: '2-project-a', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: '1', groupType: ChannelItemContextGroupType.Parent },
        { prefix: '1', groupType: ChannelItemContextGroupType.LastChild },
        { prefix: '2', groupType: ChannelItemContextGroupType.Alone },
      ],
    },
    {
      name: 'should handle prefixes with special characters',
      channels: [
        { index: 0, name: 'a_b-1', channelItemType: 'channel' },
        { index: 1, name: 'a_b-2', channelItemType: 'channel' },
        { index: 2, name: 'a.c-1', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'a', groupType: ChannelItemContextGroupType.Parent },
        { prefix: 'a', groupType: ChannelItemContextGroupType.LastChild },
        { prefix: 'a.c', groupType: ChannelItemContextGroupType.Alone },
      ],
    },
    {
      name: 'should handle very long channel names',
      channels: [
        { index: 0, name: `${'very-long-prefix-'.repeat(10)}1`, channelItemType: 'channel' },
        { index: 1, name: `${'very-long-prefix-'.repeat(10)}2`, channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'very', groupType: ChannelItemContextGroupType.Parent },
        { prefix: 'very', groupType: ChannelItemContextGroupType.LastChild },
      ],
    },
    {
      name: 'should handle large number of channels',
      channels: Array.from({ length: 1000 }, (_, i) => ({
        index: i,
        name: `prefix-${i}`,
        channelItemType: 'channel',
      })),
      expected: [
        { prefix: 'prefix', groupType: ChannelItemContextGroupType.Parent },
        ...Array(998).fill({ prefix: 'prefix', groupType: ChannelItemContextGroupType.Child }),
        { prefix: 'prefix', groupType: ChannelItemContextGroupType.LastChild },
      ],
    },
    {
      name: 'should group channels with same prefix regardless of different structure',
      channels: [
        { index: 0, name: 'prefix-a', channelItemType: 'channel' },
        { index: 1, name: 'prefix-b-c', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'prefix', groupType: ChannelItemContextGroupType.Parent },
        { prefix: 'prefix', groupType: ChannelItemContextGroupType.LastChild },
      ],
    },
    {
      name: 'should handle empty channel list',
      channels: [],
      expected: [],
    },
    {
      name: 'should group channels with including im channels',
      channels: [
        { index: 0, name: 'prefix-a', channelItemType: 'channel' },
        { index: 1, name: 'im-1', channelItemType: 'im' },
        { index: 2, name: 'im-2', channelItemType: 'im' },
        { index: 3, name: 'prefix-b-c', channelItemType: 'channel' },
        { index: 4, name: 'prefix-b-d', channelItemType: 'channel' },
        { index: 5, name: 'mpim-1', channelItemType: 'mpim' },
        { index: 6, name: 'mpim-2', channelItemType: 'mpim' },
        { index: 7, name: 'prefix-b-c', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'prefix', groupType: ChannelItemContextGroupType.Alone },
        { prefix: null, groupType: ChannelItemContextGroupType.Alone },
        { prefix: null, groupType: ChannelItemContextGroupType.Alone },
        { prefix: 'prefix', groupType: ChannelItemContextGroupType.Parent },
        { prefix: 'prefix', groupType: ChannelItemContextGroupType.LastChild },
        { prefix: null, groupType: ChannelItemContextGroupType.Alone },
        { prefix: null, groupType: ChannelItemContextGroupType.Alone },
        { prefix: 'prefix', groupType: ChannelItemContextGroupType.Alone },
      ],
    },
    {
      name: 'should handle realistic channel grouping scenario',
      channels: [
        { index: 0, name: 'a-b-c-a', channelItemType: 'channel' },
        { index: 1, name: 'a-b-c-a-c', channelItemType: 'channel' },
        { index: 2, name: 'chat-cat-c', channelItemType: 'channel' },
        { index: 3, name: 'chat-dog-ed', channelItemType: 'channel' },
        { index: 4, name: 'chat-game', channelItemType: 'channel' },
        { index: 5, name: 'chat-lunch', channelItemType: 'channel' },
        { index: 6, name: 'dev-extension', channelItemType: 'channel' },
        { index: 7, name: 'dev-readme', channelItemType: 'channel' },
        { index: 8, name: 'dev-todo', channelItemType: 'channel' },
        { index: 9, name: 'feed-tech-blog', channelItemType: 'channel' },
        { index: 10, name: 'feed-twitter', channelItemType: 'channel' },
        { index: 11, name: 'general', channelItemType: 'channel' },
        { index: 12, name: 'timeline', channelItemType: 'channel' },
        { index: 13, name: 'zzz-aaa', channelItemType: 'channel' },
        { index: 14, name: 'zzz-aac', channelItemType: 'channel' },
        { index: 15, name: 'zzz-aab', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'a', groupType: ChannelItemContextGroupType.Parent },
        { prefix: 'a', groupType: ChannelItemContextGroupType.LastChild },
        { prefix: 'chat', groupType: ChannelItemContextGroupType.Parent },
        { prefix: 'chat', groupType: ChannelItemContextGroupType.Child },
        { prefix: 'chat', groupType: ChannelItemContextGroupType.Child },
        { prefix: 'chat', groupType: ChannelItemContextGroupType.LastChild },
        { prefix: 'dev', groupType: ChannelItemContextGroupType.Parent },
        { prefix: 'dev', groupType: ChannelItemContextGroupType.Child },
        { prefix: 'dev', groupType: ChannelItemContextGroupType.LastChild },
        { prefix: 'feed', groupType: ChannelItemContextGroupType.Parent },
        { prefix: 'feed', groupType: ChannelItemContextGroupType.LastChild },
        { prefix: null, groupType: ChannelItemContextGroupType.Alone },
        { prefix: null, groupType: ChannelItemContextGroupType.Alone },
        { prefix: 'zzz', groupType: ChannelItemContextGroupType.Parent },
        { prefix: 'zzz', groupType: ChannelItemContextGroupType.Child },
        { prefix: 'zzz', groupType: ChannelItemContextGroupType.LastChild },
      ],
    },
  ];

  testCases.forEach(({ name, channels, expected }) => {
    it(name, () => {
      const mockManipulator = new MockChannelManipulator();
      const channelGrouper = new ChannelGrouper(mockManipulator);

      mockManipulator.setChannels(channels);
      const result = channelGrouper.grouping();

      expect(result).not.toBeNull();
      if (result) {
        expect(result.length).toBe(expected.length);
        result.forEach((channel, index) => {
          expect(channel.prefix).toBe(expected[index].prefix);
          expect(channel.groupType).toBe(expected[index].groupType);
        });
      }
    });
  });
});

describe('ChannelGrouper two-level grouping', () => {
  const { Parent, Child, LastChild, Alone } = ChannelItemContextGroupType;
  const testCases: {
    name: string;
    channels: ChannelItemContext[];
    expected: Partial<GroupedChannelItemContext>[];
  }[] = [
    {
      name: 'should group two levels (proj-a-* / proj-b-*)',
      channels: [
        { index: 0, name: 'proj-a-frontend', channelItemType: 'channel' },
        { index: 1, name: 'proj-a-backend', channelItemType: 'channel' },
        { index: 2, name: 'proj-b-api', channelItemType: 'channel' },
        { index: 3, name: 'proj-b-web', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'proj', groupType: Parent, subPrefix: 'a', subGroupType: Parent },
        { prefix: 'proj', groupType: Child, subPrefix: 'a', subGroupType: LastChild },
        { prefix: 'proj', groupType: Child, subPrefix: 'b', subGroupType: Parent },
        { prefix: 'proj', groupType: LastChild, subPrefix: 'b', subGroupType: LastChild },
      ],
    },
    {
      name: 'should not form a second-level group for a single second segment',
      channels: [
        { index: 0, name: 'proj-a-1', channelItemType: 'channel' },
        { index: 1, name: 'proj-a-2', channelItemType: 'channel' },
        { index: 2, name: 'proj-solo-x', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'proj', groupType: Parent, subPrefix: 'a', subGroupType: Parent },
        { prefix: 'proj', groupType: Child, subPrefix: 'a', subGroupType: LastChild },
        { prefix: 'proj', groupType: LastChild, subPrefix: null, subGroupType: Alone },
      ],
    },
    {
      name: 'should keep names with a single separator at the first level only',
      channels: [
        { index: 0, name: 'proj-a-1', channelItemType: 'channel' },
        { index: 1, name: 'proj-a-2', channelItemType: 'channel' },
        { index: 2, name: 'proj-general', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'proj', groupType: Parent, subPrefix: 'a', subGroupType: Parent },
        { prefix: 'proj', groupType: Child, subPrefix: 'a', subGroupType: LastChild },
        { prefix: 'proj', groupType: LastChild, subPrefix: null, subGroupType: Alone },
      ],
    },
    {
      name: 'should treat proj-a as the root of the proj-a-* second-level group',
      channels: [
        { index: 0, name: 'proj-a', channelItemType: 'channel' },
        { index: 1, name: 'proj-a-frontend', channelItemType: 'channel' },
        { index: 2, name: 'proj-a-backend', channelItemType: 'channel' },
      ],
      expected: [
        { name: 'proj-a-/', prefix: 'proj', groupType: Parent, subPrefix: 'a', subGroupType: Parent },
        { prefix: 'proj', groupType: Child, subPrefix: 'a', subGroupType: Child },
        { prefix: 'proj', groupType: LastChild, subPrefix: 'a', subGroupType: LastChild },
      ],
    },
    {
      name: 'should keep the first-level root behaviour (dev -> dev-/)',
      channels: [
        { index: 0, name: 'dev', channelItemType: 'channel' },
        { index: 1, name: 'dev-a-x', channelItemType: 'channel' },
        { index: 2, name: 'dev-a-y', channelItemType: 'channel' },
      ],
      expected: [
        { name: 'dev-/', prefix: 'dev', groupType: Parent, subPrefix: null, subGroupType: Alone },
        { prefix: 'dev', groupType: Child, subPrefix: 'a', subGroupType: Parent },
        { prefix: 'dev', groupType: LastChild, subPrefix: 'a', subGroupType: LastChild },
      ],
    },
    {
      name: 'should group two levels with underscore separators',
      channels: [
        { index: 0, name: 'proj_a_frontend', channelItemType: 'channel' },
        { index: 1, name: 'proj_a_backend', channelItemType: 'channel' },
        { index: 2, name: 'proj_b_api', channelItemType: 'channel' },
        { index: 3, name: 'proj_b_web', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'proj', groupType: Parent, subPrefix: 'a', subGroupType: Parent },
        { prefix: 'proj', groupType: Child, subPrefix: 'a', subGroupType: LastChild },
        { prefix: 'proj', groupType: Child, subPrefix: 'b', subGroupType: Parent },
        { prefix: 'proj', groupType: LastChild, subPrefix: 'b', subGroupType: LastChild },
      ],
    },
    {
      name: 'should group two levels with mixed - and _ separators',
      channels: [
        { index: 0, name: 'proj-a_frontend', channelItemType: 'channel' },
        { index: 1, name: 'proj-a_backend', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'proj', groupType: Parent, subPrefix: 'a', subGroupType: Parent },
        { prefix: 'proj', groupType: LastChild, subPrefix: 'a', subGroupType: LastChild },
      ],
    },
    {
      name: 'should not form second-level groups when the first level is Alone',
      channels: [
        { index: 0, name: 'proj-a-1', channelItemType: 'channel' },
        { index: 1, name: 'other-a-1', channelItemType: 'channel' },
        { index: 2, name: 'other-a-2', channelItemType: 'channel' },
      ],
      expected: [
        { prefix: 'proj', groupType: Alone, subPrefix: null, subGroupType: Alone },
        { prefix: 'other', groupType: Parent, subPrefix: 'a', subGroupType: Parent },
        { prefix: 'other', groupType: LastChild, subPrefix: 'a', subGroupType: LastChild },
      ],
    },
    {
      name: 'should not group across sidebar sections',
      channels: [
        { index: 0, name: 'a-1', channelItemType: 'channel', sectionKey: 's1' },
        { index: 1, name: 'a-2', channelItemType: 'channel', sectionKey: 's2' },
      ],
      expected: [
        { prefix: 'a', groupType: Alone, subPrefix: null, subGroupType: Alone },
        { prefix: 'a', groupType: Alone, subPrefix: null, subGroupType: Alone },
      ],
    },
    {
      name: 'should group a lone second-level group per section even when other sections share the prefix',
      channels: [
        { index: 0, name: 'topic-database', channelItemType: 'channel', sectionKey: 'infra' },
        { index: 1, name: 'topic-storage', channelItemType: 'channel', sectionKey: 'infra' },
        { index: 2, name: 'topic-os-apple', channelItemType: 'channel', sectionKey: 'os' },
        { index: 3, name: 'topic-os-google', channelItemType: 'channel', sectionKey: 'os' },
        { index: 4, name: 'topic-os-linux', channelItemType: 'channel', sectionKey: 'os' },
        { index: 5, name: 'topic-os-windows', channelItemType: 'channel', sectionKey: 'os' },
        { index: 6, name: 'topic-kintone', channelItemType: 'channel', sectionKey: 'mgmt' },
        { index: 7, name: 'topic-salesforce', channelItemType: 'channel', sectionKey: 'mgmt' },
      ],
      expected: [
        { prefix: 'topic', groupType: Parent, subPrefix: null, subGroupType: Alone },
        { prefix: 'topic', groupType: LastChild, subPrefix: null, subGroupType: Alone },
        { prefix: 'topic', groupType: Parent, subPrefix: 'os', subGroupType: Parent },
        { prefix: 'topic', groupType: Child, subPrefix: 'os', subGroupType: Child },
        { prefix: 'topic', groupType: Child, subPrefix: 'os', subGroupType: Child },
        { prefix: 'topic', groupType: LastChild, subPrefix: 'os', subGroupType: LastChild },
        { prefix: 'topic', groupType: Parent, subPrefix: null, subGroupType: Alone },
        { prefix: 'topic', groupType: LastChild, subPrefix: null, subGroupType: Alone },
      ],
    },
  ];

  testCases.forEach(({ name, channels, expected }) => {
    it(name, () => {
      const mockManipulator = new MockChannelManipulator();
      const channelGrouper = new ChannelGrouper(mockManipulator);

      mockManipulator.setChannels(channels);
      const result = channelGrouper.grouping();

      expect(result).not.toBeNull();
      if (result) {
        expect(result.length).toBe(expected.length);
        result.forEach((channel, index) => {
          if (expected[index].name !== undefined) {
            expect(channel.name).toBe(expected[index].name);
          }
          expect(channel.prefix).toBe(expected[index].prefix);
          expect(channel.groupType).toBe(expected[index].groupType);
          expect(channel.subPrefix).toBe(expected[index].subPrefix);
          expect(channel.subGroupType).toBe(expected[index].subGroupType);
        });
      }
    });
  });
});
