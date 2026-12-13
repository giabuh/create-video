import {useEffect, useState} from 'react';
import {Menu, MessageSquare} from 'lucide-react';
import {Link, Outlet, useLocation, useMatch} from 'react-router';
import {IconButton, Popover} from '../ui/index.ts';
import {setChatOpen, useChatBusy, useChatOpen} from '../api/chat.ts';
import {isLive, useJobs} from '../api/events.ts';
import {ChatPanel} from './ChatPanel.tsx';
import {JobsPanel} from './JobsPanel.tsx';
import {NavList} from './nav.tsx';
import {WorkerStatus} from './WorkerStatus.tsx';
import {ConnectionBanner} from './ConnectionBanner.tsx';
import {Rail} from './Rail.tsx';
import {ThemeControls} from './ThemeControls.tsx';
import {Mark, Sidebar, StudioHeader} from './Sidebar.tsx';
import s from './Layout.module.css';

function MobileNav({onChat}: {onChat(): void}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const busy = useChatBusy() !== null;
  return (
    <header className={s.mobile}>
      <Link to="/" className={s.brand}><Mark />Reel Studio</Link>
      <div className={s.mobileActions}>
      <IconButton label="Chat với AI" onClick={onChat} icon={<span className={s.chatIcon}><MessageSquare size={22} aria-hidden />{busy && <span className={s.dot} aria-hidden />}</span>} />
      <Popover open={open} onOpenChange={setOpen} align="end" trigger={<IconButton label="Mở menu điều hướng" icon={<Menu size={22} aria-hidden />} />}>
        <div className={s.mobileMenu}>
          <NavList onNavigate={() => setOpen(false)} />
          <JobsPanel />
          <WorkerStatus />
          <ThemeControls />
        </div>
      </Popover>
      </div>
    </header>
  );
}

// Keep frequent job progress updates out of the page and player render trees.
function Workload(): null {
  const busy = useJobs().some(j => isLive(j) && (j.lane === 'gpu' || j.lane === 'render'));
  useEffect(() => {
    document.documentElement.toggleAttribute('data-working', busy);
    return () => document.documentElement.removeAttribute('data-working');
  }, [busy]);
  return null;
}

export function Layout(): React.JSX.Element {
  const chatOpen = useChatOpen();
  const {pathname} = useLocation();
  const compact = pathname.startsWith('/p/'); // editor and renders own their padding
  const editor = useMatch('/p/:slug') !== null;
  const openChat = () => setChatOpen(true);
  useEffect(() => { if (editor) setChatOpen(false); }, [editor]); // the Editor docks its own chat
  return (
    <div className={s.app}>
      <Workload />
      <ConnectionBanner />
      {!compact && <div className={s.desktopNav}><StudioHeader onChat={openChat} /></div>}
      <MobileNav onChat={openChat} />
      {!editor && <ChatPanel open={chatOpen} onOpenChange={setChatOpen} />}
      <div className={s.body}>
        <div className={s.desktopNav}>{compact ? <Rail onChat={openChat} /> : <Sidebar />}</div>
        <main className={`${s.main} ${compact ? s.workspace : s.padded} ${editor ? s.editor : ''}`} data-video-workspace={compact || undefined}>
          <div key={pathname} className={s.page}><Outlet /></div>
        </main>
      </div>
    </div>
  );
}
