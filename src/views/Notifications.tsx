// Notifications (SPEC, "Notifications"), Unread or All behind a dropdown, each fresh for 3 minutes under its
// own key. The loader gets the cached lists of both modes, so threads that haven't changed are reused without
// any call.

import type { Notification } from '../api/types';
import type { NotificationFilter } from '../lib/filters';
import { Icon, List } from '@raycast/api';
import { fetchNotifications } from '../api/endpoints';
import { web } from '../api/urls';
import { RetryActions } from '../components/actions';
import { FilterDropdown } from '../components/FilterDropdown';
import { NotificationItem } from '../components/items';
import { errorMessage } from '../lib/errors';
import { FILTERS, NOTIFICATION_TITLES } from '../lib/filters';
import { countLabel } from '../lib/format';
import { useResource, useSessionFilter } from '../lib/hooks';
import { KEYS, NOTIFICATIONS_FRESH_FOR } from '../lib/keys';
import { getEntry } from '../lib/store';

export function NotificationsView() {
  const [stored, setMode] = useSessionFilter<NotificationFilter>(FILTERS.notifications);
  const mode = stored ?? FILTERS.notifications.fallback;
  const all = mode === 'all';
  const res = useResource<Notification[]>(
    KEYS.notificationsIn(mode),
    (previous) => {
      const other = getEntry<Notification[]>(KEYS.notificationsIn(all ? 'unread' : 'all'))?.data ?? [];
      return fetchNotifications(mode, [
        ...other,
        ...(previous ?? []),
      ]);
    },
    { maxAge: NOTIFICATIONS_FRESH_FOR },
  );
  const items = res.data ?? [];
  const unread = all
    ? items.filter(n => n.unread).length
    : items.length;
  const list = {
    openUrl: web('/notifications'),
    onRefresh: () => void res.revalidate(),
  };
  const subtitle = !items.length
    ? undefined
    : all
      ? `${countLabel(items.length, 'notification')} · ${unread} unread`
      : countLabel(items.length, 'notification');
  return (
    <List
      isLoading={res.isLoading}
      navigationTitle="Notifications"
      searchBarPlaceholder="Filter notifications…"
      searchBarAccessory={(
        <FilterDropdown
          config={FILTERS.notifications}
          value={mode}
          titles={NOTIFICATION_TITLES}
          tooltip="Show"
          onChange={setMode}
        />
      )}
    >
      {res.error && !res.data
        ? (
            <List.EmptyView
              icon={Icon.Warning}
              title="Couldn't load notifications"
              description={errorMessage(res.error)}
              actions={<RetryActions onRetry={() => void res.revalidate()} />}
            />
          )
        : (
            <List.EmptyView
              icon={res.isLoading ? Icon.CircleProgress : Icon.Bell}
              title={res.isLoading
                ? 'Loading…'
                : all ? 'No notifications' : 'No unread notifications'}
            />
          )}
      <List.Section title={all ? 'All' : 'Unread'} subtitle={subtitle}>
        {items.map(n => (
          <NotificationItem key={n.threadId} notification={n} list={list} showUnread={all} />
        ))}
      </List.Section>
    </List>
  );
}
