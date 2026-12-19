import assert from 'node:assert/strict';
import test from 'node:test';
import { coachComponentHarness, deferred, flush } from './helpers/coachComponentHarness.ts';

const group = '59cd7f03-d52d-4c2a-a00c-e535d42c13f1';
const event = '277dcfa8-e0b9-4833-9d81-728fce6b9011';
const player = '84148771-d57b-4284-860d-a2cb2491cc27';
const placeholder = '%%drp:playerId:8a985539ef855%%';
const notFound = () => { throw new Error('not-found'); };

test('nested route layouts wait for the request and pass only concrete UUIDs to their children', async () => {
  const request = deferred();
  const layout = coachComponentHarness('app/coach/groups/[id]/planning/[eventId]/players/[playerId]/layout.tsx', {
    modules: {
      'next/server': { connection: () => request.promise },
      'next/navigation': { notFound },
      './RouteIdsProvider': { RouteIdsLoading: 'loading', RouteIdsProvider: 'provider' },
    },
  });
  const render = (ids) => {
    const { children, fallback } = layout.render({ params: Promise.resolve(ids), children: 'page' }).props;
    assert.equal(fallback.type, 'loading');
    return children.type(children.props);
  };
  const ids = { id: group, eventId: event, playerId: player };
  const pending = render(ids);
  assert.equal(await Promise.race([pending, flush().then(() => 'waiting')]), 'waiting');
  request.resolve();
  const result = await pending;
  assert.equal(result.type, 'provider');
  assert.deepEqual(result.props, { ids, children: 'page' });
  for (const name of Object.keys(ids)) {
    await assert.rejects(render({ ...ids, [name]: placeholder }), /not-found/);
  }
});

test('the Coach participants URL opens the current activity roster with its organization context', async () => {
  const view = coachComponentHarness('app/coach/groups/[id]/planning/[eventId]/players/page.tsx', {
    modules: {
      'next/server': { connection: async () => {} },
      'next/navigation': { notFound, redirect: (url) => { throw new Error(url); } },
    },
  });
  for (const [search, suffix] of [[{}, ''], [{ organization_id: group }, '?organization_id=' + group]]) {
    const target = '/coach/groups/' + group + '/planning/' + event + suffix + '#expected-players';
    await assert.rejects(view.render({ params: Promise.resolve({ id: group, eventId: event }), searchParams: Promise.resolve(search) }), { message: target });
  }
});

test('creating a group from an organization redirects with its resolved UUID', async () => {
  const view = coachComponentHarness('app/manager/organizations/[organizationId]/groups/new/page.tsx', {
    modules: {
      'next/server': { connection: async () => {} },
      'next/navigation': { notFound, redirect: (url) => { throw new Error(url); } },
    },
  });
  await assert.rejects(view.render({ params: Promise.resolve({ organizationId: group }) }), { message: '/manager/groups/new?organizationId=' + group });
  await assert.rejects(view.render({ params: Promise.resolve({ organizationId: placeholder }) }), /not-found/);
});
