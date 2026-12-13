import {useState} from 'react';
import {useBrands} from '../../api/hooks.ts';
import {ErrorState, PageHeader, Segmented} from '../../ui/index.ts';
import {HistorySettings} from './HistorySettings.tsx';
import {BrandSection, BrandSkeleton} from './BrandSection.tsx';
import {SettingsForm, type SettingsGroup} from './SettingsForm.tsx';
import s from './Settings.module.css';

export function SettingsScreen(): React.JSX.Element {
  const brands = useBrands();
  const [group, setGroup] = useState<SettingsGroup>('brand');
  return (
    <div className={s.page}>
      <PageHeader title="Thương hiệu & cài đặt" subtitle="Quản lý nhận diện thương hiệu, thiết lập video và tùy chỉnh Reel Studio." />
      <div className={s.settingsTabs}>
        <Segmented<SettingsGroup> className={s.tabList} aria-label="Nhóm cài đặt" value={group} onChange={setGroup} options={[
          {value: 'brand', label: 'Thương hiệu'}, {value: 'defaults', label: 'Video mới'},
          {value: 'av', label: 'Phụ đề & âm thanh'}, {value: 'appearance', label: 'Giao diện'}, {value: 'history', label: 'Lịch sử'},
        ]} />
      </div>
      <div hidden={group !== 'brand'}>
        {brands.isLoading ? <BrandSkeleton />
          : brands.error || !brands.data ? <ErrorState error={brands.error} onRetry={() => void brands.refetch()} />
          : <BrandSection brands={brands.data} />}
      </div>
      <SettingsForm group={group} />
      {group === 'history' && <HistorySettings />}
    </div>
  );
}
