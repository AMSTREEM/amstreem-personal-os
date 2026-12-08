import { useMemo, useState } from 'react';
import { LifeConstellation } from '../components/fx/AtlasEngines';
import { ArrowRight, Archive, BookOpen, BriefcaseBusiness, Compass, Focus, Heart, Inbox, Layers3, Leaf, Target, TrendingUp, Users, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import './blueprint.css';

type BlueprintProject = { id: number; title: string; goal_id: number | null };
type BlueprintPath = { id: number; title: string; goal_id: number | null };
type BlueprintGoal = {
  id: number;
  title: string;
  detail: string;
  target_date: string | null;
  status: string;
  category?: string;
  horizon?: 'short-term' | 'long-term';
  focus_minutes?: number;
  linked_tasks?: number;
  completed_tasks?: number;
};

function formatTarget(date: string | null) {
  if (!date) return 'No target date';
  return 'Target ' + new Intl.DateTimeFormat('en-NG', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Africa/Lagos' }).format(new Date(date + 'T12:00:00'));
}

function formatFocus(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? hours + 'h' + (remainder ? ' ' + remainder + 'm' : '') : remainder + 'm';
}

export function BlueprintPage() {
  const [selectedArea, setSelectedArea] = useState('all');
  const goalsQuery = useQuery({ queryKey: ['goals'], queryFn: () => api<BlueprintGoal[]>('/goals') });
  const projectsQuery = useQuery({ queryKey: ['projects'], queryFn: () => api<BlueprintProject[]>('/projects') });
  const pathsQuery = useQuery({ queryKey: ['learning-paths'], queryFn: () => api<BlueprintPath[]>('/learning/paths') });
  const goals = goalsQuery.data || [];
  const projects = projectsQuery.data || [];
  const paths = pathsQuery.data || [];
  const visibleGoals = goals.filter(goal => goal.status !== 'archived');
  const activeGoals = visibleGoals.filter(goal => goal.status === 'active');
  const areas = useMemo(() => [...new Set(visibleGoals.map(goal => goal.category?.trim() || 'Personal'))].sort((a, b) => a.localeCompare(b)), [visibleGoals]);
  const filteredGoals = selectedArea === 'all' ? visibleGoals : visibleGoals.filter(goal => (goal.category?.trim() || 'Personal') === selectedArea);
  const focusMinutes = activeGoals.reduce((sum, goal) => sum + (Number(goal.focus_minutes) || 0), 0);
  const goalsWithWork = activeGoals.filter(goal => (goal.linked_tasks || 0) > 0).length;
  const isLoading = goalsQuery.isLoading;

  return (
    <main className="atlas-blueprint page-container">
      <header className="atlas-blueprint__header">
        <div>
          <span className="atlas-blueprint__eyebrow"><Compass size={13} /> YOUR LIFE, CONNECTED</span>
          <h1>Life <em>Constellation.</em></h1>
          <p>A living map of the ten areas that make up your life — and the goals, projects, knowledge and actions connecting them. Start with what matters, then let the system show how the pieces relate.</p>
        </div>
        <Link className="atlas-blueprint__create" to="/goals">Shape your goals <ArrowRight size={15} /></Link>
      </header>

      {goalsQuery.isError && <div className="atlas-blueprint__error" role="alert">Your goals couldn't be loaded. Please refresh and try again.</div>}

      <section className="atlas-blueprint__overview" aria-label="Blueprint overview">
        <article><span><Target size={16}/></span><small>Active directions</small><strong>{isLoading ? '—' : activeGoals.length}</strong></article>
        <article><span><Layers3 size={16}/></span><small>Life areas in motion</small><strong>{isLoading ? '—' : areas.length}</strong></article>
        <article><span><TrendingUp size={16}/></span><small>Goals with linked work</small><strong>{isLoading ? '—' : goalsWithWork}</strong></article>
        <article><span><Focus size={16}/></span><small>Focus invested</small><strong>{isLoading ? '—' : formatFocus(focusMinutes)}</strong></article>
      </section>

      <section className="atlas-blueprint__constellation" aria-label="Connected life map">
        <div className="atlas-blueprint__section-head">
          <div><span className="atlas-blueprint__eyebrow">LIVE MAP / YOUR WORK, CONNECTED</span><h2>See the relationships between your goals, projects and learning.</h2><p>Choose an outcome in the constellation to jump to its connected workspace. The map is built from your actual records.</p></div>
          <Link to="/goals" className="atlas-blueprint__manage">Explore connected work <ArrowRight size={14}/></Link>
        </div>
        <LifeConstellation
          goals={goals.map(({id,title})=>({id,title}))}
          projects={projects.map(({id,title,goal_id})=>({id,title,goal_id}))}
          paths={paths.map(({id,title,goal_id})=>({id,title,goal_id}))}
        />
        {(projectsQuery.isError || pathsQuery.isError) && <p className="atlas-blueprint__error" role="status">Some connections could not be loaded. Your saved goals remain available below.</p>}
      </section>

      <section className="atlas-blueprint__areas">
        <div className="atlas-blueprint__section-head">
          <div><span className="atlas-blueprint__eyebrow">01 / YOUR LIFE AREAS</span><h2>Ten dimensions. One connected life.</h2><p>These are the homes for your responsibilities, interests, relationships and ambitions. Your records stay connected across the system.</p></div>
          <span className="atlas-blueprint__section-count">{areas.length} {areas.length === 1 ? 'area' : 'areas'}</span>
        </div>
        {isLoading ? <div className="atlas-blueprint__area-skeleton"><i/><i/><i/></div> : areas.length ? (
          <div className="atlas-blueprint__area-grid">
            <button type="button" className={'atlas-blueprint__area-card ' + (selectedArea === 'all' ? 'is-selected' : '')} onClick={() => setSelectedArea('all')}>
              <span className="atlas-blueprint__area-icon"><Compass size={17}/></span><small>Everything</small><strong>{visibleGoals.length}</strong><span>Outcomes across your life</span>
            </button>
            {areas.map(area => {
              const areaGoals = visibleGoals.filter(goal => (goal.category?.trim() || 'Personal') === area);
              const areaActive = areaGoals.filter(goal => goal.status === 'active').length;
              return <button type="button" key={area} className={'atlas-blueprint__area-card ' + (selectedArea === area ? 'is-selected' : '')} onClick={() => setSelectedArea(area)}>
                <span className="atlas-blueprint__area-icon"><Layers3 size={17}/></span><small>{area}</small><strong>{areaActive}</strong><span>{areaGoals.length} {areaGoals.length === 1 ? 'outcome' : 'outcomes'}</span>
              </button>;
            })}
          </div>
        ) : (
          <div className="atlas-blueprint__empty">
            <span><Compass size={20}/></span><h3>Your blueprint starts with what matters to you.</h3>
            <p>Create a goal in an area of your life. Atlas will begin shaping this map from your own choices.</p>
            <Link to="/goals">Create your first goal <ArrowRight size={14}/></Link>
          </div>
        )}
      </section>

      <section className="atlas-blueprint__directions">
        <div className="atlas-blueprint__section-head">
          <div><span className="atlas-blueprint__eyebrow">02 / YOUR OUTCOMES</span><h2>{selectedArea === 'all' ? "The things you're working towards" : selectedArea}</h2><p>Each outcome can connect to projects, milestones, actions and focused work.</p></div>
          <Link to="/goals" className="atlas-blueprint__manage">Manage goals <ArrowRight size={14}/></Link>
        </div>
        {isLoading ? <div className="atlas-blueprint__goal-skeleton"><i/><i/></div> : filteredGoals.length ? (
          <div className="atlas-blueprint__goal-grid">
            {filteredGoals.map(goal => {
              const linked = Number(goal.linked_tasks) || 0;
              const completed = Number(goal.completed_tasks) || 0;
              const progress = linked ? Math.min(100, Math.round(completed / linked * 100)) : 0;
              return <article className="atlas-blueprint__goal-card" key={goal.id}>
                <div className="atlas-blueprint__goal-top"><span>{goal.category || 'Personal'} · {goal.horizon || 'long-term'}</span><span className={'atlas-blueprint__status ' + (goal.status === 'completed' ? 'is-complete' : '')}>{goal.status}</span></div>
                <h3>{goal.title}</h3>
                <p>{goal.detail || 'No additional context has been added yet.'}</p>
                <div className="atlas-blueprint__goal-meta"><span>{formatTarget(goal.target_date)}</span><span>{linked} linked actions</span></div>
                {linked ? <><div className="atlas-blueprint__progress-copy"><span>Linked action progress</span><strong>{completed}/{linked}</strong></div><div className="atlas-blueprint__progress"><span style={{width:progress+'%'}}/></div></> : <div className="atlas-blueprint__no-evidence">Ready for its first connected action</div>}
                <Link to={'/goals#atlas-goal-' + goal.id} className="atlas-blueprint__goal-link">Open outcome <ArrowRight size={14}/></Link>
              </article>;
            })}
          </div>
        ) : (
          <div className="atlas-blueprint__empty atlas-blueprint__empty--small">
            <h3>No outcomes in this area yet.</h3><p>Choose an outcome that would make this part of your life more meaningful.</p><Link to="/goals">Add an outcome <ArrowRight size={14}/></Link>
          </div>
        )}
      </section>


      <section className="atlas-blueprint__second-brain">
        <div className="atlas-blueprint__section-head">
          <div><span className="atlas-blueprint__eyebrow">03 / SECOND BRAIN</span><h2>A home for everything worth keeping.</h2><p>Ten life-based libraries organise your knowledge and responsibilities. PARA keeps active work, ongoing areas, useful resources and archives distinct.</p></div>
          <Link to="/actions" className="atlas-blueprint__manage">Open capture inbox <ArrowRight size={14}/></Link>
        </div>
        <div className="atlas-blueprint__folder-grid">
          <Link to="/habits" className="atlas-blueprint__folder"><span>01</span><Heart size={17}/><b>Personal Development</b><small>Habits, routines, goals, journal, books and courses.</small></Link>
          <Link to="/learning-library" className="atlas-blueprint__folder"><span>02</span><BookOpen size={17}/><b>Hobbies</b><small>Interests, personal projects, wishlists and media.</small></Link>
          <Link to="/calendar" className="atlas-blueprint__folder"><span>03</span><Leaf size={17}/><b>Environment</b><small>Home, travel, wardrobe, inventory and surroundings.</small></Link>
          <Link to="/habits" className="atlas-blueprint__folder"><span>04</span><Heart size={17}/><b>Fitness & Health</b><small>Training, nutrition, recovery and sport.</small></Link>
          <Link to="/studio" className="atlas-blueprint__folder"><span>05</span><BriefcaseBusiness size={17}/><b>Business</b><small>Projects, marketing, production, clients and operations.</small></Link>
          <Link to="/finance" className="atlas-blueprint__folder"><span>06</span><Wallet size={17}/><b>Financial</b><small>Income, expenses, assets, liabilities and accounts.</small></Link>
          <Link to="/growth" className="atlas-blueprint__folder"><span>07</span><Users size={17}/><b>Relationships</b><small>People, contacts, conversations and important moments.</small></Link>
          <Link to="/learning-library" className="atlas-blueprint__folder"><span>08</span><Layers3 size={17}/><b>Storage</b><small>Documents, links, media, quotes and useful prompts.</small></Link>
          <Link to="/growth" className="atlas-blueprint__folder"><span>09</span><Archive size={17}/><b>Archive</b><small>Completed, inactive and historical material.</small></Link>
          <Link to="/actions" className="atlas-blueprint__folder atlas-blueprint__folder--inbox"><span>10</span><Inbox size={17}/><b>Inbox</b><small>Unsorted thoughts, ideas, links and things to process.</small></Link>
        </div>
      </section>

      <section className="atlas-blueprint__life-balance">
        <div className="atlas-blueprint__section-head">
          <div><span className="atlas-blueprint__eyebrow">04 / WHEEL OF LIFE</span><h2>Check the balance, not just the output.</h2><p>Review these dimensions weekly. No scores are assumed or filled in for you.</p></div>
          <Link to="/growth" className="atlas-blueprint__manage">Open reviews <ArrowRight size={14}/></Link>
        </div>
        <div className="atlas-blueprint__balance-grid">
          {['Faith & values','Health','Learning','Work & business','Finances','Relationships','Environment','Rest & recreation'].map((area,index)=><div className="atlas-blueprint__balance-item" key={area}><span>{String(index+1).padStart(2,'0')}</span><b>{area}</b><small>Reflect · notice · choose one next step</small></div>)}
        </div>
      </section>

      <section className="atlas-blueprint__operating-system">
        <div className="atlas-blueprint__section-head">
          <div><span className="atlas-blueprint__eyebrow">05 / THE OPERATING LOGIC</span><h2>One system. Four complementary practices.</h2><p>Life areas define what matters. PARA gives information a home. GTD moves commitments forward. Working Out Loud turns progress into learning and connection.</p></div>
        </div>
        <div className="atlas-blueprint__para-grid">
          <Link to="/goals"><span>01 / PARA</span><b>Projects</b><small>Active outcomes with a finish line.</small><ArrowRight size={14}/></Link>
          <Link to="/blueprint"><span>02 / PARA</span><b>Areas</b><small>Ongoing responsibilities to maintain.</small><ArrowRight size={14}/></Link>
          <Link to="/learning-library"><span>03 / PARA</span><b>Resources</b><small>Reference material and interests to revisit.</small><ArrowRight size={14}/></Link>
          <Link to="/growth"><span>04 / PARA</span><b>Archives</b><small>Inactive work and material worth preserving.</small><ArrowRight size={14}/></Link>
        </div>
        <div className="atlas-blueprint__method-details">
          <details><summary><span>GTD / Getting Things Done</span><small>Capture → Clarify → Organise → Reflect → Engage</small></summary><div className="atlas-blueprint__method-body"><p><b>Capture</b> everything that has your attention in one inbox. <b>Clarify</b> what it means and whether it needs action. <b>Organise</b> it into next actions, projects, waiting-for or calendar. <b>Reflect</b> through a weekly reset. <b>Engage</b> by choosing the next action that fits your context, time and energy.</p><Link to="/actions">Process your actions <ArrowRight size={13}/></Link></div></details>
          <details><summary><span>Working Out Loud / WOL</span><small>Relationships · Generosity · Visible work · Discovery · Growth</small></summary><div className="atlas-blueprint__method-body"><p>Work Out Loud even when working independently: keep a visible progress log, write down what you are learning, share useful ideas when appropriate, build genuine relationships over time, and use feedback or reflection to improve. The point is to make work learnable and connected, not to perform for an audience.</p><Link to="/studio">Make work visible in Studio <ArrowRight size={13}/></Link><Link to="/growth">Capture lessons in Reviews <ArrowRight size={13}/></Link></div></details>
        </div>
      </section>

      <footer className="atlas-blueprint__note">
        <span><Compass size={16}/></span>
        <p>This is your starting map, not a scorecard. Your areas and priorities can change as your life changes. Progress is only shown where Atlas has real linked records.</p>
      </footer>
    </main>
  );
}
