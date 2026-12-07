export type Kind = "pc" | "switch" | "router"
export type Mode = "access" | "trunk"
export type Port = { ip: string; mode: Mode; vlan: string; enabled: boolean; subinterfaces?: string; cost?: number }
export type Device = { id: string; name: string; kind: Kind; x: number; y: number; ip: string; gateway: string; routes: string; ospf?: boolean }
export type Cable = { id: string; a: string; b: string; pa: Port; pb: Port }
export type Network = { devices: Device[]; cables: Cable[] }
export type Scenario = "lan" | "routes" | "vlan" | "intervlan" | "dot1q" | "ospf" | "empty"

export const kinds = { pc: "Компьютер", switch: "Коммутатор", router: "Маршрутизатор" }
export const scenarios: Record<Scenario, { title: string; goal: string; steps: string }> = {
  lan: { title: "Локальная сеть", goal: "Проверьте связь между ПК-1 и ПК-2 через коммутатор.", steps: "Запустите ping. Затем измените адрес ПК-2 на 192.168.20.20/24 и сравните результат. Верните адрес в исходную подсеть." },
  vlan: { title: "Изоляция VLAN", goal: "Восстановите связь между двумя ПК в VLAN 10.", steps: "ПК-2 подключён к порту VLAN 20. Выберите его кабель, измените VLAN на стороне коммутатора на 10 и снова запустите ping." },
  routes: { title: "Статические маршруты", goal: "Соедините две подсети через R1 и R2.", steps: "В маршрутах R1 укажите 192.168.20.0/24 10.0.0.2. Затем настройте обратный маршрут R2: 192.168.10.0/24 10.0.0.1. Сравните результаты ping до и после каждой настройки." },
  intervlan: { title: "Связь между VLAN", goal: "Настройте маршрутизацию между VLAN 10 и VLAN 20 через отдельные порты R1.", steps: "На кабеле SW-1 · R1 настройте IPv4 порта R1 как 192.168.10.1/24. На кабеле R1 · SW-2 укажите 192.168.20.1/24. Проверьте ping и сравните путь с локальной сетью." },
  dot1q: { title: "802.1Q / Router-on-a-stick", goal: "Соедините VLAN 10 и VLAN 20 через один trunk.", steps: "На кабеле SW-1 / R1 разрешите VLAN 10 и 20 со стороны коммутатора. На стороне R1 добавьте строки «10 192.168.10.1/24» и «20 192.168.20.1/24»." },
  ospf: { title: "OSPF / Резервный маршрут", goal: "Проследите, как OSPF перестраивает маршрут после отказа.", steps: "Запустите ping и изучите таблицу маршрутов R1. Отключите любой порт прямого кабеля R1 / R2. Повторите ping и найдите R3 на новом пути." },
  empty: { title: "Своя топология", goal: "Соберите сеть из компьютеров, коммутаторов и маршрутизаторов.", steps: "Добавьте устройства. В режиме «Кабель» выберите два устройства, затем настройте их адреса и порты." },
}

export function device(kind: Kind, id: string, name: string, x: number, y: number, ip = "", gateway = ""): Device {
  return { kind, id, name, x, y, ip, gateway, routes: "" }
}

export function cable(id: string, a: string, b: string, pa: Partial<Port> = {}, pb: Partial<Port> = {}): Cable {
  const port: Port = { ip: "", mode: "access", vlan: "1", enabled: true }
  return { id, a, b, pa: { ...port, ...pa }, pb: { ...port, ...pb } }
}

export function preset(scenario: Scenario): Network {
  const a = device("pc", "a", "ПК-1", 19, 64, "192.168.10.10/24")
  const b = device("pc", "b", "ПК-2", 81, 64, "192.168.10.20/24")
  if (scenario === "empty") return { devices: [], cables: [] }
  if (scenario === "dot1q") {
    return {
      devices: [{ ...a, x: 18, y: 72, gateway: "192.168.10.1" }, device("switch", "sw", "SW-1", 50, 46),
        device("router", "r1", "R1", 50, 16), { ...b, x: 82, y: 72, ip: "192.168.20.20/24", gateway: "192.168.20.1" }],
      cables: [cable("as", "a", "sw", {}, { vlan: "10" }), cable("sb", "sw", "b", { vlan: "20" }),
        cable("sr", "sw", "r1", { mode: "trunk", vlan: "10" })],
    }
  }
  if (scenario === "ospf") {
    const router = (id: string, name: string, x: number, y: number) => ({ ...device("router", id, name, x, y), ospf: true })
    return {
      devices: [{ ...a, x: 13, y: 68, gateway: "192.168.10.1" }, router("r1", "R1", 33, 59),
        router("r2", "R2", 67, 59), router("r3", "R3", 50, 19),
        { ...b, x: 87, y: 68, ip: "192.168.20.20/24", gateway: "192.168.20.1" }],
      cables: [cable("as", "a", "r1", {}, { ip: "192.168.10.1/24" }),
        cable("rr", "r1", "r2", { ip: "10.0.0.1/30", cost: 5 }, { ip: "10.0.0.2/30", cost: 5 }),
        cable("r13", "r1", "r3", { ip: "10.0.0.5/30", cost: 10 }, { ip: "10.0.0.6/30", cost: 10 }),
        cable("r23", "r2", "r3", { ip: "10.0.0.9/30", cost: 10 }, { ip: "10.0.0.10/30", cost: 10 }),
        cable("sb", "r2", "b", { ip: "192.168.20.1/24" })],
    }
  }
  if (scenario === "intervlan") {
    return {
      devices: [
        { ...a, x: 12, y: 68, gateway: "192.168.10.1" },
        device("switch", "sw1", "SW-1", 29, 41), device("router", "r1", "R1", 50, 20),
        device("switch", "sw2", "SW-2", 71, 41),
        { ...b, x: 88, y: 68, ip: "192.168.20.20/24", gateway: "192.168.20.1" },
      ],
      cables: [
        cable("as", "a", "sw1", {}, { vlan: "10" }), cable("vr1", "sw1", "r1", { vlan: "10" }),
        cable("vr2", "r1", "sw2", {}, { vlan: "20" }), cable("sb", "sw2", "b", { vlan: "20" }),
      ],
    }
  }
  if (scenario === "routes") {
    return {
      devices: [{ ...a, x: 12, gateway: "192.168.10.1" }, device("router", "r1", "R1", 37, 36),
        device("router", "r2", "R2", 63, 36), { ...b, x: 88, ip: "192.168.20.20/24", gateway: "192.168.20.1" }],
      cables: [cable("as", "a", "r1", {}, { ip: "192.168.10.1/24" }),
        cable("rr", "r1", "r2", { ip: "10.0.0.1/30" }, { ip: "10.0.0.2/30" }),
        cable("sb", "r2", "b", { ip: "192.168.20.1/24" })],
    }
  }
  return {
    devices: [a, device("switch", "sw", "SW-1", 50, 30), b],
    cables: [cable("as", "a", "sw", {}, { vlan: scenario === "vlan" ? "10" : "1" }),
      cable("sb", "sw", "b", { vlan: scenario === "vlan" ? "20" : "1" })],
  }
}

function ipv4(raw: string): number | null {
  const octets = raw.split(".")
  if (octets.length !== 4 || octets.some(part => !/^\d{1,3}$/.test(part) || Number(part) > 255)) return null
  return octets.reduce((address, part) => address * 256 + Number(part), 0)
}

function prefix(raw: string) {
  const [ip, bits, ...extra] = raw.trim().split("/")
  const address = ipv4(ip)
  if (address === null || !/^\d{1,2}$/.test(bits ?? "") || Number(bits) > 32 || extra.length) return null
  return { address, length: Number(bits), ip, block: 2 ** (32 - Number(bits)) }
}

function contains(network: NonNullable<ReturnType<typeof prefix>>, address: number) {
  return Math.floor(network.address / network.block) === Math.floor(address / network.block)
}

type Hop = { edge: Cable; remote: Device; localPort: Port; remotePort: Port }

function links(network: Network, id: string): Hop[] {
  return network.cables.flatMap(edge => {
    if (!edge.pa.enabled || !edge.pb.enabled || (edge.a !== id && edge.b !== id)) return []
    const forward = edge.a === id
    const remote = network.devices.find(node => node.id === (forward ? edge.b : edge.a))
    return remote ? [{ edge, remote, localPort: forward ? edge.pa : edge.pb, remotePort: forward ? edge.pb : edge.pa }] : []
  })
}

const isVlan = (value: string) => /^[1-9]\d{0,3}$/.test(value) && Number(value) <= 4094

function wireTag(node: Device, port: Port, vlan: string) {
  if (node.kind !== "switch") return vlan
  if (port.mode === "access") return vlan === port.vlan.trim() ? "" : null
  return vlan && port.vlan.split(",").some(value => value.trim() === vlan) ? vlan : null
}

function receivedTag(node: Device, port: Port, tag: string) {
  if (node.kind !== "switch") return tag
  if (port.mode === "access") return tag === "" && isVlan(port.vlan.trim()) ? port.vlan.trim() : null
  return tag && port.vlan.split(",").some(value => value.trim() === tag) ? tag : null
}

function portAddresses(port: Port) {
  const rows = new Map<string, NonNullable<ReturnType<typeof prefix>>>()
  const physical = prefix(port.ip)
  if (physical) rows.set("", physical)
  for (const line of (port.subinterfaces ?? "").split("\n")) {
    const [vlan, address, ...extra] = line.trim().split(/\s+/)
    const subnet = prefix(address ?? "")
    if (isVlan(vlan) && subnet && !extra.length) rows.set(vlan, subnet)
  }
  return [...rows].map(([tag, subnet]) => ({ tag, subnet }))
}

type FrameHop = Hop & { tag: string; from: Device }

function layer2(network: Network, source: Device, target: number, outgoing?: string, initialTag = "") {
  const queue = [{ node: source, vlan: initialTag, path: [] as FrameHop[] }]
  const seen = new Set<string>()
  for (const { node, vlan, path } of queue) {
    for (const hop of links(network, node.id)) {
      if ((!path.length && outgoing && outgoing !== hop.edge.id) || path.at(-1)?.edge.id === hop.edge.id || hop.remote.id === source.id) continue
      const tag = wireTag(node, hop.localPort, vlan)
      if (tag === null) continue
      const nextVlan = receivedTag(hop.remote, hop.remotePort, tag)
      if (nextVlan === null) continue
      const nextPath = [...path, { ...hop, tag, from: node }]
      if (hop.remote.kind !== "switch") {
        const match = hop.remote.kind === "pc"
          ? !tag && prefix(hop.remote.ip)?.address === target
          : portAddresses(hop.remotePort).some(item => item.tag === tag && item.subnet.address === target)
        if (match) return nextPath
        continue
      }
      const key = `${hop.remote.id}/${nextVlan}`
      if (!seen.has(key)) {
        seen.add(key)
        queue.push({ node: hop.remote, vlan: nextVlan, path: nextPath })
      }
    }
  }
  return null
}

function addressText(value: number) {
  return [24, 16, 8, 0].map(shift => (value >>> shift) & 255).join(".")
}

function networkAddress(subnet: NonNullable<ReturnType<typeof prefix>>) {
  return Math.floor(subnet.address / subnet.block) * subnet.block
}

function portCost(port: Port) {
  return Math.min(65535, Math.max(1, Math.trunc(port.cost ?? 1)))
}

function interfaces(network: Network, id: string) {
  return links(network, id).flatMap(hop => portAddresses(hop.localPort).map(address => ({
    ...address, edge: hop.edge.id, cost: portCost(hop.localPort),
  })))
}

export function ospfNeighbors(network: Network, id: string) {
  if (!network.devices.some(node => node.id === id && node.kind === "router" && node.ospf)) return []
  return links(network, id).flatMap(hop => {
    if (hop.remote.kind !== "router" || !hop.remote.ospf) return []
    const local = prefix(hop.localPort.ip)
    const remote = prefix(hop.remotePort.ip)
    if (!local || !remote || local.address === remote.address || local.length !== remote.length || !contains(local, remote.address)) return []
    return [{ id: hop.remote.id, name: hop.remote.name, next: remote.address, edge: hop.edge.id, cost: portCost(hop.localPort) }]
  })
}

type NextHop = { next: number; edge: string; tag: string }
type Route = Omit<NextHop, "next"> & {
  next: number | null; subnet: NonNullable<ReturnType<typeof prefix>>; source: "C" | "S" | "O"; cost: number
}

function ospfRoutes(network: Network, origin: string): Route[] {
  const distances = new Map([[origin, 0]])
  const firstHops = new Map<string, NextHop>()
  const pending = new Set([origin])
  const result: Route[] = []
  while (pending.size) {
    const id = [...pending].sort((a, b) => distances.get(a)! - distances.get(b)!)[0]
    pending.delete(id)
    const distance = distances.get(id)!
    const first = firstHops.get(id)
    if (first) {
      for (const item of interfaces(network, id)) {
        result.push({ ...first, subnet: item.subnet, source: "O", cost: distance + item.cost })
      }
    }
    for (const neighbor of ospfNeighbors(network, id)) {
      const candidate = distance + neighbor.cost
      if (candidate >= (distances.get(neighbor.id) ?? Infinity)) continue
      distances.set(neighbor.id, candidate)
      firstHops.set(neighbor.id, first ?? { next: neighbor.next, edge: neighbor.edge, tag: "" })
      pending.add(neighbor.id)
    }
  }
  return result
}

function routes(network: Network, node: Device) {
  const active = interfaces(network, node.id)
  const connected: Route[] = active.map(item => ({ ...item, next: null, source: "C", cost: 0 }))
  const statics: Route[] = node.routes.split("\n").flatMap(line => {
    const [range, gateway, ...extra] = line.trim().split(/\s+/)
    const subnet = prefix(range)
    const next = ipv4(gateway ?? "")
    if (!subnet || next === null || extra.length) return []
    const egress = active.filter(item => contains(item.subnet, next) && item.subnet.address !== next)
      .sort((a, b) => b.subnet.length - a.subnet.length)[0]
    return egress ? [{ ...egress, subnet, next, source: "S", cost: 0 }] : []
  })
  const best = new Map<string, Route>()
  for (const route of [...connected, ...statics, ...(node.ospf ? ospfRoutes(network, node.id) : [])]) {
    const key = `${networkAddress(route.subnet)}/${route.subnet.length}`
    const previous = best.get(key)
    if (!previous || (previous.source === "O" && route.source === "O" && route.cost < previous.cost)) best.set(key, route)
  }
  return [...best.values()].sort((a, b) => b.subnet.length - a.subnet.length || networkAddress(a.subnet) - networkAddress(b.subnet))
}

export function routingTable(network: Network, node: Device) {
  return routes(network, node).map(({ subnet, source, next, edge, cost, tag }) => ({
    prefix: `${addressText(networkAddress(subnet))}/${subnet.length}`,
    source, next: next === null ? "—" : addressText(next), edge, cost, tag,
  }))
}

export type PacketEvent = {
  protocol: "ARP" | "ICMP" | "IPv4"; detail: string; device?: string; cable?: string; from?: string;
  phase: "Запрос" | "Ответ"; error?: boolean; vlan?: string; ttl?: number
}
export type Trace = { ok: boolean; messages: string[]; cables: string[]; events: PacketEvent[] }

export function ping(network: Network, from: string, to: string, initialTtl = 64): Trace {
  const result: Trace = { ok: false, messages: [], cables: [], events: [] }
  let phase: PacketEvent["phase"] = "Запрос"
  function emit(protocol: PacketEvent["protocol"], detail: string, fields: Omit<Partial<PacketEvent>, "protocol" | "detail" | "phase"> = {}) {
    result.messages.push(detail)
    result.events.push({ protocol, detail, phase, ...fields })
    if (fields.cable && protocol === "ICMP") result.cables.push(fields.cable)
  }
  const source = network.devices.find(node => node.id === from && node.kind === "pc")
  const target = network.devices.find(node => node.id === to && node.kind === "pc")
  const sourceIP = prefix(source?.ip ?? "")
  const targetIP = prefix(target?.ip ?? "")
  if (!source || !target || source.id === target.id || !sourceIP || !targetIP) {
    emit("ICMP", "Выберите два разных ПК и задайте им IPv4-адреса с префиксом.", { error: true })
    return result
  }
  if (sourceIP.address === targetIP.address) {
    emit("IPv4", "У компьютеров одинаковые IP-адреса.", { error: true })
    return result
  }

  function deliver(origin: Device, destination: Device, dest: number) {
    let ttl = Math.min(255, Math.max(1, Math.trunc(initialTtl) || 64))
    emit("ICMP", `Echo ${phase === "Запрос" ? "Request" : "Reply"} · ${origin.name} → ${destination.name}`, { device: origin.id, ttl })
    let current = origin
    while (true) {
      let next: number
      let outgoing: string | undefined
      let tag = ""
      if (current.kind === "pc") {
        const local = prefix(current.ip)!
        const gateway = ipv4(current.gateway.trim())
        if (contains(local, dest)) next = dest
        else if (gateway !== null && gateway !== local.address && contains(local, gateway)) next = gateway
        else {
          emit("IPv4", `${current.name}: укажите шлюз в локальной подсети.`, { device: current.id, error: true })
          return false
        }
      } else {
        if (--ttl === 0) {
          emit("ICMP", `${current.name}: TTL исчерпан (Time Exceeded).`, { device: current.id, ttl, error: true })
          return false
        }
        const choice = routes(network, current).find(route => contains(route.subnet, dest))
        if (!choice) {
          emit("IPv4", `${current.name}: отсутствует маршрут к ${addressText(dest)}.`, { device: current.id, error: true })
          return false
        }
        next = choice.next ?? dest
        outgoing = choice.edge
        tag = choice.tag
        emit("IPv4", `${current.name}: ${choice.source} ${addressText(networkAddress(choice.subnet))}/${choice.subnet.length} через ${addressText(next)}.`, { device: current.id, ttl, vlan: tag })
      }
      emit("ARP", `${current.name}: кто имеет ${addressText(next)}?`, { device: current.id, vlan: tag })
      const path = layer2(network, current, next, outgoing, tag)
      if (!path) {
        emit("ARP", `Нет ответа от ${addressText(next)}. Проверьте кабели, адреса и VLAN портов.`, { device: current.id, vlan: tag, error: true })
        return false
      }
      emit("ARP", `${path.at(-1)!.remote.name} ответил на ARP.`, { device: path.at(-1)!.remote.id, vlan: tag })
      for (const hop of path) {
        emit("ICMP", `${hop.from.name} → ${hop.remote.name}`, { cable: hop.edge.id, from: hop.from.id, device: hop.remote.id, ttl, vlan: hop.tag })
      }
      current = path.at(-1)!.remote
      if (current.id === destination.id) return true
      if (current.kind !== "router") {
        emit("IPv4", `${current.name}: следующий узел не маршрутизирует пакеты.`, { device: current.id, error: true })
        return false
      }
    }
  }
  if (deliver(source, target, targetIP.address)) {
    phase = "Ответ"
    result.ok = deliver(target, source, sourceIP.address)
  }
  return result
}
