import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BookOpen, Brain, CalendarDays, NotebookPen, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { Card, PageHeader } from '../components/ui';
import { ReviewsPage } from './ReviewsPage';
import { LibraryPage } from './LibraryPage';
import { LearningPage } from './LearningPage';
import { SelfControlPage } from './SelfControlPage';
import { InsightsPage } from './InsightsPage';

type Telemetry = { history: { date: string; checkins: number; clean: number; slips: number; habits: number }[] };
type Settings = { religion?: string; faith_tradition?: string };
function dateKey(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  return parts.find(part => part.type === 'year')!.value + '-' + parts.find(part => part.type === 'month')!.value + '-' + parts.find(part => part.type === 'day')!.value;
}

export function SecondBrainPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'journal'|'library'|'telemetry'>(requestedTab === 'library' || requestedTab === 'telemetry' ? requestedTab : 'journal');
  useEffect(() => { setActiveTab(requestedTab === 'library' || requestedTab === 'telemetry' ? requestedTab : 'journal'); }, [requestedTab]);
  const selectTab = (tab: 'journal'|'library'|'telemetry') => { setActiveTab(tab); setSearchParams({ tab }, { replace: true }); };
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api<Settings>('/settings') });
  const religionSetting = (settings.data?.religion || settings.data?.faith_tradition || 'none').toLowerCase();
  const religion = ['none','general','prefer_not_to_say','other','secular'].includes(religionSetting) ? 'none' : religionSetting;
  const today = dateKey(new Date());
  const windowEnds = useMemo(() => {
    const end = new Date(today + 'T12:00:00');
    const prior30 = new Date(end); prior30.setDate(prior30.getDate() - 30);
    const prior60 = new Date(end); prior60.setDate(prior60.getDate() - 60);
    return { prior30: dateKey(prior30), prior60: dateKey(prior60) };
  }, [today]);
  const telemetry = useQuery({ queryKey: ['self-control', today], queryFn: () => api<Telemetry>('/self-control?date=' + today), enabled: activeTab === 'telemetry' });
  const telemetryPrior30 = useQuery({ queryKey: ['self-control', windowEnds.prior30], queryFn: () => api<Telemetry>('/self-control?date=' + windowEnds.prior30), enabled: activeTab === 'telemetry' });
  const telemetryPrior60 = useQuery({ queryKey: ['self-control', windowEnds.prior60], queryFn: () => api<Telemetry>('/self-control?date=' + windowEnds.prior60), enabled: activeTab === 'telemetry' });
  const days = useMemo(() => {
    const end = new Date(today + 'T12:00:00');
    return Array.from({ length: 90 }, (_, index) => {
      const date = new Date(end);
      date.setDate(date.getDate() - (89 - index));
      return dateKey(date);
    });
  }, [today]);
  const activity = new Map([...(telemetryPrior60.data?.history || []), ...(telemetryPrior30.data?.history || []), ...(telemetry.data?.history || [])].map(item => [item.date, item]));
  const journalTitle = religion === 'islam' ? 'Daily Journal & Muhasabah' : 'Daily Journal & Reflection';
  return <div className="second-brain-room">
    <PageHeader eyebrow="ROOM 04 / PERSONAL KNOWLEDGE" title="Second Brain" description="A private place to think clearly, capture what matters, learn deliberately and see the patterns forming over time." />
    <nav className="second-brain-tabs" aria-label="Second Brain sections">
      <button type="button" className={activeTab === 'journal' ? 'is-active' : ''} aria-pressed={activeTab === 'journal'} onClick={() => selectTab('journal')}><NotebookPen size={15}/> Daily Journal</button>
      <button type="button" className={activeTab === 'library' ? 'is-active' : ''} aria-pressed={activeTab === 'library'} onClick={() => selectTab('library')}><BookOpen size={15}/> Notes & Library</button>
      <button type="button" className={activeTab === 'telemetry' ? 'is-active' : ''} aria-pressed={activeTab === 'telemetry'} onClick={() => selectTab('telemetry')}><CalendarDays size={15}/> Habit & Life Telemetry</button>
    </nav>
    {activeTab === 'journal' && <section className="second-brain-panel">
      <div className="second-brain-section-heading"><div><span className="eyebrow">NOTICE / RECORD / LEARN</span><h2>{journalTitle}</h2><p>Write honestly, revisit earlier entries and carry one useful insight forward.</p></div><Sparkles size={18}/></div>
      <ReviewsPage embedded />
    </section>}
    {activeTab === 'library' && <section className="second-brain-panel">
      <div className="second-brain-section-heading"><div><span className="eyebrow">CAPTURE / CONNECT / STUDY</span><h2>Notes, references & learning</h2><p>Keep fleeting ideas, durable notes, reading and structured learning in one searchable workspace.</p></div><Brain size={18}/></div>
      <LibraryPage embedded />
      <LearningPage embedded />
    </section>}
    {activeTab === 'telemetry' && <section className="second-brain-panel">
      <div className="second-brain-section-heading"><div><span className="eyebrow">CONSISTENCY / PATTERNS / PROGRESS</span><h2>90-day consistency window</h2><p>Only dated activity returned by your workspace is illuminated; an empty cell means no record is available for that day.</p></div><CalendarDays size={18}/></div>
      <Card className="atlas-90day-card">
        <div className="card-heading"><div><h2>Daily activity matrix</h2><p>Last 90 calendar days · habit and self-control records</p></div><span className="status-pill">{Array.from(activity.values()).filter(item => item.checkins + item.habits > 0).length} recorded days</span></div>
        <div className="atlas-90day-matrix" role="img" aria-label="Ninety-day activity matrix. Active cells represent dates with recorded habit or self-control activity.">
          {days.map(date => { const item = activity.get(date); const count = item ? item.checkins + item.habits : 0; const level = count > 0 ? (item && item.slips > 0 && item.clean === 0 ? 'is-partial' : 'is-active') : ''; return <span key={date} className={'atlas-90day-cell ' + level} title={date + (count ? ' · ' + count + ' recorded check-ins' : ' · no returned record')}/>; })}
        </div>
        <div className="atlas-90day-legend"><i className="is-active"/> Recorded activity <i/> No record returned <i className="is-partial"/> Mixed / recovery record</div>
      </Card>
      <SelfControlPage embedded />
      <InsightsPage embedded />
    </section>}
  </div>;
}
