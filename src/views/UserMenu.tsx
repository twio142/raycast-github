// The user menu (SPEC, "User menu"): header and Repositories (scoped repo search); Follow / Unfollow is an
// action on every item.

import type { Repo, User } from '../api/types';
import { Action, ActionPanel, Icon, List } from '@raycast/api';
import { fetchNode } from '../api/endpoints';
import { FollowSection, RetryActions } from '../components/actions';
import { userIcon } from '../components/items';
import { errorMessage } from '../lib/errors';
import { countLabel } from '../lib/format';
import { useMe, useResource } from '../lib/hooks';
import { SECOND_ACTION, SHORTCUTS } from '../lib/host';
import { KEYS } from '../lib/keys';
import { usePatched } from './RepoMenu';
import { SearchResults } from './SearchResults';

export function UserMenu({ user: given, id }: { user?: User, id?: string }) {
  const userId = given?.id ?? id ?? '';
  const node = useResource<Repo | User>(given
    ? undefined
    : KEYS.node(userId), () => fetchNode(userId));
  const user = usePatched('user', given ?? (node.data?.kind === 'user'
    ? node.data
    : undefined));
  const me = useMe();

  if (!user) {
    return (
      <List isLoading={node.isLoading}>
        {node.error
          ? (
              <List.EmptyView
                icon={Icon.Warning}
                title="User not found"
                description={errorMessage(node.error)}
                actions={<RetryActions onRetry={() => void node.revalidate()} />}
              />
            )
          : (
              <List.EmptyView icon={Icon.CircleProgress} title="Loading…" />
            )}
      </List>
    );
  }

  const isViewer = user.isViewer || me.data?.id === user.id;
  // Follow / Unfollow on every item, unless it's the viewer.
  const follow = isViewer
    ? null
    : <FollowSection user={user} />;
  const title = user.name
    ? `${user.login} (${user.name})`
    : user.login;
  const website = user.websiteUrl
    ? user.websiteUrl.startsWith('http')
      ? user.websiteUrl
      : `https://${user.websiteUrl}`
    : undefined;

  return (
    <List isLoading={node.isLoading} navigationTitle={user.login} searchBarPlaceholder="Filter menu…">
      <List.Item
        id="header"
        icon={userIcon(user)}
        title={title}
        subtitle={user.bio}
        keywords={[
          'profile',
          'homepage',
          'website',
          'url',
          'link',
        ]}
        actions={(
          <ActionPanel title={user.login}>
            <Action.OpenInBrowser url={user.url} shortcut={SHORTCUTS.openInBrowser} />
            {website && <Action.OpenInBrowser title="Open Website" icon={Icon.Globe} url={website} shortcut={SECOND_ACTION} />}
            <Action.CopyToClipboard
              title="Copy Login"
              content={user.login}
              shortcut={website ? undefined : SECOND_ACTION}
            />
            {follow}
          </ActionPanel>
        )}
      />
      {user.repositories > 0 && (
        <List.Item
          id="repositories"
          icon={Icon.Book}
          title="Repositories"
          subtitle={countLabel(user.repositories, 'repo')}
          keywords={['repos', 'repositories']}
          actions={(
            <ActionPanel>
              <Action.Push
                title="Search Repositories"
                icon={Icon.MagnifyingGlass}
                target={<SearchResults type="REPOSITORY" prefix={`${user.isOrg ? 'org' : 'user'}:${user.login}`} />}
              />
              <Action.OpenInBrowser url={`${user.url}?tab=repositories`} shortcut={SHORTCUTS.openInBrowser} />
              {follow}
            </ActionPanel>
          )}
        />
      )}
    </List>
  );
}
