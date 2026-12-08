// New Repository (SPEC, "New Repository"): the search text is the name, validated as you type. Raycast
// pre-fills the bar with the `name` argument; Tinycast can't, so there the argument is used while the bar is
// empty (and shown as the placeholder), and typing replaces it.
//
// Availability is checked twice: instantly against the cached My Repos, and live against GitHub
// (`GET /repos/{login}/{name}`, debounced), so a list that hasn't loaded yet or is out of date doesn't let an
// existing name through.

import type { Repo } from '../api/types';
import { Action, ActionPanel, Color, Icon, List, showToast, Toast } from '@raycast/api';
import { useEffect, useState } from 'react';
import { fetchMyRepos, repoExists } from '../api/endpoints';
import { newRepoUrl } from '../api/urls';
import { useMe, useResource } from '../lib/hooks';
import { isTinycast, SECOND_ACTION, SHORTCUTS } from '../lib/host';
import { KEYS } from '../lib/keys';
import { validateRepoName } from '../lib/repos';
import { createRepo } from '../lib/writes';
import { RepoMenu } from './RepoMenu';

const NO_COUNTS = { issues: 0, pullRequests: 0, releases: 0 };
const CHECK_DELAY_MS = 300;

/** The live check's answer for one `login/name`; `exists` is undefined if the request failed. */
interface Remote { key: string, exists?: boolean }

export function NewRepository({ initialName = '' }: { initialName?: string }) {
  const [text, setText] = useState(isTinycast ? '' : initialName);
  const [created, setCreated] = useState<Repo>();
  const [busy, setBusy] = useState(false);
  const [remote, setRemote] = useState<Remote>();
  const me = useMe();
  const myRepos = useResource<Repo[]>(KEYS.myRepos, fetchMyRepos);

  const name = (isTinycast && !text
    ? initialName
    : text).trim();
  const login = me.data?.login;
  const local = validateRepoName(name, login, myRepos.data);
  const key = login && local.valid
    ? `${login}/${name}`.toLowerCase()
    : '';

  useEffect(() => {
    if (!key || !login)
      return;
    let cancelled = false;
    const timer = setTimeout(() => {
      repoExists(login, name).then(
        exists => !cancelled && setRemote({ key, exists }),
        () => !cancelled && setRemote({ key }),
      );
    }, CHECK_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key]);

  if (created)
    return <RepoMenu repo={created} counts={NO_COUNTS} />;

  const answered = remote?.key === key;
  // Until the login has loaded there is nothing to check against yet, so that counts as checking too.
  const checking = local.valid && (!login || !answered);
  const taken = answered && remote?.exists === true;
  const valid = local.valid && !!login && !checking && !taken;
  const message = !local.valid
    ? local.message
    : taken
      ? 'Repository already exists'
      : checking
        ? 'Checking availability…'
        : undefined;

  // The warning is the icon, a coloured tag and the subtitle; ↵ on an unusable name explains why in a toast.
  const status: { icon: List.Item.Props['icon'], tag?: { value: string, color: Color } } = !name
    ? { icon: Icon.PlusCircle }
    : !local.valid
        ? {
            icon: { source: Icon.XMarkCircle, tintColor: Color.Red },
            tag: { value: local.message ?? 'Invalid', color: Color.Red },
          }
        : taken
          ? {
              icon: { source: Icon.XMarkCircle, tintColor: Color.Red },
              tag: { value: 'Taken', color: Color.Red },
            }
          : checking
            ? {
                icon: { source: Icon.Clock, tintColor: Color.SecondaryText },
                tag: { value: 'Checking…', color: Color.SecondaryText },
              }
            : {
                icon: { source: Icon.CheckCircle, tintColor: Color.Green },
                tag: { value: 'Available', color: Color.Green },
              };

  const create = async (isPrivate: boolean) => {
    if (busy)
      return;
    setBusy(true);
    const repo = await createRepo(name, isPrivate);
    setBusy(false);
    if (repo)
      setCreated(repo);
  };

  return (
    <List
      filtering={false}
      isLoading={me.isLoading || myRepos.isLoading || checking || busy}
      navigationTitle="New Repository"
      searchBarPlaceholder={isTinycast && initialName
        ? initialName
        : 'Repository name'}
      onSearchTextChange={setText}
      {...(isTinycast
        ? {}
        : { searchText: text })}
    >
      <List.Item
        id="new-repository"
        icon={status.icon}
        accessories={status.tag
          ? [
              { tag: status.tag },
            ]
          : []}
        title={name
          ? `${login ?? '…'}/${name}`
          : 'Enter repository name'}
        subtitle={message ?? (name ? 'Create public repository' : undefined)}
        actions={(
          <ActionPanel>
            {valid
              ? (
                  <>
                    <Action title="Create Public Repository" icon={Icon.Globe} onAction={() => void create(false)} />
                    <Action
                      title="Create Private Repository"
                      icon={Icon.Lock}
                      shortcut={SECOND_ACTION}
                      onAction={() => void create(true)}
                    />
                  </>
                )
              : (
                  <Action
                    title="Create Repository"
                    icon={Icon.PlusCircle}
                    onAction={() =>
                      void showToast({
                        style: Toast.Style.Failure,
                        title: 'Can\'t create repository',
                        message: message ?? 'Enter a repository name',
                      })}
                  />
                )}
            <Action.OpenInBrowser title="Open on GitHub" url={newRepoUrl(name)} shortcut={SHORTCUTS.openInBrowser} />
          </ActionPanel>
        )}
      />
    </List>
  );
}
