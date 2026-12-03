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
  SELECTOR_CHANNEL_SECTION,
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
    const sectionIds = new Map<Element, string>();
    let currentSectionKey: string | null = null;
    let headingSectionCount = 0;

    const channelItemContexts = Array.from($channelItems).map((channelItemElement, index): ChannelItemContext => {
      // Identify the sidebar section this item belongs to, so grouping can
      // stop at section boundaries. Current Slack renders sections as a
      // tree: a level-1 heading item contains (or precedes) its channels,
      // and there is no section container element, so detect the section
      // from the heading items themselves.
      let sectionKey: string | null;
      const sectionElement =
        channelItemElement.closest(SELECTOR_CHANNEL_SECTION) ??
        channelItemElement.parentElement?.closest('[role="treeitem"]') ??
        null;
      if (sectionElement !== null) {
        if (!sectionIds.has(sectionElement)) {
          sectionIds.set(sectionElement, `section-${sectionIds.size}`);
        }
        sectionKey = sectionIds.get(sectionElement) ?? null;
        currentSectionKey = sectionKey;
      } else {
        // A heading row (level-1 treeitem, or a row without a channel name
        // element) starts a new section for the items that follow it.
        const isHeadingRow =
          channelItemElement.getAttribute('aria-level') === '1' ||
          $(channelItemElement).find(SELECTOR_CHANNEL_ITEM_NAME_SELECTOR).length === 0;
        if (isHeadingRow) {
          headingSectionCount += 1;
          currentSectionKey = `section-heading-${headingSectionCount}`;
        }
        sectionKey = currentSectionKey;
      }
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
        sectionKey,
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
          this.applyGroupingToChannelName($channelName, context, this.firstLevelSeparatorFor(channelItemContexts, index));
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

  private hasSubGroup(context: GroupedChannelItemContext): boolean {
    return context.subPrefix !== null && context.subGroupType !== ChannelItemContextGroupType.Alone;
  }

  // First-level separator.
  // Once a row is inside a second-level group, the first-level line only
  // connects the first-level branch points (second-level group heads and
  // plain first-level members); it is not extended through the remaining
  // rows of a second-level group. On those rows the first-level column is
  // a plain continuation only while a later branch point still follows,
  // and blank (hidden, width preserved) after the last branch point.
  private firstLevelSeparatorFor(
    contexts: GroupedChannelItemContext[],
    index: number,
  ): { separator: string; separatorPseudoClass: string } {
    const context = contexts[index];
    if (!this.hasSubGroup(context)) {
      return this.separatorFor(context.groupType);
    }

    const isBranchPoint = (other: GroupedChannelItemContext): boolean =>
      other.groupType !== ChannelItemContextGroupType.Alone &&
      other.prefix === context.prefix &&
      (other.sectionKey ?? null) === (context.sectionKey ?? null) &&
      (!this.hasSubGroup(other) || other.subGroupType === ChannelItemContextGroupType.Parent);
    const hasLaterBranchPoint = contexts.slice(index + 1).some(isBranchPoint);

    if (context.subGroupType === ChannelItemContextGroupType.Parent) {
      if (context.groupType === ChannelItemContextGroupType.Parent) {
        // When this head is the only branch point of the first-level group
        // (a single second-level group and nothing else), the first-level
        // line has nothing to connect to: draw a plain horizontal bar
        // instead of '┬', with no vertical overlay.
        const branchPointCount = contexts.filter(
          (other) =>
            other.groupType !== ChannelItemContextGroupType.Alone &&
            other.prefix === context.prefix &&
            (other.sectionKey ?? null) === (context.sectionKey ?? null) &&
            (!this.hasSubGroup(other) || other.subGroupType === ChannelItemContextGroupType.Parent),
        ).length;
        if (branchPointCount === 1) {
          return { separator: '─', separatorPseudoClass: 'scg-ch-separator-pseudo-none' };
        }
        return this.separatorFor(ChannelItemContextGroupType.Parent);
      }
      return hasLaterBranchPoint
        ? this.separatorFor(ChannelItemContextGroupType.Child)
        : this.separatorFor(ChannelItemContextGroupType.LastChild);
    }

    if (hasLaterBranchPoint) {
      return { separator: '│', separatorPseudoClass: 'scg-ch-separator-pseudo-both' };
    }
    return { separator: '│', separatorPseudoClass: 'scg-ch-separator-hidden' };
  }

  private applyGroupingToChannelName(
    $channelName: JQuery<HTMLElement>,
    context: GroupedChannelItemContext,
    firstLevelSeparator: { separator: string; separatorPseudoClass: string },
  ): void {
    const isParent = context.groupType === ChannelItemContextGroupType.Parent;
    const { separator, separatorPseudoClass } = firstLevelSeparator;
    const hasSubGroup = this.hasSubGroup(context);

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
