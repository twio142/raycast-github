import { fetchMyRepos } from './api/endpoints';
import { web } from './api/urls';
import { useMe } from './lib/hooks';
import { KEYS } from './lib/keys';
import { MyList } from './views/MyList';

export default function Command() {
  const login = useMe().data?.login;
  return <MyList cacheKey={KEYS.myRepos} load={fetchMyRepos} title="My Repositories" webUrl={login && web(`/${login}?tab=repositories`)} />;
}
