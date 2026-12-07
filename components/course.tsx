"use client"

import { useEffect, useState } from "react"
import { Button } from "./ui/button"
import { Card } from "./ui/card"
import { lessons } from "../lib/course"
import questions from "../lib/questions.json"
import { Simulator } from "./simulator"
import type { Scenario } from "../lib/network"

type View = "course" | "lab" | "exam" | "lesson"
const tabs = [["course", "Курс"], ["lab", "Симулятор"], ["exam", "Экзамен"]] as const
const topics = ["Все темы", ...new Set(lessons.map(lesson => lesson.topic))]

function useProgress(key: string) {
  const [value, setValue] = useState<string[]>([])
  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "[]")
      if (Array.isArray(stored)) setValue(stored.filter(item => typeof item === "string"))
    } catch {}
  }, [key])
  function toggle(id: string) {
    const next = value.includes(id) ? value.filter(item => item !== id) : [...value, id]
    setValue(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch {}
  }
  return [value, toggle] as const
}

export function Course() {
  const [view, setView] = useState<View>("course")
  const [topic, setTopic] = useState("Все темы")
  const [opened, setOpened] = useState(lessons[0])
  const [scenario, setScenario] = useState<Scenario>("lan")
  const [labVisited, setLabVisited] = useState(false)
  const [search, setSearch] = useState("")
  const [unreviewed, setUnreviewed] = useState(false)
  const [completed, toggleLesson] = useProgress("network-course-lessons-v1")
  const [reviewed, toggleQuestion] = useProgress("network-course-questions-v1")
  const count = lessons.filter(lesson => completed.includes(lesson.id)).length

  function navigate(target: View) {
    if (target === "lab") setLabVisited(true)
    setView(target)
    window.scrollTo({ top: 0 })
  }

  function openLab(preset: Scenario) {
    setScenario(preset)
    navigate("lab")
  }

  function openLesson(lesson: typeof opened) {
    setOpened(lesson)
    navigate("lesson")
  }

  const filtered = lessons.filter(lesson => topic === "Все темы" || topic === lesson.topic)
  const relevantQuestions = questions.map((question, i) => ({ question, id: String(i + 1) }))
    .filter(({ question, id }) => (!unreviewed || !reviewed.includes(id)) && question.toLowerCase().includes(search.trim().toLowerCase()))

  return <>
    <header className="topbar">
      <div className="top-inner">
        <button className="brand" type="button" onClick={() => navigate("course")}>Лаборатория сетей</button>
        <nav aria-label="Разделы курса">
          {tabs.map(([id, label]) => <Button key={id} variant="ghost"
            aria-current={view === id || (id === "course" && view === "lesson") ? "page" : undefined}
            onClick={() => navigate(id)}>{label}</Button>)}
        </nav>
        <span className="top-progress">{count} / {lessons.length} пройдено</span>
      </div>
    </header>
    <main className={view === "lab" ? "shell shell-lab" : "shell"}>
      {view === "course" && <>
        <header className="course-intro">
          <div><h1>Компьютерные сети</h1><p>Конспекты лекций, сетевые задания и вопросы к экзамену.</p></div>
          <Button onClick={() => openLesson(lessons.find(lesson => !completed.includes(lesson.id)) ?? lessons[0])}>
            {count === 0 ? "Начать курс" : count < lessons.length ? "Продолжить курс" : "Повторить курс"}
          </Button>
        </header>
        <div className="course-index">
          <aside className="course-sidebar" aria-label="Фильтр и прогресс">
            <div className="progress"><span>Пройдено <strong>{count} из {lessons.length}</strong></span>
              <progress value={count} max={lessons.length} aria-label="Прогресс по лекциям" /></div>
            <div className="filters" aria-label="Фильтр тем">{topics.map(item => <Button key={item} variant="ghost"
              aria-pressed={item === topic} onClick={() => setTopic(item)}>{item}</Button>)}</div>
          </aside>
          <section aria-labelledby="syllabus-title">
            <div className="index-heading"><h2 id="syllabus-title">Программа курса</h2><span>{filtered.length} / {lessons.length}</span></div>
            <ol className="lesson-list">{filtered.map(lesson => <li key={lesson.id}>
              <button className="lesson-row" type="button" onClick={() => openLesson(lesson)}>
                <span className="lesson-number">{lesson.id}</span>
                <span className="lesson-text"><strong>{lesson.title}</strong><span>{lesson.summary}</span></span>
                <span className="lesson-time">{completed.includes(lesson.id) ? "Пройдено" : `${lesson.minutes} мин`}</span>
              </button>
            </li>)}</ol>
          </section>
        </div>
      </>}
      {view === "lesson" && <article className="reading">
        <Button variant="ghost" onClick={() => navigate("course")}>Все лекции</Button>
        <p className="eyebrow">ЛЕКЦИЯ {opened.id} · {opened.minutes} МИН</p><h1>{opened.title}</h1><p className="reading-intro">{opened.summary}</p>
        {opened.sections.map(([heading, body]) => <section key={heading}><h2>{heading}</h2><p>{body}</p></section>)}
        <Card className="self-check"><h2>Проверьте себя</h2><p>{opened.check[0]}</p><details><summary>Показать ответ</summary><p>{opened.check[1]}</p></details></Card>
        <div className="actions"><Button onClick={() => toggleLesson(opened.id)}>{completed.includes(opened.id) ? "✓ Пройдено · отменить" : "Отметить как пройденную"}</Button>
          {opened.lab && <Button variant="outline" onClick={() => openLab(opened.lab!)}>Открыть практику</Button>}
          <Button asChild variant="outline"><a href={`/materials/${encodeURIComponent(opened.source)}`} target="_blank" rel="noreferrer">Исходная лекция ({opened.source.endsWith("pdf") ? "PDF" : "PPTX"})</a></Button>
        </div>
      </article>}
      {labVisited && <div hidden={view !== "lab"}><Simulator key={scenario} scenario={scenario} setScenario={setScenario} /></div>}
      {view === "exam" && <section className="reading">
        <h1>Экзаменационные вопросы</h1>
        <p className="reading-intro">Отмечено {reviewed.length} из {questions.length}. Отметьте вопросы, на которые можете ответить без конспекта.</p>
        <div className="exam-tools"><label>Поиск по вопросам<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Например, OSPF" /></label>
          <label className="checkbox"><input type="checkbox" checked={unreviewed} onChange={event => setUnreviewed(event.target.checked)} /> Только неотмеченные</label>
          <Button variant="outline" asChild><a href={`/materials/${encodeURIComponent("Вопросы_на_экзамен_по_сетям.docx")}`} download>Скачать DOCX</a></Button></div>
        <ol className="exam-list">{relevantQuestions.map(({ question, id }) => <li key={id}><label>
          <input type="checkbox" checked={reviewed.includes(id)} onChange={() => toggleQuestion(id)} /><span className="question-number">{id}.</span><span>{question}</span>
        </label></li>)}</ol>
        {relevantQuestions.length === 0 && <p className="muted">Вопросы не найдены.</p>}
      </section>}
    </main>

  </>
}
