import rows from './recipes.json' with {type: 'json'};

// Vietnamese editorial notes for the Shotcraft snapshot linked below. Timing is a suggested starting point.
const source =
  'https://github.com/Vincentwei1021/video-shotcraft/blob/904cc60a5948149c203b9368ac9e162433e880f4/references/shots/';
const preview = 'https://vincentwei1021.github.io/video-shotcraft/media/';
const groups: Record<string, [string, string]> = {
  typography: ['Chữ và tiêu đề', 'Ngắt theo cụm nghĩa, chừa vùng phụ đề. Chờ chữ đứng yên để đọc trước khi thu nhỏ.'],
  interaction: [
    'Thao tác',
    'Đặt tay hoặc con trỏ sát đối tượng. Tách nhịp chạm khỏi nhịp phản hồi để thấy nguyên nhân.',
  ],
  transition: ['Nối cảnh', 'Chọn điểm nhìn chung ở hai đầu. Tránh quét ngang qua mặt người hoặc cắt khi chữ còn chạy.'],
  effects: ['Dẫn mắt', 'Chọn một chi tiết trong vùng an toàn. Giữ nền ổn định khi hiệu ứng đi qua.'],
  data: ['Số liệu', 'Chỉ giữ chỉ số cần so sánh. Dùng số đã xác nhận, giữ nhãn khi biểu đồ đứng yên.'],
  opening: ['Mở đầu', 'Cho thấy chủ thể ngay từ đầu. Đặt câu mở vào vùng trống trên phim, tránh che hành động.'],
  outro: ['Kết video', 'Chọn một hành động cuối. Giữ thông tin liên hệ đứng yên phía trên phụ đề đủ lâu để đọc.'],
  rhythm: ['Nhịp dựng', 'Căn thay đổi theo lời. Để một khoảng tĩnh giữa hai chuyển động mạnh.'],
  camera: ['Máy quay', 'Chọn điểm đích trước khi đổi khung. Kiểm tra cắt dọc ở cả hai đầu và khi máy di chuyển.'],
  'ui-entrance': [
    'Trình bày nội dung',
    'Ưu tiên một vùng chính trên nền sáng hoặc trong suốt. Tách các bước dọc theo hướng đọc.',
  ],
};
export const recipes = rows.map((row) => ({
  ...row,
  group: groups[row.category][0],
  guide: groups[row.category][1],
  source: source + row.category + '/' + row.id + '.md',
  variants: row.variants.map(({key, label}) => ({key, label, url: preview + key + '.mp4'})),
}));
export type Recipe = (typeof recipes)[number];

function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const index = recipes.map((recipe) => {
  const title = normalize(recipe.title);
  const text = normalize(
    [recipe.intent, recipe.group, recipe.id, ...recipe.variants.flatMap((v) => [v.key, v.label])].join(' '),
  );
  return {recipe, title, text, words: new Set((title + ' ' + text).split(' '))};
});

export function findRecipes(query: string): Recipe[] {
  const q = normalize(query);
  if (!q) return recipes;
  const terms = [...new Set(q.split(' '))];
  return index
    .map(({recipe, title, text, words}) => {
      const hits = terms.filter((t) => words.has(t));
      const exact = title.includes(q) || text.includes(q);
      const score =
        hits.length +
        (title === q ? 12 : exact ? 6 : 0) +
        hits.filter((t) => title.split(' ').includes(t)).length * 0.4;
      return {recipe, score, matches: exact || hits.length >= Math.ceil(terms.length * 0.5)};
    })
    .filter((r) => r.matches)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.recipe);
}
