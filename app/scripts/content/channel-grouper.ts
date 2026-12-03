// modules
import 'requestidlecallback-polyfill';
import {
  type ChannelItemContext,
  ChannelItemContextGroupType,
  type ChannelManipulator,
  type GroupedChannelItemContext,
} from './channel-manipulators/channel-manipulator';
import { logger } from './logger';

// constants
const GROUPING_IDLE_CALLBACK_TIMEOUT = 3 * 1000;
const UPDATE_CHANNEL_LIST_MIN_INTERVAL = 200;
const REGEX_CHANNEL_MATCH = /(^.+?)[-_].*/;
const CHANNEL_NAME_ROOT = '-/';
const REGEX_SEPARATOR = /[-_]/;

// Parsed channel name: segments split by the first and second separators.
// e.g. 'a-b-c-d' -> { prefix: 'a', secondSegment: 'b' }
// A name with only one separator (e.g. 'a-b') has secondSegment = null,
// as does the second-level remainder check (hasSecondSeparator = false).
interface ParsedChannelName {
  prefix: string | null;
  secondSegment: string | null;
  hasSecondSeparator: boolean;
}

function parseChannelName(name: string): ParsedChannelName {
  const firstSeparatorIndex = name.search(REGEX_SEPARATOR);
  if (firstSeparatorIndex === -1) {
    return { prefix: null, secondSegment: null, hasSecondSeparator: false };
  }

  const prefix = name.slice(0, firstSeparatorIndex);
  const afterFirstSeparator = name.slice(firstSeparatorIndex + 1);
  const secondSeparatorIndex = afterFirstSeparator.search(REGEX_SEPARATOR);
  if (secondSeparatorIndex === -1) {
    return { prefix, secondSegment: null, hasSecondSeparator: false };
  }

  return {
    prefix,
    secondSegment: afterFirstSeparator.slice(0, secondSeparatorIndex),
    hasSecondSeparator: true,
  };
}

// Key identifying a second-level group: first-level prefix + second segment.
function secondLevelKey(parsed: ParsedChannelName): string | null {
  if (parsed.prefix === null || parsed.secondSegment === null || !parsed.hasSecondSeparator) {
    return null;
  }
  return `${parsed.prefix}\u0000${parsed.secondSegment}`;
}

// Grouping never crosses a sidebar section boundary: neighbours in a
// different section are treated as absent.
function sameSection(a: ChannelItemContext | undefined, b: ChannelItemContext | undefined): boolean {
  return (a?.sectionKey ?? null) === (b?.sectionKey ?? null);
}

function groupTypeFor(current: string | null, prev: string | null, next: string | null): ChannelItemContextGroupType {
  if (current === null || (current !== prev && current !== next)) {
    return ChannelItemContextGroupType.Alone;
  }
  if (prev !== current && next === current) {
    return ChannelItemContextGroupType.Parent;
  }
  if (next !== current) {
    return ChannelItemContextGroupType.LastChild;
  }
  return ChannelItemContextGroupType.Child;
}

/**
 * Channel Grouping Class
 */
export default class ChannelGrouper {
  private debounceEmitUpdateTimeoutId: number | null;
  private idleCallbackId: number | null;

  constructor(private readonly adapter: ChannelManipulator) {
    this.debounceEmitUpdateTimeoutId = null;
    this.idleCallbackId = null;
  }

  groupingOnIdleAndDebounce(): void {
    if (this.debounceEmitUpdateTimeoutId !== null) {
      window.clearTimeout(this.debounceEmitUpdateTimeoutId);
    }

    // Reduce infinity loop impact
    this.debounceEmitUpdateTimeoutId = window.setTimeout(() => {
      if (this.idleCallbackId !== null) {
        window.cancelIdleCallback(this.idleCallbackId);
      }

      this.idleCallbackId = window.requestIdleCallback(
        () => {
          this.grouping();
        },
        {
          timeout: GROUPING_IDLE_CALLBACK_TIMEOUT,
        },
      );
    }, UPDATE_CHANNEL_LIST_MIN_INTERVAL);
  }

  public grouping(): GroupedChannelItemContext[] | null {
    logger.labeledLog('Grouping all by prefix');

    const channelItemContexts = this.adapter.getChannelItemContexts();
    if (!channelItemContexts) {
      return null;
    }

    const groupedChannelItemContext = this.applyGroupingToContexts(channelItemContexts);

    logger.labeledLog('Grouped channelItemContexts:', groupedChannelItemContext);

    this.adapter.persistGroupedChannelItemContexts(groupedChannelItemContext);

    this.adapter.updateChannelItems(groupedChannelItemContext);

    return groupedChannelItemContext;
  }

  private applyGroupingToContexts(channelItemContexts: ChannelItemContext[]): GroupedChannelItemContext[] {
    const prefixeMap = new Map<number, string | null>();

    // Process for root
    // If next channel name is same as prefix, rename it like 'prefix-/'
    // Second level: if the next channel's first two segments are exactly this
    // channel's name (e.g. this channel is 'proj-a' and the next is
    // 'proj-a-xxx'), rename it like 'proj-a-/' so it becomes the parent of
    // the second-level group.
    channelItemContexts.forEach((context, index) => {
      const nextContext = channelItemContexts[index + 1];
      const nextName = sameSection(context, nextContext) ? (nextContext?.name ?? null) : null;
      if (nextName === null) {
        return;
      }

      const nextPrefix = nextName.match(REGEX_CHANNEL_MATCH)?.[1] ?? null;
      const isRoot = nextPrefix === context.name;

      if (isRoot) {
        context.name = `${context.name}${CHANNEL_NAME_ROOT}`;
        return;
      }

      const nextParsed = parseChannelName(nextName);
      const currentSegments = context.name.split(REGEX_SEPARATOR);
      const isSecondLevelRoot =
        nextParsed.hasSecondSeparator &&
        currentSegments.length === 2 &&
        nextParsed.prefix === currentSegments[0] &&
        nextParsed.secondSegment === currentSegments[1];

      if (isSecondLevelRoot) {
        context.name = `${context.name}${CHANNEL_NAME_ROOT}`;
      }
    });

    // Get prefix map
    for (const context of channelItemContexts) {
      const prefix = context.name.match(REGEX_CHANNEL_MATCH)?.[1] ?? null;
      prefixeMap.set(context.index, prefix);
    }

    // First-level grouping
    const firstLevelGrouped = channelItemContexts.map((context, index) => {
      const currentPrefix = prefixeMap.get(index) ?? null;
      const prevPrefix = sameSection(context, channelItemContexts[index - 1]) ? (prefixeMap.get(index - 1) ?? null) : null;
      const nextPrefix = sameSection(context, channelItemContexts[index + 1]) ? (prefixeMap.get(index + 1) ?? null) : null;

      // If channelItemType is 'im' or 'mpim', skip grouping
      if (context.channelItemType === 'im' || context.channelItemType === 'mpim') {
        return {
          context,
          prefix: null as string | null,
          groupType: ChannelItemContextGroupType.Alone,
        };
      }

      return {
        context,
        prefix: currentPrefix,
        groupType: groupTypeFor(currentPrefix, prevPrefix, nextPrefix),
      };
    });

    // Second-level keys. A channel can only take part in a second-level group
    // when it belongs to a first-level group; neighbours that do not belong
    // to a first-level group (or are im/mpim) do not count as group members.
    const secondLevelKeyMap = new Map<number, string | null>();
    firstLevelGrouped.forEach(({ context, groupType }, index) => {
      if (groupType === ChannelItemContextGroupType.Alone) {
        secondLevelKeyMap.set(index, null);
        return;
      }
      secondLevelKeyMap.set(index, secondLevelKey(parseChannelName(context.name)));
    });

    // Grouping (first + second level)
    return firstLevelGrouped.map(({ context, prefix, groupType }, index): GroupedChannelItemContext => {
      if (context.channelItemType === 'im' || context.channelItemType === 'mpim') {
        return {
          ...context,
          prefix: null,
          groupType: ChannelItemContextGroupType.Alone,
          subPrefix: null,
          subGroupType: ChannelItemContextGroupType.Alone,
        };
      }

      const currentSecondLevelKey = secondLevelKeyMap.get(index) ?? null;
      const prevSecondLevelKey = sameSection(context, channelItemContexts[index - 1])
        ? (secondLevelKeyMap.get(index - 1) ?? null)
        : null;
      const nextSecondLevelKey = sameSection(context, channelItemContexts[index + 1])
        ? (secondLevelKeyMap.get(index + 1) ?? null)
        : null;

      const subGroupType = groupTypeFor(currentSecondLevelKey, prevSecondLevelKey, nextSecondLevelKey);
      const subPrefix =
        subGroupType === ChannelItemContextGroupType.Alone ? null : parseChannelName(context.name).secondSegment;

      return {
        ...context,
        prefix,
        groupType,
        subPrefix,
        subGroupType,
      };
    });
  }
}
