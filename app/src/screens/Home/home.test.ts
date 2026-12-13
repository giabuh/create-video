import {expect, it} from 'vitest';
import type {ProjectSummary, VersionInfo} from '../../../shared/types.ts';
import {homeProjects} from './home.ts';

const project: ProjectSummary = {
  slug: 'a', status: 'new', approved: null, latest: null, sceneCount: 0, totalSeconds: null,
  mtime: 1, size: {width: 1080, height: 1920}, firstCaption: '', voice: null, deleting: null,
};
const latest: VersionInfo = {
  name: 'reel-v1', n: 1, file: 'reel-v1.mp4', bytes: 50, mtime: 3, kind: 'final',
  hasSnapshot: true, approved: false, published: null,
};

it('sorts by recent activity and excludes deleting projects', () => {
  const projects = [project, {...project, slug: 'b', mtime: 4}, {...project, slug: 'c', mtime: 8, status: 'deleting' as const}];
  const rows = homeProjects(projects, [{slug: 'a', mtime: 5, status: 'writing', pending: []}]);
  expect(rows.map(r => r.project.slug)).toEqual(['a', 'b']);
});

it('routes pending content before export review and excludes legacy draft renders', () => {
  const row = {...project, latest, status: 'draft' as const};
  expect(homeProjects([row], [])[0]).toMatchObject({renderFirst: true, mtime: 3});
  expect(homeProjects([row], [{slug: 'a', status: 'review', pending: ['Duyệt'], mtime: 4}])[0])
    .toMatchObject({renderFirst: false, pending: ['Duyệt', 'Xem bản render']});
  expect(homeProjects([{...row, latest: {...latest, kind: 'draft'}}], [])[0].pending).toEqual([]);
});
