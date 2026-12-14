import {useQuery} from '@tanstack/react-query';
import type {LibraryResponse, ProjectDetail, SceneSpec, ScriptPayload, VoiceInfo} from '../../shared/types.ts';
import {variantSkill} from '../../shared/variants.ts';
import {api} from '../api/client.ts';
import {qk} from '../api/hooks.ts';
import {matchSkills, type SkillItem} from './skillPicker.ts';

const actions: Record<string, string> = {
  new: 'Bắt đầu phiên mới',
  resume: 'Tìm cuộc trò chuyện',
  fork: 'Tạo nhánh từ phiên này',
  handoff: 'Bàn giao cho trợ lý khác',
  model: 'Chọn tài khoản và model',
  effort: 'Mức suy luận',
  permissions: 'Quyền thao tác',
  context: 'Xem token và ngữ cảnh',
  compact: 'Tiếp tục trong phiên mới với trích đoạn ngắn',
  diff: 'Xem thay đổi gần nhất',
  status: 'Thông tin phiên',
  skills: 'Các kỹ năng có sẵn',
  compare: 'So sánh hai bản render',
  stop: 'Dừng lượt đang chạy',
  favorites: 'Yêu cầu đã lưu',
};
export const prompts: Record<string, string> = {
  plan: 'Hãy lập kế hoạch từng bước cho yêu cầu sau. Chờ tôi duyệt trước khi thay đổi tệp.',
  draft: 'Dựng bản xem trước từ kịch bản đã duyệt bằng make draft. Kiểm tra các cảnh thay đổi trong Editor, chưa xuất MP4.',
  audit: 'Kiểm tra video bằng tools/audit.py cho dự án hiện tại. Báo lỗi, cảnh báo và các ngoại lệ.',
  render: 'Kiểm tra điều kiện duyệt kịch bản và chất lượng trước khi render phiên bản mới cho dự án hiện tại. Không ghi đè bản cũ.',
  voice: 'Kiểm tra kịch bản đã được duyệt trước khi tạo giọng cho dự án hiện tại.',
};
export type Suggestion = SkillItem & {scene?: SceneSpec; value?: string};
export function suggestions(text: string, skills: SkillItem[], references: Suggestion[]): Suggestion[] {
  const ref = /(?:^|\s)@([^\s]*)$/u.exec(text);
  if (ref) return references.filter(r => (r.name + ' ' + r.description).toLowerCase().includes(ref[1].toLowerCase())).slice(0, 60);
  const all = [
    ...skills.filter(k => k.name === 'make-reel'),
    ...skills.filter(k => k.name === variantSkill),
    ...Object.entries(actions).map(([name, description]) => ({name, description})),
    ...Object.entries(prompts).map(([name, description]) => ({name, description})),
    ...skills.filter(k => k.name !== 'make-reel' && k.name !== variantSkill),
  ];
  return matchSkills(text, all) ?? [];
}
export function useReferences(slug: string | null, enabled: boolean) {
  const project = useQuery({queryKey: qk.project(slug ?? ''), queryFn: () => api<ProjectDetail>('/projects/' + slug), enabled: !!slug});
  const script = useQuery({
    queryKey: qk.script(slug ?? ''),
    queryFn: () => api<ScriptPayload>('/projects/' + slug + '/script'),
    enabled: enabled && !!slug,
  });
  const library = useQuery({queryKey: qk.library, queryFn: () => api<LibraryResponse>('/library'), enabled});
  const voices = useQuery({queryKey: qk.voices, queryFn: () => api<VoiceInfo[]>('/voices'), enabled});
  const data = project.data;
  const refs: Suggestion[] = [];
  if (enabled) {
    if (data) {
      const root = 'projects/' + slug + '/';
      for (const sc of data.storyboard.data.scenes) {
        const seconds = data.timings?.scenes[sc.id]?.duration ?? sc.duration;
        refs.push({
          name: 'cảnh-' + sc.id,
          description: (seconds ? seconds.toFixed(1) + 's · ' : '') + (sc.caption || sc.say || sc.id),
          scene: sc,
          value: '[cảnh ' + sc.id + ']',
        });
      }
      for (const b of script.data?.script?.beats ?? [])
        refs.push({name: b.id, description: b.text, value: '[kịch bản · câu ' + b.id + ']'});
      if (data.storyboard.data.cta) refs.push({name: 'CTA', description: 'Lời kêu gọi hành động', value: '[CTA]'});
      for (const f of ['storyboard.json', 'script.json', 'audit.json']) refs.push({name: f, description: root + f, value: root + f});
      const brand = data.storyboard.data.brand;
      if (brand) refs.push({name: 'facts.md', description: brand, value: 'brands/' + brand + '/facts.md'});
      for (const v of data.versions) refs.push({name: v.name, description: v.file, value: v.file});
    }
    for (const v of voices.data ?? []) refs.push({name: 'giọng-' + v.name, description: 'Giọng đọc', value: '[giọng ' + v.name + ']'});
    for (const [name, e] of Object.entries(library.data?.data ?? {}))
      refs.push({
        name,
        description: 'Footage · ' + e.description,
        value: '[library/' + name + ']',
        scene: {id: name, media: [{src: name}]},
      });
  }
  return {refs, data};
}
