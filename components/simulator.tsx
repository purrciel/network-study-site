"use client"

import { useEffect, useRef, useState, type PointerEvent } from "react"
import { Button } from "./ui/button"
import { cable, device, kinds, ospfNeighbors, ping, preset, routingTable, scenarios, type Cable, type Device,
  type Kind, type Network, type Port, type Scenario, type Trace } from "../lib/network"

const deviceLabels = { pc: "ПК", switch: "SW", router: "R" }

export function Simulator({ scenario, setScenario }: { scenario: Scenario; setScenario: (value: Scenario) => void }) {
  const [network, setNetwork] = useState<Network>(() => preset(scenario))
  const [selected, select] = useState("")
  const [connecting, setConnecting] = useState(false)
  const [anchor, setAnchor] = useState("")
  const [from, setFrom] = useState("a")
  const [to, setTo] = useState("b")
  const [trace, setTrace] = useState<Trace | null>(null)
  const [frame, setFrame] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [ttl, setTtl] = useState(64)
  const [filter, setFilter] = useState("all")
  const [ready, setReady] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [notice, setNotice] = useState("")
  const board = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null)
  const pcs = network.devices.filter(node => node.kind === "pc")
  const sender = pcs.some(node => node.id === from) ? from : (pcs[0]?.id ?? "")
  const receiver = pcs.some(node => node.id === to) ? to : (pcs[1]?.id ?? "")
  const node = network.devices.find(item => item.id === selected)
  const link = network.cables.find(item => item.id === selected)
  const event = trace?.events[frame]
  const active = event?.cable
  const count = trace?.events.length ?? 0
  const storageKey = `network-lab-v2-${scenario}`
  const traceRows = trace?.events.map((item, index) => ({ item, index }))
    .filter(({ item }) => filter === "all" || (filter === "errors" ? item.error : item.protocol === filter)) ?? []
  const names = Object.fromEntries(network.devices.map(item => [item.id, item.name]))
  const cableNames = Object.fromEntries(network.cables.map(item => [item.id, `${names[item.a]} / ${names[item.b]}`]))

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw) {
        const saved = JSON.parse(raw) as Network
        if (Array.isArray(saved.devices) && Array.isArray(saved.cables)) setNetwork(saved)
      }
    } catch {}
    setReady(true)
  }, [storageKey])

  useEffect(() => {
    if (!ready) return
    try { localStorage.setItem(storageKey, JSON.stringify(network)) } catch {}
  }, [network, ready, storageKey])

  useEffect(() => {
    if (!playing || frame >= count - 1) return
    const timer = window.setTimeout(() => { setFrame(frame + 1); if (frame + 1 === count - 1) setPlaying(false) }, 280)
    return () => window.clearTimeout(timer)
  }, [playing, count, frame])

  function update(change: (previous: Network) => Network) {
    setNetwork(change)
    setTrace(null)
    setPlaying(false)
    setNotice("")
  }

  function reset() {
    setConfirmReset(false)
    setNetwork(preset(scenario))
    select("")
    setAnchor("")
    setConnecting(false)
    setFrom("a")
    setTo("b")
    setTrace(null)
    setPlaying(false)
    setNotice("")
  }

  function add(kind: Kind) {
    const id = crypto.randomUUID()
    const count = network.devices.length
    let number = 1
    const label = { pc: "ПК-", switch: "SW-", router: "R" }[kind]
    while (network.devices.some(item => item.name === label + number)) number++
    update(current => ({ ...current, devices: [...current.devices,
      device(kind, id, label + number, 16 + (count % 4) * 22, 24 + (Math.floor(count / 4) % 3) * 25)] }))
    select(id)
  }

  function choose(id: string) {
    select(id)
    if (!connecting) return
    if (!anchor) {
      setAnchor(id)
      return
    }
    setAnchor("")
    if (anchor === id) return
    const endpoints = network.devices.filter(item => item.id === anchor || item.id === id)
    if (endpoints.some(item => item.kind === "pc" && network.cables.some(edge => edge.a === item.id || edge.b === item.id))) {
      setNotice("У компьютера один сетевой интерфейс. Сначала удалите его текущий кабель.")
      return
    }
    if (network.cables.some(edge => (edge.a === anchor && edge.b === id) || (edge.b === anchor && edge.a === id))) {
      setNotice("Между этими устройствами уже есть кабель.")
      return
    }
    const newLink = cable(crypto.randomUUID(), anchor, id)
    update(current => ({ ...current, cables: [...current.cables, newLink] }))
    select(newLink.id)
    setConnecting(false)
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const state = drag.current
    const bounds = board.current?.getBoundingClientRect()
    if (!state || !bounds || connecting) return
    if (!state.moved && Math.hypot(event.clientX - state.x, event.clientY - state.y) < 4) return
    state.moved = true
    const x = Math.max(10, Math.min(90, (event.clientX - bounds.left) / bounds.width * 100))
    const y = Math.max(14, Math.min(79, (event.clientY - bounds.top) / bounds.height * 100))
    setNetwork(current => ({ ...current, devices: current.devices.map(item => item.id === state.id ? { ...item, x, y } : item) }))
  }

  function editNode(fields: Partial<Device>) {
    update(current => ({ ...current, devices: current.devices.map(item => item.id === selected ? { ...item, ...fields } : item) }))
  }

  function editPort(side: "pa" | "pb", fields: Partial<Port>) {
    update(current => ({ ...current, cables: current.cables.map(item => item.id === selected ?
      { ...item, [side]: { ...item[side], ...fields } } : item) }))
  }

  function remove() {
    update(current => ({ devices: current.devices.filter(item => item.id !== selected),
      cables: current.cables.filter(item => ![item.id, item.a, item.b].includes(selected)) }))
    select("")
    if (selected === anchor) setAnchor("")
  }

  function endpoint(edge: Cable, side: "pa" | "pb") {
    const target = network.devices.find(item => item.id === (side === "pa" ? edge.a : edge.b))
    const port = edge[side]
    if (!target) return null
    return <fieldset key={side}>
      <legend>{target.name || kinds[target.kind]}</legend>
      <label className="checkbox"><input type="checkbox" checked={port.enabled} onChange={event => editPort(side, { enabled: event.target.checked })} /> Порт включён</label>
      {target.kind === "router" && <>
        <label>IPv4 / префикс<input value={port.ip} placeholder="10.0.0.1/30" onChange={event => editPort(side, { ip: event.target.value })} /></label>
        <label>Подинтерфейсы 802.1Q<textarea rows={3} value={port.subinterfaces ?? ""}
          placeholder={"10 192.168.10.1/24\n20 192.168.20.1/24"}
          onChange={event => editPort(side, { subinterfaces: event.target.value })} /><small>VLAN и адрес с префиксом, по одной паре на строку.</small></label>
        <label>Стоимость OSPF<input type="number" min={1} max={65535} value={port.cost ?? 1}
          onChange={event => { const cost = event.target.valueAsNumber; editPort(side, { cost: Number.isFinite(cost) ? cost : undefined }) }} /></label>
      </>}
      {target.kind === "switch" && <>
        <label>Режим порта<select value={port.mode} onChange={event => editPort(side, { mode: event.target.value === "trunk" ? "trunk" : "access" })}>
          <option value="access">Access</option><option value="trunk">Trunk</option>
        </select></label>
        <label>{port.mode === "trunk" ? "VLAN через запятую" : "Номер VLAN"}<input value={port.vlan} onChange={event => editPort(side, { vlan: event.target.value })} /></label>
      </>}
    </fieldset>
  }

  function inspect(index: number) {
    setPlaying(false)
    setFrame(index)
  }

  function runTrace() {
    const nextTrace = ping(network, sender, receiver, ttl)
    setTrace(nextTrace)
    setFilter("all")
    setFrame(0)
    setPlaying(nextTrace.events.length > 1)
  }

  return <section className="lab-app" aria-labelledby="lab-title">
    <header className="lab-heading">
      <h1 id="lab-title">Сетевой симулятор</h1>
      <label>Сценарий<select value={scenario} onChange={event => setScenario(event.target.value as Scenario)}>
        {Object.entries(scenarios).map(([key, value]) => <option key={key} value={key}>{value.title}</option>)}
      </select></label>
    </header>
    <details className="lab-task"><summary>{scenarios[scenario].goal}</summary><p>{scenarios[scenario].steps}</p></details>
    <div className="lab-grid">
      <section className="workspace" aria-label="Редактор топологии">
        <div className="toolbar">
          {Object.entries(kinds).map(([kind, name]) => <Button key={kind} variant="outline" onClick={() => add(kind as Kind)}>＋ {name}</Button>)}
          <Button variant={connecting ? "default" : "outline"} aria-pressed={connecting} onClick={() => { setConnecting(!connecting); setAnchor(""); setNotice("") }}>Кабель</Button>
          <Button className="reset-control" variant="ghost" onClick={() => setConfirmReset(!confirmReset)}>Сбросить</Button>
        </div>
        {confirmReset && <div className="tool-hint confirm-reset" role="group" aria-label="Подтверждение сброса">Восстановить исходную топологию?
          <Button variant="outline" onClick={reset}>Восстановить</Button><Button variant="ghost" onClick={() => setConfirmReset(false)}>Отмена</Button></div>}
        {connecting && <p className="tool-hint" role="status">{anchor ? "Выберите второй конец кабеля." : "Выберите первый конец кабеля."}</p>}
        {notice && <p className="tool-hint" role="status">{notice}</p>}
        <div className="board" ref={board}>
          <svg className="wires" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
            {network.cables.map(edge => {
              const a = network.devices.find(item => item.id === edge.a)!
              const b = network.devices.find(item => item.id === edge.b)!
              return <g key={edge.id}>
                <line className={`wire ${active === edge.id || selected === edge.id ? "lit" : ""} ${!edge.pa.enabled || !edge.pb.enabled ? "down" : ""}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                <line className="wire-hit" x1={a.x} y1={a.y} x2={b.x} y2={b.y} onClick={() => select(edge.id)} />
                {active === edge.id && <circle r="1" className="packet"
                  cx={event?.device === b.id ? b.x : a.x} cy={event?.device === b.id ? b.y : a.y} />}
              </g>
            })}
          </svg>
          {!network.devices.length && <p className="empty-board">Добавьте устройства, чтобы начать.</p>}
          {network.devices.map(item => <button key={item.id} type="button" className={`node ${item.kind} ${selected === item.id || anchor === item.id || event?.device === item.id ? "selected" : ""}`}
            style={{ left: `${item.x}%`, top: `${item.y}%` }} aria-label={`${kinds[item.kind]} ${item.name}`}
            onPointerDown={event => { drag.current = { id: item.id, x: event.clientX, y: event.clientY, moved: false }; event.currentTarget.setPointerCapture(event.pointerId) }}
            onPointerMove={move} onPointerCancel={() => { drag.current = null }}
            onClick={() => { if (!drag.current?.moved) choose(item.id); drag.current = null }}>
            <span className="device-icon" aria-hidden="true">{deviceLabels[item.kind]}</span>
            <strong>{item.name || kinds[item.kind]}</strong>
            {item.kind === "pc" && item.ip && <small>{item.ip}</small>}
          </button>)}
        </div>
        {!!network.cables.length && <div className="cables" aria-label="Кабели">
          {network.cables.map(edge => <Button key={edge.id} variant={selected === edge.id ? "default" : "ghost"} onClick={() => select(edge.id)}>
            {network.devices.find(item => item.id === edge.a)?.name} / {network.devices.find(item => item.id === edge.b)?.name}
          </Button>)}
        </div>}
      </section>
      <aside className="inspector">
        <header><h2>{node ? node.name || kinds[node.kind] : link ? cableNames[link.id] : "Инспектор"}</h2>
          {(node || link) && <span>{node ? kinds[node.kind] : "Кабель"}</span>}</header>
        <div className="inspector-content">
        {node && <>
          <label>Имя<input value={node.name} maxLength={20} onChange={event => editNode({ name: event.target.value })} /></label>
          {node.kind === "pc" && <>
            <label>IPv4 / префикс<input value={node.ip} placeholder="192.168.10.10/24" onChange={event => editNode({ ip: event.target.value })} /></label>
            <label>Шлюз<input value={node.gateway} placeholder="192.168.10.1" onChange={event => editNode({ gateway: event.target.value })} /></label>
          </>}
          {node.kind === "router" && <label>Статические маршруты<textarea rows={4} value={node.routes} placeholder="192.168.20.0/24 10.0.0.2"
            onChange={event => editNode({ routes: event.target.value })} /><small>В каждой строке укажите сеть и следующий переход через пробел.</small></label>}
          {node.kind !== "pc" && <div className="port-list">
            <h3>Подключённые порты</h3>
            {network.cables.filter(edge => edge.a === node.id || edge.b === node.id).map(edge =>
              <button key={edge.id} type="button" onClick={() => select(edge.id)}>{cableNames[edge.id]} <span>{edge.pa.enabled && edge.pb.enabled ? "UP" : "DOWN"}</span></button>)}
          </div>}
          {node.kind === "router" && <>
            <label className="checkbox"><input type="checkbox" checked={node.ospf ?? false} onChange={event => editNode({ ospf: event.target.checked })} /> OSPF · область 0</label>
            {node.ospf && <p className="neighbor-list">Соседи: {ospfNeighbors(network, node.id).map(neighbor => neighbor.name).join(", ") || "нет"}</p>}
            <h3>Таблица маршрутизации</h3>
            <div className="table-scroll"><table className="route-table">
              <thead><tr><th scope="col">Тип</th><th scope="col">Префикс</th><th scope="col">След. узел</th><th scope="col">Метрика</th></tr></thead>
              <tbody>{routingTable(network, node).map(route => <tr key={route.prefix} title={cableNames[route.edge]}>
                <td>{route.source}</td><td>{route.prefix}</td><td>{route.next}</td><td>{route.cost}</td>
              </tr>)}</tbody>
            </table></div>
            <small>C — подключённая сеть, S — статический, O — OSPF.</small>
          </>}
        </>}
        {link && <>{endpoint(link, "pa")}{endpoint(link, "pb")}</>}
        {(node || link) ? <Button variant="outline" className="delete" onClick={remove}>Удалить {node ? "устройство" : "кабель"}</Button> :
          <p className="muted">Выберите устройство или кабель на схеме.</p>}
        </div>
      </aside>
    </div>
    <section className="ping-panel" aria-labelledby="packet-title">
      <header className="panel-heading"><h2 id="packet-title">Журнал пакетов</h2>
        {trace && <span role="status" className={trace.ok ? "result-ok" : "result-error"}>{trace.ok ? "Получен ICMP-ответ" : "Ответ не получен"}</span>}
      </header>
      <div className="ping-form">
        <label>Отправитель<select value={sender} onChange={event => setFrom(event.target.value)}>{pcs.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Получатель<select value={receiver} onChange={event => setTo(event.target.value)}>{pcs.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label className="ttl-control">TTL<input type="number" min={1} max={255} value={ttl || ""} onChange={event => setTtl(Number(event.target.value))} /></label>
        <Button disabled={pcs.length < 2 || sender === receiver || ttl < 1 || ttl > 255 || !Number.isInteger(ttl)} onClick={runTrace}>Запустить ping</Button>
      </div>
      {trace && <>
        <div className="playback">
          <Button variant="outline" disabled={frame === 0} onClick={() => inspect(frame - 1)}>Назад</Button>
          <Button variant="outline" onClick={() => {
            if (playing) setPlaying(false)
            else { if (frame === count - 1) setFrame(0); setPlaying(count > 1) }
          }}>{playing ? "Пауза" : "Воспроизвести"}</Button>
          <Button variant="outline" disabled={frame >= count - 1} onClick={() => inspect(frame + 1)}>Следующий шаг</Button>
          <span className="step-count">{frame + 1} / {count}</span>
          <label className="event-filter">Протокол<select value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="all">Все события</option><option>ARP</option><option>ICMP</option><option>IPv4</option><option value="errors">Ошибки</option>
          </select></label>
        </div>
        <div className="table-scroll"><table className="packet-table">
          <thead><tr>{["№", "Фаза", "Протокол", "Устройство", "TTL", "VLAN", "Событие"].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{traceRows.map(({ item, index }) => <tr key={index} className={`${index === frame ? "active-event" : ""} ${item.error ? "error-event" : ""}`}>
            <td><button type="button" aria-label={`Перейти к событию ${index + 1}`} aria-current={index === frame ? "step" : undefined} onClick={() => inspect(index)}>{index + 1}</button></td>
            <td>{item.phase}</td><td>{item.protocol}</td><td>{item.device ? names[item.device] : "—"}</td><td>{item.ttl ?? "—"}</td><td>{item.vlan || "—"}</td><td>{item.detail}</td>
          </tr>)}</tbody>
        </table>{!traceRows.length && <p className="no-events">Нет событий по этому фильтру.</p>}</div>
      </>}
    </section>
  </section>
}
