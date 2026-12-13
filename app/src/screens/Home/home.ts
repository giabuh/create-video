import type {HomeStatus} from '../../../shared/home.ts';
import type {ProjectSummary} from '../../../shared/types.ts';

export function homeProjects(projects: ProjectSummary[], statuses: HomeStatus[]) {
  const bySlug = new Map(statuses.map(s => [s.slug, s]));
  return projects.filter(p => !p.deleting && p.status !== 'deleting').map(project => {
    const info = bySlug.get(project.slug);
    const pending = [...(info?.pending ?? [])];
    const reviewRender = project.status === 'draft' && project.latest && project.latest.kind !== 'draft';
    const renderFirst = !!reviewRender && !pending.length;
    if (reviewRender) pending.push('Xem bản render');
    return {project, pending, renderFirst, status: info?.status, mtime: Math.max(project.mtime, project.latest?.mtime ?? 0, info?.mtime ?? 0)};
  }).sort((a, b) => b.mtime - a.mtime);
}
