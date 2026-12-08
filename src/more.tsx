// More (SPEC, "More"): the rarely used one-shot actions in one list instead of a launcher command each:
// your profile, settings and tokens pages, copying your public keys, and clearing the cache.

import { Action, ActionPanel, Alert, Clipboard, confirmAlert, Icon, List, showHUD } from '@raycast/api';
import { fetchPublicKeys } from './api/endpoints';
import { profileUrl, web } from './api/urls';
import { showFailure } from './lib/errors';
import { useMe } from './lib/hooks';
import { SHORTCUTS } from './lib/host';
import { clearAll } from './lib/store';

async function copyPublicKeys(login: string) {
  try {
    const keys = await fetchPublicKeys(login);
    if (!keys.trim()) {
      await showHUD('No public keys on your account');
      return;
    }
    await Clipboard.copy(keys);
    await showHUD('Public keys copied');
  } catch (e) {
    await showFailure(e, 'Couldn\'t copy public keys');
  }
}

async function clearCache() {
  const confirmed = await confirmAlert({
    title: 'Clear Cache?',
    message: 'All cached GitHub data and Recently Visited will be removed. Lists are fetched again when opened.',
    icon: Icon.Trash,
    primaryAction: { title: 'Clear Cache', style: Alert.ActionStyle.Destructive },
  });
  if (!confirmed)
    return;
  clearAll();
  await showHUD('Cache cleared');
}

function OpenItem({ id, title, icon, url, keywords }: { id: string, title: string, icon: Icon, url?: string, keywords: string[] }) {
  return (
    <List.Item
      id={id}
      icon={icon}
      title={title}
      keywords={keywords}
      actions={
        url
          ? (
              <ActionPanel>
                <Action.OpenInBrowser url={url} shortcut={SHORTCUTS.openInBrowser} />
              </ActionPanel>
            )
          : undefined
      }
    />
  );
}

export default function Command() {
  const me = useMe();
  const login = me.data?.login;

  return (
    <List isLoading={me.isLoading} searchBarPlaceholder="Profile, settings, tokens, keys, cache…">
      <OpenItem
        id="profile"
        title="My Profile"
        icon={Icon.Person}
        url={login
          ? profileUrl(login)
          : undefined}
        keywords={['profile', 'me', 'user']}
      />
      <OpenItem id="settings" title="My Settings" icon={Icon.Gear} url={web('/settings')} keywords={['settings', 'preferences', 'account']} />
      <OpenItem id="tokens" title="My Tokens" icon={Icon.Key} url={web('/settings/tokens')} keywords={['tokens', 'pat', 'access']} />
      <List.Item
        id="keys"
        icon={Icon.Fingerprint}
        title="Copy Public Keys"
        keywords={['keys', 'ssh', 'public']}
        actions={(
          <ActionPanel>
            {login && <Action title="Copy Public Keys" icon={Icon.Clipboard} onAction={() => void copyPublicKeys(login)} />}
            <Action.OpenInBrowser title="Open SSH Keys Settings" url={web('/settings/keys')} shortcut={SHORTCUTS.openInBrowser} />
          </ActionPanel>
        )}
      />
      <List.Item
        id="cache"
        icon={Icon.Trash}
        title="Clear Cache"
        keywords={['cache', 'clear', 'reset']}
        actions={(
          <ActionPanel>
            <Action title="Clear Cache" icon={Icon.Trash} style={Action.Style.Destructive} onAction={() => void clearCache()} />
          </ActionPanel>
        )}
      />
    </List>
  );
}
