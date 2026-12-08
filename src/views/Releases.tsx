// Releases (latest 10) and a release's assets (SPEC, "Releases → Assets").

import type { Asset, Release, Repo } from '../api/types';
import { Icon, List } from '@raycast/api';
import { RetryActions } from '../components/actions';
import { AssetItem, ReleaseItem } from '../components/items';
import { errorMessage } from '../lib/errors';
import { useResource } from '../lib/hooks';
import { KEYS } from '../lib/keys';

export function ReleasesView({ repo, load }: { repo: Repo, load: () => Promise<Release[]> }) {
  const res = useResource<Release[]>(KEYS.releases(repo.id), load);
  const list = {
    openUrl: `${repo.url}/releases`,
    onRefresh: () => void res.revalidate(),
  };
  return (
    <List isLoading={res.isLoading} navigationTitle={`${repo.nameWithOwner} Releases`} searchBarPlaceholder="Filter releases…">
      {res.error && !res.data
        ? (
            <List.EmptyView
              icon={Icon.Warning}
              title="Couldn't load releases"
              description={errorMessage(res.error)}
              actions={<RetryActions onRetry={() => void res.revalidate()} />}
            />
          )
        : (
            <List.EmptyView icon={res.isLoading ? Icon.CircleProgress : Icon.Tag} title={res.isLoading ? 'Loading…' : 'No releases'} />
          )}
      {(res.data ?? []).map(release => (
        <ReleaseItem key={release.id} release={release} list={list} />
      ))}
    </List>
  );
}

export function AssetsView({ releaseId, title, load }: { releaseId: string, title: string, load: () => Promise<Asset[]> }) {
  const res = useResource<Asset[]>(KEYS.assets(releaseId), load);
  const list = {
    onRefresh: () => void res.revalidate(),
  };
  return (
    <List isLoading={res.isLoading} navigationTitle={title} searchBarPlaceholder={`Filter assets of ${title}…`}>
      {res.error && !res.data
        ? (
            <List.EmptyView
              icon={Icon.Warning}
              title="Couldn't load assets"
              description={errorMessage(res.error)}
              actions={<RetryActions onRetry={() => void res.revalidate()} />}
            />
          )
        : (
            <List.EmptyView icon={res.isLoading ? Icon.CircleProgress : Icon.Box} title={res.isLoading ? 'Loading…' : 'No assets'} />
          )}
      {(res.data ?? []).map(asset => (
        <AssetItem key={asset.id} asset={asset} list={list} />
      ))}
    </List>
  );
}
