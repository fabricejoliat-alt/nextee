import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadPlayerMarketplace } from '../lib/playerMarketplaceRead.ts';
import { coachComponentHarness, deferred, flush, textContent } from './helpers/coachComponentHarness.ts';

test('one marketplace response replaces context and item reads, without retaining results', async () => {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push([url, options]);
    return Response.json({ sessions: [], completedSessionIds: ['done'] });
  };
  const args = { token: 'fixture-credential', explicitChildId: 'junior', fetcher };
  const [first, second] = await Promise.all([loadPlayerMarketplace(args), loadPlayerMarketplace(args)]);
  assert.deepEqual(first, second);
  assert.deepEqual(first.completedSessionIds, ['done']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], '/api/player/marketplace?view=list&child_id=junior');
  assert.equal(calls[0][1].cache, 'no-store');
  await loadPlayerMarketplace(args);
  assert.equal(calls.length, 2, 'authorization is rechecked after each completed read');
});

test('credentials and explicit children isolate concurrent reads', async () => {
  let calls = 0;
  const fetcher = async () => { calls++; return Response.json({}); };
  await Promise.all([
    loadPlayerMarketplace({ token: 'one', explicitChildId: 'A', fetcher }),
    loadPlayerMarketplace({ token: 'one', explicitChildId: 'B', fetcher }),
    loadPlayerMarketplace({ token: 'two', explicitChildId: 'A', fetcher }),
  ]);
  assert.equal(calls, 3);
  await assert.rejects(loadPlayerMarketplace({ token: '', fetcher }), /Invalid session/);
  assert.equal(calls, 3);
});

test('only a forbidden stored child is retried; an explicit forbidden selection remains an error', async () => {
  const urls = []; let forgotten = false;
  const fetcher = async url => {
    urls.push(url);
    return url.includes('child_id=') ? Response.json({ error: 'Forbidden' }, { status: 403 }) : Response.json({ effectiveUserId: 'permitted' });
  };
  const result = await loadPlayerMarketplace({ token: 'parent', storedChildId: 'revoked', fetcher, forgetStoredChild: () => { forgotten = true; } });
  assert.equal(result.effectiveUserId, 'permitted');
  assert.equal(forgotten, true);
  assert.deepEqual(urls, ['/api/player/marketplace?view=list&child_id=revoked', '/api/player/marketplace?view=list']);
  urls.length = 0;
  await assert.rejects(loadPlayerMarketplace({ token: 'parent', explicitChildId: 'forbidden', storedChildId: 'permitted', fetcher }), /Forbidden/);
  assert.equal(urls.length, 1);
});

test('listing detail loads the request-time ID when the client router still has a prerender placeholder', async (t) => {
  const directory = 'app/player/marketplace/[itemId]';
  const itemId = '8d740815-b833-4bf5-bfdf-a9ed5164ea31';
  const placeholder = '%%drp:itemId:8a985539ef855%%';
  const request = deferred();
  const route = coachComponentHarness(directory + '/page.tsx', {
    modules: {
      'next/server': { connection: () => request.promise },
      './MarketplaceDetailClient': { __esModule: true, default: 'detail', MarketplaceDetailLoading: 'loading' },
    },
  });
  t.after(route.cleanup);
  const resolveDetail = (id) => {
    const { children } = route.render({ params: Promise.resolve({ itemId: id }) }).props;
    return children.type(children.props);
  };
  const pending = resolveDetail(itemId);
  assert.equal(await Promise.race([pending, flush().then(() => 'waiting')]), 'waiting');
  request.resolve();
  const resolved = await pending;
  assert.equal(resolved.props.itemId, itemId);
  assert.equal((await resolveDetail(placeholder)).props.itemId, null);

  const paths = [];
  const detail = coachComponentHarness(directory + '/MarketplaceDetailClient.tsx', {
    props: resolved.props,
    params: { itemId: placeholder },
    modules: { '@/lib/effectivePlayer': { resolveEffectivePlayerContext: async () => ({ role: 'player' }) } },
    fetch: async (url) => {
      paths.push(new URL(url, 'http://localhost').pathname);
      return Response.json({ item: { id: itemId, title: 'Putter junior', created_at: '2026-12-18' } });
    },
  });
  t.after(detail.cleanup);
  detail.render();
  await flush();
  assert.deepEqual(paths, ['/api/player/marketplace/' + itemId]);
  assert.match(textContent(detail.render()), /Putter junior/);
});
