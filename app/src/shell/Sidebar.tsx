import {Link} from 'react-router';
import {Activity, MessageSquare, Settings2} from 'lucide-react';
import {Button, IconButton, Popover} from '../ui/index.ts';
import {useChatBusy} from '../api/chat.ts';
import {JobsPanel, useActiveJobCount} from './JobsPanel.tsx';
import {NavList} from './nav.tsx';
import {SystemStats} from './SystemStats.tsx';
import {ThemeControls} from './ThemeControls.tsx';
import {WorkerStatus} from './WorkerStatus.tsx';
import s from './Sidebar.module.css';

export function Mark(): React.JSX.Element { return <span className={s.mark} aria-hidden />; }

export function StudioHeader({onChat}: {onChat(): void}): React.JSX.Element {
  const busy = useChatBusy() !== null;
  const count = useActiveJobCount();
  return (
    <header className={s.header}>
      <Link to="/" className={s.logo}><Mark />Reel Studio</Link>
      <Popover align="end" trigger={<IconButton label={count ? `Tác vụ (${count} đang chạy)` : 'Tác vụ'}
        icon={<span className={s.icon}><Activity size={19} />{count > 0 && <span className={s.dot} />}</span>} />}>
        <div className={s.panel}><JobsPanel /><SystemStats /><WorkerStatus /></div>
      </Popover>
      <Popover align="end" trigger={<IconButton label="Giao diện và cỡ chữ" icon={<Settings2 size={19} />} />}>
        <div className={s.panel}><ThemeControls /></div>
      </Popover>
      <Button variant="ghost" icon={<MessageSquare size={17} aria-hidden />} onClick={onChat}>Chat với AI{busy && <span className={s.dot} aria-label="AI đang chạy" />}</Button>
    </header>
  );
}

export function Sidebar(): React.JSX.Element {
  return <aside className={s.side}><NavList compact /></aside>;
}
