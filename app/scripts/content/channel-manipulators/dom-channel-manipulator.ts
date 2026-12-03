import $ from 'jquery/slim';
import {
  DATA_KEY_CHANNEL_ITEM_CONTENTS_CONTAINER_CHANNEL_TYPE,
  DATA_KEY_CHANNEL_NAME,
  DATA_KEY_CHANNEL_PREFIX,
  DATA_KEY_CHANNEL_SUB_PREFIX,
  DATA_KEY_RAW_CHANNEL_NAME,
  SELECTOR_CHANNEL_ITEM_CONTENTS_CONTAINER,
  SELECTOR_CHANNEL_ITEM_NAME_SELECTOR,
  SELECTOR_CHANNEL_LIST_ITEMS,
} from '../dom-constants';
import {
  type ChannelItemContext,
  ChannelItemContextGroupType,
  type ChannelItemType,
  type ChannelManipulator,
  type GroupedChannelItemContext,
} from './channel-manipulator';

export class DomChannelManipulator implements ChannelManipulator {
  public getChannelItemContexts(): ChannelItemContext[] {
    const $channelItems = $(SELECTOR_CHANNEL_LIST_ITEMS);

    const channelItemContexts = Array.from($channelItems).map((channelItemElement, index): ChannelItemContext => {
      const $channelName = $(channelItemElement).find(SELECTOR_CHANNEL_ITEM_NAME_SELECTOR);
      const $channelContentsContainer = $(channelItemElement).find(SELECTOR_CHANNEL_ITEM_CONTENTS_CONTAINER);
      const dataChannelItemType = $channelContentsContainer.attr(DATA_KEY_CHANNEL_ITEM_CONTENTS_CONTAINER_CHANNEL_TYPE);
      const channelItemType = (dataChannelItemType ?? null) as ChannelItemType;
      const isAlreadyApplied = $channelName.find('span.scg').length > 0;
      let channelName: string;

      // Get ch name
      if (isAlreadyApplied && $channelName.data(DATA_KEY_CHANNEL_NAME)) {
        channelName = $channelName.data(DATA_KEY_CHANNEL_NAME);
      } else {
        channelName = $channelName.text().trim();
      }

      return {
        index,
        name: channelName,
        channelItemType,
      };
    });

    return channelItemContexts;
  }

  public persistGroupedChannelItemContexts(channelItemContexts: GroupedChannelItemContext[]): void {
    const $channelItems = $(SELECTOR_CHANNEL_LIST_ITEMS);

    channelItemContexts.forEach((context, index) => {
      const $channelName = $channelItems.eq(index).find(SELECTOR_CHANNEL_ITEM_NAME_SELECTOR);
      $channelName.data(DATA_KEY_CHANNEL_NAME, context.name);
      $channelName.data(DATA_KEY_CHANNEL_PREFIX, context.prefix);
      $channelName.data(DATA_KEY_CHANNEL_SUB_PREFIX, context.subPrefix);
    });
  }

  public updateChannelItems(channelItemContexts: GroupedChannelItemContext[]): void {
    const $channelItems = $(SELECTOR_CHANNEL_LIST_ITEMS);

    // Use requestAnimationFrame to avoid blocking click events
    requestAnimationFrame(() => {
      $channelItems.each((index: number, channelItem: HTMLElement) => {
        const context = channelItemContexts[index];
        const $channelName = $(channelItem).find(SELECTOR_CHANNEL_ITEM_NAME_SELECTOR);
        const channelItemType = context.channelItemType;
        const prefix: string | null = context.prefix;

        // Skip direct message
        if (channelItemType === 'im') {
          return;
        }

        // Skip blank item
        if ($channelName.length === 0) {
          return;
        }

        // Skip no prefix
        if (prefix === null) {
          return;
        }

        if (context.groupType === ChannelItemContextGroupType.Alone) {
          this.resetChannelName($channelName, context.name);
        } else {
          this.applyGroupingToChannelName($channelName, context);
        }
      });
    });
  }

  private resetChannelName($channelName: JQuery<HTMLElement>, originalName: string): void {
    $channelName
      .removeClass('scg scg-ch-parent scg-ch-child scg-ch-sub-parent scg-ch-sub-child')
      .empty()
      .text(originalName);
  }

  private separatorFor(groupType: ChannelItemContextGroupType): { separator: string; separatorPseudoClass: string } {
    if (groupType === ChannelItemContextGroupType.Parent) {
      return { separator: '┬', separatorPseudoClass: 'scg-ch-separator-pseudo-bottom' };
    }
    if (groupType === ChannelItemContextGroupType.LastChild) {
      return { separator: '└', separatorPseudoClass: 'scg-ch-separator-pseudo-top' };
    }
    return { separator: '├', separatorPseudoClass: 'scg-ch-separator-pseudo-both' };
  }

  // First-level separator for a row inside a second-level group.
  // The first-level branch (horizontal arm) may only appear on the first row
  // of a second-level group; on the remaining rows the first-level line is a
  // plain continuation, otherwise its arm stretches into the second-level
  // column on every row. On the very last row of the first-level group the
  // continuation terminates (line from above only).
  private firstLevelSeparatorFor(context: GroupedChannelItemContext): {
    separator: string;
    separatorPseudoClass: string;
  } {
    const hasSubGroup = context.subPrefix !== null && context.subGroupType !== ChannelItemContextGroupType.Alone;
    if (!hasSubGroup || context.subGroupType === ChannelItemContextGroupType.Parent) {
      return this.separatorFor(context.groupType);
    }
    if (context.groupType === ChannelItemContextGroupType.LastChild) {
      // '│' is a full-height glyph, so clip its lower half; otherwise the
      // line dangles below the last row of the group.
      return { separator: '│', separatorPseudoClass: 'scg-ch-separator-pseudo-top scg-ch-separator-clip-bottom' };
    }
    return { separator: '│', separatorPseudoClass: 'scg-ch-separator-pseudo-both' };
  }

  private applyGroupingToChannelName($channelName: JQuery<HTMLElement>, context: GroupedChannelItemContext): void {
    const isParent = context.groupType === ChannelItemContextGroupType.Parent;
    const { separator, separatorPseudoClass } = this.firstLevelSeparatorFor(context);
    const hasSubGroup = context.subPrefix !== null && context.subGroupType !== ChannelItemContextGroupType.Alone;

    // Display name: after the second separator when a second-level group
    // applies, otherwise after the first separator (existing behaviour).
    const displayName = hasSubGroup
      ? context.name.replace(/^[^_-]+[-_][^_-]+[-_](.*)$/, '$1')
      : context.name.replace(/(^.+?)[-_](.*)/, '$2');

    let subSeparator = '';
    let subSeparatorPseudoClass = '';
    let isSubParent = false;
    if (hasSubGroup) {
      const sub = this.separatorFor(context.subGroupType);
      subSeparator = sub.separator;
      subSeparatorPseudoClass = sub.separatorPseudoClass;
      isSubParent = context.subGroupType === ChannelItemContextGroupType.Parent;
    }

    // Skip no changed: compare the full rendered signature (both separator
    // characters, both prefixes and the display name), so a change in the
    // second-level grouping alone also triggers a redraw.
    const existingSignature = [
      $channelName.find('.scg-ch-prefix').text(),
      $channelName
        .find('.scg-ch-separator')
        .map((_, element) => `${$(element).text()}:${$(element).attr('class') ?? ''}`)
        .get()
        .join(''),
      $channelName.find('.scg-ch-sub-prefix').text(),
      $channelName.find('.scg-ch-name').text(),
    ].join('|');
    const nextSignature = [
      context.prefix ?? '',
      hasSubGroup
        ? `${separator}:scg scg-ch-separator ${separatorPseudoClass}${subSeparator}:scg scg-ch-separator ${subSeparatorPseudoClass}`
        : `${separator}:scg scg-ch-separator ${separatorPseudoClass}`,
      hasSubGroup ? (context.subPrefix ?? '') : '',
      displayName,
    ].join('|');
    if (nextSignature === existingSignature && $channelName.find('span.scg').length > 0) {
      return;
    }

    const spans: JQuery<HTMLElement>[] = [
      $('<span>')
        .addClass('scg scg-ch-prefix')
        .text(context.prefix ?? ''),
      $('<span>').addClass(`scg scg-ch-separator ${separatorPseudoClass}`).text(separator),
    ];

    if (hasSubGroup) {
      spans.push(
        $('<span>')
          .addClass('scg scg-ch-sub-prefix')
          .text(context.subPrefix ?? ''),
        $('<span>').addClass(`scg scg-ch-separator ${subSeparatorPseudoClass}`).text(subSeparator),
      );
    }

    spans.push($('<span>').addClass('scg scg-ch-name').text(displayName));

    $channelName
      .removeClass('scg scg-ch-parent scg-ch-child scg-ch-sub-parent scg-ch-sub-child')
      .addClass(isParent ? 'scg scg-ch-parent' : 'scg scg-ch-child')
      .addClass(hasSubGroup ? (isSubParent ? 'scg scg-ch-sub-parent' : 'scg scg-ch-sub-child') : '')
      .empty()
      .append(spans);
  }
}
