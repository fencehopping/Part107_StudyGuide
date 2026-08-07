"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useRef, useState } from "react";
import { ACS_CODES, ACS_ELEMENTS, CONTENT_COUNTS, CURRENT_CHART_QUESTIONS, OFFICIAL_SAMPLES, QUESTION_BANK, sourceForQuestion } from "@/lib/content";
import { buildMockExam, calculateReadiness, nextLeitner, selectAdaptive, summarizeProgress } from "@/lib/core";
import { EMPTY_PROGRESS, exportProgress, loadProgress, saveProgress, validateImport } from "@/lib/storage";
import type { Confidence, Domain, ProgressData, Question } from "@/lib/types";
import { SOURCES } from "@/data/sources";

type View = "dashboard" | "practice" | "readiness" | "library" | "coastal" | "settings";
type PracticeMode = "adaptive" | "quick" | "topic" | "mock" | "review" | "bookmarked" | "weather" | "chart" | "official";

const DOMAIN_SHORT: Record<Domain, string> = {
  Regulations: "Regulations",
  "Airspace Classification and Operating Requirements": "Airspace",
  Weather: "Weather",
  "Loading and Performance": "Loading",
  Operations: "Operations",
};

const DOMAIN_COLOR: Record<Domain, string> = {
  Regulations: "blue",
  "Airspace Classification and Operating Requirements": "violet",
  Weather: "cyan",
  "Loading and Performance": "amber",
  Operations: "green",
};

function percent(value: number) {
  return `${Math.round(value * 100)}%`;
}

function useCountdown(active: boolean, initialSeconds: number, onExpire: () => void) {
  const [seconds, setSeconds] = useState(initialSeconds);
  const onExpireRef = useRef(onExpire);
  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setSeconds((current) => {
      if (current <= 1) {
        window.clearInterval(timer);
        onExpireRef.current();
        return 0;
      }
      return current - 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return seconds;
}

export default function StudyCoach() {
  const [view, setView] = useState<View>("dashboard");
  const [progress, setProgress] = useState<ProgressData>(EMPTY_PROGRESS);
  const [loaded, setLoaded] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [mode, setMode] = useState<PracticeMode>("adaptive");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [confidence, setConfidence] = useState<Confidence>("unsure");
  const [sessionAnswers, setSessionAnswers] = useState<Record<string, string>>({});
  const [sessionStarted, setSessionStarted] = useState(() => Date.now());
  const [questionStarted, setQuestionStarted] = useState(() => Date.now());
  const [examSubmitted, setExamSubmitted] = useState(false);
  const [notice, setNotice] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadProgress().then((stored) => { setProgress(stored); setLoaded(true); });
    const storedTheme = window.localStorage.getItem("part107-theme");
    const nextTheme = storedTheme === "dark" || (!storedTheme && window.matchMedia("(prefers-color-scheme: dark)").matches) ? "dark" : "light";
    // Theme is a browser preference, so hydration is followed by one intentional sync.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(nextTheme);
    document.documentElement.dataset.theme = nextTheme;
  }, []);

  useEffect(() => {
    if (loaded) void saveProgress(progress);
  }, [progress, loaded]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (mode === "mock" && questions.length && !examSubmitted) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [mode, questions.length, examSubmitted]);

  const readiness = useMemo(() => calculateReadiness(progress, ACS_CODES), [progress]);
  const summary = useMemo(() => summarizeProgress(progress), [progress]);
  const currentQuestion = questions[currentIndex];

  const submitMock = () => {
    if (!questions.length || examSubmitted) return;
    setExamSubmitted(true);
    const correct = questions.filter((question) => sessionAnswers[question.id] === question.correctChoiceId).length;
    const score = Math.round((correct / questions.length) * 100);
    const now = new Date();
    const attempts = questions.map((question) => ({
      id: crypto.randomUUID(), questionId: question.id, conceptId: question.conceptId, domain: question.domain,
      acsCodes: question.acsCodes, type: question.type, difficulty: question.difficulty,
      correct: sessionAnswers[question.id] === question.correctChoiceId, firstAttempt: true,
      confidence: "unsure" as const, responseTimeMs: Math.round((Date.now() - sessionStarted) / questions.length), mode: "mock" as const, at: now.toISOString(),
    }));
    setProgress((current) => ({ ...current, attempts: [...current.attempts, ...attempts], mockResults: [...current.mockResults, { id: crypto.randomUUID(), score, completed: true, at: now.toISOString(), durationSeconds: Math.round((Date.now() - sessionStarted) / 1000) }], studiedDates: [...new Set([...current.studiedDates, now.toISOString().slice(0, 10)])], totalStudySeconds: current.totalStudySeconds + Math.round((Date.now() - sessionStarted) / 1000) }));
  };

  const secondsRemaining = useCountdown(mode === "mock" && questions.length > 0 && !examSubmitted, 7_200, submitMock);

  function startSession(nextMode: PracticeMode, count = 10, domain?: Domain) {
    const seed = Date.now() % 2_147_483_647;
    let nextQuestions: Question[];
    if (nextMode === "mock") nextQuestions = buildMockExam(QUESTION_BANK, seed);
    else if (nextMode === "weather") nextQuestions = selectAdaptive(QUESTION_BANK.filter((question) => question.type === "weather"), progress, seed, count);
    else if (nextMode === "chart") nextQuestions = [...CURRENT_CHART_QUESTIONS, ...selectAdaptive(QUESTION_BANK.filter((question) => question.type === "chart" && !CURRENT_CHART_QUESTIONS.some((current) => current.id === question.id)), progress, seed, Math.max(0, count - CURRENT_CHART_QUESTIONS.length))].slice(0, count);
    else if (nextMode === "official") nextQuestions = OFFICIAL_SAMPLES.slice(0, count);
    else if (nextMode === "review") {
      const concepts = new Set(progress.attempts.filter((attempt) => !attempt.correct).map((attempt) => attempt.conceptId));
      nextQuestions = selectAdaptive(QUESTION_BANK.filter((question) => concepts.has(question.conceptId)), progress, seed, count);
      if (!nextQuestions.length) nextQuestions = selectAdaptive(QUESTION_BANK, progress, seed, count);
    } else if (nextMode === "bookmarked") {
      const bookmarkedIds = new Set(Object.keys(progress.bookmarks));
      nextQuestions = selectAdaptive(QUESTION_BANK.filter((question) => bookmarkedIds.has(question.id)), progress, seed, count);
      if (!nextQuestions.length) {
        setNotice("Bookmark a question during practice to build this review set.");
        setView("library");
        return;
      }
    } else if (nextMode === "topic" && domain) nextQuestions = selectAdaptive(QUESTION_BANK.filter((question) => question.domain === domain), progress, seed, count);
    else nextQuestions = selectAdaptive(QUESTION_BANK, progress, seed, count);
    setMode(nextMode);
    setQuestions(nextQuestions);
    setCurrentIndex(0);
    setSelectedChoice(null);
    setSubmitted(false);
    setConfidence("unsure");
    setSessionAnswers({});
    setSessionStarted(Date.now());
    setQuestionStarted(Date.now());
    setExamSubmitted(false);
    setView("practice");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function recordPracticeAnswer() {
    if (!currentQuestion || !selectedChoice) return;
    if (mode === "mock") {
      setSessionAnswers((current) => ({ ...current, [currentQuestion.id]: selectedChoice }));
      if (currentIndex < questions.length - 1) {
        setCurrentIndex((index) => index + 1);
        setSelectedChoice(sessionAnswers[questions[currentIndex + 1]?.id] || null);
      }
      return;
    }
    const correct = selectedChoice === currentQuestion.correctChoiceId;
    const now = new Date();
    setSubmitted(true);
    setProgress((current) => ({
      ...current,
      attempts: [...current.attempts, {
        id: crypto.randomUUID(), questionId: currentQuestion.id, conceptId: currentQuestion.conceptId,
        domain: currentQuestion.domain, acsCodes: currentQuestion.acsCodes, type: currentQuestion.type,
        difficulty: currentQuestion.difficulty, correct, firstAttempt: true, confidence,
        responseTimeMs: Date.now() - questionStarted, mode: mode === "quick" || mode === "official" ? "quick" : mode === "bookmarked" ? "review" : mode, at: now.toISOString(),
      }],
      studiedDates: [...new Set([...current.studiedDates, now.toISOString().slice(0, 10)])],
      leitner: { ...current.leitner, [currentQuestion.conceptId]: nextLeitner(current.leitner[currentQuestion.conceptId]?.box || 0, correct, confidence, now) },
    }));
  }

  function nextQuestion() {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((index) => index + 1);
      setSelectedChoice(null);
      setSubmitted(false);
      setConfidence("unsure");
      setQuestionStarted(Date.now());
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      setQuestions([]);
      setView("dashboard");
    }
  }

  function endMock() {
    if (examSubmitted || window.confirm("End and score this mock exam now? Unanswered questions will be marked incorrect.")) submitMock();
  }

  function navigate(next: View) {
    if (mode === "mock" && questions.length && !examSubmitted && !window.confirm("Leave this unfinished mock exam? Your answers will not be saved.")) return;
    setQuestions([]);
    setView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function toggleBookmark(question: Question) {
    const note = progress.bookmarks[question.id] === undefined
      ? window.prompt("Optional private note for this bookmark. It stays only on this device.", "")
      : null;
    setProgress((current) => {
      const bookmarks = { ...current.bookmarks };
      if (bookmarks[question.id] !== undefined) delete bookmarks[question.id];
      else bookmarks[question.id] = note || "";
      return { ...current, bookmarks };
    });
  }

  const nav = [
    { id: "dashboard" as const, label: "Home", mark: "⌂" },
    { id: "readiness" as const, label: "Readiness", mark: "◫" },
    { id: "library" as const, label: "Library", mark: "▤" },
    { id: "coastal" as const, label: "Coastal", mark: "≈" },
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <button className="brand" onClick={() => navigate("dashboard")} aria-label="FAA Remote Pilot Certificate Prep home">
          <span className="brand-mark">107</span><span><b>Remote Pilot</b><small>Certificate Prep</small></span>
        </button>
        <nav>
          {nav.map((item) => <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => navigate(item.id)}><span>{item.mark}</span>{item.label}</button>)}
        </nav>
        <div className="sidebar-bottom">
          <button onClick={() => navigate("settings")} className={view === "settings" ? "active" : ""}><span>⚙</span>Settings</button>
          <p>Not affiliated with or<br />endorsed by the FAA</p>
        </div>
      </aside>

      <main>
        <header className="topbar">
          <div className="mobile-brand"><span className="brand-mark">107</span><span><b>Remote Pilot</b><small>Certificate Prep</small></span></div>
          <span className="offline-state"><i /> FAA Part 107 prep · local &amp; offline</span>
          <div className="top-actions">
            <button className="icon-button" onClick={() => { const next = theme === "light" ? "dark" : "light"; setTheme(next); document.documentElement.dataset.theme = next; localStorage.setItem("part107-theme", next); }} aria-label={`Use ${theme === "light" ? "dark" : "light"} theme`}>{theme === "light" ? "☾" : "☀"}</button>
            <button className="avatar" aria-label="Local learner profile">NP</button>
          </div>
        </header>

        {view === "dashboard" && <Dashboard progress={progress} summary={summary} readiness={readiness} startSession={startSession} setView={setView} />}
        {view === "readiness" && <ReadinessView readiness={readiness} progress={progress} startSession={startSession} />}
        {view === "library" && <LibraryView progress={progress} startSession={startSession} />}
        {view === "coastal" && <CoastalView />}
        {view === "settings" && <SettingsView theme={theme} setTheme={setTheme} progress={progress} fileInput={fileInput} onExport={() => exportProgress(progress)} onImport={async (file) => { try { const imported = validateImport(JSON.parse(await file.text())); setProgress(imported); setNotice("Progress imported successfully."); } catch (error) { setNotice(error instanceof Error ? error.message : "Import failed."); } }} onReset={() => { setProgress(structuredClone(EMPTY_PROGRESS)); setNotice("Local progress reset."); }} notice={notice} />}
        {view === "practice" && currentQuestion && <PracticeView question={currentQuestion} index={currentIndex} total={questions.length} mode={mode} selected={selectedChoice} setSelected={setSelectedChoice} submitted={submitted} confidence={confidence} setConfidence={setConfidence} onSubmit={recordPracticeAnswer} onNext={nextQuestion} onHome={() => navigate("dashboard")} bookmarked={progress.bookmarks[currentQuestion.id] !== undefined} onBookmark={() => toggleBookmark(currentQuestion)} report={() => { const note = window.prompt("Describe the ambiguity or outdated detail. This stays only on this device."); if (note) setProgress((current) => ({ ...current, reports: [...current.reports, { questionId: currentQuestion.id, note, at: new Date().toISOString() }] })); }} answers={sessionAnswers} secondsRemaining={secondsRemaining} examSubmitted={examSubmitted} onEndMock={endMock} onJump={(index) => { setCurrentIndex(index); setSelectedChoice(sessionAnswers[questions[index].id] || null); }} questions={questions} />}
      </main>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {nav.map((item) => <button key={item.id} className={view === item.id ? "active" : ""} onClick={() => navigate(item.id)}><span>{item.mark}</span><small>{item.label}</small></button>)}
      </nav>
    </div>
  );
}

function Dashboard({ progress, summary, readiness, startSession, setView }: { progress: ProgressData; summary: ReturnType<typeof summarizeProgress>; readiness: ReturnType<typeof calculateReadiness>; startSession: (mode: PracticeMode, count?: number, domain?: Domain) => void; setView: (view: View) => void }) {
  const domainStats = (Object.keys(DOMAIN_SHORT) as Domain[]).map((domain) => {
    const attempts = progress.attempts.filter((attempt) => attempt.domain === domain && attempt.mode !== "mock");
    return { domain, attempts: attempts.length, accuracy: attempts.length ? attempts.filter((attempt) => attempt.correct).length / attempts.length : 0 };
  });
  return <div className="page dashboard-page">
    <section className="hero-row">
      <div><p className="eyebrow">FAA Part 107 · First-time pilot pathway</p><h1>Prepare for your FAA Remote Pilot Certificate.</h1><p>Build the aeronautical knowledge to pass the Unmanned Aircraft General – Small (UAG) exam and fly safely under Part 107.</p><div className="certificate-path" aria-label="Remote Pilot Certificate pathway"><span><b>1</b> Get an FTN</span><span><b>2</b> Pass the UAG exam</span><span><b>3</b> Apply in IACRA</span></div></div>
      <button className="primary" onClick={() => startSession("adaptive", 10)}>Start certificate practice <span>→</span></button>
    </section>

    <section className="readiness-card">
      <div className="readiness-main">
        <div className="status-icon"><span>{readiness.status === "Ready to schedule" ? "✓" : "↗"}</span></div>
        <div><p className="eyebrow">Remote Pilot certification readiness</p><h2>{readiness.status}</h2><p>{readiness.nextAction} This measures UAG knowledge-test preparation—not certificate eligibility or an FAA guarantee.</p></div>
      </div>
      <div className="readiness-meter"><div className="meter-label"><span>UAG test-readiness conditions</span><b>{readiness.metCount} / {readiness.conditions.length}</b></div><div className="meter"><span style={{ width: `${(readiness.metCount / readiness.conditions.length) * 100}%` }} /></div><button className="text-button" onClick={() => setView("readiness")}>See certification readiness →</button></div>
    </section>

    <section className="section-block">
      <div className="section-heading"><div><p className="eyebrow">UAG knowledge-test preparation</p><h2>Build your certificate knowledge</h2></div><button className="text-button" onClick={() => setView("library")}>View all study tools</button></div>
      <div className="mode-grid">
        <ModeCard tone="blue" icon="◎" title="Adaptive practice" description="A focused set built from weak areas, due concepts and unseen ACS material." meta="10 questions · immediate feedback" action={() => startSession("adaptive", 10)} />
        <ModeCard tone="navy" icon="◷" title="Timed mock exam" description="The real blueprint: 60 questions, 120 minutes, no feedback until submission." meta="60 questions · 2 hours" action={() => startSession("mock", 60)} />
        <ModeCard tone="cyan" icon="⌁" title="Weather decoder" description="Read METAR and TAF tokens one decision at a time." meta="10 questions · guided" action={() => startSession("weather", 10)} />
        <ModeCard tone="green" icon="⌖" title="Chart laboratory" description="Touch-friendly chart reading and current image-format preparation." meta="10 questions · zoom & pan" action={() => startSession("chart", 10)} />
      </div>
    </section>

    <section className="two-column">
      <div className="panel domain-panel"><div className="panel-heading"><div><p className="eyebrow">Five FAA domains</p><h2>Knowledge by domain</h2></div><span className="quiet-pill">{summary.total} attempts</span></div>
        <div className="domain-list">{domainStats.map(({ domain, attempts, accuracy }) => <button key={domain} onClick={() => startSession("topic", 10, domain)}><span className={`domain-dot ${DOMAIN_COLOR[domain]}`} /><div><b>{DOMAIN_SHORT[domain]}</b><small>{attempts ? `${attempts} questions answered` : "Not started"}</small></div><div className="domain-score"><b>{attempts ? percent(accuracy) : "—"}</b><span className="mini-meter"><i style={{ width: `${accuracy * 100}%` }} /></span></div><span>›</span></button>)}</div>
      </div>
      <div className="panel activity-panel"><div className="panel-heading"><div><p className="eyebrow">Momentum</p><h2>Recent progress</h2></div></div>
        <div className="stat-grid"><div><span>Overall accuracy</span><b>{summary.total ? percent(summary.accuracy) : "—"}</b><small>{summary.total ? `${summary.total} scored answers` : "Start a session to set a baseline"}</small></div><div><span>Current streak</span><b>{summary.currentStreak} <em>day{summary.currentStreak === 1 ? "" : "s"}</em></b><small>Longest: {summary.longestStreak} days</small></div></div>
        <div className="trend-placeholder" aria-label="Rolling accuracy trend"><div className="trend-label"><span>Rolling accuracy</span><span>30 / 60 / 120</span></div><div className="trend-bars"><i style={{ height: `${Math.max(8, summary.rolling30 * 100)}%` }} /><i style={{ height: `${Math.max(8, summary.rolling60 * 100)}%` }} /><i style={{ height: `${Math.max(8, summary.rolling120 * 100)}%` }} /></div></div>
        <button className="secondary full" onClick={() => startSession("review", 10)}>Review missed concepts <span>→</span></button>
      </div>
    </section>

    <section className="transition-banner"><span className="date-tile"><b>OCT</b><strong>27</strong><small>2026</small></span><div><p className="eyebrow">FAA Remote Pilot test update</p><h3>Image-based UAG questions begin October 27, 2026</h3><p>Prepare for the knowledge test on your path to the Remote Pilot Certificate with current-chart-style imagery and the legacy FAA-CT-8080-2H format.</p></div><button className="secondary" onClick={() => startSession("chart", 10)}>Practice the new format</button></section>
  </div>;
}

function ModeCard({ tone, icon, title, description, meta, action }: { tone: string; icon: string; title: string; description: string; meta: string; action: () => void }) {
  return <button className={`mode-card ${tone}`} onClick={action}><span className="mode-icon">{icon}</span><span className="mode-copy"><b>{title}</b><span>{description}</span><small>{meta}</small></span><span className="mode-arrow">→</span></button>;
}

function PracticeView({ question, index, total, mode, selected, setSelected, submitted, confidence, setConfidence, onSubmit, onNext, onHome, bookmarked, onBookmark, report, answers, secondsRemaining, examSubmitted, onEndMock, onJump, questions }: { question: Question; index: number; total: number; mode: PracticeMode; selected: string | null; setSelected: (id: string) => void; submitted: boolean; confidence: Confidence; setConfidence: (value: Confidence) => void; onSubmit: () => void; onNext: () => void; onHome: () => void; bookmarked: boolean; onBookmark: () => void; report: () => void; answers: Record<string, string>; secondsRemaining: number; examSubmitted: boolean; onEndMock: () => void; onJump: (index: number) => void; questions: Question[] }) {
  const isMock = mode === "mock";
  const showFeedback = !isMock && submitted;
  const correct = selected === question.correctChoiceId;
  const [questionHidden, setQuestionHidden] = useState(false);
  const feedbackRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (showFeedback) feedbackRef.current?.focus();
  }, [showFeedback]);
  const advance = () => {
    setQuestionHidden(false);
    onNext();
  };
  const mockScore = isMock && examSubmitted ? Math.round((questions.filter((item) => answers[item.id] === item.correctChoiceId).length / total) * 100) : 0;
  if (isMock && examSubmitted) return <div className="page exam-results"><p className="eyebrow">FAA Remote Pilot knowledge-test simulation</p><div className={`result-ring ${mockScore >= 70 ? "pass" : "fail"}`}><strong>{mockScore}%</strong><span>{mockScore >= 70 ? "FAA pass" : "Below 70%"}</span></div><h1>{mockScore >= 70 ? "Passing UAG score" : "Keep building"}</h1><p>The FAA UAG passing score is 70%. This prep app uses higher thresholds before recommending that you schedule the real knowledge test.</p><button className="primary" onClick={onNext}>Return to dashboard</button></div>;
  return <div className="page practice-page">
    <div className="practice-top"><div><p className="eyebrow">{isMock ? "FAA Remote Pilot Certificate prep" : `Remote Pilot prep · ${mode.replaceAll("-", " ")}`}</p><h1>{isMock ? "UAG mock knowledge test" : "Certification practice"}</h1></div>{isMock && <div className="exam-timer" aria-live="polite"><span>Time remaining</span><b>{String(Math.floor(secondsRemaining / 3600)).padStart(2, "0")}:{String(Math.floor((secondsRemaining % 3600) / 60)).padStart(2, "0")}:{String(secondsRemaining % 60).padStart(2, "0")}</b></div>}</div>
    <div className={`question-layout ${showFeedback ? "answer-reveal" : ""}`}>
      {!questionHidden && <section className={`question-card ${showFeedback ? "exiting" : ""}`} aria-hidden={showFeedback} onAnimationEnd={(event) => { if (showFeedback && event.target === event.currentTarget) setQuestionHidden(true); }}>
        <div className="question-meta"><span>Question {index + 1} of {total}</span><span className={`difficulty ${question.difficulty}`}>{question.difficulty}</span><span>{question.label}</span><button onClick={onBookmark} aria-label={bookmarked ? "Remove bookmark" : "Bookmark question"}>{bookmarked ? "★" : "☆"}</button></div>
        <div className="question-progress"><span style={{ width: `${((index + 1) / total) * 100}%` }} /></div>
        {question.image && <ChartViewer key={question.id} image={question.image} />}
        <h2>{question.stem}</h2>
        <div className="choices" role="radiogroup" aria-label="Answer choices">{question.choices.map((choice, choiceIndex) => {
          const isCorrect = choice.id === question.correctChoiceId;
          const selectedThis = selected === choice.id;
          const feedbackClass = showFeedback ? isCorrect ? "correct" : selectedThis ? "incorrect" : "" : "";
          return <button key={choice.id} role="radio" aria-checked={selectedThis} className={`${selectedThis ? "selected" : ""} ${feedbackClass}`} onClick={() => !submitted && setSelected(choice.id)} disabled={submitted}><span>{String.fromCharCode(65 + choiceIndex)}</span><b>{choice.text}</b>{showFeedback && isCorrect && <i>✓</i>}{showFeedback && selectedThis && !isCorrect && <i>×</i>}</button>;
        })}</div>
        {!isMock && !submitted && <div className="confidence-row"><span>How certain are you?</span>{(["guessed", "unsure", "confident"] as Confidence[]).map((value) => <button key={value} className={confidence === value ? "active" : ""} onClick={() => setConfidence(value)}>{value}</button>)}</div>}
        <div className="question-actions">{isMock ? <><button className="secondary" onClick={onEndMock}>End exam</button><button className="primary" disabled={!selected} onClick={onSubmit}>{index === total - 1 ? "Save answer" : "Save & next"} →</button></> : !submitted && <button className="primary" disabled={!selected} onClick={onSubmit}>Check answer</button>}</div>
      </section>}

      {showFeedback && <aside ref={feedbackRef} tabIndex={-1} className={`feedback-panel revealed ${correct ? "correct" : "incorrect"}`} aria-live="polite"><div className="feedback-context"><span>Question {index + 1} of {total}</span><span className={`difficulty ${question.difficulty}`}>{question.difficulty}</span></div><div className="feedback-title"><span>{correct ? "✓" : "×"}</span><div><p>{correct ? "Correct" : "Not quite"}</p><h3>{correct ? "That’s the right call." : "Review the governing rule."}</h3></div></div><p className="explanation">{question.explanation}</p><div className="why-list"><h4>Why each option works—or doesn’t</h4>{question.choices.map((choice) => <div key={choice.id} className={choice.id === question.correctChoiceId ? "right" : "wrong"}><span>{choice.id === question.correctChoiceId ? "✓" : "×"}</span><p><b>{choice.text}</b>{choice.explanation}</p></div>)}</div><div className="source-box"><span>Governing source</span>{sourceForQuestion(question).map((source) => <a href={source.url} target="_blank" rel="noreferrer" key={source.id}>{source.title}<small>{question.sourceLocator}</small></a>)}<b>ACS {question.acsCodes.join(", ")}</b></div><div className="feedback-tools"><button onClick={onBookmark}>{bookmarked ? "★ Bookmarked" : "☆ Bookmark"}</button><button onClick={report}>⚑ Report ambiguity or outdated content</button></div><div className="feedback-navigation"><button className="secondary" onClick={onHome}>← Back to home</button><button className="primary" onClick={advance}>{index === total - 1 ? "Finish session" : "Next question"} →</button></div></aside>}
      {isMock && <aside className="exam-map panel"><div className="panel-heading"><div><p className="eyebrow">Exam navigator</p><h3>{Object.keys(answers).length} of {total} answered</h3></div></div><div className="exam-grid">{questions.map((item, itemIndex) => <button key={item.id} className={`${answers[item.id] ? "answered" : ""} ${itemIndex === index ? "current" : ""}`} onClick={() => onJump(itemIndex)}>{itemIndex + 1}</button>)}</div><button className="primary full" onClick={onEndMock}>Submit exam</button><p>Feedback is hidden until submission.</p></aside>}
    </div>
  </div>;
}

function ChartViewer({ image }: { image: NonNullable<Question["image"]> }) {
  const [zoom, setZoom] = useState(1);
  return <div className="chart-frame"><div className="chart-pan" aria-label="Zoomable chart image. Scroll or drag to pan when zoomed."><img src={image.src} alt={image.alt} style={{ width: `${zoom * 100}%` }} /></div><div className="chart-controls"><button onClick={() => setZoom((value) => Math.max(1, value - 0.5))} aria-label="Zoom out">−</button><button onClick={() => setZoom(1)}>Reset</button><button onClick={() => setZoom((value) => Math.min(3, value + 0.5))} aria-label="Zoom in">+</button></div></div>;
}

function ReadinessView({ readiness, progress, startSession }: { readiness: ReturnType<typeof calculateReadiness>; progress: ProgressData; startSession: (mode: PracticeMode, count?: number) => void }) {
  return <div className="page narrow-page"><p className="eyebrow">FAA Remote Pilot Certificate pathway</p><h1>UAG knowledge-test readiness</h1><p className="lead">See exactly what supports our recommendation to schedule the initial aeronautical knowledge exam required for first-time Remote Pilot applicants.</p><section className="readiness-summary panel"><div className="status-icon"><span>↗</span></div><div><p className="eyebrow">Certification-prep status</p><h2>{readiness.status}</h2><p>{readiness.nextAction}</p></div><div className="big-fraction"><b>{readiness.metCount}</b><span>of {readiness.conditions.length}<br />conditions met</span></div></section><section className="conditions panel"><div className="panel-heading"><div><p className="eyebrow">Before scheduling the UAG exam</p><h2>What remains</h2></div></div>{readiness.conditions.map((condition) => <div key={condition.id} className={condition.met ? "met" : "pending"}><span>{condition.met ? "✓" : "○"}</span><p><b>{condition.label}</b><small>{condition.current}</small></p></div>)}</section><div className="callout"><b>Knowledge-test preparation—not certification</b><p>The official UAG passing score is 70%. Passing is one step; first-time applicants then apply for the FAA Remote Pilot Certificate through IACRA.</p><button className="primary" onClick={() => startSession("adaptive", 10)}>Continue certificate practice</button></div>{progress.attempts.length === 0 && <p className="empty-note">Your conditions will update after your first scored session.</p>}</div>;
}

function LibraryView({ progress, startSession }: { progress: ProgressData; startSession: (mode: PracticeMode, count?: number, domain?: Domain) => void }) {
  const coverage = new Set(progress.attempts.flatMap((attempt) => attempt.acsCodes));
  return <div className="page"><p className="eyebrow">Study library</p><h1>Every route to mastery</h1><p className="lead">Choose a focused tool, an FAA domain, or the publicly released sample set.</p><section className="quick-strip panel"><div><p className="eyebrow">Quick quiz</p><h2>Choose a session length</h2><small>Mixed questions with immediate explanations and confidence tracking.</small></div><div>{[5, 10, 20, 30].map((size) => <button key={size} onClick={() => startSession("quick", size)}><b>{size}</b><span>questions</span></button>)}</div></section><div className="library-grid"><ModeCard tone="blue" icon="◎" title="Adaptive practice" description="Weak areas, mistakes, due concepts and unseen coverage." meta="5–30 questions" action={() => startSession("adaptive", 10)} /><ModeCard tone="navy" icon="◷" title="Mock exam" description="Exact 60-question FAA blueprint with a 120-minute timer." meta="70% official passing score" action={() => startSession("mock", 60)} /><ModeCard tone="violet" icon="↺" title="Missed concepts" description="Different parameters and scenarios—not instant rote repetition." meta="Spaced review" action={() => startSession("review", 10)} /><ModeCard tone="amber" icon="☆" title="Official FAA samples" description="The separate public 2021 FAA UAG sample set, validated against current rules." meta={`${CONTENT_COUNTS.official} questions`} action={() => startSession("official", 20)} /><ModeCard tone="green" icon="★" title="Bookmarked questions" description="Revisit saved questions and private notes stored only on this device." meta={`${Object.keys(progress.bookmarks).length} saved`} action={() => startSession("bookmarked", 20)} /></div><section className="panel coverage-panel"><div className="panel-heading"><div><p className="eyebrow">FAA-S-ACS-10B</p><h2>Complete ACS coverage</h2></div><span className="quiet-pill">{coverage.size} / {ACS_CODES.length} studied</span></div><div className="coverage-meter"><span style={{ width: `${(coverage.size / ACS_CODES.length) * 100}%` }} /></div><div className="domain-buttons">{(Object.keys(DOMAIN_SHORT) as Domain[]).map((domain) => <button key={domain} onClick={() => startSession("topic", 10, domain)}><span className={`domain-dot ${DOMAIN_COLOR[domain]}`} /><b>{DOMAIN_SHORT[domain]}</b><small>{ACS_ELEMENTS.filter((element) => element.domain === domain).length} elements</small><span>→</span></button>)}</div></section><section className="content-integrity"><div><b>{CONTENT_COUNTS.base}</b><span>reviewed base questions</span></div><div><b>{CONTENT_COUNTS.generated}</b><span>validated generated instances</span></div><div><b>{CONTENT_COUNTS.acsElements}</b><span>ACS knowledge elements</span></div><div><b>{SOURCES.length}</b><span>official source records</span></div></section></div>;
}

function CoastalView() {
  const items = [
    ["Purpose controls", "A free, unpaid, or app-supported project can still be non-recreational. Decide the purpose before takeoff, not after seeing the footage."],
    ["VLOS beats range", "Transmission range never authorizes BVLOS. FPV normally needs a visual observer who can exercise the unaided VLOS function."],
    ["Over water is still NAS", "Ocean operations remain subject to FAA airspace, VLOS, altitude, right-of-way, Remote ID, and operating rules."],
    ["People in frame ≠ directly over people", "A person appearing in the camera frame is not automatically an over-people operation. The aircraft flight path relative to any part of the person controls."],
    ["Wildlife: observe, don’t pursue", "Incidentally recording wildlife differs from approaching, chasing, circling, or otherwise disturbing it. Follow NOAA viewing guidance and species-specific rules."],
    ["Salt and wind change the plan", "Build larger reserves for onshore/offshore wind, inspect for salt contamination, set a safe RTH altitude, and choose ditching contingencies before launch."],
  ];
  return <div className="page coastal-page"><div className="coastal-hero"><span>≈</span><div><p className="eyebrow">Supplemental—generally not part of the UAG exam</p><h1>Scituate and Coastal Drone Operations</h1><p>Practical context for responsible flying on the Massachusetts coast. Excluded from UAG scores and readiness.</p></div></div><div className="coastal-grid">{items.map(([title, copy]) => <article key={title}><span>✓</span><h3>{title}</h3><p>{copy}</p></article>)}</div><section className="panel checklist"><p className="eyebrow">Before using a Scituate launch site</p><h2>Current-authority verification checklist</h2><p>No local launch site is declared legal here. Rules and property policies can change.</p>{["Confirm who owns or controls the takeoff and landing location.", "Check current posted rules, permits, hours, closures, and event restrictions.", "Check FAA airspace, LAANC availability, TFRs and NOTAMs immediately before flight.", "Plan a route that avoids nonparticipants, moving vehicles, wildlife disturbance and privacy intrusion.", "Document wind, tide, salt spray, battery reserve, lost-link and emergency recovery decisions."].map((item) => <label key={item}><input type="checkbox" /> <span>{item}</span></label>)}</section><section className="source-strip"><a href="https://www.faa.gov/uas/recreational_flyers" target="_blank" rel="noreferrer">FAA recreational guidance ↗</a><a href="https://www.faa.gov/uas/resources/policy_library/UAS_Fact_Sheet_2023.pdf" target="_blank" rel="noreferrer">FAA state/local fact sheet ↗</a><a href="https://www.fisheries.noaa.gov/topic/marine-life-viewing-guidelines/guidelines-and-distances" target="_blank" rel="noreferrer">NOAA viewing guidance ↗</a><a href="https://malegislature.gov/Laws/GeneralLaws/PartIII/TitleI/Chapter214/Section1B" target="_blank" rel="noreferrer">Massachusetts privacy law ↗</a></section></div>;
}

function SettingsView({ theme, setTheme, progress, fileInput, onExport, onImport, onReset, notice }: { theme: "light" | "dark"; setTheme: (theme: "light" | "dark") => void; progress: ProgressData; fileInput: React.RefObject<HTMLInputElement | null>; onExport: () => void; onImport: (file: File) => void; onReset: () => void; notice: string }) {
  const [resetArmed, setResetArmed] = useState(false);
  return <div className="page narrow-page"><p className="eyebrow">Device-local controls</p><h1>Settings &amp; study data</h1><p className="lead">No account, server, API key, analytics SDK, or paid service. Your study record stays in this browser unless you export it.</p>{notice && <div className="notice">{notice}</div>}<section className="panel settings-list"><div><span className="settings-icon">◐</span><p><b>Appearance</b><small>Use a light or dark, WCAG-aware theme.</small></p><div className="segmented"><button className={theme === "light" ? "active" : ""} onClick={() => { setTheme("light"); document.documentElement.dataset.theme = "light"; localStorage.setItem("part107-theme", "light"); }}>Light</button><button className={theme === "dark" ? "active" : ""} onClick={() => { setTheme("dark"); document.documentElement.dataset.theme = "dark"; localStorage.setItem("part107-theme", "dark"); }}>Dark</button></div></div><div><span className="settings-icon">⇩</span><p><b>Export progress</b><small>{progress.attempts.length} attempts, bookmarks, mock scores and review schedule.</small></p><button className="secondary" onClick={onExport}>Export JSON</button></div><div><span className="settings-icon">⇧</span><p><b>Import progress</b><small>Restore a Study Coach JSON export on this device.</small></p><input ref={fileInput} hidden type="file" accept="application/json" onChange={(event) => { const file = event.target.files?.[0]; if (file) onImport(file); }} /><button className="secondary" onClick={() => fileInput.current?.click()}>Choose file</button></div><div className="danger"><span className="settings-icon">×</span><p><b>Reset local progress</b><small>{resetArmed ? "This cannot be undone. Export first if you may want it later." : "Clears attempts, notes, bookmarks and schedules from this browser."}</small></p><button className="danger-button" onClick={() => { if (resetArmed) { onReset(); setResetArmed(false); } else setResetArmed(true); }}>{resetArmed ? "Confirm reset" : "Reset data"}</button></div></section><section className="panel install-panel"><span className="brand-mark">107</span><div><b>Install on iPhone</b><p>In Safari, tap Share, then “Add to Home Screen.” After the first successful load, the study shell and content work offline.</p></div></section><p className="disclaimer">Educational study aid only. Not affiliated with or endorsed by the Federal Aviation Administration.</p></div>;
}
