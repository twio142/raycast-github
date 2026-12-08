import { fetchGists } from './api/endpoints';
import { gistsUrl } from './api/urls';
import { useMe } from './lib/hooks';
import { KEYS } from './lib/keys';
import { MyList } from './views/MyList';

export default function Command() {
  const login = useMe().data?.login;
  return <MyList cacheKey={KEYS.myGists} load={() => fetchGists(false)} title="My Gists" webUrl={login && gistsUrl(login)} />;
}
